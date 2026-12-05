import * as assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { FirebaseDesktopClient, DesktopFirebaseError } from '../main/firebaseSyncClient.js';
import {
  validateAskBookArgs,
  validateAuthCredentials,
  validateEvaluateAnswerArgs,
  validateExportPdfSpec,
  validateNoteInput,
  validateSecretKeyName,
  validateStudyAssistantInput,
  validateWorkspaceStateInput
} from '../main/ipcValidators.js';
import { extractPdfFromBuffer } from '../main/pdfExtractor.js';
import { DesktopVaultStore, assertSafeChildPath, normalizeScopeUid } from '../main/vaultStore.js';
import { redactSecrets, routeAiRequest, validateOllamaEndpoint } from '../shared/aiRouter.js';
import { computeDesktopAnalytics, selectDesktopQuestionsForTopicPractice } from '../shared/analyticsEngine.js';
import { buildDesktopBook, retrievePassages } from '../shared/bookRetriever.js';
import { ConflictResolver, processSyncQueue } from '../shared/conflictResolver.js';
import { evaluateAnswerOffline } from '../shared/examEngine.js';
import { DESKTOP_STRINGS } from '../shared/i18n.js';
import type { ExportDocType, QuestionItem } from '../shared/models.js';
import { DesktopExportFactory, escapeDesktopHtml, renderDesktopPrintableHtml } from '../shared/pdfExporter.js';
import { runDesktopStudyAssistant, tutorApproachInstructions } from '../shared/studyAssistant.js';

