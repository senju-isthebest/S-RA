import type React from 'react';
import type { AppLanguage } from '../types/sora';
import { GoogleSignInButton } from './GoogleSignInButton';

type AuthMode = 'signin' | 'signup';

export function PublicLandingPage({
  lang,
  onLanguageChange,
  onNavigate
}: {
  lang: AppLanguage;
  onLanguageChange: (lang: AppLanguage) => void;
  onNavigate: (path: string) => void;
}) {
  const ar = lang === 'ar';
  const text = ar ? {
    label: 'مساحة دراستك، بإيقاعك',
    title: 'تعلّم بعمق.\nوتقدّم بثقة.',
    intro: 'سُورا مساحة دراسة ذكية تجمع كتبك وملاحظاتك ومراجعتك وأدوات الذكاء الاصطناعي في مكان واحد، مع بقاء عملك منظماً وتحت سيطرتك.',
    start: 'ابدأ التعلّم',
    signIn: 'تسجيل الدخول',
    visualLabel: 'مساحة تعلّم متكاملة',
    visualTitle: 'من القراءة إلى الإتقان',
    visualBody: 'اقرأ، اسأل، راجع، وتابع تقدّمك في مساحة واحدة.',
    book: 'مكتبتك الدراسية',
    focus: 'جلسة تركيز',
    focusValue: 'ابدأ حين تكون مستعداً',
    sectionLabel: 'أدوات تتكامل مع طريقة دراستك',
    sectionTitle: 'كل ما تحتاجه لتتعلّم بوضوح أكبر.',
    features: [
      ['01', 'افهم موادك', 'استورد الكتب والنصوص، واستكشفها مع قارئ وأسئلة مرتبطة بمحتواها.'],
      ['02', 'تدرّب بفاعلية', 'حوّل ما تدرسه إلى اختبارات وبطاقات مراجعة تساعدك على تثبيت المعرفة.'],
      ['03', 'خطّط لتقدّمك', 'نظّم جلساتك ومهامك، وتابع مؤشرات التعلّم من نشاطك الفعلي.'],
      ['04', 'ادرس بطريقتك', 'استخدم أدوات الذكاء الاصطناعي عند الحاجة، أو واصل محلياً مع خيارات الخصوصية.']
    ],
    footer: 'مساحة هادئة لأفكار كبيرة.'
  } : {
    label: 'A study space, at your pace',
    title: 'Learn deeply.\nMove forward.',
    intro: 'SŌRA brings your books, notes, revision, and AI study tools into one focused workspace, while keeping your work organized and in your hands.',
    start: 'Get started',
    signIn: 'Sign in',
    visualLabel: 'YOUR STUDY SPACE',
    visualTitle: 'From reading to mastery',
    visualBody: 'Read, ask, revise, and follow your progress in one place.',
    book: 'Your study library',
    focus: 'Study session',
    focusValue: 'Start when you are ready',
    sectionLabel: 'Tools that work together',
    sectionTitle: 'Everything you need to learn with clarity.',
    features: [
      ['01', 'Understand your material', 'Import books and text, then explore them with a reader and content-aware questions.'],
      ['02', 'Practice with purpose', 'Turn what you study into quizzes and flashcards that help knowledge stick.'],
      ['03', 'Plan your progress', 'Organize sessions and tasks, then follow learning signals from your real activity.'],
      ['04', 'Study your way', 'Use AI study tools when helpful, or keep working locally with privacy controls.']
    ],
    footer: 'A calm space for big ideas.'
  };

  const navigate = (path: string) => (event: React.MouseEvent<HTMLAnchorElement>) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    onNavigate(path);
  };

  return (
    <div className="public-site" dir={ar ? 'rtl' : 'ltr'}>
      <header className="public-header">
        <a className="public-brand" href="/" onClick={navigate('/')} aria-label="SŌRA home">
          <span className="public-brand-mark" aria-hidden="true">✦</span><span>SŌRA</span>
        </a>
        <div className="public-header-actions">
          <div className="public-language" aria-label={ar ? 'اختر اللغة' : 'Choose language'}>
            <button type="button" aria-pressed={lang === 'en'} onClick={() => onLanguageChange('en')}>EN</button>
            <button type="button" aria-pressed={lang === 'ar'} onClick={() => onLanguageChange('ar')}>عربي</button>
          </div>
          <a className="public-signin-link" href="/login" onClick={navigate('/login')}>{text.signIn}</a>
          <a className="public-header-cta" href="/login?mode=signup" onClick={navigate('/login?mode=signup')}>{text.start}<span aria-hidden="true">↗</span></a>
        </div>
      </header>

      <main>
        <section className="public-hero">
          <div className="public-hero-copy">
            <p className="public-eyebrow"><span />{text.label}</p>
            <h1>{text.title.split('\n').map((line, index) => <span key={line}>{index > 0 && <br />}{line}</span>)}</h1>
            <p className="public-intro">{text.intro}</p>
            <div className="public-hero-actions">
              <a className="public-primary-cta" href="/login?mode=signup" onClick={navigate('/login?mode=signup')}>{text.start}<span aria-hidden="true">↗</span></a>
              <a className="public-secondary-cta" href="/login" onClick={navigate('/login')}>{text.signIn}<span aria-hidden="true">→</span></a>
            </div>
            <p className="public-trust-line"><span aria-hidden="true">✧</span>{ar ? 'مساحة دراسة مرنة، بخصوصية واضحة.' : 'Flexible study, with privacy in view.'}</p>
          </div>

          <div className="public-visual" aria-label={text.visualTitle}>
            <div className="public-visual-orbit public-orbit-one" /><div className="public-visual-orbit public-orbit-two" />
            <div className="public-visual-glow" />
            <div className="public-visual-card">
              <div className="public-visual-card-top"><span className="public-visual-dot" /><span>{text.visualLabel}</span><span className="public-visual-spark">✦</span></div>
              <div className="public-book-art" aria-hidden="true"><div className="public-book-cover"><span>SŌRA</span><i /><b /></div><div className="public-book-shadow" /></div>
              <div className="public-visual-card-copy"><h2>{text.visualTitle}</h2><p>{text.visualBody}</p></div>
              <div className="public-visual-mini-row"><div><span className="public-mini-icon">◫</span><span>{text.book}</span></div><div><span className="public-mini-icon">◷</span><span>{text.focus}</span></div></div>
              <div className="public-visual-note"><span>✧</span>{text.focusValue}</div>
            </div>
          </div>
        </section>

        <section className="public-features">
          <div className="public-section-heading"><p className="public-eyebrow"><span />{text.sectionLabel}</p><h2>{text.sectionTitle}</h2></div>
          <div className="public-feature-grid">
            {text.features.map(([number, title, body]) => <article className="public-feature-card" key={number}><span>{number}</span><h3>{title}</h3><p>{body}</p><i aria-hidden="true">✦</i></article>)}
          </div>
        </section>
      </main>

      <footer className="public-footer"><a className="public-brand" href="/" onClick={navigate('/')}><span className="public-brand-mark" aria-hidden="true">✦</span><span>SŌRA</span></a><span>{text.footer}</span></footer>
    </div>
  );
}

