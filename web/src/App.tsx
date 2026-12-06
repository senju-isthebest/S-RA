import { useEffect, useMemo, useState } from 'react';
import WorkspaceApp, { evaluateMathExpression } from './WorkspaceApp';
export { evaluateMathExpression };
import { LandingPage } from './pages/LandingPage';
import { DownloadPage } from './pages/DownloadPage';
import { AuthGate } from './pages/AuthGate';
import { applyDocumentDirection } from './i18n/translations';
import { OfflineWorkspaceStore } from './storage/offlineStore';
import { ensureFreshSession, isFirebaseSyncConfigured, readFirebaseWebEnv } from './sync/firebaseBridge';
import type { AppLanguage, AuthSession } from './types/sora';

function seedDevE2EWorkspace(store: OfflineWorkspaceStore) {
  const uid = 'e2e-local-user';
  const existing = store.loadWorkspace(uid);
  if (existing.books.length > 0 || existing.notes.length > 0) return;
  const now = Date.now();
  const bookId = 'e2e-book-1';
  const pageText = 'Photosynthesis converts light energy into chemical energy. Chlorophyll absorbs light. Plants produce glucose and oxygen. Mitochondria use glucose in cellular respiration.';
  store.saveWorkspace({
    ...existing,
    books: [{
      id: bookId,
      title: 'Biology Essentials (QA Fixture)',
      sourceType: 'TEXT',
      fileName: 'biology.txt',
      totalPages: 2,
      addedAtMillis: now - 86400000,
      lastUpdatedMillis: now - 3600000,
      currentPage: 1,
      bookmarkedPages: [1],
      highlightsByPage: { 1: ['Photosynthesis converts light energy into chemical energy.'] },
      chapters: [{ chapterNumber: 1, title: 'Photosynthesis', pageStart: 1, pageEnd: 2, keyTopics: ['Photosynthesis', 'Energy'] }],
      pages: [
        { pageNumber: 1, chapterNumber: 1, title: 'Photosynthesis', text: pageText, imageDataUrl: '' },
        { pageNumber: 2, chapterNumber: 1, title: 'Cellular Respiration', text: 'Cellular respiration releases energy from glucose. ATP is produced in mitochondria.', imageDataUrl: '' }
      ]
    }],
    notes: [{ id: 'n1', content: 'Review photosynthesis and respiration differences.', createdAtMillis: now - 7200000, updatedAtMillis: now - 7200000, bookId, pageNumber: 1 }],
    tasks: [{ id: 't1', title: 'Review chapter 1', dueAtMillis: now + 86400000, completed: false, createdAtMillis: now - 10000, updatedAtMillis: now - 10000, bookId }],
    flashcards: [{ id: 'f1', bookId, sourceQuestionId: 'q1', prompt: 'What does photosynthesis produce?', modelAnswer: 'Glucose and oxygen.', mastery: 30, lastReviewedAtMillis: now - 86400000, intervalDays: 1, easeFactor: 2.5, repetitions: 1, lapseCount: 0, nextReviewAtMillis: now - 1000 }],
    questions: [{
      id: 'q1', bookId, chapterNumber: 1, pageNumber: 1,
      question: 'What does photosynthesis produce?', type: 'SHORT_ANSWER', difficulty: 'EASY',
      explanation: 'Plants convert light to chemical energy.', options: [],
      correctOptionIndex: null, correctOptionIndexes: [], correctBool: null,
      acceptedAnswers: ['glucose and oxygen'], sampleAnswer: 'Glucose and oxygen.',
      rubricKeywords: ['glucose', 'oxygen'], numericAnswer: null, numericTolerance: null,
      matchingPairs: [], orderingItems: [], targetLabel: 'Photosynthesis', attempts: 1, correctAttempts: 1
    }],
    exams: [],
    focusSessions: [{ id: 's1', startedAtMillis: now - 4000000, endedAtMillis: now - 2200000, minutes: 30, goal: 'Study biology', bookId }],
    settings: { ...existing.settings, language: existing.settings.language || 'en' }
  } as any, uid);
}


type Route = 'home' | 'download' | 'app';

function parseRoute(pathname: string): Route {
  const p = pathname.replace(/\/+$/, '') || '/';
  if (p === '/download') return 'download';
  if (p === '/app') return 'app';
  return 'home';
}

function pathFor(route: Route): string {
  return route === 'home' ? '/' : `/${route}`;
}

function upsertMeta(attr: 'name' | 'property', key: string, content: string) {
  let el = document.head.querySelector(`meta[${attr}=\"${key}\"]`) as HTMLMetaElement | null;
  if (!el) { el = document.createElement('meta'); el.setAttribute(attr, key); document.head.appendChild(el); }
  el.setAttribute('content', content);
}