function buildMinimalPdf(pageTexts: string[]): Uint8Array {
  const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
  const objs: string[] = [];
  const pNums: number[] = [];
  let next = 4;
  for (let i = 0; i < pageTexts.length; i++) {
    pNums.push(next);
    next += 2;
  }
  objs.push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
  objs.push(`2 0 obj\n<< /Type /Pages /Kids [${pNums.map((n) => `${n} 0 R`).join(' ')}] /Count ${pageTexts.length} >>\nendobj\n`);
  objs.push('3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n');

  pageTexts.forEach((txt, idx) => {
    const pObj = pNums[idx];
    const cObj = pObj + 1;
    const stream = `BT /F1 12 Tf 72 720 Td (${esc(txt)}) Tj ET`;
    objs.push(`${pObj} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${cObj} 0 R >>\nendobj\n`);
    objs.push(`${cObj} 0 obj\n<< /Length ${Buffer.byteLength(stream, 'utf8')} >>\nstream\n${stream}\nendstream\nendobj\n`);
  });

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (const o of objs) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += o;
  }
  const xref = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${offsets.length}\n0000000000 65535 f \n`;
  for (let i = 1; i < offsets.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Uint8Array.from(Buffer.from(pdf, 'utf8'));
}

test('i18n EN and AR keys match with zero blank entries', () => {
  const enKeys = Object.keys(DESKTOP_STRINGS.en).sort();
  const arKeys = Object.keys(DESKTOP_STRINGS.ar).sort();
  assert.deepEqual(arKeys, enKeys);
  for (const k of arKeys) {
    const val = DESKTOP_STRINGS.ar[k as keyof typeof DESKTOP_STRINGS.ar];
    assert.ok(val.trim().length > 0);
  }
});

test('DesktopVaultStore encrypts secrets, isolates UID queues, quarantines corrupt queues, and blocks path traversal', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sora-win-test-'));
  try {
    assert.throws(() => assertSafeChildPath(dir, '../../outside.json'), /Path traversal rejected/);

    const vault = new DesktopVaultStore(dir);
    vault.setSecret('gemini_api_key', 'AIzaWinVaultSecret888');
    assert.equal(vault.getSecret('gemini_api_key'), 'AIzaWinVaultSecret888');

    const rawVault = fs.readFileSync(path.join(dir, 'vault.enc.json'), 'utf8');
    assert.equal(rawVault.includes('AIzaWinVaultSecret888'), false);
    assert.ok(rawVault.includes('gcm:'));

    const exported = vault.exportNonSecretJson();
    assert.equal(exported.includes('AIzaWinVaultSecret888'), false);

    // Per-UID queue isolation & coalescing
    vault.enqueueOperation(
      { id: 'opA', opType: 'UPSERT_NOTE', entityId: 'n1', payloadJson: '{}', createdAtMillis: 1, attempts: 0, lastError: '' },
      'uid_A'
    );
    vault.enqueueOperation(
      { id: 'opB', opType: 'UPSERT_NOTE', entityId: 'n2', payloadJson: '{}', createdAtMillis: 2, attempts: 0, lastError: '' },
      'uid_B'
    );
    assert.deepEqual(vault.loadQueue('uid_A').map((o) => o.id), ['opA']);
    assert.deepEqual(vault.loadQueue('uid_B').map((o) => o.id), ['opB']);

    // Corrupt queue quarantine
    fs.writeFileSync(path.join(dir, 'sync_queue_uid_C.json'), '{broken', 'utf8');
    assert.deepEqual(vault.loadQueue('uid_C'), []);
    const files = fs.readdirSync(dir);
    assert.ok(files.some((f) => f.startsWith('sync_queue_uid_C.corrupt.')));
    assert.equal(vault.loadSyncMeta('uid_C').status, 'ERROR');

    // Auth tokens stored encrypted, never plaintext in auth_profile.json
    vault.saveAuthSession({
      uid: 'u_enc',
      email: 'student@sora.edu',
      displayName: 'Student',
      idToken: 'secret-id-tok',
      refreshToken: 'secret-ref-tok',
      expiresAtMillis: Date.now() + 60_000
    });
    const profRaw = fs.readFileSync(path.join(dir, 'auth_profile.json'), 'utf8');
    assert.equal(profRaw.includes('secret-id-tok'), false);
    assert.equal(profRaw.includes('secret-ref-tok'), false);
    assert.equal(vault.loadAuthSession()?.idToken, 'secret-id-tok');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('Electron BrowserWindow enforces security flags, will-navigate block, and IPC validators reject unauthorized inputs', () => {
  const mainSource = fs.readFileSync(path.join(__dirname, '../../src/main/main.ts'), 'utf8');
  assert.ok(mainSource.includes('contextIsolation: true'));
  assert.ok(mainSource.includes('nodeIntegration: false'));
  assert.ok(mainSource.includes('sandbox: true'));
  assert.ok(mainSource.includes('webSecurity: true'));
  assert.ok(mainSource.includes("'will-navigate'"));
  assert.ok(mainSource.includes('setWindowOpenHandler'));

  assert.equal(validateSecretKeyName('gemini_api_key'), 'gemini_api_key');
  assert.throws(() => validateSecretKeyName('arbitrary_key'), /Unauthorized secret key name/);
  assert.throws(() => validateWorkspaceStateInput({ language: 'fr' }), /Invalid language/);
  assert.throws(() => validateAskBookArgs('', 'hello'), /Invalid bookId/);
  assert.throws(() => validateEvaluateAnswerArgs({}, 'ans'), /Malformed question/);
});

test('pdfExtractor extracts multi-page PDF buffers via pdfjs-dist and rejects corrupt or empty PDFs', async () => {
  const pdf = buildMinimalPdf(['Chapter 1 Kinematics Equations', 'Chapter 2 Thermal Equilibrium']);
  const res = await extractPdfFromBuffer(pdf);
  assert.equal(res.ok, true);
  assert.equal(res.pageCount, 2);
  assert.ok(res.pages[0].text.includes('Kinematics'));
  assert.ok(res.pages[1].text.includes('Thermal Equilibrium'));

  const corrupt = await extractPdfFromBuffer(new TextEncoder().encode('garbage'));
  assert.equal(corrupt.ok, false);
  assert.equal(corrupt.errorCode, 'CORRUPTED_PDF');

  const emptyPdf = buildMinimalPdf(['  ']);
  const emptyRes = await extractPdfFromBuffer(emptyPdf);
  assert.equal(emptyRes.ok, false);
  assert.equal(emptyRes.errorCode, 'EMPTY_TEXT_LAYER');

  const tooBig = await extractPdfFromBuffer(new Uint8Array(64), 32);
  assert.equal(tooBig.ok, false);
  assert.equal(tooBig.errorCode, 'FILE_TOO_LARGE');
});

test('Bilingual BM25 retriever indexes English and Arabic textbook chapters accurately', () => {
  const { book } = buildDesktopBook(
    'Physics Desk',
    'Physics',
    [
      'Newton second law: F = m * a.',
      'الفصل الثاني: الديناميكا الحرارية وإنتروبيا النظام المغلق.'
    ].join('\n\n')
  );
  const en = retrievePassages('Newton second law acceleration', book.pages, book.chapters, 2, 2000);
  assert.ok(en.length >= 1);
  assert.ok(en[0].excerpt.includes('Newton'));

  const ar = retrievePassages('الديناميكا الحراريه انتروبيا', book.pages, book.chapters, 2, 2000);
  assert.ok(ar.length >= 1);
  assert.ok(ar[0].excerpt.includes('الديناميكا'));
});

test('ExamEngine evaluates numeric tolerance, EN/AR booleans, open-ended, and adversarial MATCHING/ORDERING fixtures', () => {
  const base: QuestionItem = {
    id: 'q1',
    bookId: 'b1',
    chapterNumber: 1,
    sourcePage: 1,
    questionType: 'CALCULATION',
    difficulty: 'MEDIUM',
    marks: 4,
    questionText: 'Calculate g',
    options: [],
    correctAnswer: '9.81',
    explanation: ''
  };
  assert.equal(evaluateAnswerOffline(base, '9.8').isCorrect, true);
  assert.equal(evaluateAnswerOffline({ ...base, questionType: 'TRUE_FALSE', correctAnswer: 'True' }, 'صح').isCorrect, true);
  assert.equal(
    evaluateAnswerOffline(
      { ...base, questionType: 'EXPLAIN_JUSTIFY', correctAnswer: 'Entropy increases toward thermodynamic equilibrium' },
      'Entropy increases toward equilibrium'
    ).isCorrect,
    true
  );

  const matchQ: QuestionItem = {
    ...base,
    questionType: 'MATCHING',
    correctAnswer: 'Newton=Force; Joule=Energy; Watt=Power; Pascal=Pressure'
  };
  assert.equal(evaluateAnswerOffline(matchQ, 'Watt=Power\nNewton=Force\nJoule=Energy\nPascal=Pressure').isCorrect, true);
  assert.equal(
    evaluateAnswerOffline(matchQ, 'Newton=Force; Newton=Energy; Newton=Power; Newton=Pressure; Newton=Wrong').isCorrect,
    false
  );

  const orderQ: QuestionItem = {
    ...base,
    questionType: 'ORDERING',
    correctAnswer: '1995 -> 2005 -> 2015'
  };
  assert.equal(evaluateAnswerOffline(orderQ, '1. 1995 -> 2. 2005 -> 3. 2015').isCorrect, true);
  assert.equal(evaluateAnswerOffline(orderQ, '2015 -> 2005 -> 1995').isCorrect, false);
});

test('FirebaseDesktopClient fails closed without auth/config and supports real REST auth, commit, pull, and delete', async () => {
  const op = { id: 'o1', opType: 'UPSERT_NOTE' as const, entityId: 'n1', payloadJson: '{}', createdAtMillis: 1, attempts: 0, lastError: '' };
  const unconfigured = new FirebaseDesktopClient({ apiKey: '', projectId: '', databaseId: 'db1' });
  await assert.rejects(() => unconfigured.pushOperation(op, null), DesktopFirebaseError);

  const calls: string[] = [];
  const client = new FirebaseDesktopClient(
    { apiKey: 'desk-key', projectId: 'demo-proj', databaseId: 'db1' },
    async (url, init) => {
      const s = String(url);
      calls.push(`${init?.method ?? 'GET'} ${s}`);
      if (s.includes('accounts:signInWithPassword')) {
        return new Response(JSON.stringify({ localId: 'u_desk', email: 'd@sora.edu', idToken: 'tok1', refreshToken: 'ref1', expiresIn: '3600' }), { status: 200 });
      }
      if (s.includes('/documents/users/u_desk') && (init?.method ?? 'GET') === 'GET' && !s.includes('/books') && !s.includes('/notes')) {
        return new Response('missing', { status: 404 });
      }
      if (s.includes(':commit')) {
        return new Response(JSON.stringify({ writeResults: [{}] }), { status: 200 });
      }
      return new Response(JSON.stringify({ documents: [] }), { status: 200 });
    }
  );

  const session = await client.signIn('d@sora.edu', 'pw1234');
  assert.equal(session.uid, 'u_desk');
  assert.ok(calls.some((c) => c.includes(':commit')));

  await client.pushOperation({ ...op, payloadJson: JSON.stringify({ title: 'Note 1', contentMarkdown: 'Hi' }) }, session);
  const pulled = await client.pullWorkspace(session);
  assert.deepEqual(pulled.books, []);
  const del = await client.deleteAllCloudUserData(session);
  assert.equal(del.ok, true);
});

test('ConflictResolver, queue retries, SSRF guards, header-only Gemini key, and privacy mode enforce security', async () => {
  const merged = ConflictResolver.mergeReadingPage(8, 15, 2000, 2500);
  assert.equal(merged.page, 15);

  let attempt = 0;
  const res = await processSyncQueue(
    [{ id: 'op1', opType: 'UPSERT_BOOK', entityId: 'b1', payloadJson: '{}', createdAtMillis: 1, attempts: 0, lastError: '' }],
    async () => {
      attempt++;
      if (attempt === 1) throw new Error('Network glitch');
    }
  );
  assert.equal(res.remaining.length, 0);
  assert.equal(res.processedCount, 1);

  assert.equal(validateOllamaEndpoint('http://127.0.0.1:11434').valid, true);
  assert.equal(validateOllamaEndpoint('http://0.0.0.0:11434').valid, false);
  assert.equal(validateOllamaEndpoint('http://169.254.169.254').valid, false);
  assert.equal(validateOllamaEndpoint('http://metadata.google.internal').valid, false);
  assert.equal(validateOllamaEndpoint('http://user:pass@localhost:11434').valid, false);
  assert.equal(validateOllamaEndpoint('http://remote-server.example.com:11434').valid, false);
  assert.equal(redactSecrets('err key=AIzaSecret123456789012').includes('AIzaSecret'), false);

  let seenUrl = '';
  let seenHeader = '';
  const routed = await routeAiRequest(
    'Hi',
    'Sys',
    {
      strategy: 'OLLAMA_FIRST',
      fallbackEnabled: true,
      ollamaEndpoint: 'http://127.0.0.1:11434',
      ollamaModel: 'llama3.2:3b',
      geminiModel: 'gemini-3-flash-preview',
      timeoutMs: 5000
    },
    'key-123',
    async (url, init) => {
      seenUrl = String(url);
      if (seenUrl.includes('11434')) return new Response('err', { status: 502 });
      seenHeader = (init?.headers as Record<string, string>)?.['x-goog-api-key'] ?? '';
      return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Gemini OK' }] } }] }), { status: 200 });
    }
  );
  assert.equal(routed.provider, 'GEMINI');
  assert.equal(seenUrl.includes('key='), false);
  assert.equal(seenHeader, 'key-123');

  await assert.rejects(
    () =>
      routeAiRequest(
        'Hi',
        'Sys',
        {
          strategy: 'GEMINI_ONLY',
          fallbackEnabled: false,
          ollamaEndpoint: 'http://127.0.0.1:11434',
          ollamaModel: 'llama3.2:3b',
          geminiModel: 'gemini-3-flash-preview',
          timeoutMs: 5000
        },
        'key-123',
        fetch,
        { localOnlyPrivacyMode: true }
      ),
    /Local-Only Privacy Mode/
  );
});

test('DesktopVaultStore isolates workspaces per UID, IPC validators sanitize malformed entries, and fd-* HTTPS hosts are permitted', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sora-win-uid-test-'));
  try {
    const vault = new DesktopVaultStore(dir);
    const wsA = { ...vault.loadWorkspace('uid_A'), books: [buildDesktopBook('Account A', 'Chem', 'Chapter 1 Atoms').book] };
    const wsB = { ...vault.loadWorkspace('uid_B'), books: [buildDesktopBook('Account B', 'Bio', 'Chapter 1 Cells').book] };
    vault.saveWorkspace(wsA, 'uid_A');
    vault.saveWorkspace(wsB, 'uid_B');

    assert.deepEqual(vault.loadWorkspace('uid_A').books.map((b) => b.title), ['Account A']);
    assert.deepEqual(vault.loadWorkspace('uid_B').books.map((b) => b.title), ['Account B']);
    assert.equal(vault.loadWorkspace('guest').books.length, 0);

    vault.clearAccountData('uid_A');
    assert.equal(vault.loadWorkspace('uid_A').books.length, 0);
    assert.deepEqual(vault.loadWorkspace('uid_B').books.map((b) => b.title), ['Account B']);

    const sanitized = validateWorkspaceStateInput({
      language: 'en',
      localOnlyPrivacyMode: false,
      aiConfig: { strategy: 'AUTO', geminiApiKey: 'shouldBeDropped' },
      books: [null, { id: 'b1', totalPages: 2, currentPage: 999, bookmarkedPages: [1, 999], pages: [] }],
      questions: [],
      flashcards: [],
      notes: []
    });
    assert.equal(sanitized.books.length, 1);
    assert.equal(sanitized.books[0].currentPage, 2);
    assert.deepEqual(sanitized.books[0].bookmarkedPages, [1]);
    assert.equal('geminiApiKey' in sanitized.aiConfig, false);

    assert.throws(() => validateAuthCredentials('not-an-email', 'short'), /Invalid email/);
    assert.throws(() => validateAuthCredentials('ok@edu.org', '123'), /Password must be/);
    const validNote = validateNoteInput({ id: 'n1', title: 'Optics', contentMarkdown: 'Snell' });
    assert.equal(validNote.title, 'Optics');

    assert.equal(validateOllamaEndpoint('https://fd-ollama.example.com').valid, true);
    assert.equal(validateOllamaEndpoint('https://[fd00::1]:11434').valid, false);
    assert.equal(validateOllamaEndpoint('https://[fe80::1]:11434').valid, false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('normalizeScopeUid prevents punctuation collisions and FirebaseDesktopClient preserves themeMode/aiFallbackEnabled', async () => {
  assert.notEqual(normalizeScopeUid('user.name'), normalizeScopeUid('user_name'));
  assert.notEqual(normalizeScopeUid('a/b'), normalizeScopeUid('a:b'));
  assert.equal(normalizeScopeUid('uid_A'), 'uid_A');

  let capturedCommitBody = '';
  const client = new FirebaseDesktopClient(
    { apiKey: 'k', projectId: 'p', databaseId: 'db' },
    async (url, init) => {
      const s = String(url);
      if (s.includes(':commit')) {
        capturedCommitBody = String(init?.body ?? '');
        return new Response(JSON.stringify({ writeResults: [{}] }), { status: 200 });
      }
      if (s.includes('/preferences')) {
        return new Response(
          JSON.stringify({
            documents: [
              {
                name: 'projects/p/databases/db/documents/users/u1/preferences/app',
                fields: {
                  themeMode: { stringValue: 'LIGHT' },
                  languageCode: { stringValue: 'ar' },
                  aiStrategy: { stringValue: 'OLLAMA_ONLY' },
                  aiFallbackEnabled: { booleanValue: false },
                  ollamaModel: { stringValue: 'qwen2.5:3b' },
                  geminiModel: { stringValue: 'gemini-3-flash-preview' },
                  aiTimeoutMs: { integerValue: '45000' },
                  clientUpdatedAtMillis: { integerValue: '9999' }
                }
              }
            ]
          }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify({ documents: [] }), { status: 200 });
    }
  );
  const session = {
    uid: 'u1',
    email: 'a@b.c',
    displayName: 'A',
    idToken: 'tok',
    refreshToken: 'ref',
    expiresAtMillis: Date.now() + 60_000
  };
  await client.pushOperation(
    {
      id: 'pref1',
      opType: 'SYNC_PREFS',
      entityId: 'app',
      payloadJson: JSON.stringify({ themeMode: 'LIGHT', languageCode: 'ar', aiFallbackEnabled: false }),
      createdAtMillis: 100,
      attempts: 0,
      lastError: ''
    },
    session
  );
  assert.ok(capturedCommitBody.includes('"LIGHT"'));
  assert.ok(capturedCommitBody.includes('"booleanValue":false'));

  const pulled = await client.pullWorkspace(session);
  assert.equal(pulled.preferences?.theme, 'light');
  assert.equal(pulled.preferences?.language, 'ar');
  assert.equal(pulled.preferences?.aiConfig.fallbackEnabled, false);
});

test('computeDesktopAnalytics enforces honest zero progress for unread books and computes streak, topics, and deltas', () => {
  const now = new Date(2026, 6, 15, 14, 0, 0).getTime();
  const day = 86_400_000;
  const { book } = buildDesktopBook('Mechanics', 'Physics', 'Newton laws and momentum.\n\nThermodynamics and entropy.');
  book.currentPage = book.totalPages; // passive reader cursor must NOT inflate overallProgressPercent

  const emptyAssessments = computeDesktopAnalytics({
    books: [book],
    questions: [],
    flashcards: [],
    exams: [],
    notes: [],
    nowMillis: now
  });
  assert.equal(emptyAssessments.overallProgressPercent, 0);
  assert.equal(emptyAssessments.reliableStreakDays, 0);
  assert.equal(emptyAssessments.hasReliableTimelineData, false);

  const qWeak: QuestionItem = {
    id: 'qw1',
    bookId: book.id,
    chapterNumber: 1,
    sourcePage: 1,
    questionType: 'MCQ',
    difficulty: 'MEDIUM',
    marks: 2,
    questionText: 'What is impulse?',
    options: ['F*t', 'm*a'],
    correctAnswer: 'F*t',
    explanation: '',
    topic: 'Momentum',
    attempts: 4,
    correctCount: 1,
    incorrectCount: 3,
    mistakeResolved: false,
    lastAttemptAtMillis: now
  };
  const qStrong: QuestionItem = {
    id: 'qs1',
    bookId: book.id,
    chapterNumber: 1,
    sourcePage: 2,
    questionType: 'MCQ',
    difficulty: 'EASY',
    marks: 2,
    questionText: 'Entropy tendency?',
    options: ['Increases', 'Decreases'],
    correctAnswer: 'Increases',
    explanation: '',
    topic: 'Entropy',
    attempts: 5,
    correctCount: 5,
    incorrectCount: 0,
    mistakeResolved: true,
    lastAttemptAtMillis: now - day
  };

  const report = computeDesktopAnalytics({
    books: [book],
    questions: [qWeak, qStrong],
    flashcards: [
      {
        id: 'f1',
        bookId: book.id,
        chapterNumber: 1,
        front: 'F=ma',
        back: 'Newton II',
        easeFactor: 2.5,
        intervalDays: 6,
        repetitions: 2,
        nextReviewAtMillis: now - 1000,
        lastRating: 'EASY',
        lastReviewedAtMillis: now - 2 * day
      }
    ],
    exams: [
      {
        id: 'e1',
        title: 'Midterm 1',
        bookId: book.id,
        questionIds: ['qw1'],
        answersByQuestionId: { qw1: 'm*a' },
        score: 6,
        totalMarks: 10,
        percentage: 60,
        createdAtMillis: now - 10 * day,
        submittedAtMillis: now - 10 * day,
        timeSpentSeconds: 900,
        status: 'SUBMITTED'
      },
      {
        id: 'e2',
        title: 'Midterm 2',
        bookId: book.id,
        questionIds: ['qs1'],
        answersByQuestionId: { qs1: 'Increases' },
        score: 9,
        totalMarks: 10,
        percentage: 90,
        createdAtMillis: now,
        submittedAtMillis: now,
        timeSpentSeconds: 600,
        status: 'SUBMITTED'
      }
    ],
    notes: [],
    focusSessions: [{ id: 'fs1', subjectName: 'Physics', bookId: book.id, durationMinutes: 35, completedAtMillis: now }],
    nowMillis: now
  });

  assert.equal(report.dailyActivity.length, 7);
  assert.equal(report.weeklyActivity.length, 4);
  assert.equal(report.reliableStreakDays, 3);
  assert.equal(report.isStreakVerifiedFromHistory, true);
  assert.equal(report.weakTopics[0].topic, 'Momentum');
  assert.equal(report.strongTopics[0].topic, 'Entropy');
  assert.equal(report.periodComparison.examAvgDeltaPercent, 30);
  assert.equal(report.dueFlashcardsCount, 1);

  const selected = selectDesktopQuestionsForTopicPractice([qWeak, qStrong], [book], report.weakTopics[0]);
  assert.deepEqual(selected.map((q) => q.id), ['qw1']);
});

test('DesktopExportFactory renders all 9 printable templates with XSS escaping, RTL, and secret redaction', () => {
  const { book, questions, flashcards } = buildDesktopBook('Quantum <script>alert(1)</script>', 'Physics', 'Chapter 1 Waves');
  const report = computeDesktopAnalytics({
    books: [book],
    questions,
    flashcards,
    exams: [],
    notes: []
  });
  const secret = 'AIzaDesktopTopSecret999';
  const notes = [
    {
      id: 'n1',
      bookId: book.id,
      linkedPage: 1,
      title: `Key <img onerror=alert(1)> ${secret}`,
      contentMarkdown: 'Wave-particle duality',
      updatedAtMillis: Date.now()
    }
  ];
  const requests = [
    DesktopExportFactory.forStudyNotes(notes, book.title, 'Student', 'ar', [secret]),
    DesktopExportFactory.forTextbookSummary(book, 'Student', 'en', [secret]),
    DesktopExportFactory.forChapterSummary(book.title, book.chapters[0], 'Chapter text', 'Student', 'ar', [secret]),
    DesktopExportFactory.forGeneratedExam('Mock Exam', questions, 'Student', 'en', [secret]),
    DesktopExportFactory.forExamAnswerKey('Answer Key', questions, undefined, 'Student', 'en', [secret]),
    DesktopExportFactory.forFlashcards('Deck', flashcards, 'Student', 'ar', [secret]),
    DesktopExportFactory.forStudyProgressReport(report, [book], 'Student', 'en', [secret]),
    DesktopExportFactory.forLearningAnalytics(report, 'Student', 'ar', [secret]),
    DesktopExportFactory.forRevisionPlan(
      { summary: 'Focus Waves', focusAreas: ['Waves'], steps: [], studyCoachTip: 'Practice daily' },
      book.title,
      'Student',
      'en',
      [secret]
    )
  ];
  const coveredTypes = new Set<ExportDocType>();
  for (const req of requests) {
    coveredTypes.add(req.docType);
    const html = renderDesktopPrintableHtml(req);
    assert.ok(html.includes(req.language === 'ar' ? 'dir="rtl"' : 'dir="ltr"'));
    assert.equal(html.includes('<script>alert(1)</script>'), false);
    assert.equal(html.includes('<img onerror='), false);
    assert.equal(html.includes(secret), false);
  }
  assert.equal(coveredTypes.size, 9);
  assert.equal(escapeDesktopHtml(`<a>"b"&'c'</a>`), '&lt;a&gt;&quot;b&quot;&amp;&#39;c&#39;&lt;/a&gt;');

  assert.equal(validateExportPdfSpec({ docType: 'LEARNING_ANALYTICS' }).docType, 'LEARNING_ANALYTICS');
  assert.throws(() => validateExportPdfSpec({ docType: 'UNKNOWN' }), /Unsupported export document type/);
});

test('runDesktopStudyAssistant parses JSON diagnostics/plans/exams and validates IPC payloads', async () => {
  assert.ok(tutorApproachInstructions('SOCRATIC').includes('Socratic'));
  assert.ok(tutorApproachInstructions('EXAM_PREP').includes('exam question'));

  const aiConfig = {
    strategy: 'GEMINI_ONLY' as const,
    fallbackEnabled: false,
    ollamaEndpoint: 'http://127.0.0.1:11434',
    ollamaModel: 'llama3.2:3b',
    geminiModel: 'gemini-3-flash-preview',
    timeoutMs: 5000
  };
  const { book } = buildDesktopBook('Chem', 'Chemistry', 'Acids donate protons; bases accept protons.');
  const rev = await runDesktopStudyAssistant(
    { action: 'REVISION_PLAN', book },
    'en',
    aiConfig,
    'gem-secret',
    false,
    async () =>
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      summary: '2-day Chemistry focus',
                      focusAreas: ['Acids'],
                      studyCoachTip: 'Drill pH calculations.',
                      steps: [{ dayLabel: 'Day 1', topic: 'Acids', chapterNumber: 1, taskType: 'REVISION', durationMinutes: 30, priority: 'HIGH', goal: 'Master Brønsted' }]
                    })
                  }
                ]
              }
            }
          ]
        }),
        { status: 200 }
      )
  );
  assert.equal(rev.revisionPlan?.steps.length, 1);
  assert.equal(rev.revisionPlan?.focusAreas[0], 'Acids');

  await assert.rejects(
    () => runDesktopStudyAssistant({ action: 'QA', userPrompt: 'Hello', book }, 'en', aiConfig, 'gem-secret', true, fetch),
    /Local-Only Privacy Mode/
  );

  const validReq = validateStudyAssistantInput({ action: 'SOCRATIC_TUTOR', tutorApproach: 'STEP_BY_STEP', questionCount: 20 });
  assert.equal(validReq.tutorApproach, 'STEP_BY_STEP');
  assert.equal(validReq.questionCount, 8);
  assert.throws(() => validateStudyAssistantInput({ action: 'BAD_ACTION' }), /Unsupported study assistant action/);
});