export function LoginPage({
  lang,
  onLanguageChange,
  firebaseConfigured,
  googleClientId,
  email,
  onEmailChange,
  password,
  onPasswordChange,
  displayName,
  onDisplayNameChange,
  mode,
  onModeChange,
  showPassword,
  onShowPasswordChange,
  busy,
  message,
  onGoogleCredential,
  onBusyChange,
  onError,
  onSubmit,
  onReset,
  onNavigate
}: {
  lang: AppLanguage;
  onLanguageChange: (lang: AppLanguage) => void;
  firebaseConfigured: boolean;
  googleClientId: string;
  email: string;
  onEmailChange: (value: string) => void;
  password: string;
  onPasswordChange: (value: string) => void;
  displayName: string;
  onDisplayNameChange: (value: string) => void;
  mode: AuthMode;
  onModeChange: (mode: AuthMode) => void;
  showPassword: boolean;
  onShowPasswordChange: (show: boolean) => void;
  busy: boolean;
  message: string;
  onGoogleCredential: (accessToken: string) => void;
  onBusyChange: (busy: boolean) => void;
  onError: (message: string) => void;
  onSubmit: (event: React.FormEvent<HTMLFormElement>) => void;
  onReset: () => void;
  onNavigate: (path: string) => void;
}) {
  const ar = lang === 'ar';
  const navigateHome = (event: React.MouseEvent<HTMLAnchorElement>) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    onNavigate('/');
  };

  return (
    <div className="public-site auth-site" dir={ar ? 'rtl' : 'ltr'}>
      <header className="public-header">
        <a className="public-brand" href="/" onClick={navigateHome}><span className="public-brand-mark" aria-hidden="true">✦</span><span>SŌRA</span></a>
        <div className="public-header-actions">
          <div className="public-language" aria-label={ar ? 'اختر اللغة' : 'Choose language'}>
            <button type="button" aria-pressed={lang === 'en'} onClick={() => onLanguageChange('en')}>EN</button>
            <button type="button" aria-pressed={lang === 'ar'} onClick={() => onLanguageChange('ar')}>عربي</button>
          </div>
          <a className="public-signin-link" href="/" onClick={navigateHome}>{ar ? 'الرئيسية' : 'Home'}</a>
        </div>
      </header>
      <main className="login-layout">
        <section className="login-intro">
          <p className="public-eyebrow"><span />{ar ? 'مساحة تعلّمك بانتظارك' : 'YOUR LEARNING SPACE AWAITS'}</p>
          <h1>{ar ? 'عد إلى دراستك، من حيث توقفت.' : 'Pick up where your learning left off.'}</h1>
          <p>{ar ? 'سجّل الدخول لمتابعة موادك وملاحظاتك وتقدّمك الدراسي.' : 'Sign in to continue with your study materials, notes, and learning progress.'}</p>
          <div className="login-orbit" aria-hidden="true"><span>✦</span><i /><b /></div>
        </section>
        <section className="login-card" aria-labelledby="login-title">
          <p className="login-card-kicker">SŌRA · {ar ? 'مساحة الدراسة' : 'STUDY SPACE'}</p>
          <h2 id="login-title">{mode === 'signin' ? (ar ? 'مرحباً بعودتك' : 'Welcome back') : (ar ? 'أنشئ حسابك' : 'Create your account')}</h2>
          <p className="login-card-intro">{mode === 'signin' ? (ar ? 'سجّل الدخول لمتابعة التعلّم.' : 'Sign in to continue learning.') : (ar ? 'ابدأ مساحة دراستك الشخصية.' : 'Set up your personal study space.')}</p>
          {!firebaseConfigured && <p className="login-config-note" role="status">{ar ? 'تسجيل الدخول السحابي غير مهيأ في هذا البناء. يلزم إعداد Firebase للويب.' : 'Cloud sign-in is not configured in this build. Firebase web settings are required.'}</p>}
          <GoogleSignInButton clientId={googleClientId} lang={lang} disabled={busy || !firebaseConfigured} onCredential={onGoogleCredential} onBusyChange={onBusyChange} onError={onError} />
          <div className="auth-divider"><span>{ar ? 'أو باستخدام البريد الإلكتروني' : 'or continue with email'}</span></div>
          <form className="auth-form" onSubmit={onSubmit}>
            {mode === 'signup' && <><label htmlFor="auth-display-name">{ar ? 'الاسم' : 'Display name'}</label><input id="auth-display-name" autoComplete="name" required value={displayName} onChange={(event) => onDisplayNameChange(event.target.value)} /></>}
            <label htmlFor="auth-email">{ar ? 'البريد الإلكتروني' : 'Email address'}</label>
            <input id="auth-email" type="email" autoComplete="email" required value={email} onChange={(event) => onEmailChange(event.target.value)} placeholder="name@example.com" />
            <label htmlFor="auth-password">{ar ? 'كلمة المرور' : 'Password'}</label>
            <div className="password-field"><input id="auth-password" type={showPassword ? 'text' : 'password'} autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} minLength={6} required value={password} onChange={(event) => onPasswordChange(event.target.value)} /><button type="button" className="password-toggle" onClick={() => onShowPasswordChange(!showPassword)} aria-label={showPassword ? (ar ? 'إخفاء كلمة المرور' : 'Hide password') : (ar ? 'إظهار كلمة المرور' : 'Show password')}>{showPassword ? (ar ? 'إخفاء' : 'Hide') : (ar ? 'إظهار' : 'Show')}</button></div>
            {mode === 'signin' && <button type="button" className="text-action login-reset" disabled={!email.trim() || busy || !firebaseConfigured} onClick={onReset}>{ar ? 'نسيت كلمة المرور؟' : 'Forgot password?'}</button>}
            {message && <p className="login-message" role="status">{message}</p>}
            <button type="submit" className="btn login-submit" disabled={busy || !firebaseConfigured}>{busy ? (ar ? 'جارٍ التحقق…' : 'Signing in…') : mode === 'signin' ? (ar ? 'تسجيل الدخول' : 'Sign in with email') : (ar ? 'إنشاء الحساب' : 'Create account')}</button>
          </form>
          <p className="login-mode-switch">{mode === 'signin' ? (ar ? 'ليس لديك حساب؟' : 'New to SŌRA?') : (ar ? 'لديك حساب بالفعل؟' : 'Already have an account?')} <button type="button" disabled={busy} onClick={() => onModeChange(mode === 'signin' ? 'signup' : 'signin')}>{mode === 'signin' ? (ar ? 'إنشاء حساب' : 'Create an account') : (ar ? 'تسجيل الدخول' : 'Sign in')}</button></p>
        </section>
      </main>
      <footer className="public-footer"><span>{ar ? 'بياناتك الدراسية تبقى تحت سيطرتك.' : 'Your study data stays in your hands.'}</span></footer>
    </div>
  );
}

export function RouteMessage({ lang, title, body }: { lang: AppLanguage; title: string; body: string }) {
  return <main className="route-message" dir={lang === 'ar' ? 'rtl' : 'ltr'}><span className="public-brand-mark" aria-hidden="true">✦</span><h1>{title}</h1><p>{body}</p></main>;
}
