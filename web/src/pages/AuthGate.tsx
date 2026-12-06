import { useEffect, useRef, useState } from 'react';
import type { AuthSession, AppLanguage } from '../types/sora';
import type { FirebaseWebEnv } from '../sync/firebaseBridge';
import { ensureUserProfile, signInWithEmail, signInWithGoogleIdToken, signUpWithEmail } from '../sync/firebaseBridge';

declare global { interface Window { google?: { accounts?: { id?: { initialize: (cfg: any) => void; renderButton: (el: HTMLElement, cfg: any) => void; prompt: () => void; }; }; }; } }

const GOOGLE_CLIENT_ID = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined)?.trim() || '';

interface Props {
  lang: AppLanguage;
  onLangChange: (lang: AppLanguage) => void;
  firebaseEnv: FirebaseWebEnv;
  firebaseConfigured: boolean;
  onAuthed: (session: AuthSession) => void;
  onBack: () => void;
}

export function AuthGate({ lang, onLangChange, firebaseEnv, firebaseConfigured, onAuthed, onBack }: Props) {
  const ar = lang === 'ar';
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [googleReady, setGoogleReady] = useState(false);
  const googleBtnRef = useRef<HTMLDivElement | null>(null);
  const googleConfigured = Boolean(GOOGLE_CLIENT_ID) && firebaseConfigured;

  useEffect(() => {
    if (!googleConfigured) return;
    const existing = document.querySelector('script[data-sora-gis="1"]') as HTMLScriptElement | null;
    const init = () => {
      if (!window.google?.accounts?.id || !googleBtnRef.current) return;
      window.google.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: async (resp: { credential?: string }) => {
          if (!resp.credential) { setError(ar ? 'لم يتم استلام اعتماد Google.' : 'No Google credential received.'); return; }
          setBusy(true); setError('');
          try {
            const session = await signInWithGoogleIdToken(resp.credential, firebaseEnv);
            await ensureUserProfile(session, firebaseEnv).catch(() => {});
            onAuthed(session);
          } catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            setError(ar ? `فشل تسجيل الدخول عبر Google: ${msg}` : `Google sign-in failed: ${msg}`);
          } finally { setBusy(false); }
        },
        ux_mode: 'popup',
        auto_select: false,
        context: 'signin'
      });
      googleBtnRef.current.innerHTML = '';
      window.google.accounts.id.renderButton(googleBtnRef.current, { theme: 'outline', size: 'large', shape: 'pill', text: 'continue_with', width: 360 });
      setGoogleReady(true);
    };
    if (existing) { if (window.google?.accounts?.id) init(); else existing.addEventListener('load', init, { once: true }); return; }
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true; script.defer = true; script.dataset.soraGis = '1';
    script.onload = init;
    script.onerror = () => setError(ar ? 'تعذر تحميل Google Sign-In. تحقق من الاتصال أو إعدادات النطاق.' : 'Could not load Google Sign-In. Check connection or authorized origin settings.');
    document.head.appendChild(script);
  }, [googleConfigured, firebaseEnv, ar, onAuthed]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseConfigured) { setError(ar ? 'إعدادات Firebase غير مكتملة.' : 'Firebase is not configured.'); return; }
    setBusy(true); setError('');
    try {
      const session = mode === 'signup'
        ? await signUpWithEmail(email, password, displayName || email.split('@')[0] || 'Student', firebaseEnv)
        : await signInWithEmail(email, password, firebaseEnv);
      await ensureUserProfile(session, firebaseEnv).catch(() => {});
      onAuthed(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : (ar ? 'فشل تسجيل الدخول.' : 'Authentication failed.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="inferno-site" data-theme="dark">
      <header className="site-nav">
        <button className="site-brand" onClick={onBack} aria-label="SORA home">
          <span className="brand-mark" aria-hidden="true">◈</span><span className="brand-word">SORA</span>
        </button>
        <div className="site-nav-actions">
          <div className="lang-switch" aria-label="Language">
            <button type="button" className={lang === 'en' ? 'active' : ''} onClick={() => onLangChange('en')}>EN</button>
            <button type="button" className={lang === 'ar' ? 'active' : ''} onClick={() => onLangChange('ar')}>AR</button>
          </div>
        </div>
      </header>
      <main className="auth-page">
        <div className="auth-bg" aria-hidden="true">
          <div className="hero-glow hero-glow-a" />
          <div className="hero-glow hero-glow-b" />
          <div className="hero-grid" />
        </div>
        <div className="auth-card">
          <p className="eyebrow"><span className="eyebrow-line" aria-hidden="true" />{ar ? 'مساحة الدراسة' : 'STUDY WORKSPACE'}</p>
          <h1 className="auth-title">{ar ? 'ادخل إلى SORA' : 'Enter SORA'}</h1>
          <p className="auth-sub">{ar ? 'سجّل الدخول للمتابعة إلى مساحة الدراسة الخاصة بك.' : 'Sign in to continue to your private study workspace.'}</p>

          {!firebaseConfigured && (
            <div className="auth-warning">
              {ar ? 'إعدادات Firebase غير مكتملة في هذا البناء. يلزم ضبط متغيرات VITE_FIREBASE_* قبل تسجيل الدخول السحابي.' : 'Firebase is not configured in this build. Set VITE_FIREBASE_* environment variables before using cloud sign-in.'}
            </div>
          )}

          <div className="auth-tabs">
            <button type="button" className={mode === 'signin' ? 'active' : ''} onClick={() => setMode('signin')}>{ar ? 'تسجيل الدخول' : 'Sign in'}</button>
            <button type="button" className={mode === 'signup' ? 'active' : ''} onClick={() => setMode('signup')}>{ar ? 'إنشاء حساب' : 'Create account'}</button>
          </div>

          <form className="auth-form" onSubmit={submit}>
            {mode === 'signup' && (
              <label><span>{ar ? 'الاسم' : 'Display name'}</span><input value={displayName} onChange={(e) => setDisplayName(e.target.value)} autoComplete="name" placeholder={ar ? 'اسمك' : 'Your name'} /></label>
            )}
            <label><span>{ar ? 'البريد الإلكتروني' : 'Email'}</span><input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" placeholder="you@example.com" /></label>
            <label><span>{ar ? 'كلمة المرور' : 'Password'}</span><input type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} placeholder="••••••••" /></label>
            {error && <div className="auth-error" role="alert">{error}</div>}
            <button type="submit" className="btn-inferno btn-full" disabled={busy || !firebaseConfigured}>
              {busy ? (ar ? 'جارٍ...' : 'Please wait...') : (mode === 'signup' ? (ar ? 'إنشاء حساب' : 'Create account') : (ar ? 'تسجيل الدخول' : 'Sign in'))}
            </button>
          </form>

          <div className="auth-divider"><span>{ar ? 'أو' : 'or'}</span></div>
          <div className="google-auth-wrap">
            {googleConfigured ? (
              <>
                <div ref={googleBtnRef} className="google-btn-host" aria-label={ar ? 'تسجيل الدخول عبر Google' : 'Sign in with Google'} />
                {!googleReady && <div className="muted small">{ar ? 'جارٍ تحميل Google...' : 'Loading Google sign-in...'}</div>}
              </>
            ) : (
              <div className="auth-warning subtle">
                {ar
                  ? 'زر Google يظهر تلقائياً عند ضبط VITE_GOOGLE_CLIENT_ID وتمكين مزود Google في Firebase Auth وإضافة نطاق الموقع في Authorized domains. تسجيل البريد متاح كبديل.'
                  : 'The Google button appears automatically when VITE_GOOGLE_CLIENT_ID is set, the Google provider is enabled in Firebase Auth, and this site origin is added to Firebase Authorized domains. Email sign-in remains available as fallback.'}
              </div>
            )}
          </div>

          <p className="auth-note">
            {ar ? 'يمكنك العودة للموقع العام في أي وقت. تسجيل Google يتطلب إعداد Firebase/Google بشكل صحيح.' : 'You can return to the public site anytime. Google sign-in requires correct Firebase/Google configuration.'}
          </p>
          <button type="button" className="back-link auth-back" onClick={onBack}>{ar ? '← العودة للموقع' : '← Back to site'}</button>
        </div>
      </main>
    </div>
  );
}
