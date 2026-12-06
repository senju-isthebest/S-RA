import { useEffect, useMemo, useState } from 'react';
import type { AppLanguage } from '../types/sora';
import { fetchReleaseManifest, getFallbackManifest, type ReleaseArtifact, type ReleaseManifest } from '../lib/downloads';

interface Props {
  lang: AppLanguage;
  onLangChange: (lang: AppLanguage) => void;
  onNavigate: (route: 'home' | 'download' | 'app') => void;
  onContinueWeb: () => void;
  isAuthed: boolean;
}

const copy = {
  en: {
    back: '← Back to home',
    eyebrow: 'DOWNLOAD SORA',
    title: 'Download SORA',
    sub: 'Choose your platform and download SORA directly. No account, no external release page, no extra steps.',
    webAction: 'Open Web App',
    download: 'Download',
    downloadStarted: 'Download started',
    releaseNotes: 'Release notes',
    howToInstall: 'How to install',
    available: 'Available',
    comingSoon: 'Coming soon',
    unavailable: 'Not available yet',
    unsupported: 'Not supported yet',
    version: 'Version',
    arch: 'Architecture',
    type: 'Installer',
    size: 'Size',
    sha256: 'SHA-256',
    minOs: 'Compatibility',
    notes: 'Status',
    trustTitle: 'Direct & verified',
    trustBody: 'Download buttons are enabled only when a real, verified SORA artifact URL is configured. If a platform is not published yet, SORA shows an honest status instead of a broken link.',
    checksumNote: 'After download, you can verify the file using the SHA-256 checksum shown here.',
  },
  ar: {
    back: '→ الرجوع للرئيسية',
    eyebrow: 'تحميل SORA',
    title: 'حمّل SORA',
    sub: 'اختر منصتك وحمّل SORA مباشرة. بدون حساب، وبدون صفحة إصدار خارجية، وبدون خطوات إضافية.',
    webAction: 'افتح تطبيق الويب',
    download: 'تحميل',
    downloadStarted: 'بدأ التحميل',
    releaseNotes: 'ملاحظات الإصدار',
    howToInstall: 'طريقة التثبيت',
    available: 'متاح',
    comingSoon: 'قريبًا',
    unavailable: 'غير متاح بعد',
    unsupported: 'غير مدعوم بعد',
    version: 'الإصدار',
    arch: 'المعمارية',
    type: 'نوع المثبّت',
    size: 'الحجم',
    sha256: 'SHA-256',
    minOs: 'التوافق',
    notes: 'الحالة',
    trustTitle: 'تحميل مباشر وموثّق',
    trustBody: 'يتم تفعيل أزرار التحميل فقط عند وجود رابط ملف SORA حقيقي ومُتحقق منه. إذا لم تكن المنصة منشورة بعد، تعرض SORA حالة واضحة بدل رابط معطّل.',
    checksumNote: 'بعد التحميل يمكنك التحقق من الملف باستخدام بصمة SHA-256 المعروضة هنا.',
  }
} as const;

type Copy = (typeof copy)[keyof typeof copy];
function statusLabel(t: Copy, availability: string) {
  if (availability === 'available') return t.available;
  if (availability === 'coming-soon') return t.comingSoon;
  if (availability === 'unsupported') return t.unsupported;
  return t.unavailable;
}

function formatSize(bytes?: number, fallback?: string) {
  if (fallback) return fallback;
  if (!bytes || bytes <= 0) return '—';
  const mb = bytes / (1024 * 1024);
  return mb >= 1024 ? `${(mb / 1024).toFixed(2)} GB` : `${mb.toFixed(1)} MB`;
}

function isDirectArtifact(a: ReleaseArtifact) {
  return a.availability === 'available' && /^https?:\/\//.test(a.downloadUrl);
}

