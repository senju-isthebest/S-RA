import { useEffect, useRef, useState } from 'react';
import type { AppLanguage } from '../types/sora';

interface LandingProps {
  lang: AppLanguage;
  onLangChange: (lang: AppLanguage) => void;
  onNavigate: (route: 'home' | 'download' | 'app') => void;
  onContinueWeb: () => void;
  isAuthed: boolean;
}

const copy = {
  en: {
    brand: 'SORA',
    navFeatures: 'Features', navHow: 'How it works', navPlatforms: 'Platforms', navFaq: 'FAQ',
    download: 'Download SORA', continueWeb: 'Continue on Web', openWorkspace: 'Open Workspace',
    eyebrow: 'AI-POWERED STUDY COMPANION',
    headline: 'Study with fire.\nLearn with clarity.',
    sub: 'SORA turns your textbooks and notes into a focused learning workspace — with grounded AI tutoring, exams, flashcards, analytics, and planning across Web and Windows.',
    trust1: 'Local-first workspace', trust2: 'Source-grounded AI', trust3: 'English + Arabic',
    featuresTitle: 'Built for real studying', featuresSub: 'Only real capabilities — designed to feel calm, fast, and powerful.',
    howTitle: 'How it works', howSub: 'A simple flow from raw material to real mastery.',
    platformsTitle: 'One study identity, multiple platforms', platformsSub: 'Use SORA where you study. Your account and sync features stay tied to your secure workspace.',
    faqTitle: 'Questions, answered clearly',
    finalTitle: 'Ready to study smarter?',
    finalSub: 'Download SORA or continue on the web. Your workspace stays focused, private by design, and built for deep learning.',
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
      ['Windows', 'Desktop app with local workspace, secure storage, and study tools. Public installer link shown when a release is published.', 'Desktop'],
      ['Web / PWA', 'Use SORA in the browser with offline-friendly local workspace features.', 'Available'],
      ['Android', 'Android app exists in the project; public download is shown only when a release artifact is published.', 'Project'],
      ['iOS (PWA)', 'Install the web app from Safari using “Add to Home Screen”. No App Store build is claimed.', 'PWA guide'],
    ],
    faqs: [
      ['Is SORA free?', 'The project includes free/local workflows. Some AI features depend on the provider you configure (such as local Ollama or Gemini) and your own account/configuration.'],
      ['Do I need an account?', 'You can explore the public site without an account. The web workspace requires sign-in when you continue to the app. Desktop sign-in is used for account/cloud features.'],
      ['Which devices are supported?', 'Web is available in modern browsers. Windows desktop is supported by the Electron app in this repository. Android source exists; iOS is supported through the web/PWA install flow.'],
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
    headline: 'ادرس بتركيز.\nوتعلّم بوضوح.',
    sub: 'تحوّل SORA كتبك وملاحظاتك إلى مساحة دراسة مركّزة — مع شرح مدعوم بالمصادر، واختبارات، وبطاقات، وتحليلات، وتخطيط عبر الويب وWindows.',
    trust1: 'مساحة عمل محلية أولاً', trust2: 'ذكاء اصطناعي مرتبط بالمصدر', trust3: 'العربية + الإنجليزية',
    featuresTitle: 'مصمم للدراسة الحقيقية', featuresSub: 'قدرات حقيقية فقط — بتجربة هادئة وسريعة وقوية.',
    howTitle: 'كيف يعمل', howSub: 'مسار بسيط من المادة الخام إلى الإتقان.',
    platformsTitle: 'هوية دراسة واحدة، وعدة منصات', platformsSub: 'استخدم SORA حيثما تدرس. حسابك وميزات المزامنة تبقى ضمن مساحة عملك الآمنة.',
    faqTitle: 'أسئلة واضحة وإجابات صادقة',
    finalTitle: 'جاهز لتدرس بذكاء أكبر؟',
    finalSub: 'حمّل SORA أو تابع على الويب. مساحة عملك تبقى مركزة وخاصة ومصممة للتعلم العميق.',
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
      ['Windows', 'تطبيق سطح مكتب مع مساحة محلية وتخزين آمن وأدوات دراسة. يظهر رابط المثبّت العام عند نشر إصدار.', 'سطح المكتب'],
      ['الويب / PWA', 'استخدم SORA في المتصفح مع ميزات محلية تعمل دون اتصال بشكل جزئي.', 'متاح'],
      ['Android', 'تطبيق Android موجود في المشروع؛ ويظهر التحميل فقط عند توفر ملف إصدار.', 'ضمن المشروع'],
      ['iOS (PWA)', 'ثبّت تطبيق الويب من Safari عبر “Add to Home Screen”. لا يوجد ادعاء بتطبيق App Store.', 'دليل PWA'],
    ],
    faqs: [
      ['هل SORA مجاني؟', 'يتضمن المشروع مسارات محلية/مجانية. بعض ميزات الذكاء الاصطناعي تعتمد على المزود الذي تضبطه (مثل Ollama المحلي أو Gemini) وإعداداتك.'],
      ['هل أحتاج حساباً؟', 'يمكنك تصفح الموقع العام بدون حساب. مساحة الويب تتطلب تسجيل الدخول عند المتابعة للتطبيق.'],
      ['ما الأجهزة المدعومة؟', 'الويب متاح على المتصفحات الحديثة. Windows مدعوم عبر تطبيق Electron في هذا المستودع. Android موجود كمشروع، وiOS عبر تثبيت PWA.'],
      ['كيف تُعالَج المستندات؟', 'تُعالج المواد المستوردة لميزات التعلم. يعتمد الوضع المحلي/المزامنة على إعداداتك؛ وSORA مصمم ليحافظ على تنظيم عملك.'],
      ['هل يزامن SORA البيانات؟', 'تتوفر المزامنة عند إعداد Firebase/السحابة وتفعيلها. الوضع المحلي يبقي البيانات على الجهاز.'],
      ['هل بياناتي خاصة؟', 'يتضمن SORA تخزيناً محلياً أولاً وضوابط خصوصية. لا تضع أسراراً داخل المستندات. راجع إعدادات Firebase/مزود الذكاء الاصطناعي قبل استخدام السحابة.'],
    ],
  },
} as const;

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
      raf = window.requestAnimationFrame(draw);
    };
    resize();
    draw();
    window.addEventListener('resize', resize);
    return () => { window.cancelAnimationFrame(raf); window.removeEventListener('resize', resize); };
  }, []);
  return <canvas ref={ref} className="ember-canvas" aria-hidden="true" />;
}

