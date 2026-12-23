import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import releaseManifest from '../public/releases/latest.json';
import { LandingPage } from '../src/components/RestoredLandingPage';

describe('restored public landing page', () => {
  it('renders the recovered hero and all original supporting sections', () => {
    const html = renderToStaticMarkup(createElement(LandingPage, {
      lang: 'en',
      onLangChange: vi.fn(),
      onNavigate: vi.fn(),
      isAuthed: false
    }));

    for (const text of [
      'Study with fire.',
      'Learn with clarity.',
      'SORA Workspace',
      'Built for real studying',
      'How it works',
      'One study identity, multiple platforms',
      'Choose your platform',
      'Questions, answered clearly',
      'Ready to study smarter?'
    ]) expect(html).toContain(text);

    for (const id of ['features', 'how', 'platforms', 'downloads', 'faq']) {
      expect(html).toContain(`id="${id}"`);
      expect(html).toContain(`href="#${id}"`);
    }
    expect(html).toContain('Continue on Web');
    expect(html).toContain('dir="ltr"');
    expect(html).toContain('class="download-grid"');
    expect(html.match(/class="download-card"/g)).toHaveLength(3);
  });

  it('renders RTL Arabic copy and only available release assets with real URLs', () => {
    const html = renderToStaticMarkup(createElement(LandingPage, {
      lang: 'ar',
      onLangChange: vi.fn(),
      onNavigate: vi.fn(),
      isAuthed: false
    }));
    const availableAssets = releaseManifest.artifacts.filter((asset) => asset.availability === 'available' && asset.downloadUrl);

    expect(html).toContain('dir="rtl"');
    expect(html).toContain('ادرس بتركيز.');
    expect(html).toContain('المتابعة على الويب');
    for (const asset of availableAssets) expect(html).toContain(`href="${asset.downloadUrl}"`);
    expect(html).not.toContain('href=""');
  });

  it('offers Mac web access without inventing a native download and renders the iPhone install guide', () => {
    const html = renderToStaticMarkup(createElement(LandingPage, {
      lang: 'en',
      onLangChange: vi.fn(),
      onNavigate: vi.fn(),
      isAuthed: false
    }));
    const verifiedMacAssets = releaseManifest.artifacts.filter((asset) =>
      asset.platform === 'macOS' && asset.availability === 'available' && asset.downloadUrl && /^[a-f\d]{64}$/i.test(asset.sha256 || '')
    );

    expect(html).toContain('class="platform-card platform-card-macos"');
    expect(html).toContain('Use SŌRA on Mac');
    expect(html).toContain('No native macOS installer is published');
    expect(html).toContain('class="platform-card platform-card-ios"');
    expect(html).toContain('Add to iPhone');
    expect(html).toContain('class="ios-guide-dialog"');
    expect(html).toContain('This is not an App Store download.');
    expect(html).toContain(`href="https://sorahub.pages.dev/"`);
    expect(html).toContain('Open SŌRA in Safari');
    expect(html.match(/class="ios-guide-step"/g)).toHaveLength(8);
    if (verifiedMacAssets.length === 0) {
      expect(html).not.toContain('href="https://github.com/senju-isthebest/S-RA/releases/download/v1.0.0/macOS');
    }
  });

  it('advertises the v1.0.3 Android release while preserving Windows downloads', () => {
    expect(releaseManifest.latestVersion).toBe('1.0.3');
    expect(releaseManifest.releaseNotesUrl).toBe('https://github.com/senju-isthebest/S-RA/releases/tag/v1.0.3');

    const android = releaseManifest.artifacts.find((asset) => asset.id === 'android-apk');
    if (!android) throw new Error('Expected Android artifact in release manifest');
    expect(android.version).toBe('1.0.3');
    expect(android.fileSizeBytes).toBe(7077776);
    expect(android.sha256).toBe('C9C62DAA171095EFA152034D46B967210854CC1AE09F024D9A8A0FBE3D93ED38');
    expect(android.downloadUrl).toBe('https://github.com/senju-isthebest/S-RA/releases/download/v1.0.3/app-release.apk');

    const windows = releaseManifest.artifacts.filter((asset) => asset.id.startsWith('windows-'));
    expect(windows.map((asset) => asset.downloadUrl)).toEqual([
      'https://github.com/senju-isthebest/S-RA/releases/download/v1.0.2/SORA-Setup-1.0.2-x64.exe',
      'https://github.com/senju-isthebest/S-RA/releases/download/v1.0.2/SORA-Setup-1.0.2-x64.msi'
    ]);

    const html = renderToStaticMarkup(createElement(LandingPage, {
      lang: 'en',
      onLangChange: vi.fn(),
      onNavigate: vi.fn(),
      isAuthed: false
    }));
    expect(html).toContain('Official SŌRA 1.0.3 release assets.');
    expect(html).toContain(`href="${android.downloadUrl}"`);
  });

  it('localizes the iPhone instructions for Arabic and RTL', () => {
    const html = renderToStaticMarkup(createElement(LandingPage, {
      lang: 'ar',
      onLangChange: vi.fn(),
      onNavigate: vi.fn(),
      isAuthed: false
    }));

    expect(html).toContain('dir="rtl"');
    expect(html).toContain('أضف إلى iPhone');
    expect(html).toContain('أضف SŌRA إلى شاشتك الرئيسية');
    expect(html).toContain('افتح Safari على iPhone أو iPad.');
    expect(html).toContain('مرّر للأسفل واختر «إضافة إلى الشاشة الرئيسية».');
    expect(html).toContain('افتح SŌRA في Safari');
  });

});

