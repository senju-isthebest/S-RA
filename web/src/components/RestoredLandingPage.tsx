import { useEffect, useRef, useState } from 'react';
import type { AppLanguage } from '../types/sora';
import releaseManifest from '../../public/releases/latest.json';
import '../publicLanding.css';

interface LandingProps {
  lang: AppLanguage;
  onLangChange: (lang: AppLanguage) => void;
  onNavigate: (path: string) => void;
  isAuthed: boolean;
}

const copy = {
  en: {
    brand: 'SORA',
    navFeatures: 'Features', navHow: 'How it works', navPlatforms: 'Platforms', navFaq: 'FAQ',
    download: 'Download SORA', continueWeb: 'Continue on Web', openWorkspace: 'Open Workspace',
    eyebrow: 'AI-POWERED STUDY COMPANION',
    workspaceLabel: 'SORA Workspace',
    mockDashboard: 'Dashboard', mockAnalytics: 'Analytics', mockAiStudio: 'AI Studio', mockExams: 'Exams', mockFlashcards: 'Flashcards', mockPlanner: 'Planner',
    mockAiTutor: 'AI Tutor', mockGrounded: 'Grounded answer', mockCited: 'Cited from your pages', mockProgress: 'Progress', mockThisWeek: 'this week', mockFocus: 'Focus', mockDeepSession: 'deep session',
    headline: 'Study with fire.\nLearn with clarity.',
    sub: 'SORA turns your textbooks and notes into a focused learning workspace — with grounded AI tutoring, exams, flashcards, analytics, and planning across Web and Windows.',
    trust1: 'Local-first workspace', trust2: 'Source-grounded AI', trust3: 'English + Arabic',
    featuresTitle: 'Built for real studying', featuresSub: 'Only real capabilities — designed to feel calm, fast, and powerful.',
    howTitle: 'How it works', howSub: 'A simple flow from raw material to real mastery.',
    platformsTitle: 'One study identity, multiple platforms', platformsSub: 'Use SORA where you study. Your account and sync features stay tied to your secure workspace.',
    faqTitle: 'Questions, answered clearly',
    finalTitle: 'Ready to study smarter?',
    finalSub: 'Download SORA or continue on the web. Your workspace stays focused, private by design, and built for deep learning.',
    downloadsTitle: 'Choose your platform',
    downloadsSub: `Official SŌRA ${releaseManifest.latestVersion} release assets. Checksums and installation notes are on the release page.`,
    downloadAction: 'Download',
    releaseNotes: 'Release notes',
    macosDescription: 'No native macOS installer is published for this release. Use the SŌRA web app on your Mac instead.',
    macosNativeDescription: 'Verified native macOS builds are available in the official SŌRA release.',
    macosWebAction: 'Use SŌRA on Mac',
    macosNativeLabel: 'Native download',
    ios: 'iPhone & iPad',
    iosDescription: 'Add SŌRA to your Home Screen from Safari as a web app shortcut. No App Store app is claimed.',
    iosGuideAction: 'Add to iPhone',
    iosGuideTitle: 'Add SŌRA to your Home Screen',
    iosGuideIntro: 'Follow these steps in Safari to add SŌRA as a web app shortcut. This is not an App Store download.',
    iosGuideClose: 'Close installation guide',
    iosOpenSafari: 'Open SŌRA in Safari',
    iosGuideSteps: [
      ['Safari', 'Open Safari on your iPhone or iPad.'],
      ['Visit SŌRA', 'Visit https://sorahub.pages.dev/'],
      ['Sign in', 'Sign in to your SŌRA account.'],
      ['Share', 'Tap the Share button in Safari.'],
      ['Home Screen', 'Scroll down and choose “Add to Home Screen”.'],
      ['Web app', 'Enable “Open as Web App” if that option appears.'],
      ['Add', 'Tap “Add”.'],
      ['Launch', 'Launch SŌRA from the new Home Screen icon.']
    ],
    footer: 'SORA — AI-powered learning workspace.',
    features: [
      ['AI Study Assistant', 'Ask questions, get explanations, and generate study plans grounded in your imported sources.'],
      ['Document & PDF Learning', 'Import text/PDF study material and turn it into structured, searchable study sessions.'],
      ['Smart Flashcards', 'Spaced-repetition flashcards with due-first review to strengthen long-term memory.'],
      ['Practice Exams', 'Build and take practice exams, review mistakes, and retake what needs work.'],
      ['Knowledge Maps', 'Explore concept connections through a local, source-linked knowledge view.'],
      ['Analytics & Progress', 'See evidence-based progress, focus time, and adaptive next-step recommendations.'],
      ['Study Planning', 'Plan sessions with tasks, focus tools, and a practical study workflow.'],
      ['Notes & Study Studio', 'Capture notes and generate study artifacts from your own materials.'],
    ],
    steps: [
      ['Import your material', 'Add textbooks, PDFs, or notes to create your study workspace.'],
      ['Learn actively', 'Use AI tutoring, flashcards, exams, and classroom tools grounded in your sources.'],
      ['Track and improve', 'Follow analytics and adaptive recommendations to focus on what matters next.'],
    ],
    platforms: [
      { id: 'windows', name: 'Windows', desc: 'Windows 10+ x64 installers are available from the official SŌRA release.', badge: 'Available' },
      { id: 'web', name: 'Web / PWA', desc: 'Use SORA in the browser with offline-friendly local workspace features.', badge: 'Available' },
      { id: 'android', name: 'Android', desc: 'Install the signed Android APK from the official SŌRA release.', badge: 'Available' },
      { id: 'macos', name: 'macOS', desc: 'No native macOS installer is published for this release. Use the SŌRA web app on your Mac instead.', badge: 'Web app' },
      { id: 'ios', name: 'iPhone & iPad', desc: 'Add SŌRA to your Home Screen from Safari as a web app shortcut. No App Store app is claimed.', badge: 'Web app' },
    ],
    faqs: [
      ['Is SORA free?', 'The project includes free/local workflows. Some AI features depend on the provider you configure (such as local Ollama or Gemini) and your own account/configuration.'],
      ['Do I need an account?', 'You can explore the public site without an account. The web workspace requires sign-in when you continue to the app. Desktop sign-in is used for account/cloud features.'],
      ['Which devices are supported?', 'Use the web app in a modern browser, download the Windows or Android release, or install the web app on iOS through Safari.'],
      ['How are documents handled?', 'Imported study materials are processed for learning features. Local-only/privacy settings and sync behavior depend on your configuration; SORA is designed to keep study work structured and user-owned.'],
      ['Does SORA sync data?', 'Sync is available when Firebase/cloud sync is configured and enabled. Local-only mode keeps data on device.'],
      ['Is my data private?', 'SORA includes local-first storage and privacy controls. Do not store secrets in documents. Review your own Firebase/AI provider settings before using cloud features.'],
    ],
  },
  ar: {
    brand: 'SORA',
    navFeatures: 'الميزات', navHow: 'كيف يعمل', navPlatforms: 'المنصات', navFaq: 'الأسئلة',
    download: 'تحميل SORA', continueWeb: 'المتابعة على الويب', openWorkspace: 'فتح مساحة الدراسة',
    eyebrow: 'رفيق دراسة مدعوم بالذكاء الاصطناعي',
    workspaceLabel: 'مساحة SŌRA',
    mockDashboard: 'لوحة التحكم', mockAnalytics: 'التحليلات', mockAiStudio: 'استوديو الذكاء الاصطناعي', mockExams: 'الاختبارات', mockFlashcards: 'البطاقات التعليمية', mockPlanner: 'المخطط',
    mockAiTutor: 'المعلم الذكي', mockGrounded: 'إجابة موثقة', mockCited: 'موثقة من صفحاتك', mockProgress: 'التقدم', mockThisWeek: 'هذا الأسبوع', mockFocus: 'التركيز', mockDeepSession: 'جلسة عميقة',
    headline: 'ادرس بتركيز.\nوتعلّم بوضوح.',
    sub: 'تحوّل SORA كتبك وملاحظاتك إلى مساحة دراسة مركّزة — مع شرح مدعوم بالمصادر، واختبارات، وبطاقات، وتحليلات، وتخطيط عبر الويب وWindows.',
    trust1: 'مساحة عمل محلية أولاً', trust2: 'ذكاء اصطناعي مرتبط بالمصدر', trust3: 'العربية + الإنجليزية',
    featuresTitle: 'مصمم للدراسة الحقيقية', featuresSub: 'قدرات حقيقية فقط — بتجربة هادئة وسريعة وقوية.',
    howTitle: 'كيف يعمل', howSub: 'مسار بسيط من المادة الخام إلى الإتقان.',
    platformsTitle: 'هوية دراسة واحدة، وعدة منصات', platformsSub: 'استخدم SORA حيثما تدرس. حسابك وميزات المزامنة تبقى ضمن مساحة عملك الآمنة.',
    faqTitle: 'أسئلة واضحة وإجابات صادقة',
    finalTitle: 'جاهز لتدرس بذكاء أكبر؟',
    finalSub: 'حمّل SORA أو تابع على الويب. مساحة عملك تبقى مركزة وخاصة ومصممة للتعلم العميق.',
    downloadsTitle: 'اختر منصتك',
    downloadsSub: `ملفات إصدار SŌRA الرسمي ${releaseManifest.latestVersion}. تتوفر البصمات وتعليمات التثبيت في صفحة الإصدار.`,
    downloadAction: 'تحميل',
    releaseNotes: 'ملاحظات الإصدار',
    macosDescription: 'لا يتوفر مثبّت أصلي لنظام macOS في هذا الإصدار. استخدم تطبيق SŌRA على الويب من جهاز Mac.',
    macosNativeDescription: 'تتوفر إصدارات macOS الأصلية الموثقة ضمن إصدار SŌRA الرسمي.',
    macosWebAction: 'استخدم SŌRA على Mac',
    macosNativeLabel: 'تحميل أصلي',
    ios: 'iPhone وiPad',
    iosDescription: 'أضف SŌRA إلى الشاشة الرئيسية من Safari كاختصار لتطبيق ويب. لا يوجد تطبيق على App Store.',
    iosGuideAction: 'أضف إلى iPhone',
    iosGuideTitle: 'أضف SŌRA إلى شاشتك الرئيسية',
    iosGuideIntro: 'اتبع الخطوات في Safari لإضافة SŌRA كاختصار لتطبيق ويب. هذا ليس تحميلاً من App Store.',
    iosGuideClose: 'إغلاق دليل التثبيت',
    iosOpenSafari: 'افتح SŌRA في Safari',
    iosGuideSteps: [
      ['Safari', 'افتح Safari على iPhone أو iPad.'],
      ['افتح SŌRA', 'انتقل إلى https://sorahub.pages.dev/'],
      ['تسجيل الدخول', 'سجّل الدخول إلى حساب SŌRA.'],
      ['مشاركة', 'اضغط زر المشاركة في Safari.'],
      ['الشاشة الرئيسية', 'مرّر للأسفل واختر «إضافة إلى الشاشة الرئيسية».'],
      ['تطبيق ويب', 'فعّل «فتح كتطبيق ويب» إذا ظهر هذا الخيار.'],
      ['إضافة', 'اضغط «إضافة».'],
      ['تشغيل', 'افتح SŌRA من الأيقونة الجديدة على الشاشة الرئيسية.']
    ],
    footer: 'SORA — مساحة تعلم مدعومة بالذكاء الاصطناعي.',
    features: [
      ['مساعد الدراسة الذكي', 'اطرح الأسئلة واحصل على شروحات وخطط دراسة مرتبطة بمصادرك المستوردة.'],
      ['تعلم من PDF والمستندات', 'استورد مواد الدراسة وحوّلها إلى جلسات منظمة قابلة للبحث.'],
      ['بطاقات ذكية', 'مراجعة متباعدة تُظهر المستحق أولاً لتقوية الذاكرة طويلة المدى.'],
      ['اختبارات تدريبية', 'أنشئ اختبارات وراجع الأخطاء وأعد ما يحتاج تحسيناً.'],
      ['خرائط المعرفة', 'استكشف علاقات المفاهيم عبر عرض محلي مرتبط بالمصدر.'],
      ['التحليلات والتقدم', 'اطّلع على تقدم مبني على الأدلة ووقت التركيز والخطوة التالية.'],
      ['تخطيط الدراسة', 'خطط جلساتك بالمهام وأدوات التركيز وسير عمل عملي.'],
      ['الملاحظات واستوديو الدراسة', 'دوّن الملاحظات وأنشئ مواد دراسة من مصادرك.'],
    ],
    steps: [
      ['استورد المادة', 'أضف الكتب أو ملفات PDF أو الملاحظات لإنشاء مساحة الدراسة.'],
      ['تعلّم بفعالية', 'استخدم الشرح والبطاقات والاختبارات وأدوات الفصل المرتبطة بمصادرك.'],
      ['تابع وتقدّم', 'اتبع التحليلات والتوصيات التكيفية للتركيز على الأهم.'],
    ],
    platforms: [
      { id: 'windows', name: 'Windows', desc: 'مثبّتات Windows x64 لإصدار Windows 10 وما بعده متاحة من إصدار SŌRA الرسمي.', badge: 'متاح' },
      { id: 'web', name: 'الويب / PWA', desc: 'استخدم SORA في المتصفح مع ميزات محلية تعمل دون اتصال بشكل جزئي.', badge: 'متاح' },
      { id: 'android', name: 'Android', desc: 'حمّل ملف APK الموقّع من إصدار SŌRA الرسمي.', badge: 'متاح' },
      { id: 'macos', name: 'macOS', desc: 'لا يتوفر مثبّت أصلي لنظام macOS في هذا الإصدار. استخدم تطبيق SŌRA على الويب من جهاز Mac.', badge: 'تطبيق ويب' },
      { id: 'ios', name: 'iPhone وiPad', desc: 'أضف SŌRA إلى الشاشة الرئيسية من Safari كاختصار لتطبيق ويب. لا يوجد تطبيق على App Store.', badge: 'تطبيق ويب' },
    ],
    faqs: [
      ['هل SORA مجاني؟', 'يتضمن المشروع مسارات محلية/مجانية. بعض ميزات الذكاء الاصطناعي تعتمد على المزود الذي تضبطه (مثل Ollama المحلي أو Gemini) وإعداداتك.'],
      ['هل أحتاج حساباً؟', 'يمكنك تصفح الموقع العام بدون حساب. مساحة الويب تتطلب تسجيل الدخول عند المتابعة للتطبيق.'],
      ['ما الأجهزة المدعومة؟', 'استخدم تطبيق الويب على متصفح حديث، أو حمّل إصدار Windows أو Android، أو ثبّت تطبيق الويب على iOS من Safari.'],
      ['كيف تُعالَج المستندات؟', 'تُعالج المواد المستوردة لميزات التعلم. يعتمد الوضع المحلي/المزامنة على إعداداتك؛ وSORA مصمم ليحافظ على تنظيم عملك.'],
      ['هل يزامن SORA البيانات؟', 'تتوفر المزامنة عند إعداد Firebase/السحابة وتفعيلها. الوضع المحلي يبقي البيانات على الجهاز.'],
      ['هل بياناتي خاصة؟', 'يتضمن SORA تخزيناً محلياً أولاً وضوابط خصوصية. لا تضع أسراراً داخل المستندات. راجع إعدادات Firebase/مزود الذكاء الاصطناعي قبل استخدام السحابة.'],
    ],
  },
} as const;

