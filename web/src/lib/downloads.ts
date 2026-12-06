export type PlatformId = 'windows-exe' | 'windows-msi' | 'android-apk' | 'macos-dmg' | 'macos-zip' | 'ios-pwa' | 'web';
export type Availability = 'available' | 'coming-soon' | 'unavailable' | 'unsupported';

export interface ReleaseArtifact {
  id: PlatformId;
  platform: string;
  name: string;
  version: string;
  releaseDate?: string;
  arch?: string;
  installerType?: string;
  fileSizeBytes?: number;
  fileSizeLabel?: string;
  sha256?: string;
  /** Direct artifact URL only. Must be a real, verified download URL (never a GitHub release page). */
  downloadUrl: string;
  releaseNotesUrl?: string;
  availability: Availability;
  minOs?: string;
  installSteps: string[];
  note?: string;
}

export interface ReleaseManifest {
  product: string;
  channel: 'stable' | 'beta';
  latestVersion: string;
  releaseDate?: string;
  releaseNotesUrl?: string;
  artifacts: ReleaseArtifact[];
}

function env(name: string): string {
  const v = (import.meta as any).env?.[name];
  return typeof v === 'string' ? v.trim() : '';
}

function bytesLabel(bytes?: number): string | undefined {
  if (!bytes || bytes <= 0) return undefined;
  const mb = bytes / (1024 * 1024);
  return mb >= 1024 ? `${(mb / 1024).toFixed(2)} GB` : `${mb.toFixed(1)} MB`;
}

