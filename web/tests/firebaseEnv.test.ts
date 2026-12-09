import { describe, expect, it } from 'vitest';
import { readFirebaseWebEnv } from '../src/sync/firebaseBridge';

describe('readFirebaseWebEnv', () => {
  it('defaults to the named Firestore database used by SORA rules deployment', () => {
    const env = readFirebaseWebEnv();
    // when no VITE_ vars are set in test env, should fall back to configured named DB
    expect(env.databaseId).toBe('ai-studio-android-sra-0948eeb3-9b5b-4546-903e-674d8a8de041');
  });
});