function updateSeo(route: Route, lang: AppLanguage) {
  const ar = lang === 'ar';
  const meta = {
    home: {
      title: ar ? 'SORA — رفيق الدراسة المدعوم بالذكاء الاصطناعي' : 'SORA — AI-Powered Study Companion',
      desc: ar ? 'حوّل كتبك وملاحظاتك إلى مساحة دراسة ذكية مع شرح مرتبط بالمصادر، اختبارات، بطاقات، وتحليلات.' : 'Turn textbooks and notes into a focused study workspace with grounded AI tutoring, exams, flashcards, analytics, and planning.'
    },
    download: {
      title: ar ? 'تحميل SORA — ويب وWindows' : 'Download SORA — Web & Windows',
      desc: ar ? 'حمّل SORA أو استخدمه على الويب. روابط حقيقية فقط للمنصات المتاحة.' : 'Download SORA or use it on the web. Real download options for available platforms only.'
    },
    app: {
      title: ar ? 'مساحة دراسة SORA' : 'SORA Study Workspace',
      desc: ar ? 'مساحة الدراسة الخاصة بك في SORA.' : 'Your private SORA study workspace.'
    }
  }[route];
  document.title = meta.title;
  upsertMeta('name', 'description', meta.desc);
  upsertMeta('property', 'og:title', meta.title);
  upsertMeta('property', 'og:description', meta.desc);
  upsertMeta('property', 'og:type', 'website');
  upsertMeta('property', 'og:url', window.location.origin + pathFor(route));
  upsertMeta('name', 'twitter:card', 'summary_large_image');
  upsertMeta('name', 'twitter:title', meta.title);
  upsertMeta('name', 'twitter:description', meta.desc);
}

const store = new OfflineWorkspaceStore();

function readDevE2ESession(): AuthSession | null {
  // DEV-only local fixture for visual QA. Never active in production builds.
  // Guarded by DEV + explicit opt-in env flag so it cannot be enabled in production.
  if (!import.meta.env.DEV || import.meta.env.PROD) return null;
  if ((import.meta.env.VITE_E2E_FIXTURES as string | undefined) !== '1') return null;
  try {
    const params = new URLSearchParams(window.location.search);
    const mode = params.get('e2e');
    if (mode !== 'workspace' && mode !== 'owner') return null;
    return {
      uid: 'e2e-local-user',
      email: 'qa@sora.local',
      displayName: mode === 'owner' ? 'QA Owner Preview' : 'QA Workspace Preview',
      idToken: '',
      refreshToken: '',
      expiresAtMillis: Date.now() + 60 * 60 * 1000
    };
  } catch {
    return null;
  }
}

export default function App() {
  const devE2E = useMemo(() => readDevE2ESession(), []);
  if (devE2E) seedDevE2EWorkspace(store);
  const [route, setRoute] = useState<Route>(() => {
    const r = parseRoute(window.location.pathname);
    if (devE2E && new URLSearchParams(window.location.search).get('e2e')) return 'app';
    return r;
  });
  const [session, setSession] = useState<AuthSession | null>(() => devE2E ?? store.loadAuthSession());
  const [lang, setLang] = useState<AppLanguage>(() => store.loadWorkspace((devE2E ?? store.loadAuthSession())?.uid).settings.language ?? 'en');
  const firebaseEnv = useMemo(() => readFirebaseWebEnv(), []);
  const firebaseConfigured = isFirebaseSyncConfigured(firebaseEnv);

  useEffect(() => { applyDocumentDirection(lang); updateSeo(route, lang); }, [lang, route]);

  useEffect(() => {
    const onPop = () => setRoute(parseRoute(window.location.pathname));
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  useEffect(() => {
    // preserve intended destination for auth
    const params = new URLSearchParams(window.location.search);
    const next = params.get('next');
    if (session && next === '/app' && route !== 'app') {
      navigate('app');
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let active = true;
    if (devE2E) return;
    const s = store.loadAuthSession();
    if (!s || !firebaseConfigured) return;
    void ensureFreshSession(s, firebaseEnv).then((fresh) => {
      if (!active) return;
      if (fresh.idToken !== s.idToken) {
        store.saveAuthSession(fresh);
        setSession(fresh);
      }
    }).catch(() => {
      // keep local session; workspace handles sync errors explicitly
    });
    return () => { active = false; };
  }, [firebaseConfigured, firebaseEnv, devE2E]);

  const navigate = (next: Route, opts?: { replace?: boolean; nextPath?: string }) => {
    const url = new URL(window.location.href);
    url.pathname = pathFor(next);
    if (opts?.nextPath) url.searchParams.set('next', opts.nextPath); else url.searchParams.delete('next');
    if (opts?.replace) window.history.replaceState({}, '', url);
    else window.history.pushState({}, '', url);
    setRoute(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleContinueWeb = () => {
    if (session) { navigate('app'); return; }
    const url = new URL(window.location.href);
    url.pathname = '/app';
    url.searchParams.set('next', '/app');
    window.history.pushState({}, '', url);
    setRoute('app');
  };

  const handleAuthed = (nextSession: AuthSession) => {
    store.saveAuthSession(nextSession);
    setSession(nextSession);
    const params = new URLSearchParams(window.location.search);
    const next = params.get('next');
    navigate(next === '/app' ? 'app' : 'app', { replace: true });
  };

  const handleSignOut = () => {
    store.saveAuthSession(null);
    setSession(null);
    navigate('home', { replace: true });
  };

  if (route === 'download') {
    return <DownloadPage lang={lang} onLangChange={setLang} onNavigate={navigate} onContinueWeb={handleContinueWeb} isAuthed={!!session} />;
  }

  if (route === 'app') {
    if (!session) {
      return <AuthGate lang={lang} onLangChange={setLang} firebaseEnv={firebaseEnv} firebaseConfigured={firebaseConfigured} onAuthed={handleAuthed} onBack={() => navigate('home')} />;
    }
    return <WorkspaceApp onExitToHome={() => navigate('home')} onSignOut={handleSignOut} />;
  }

  return <LandingPage lang={lang} onLangChange={setLang} onNavigate={navigate} onContinueWeb={handleContinueWeb} isAuthed={!!session} />;
}
