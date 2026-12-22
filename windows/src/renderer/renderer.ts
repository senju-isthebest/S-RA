interface SoraDesktopBridge {
  loadState(): Promise<DesktopRendererState>;
  saveState(state: DesktopRendererState): Promise<boolean>;
  openBookFile(): Promise<{ book: DesktopBook | null; error: string | null }>;
  deleteBook(bookId: string): Promise<boolean>;
  askBook(bookId: string, query: string): Promise<{ passages: Array<{ chapterNumber: number; pageNumber: number; excerpt: string }>; answer: string }>;
  analyzeChapters(bookId: string): Promise<DesktopBook>;
  testOllama(): Promise<{ ok: boolean; models: string[]; message: string }>;
  evaluateExamAnswer(question: DesktopQuestion, answer: string): Promise<{ isCorrect: boolean; feedback: string }>;
  setSecret(keyName: string, value: string): Promise<boolean>;
  getSecretStatus(keyName: string): Promise<boolean>;
  exportJson(): Promise<string | null>;
  authStatus(): Promise<{ configured: boolean; googleConfigured: boolean; signedIn: boolean; uid: string; email: string; displayName: string }>;
  authSignIn(email: string, password: string): Promise<{ uid: string; email: string; displayName: string }>;
  authSignUp(email: string, password: string, displayName: string): Promise<{ uid: string; email: string; displayName: string }>;
  authSignInGoogle(): Promise<{ uid: string; email: string; displayName: string }>;
  authSignOut(): Promise<boolean>;
  authDeleteAccount(confirmText: string): Promise<boolean>;
  getSyncState(): Promise<{ status: string; pendingCount: number; deadLetterCount?: number; lastError?: string; localOnlyMode?: boolean }>;
  retryDeadLetters(): Promise<number>;
  syncNow(): Promise<{ status: string; pendingCount: number; deadLetterCount?: number; lastError?: string }>;
  upsertNote(note: DesktopStudyNote): Promise<boolean>;
  deleteNote(noteId: string): Promise<boolean>;
}

interface DesktopBook {
  id: string;
  title: string;
  subjectName: string;
  totalPages: number;
  currentPage: number;
  bookmarkedPages: number[];
  chapters: Array<{ chapterNumber: number; title: string; summary?: string }>;
  pages: Array<{ pageNumber: number; text: string }>;
}

interface DesktopQuestion {
  id: string;
  bookId: string;
  chapterNumber: number;
  questionType: string;
  questionText: string;
  correctAnswer: string;
  marks: number;
}

interface DesktopFlashcard {
  id: string;
  bookId: string;
  chapterNumber: number;
  front: string;
  back: string;
  easeFactor: number;
  intervalDays: number;
  repetitions: number;
  nextReviewAtMillis: number;
}

interface DesktopStudyNote {
  id: string;
  bookId: string;
  linkedPage: number;
  title: string;
  contentMarkdown: string;
  updatedAtMillis: number;
}

interface DesktopRendererState {
  language: 'en' | 'ar';
  localOnlyPrivacyMode: boolean;
  settingsUpdatedAtMillis?: number;
  aiConfig: {
    strategy: string;
    ollamaEndpoint: string;
    ollamaModel: string;
    geminiModel: string;
    fallbackEnabled: boolean;
    timeoutMs: number;
  };
  books: DesktopBook[];
  questions: DesktopQuestion[];
  flashcards: DesktopFlashcard[];
  notes: DesktopStudyNote[];
}

interface Window {
  soraDesktop?: SoraDesktopBridge;
}

let activeTab = 'library';
let state: DesktopRendererState = {
  language: 'en',
  localOnlyPrivacyMode: false,
  settingsUpdatedAtMillis: 0,
  aiConfig: {
    strategy: 'AUTO',
    ollamaEndpoint: 'http://127.0.0.1:11434',
    ollamaModel: 'llama3.2:3b',
    geminiModel: 'gemini-3-flash-preview',
    fallbackEnabled: true,
    timeoutMs: 30000
  },
  books: [],
  questions: [],
  flashcards: [],
  notes: []
};
let selectedBookId = '';
let qaOutput = '';
let statusBanner = '';
let syncOutput = 'IDLE';
let pendingDeleteBookId: string | null = null;
let cardIdx = 0;
let cardFlipped = false;
let isBusy = false;
let authInfo = { configured: false, googleConfigured: false, signedIn: false, uid: '', email: '', displayName: '' };

