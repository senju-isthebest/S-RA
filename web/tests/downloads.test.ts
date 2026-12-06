import { describe, expect, it } from 'vitest';
import { isAllowedDirectDownloadUrl, normalizeManifest } from '../src/lib/downloads';

describe('download manifest safety', () => {
  it('allows direct https artifact URLs and rejects GitHub release pages', () => {
    expect(isAllowedDirectDownloadUrl('https://example.com/SORA-Setup-1.0.0-x64.exe')).toBe(true);
    expect(isAllowedDirectDownloadUrl('https://github.com/org/repo/releases/download/v1.0.0/SORA-Setup-1.0.0-x64.exe')).toBe(true);
    expect(isAllowedDirectDownloadUrl('https://github.com/org/repo/releases/tag/v1.0.0')).toBe(false);
    expect(isAllowedDirectDownloadUrl('https://github.com/org/repo/releases/latest')).toBe(false);
    expect(isAllowedDirectDownloadUrl('https://github.com/org/repo')).toBe(false);
    expect(isAllowedDirectDownloadUrl('file:///C:/tmp/SORA.exe')).toBe(false);
  });

  it('normalizes manifest and disables non-direct URLs', () => {
    const m = normalizeManifest({
      product: 'SORA',
      latestVersion: '1.0.0',
      artifacts: [
        { id: 'windows-exe', platform: 'Windows', name: 'Windows EXE', version: '1.0.0', downloadUrl: 'https://github.com/org/repo/releases/tag/v1.0.0', availability: 'available' },
        { id: 'windows-msi', platform: 'Windows', name: 'Windows MSI', version: '1.0.0', downloadUrl: 'https://downloads.example.com/SORA.msi', availability: 'available', sha256: 'abc' },
      ]
    });
    expect(m?.latestVersion).toBe('1.0.0');
    expect(m?.artifacts[0].availability).toBe('unavailable');
    expect(m?.artifacts[0].downloadUrl).toBe('');
    expect(m?.artifacts[1].availability).toBe('available');
    expect(m?.artifacts[1].downloadUrl).toContain('SORA.msi');
  });
});
