import { describe, expect, it } from 'vitest';
import indexHtml from '../index.html?raw';
import manifestSource from '../public/manifest.webmanifest?raw';
import robots from '../public/robots.txt?raw';
import serviceWorkerSource from '../public/sw.js?raw';

describe('static web assets', () => {
  it('serves a real robots.txt instead of the SPA HTML fallback', () => {
    expect(robots).toMatch(/^User-agent:\s*\*\s*$/m);
    expect(robots).toMatch(/^(Allow|Disallow):/m);
    expect(robots.toLowerCase()).not.toContain('<!doctype html');
  });

  it('keeps an explicit document language and SEO description', () => {
    expect(indexHtml).toMatch(/<html[^>]+lang="en"/);
    expect(indexHtml).toMatch(/name="description"/);
  });

  it('declares the manifest fields needed for installability', () => {
    const manifest = JSON.parse(manifestSource) as {
      name?: string;
      short_name?: string;
      start_url?: string;
      display?: string;
      icons?: Array<{ sizes?: string; purpose?: string }>;
    };
    expect(manifest.name).toBeTruthy();
    expect(manifest.short_name).toBeTruthy();
    expect(manifest.start_url).toBe('/');
    expect(manifest.display).toBe('standalone');
    const sizes = (manifest.icons ?? []).map((icon) => icon.sizes);
    expect(sizes).toContain('192x192');
    expect(sizes).toContain('512x512');
    expect((manifest.icons ?? []).some((icon) => String(icon.purpose).includes('maskable'))).toBe(true);
  });

  it('keeps the service worker shell cache and offline navigation fallback', () => {
    expect(serviceWorkerSource).toContain("'/index.html'");
    expect(serviceWorkerSource).toContain("caches.match('/index.html')");
    expect(serviceWorkerSource).toContain("event.request.mode === 'navigate'");
    expect(serviceWorkerSource).toContain("url.searchParams.has('key')");
    expect(serviceWorkerSource).toContain("url.searchParams.has('token')");
    expect(serviceWorkerSource).toContain("url.searchParams.has('auth')");
  });
});
