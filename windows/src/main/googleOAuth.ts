import * as crypto from 'node:crypto';

export interface PendingGoogleOAuth {
  state: string;
  codeVerifier: string;
  redirectUri: string;
  authUrl: string;
}

export function isGoogleDesktopConfigured(clientId: string | undefined | null): boolean {
  return Boolean(clientId && clientId.trim());
}

export function createCodeVerifier(): string {
  return crypto.randomBytes(32).toString('base64url');
}

export function createCodeChallenge(verifier: string): string {
  return crypto.createHash('sha256').update(verifier).digest('base64url');
}

export function createOAuthState(): string {
  return crypto.randomBytes(16).toString('base64url');
}

export function buildGoogleAuthUrl(params: {
  clientId: string;
  redirectUri: string;
  state: string;
  codeChallenge: string;
}): string {
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  url.searchParams.set('client_id', params.clientId);
  url.searchParams.set('redirect_uri', params.redirectUri);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('scope', 'openid email profile');
  url.searchParams.set('code_challenge', params.codeChallenge);
  url.searchParams.set('code_challenge_method', 'S256');
  url.searchParams.set('state', params.state);
  url.searchParams.set('prompt', 'select_account');
  return url.toString();
}

export function parseGoogleOAuthCallback(
  callbackUrl: URL,
  expected: { state: string; redirectPath: string }
): { code: string } | { error: string } {
  if (callbackUrl.pathname !== expected.redirectPath) {
    return { error: 'Invalid OAuth callback path.' };
  }
  const error = callbackUrl.searchParams.get('error');
  if (error) {
    const desc = callbackUrl.searchParams.get('error_description') || error;
    if (error === 'access_denied') return { error: 'Google sign-in was cancelled.' };
    return { error: `Google sign-in failed: ${desc}` };
  }
  const state = callbackUrl.searchParams.get('state') ?? '';
  const code = callbackUrl.searchParams.get('code') ?? '';
  if (!state || !expected.state || !safeEqual(state, expected.state)) {
    return { error: 'Google sign-in state mismatch. Please try again.' };
  }
  if (!code.trim()) {
    return { error: 'Google sign-in did not return an authorization code.' };
  }
  return { code };
}

function safeEqual(a: string, b: string): boolean {
  const aa = Buffer.from(a);
  const bb = Buffer.from(b);
  if (aa.length !== bb.length) return false;
  return crypto.timingSafeEqual(aa, bb);
}

export async function exchangeGoogleAuthCode(params: {
  code: string;
  clientId: string;
  codeVerifier: string;
  redirectUri: string;
  fetchImpl?: typeof fetch;
}): Promise<{ idToken: string } | { error: string }> {
  const fetchImpl = params.fetchImpl ?? fetch;
  const body = new URLSearchParams({
    code: params.code,
    client_id: params.clientId,
    code_verifier: params.codeVerifier,
    redirect_uri: params.redirectUri,
    grant_type: 'authorization_code'
  });
  const res = await fetchImpl('https://oauth2.googleapis.com/token', {
    method: 'POST',
    redirect: 'error',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString()
  });
  const json = (await res.json().catch(() => ({}))) as {
    id_token?: string;
    error?: string;
    error_description?: string;
  };
  if (!res.ok || !json.id_token) {
    const msg = json.error_description || json.error || `HTTP ${res.status}`;
    return { error: `Google token exchange failed: ${msg}` };
  }
  return { idToken: json.id_token };
}