export function DownloadPage({ lang, onLangChange, onNavigate, onContinueWeb, isAuthed }: Props) {
  const t = copy[lang];
  const [manifest, setManifest] = useState<ReleaseManifest>(getFallbackManifest());
  const [started, setStarted] = useState<Record<string, boolean>>({});

  useEffect(() => {
    let active = true;
    void fetchReleaseManifest().then((m) => { if (active && m) setManifest(m); });
    return () => { active = false; };
  }, []);

  const groups = useMemo(() => {
    const artifacts = manifest.artifacts;
    return [
      { id: 'windows', title: lang === 'ar' ? 'Windows' : 'Windows', items: artifacts.filter(a => a.id === 'windows-exe' || a.id === 'windows-msi') },
      { id: 'android', title: lang === 'ar' ? 'Android' : 'Android', items: artifacts.filter(a => a.id === 'android-apk') },
      { id: 'macos', title: lang === 'ar' ? 'macOS' : 'macOS', items: artifacts.filter(a => a.id === 'macos-dmg' || a.id === 'macos-zip') },
      { id: 'ios', title: lang === 'ar' ? 'iPhone & iPad' : 'iPhone & iPad', items: artifacts.filter(a => a.id === 'ios-pwa') },
      { id: 'web', title: lang === 'ar' ? 'الويب' : 'Web', items: artifacts.filter(a => a.id === 'web') },
    ].filter(g => g.items.length > 0);
  }, [manifest, lang]);

  const markStarted = (id: string) => setStarted(s => ({ ...s, [id]: true }));

  return (
    <div className="inferno-site" data-theme="dark">
      <header className="site-nav">
        <button className="site-brand" onClick={() => onNavigate('home')} aria-label="SORA home">
          <span className="brand-mark" aria-hidden="true">✦</span><span className="brand-word">SORA</span>
        </button>
        <div className="site-nav-actions">
          <div className="lang-switch" aria-label="Language">
            <button type="button" className={lang === 'en' ? 'active' : ''} onClick={() => onLangChange('en')}>EN</button>
            <button type="button" className={lang === 'ar' ? 'active' : ''} onClick={() => onLangChange('ar')}>AR</button>
          </div>
          <button type="button" className="btn-inferno" onClick={onContinueWeb}>{isAuthed ? (lang === 'ar' ? 'فتح مساحة الدراسة' : 'Open Workspace') : t.webAction}</button>
        </div>
      </header>
      <main className="page-main">
        <div className="page-hero">
          <button type="button" className="back-link" onClick={() => onNavigate('home')}>{t.back}</button>
          <p className="eyebrow"><span className="eyebrow-line" aria-hidden="true" />{t.eyebrow}</p>
          <h1 className="page-title">{t.title}</h1>
          <p className="page-sub">{t.sub}</p>
          <div className="release-meta-row" aria-label="Release metadata">
            <span className="pill available">{t.version}: {manifest.latestVersion}</span>
            {manifest.releaseDate ? <span className="pill">{manifest.releaseDate}</span> : null}
          </div>
        </div>

        {groups.map((group) => (
          <section key={group.id} className="download-group" aria-labelledby={`dl-${group.id}`}>
            <div className="download-group-head">
              <h2 id={`dl-${group.id}`}>{group.title}</h2>
            </div>
            <div className="download-grid">
              {group.items.map((item) => {
                const direct = isDirectArtifact(item);
                const isWeb = item.id === 'web' || item.id === 'ios-pwa';
                return (
                  <article key={item.id} className={`download-card ${item.id === 'web' ? 'featured' : ''}`}>
                    <div className="download-card-top">
                      <div className="platform-icon" aria-hidden="true">{item.id.startsWith('windows') ? '🪟' : item.id === 'android-apk' ? '🤖' : item.id.startsWith('macos') ? '🍎' : item.id === 'ios-pwa' ? '📱' : '🌐'}</div>
                      <span className={`pill ${direct || (isWeb && item.availability === 'available') ? 'available' : ''}`}>{statusLabel(t, item.availability)}</span>
                    </div>
                    <h3>{item.name}</h3>
                    <p>{item.note || ''}</p>
                    <div className="download-meta">
                      <span><strong>{t.version}:</strong> {item.version}</span>
                      <span><strong>{t.type}:</strong> {item.installerType || '—'}</span>
                      {item.arch && <span><strong>{t.arch}:</strong> {item.arch}</span>}
                      <span><strong>{t.size}:</strong> {formatSize(item.fileSizeBytes, item.fileSizeLabel)}</span>
                      {item.minOs && <span><strong>{t.minOs}:</strong> {item.minOs}</span>}
                    </div>
                    {item.sha256 ? <div className="checksum-row"><strong>{t.sha256}:</strong> <code>{item.sha256}</code></div> : null}
                    <details className="install-details">
                      <summary>{t.howToInstall}</summary>
                      <ol className="ios-steps">{item.installSteps.map((s) => <li key={s}>{s}</li>)}</ol>
                    </details>

                    {isWeb ? (
                      <button type="button" className={item.id === 'web' ? 'btn-inferno btn-full' : 'btn-glass btn-full'} onClick={onContinueWeb}>{t.webAction}</button>
                    ) : direct ? (
                      <a className="btn-inferno btn-full" href={item.downloadUrl} rel="noopener noreferrer" download onClick={() => markStarted(item.id)}>
                        {started[item.id] ? t.downloadStarted : t.download}
                      </a>
                    ) : (
                      <button type="button" className="btn-glass btn-full" disabled aria-disabled="true">{t.download}</button>
                    )}

                    {started[item.id] && direct ? <p className="download-started-note" role="status">{t.downloadStarted}. {t.checksumNote}</p> : null}
                    {item.releaseNotesUrl && (direct || item.availability === 'available') && (
                      <p style={{ marginTop: 10 }}><a className="back-link" href={item.releaseNotesUrl} rel="noopener noreferrer">{t.releaseNotes}</a></p>
                    )}
                  </article>
                );
              })}
            </div>
          </section>
        ))}

        <div className="note-card">
          <strong>{t.trustTitle}</strong>
          <p>{t.trustBody}</p>
        </div>
      </main>
    </div>
  );
}
