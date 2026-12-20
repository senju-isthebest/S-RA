import { describe, expect, it } from 'vitest';
import {
  FirebaseSyncError,
  pullWorkspaceFromFirestore,
  signInWithEmail
} from '../src/sync/firebaseBridge';
import type { AuthSession } from '../src/types/sora';

const config = { apiKey: 'test-web-key', projectId: 'test-project', databaseId: 'test-database' };

function session(idToken = 'firebase-id-token'): AuthSession {
  return {
    uid: 'private-user-id',
    email: 'student@example.edu',
    displayName: 'Student',
    idToken,
    refreshToken: 'private-refresh-token',
    expiresAtMillis: Date.now() + 60_000
  };
}

async function expectSyncError(promise: Promise<unknown>): Promise<FirebaseSyncError> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof FirebaseSyncError) return error;
    throw error;
  }
  throw new Error('Expected the Firestore request to fail.');
}

describe('Firebase REST sync', () => {
  it('exchanges email credentials for a Firebase ID token and uses that token on owner-scoped query requests', async () => {
    const requests: Array<{ url: string; method: string; authorization: string; body: string }> = [];
    const fetchMock: typeof fetch = async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      const authorization = new Headers(init?.headers).get('Authorization') ?? '';
      const body = typeof init?.body === 'string' ? init.body : '';
      requests.push({ url, method, authorization, body });

      if (url.includes('accounts:signInWithPassword')) {
        return new Response(JSON.stringify({
          localId: 'private-user-id',
          email: 'student@example.edu',
          idToken: 'firebase-id-token',
          refreshToken: 'private-refresh-token',
          expiresIn: '3600'
        }), { status: 200 });
      }
      if (url.endsWith('/documents/users/private-user-id')) return new Response('missing', { status: 404 });
      if (url.includes(':commit')) return new Response(JSON.stringify({ writeResults: [{}] }), { status: 200 });
      return new Response('[]', { status: 200 });
    };

    const authSession = await signInWithEmail('student@example.edu', 'test-password', config, fetchMock);
    await pullWorkspaceFromFirestore(authSession, config, fetchMock);

    const lists = requests.filter((request) => request.method === 'POST' && request.url.endsWith(':runQuery'));
    expect(lists).toHaveLength(4);
    expect(lists.map((request) => request.url)).toContain(
      'https://firestore.googleapis.com/v1/projects/test-project/databases/test-database/documents/users/private-user-id:runQuery'
    );
    const booksQuery = lists.find((request) => request.body.includes('"collectionId":"books"'));
    expect(booksQuery).toBeDefined();
    const structured = JSON.parse(booksQuery!.body).structuredQuery;
    expect(structured.from).toEqual([{ collectionId: 'books', allDescendants: false }]);
    expect(structured.orderBy).toEqual([{ field: { fieldPath: '__name__' }, direction: 'ASCENDING' }]);
    expect(lists.every((request) => request.authorization === 'Bearer firebase-id-token')).toBe(true);
  });

  it.each([
    { status: 401, firestoreStatus: 'UNAUTHENTICATED', code: 'AUTHENTICATION_FAILED' },
    { status: 403, firestoreStatus: 'PERMISSION_DENIED', code: 'PERMISSION_DENIED' },
    { status: 404, firestoreStatus: 'NOT_FOUND', code: 'CONFIGURATION_MISMATCH' }
  ])('classifies Firestore HTTP $status as $code without exposing upstream details', async ({ status, firestoreStatus, code }) => {
    const fetchMock: typeof fetch = async () => new Response(JSON.stringify({
      error: { status: firestoreStatus, message: 'private upstream detail' }
    }), { status, headers: { 'Content-Type': 'application/json' } });

    const error = await expectSyncError(pullWorkspaceFromFirestore(session(), config, fetchMock));

    expect(error).toBeInstanceOf(FirebaseSyncError);
    expect(error.code).toBe(code);
    expect(error.message).not.toContain('private upstream detail');
    expect(error.message).not.toContain('private-user-id');
    expect(error.message).toMatch(/local data remains available/i);
  });

  it('reports network failures separately and keeps local-work guidance', async () => {
    const fetchMock: typeof fetch = async () => { throw new TypeError('private socket detail'); };
    const error = await expectSyncError(pullWorkspaceFromFirestore(session(), config, fetchMock));

    expect(error.code).toBe('NETWORK_ERROR');
    expect(error.message).not.toContain('private socket detail');
    expect(error.message).toMatch(/local data remains available/i);
  });

  it('identifies a denied preferences collection without disclosing the user ID', async () => {
    const fetchMock: typeof fetch = async (input, init) => {
      if (String(input).endsWith(':runQuery') && typeof init?.body === 'string' && init.body.includes('"collectionId":"preferences"')) {
        return new Response(JSON.stringify([{ error: { status: 'PERMISSION_DENIED', message: 'Missing or insufficient permissions.' } }]), { status: 403 });
      }
      return new Response('[]', { status: 200 });
    };

    const error = await expectSyncError(pullWorkspaceFromFirestore(session(), config, fetchMock));
    expect(error.code).toBe('PERMISSION_DENIED');
    expect(error.message).toContain('users/{id}/preferences');
    expect(error.message).not.toContain('private-user-id');
  });

  it('reads owner-scoped runQuery document results into the pulled workspace', async () => {
    const requests: Array<{ url: string; body: string }> = [];
    const fetchMock: typeof fetch = async (input, init) => {
      const url = String(input);
      const body = typeof init?.body === 'string' ? init.body : '';
      requests.push({ url, body });
      if (body.includes('"collectionId":"notes"')) {
        return new Response(JSON.stringify([{
          document: {
            name: 'projects/test-project/databases/test-database/documents/users/private-user-id/notes/note_1',
            fields: {
              title: { stringValue: 'Biology note' },
              contentMarkdown: { stringValue: 'Text' }
            }
          }
        }]), { status: 200 });
      }
      return new Response('[]', { status: 200 });
    };

    const result = await pullWorkspaceFromFirestore(session(), config, fetchMock);

    expect(result.notes).toEqual([{
      id: 'note_1',
      bookId: 'general',
      chapterNumber: 1,
      linkedPage: 1,
      title: 'Biology note',
      contentMarkdown: 'Text',
      updatedAtMillis: expect.any(Number)
    }]);
    expect(requests.some((request) => request.url.endsWith('/documents/users/private-user-id:runQuery') && request.body.includes('"collectionId":"notes"'))).toBe(true);
  });

  it('treats a per-row runQuery permission error as a denied list', async () => {
    const fetchMock: typeof fetch = async (_input, init) => {
      if (typeof init?.body === 'string' && init.body.includes('"collectionId":"books"')) {
        return new Response(JSON.stringify([{ error: { status: 'PERMISSION_DENIED' } }]), { status: 200 });
      }
      return new Response('[]', { status: 200 });
    };

    const error = await expectSyncError(pullWorkspaceFromFirestore(session(), config, fetchMock));
    expect(error.code).toBe('PERMISSION_DENIED');
    expect(error.message).toContain('users/{id}/books');
    expect(error.message).not.toContain('private-user-id');
  });

  it('paginates runQuery results with a name cursor and never revisits the last document', async () => {
    const bodies: string[] = [];
    const fetchMock: typeof fetch = async (_input, init) => {
      const body = typeof init?.body === 'string' ? init.body : '';
      if (!body.includes('"collectionId":"notes"')) return new Response('[]', { status: 200 });
      bodies.push(body);
      const query = JSON.parse(body).structuredQuery as { startAt?: { values: Array<{ referenceValue: string }>; before: boolean } };
      const startIndex = query.startAt ? 300 : 0;
      const count = startIndex === 0 ? 300 : 1;
      const rows = Array.from({ length: count }, (_, index) => ({
        document: {
          name: `projects/test-project/databases/test-database/documents/users/private-user-id/notes/note_${startIndex + index}`,
          fields: { title: { stringValue: 'Note' } }
        }
      }));
      return new Response(JSON.stringify(rows), { status: 200 });
    };

    const result = await pullWorkspaceFromFirestore(session(), config, fetchMock);

    expect(bodies).toHaveLength(2);
    const cursor = JSON.parse(bodies[1]).structuredQuery.startAt;
    expect(cursor).toEqual({
      values: [{ referenceValue: 'projects/test-project/databases/test-database/documents/users/private-user-id/notes/note_299' }],
      before: false
    });
    expect(result.notes).toHaveLength(301);
    expect(result.notes[300].id).toBe('note_300');
  });
});
