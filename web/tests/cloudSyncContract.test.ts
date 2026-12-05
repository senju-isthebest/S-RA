import { describe, expect, it } from 'vitest';
import {
  FirebaseSyncError,
  pullWorkspaceFromFirestore,
  pushSyncOperationToFirestore
} from '../src/sync/firebaseBridge';
import type { AuthSession, BookPage, Flashcard, SyncOperation } from '../src/types/sora';

const env = { apiKey: 'web-key', projectId: 'demo-proj', databaseId: 'db1' };
const session: AuthSession = {
  uid: 'u1', email: 'a@b.c', displayName: 'A', idToken: 'tok', refreshToken: 'r', expiresAtMillis: Date.now() + 3_600_000
};

interface Commit { writes: Array<{ update: { name: string; fields: Record<string, Record<string, unknown>> } }> }

function recordingFetch() {
  const commits: Commit[] = [];
  const fetchImpl: typeof fetch = async (input, init) => {
    const url = String(input);
    if (url.includes(':commit')) {
      commits.push(JSON.parse(String(init?.body)) as Commit);
      return new Response(JSON.stringify({ writeResults: [{}] }), { status: 200 });
    }
    return new Response('missing', { status: 404 });
  };
  return { commits, fetchImpl };
}

function op(opType: SyncOperation['opType'], entityId: string, payload: unknown): SyncOperation {
  return { id: `op_${entityId}`, opType, entityId, payloadJson: JSON.stringify(payload), createdAtMillis: 1, attempts: 0, lastError: '' };
}

const docNames = (commits: Commit[]): string[] => commits.map((commit) => commit.writes[0].update.name);