function isHttpUrl(value: string): boolean {
  try {
    const u = new URL(value);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

/** Never surface GitHub release pages as primary download actions. */
export function isAllowedDirectDownloadUrl(value: string): boolean {
  if (!isHttpUrl(value)) return false;
  try {
    const u = new URL(value);
    const host = u.hostname.toLowerCase();
    const path = u.pathname.toLowerCase();
    // Disallow GitHub release/tag pages (user-facing page). Allow direct release asset downloads.
    if (host === 'github.com') {
      if (/\/releases\/download\//.test(path)) return true; // direct asset download URL (underlying host may be GitHub, but not a release page)
      if (/\/releases\/(tag|latest)(\/|$)/.test(path)) return false;
      if (/\/releases\/?$/.test(path)) return false;
      return false; // avoid repo/blob pages etc.
    }
    // Allow common direct object hosts (e.g. objects.githubusercontent.com) and SORA-hosted/other HTTPS URLs.
    return true;
  } catch {
    return false;
  }
}

export function normalizeManifest(input: unknown): ReleaseManifest | null {
  if (!input || typeof input !== 'object') return null;
  const m = input as any;
  if (typeof m.latestVersion !== 'string' || !Array.isArray(m.artifacts)) return null;
  const artifacts: ReleaseArtifact[] = m.artifacts
    .filter((a: any) => a && typeof a === 'object' && typeof a.id === 'string' && typeof a.platform === 'string')
    .map((a: any) => {
      const downloadUrl = typeof a.downloadUrl === 'string' ? a.downloadUrl.trim() : '';
      const allowed = isAllowedDirectDownloadUrl(downloadUrl);
      const availability: Availability = a.availability === 'available' && allowed ? 'available' : (a.availability === 'coming-soon' ? 'coming-soon' : (a.availability === 'unsupported' ? 'unsupported' : 'unavailable'));
      return {
        id: a.id,
        platform: String(a.platform),
        name: String(a.name ?? a.platform ?? a.id),
        version: typeof a.version === 'string' ? a.version : m.latestVersion,
        releaseDate: typeof a.releaseDate === 'string' ? a.releaseDate : m.releaseDate,
        arch: typeof a.arch === 'string' ? a.arch : undefined,
        installerType: typeof a.installerType === 'string' ? a.installerType : undefined,
        fileSizeBytes: typeof a.fileSizeBytes === 'number' ? a.fileSizeBytes : undefined,
        fileSizeLabel: typeof a.fileSizeLabel === 'string' ? a.fileSizeLabel : bytesLabel(a.fileSizeBytes),
        sha256: typeof a.sha256 === 'string' ? a.sha256 : undefined,
        downloadUrl: allowed ? downloadUrl : '',
        releaseNotesUrl: typeof a.releaseNotesUrl === 'string' ? a.releaseNotesUrl : (typeof m.releaseNotesUrl === 'string' ? m.releaseNotesUrl : undefined),
        availability,
        minOs: typeof a.minOs === 'string' ? a.minOs : undefined,
        installSteps: Array.isArray(a.installSteps) ? a.installSteps.filter((s: any) => typeof s === 'string') : [],
        note: typeof a.note === 'string' ? a.note : undefined,
      } as ReleaseArtifact;
    });
  return {
    product: typeof m.product === 'string' ? m.product : 'SORA',
    channel: m.channel === 'beta' ? 'beta' : 'stable',
    latestVersion: m.latestVersion,
    releaseDate: typeof m.releaseDate === 'string' ? m.releaseDate : undefined,
    releaseNotesUrl: typeof m.releaseNotesUrl === 'string' ? m.releaseNotesUrl : undefined,
    artifacts,
  };
}

export function getConfiguredManifestUrl(): string {
  return env('VITE_RELEASE_MANIFEST_URL');
}

export async function fetchReleaseManifest(): Promise<ReleaseManifest | null> {
  const configured = getConfiguredManifestUrl();
  const candidates = [configured, '/releases/latest.json'].filter((v, i, arr) => !!v && arr.indexOf(v) === i);
  for (const url of candidates) {
    if (!isHttpUrl(url) && !url.startsWith('/')) continue;
    try {
      const res = await fetch(url, { headers: { 'accept': 'application/json' }, cache: 'no-store' });
      if (!res.ok) continue;
      const json = await res.json();
      const normalized = normalizeManifest(json);
      if (normalized) return normalized;
    } catch {
      // try next candidate
    }
  }
  return null;
}

export function getFallbackManifest(): ReleaseManifest {
  const version = env('VITE_RELEASE_VERSION') || '1.0.0';
  const releaseNotesUrl = env('VITE_RELEASE_NOTES_URL') || undefined;
  const winExe = env('VITE_WINDOWS_EXE_DOWNLOAD_URL') || env('VITE_WINDOWS_DOWNLOAD_URL');
  const winMsi = env('VITE_WINDOWS_MSI_DOWNLOAD_URL');
  const android = env('VITE_ANDROID_DOWNLOAD_URL');
  const macDmg = env('VITE_MACOS_DMG_DOWNLOAD_URL') || env('VITE_MACOS_DOWNLOAD_URL');
  const macZip = env('VITE_MACOS_ZIP_DOWNLOAD_URL');

  const mk = (a: Omit<ReleaseArtifact, 'availability' | 'downloadUrl'> & { downloadUrl: string; availability?: Availability }): ReleaseArtifact => {
    const allowed = isAllowedDirectDownloadUrl(a.downloadUrl);
    return { ...a, downloadUrl: allowed ? a.downloadUrl : '', availability: a.availability ?? (allowed && a.downloadUrl ? 'available' : 'unavailable') };
  };

  return {
    product: 'SORA',
    channel: 'stable',
    latestVersion: version,
    releaseNotesUrl,
    artifacts: [
      mk({
        id: 'windows-exe', platform: 'Windows', name: 'Windows Installer (EXE)', version, arch: 'x64', installerType: 'NSIS .exe',
        // Local unsigned artifacts exist in windows/release (not published). No direct URL configured.
        fileSizeLabel: '139.9 MB (local unsigned build)',
        sha256: '74293477F63F9D0FD80500CC5817524C87C1ED8C63B6A23729D1EB25FE1FB96E',
        downloadUrl: winExe, releaseNotesUrl,
        minOs: 'Windows 10+ (x64)',
        installSteps: ['Click Download to get the Windows EXE installer.', 'Run the installer. Windows SmartScreen may warn for unsigned builds.', 'Launch SORA and sign in.'],
        note: winExe ? 'Direct download uses a configured SORA URL. Verify checksum before install.' : 'Rebuilt locally (unsigned NSIS EXE) and smoke-tested (install/launch/uninstall) in this worktree, but no public verified download URL is configured. Direct download stays disabled until a verified artifact is published.',
      }),
      mk({
        id: 'windows-msi', platform: 'Windows', name: 'Windows Installer (MSI)', version, arch: 'x64', installerType: 'MSI',
        fileSizeLabel: '145.4 MB (local unsigned build)',
        sha256: '057728A2C1929818F08EAD3393AA40CFC76E113AB8136FB34CD25F4374A4D9B6',
        downloadUrl: winMsi, releaseNotesUrl,
        minOs: 'Windows 10+ (x64)',
        installSteps: ['Click Download to get the MSI installer.', 'Run the MSI and follow installer prompts.', 'Launch SORA and sign in.'],
        note: winMsi ? 'Direct download uses a configured SORA URL. Verify checksum before install.' : 'Rebuilt locally (unsigned MSI) in this worktree; no public verified download URL is configured. Direct download stays disabled until a verified artifact is published.',
      }),
      mk({
        id: 'android-apk', platform: 'Android', name: 'Android APK', version, arch: 'Android (APK)', installerType: 'APK',
        downloadUrl: android, releaseNotesUrl,
        minOs: 'Android 7.0+ (minSdk 24)',
        installSteps: ['Download the APK from the official SORA download button.', 'Allow install from trusted source if prompted.', 'Open SORA and sign in.'],
        note: android ? 'Direct download uses a configured SORA URL. Verify checksum/signature before install.' : 'Android source/Gradle release config exists (applicationId com.aistudio.sora.kxmzqr, minSdk 24, targetSdk 36, versionName 1.0/versionCode 1), but no signed release APK was built in this environment (no JDK/Android SDK/Gradle runtime available; release keystore/signing env not configured). Direct download stays disabled until a verified signed APK is published.',
      }),
      mk({
        id: 'macos-dmg', platform: 'macOS', name: 'macOS (DMG)', version, arch: 'Apple Silicon / Intel (when built)', installerType: 'DMG',
        downloadUrl: macDmg, releaseNotesUrl,
        minOs: 'macOS (target to be verified)',
        installSteps: ['Download the DMG from the official SORA download button.', 'Open the DMG and install SORA.', 'If unsigned/unnotarized, Gatekeeper may block launch until Apple signing/notarization is configured.'],
        note: macDmg ? 'Direct download uses a configured release URL. Verify signing/notarization.' : 'macOS DMG/ZIP packaging targets were added locally, but no macOS artifact has been built/verified on this Windows environment and no public URL is configured. Requires macOS runner + Apple Developer ID signing/notarization.',
        availability: macDmg ? undefined : 'unsupported',
      }),
      mk({
        id: 'macos-zip', platform: 'macOS', name: 'macOS (ZIP)', version, arch: 'Apple Silicon / Intel (when built)', installerType: 'ZIP',
        downloadUrl: macZip, releaseNotesUrl,
        minOs: 'macOS (target to be verified)',
        installSteps: ['Download the ZIP from the official SORA download button.', 'Unzip and move SORA to Applications.', 'If unsigned/unnotarized, Gatekeeper may block launch until Apple signing/notarization is configured.'],
        note: macZip ? 'Direct download uses a configured release URL. Verify signing/notarization.' : 'macOS ZIP target configured locally but no verified artifact/public URL exists.',
        availability: macZip ? undefined : 'unsupported',
      }),
      mk({
        id: 'ios-pwa', platform: 'iPhone & iPad', name: 'SORA Web App (PWA)', version, installerType: 'Safari Add to Home Screen',
        downloadUrl: '', releaseNotesUrl,
        installSteps: ['Open SORA in Safari on iPhone/iPad.', 'Tap Share.', 'Tap “Add to Home Screen”.', 'Open SORA from your Home Screen and sign in.'],
        note: 'No native iOS App Store app is claimed. PWA install is the supported path.',
        availability: 'available',
      }),
      mk({
        id: 'web', platform: 'Web', name: 'SORA Web App', version, installerType: 'Browser / PWA',
        downloadUrl: '', releaseNotesUrl,
        installSteps: ['Open SORA in a modern browser.', 'Sign in to your workspace.', 'Optionally install from your browser menu.'],
        note: 'Available now. Uses the same authenticated workspace.',
        availability: 'available',
      }),
    ],
  };
}