export function LandingPage({ lang, onLangChange, onNavigate, onContinueWeb, isAuthed }: LandingProps) {
  const t = copy[lang];
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 20);
    onScroll(); window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <div className={`inferno-site ${scrolled ? 'scrolled' : ''}`} data-theme="dark">
      <header className="site-nav">
        <button className="site-brand" onClick={() => onNavigate('home')} aria-label="SORA home">
          <span className="brand-mark" aria-hidden="true">◈</span>
          <span className="brand-word">SORA</span>
        </button>
        <nav className="site-nav-links" aria-label="Primary">
          <a href="#features">{t.navFeatures}</a>
          <a href="#how">{t.navHow}</a>
          <a href="#platforms">{t.navPlatforms}</a>
          <a href="#faq">{t.navFaq}</a>
        </nav>
        <div className="site-nav-actions">
          <div className="lang-switch" aria-label="Language">
            <button type="button" className={lang === 'en' ? 'active' : ''} onClick={() => onLangChange('en')}>EN</button>
            <button type="button" className={lang === 'ar' ? 'active' : ''} onClick={() => onLangChange('ar')}>AR</button>
          </div>
          <button type="button" className="btn-ghost" onClick={() => onNavigate('download')}>{t.download}</button>
          <button type="button" className="btn-inferno" onClick={onContinueWeb}>{isAuthed ? t.openWorkspace : t.continueWeb}</button>
        </div>
      </header>

      <main>
        <section className="hero" aria-label="Hero">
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
                <button type="button" className="btn-inferno btn-lg" onClick={() => onNavigate('download')}><span>{t.download}</span><span className="btn-arrow" aria-hidden="true">↓</span></button>
                <button type="button" className="btn-glass btn-lg" onClick={onContinueWeb}><span>{isAuthed ? t.openWorkspace : t.continueWeb}</span><span className="btn-arrow" aria-hidden="true">→</span></button>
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
                <div className="device-top"><span /><span /><span /><div className="device-top-title">SORA Workspace</div></div>
                <div className="mock-ui">
                  <div className="mock-sidebar">
                    <div className="mock-brand">◈ SORA</div>
                    <div className="mock-nav-item active">Dashboard</div>
                    <div className="mock-nav-item">Analytics</div>
                    <div className="mock-nav-item">AI Studio</div>
                    <div className="mock-nav-item">Exams</div>
                    <div className="mock-nav-item">Flashcards</div>
                    <div className="mock-nav-item">Planner</div>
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
              <div className="floating-card fc-a"><span className="fc-label">AI Tutor</span><strong>{lang==='ar'?'إجابة مرتبطة بالمصدر':'Grounded answer'}</strong><small>{lang==='ar'?'مع استشهادات من صفحاتك':'Cited from your pages'}</small></div>
              <div className="floating-card fc-b"><span className="fc-label">{lang==='ar'?'التقدم':'Progress'}</span><strong>+18%</strong><small>{lang==='ar'?'هذا الأسبوع':'this week'}</small></div>
              <div className="floating-card fc-c"><span className="fc-label">{lang==='ar'?'التركيز':'Focus'}</span><strong>45 min</strong><small>{lang==='ar'?'جلسة عميقة':'deep session'}</small></div>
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
            {t.platforms.map(([name, desc, badge]) => (
              <article className="platform-card" key={name}>
                <div className="platform-card-top"><h3>{name}</h3><span className="pill">{badge}</span></div>
                <p>{desc}</p>
              </article>
            ))}
          </div>
          <div className="section-cta-row">
            <button type="button" className="btn-inferno" onClick={() => onNavigate('download')}>{t.download}</button>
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
              <button type="button" className="btn-inferno btn-lg" onClick={() => onNavigate('download')}>{t.download}</button>
              <button type="button" className="btn-glass btn-lg" onClick={onContinueWeb}>{isAuthed ? t.openWorkspace : t.continueWeb}</button>
            </div>
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <div className="site-footer-inner">
          <div><div className="footer-brand"><span className="brand-mark" aria-hidden="true">◈</span> SORA</div><p>{t.footer}</p></div>
          <div className="footer-links">
            <button type="button" onClick={() => onNavigate('download')}>{t.download}</button>
            <button type="button" onClick={onContinueWeb}>{t.continueWeb}</button>
          </div>
        </div>
      </footer>
    </div>
  );
}