describe('book page sync with a page provider', () => {
  const pages: BookPage[] = [
    { pageNumber: 1, text: 'first' }, { pageNumber: 2, text: 'second' }, { pageNumber: 3, text: 'third' }
  ];

  it('reads the queued page range from the provider at push time', async () => {
    const { commits, fetchImpl } = recordingFetch();
    const requested: Array<[string, number, number]> = [];
    await pushSyncOperationToFirestore(
      op('SYNC_BOOK_PAGES', 'book1', { pageStart: 1, pageEnd: 3, extractionMethod: 'PLAIN_TEXT', clientUpdatedAtMillis: 5 }),
      session, env, fetchImpl,
      (bookId, start, end) => { requested.push([bookId, start, end]); return pages.slice(start, end); }
    );
    expect(requested).toEqual([['book1', 1, 3]]);
    expect(docNames(commits).map((name) => name.split('/pages/')[1])).toEqual(['p_2', 'p_3']);
    expect(commits[0].writes[0].update.fields.text).toEqual({ stringValue: 'second' });
  });

  it('fails loudly instead of silently dropping book text when no provider is available', async () => {
    const { commits, fetchImpl } = recordingFetch();
    let caught: unknown;
    try {
      await pushSyncOperationToFirestore(op('SYNC_BOOK_PAGES', 'book1', { pageStart: 0, pageEnd: 2 }), session, env, fetchImpl);
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(FirebaseSyncError);
    expect((caught as FirebaseSyncError).code).toBe('PAGE_SOURCE_UNAVAILABLE');
    expect(commits).toHaveLength(0);
  });

  it('skips a stale range when the book no longer exists locally', async () => {
    const { commits, fetchImpl } = recordingFetch();
    await pushSyncOperationToFirestore(op('SYNC_BOOK_PAGES', 'gone', { pageStart: 0, pageEnd: 2 }), session, env, fetchImpl, () => undefined);
    expect(commits).toHaveLength(0);
  });

  it('still honours operations queued earlier with inline pages', async () => {
    const { commits, fetchImpl } = recordingFetch();
    await pushSyncOperationToFirestore(op('SYNC_BOOK_PAGES', 'book1', { pages: pages.slice(0, 2) }), session, env, fetchImpl);
    expect(commits).toHaveLength(2);
  });
});

describe('flashcard review-state sync', () => {
  const card: Flashcard = {
    id: 'fc_1', bookId: 'book1', chapterNumber: 2, front: 'ATP?', back: 'Energy currency',
    easeFactor: 2.36, intervalDays: 6, repetitions: 2, nextReviewAtMillis: 1_900_000_000_000,
    lastRating: 'MEDIUM', lastReviewedAtMillis: 1_800_000_000_000
  };

  it('pushes the review state to the user\'s flashcards collection', async () => {
    const { commits, fetchImpl } = recordingFetch();
    await pushSyncOperationToFirestore(op('UPSERT_FLASHCARD', card.id, card), session, env, fetchImpl);
    expect(commits).toHaveLength(1);
    const { name, fields } = commits[0].writes[0].update;
    expect(name).toContain('/users/u1/flashcards/fc_1');
    expect(fields.front).toEqual({ stringValue: 'ATP?' });
    expect(fields.easeFactor).toEqual({ doubleValue: 2.36 });
    expect(fields.intervalDays).toEqual({ integerValue: '6' });
    expect(fields.nextReviewAtMillis).toEqual({ integerValue: '1900000000000' });
    expect(fields.lastRating).toEqual({ stringValue: 'MEDIUM' });
  });

  it('bounds text and replaces an unknown rating', async () => {
    const { commits, fetchImpl } = recordingFetch();
    await pushSyncOperationToFirestore(
      op('UPSERT_FLASHCARD', 'fc_2', { ...card, id: 'fc_2', front: 'x'.repeat(5000), lastRating: 'WHATEVER', easeFactor: -4 }),
      session, env, fetchImpl
    );
    const fields = commits[0].writes[0].update.fields;
    expect(String(fields.front.stringValue)).toHaveLength(1500);
    expect(fields.lastRating).toEqual({ stringValue: 'UNSEEN' });
    expect(fields.easeFactor).toEqual({ doubleValue: 1.3 });
  });
});

describe('pulling flashcards and theme from the cloud', () => {
  const fs = (value: string | number): Record<string, string> =>
    typeof value === 'number' ? { integerValue: String(value) } : { stringValue: value };

  function pullFetch(prefFields: Record<string, Record<string, string>>): typeof fetch {
    return async (input) => {
      const url = String(input);
      const doc = (collection: string, id: string, fields: Record<string, Record<string, string>>) => ({
        name: `projects/demo-proj/databases/db1/documents/users/u1/${collection}/${id}`, fields
      });
      if (url.includes('/users/u1/flashcards?')) {
        return new Response(JSON.stringify({ documents: [
          doc('flashcards', 'fc_a', { bookId: fs('b1'), chapterNumber: fs(3), front: fs('Q'), back: fs('A'), easeFactor: { doubleValue: '2.1' }, intervalDays: fs(4), repetitions: fs(3), nextReviewAtMillis: fs(1_900_000_000_000), lastRating: fs('GOOD'), lastReviewedAtMillis: fs(1_800_000_000_000) }),
          doc('flashcards', 'fc_b', { bookId: fs('b1'), front: fs('Q2'), back: fs('A2'), lastRating: fs('UNSEEN') })
        ] }), { status: 200 });
      }
      if (url.includes('/users/u1/preferences?')) {
        return new Response(JSON.stringify({ documents: [doc('preferences', 'app', prefFields)] }), { status: 200 });
      }
      return new Response(JSON.stringify({ documents: [] }), { status: 200 });
    };
  }

  it('maps flashcard documents back to review state', async () => {
    const pulled = await pullWorkspaceFromFirestore(session, env, pullFetch({ languageCode: fs('en') }));
    expect(pulled.flashcards.map((c) => c.id)).toEqual(['fc_a', 'fc_b']);
    expect(pulled.flashcards[0]).toMatchObject({
      bookId: 'b1', chapterNumber: 3, front: 'Q', back: 'A', intervalDays: 4, repetitions: 3,
      nextReviewAtMillis: 1_900_000_000_000, lastRating: 'GOOD', lastReviewedAtMillis: 1_800_000_000_000
    });
    // A card that was never reviewed carries no rating or review time.
    expect(pulled.flashcards[1].lastRating).toBeUndefined();
    expect(pulled.flashcards[1].lastReviewedAtMillis).toBeUndefined();
  });

  it('returns the stored theme only when it is valid', async () => {
    const light = await pullWorkspaceFromFirestore(session, env, pullFetch({ languageCode: fs('ar'), themeMode: fs('LIGHT') }));
    expect(light.preferences?.themeMode).toBe('LIGHT');
    const missing = await pullWorkspaceFromFirestore(session, env, pullFetch({ languageCode: fs('ar') }));
    expect(missing.preferences?.themeMode).toBeUndefined();
    const junk = await pullWorkspaceFromFirestore(session, env, pullFetch({ themeMode: fs('PURPLE') }));
    expect(junk.preferences?.themeMode).toBeUndefined();
  });
});
