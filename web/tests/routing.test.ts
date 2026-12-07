import { describe, expect, it } from 'vitest';
import pagesRedirects from '../public/_redirects?raw';
import { appPathForSection, getAppSection, getLoginDestination, getRoutePage, resolveRoute, safeAppDestination } from '../src/routing';

describe('SŌRA public and authenticated routing', () => {
  it('serves the public landing page at the root for signed-out and signed-in users', () => {
    expect(resolveRoute({ pathname: '/', search: '', hash: '' }, false)).toEqual({ page: 'landing' });
    expect(resolveRoute({ pathname: '/', search: '', hash: '' }, true)).toEqual({ page: 'landing' });
  });

  it('keeps sign-in public and sends an authenticated user to the app without a return path', () => {
    expect(resolveRoute({ pathname: '/login', search: '', hash: '' }, false)).toEqual({ page: 'login' });
    expect(resolveRoute({ pathname: '/login', search: '', hash: '' }, true)).toEqual({ page: 'redirect', to: '/app' });
  });

  it('protects the app and preserves the requested path, query, and hash through login', () => {
    const resolution = resolveRoute({ pathname: '/app/library', search: '?book=physics', hash: '#chapter-2' }, false);
    expect(resolution.page).toBe('redirect');
    if (resolution.page !== 'redirect') throw new Error('Expected protected route redirect');
    const login = new URL(resolution.to, 'https://sora.invalid');
    expect(login.pathname).toBe('/login');
    expect(getLoginDestination(login.search)).toBe('/app/library?book=physics#chapter-2');
  });

  it('returns an authenticated user to a safe intended destination and blocks open redirects', () => {
    expect(resolveRoute({ pathname: '/login', search: '?next=%2Fapp%3Ftab%3Dreader', hash: '' }, true))
      .toEqual({ page: 'redirect', to: '/app?tab=reader' });
    expect(safeAppDestination('https://evil.example/app')).toBe('/app');
    expect(safeAppDestination('//evil.example/app')).toBe('/app');
    expect(safeAppDestination('/login')).toBe('/app');
  });

  it('distinguishes application routes from similarly named public paths', () => {
    expect(getRoutePage('/app/')).toBe('app');
    expect(getRoutePage('/app/analytics')).toBe('app');
    expect(getAppSection('/app/analytics')).toBe('analytics');
    expect(appPathForSection('reader')).toBe('/app/reader');
    expect(getRoutePage('/application')).toBe('not-found');
    expect(getRoutePage('/app/not-a-section')).toBe('app');
    expect(resolveRoute({ pathname: '/app/not-a-section', search: '', hash: '' }, false).page).toBe('redirect');
    expect(resolveRoute({ pathname: '/app/not-a-section', search: '', hash: '' }, true).page).toBe('not-found');
    expect(getRoutePage('/unknown')).toBe('not-found');
  });

  it('ships a Cloudflare Pages fallback for direct route loads and refreshes', () => {
    expect(pagesRedirects.trim()).toBe('/* /index.html 200');
  });
});
