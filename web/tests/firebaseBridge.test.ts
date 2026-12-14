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
  it('exchanges email credentials for a Firebase ID token and uses that token on owner-scoped list requests', async () => {
    const requests: Array<{ url: string; method: string; authorization: string }> = [];
    const fetchMock: typeof fetch = async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      const authorization = new Headers(init?.headers).get('Authorization') ?? '';
      requests.push({ url, method, authorization });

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
      return new Response(JSON.stringify({ documents: [] }), { status: 200 });
    };

    const authSession = await signInWithEmail('student@example.edu', 'test-password', config, fetchMock);
    await pullWorkspaceFromFirestore(authSession, config, fetchMock);

    const lists = requests.filter((request) => request.method === 'GET' && request.url.includes('?pageSize=300'));
    expect(lists).toHaveLength(4);
    expect(lists.map((request) => request.url)).toContain(
      'https://firestore.googleapis.com/v1/projects/test-project/databases/test-database/documents/users/private-user-id/books?pageSize=300'
    );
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
    const fetchMock: typeof fetch = async (input) => {
      if (String(input).includes('/preferences?')) {
        return new Response(JSON.stringify({ error: { status: 'PERMISSION_DENIED', message: 'Missing or insufficient permissions.' } }), { status: 403 });
      }
      return new Response(JSON.stringify({ documents: [] }), { status: 200 });
    };

    const error = await expectSyncError(pullWorkspaceFromFirestore(session(), config, fetchMock));
    expect(error.code).toBe('PERMISSION_DENIED');
    expect(error.message).toContain('users/{id}/preferences');
    expect(error.message).not.toContain('private-user-id');
  });
});