interface RendererSyncState {
  status: string;
  pendingCount: number;
  deadLetterCount?: number;
  lastError?: string;
  localOnlyMode?: boolean;
}

function formatSyncState(s: RendererSyncState): string {
  return `${s.status} (${s.pendingCount})${s.lastError ? ` - ${s.lastError}` : ''}`;
}

async function refreshSyncState(): Promise<void> {
  const bridge = window.soraDesktop;
  if (!bridge?.getSyncState) return;
  try {
    const meta = await bridge.getSyncState();
    if (meta) syncOutput = formatSyncState(meta);
  } catch {
    // Keep the previous display value if status retrieval fails.
  }
}

async function persistState(): Promise<void> {
  await window.soraDesktop?.saveState(state);
  await refreshSyncState();
}

function applyDir(): void {
  document.documentElement.lang = state.language;
  document.documentElement.dir = state.language === 'ar' ? 'rtl' : 'ltr';
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, text = '', className = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function applySm2Rating(card: DesktopFlashcard, rating: 'HARD' | 'MEDIUM' | 'EASY'): DesktopFlashcard {
  const q = rating === 'HARD' ? 2 : rating === 'MEDIUM' ? 4 : 5;
  let ease = card.easeFactor + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02));
  if (ease < 1.3) ease = 1.3;
  let reps = card.repetitions;
  let intervalDays = card.intervalDays;
  if (q < 3) {
    reps = 0;
    intervalDays = 1;
  } else {
    if (reps === 0) intervalDays = 1;
    else if (reps === 1) intervalDays = 6;
    else intervalDays = Math.max(1, Math.round(intervalDays * ease));
    reps += 1;
  }
  return {
    ...card,
    easeFactor: Number(ease.toFixed(2)),
    intervalDays,
    repetitions: reps,
    nextReviewAtMillis: Date.now() + intervalDays * 86_400_000
  };
}

