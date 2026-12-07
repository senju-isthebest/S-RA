import { useEffect, useRef, useState } from 'react';

interface GoogleTokenResponse {
  access_token?: string;
  error?: string;
}
interface GooglePopupError { type: 'popup_failed_to_open' | 'popup_closed' | 'unknown' | string; }
interface GoogleTokenClient {
  requestAccessToken(options?: { prompt?: string }): void;
}
interface GoogleIdentityApi {
  initTokenClient(options: {
    client_id: string;
    scope: string;
    callback: (response: GoogleTokenResponse) => void;
    error_callback: (error: GooglePopupError) => void;
  }): GoogleTokenClient;
}
declare global {
  interface Window { google?: { accounts?: { oauth2?: GoogleIdentityApi } }; }
}

export function GoogleSignInButton({
  clientId, lang, disabled, onCredential, onBusyChange, onError
}: {
  clientId: string;
  lang: 'en' | 'ar';
  disabled: boolean;
  onCredential: (accessToken: string) => void;
  onBusyChange: (busy: boolean) => void;
  onError: (message: string) => void;
}) {
  const clientRef = useRef<GoogleTokenClient | null>(null);
  const busyRef = useRef(false);
  const onCredentialRef = useRef(onCredential);
  const onBusyChangeRef = useRef(onBusyChange);
  const onErrorRef = useRef(onError);
  const [ready, setReady] = useState(Boolean(window.google?.accounts?.oauth2));
  const [busy, setBusy] = useState(false);
  onCredentialRef.current = onCredential;
  onBusyChangeRef.current = onBusyChange;
  onErrorRef.current = onError;

  useEffect(() => {
    if (!disabled && busyRef.current) {
      busyRef.current = false;
      setBusy(false);
    }
  }, [disabled]);

  useEffect(() => {
    if (!clientId) return;
    let cancelled = false;
    let script = document.getElementById('google-identity-services') as HTMLScriptElement | null;
    const initialize = () => {
      const oauth = window.google?.accounts?.oauth2;
      if (!oauth || cancelled) return;
      clientRef.current = oauth.initTokenClient({
        client_id: clientId,
        scope: 'openid email profile',
        callback: (response) => {
          if (response.access_token) {
            // The Google access token is exchanged immediately with Firebase and is never stored.
            onCredentialRef.current(response.access_token);
          } else {
            busyRef.current = false;
            setBusy(false);
            onBusyChangeRef.current(false);
            onErrorRef.current(response.error === 'access_denied'
              ? (lang === 'ar' ? 'تم إلغاء تسجيل الدخول باستخدام Google.' : 'Google sign-in was cancelled.')
              : (lang === 'ar' ? 'تعذر تسجيل الدخول باستخدام Google. حاول مرة أخرى.' : 'Google sign-in failed. Please try again.'));
          }
        },
        error_callback: (error) => {
          busyRef.current = false;
          setBusy(false);
          onBusyChangeRef.current(false);
          const message = error.type === 'popup_closed'
            ? (lang === 'ar' ? 'أُغلقت نافذة Google قبل اكتمال تسجيل الدخول.' : 'Google sign-in was cancelled when the popup was closed.')
            : error.type === 'popup_failed_to_open'
              ? (lang === 'ar' ? 'تعذر فتح نافذة Google المنبثقة. اسمح بالنوافذ المنبثقة ثم حاول مجدداً.' : 'Google could not open a popup. Allow popups and try again.')
              : (lang === 'ar' ? 'تعذر بدء تسجيل الدخول باستخدام Google.' : 'Google sign-in could not start.');
          onErrorRef.current(message);
        }
      });
      setReady(true);
    };

    if (window.google?.accounts?.oauth2) {
      initialize();
      return () => { cancelled = true; };
    }
    if (!script) {
      script = document.createElement('script');
      script.id = 'google-identity-services';
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
    }
    const onLoad = () => initialize();
    const onScriptError = () => {
      setReady(false);
      onErrorRef.current(lang === 'ar'
        ? 'تعذر تحميل خدمة تسجيل الدخول من Google. تحقق من اتصالك وحاول مجدداً.'
        : 'Google sign-in could not load. Check your connection and try again.');
    };
    script.addEventListener('load', onLoad, { once: true });
    script.addEventListener('error', onScriptError, { once: true });
    if (!script.isConnected) document.head.appendChild(script);
    return () => {
      cancelled = true;
      script?.removeEventListener('load', onLoad);
      script?.removeEventListener('error', onScriptError);
    };
  }, [clientId, lang]);

  const startSignIn = () => {
    if (disabled || busyRef.current) return;
    if (!clientRef.current) {
      onErrorRef.current(lang === 'ar' ? 'خدمة Google غير جاهزة بعد. حاول مجدداً.' : 'Google sign-in is still loading. Try again shortly.');
      return;
    }
    busyRef.current = true;
    setBusy(true);
    onBusyChangeRef.current(true);
    try {
      clientRef.current.requestAccessToken();
    } catch {
      busyRef.current = false;
      setBusy(false);
      onBusyChangeRef.current(false);
      onErrorRef.current(lang === 'ar' ? 'تعذر بدء تسجيل الدخول باستخدام Google.' : 'Google sign-in could not start.');
    }
  };

  if (!clientId) return <p className="auth-provider-note">{lang === 'ar' ? 'يتطلب تسجيل الدخول باستخدام Google إعداد VITE_FIREBASE_GOOGLE_CLIENT_ID.' : 'Google sign-in needs VITE_FIREBASE_GOOGLE_CLIENT_ID in the web environment.'}</p>;
  return (
    <button className="google-signin-button" type="button" onClick={startSignIn} disabled={disabled || busy || !ready}>
      <svg aria-hidden="true" viewBox="0 0 48 48" className="google-mark">
        <path fill="#4285F4" d="M43.6 24.5c0-1.4-.1-2.8-.4-4.1H24v7.8h11a9.4 9.4 0 0 1-4.1 6.2v5.1h6.7c3.9-3.6 6-8.8 6-15Z" />
        <path fill="#34A853" d="M24 44c5.5 0 10.1-1.8 13.5-4.8l-6.7-5.1c-1.9 1.3-4.1 2-6.8 2-5.2 0-9.6-3.5-11.2-8.2H5.9v5.2A20 20 0 0 0 24 44Z" />
        <path fill="#FBBC05" d="M12.8 27.9a12 12 0 0 1 0-7.8v-5.2H5.9a20 20 0 0 0 0 18.2l6.9-5.2Z" />
        <path fill="#EA4335" d="M24 11.9c3 0 5.7 1 7.8 3.1l5.8-5.8C34.1 6 29.5 4 24 4A20 20 0 0 0 5.9 14.9l6.9 5.2c1.6-4.7 6-8.2 11.2-8.2Z" />
      </svg>
      <span>{busy ? (lang === 'ar' ? 'جارٍ الاتصال بـ Google…' : 'Connecting to Google…') : (lang === 'ar' ? 'المتابعة باستخدام Google' : 'Continue with Google')}</span>
    </button>
  );
}