const productionWebUrl = 'https://sorahub.pages.dev/';
const iosGuideIcons = ['◉', '↗', '⇥', '↑', '☷', '▣', '＋', '⌂'];

function EmberField() {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let w = 0, h = 0, raf = 0;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const particles = Array.from({ length: reduce ? 18 : 70 }, () => ({
      x: Math.random(), y: Math.random(), r: 0.6 + Math.random() * 2.2,
      v: 0.00018 + Math.random() * 0.00045, drift: (Math.random() - 0.5) * 0.00022,
      a: 0.15 + Math.random() * 0.55, hue: 18 + Math.random() * 28,
    }));
    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      w = rect.width; h = rect.height;
      canvas.width = Math.floor(w * dpr); canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (reduce) draw();
    };
    const draw = () => {
      ctx.clearRect(0, 0, w, h);
      for (const p of particles) {
        p.y -= p.v * (reduce ? 0.2 : 1);
        p.x += p.drift * (reduce ? 0.2 : 1);
        if (p.y < -0.05) { p.y = 1.05; p.x = Math.random(); }
        if (p.x < -0.05) p.x = 1.05;
        if (p.x > 1.05) p.x = -0.05;
        const x = p.x * w, y = p.y * h;
        const g = ctx.createRadialGradient(x, y, 0, x, y, p.r * 10);
        g.addColorStop(0, `hsla(${p.hue}, 100%, 68%, ${p.a})`);
        g.addColorStop(0.35, `hsla(${p.hue + 10}, 100%, 55%, ${p.a * 0.35})`);
        g.addColorStop(1, 'rgba(255,80,20,0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(x, y, p.r * 10, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = `hsla(${p.hue + 8}, 100%, 82%, ${Math.min(1, p.a + 0.2)})`;
        ctx.beginPath(); ctx.arc(x, y, p.r, 0, Math.PI * 2); ctx.fill();
      }
      if (!reduce) raf = window.requestAnimationFrame(draw);
    };
    resize();
    draw();
    window.addEventListener('resize', resize);
    return () => { window.cancelAnimationFrame(raf); window.removeEventListener('resize', resize); };
  }, []);
  return <canvas ref={ref} className="ember-canvas" aria-hidden="true" />;
}