function render(): void {
  applyDir();
  const root = document.getElementById('app');
  if (!root) return;
  root.replaceChildren();

  const shell = el('div', '', 'shell');
  const isAr = state.language === 'ar';

  const header = el('div', '', 'header');
  const brand = el('div');
  brand.append(
    el('strong', isAr ? 'سُورا لسطح المكتب' : 'SŌRA Desktop'),
    el('div', isAr ? 'بيئة التعلم الذكية لنظام ويندوز' : 'Windows Learning Workspace & Offline AI Engine', 'muted')
  );

  const controls = el('div', '', 'tabs');
  const enBtn = el('button', 'EN', state.language === 'en' ? 'active' : '') as HTMLButtonElement;
  enBtn.disabled = isBusy;
  enBtn.onclick = async () => {
    state.language = 'en';
    state.settingsUpdatedAtMillis = Date.now();
    await persistState();
    render();
  };
  const arBtn = el('button', 'عربي', state.language === 'ar' ? 'active' : '') as HTMLButtonElement;
  arBtn.disabled = isBusy;
  arBtn.onclick = async () => {
    state.language = 'ar';
    state.settingsUpdatedAtMillis = Date.now();
    await persistState();
    render();
  };
  controls.append(enBtn, arBtn);
  header.append(brand, controls);

  const nav = el('div', '', 'tabs');
  const navItems: Array<[string, string]> = [
    ['library', isAr ? 'المكتبة' : 'Library'],
    ['reader', isAr ? 'القارئ والأسئلة' : 'Reader & Q&A'],
    ['exams', isAr ? 'الاختبارات' : 'Exam Engine'],
    ['flashcards', isAr ? 'البطاقات والملاحظات' : 'Flashcards & Notes'],
    ['security', isAr ? 'المزامنة والأمان' : 'Sync & Security']
  ];
  navItems.forEach(([id, label]) => {
    const b = el('button', label, activeTab === id ? 'active' : '');
    b.onclick = () => {
      activeTab = id;
      render();
    };
    nav.append(b);
  });

  const body = el('div', '', 'card');
  const currentBook = state.books.find((b) => b.id === selectedBookId) ?? state.books[0];

  if (statusBanner) {
    body.append(el('div', statusBanner, 'passage'));
  }

  if (activeTab === 'library') {
    const openBtn = el('button', isAr ? 'فتح ملف كتاب (.txt / .md / .pdf)' : 'Open Textbook File (.txt / .md / .pdf)', 'primary') as HTMLButtonElement;
    openBtn.disabled = isBusy;
    openBtn.onclick = async () => {
      isBusy = true;
      render();
      try {
        const res = await window.soraDesktop?.openBookFile();
        if (res?.error) {
          statusBanner = res.error;
          return;
        }
        if (res?.book) {
          statusBanner = '';
          state = (await window.soraDesktop?.loadState()) ?? state;
          selectedBookId = res.book.id;
          activeTab = 'reader';
          await refreshSyncState();
        }
      } finally {
        isBusy = false;
        render();
      }
    };
    body.append(openBtn);
    state.books.forEach((b) => {
      const row = el('div', '', 'passage');
      const btn = el('button', `${b.title} (${b.totalPages}p)`);
      btn.onclick = () => {
        selectedBookId = b.id;
        activeTab = 'reader';
        render();
      };
      row.append(btn);
      if (pendingDeleteBookId === b.id) {
        const confirmBtn = el('button', isAr ? 'تأكيد الحذف' : 'Confirm Delete', 'primary') as HTMLButtonElement;
        confirmBtn.disabled = isBusy;
        confirmBtn.onclick = async () => {
          isBusy = true;
          pendingDeleteBookId = null;
          render();
          try {
            await window.soraDesktop?.deleteBook(b.id);
            state = (await window.soraDesktop?.loadState()) ?? state;
            await refreshSyncState();
            if (selectedBookId === b.id) selectedBookId = state.books[0]?.id ?? '';
          } finally {
            isBusy = false;
            render();
          }
        };
        const cancelBtn = el('button', isAr ? 'إلغاء' : 'Cancel');
        cancelBtn.onclick = () => {
          pendingDeleteBookId = null;
          render();
        };
        row.append(confirmBtn, cancelBtn);
      } else {
        const delBtn = el('button', isAr ? 'حذف الكتاب' : 'Delete');
        delBtn.onclick = () => {
          pendingDeleteBookId = b.id;
          render();
        };
        row.append(delBtn);
      }
      body.append(row);
    });
  } else if (activeTab === 'reader') {
    if (!currentBook) {
      body.append(el('p', isAr ? 'قم باستيراد كتاب من المكتبة أولاً.' : 'Import a textbook in Library first.', 'muted'));
    } else {
      body.append(el('h3', `${currentBook.title} — p.${currentBook.currentPage}/${currentBook.totalPages}`));
      const pager = el('div', '', 'tabs');
      const prevBtn = el('button', isAr ? 'السابق' : 'Prev') as HTMLButtonElement;
      prevBtn.disabled = currentBook.currentPage <= 1 || isBusy;
      prevBtn.onclick = async () => {
        currentBook.currentPage = Math.max(1, currentBook.currentPage - 1);
        await persistState();
        render();
      };
      const nextBtn = el('button', isAr ? 'التالي' : 'Next') as HTMLButtonElement;
      nextBtn.disabled = currentBook.currentPage >= currentBook.totalPages || isBusy;
      nextBtn.onclick = async () => {
        currentBook.currentPage = Math.min(currentBook.totalPages, currentBook.currentPage + 1);
        await persistState();
        render();
      };
      const isBookmarked = currentBook.bookmarkedPages.includes(currentBook.currentPage);
      const bmBtn = el('button', isBookmarked ? (isAr ? 'صفحة محفوظة' : 'Bookmarked') : (isAr ? 'حفظ علامة' : 'Bookmark Page'));
      bmBtn.onclick = async () => {
        if (isBookmarked) {
          currentBook.bookmarkedPages = currentBook.bookmarkedPages.filter((p) => p !== currentBook.currentPage);
        } else {
          currentBook.bookmarkedPages = [...currentBook.bookmarkedPages, currentBook.currentPage].sort((a, c) => a - c);
        }
        await persistState();
        render();
      };
      pager.append(prevBtn, nextBtn, bmBtn);
      body.append(pager);

      const pageObj = currentBook.pages[currentBook.currentPage - 1];
      body.append(el('p', pageObj?.text ?? ''));

      const analyzeBtn = el('button', isAr ? 'تحليل الفصول بالذكاء' : 'Analyze Chapters (AI)') as HTMLButtonElement;
      analyzeBtn.disabled = isBusy;
      analyzeBtn.onclick = async () => {
        isBusy = true;
        render();
        try {
          await window.soraDesktop?.analyzeChapters(currentBook.id);
          state = (await window.soraDesktop?.loadState()) ?? state;
          statusBanner = isAr ? 'تم تحليل الفصول.' : 'Chapters analyzed.';
        } catch (err) {
          statusBanner = err instanceof Error ? err.message : 'Analysis failed';
        } finally {
          isBusy = false;
          render();
        }
      };
      body.append(analyzeBtn);

      if (currentBook.chapters.some((c) => c.summary)) {
        const chWrap = el('div');
        currentBook.chapters.forEach((ch) => {
          if (ch.summary) {
            const cEl = el('div', '', 'passage');
            cEl.append(el('strong', `Ch.${ch.chapterNumber}: ${ch.title}`), el('p', ch.summary, 'muted'));
            chWrap.append(cEl);
          }
        });
        body.append(chWrap);
      }

      const qInput = el('textarea') as HTMLTextAreaElement;
      qInput.rows = 3;
      qInput.placeholder = isAr ? 'اسأل عبر كامل الكتاب...' : 'Ask across the whole textbook...';
      const askBtn = el('button', isAr ? 'اسأل الكتاب' : 'Ask Whole Book', 'primary') as HTMLButtonElement;
      askBtn.disabled = isBusy;
      askBtn.onclick = async () => {
        if (!qInput.value.trim()) return;
        isBusy = true;
        render();
        try {
          const res = await window.soraDesktop?.askBook(currentBook.id, qInput.value);
          if (res) qaOutput = res.answer;
        } finally {
          isBusy = false;
          render();
        }
      };
      body.append(qInput, askBtn);
      if (qaOutput) body.append(el('div', qaOutput, 'passage'));
    }
  } else if (activeTab === 'exams') {
    const items = state.questions.filter((q) => !currentBook || q.bookId === currentBook.id);
    if (items.length === 0) {
      body.append(el('p', isAr ? 'لا توجد أسئلة بعد.' : 'No generated questions yet.', 'muted'));
    } else {
      items.slice(0, 8).forEach((q) => {
        const card = el('div', '', 'passage');
        card.append(el('strong', q.questionText));
        const ans = el('input') as HTMLInputElement;
        const fb = el('div', '', 'muted');
        const chk = el('button', isAr ? 'تحقق' : 'Check Answer');
        chk.onclick = async () => {
          const ev = await window.soraDesktop?.evaluateExamAnswer(q, ans.value);
          if (ev) fb.textContent = `${ev.isCorrect ? '✓' : '✗'} ${ev.feedback}`;
        };
        card.append(ans, chk, fb);
        body.append(card);
      });
    }
  } else if (activeTab === 'flashcards') {
    const grid = el('div', '', 'grid');

    // Flashcards section
    const fcPanel = el('div', '', 'card');
    fcPanel.append(el('h3', isAr ? 'البطاقات التعليمية (SM-2)' : 'Flashcards (SM-2)'));
    const cards = (state.flashcards ?? []).filter((c) => !currentBook || c.bookId === currentBook.id);
    if (cards.length === 0) {
      fcPanel.append(el('p', isAr ? 'لا توجد بطاقات بعد.' : 'No flashcards yet.', 'muted'));
    } else {
      const currentCard = cards[cardIdx % cards.length];
      const cardBox = el('div', '', 'passage');
      cardBox.append(
        el('div', `Ch.${currentCard.chapterNumber} • ${currentCard.intervalDays}d`, 'muted'),
        el('h4', cardFlipped ? currentCard.back : currentCard.front)
      );
      const fcBtns = el('div', '', 'tabs');
      const flipBtn = el('button', isAr ? 'قلب البطاقة' : 'Flip Card');
      flipBtn.onclick = () => {
        cardFlipped = !cardFlipped;
        render();
      };
      fcBtns.append(flipBtn);
      (['HARD', 'MEDIUM', 'EASY'] as const).forEach((rating) => {
        const rb = el(
          'button',
          rating === 'HARD' ? (isAr ? 'صعب' : 'Hard') : rating === 'MEDIUM' ? (isAr ? 'متوسط' : 'Medium') : (isAr ? 'سهل' : 'Easy'),
          'primary'
        );
        rb.onclick = async () => {
          const updated = applySm2Rating(currentCard, rating);
          state.flashcards = state.flashcards.map((c) => (c.id === updated.id ? updated : c));
          cardFlipped = false;
          cardIdx += 1;
          await persistState();
          render();
        };
        fcBtns.append(rb);
      });
      fcPanel.append(cardBox, fcBtns);
    }
    const newFront = el('input') as HTMLInputElement;
    newFront.placeholder = isAr ? 'وجه البطاقة...' : 'Flashcard front (term/prompt)';
    const newBack = el('input') as HTMLInputElement;
    newBack.placeholder = isAr ? 'ظهر البطاقة...' : 'Flashcard back (answer/formula)';
    const addCardBtn = el('button', isAr ? 'إضافة بطاقة' : 'Add Flashcard');
    addCardBtn.onclick = async () => {
      if (!newFront.value.trim() || !newBack.value.trim()) return;
      const newCard: DesktopFlashcard = {
        id: `fc_${Date.now()}`,
        bookId: currentBook?.id ?? 'general',
        chapterNumber: 1,
        front: newFront.value.trim(),
        back: newBack.value.trim(),
        easeFactor: 2.5,
        intervalDays: 1,
        repetitions: 0,
        nextReviewAtMillis: Date.now()
      };
      state.flashcards = [newCard, ...(state.flashcards ?? [])];
      await persistState();
      render();
    };
    fcPanel.append(newFront, newBack, addCardBtn);

    // Notes section
    const notesPanel = el('div', '', 'card');
    notesPanel.append(el('h3', isAr ? 'الملاحظات الدراسية' : 'Study Notes'));
    const noteTitleIn = el('input') as HTMLInputElement;
    noteTitleIn.placeholder = isAr ? 'عنوان الملاحظة...' : 'Note title';
    const noteBodyIn = el('textarea') as HTMLTextAreaElement;
    noteBodyIn.rows = 3;
    noteBodyIn.placeholder = isAr ? 'محتوى الملاحظة (Markdown)...' : 'Note content (Markdown)...';
    const saveNoteBtn = el('button', isAr ? 'حفظ الملاحظة' : 'Save Note', 'primary') as HTMLButtonElement;
    saveNoteBtn.disabled = isBusy;
    saveNoteBtn.onclick = async () => {
      if (!noteTitleIn.value.trim()) return;
      isBusy = true;
      render();
      try {
        const note: DesktopStudyNote = {
          id: `note_${Date.now()}`,
          bookId: currentBook?.id ?? 'general',
          linkedPage: currentBook?.currentPage ?? 1,
          title: noteTitleIn.value.trim(),
          contentMarkdown: noteBodyIn.value,
          updatedAtMillis: Date.now()
        };
        await window.soraDesktop?.upsertNote(note);
        state = (await window.soraDesktop?.loadState()) ?? state;
        await refreshSyncState();
      } finally {
        isBusy = false;
        render();
      }
    };
    notesPanel.append(noteTitleIn, noteBodyIn, saveNoteBtn);
    (state.notes ?? []).forEach((n) => {
      const nRow = el('div', '', 'passage');
      nRow.append(el('strong', `${n.title} (p.${n.linkedPage})`), el('p', n.contentMarkdown, 'muted'));
      const delN = el('button', isAr ? 'حذف' : 'Delete') as HTMLButtonElement;
      delN.disabled = isBusy;
      delN.onclick = async () => {
        isBusy = true;
        render();
        try {
          await window.soraDesktop?.deleteNote(n.id);
          state = (await window.soraDesktop?.loadState()) ?? state;
          await refreshSyncState();
        } finally {
          isBusy = false;
          render();
        }
      };
      nRow.append(delN);
      notesPanel.append(nRow);
    });

    grid.append(fcPanel, notesPanel);
    body.append(grid);
  } else {
    // Privacy mode toggle
    const privRow = el('label', '', 'tabs');
    const privChk = el('input') as HTMLInputElement;
    privChk.type = 'checkbox';
    privChk.style.width = 'auto';
    privChk.checked = state.localOnlyPrivacyMode;
    privChk.onchange = async () => {
      state.localOnlyPrivacyMode = privChk.checked;
      state.settingsUpdatedAtMillis = Date.now();
      await persistState();
      render();
    };
    privRow.append(privChk, el('span', isAr ? 'وضع الخصوصية المحلي فقط' : 'Local-Only Privacy Mode'));
    body.append(privRow);

    // AI routing settings
    const stratSel = el('select') as HTMLSelectElement;
    ['AUTO', 'OLLAMA_FIRST', 'GEMINI_FIRST', 'OLLAMA_ONLY', 'GEMINI_ONLY'].forEach((s) => {
      const opt = el('option', s) as HTMLOptionElement;
      opt.value = s;
      opt.selected = state.aiConfig.strategy === s;
      stratSel.append(opt);
    });
    const epIn = el('input') as HTMLInputElement;
    epIn.value = state.aiConfig.ollamaEndpoint;
    epIn.placeholder = 'http://127.0.0.1:11434';
    const olModelIn = el('input') as HTMLInputElement;
    olModelIn.value = state.aiConfig.ollamaModel;
    olModelIn.placeholder = 'llama3.2:3b';
    const gemModelIn = el('input') as HTMLInputElement;
    gemModelIn.value = state.aiConfig.geminiModel;
    gemModelIn.placeholder = 'gemini-3-flash-preview';
    const saveAiBtn = el('button', isAr ? 'حفظ إعدادات الذكاء' : 'Save AI Settings');
    saveAiBtn.onclick = async () => {
      state.aiConfig.strategy = stratSel.value;
      state.aiConfig.ollamaEndpoint = epIn.value.trim();
      state.aiConfig.ollamaModel = olModelIn.value.trim() || 'llama3.2:3b';
      state.aiConfig.geminiModel = gemModelIn.value.trim() || 'gemini-3-flash-preview';
      state.settingsUpdatedAtMillis = Date.now();
      await persistState();
      statusBanner = isAr ? 'تم حفظ إعدادات الذكاء.' : 'AI configuration saved.';
      render();
    };
    body.append(stratSel, epIn, olModelIn, gemModelIn, saveAiBtn);

    // Auth controls
    if (!authInfo.configured) {
      body.append(
        el(
          'div',
          isAr
            ? 'متغيرات Firebase غير مهيأة؛ العمل المحلي متاح والمزامنة تتطلب تهيئة الحساب.'
            : 'Firebase desktop config missing; local study active, cloud sync requires SORA_FIREBASE_* env.',
          'muted'
        )
      );
    } else if (!authInfo.signedIn) {
      if (authInfo.googleConfigured) {
        const googleBtn = el('button', isAr ? 'المتابعة عبر Google' : 'Continue with Google', 'primary') as HTMLButtonElement;
        googleBtn.disabled = isBusy;
        googleBtn.onclick = async () => {
          isBusy = true;
          render();
          try {
            const profile = await window.soraDesktop?.authSignInGoogle();
            authInfo = (await window.soraDesktop?.authStatus()) ?? authInfo;
            state = (await window.soraDesktop?.loadState()) ?? state;
            await refreshSyncState();
            selectedBookId = state.books[0]?.id ?? '';
            pendingDeleteBookId = null;
            statusBanner = `Signed in: ${profile?.email ?? authInfo.email}`;
          } catch (e) {
            statusBanner = e instanceof Error ? e.message : 'Google sign-in failed';
          } finally {
            isBusy = false;
            render();
          }
        };
        body.append(googleBtn);
      } else {
        body.append(
          el(
            'p',
            isAr
              ? 'تسجيل الدخول عبر Google يحتاج إلى SORA_GOOGLE_DESKTOP_CLIENT_ID.'
              : 'Google sign-in needs SORA_GOOGLE_DESKTOP_CLIENT_ID in the desktop environment.',
            'muted'
          )
        );
      }
      body.append(el('p', isAr ? 'أو استخدم البريد الإلكتروني' : 'or continue with email', 'muted'));
      const emailIn = el('input') as HTMLInputElement;
      emailIn.type = 'email';
      emailIn.placeholder = 'Email';
      const passIn = el('input') as HTMLInputElement;
      passIn.type = 'password';
      passIn.placeholder = 'Password';
      const inBtn = el('button', isAr ? 'تسجيل الدخول' : 'Sign In', 'primary') as HTMLButtonElement;
      inBtn.disabled = isBusy;
      inBtn.onclick = async () => {
        isBusy = true;
        render();
        try {
          await window.soraDesktop?.authSignIn(emailIn.value, passIn.value);
          authInfo = (await window.soraDesktop?.authStatus()) ?? authInfo;
          state = (await window.soraDesktop?.loadState()) ?? state;
          await refreshSyncState();
          selectedBookId = state.books[0]?.id ?? '';
          pendingDeleteBookId = null;
          statusBanner = `Signed in: ${authInfo.email}`;
        } catch (e) {
          statusBanner = e instanceof Error ? e.message : 'Sign-in failed';
        } finally {
          isBusy = false;
          render();
        }
      };
      const upBtn = el('button', isAr ? 'إنشاء حساب' : 'Create Account') as HTMLButtonElement;
      upBtn.disabled = isBusy;
      upBtn.onclick = async () => {
        isBusy = true;
        render();
        try {
          await window.soraDesktop?.authSignUp(emailIn.value, passIn.value, '');
          authInfo = (await window.soraDesktop?.authStatus()) ?? authInfo;
          state = (await window.soraDesktop?.loadState()) ?? state;
          await refreshSyncState();
          selectedBookId = state.books[0]?.id ?? '';
          pendingDeleteBookId = null;
          statusBanner = `Account created: ${authInfo.email}`;
        } catch (e) {
          statusBanner = e instanceof Error ? e.message : 'Sign-up failed';
        } finally {
          isBusy = false;
          render();
        }
      };
      body.append(emailIn, passIn, inBtn, upBtn);
    } else {
      body.append(el('div', `${isAr ? 'مسجل الدخول:' : 'Signed in:'} ${authInfo.email}`));
      const outBtn = el('button', isAr ? 'تسجيل الخروج' : 'Sign Out') as HTMLButtonElement;
      outBtn.disabled = isBusy;
      outBtn.onclick = async () => {
        isBusy = true;
        render();
        try {
          await window.soraDesktop?.authSignOut();
          authInfo = (await window.soraDesktop?.authStatus()) ?? authInfo;
          state = (await window.soraDesktop?.loadState()) ?? state;
          await refreshSyncState();
          selectedBookId = state.books[0]?.id ?? '';
          pendingDeleteBookId = null;
        } finally {
          isBusy = false;
          render();
        }
      };
      const delConf = el('input') as HTMLInputElement;
      delConf.placeholder = isAr ? 'اكتب DELETE لحذف الحساب' : 'Type DELETE to erase cloud account';
      const delAccBtn = el('button', isAr ? 'حذف الحساب نهائياً' : 'Delete Cloud Account') as HTMLButtonElement;
      delAccBtn.disabled = isBusy;
      delAccBtn.onclick = async () => {
        isBusy = true;
        render();
        try {
          await window.soraDesktop?.authDeleteAccount(delConf.value);
          authInfo = (await window.soraDesktop?.authStatus()) ?? authInfo;
          state = (await window.soraDesktop?.loadState()) ?? state;
          await refreshSyncState();
          selectedBookId = state.books[0]?.id ?? '';
          pendingDeleteBookId = null;
          statusBanner = 'Account permanently deleted.';
        } catch (e) {
          statusBanner = e instanceof Error ? e.message : 'Delete failed';
        } finally {
          isBusy = false;
          render();
        }
      };
      body.append(outBtn, delConf, delAccBtn);
    }

    const syncBtn = el('button', isAr ? 'مزامنة الآن' : 'Sync Now', 'primary') as HTMLButtonElement;
    syncBtn.disabled = isBusy;
    syncBtn.onclick = async () => {
      isBusy = true;
      render();
      try {
        const s = await window.soraDesktop?.syncNow();
        if (s) {
          syncOutput = formatSyncState(s);
          state = (await window.soraDesktop?.loadState()) ?? state;
        }
        await refreshSyncState();
      } finally {
        isBusy = false;
        render();
      }
    };
    const retryBtn = el('button', isAr ? 'إعادة محاولة المتعثرة' : 'Retry Dead Letters');
    retryBtn.onclick = async () => {
      const n = await window.soraDesktop?.retryDeadLetters();
      await refreshSyncState();
      statusBanner = `Requeued ${n ?? 0} failed sync op(s).`;
      render();
    };
    const testOllamaBtn = el('button', isAr ? 'اختبار Ollama' : 'Test Ollama') as HTMLButtonElement;
    testOllamaBtn.disabled = isBusy;
    testOllamaBtn.onclick = async () => {
      isBusy = true;
      render();
      try {
        const r = await window.soraDesktop?.testOllama();
        statusBanner = r?.message ?? 'Ollama test unavailable';
      } finally {
        isBusy = false;
        render();
      }
    };
    const expBtn = el('button', isAr ? 'تصدير بيانات الدراسة JSON' : 'Export Workspace JSON (No Secrets)');
    expBtn.onclick = async () => {
      await window.soraDesktop?.exportJson();
    };
    const keyInput = el('input') as HTMLInputElement;
    keyInput.type = 'password';
    keyInput.placeholder = isAr ? 'مفتاح Gemini (محلي مشفر بالخزنة)' : 'Gemini API Key (Encrypted in Desktop Vault)';
    const saveKeyBtn = el('button', isAr ? 'حفظ المفتاح المشفر' : 'Save Encrypted Key');
    saveKeyBtn.onclick = async () => {
      await window.soraDesktop?.setSecret('gemini_api_key', keyInput.value);
      keyInput.value = '';
      statusBanner = isAr ? 'تم حفظ المفتاح المشفر في الخزنة.' : 'Encrypted key saved in Desktop Vault.';
      render();
    };
    body.append(
      el('div', `Cloud Sync: ${syncOutput}`, 'muted'),
      syncBtn,
      retryBtn,
      testOllamaBtn,
      expBtn,
      keyInput,
      saveKeyBtn
    );
  }

  shell.append(header, nav, body);
  root.append(shell);
}

async function init(): Promise<void> {
  if (window.soraDesktop) {
    state = await window.soraDesktop.loadState();
    authInfo = await window.soraDesktop.authStatus();
    await refreshSyncState();
    selectedBookId = state.books[0]?.id ?? '';
  }
  render();
}

void init();