export function LandingPage({ lang, onLangChange, onNavigate, isAuthed }: LandingProps) {
  const t = copy[lang];
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [scrolled, setScrolled] = useState(false);
  const [iosGuideOpen, setIosGuideOpen] = useState(false);
  const iosGuideRef = useRef<HTMLDialogElement | null>(null);
  const macosAssets = releaseManifest.artifacts.filter((artifact) =>
    artifact.platform === 'macOS' &&
    artifact.availability === 'available' &&
    Boolean(artifact.downloadUrl) &&
    /^[a-f\d]{64}$/i.test(artifact.sha256 || '')
  );

  useEffect(() => {
    const dialog = iosGuideRef.current;
    if (!dialog) return;
    if (iosGuideOpen && !dialog.open) dialog.showModal();
    else if (!iosGuideOpen && dialog.open) dialog.close();
  }, [iosGuideOpen]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 20);
    onScroll(); window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <div className={`inferno-site ${scrolled ? 'scrolled' : ''}`} data-theme="dark" dir={lang === 'ar' ? 'rtl' : 'ltr'}>
      <header className="site-nav">
        <button className="site-brand" onClick={() => onNavigate('/')} aria-label={lang === 'ar' ? 'الرئيسية SŌRA' : 'SŌRA home'}>
          <span className="brand-mark" aria-hidden="true">◈</span>
          <span className="brand-word">SORA</span>
        </button>
        <nav className="site-nav-links" aria-label={lang === 'ar' ? 'التنقل الرئيسي' : 'Primary navigation'}>
          <a href="#features">{t.navFeatures}</a>
          <a href="#how">{t.navHow}</a>
          <a href="#platforms">{t.navPlatforms}</a>
          <a href="#faq">{t.navFaq}</a>
        </nav>
        <div className="site-nav-actions">
          <div className="lang-switch" role="group" aria-label={lang === 'ar' ? 'اللغة' : 'Language'}>
            <button type="button" className={lang === 'en' ? 'active' : ''} aria-pressed={lang === 'en'} onClick={() => onLangChange('en')}>EN</button>
            <button type="button" className={lang === 'ar' ? 'active' : ''} aria-pressed={lang === 'ar'} onClick={() => onLangChange('ar')}>AR</button>
          </div>
          <a className="btn-ghost" href="#downloads">{t.download}</a>
          <button type="button" className="btn-inferno" onClick={() => onNavigate('/app')}>{isAuthed ? t.openWorkspace : t.continueWeb}</button>
        </div>
      </header>

      <main>
        <section className="hero" aria-label={lang === 'ar' ? 'مقدمة SŌRA' : 'SŌRA introduction'}>
          <div className="hero-bg" aria-hidden="true">
            <div className="hero-glow hero-glow-a" />
            <div className="hero-glow hero-glow-b" />
            <div className="hero-glow hero-glow-c" />
            <div className="hero-grid" />
            <EmberField />
            <svg className="hero-orbit" viewBox="0 0 800 800" fill="none">
              <circle cx="400" cy="400" r="260" stroke="url(#orb)" strokeWidth="1" opacity="0.45" />
              <circle cx="400" cy="400" r="360" stroke="url(#orb2)" strokeWidth="1" opacity="0.22" />
              <path d="M120 520 C 220 420, 340 620, 460 470 S 700 280, 760 360" stroke="url(#orb)" strokeWidth="1.2" opacity="0.35"/>
              <defs>
                <linearGradient id="orb" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stopColor="#ff7a3d"/><stop offset="100%" stopColor="#7c5cff"/></linearGradient>
                <linearGradient id="orb2" x1="1" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#ff4d6d"/><stop offset="100%" stopColor="#22d3ee"/></linearGradient>
              </defs>
            </svg>
          </div>
          <div className="hero-inner">
            <div className="hero-copy">
              <p className="eyebrow"><span className="eyebrow-line" aria-hidden="true" />{t.eyebrow}</p>
              <h1 className="hero-title">{t.headline.split('\n').map((line, i) => <span key={i} className={i === 1 ? 'title-accent' : ''}>{line}{i === 0 ? <br /> : null}</span>)}</h1>
              <p className="hero-sub">{t.sub}</p>
              <div className="hero-actions">
                <a className="btn-inferno btn-lg" href="#downloads"><span>{t.download}</span><span className="btn-arrow" aria-hidden="true">↓</span></a>
                <button type="button" className="btn-glass btn-lg" onClick={() => onNavigate('/app')}><span>{isAuthed ? t.openWorkspace : t.continueWeb}</span><span className="btn-arrow" aria-hidden="true">→</span></button>
              </div>
              <div className="hero-trust">
                <span>{t.trust1}</span><span className="dot" aria-hidden="true" /><span>{t.trust2}</span><span className="dot" aria-hidden="true" /><span>{t.trust3}</span>
              </div>
              <div className="hero-proof" aria-label={lang==='ar'?'لمحة':'At a glance'}>
                <div className="proof-item"><strong>8</strong><span>{lang==='ar'?'أدوات دراسة حقيقية':'real study tools'}</span></div>
                <div className="proof-item"><strong>EN / AR</strong><span>{lang==='ar'?'واجهة ثنائية اللغة':'bilingual interface'}</span></div>
                <div className="proof-item"><strong>{lang==='ar'?'محلي أولاً':'Local-first'}</strong><span>{lang==='ar'?'خصوصية وتحكم':'privacy & control'}</span></div>
              </div>
            </div>
            <div className="hero-visual" aria-hidden="true">
              <div className="device-mock">
                <div className="device-top"><span /><span /><span /><div className="device-top-title">{t.workspaceLabel}</div></div>
                <div className="mock-ui">
                  <div className="mock-sidebar">
                    <div className="mock-brand">◈ SORA</div>
                    <div className="mock-nav-item active">{t.mockDashboard}</div>
                    <div className="mock-nav-item">{t.mockAnalytics}</div>
                    <div className="mock-nav-item">{t.mockAiStudio}</div>
                    <div className="mock-nav-item">{t.mockExams}</div>
                    <div className="mock-nav-item">{t.mockFlashcards}</div>
                    <div className="mock-nav-item">{t.mockPlanner}</div>
                  </div>
                  <div className="mock-main">
                    <div className="mock-hero-card">
                      <div className="mock-kicker">SMART STUDY WORKSPACE</div>
                      <div className="mock-h">{lang==='ar'?'خطوتك التالية جاهزة.':'Your next step, ready.'}</div>
                      <div className="mock-p">{lang==='ar'?'مبنية على مصادرك وأدائك.':'Grounded in your sources and progress.'}</div>
                      <div className="mock-hero-bar"><span style={{width:'68%'}} /></div>
                    </div>
                    <div className="mock-stats">
                      <div className="mock-stat"><b>12</b><span>{lang==='ar'?'كتب':'Books'}</span></div>
                      <div className="mock-stat"><b>84%</b><span>{lang==='ar'?'إتقان':'Mastery'}</span></div>
                      <div className="mock-stat"><b>26</b><span>{lang==='ar'?'بطاقات مستحقة':'Due cards'}</span></div>
                    </div>
                    <div className="mock-rows">
                      <div className="mock-row"><span className="mock-dot hot" />{lang==='ar'?'مراجعة: الأحياء الخلوية':'Review: Cell Biology'} <em>{lang==='ar'?'مستحق الآن':'due now'}</em></div>
                      <div className="mock-row"><span className="mock-dot cool" />{lang==='ar'?'اختبار تدريبي: الديناميكا الحرارية':'Practice exam: Thermodynamics'} <em>{lang==='ar'?'موصى به':'recommended'}</em></div>
                      <div className="mock-row"><span className="mock-dot violet" />{lang==='ar'?'اسأل المعلم: اشرح الانقسام المتساوي':'Ask Tutor: Explain mitosis'} <em>{lang==='ar'?'جاهز':'ready'}</em></div>
                    </div>
                  </div>
                </div>
              </div>
              <div className="floating-card fc-a"><span className="fc-label">{t.mockAiTutor}</span><strong>{t.mockGrounded}</strong><small>{t.mockCited}</small></div>
              <div className="floating-card fc-b"><span className="fc-label">{t.mockProgress}</span><strong>+18%</strong><small>{t.mockThisWeek}</small></div>
              <div className="floating-card fc-c"><span className="fc-label">{t.mockFocus}</span><strong>{lang === 'ar' ? '٤٥ دقيقة' : '45 min'}</strong><small>{t.mockDeepSession}</small></div>
            </div>
          </div>
        </section>

        <section id="features" className="section">
          <div className="section-head">
            <p className="eyebrow"><span className="eyebrow-line" aria-hidden="true" />{lang === 'ar' ? 'القدرات' : 'CAPABILITIES'}</p>
            <h2>{t.featuresTitle}</h2>
            <p className="section-sub">{t.featuresSub}</p>
          </div>
          <div className="features-grid">
            {t.features.map(([title, desc], i) => (
              <article className="feature-card" key={title}>
                <div className="feature-icon" aria-hidden="true">{['◈','▣','◷','✎','⬡','◔','☰','✦'][i]}</div>
                <h3>{title}</h3>
                <p>{desc}</p>
              </article>
            ))}
          </div>
        </section>

        <section id="how" className="section section-alt">
          <div className="section-head">
            <p className="eyebrow"><span className="eyebrow-line" aria-hidden="true" />{lang === 'ar' ? 'الطريقة' : 'THE FLOW'}</p>
            <h2>{t.howTitle}</h2>
            <p className="section-sub">{t.howSub}</p>
          </div>
          <div className="steps-grid">
            {t.steps.map(([title, desc], i) => (
              <div className="step-card" key={title}>
                <div className="step-num">0{i + 1}</div>
                <h3>{title}</h3>
                <p>{desc}</p>
              </div>
            ))}
          </div>
        </section>

        <section id="platforms" className="section">
          <div className="section-head">
            <p className="eyebrow"><span className="eyebrow-line" aria-hidden="true" />{lang === 'ar' ? 'المنصات' : 'PLATFORMS'}</p>
            <h2>{t.platformsTitle}</h2>
            <p className="section-sub">{t.platformsSub}</p>
          </div>
          <div className="platform-grid">
            {t.platforms.map(({ id, name, desc, badge }) => (
              <article className={`platform-card platform-card-${id}`} key={id}>
                <div className="platform-card-top">
                  <h3>{name}</h3>
                  <span className={`pill${id === 'macos' && macosAssets.length ? ' available' : ''}`}>
                    {id === 'macos' ? (macosAssets.length ? t.macosNativeLabel : (lang === 'ar' ? 'تطبيق ويب' : 'Web app')) : badge}
                  </span>
                </div>
                <p>{id === 'macos' ? (macosAssets.length ? t.macosNativeDescription : t.macosDescription) : id === 'ios' ? t.iosDescription : desc}</p>
                {id === 'macos' && macosAssets.length > 0 && (
                  <div className="platform-card-actions">
                    {macosAssets.map((artifact) => (
                      <a className="btn-inferno platform-action" key={artifact.id} href={artifact.downloadUrl}>
                        {t.downloadAction} {artifact.name}
                      </a>
                    ))}
                  </div>
                )}
                {id === 'macos' && macosAssets.length === 0 && (
                  <button type="button" className="btn-glass platform-action" onClick={() => onNavigate('/app')}>
                    {t.macosWebAction}
                  </button>
                )}
                {id === 'ios' && (
                  <button type="button" className="btn-inferno platform-action" onClick={() => setIosGuideOpen(true)}>
                    {t.iosGuideAction}
                  </button>
                )}
              </article>
            ))}
          </div>
          <div className="section-cta-row">
            <a className="btn-inferno" href="#downloads">{t.download}</a>
          </div>
        </section>

        <section id="downloads" className="section section-alt landing-downloads">
          <div className="section-head">
            <p className="eyebrow"><span className="eyebrow-line" aria-hidden="true" />{lang === 'ar' ? 'الإصدارات الرسمية' : 'OFFICIAL RELEASES'}</p>
            <h2>{t.downloadsTitle}</h2>
            <p className="section-sub">{t.downloadsSub}</p>
          </div>
          <div className="download-grid">
            {releaseManifest.artifacts.filter((artifact) => artifact.availability === 'available' && Boolean(artifact.downloadUrl) && /^[a-f\d]{64}$/i.test(artifact.sha256 || '')).map((artifact) => (
              <article className="download-card" key={artifact.id}>
                <div className="download-card-top">
                  <span className="platform-icon" aria-hidden="true">{artifact.platform === 'Android' ? '◉' : '▰'}</span>
                  <span className="pill available">{artifact.version}</span>
                </div>
                <h3>{artifact.name}</h3>
                <p>{artifact.platform} · {artifact.arch}{artifact.minOs ? ` · ${artifact.minOs}` : ''}</p>
                <div className="download-meta"><span>{artifact.installerType}</span><span>{artifact.fileSizeBytes ? `${(artifact.fileSizeBytes / (1024 * 1024)).toFixed(artifact.fileSizeBytes > 10000000 ? 0 : 1)} MB` : ''}</span></div>
                <a className="btn-inferno" href={artifact.downloadUrl} aria-label={`${t.downloadAction} ${artifact.name}`}>
                  {t.downloadAction}<span className="btn-arrow" aria-hidden="true">↓</span>
                </a>
              </article>
            ))}
          </div>
          <div className="section-cta-row">
            <a className="btn-glass" href={releaseManifest.releaseNotesUrl} target="_blank" rel="noreferrer">{t.releaseNotes}</a>
            <button type="button" className="btn-glass" onClick={() => onNavigate('/app')}>{isAuthed ? t.openWorkspace : t.continueWeb}</button>
          </div>
        </section>

        <section id="faq" className="section section-alt">
          <div className="section-head">
            <p className="eyebrow"><span className="eyebrow-line" aria-hidden="true" />FAQ</p>
            <h2>{t.faqTitle}</h2>
          </div>
          <div className="faq-list">
            {t.faqs.map(([q, a], i) => (
              <div className={`faq-item ${openFaq === i ? 'open' : ''}`} key={q}>
                <button type="button" className="faq-q" aria-expanded={openFaq === i} onClick={() => setOpenFaq(openFaq === i ? null : i)}>
                  <span>{q}</span><span className="faq-icon" aria-hidden="true">{openFaq === i ? '−' : '+'}</span>
                </button>
                <div className="faq-a"><p>{a}</p></div>
              </div>
            ))}
          </div>
        </section>

        <section className="final-cta">
          <div className="final-cta-inner">
            <p className="eyebrow eyebrow-center"><span className="eyebrow-line" aria-hidden="true" />SORA</p>
            <h2>{t.finalTitle}</h2>
            <p>{t.finalSub}</p>
            <div className="hero-actions center">
              <a className="btn-inferno btn-lg" href="#downloads">{t.download}</a>
              <button type="button" className="btn-glass btn-lg" onClick={() => onNavigate('/app')}>{isAuthed ? t.openWorkspace : t.continueWeb}</button>
            </div>
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <div className="site-footer-inner">
          <div><div className="footer-brand"><span className="brand-mark" aria-hidden="true">◈</span> SORA</div><p>{t.footer}</p></div>
          <div className="footer-links">
            <a href="#downloads">{t.download}</a>
            <button type="button" onClick={() => onNavigate('/app')}>{t.continueWeb}</button>
          </div>
        </div>
      </footer>

      <dialog
        ref={iosGuideRef}
        className="ios-guide-dialog"
        dir={lang === 'ar' ? 'rtl' : 'ltr'}
        aria-labelledby="ios-guide-title"
        onClose={() => setIosGuideOpen(false)}
        onClick={(event) => { if (event.target === event.currentTarget) setIosGuideOpen(false); }}
      >
        <div className="ios-guide-panel">
          <header className="ios-guide-header">
            <div>
              <p className="ios-guide-kicker">SŌRA · {t.ios}</p>
              <h2 id="ios-guide-title">{t.iosGuideTitle}</h2>
              <p>{t.iosGuideIntro}</p>
            </div>
            <button
              type="button"
              className="ios-guide-close"
              aria-label={t.iosGuideClose}
              autoFocus
              onClick={() => setIosGuideOpen(false)}
            >
              <span aria-hidden="true">×</span>
            </button>
          </header>
          <ol className="ios-guide-steps">
            {t.iosGuideSteps.map(([title, body], index) => {
              const urlIndex = body.indexOf(productionWebUrl);
              const stepBody = urlIndex >= 0 ? <>{body.slice(0, urlIndex)}<a href={productionWebUrl} target="_blank" rel="noreferrer">{productionWebUrl}</a>{body.slice(urlIndex + productionWebUrl.length)}</> : body;
              return (
                <li className="ios-guide-step" key={title}>
                  <span className="ios-guide-step-mark" aria-hidden="true">
                    <span>{iosGuideIcons[index]}</span><small>{String(index + 1).padStart(2, '0')}</small>
                  </span>
                  <span className="ios-guide-step-copy"><strong>{title}</strong><span>{stepBody}</span></span>
                </li>
              );
            })}
          </ol>
          <div className="ios-guide-footer">
            <span>{lang === 'ar' ? 'اختصار ويب للشاشة الرئيسية، وليس تطبيقاً من App Store.' : 'A Home Screen web app shortcut, not an App Store download.'}</span>
            <a className="btn-inferno" href={productionWebUrl} target="_blank" rel="noreferrer">{t.iosOpenSafari}<span className="btn-arrow" aria-hidden="true">↗</span></a>
          </div>
        </div>
      </dialog>
    </div>
  );
}


