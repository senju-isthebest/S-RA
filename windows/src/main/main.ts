import * as fs from 'node:fs';
import * as http from 'node:http';
import * as path from 'node:path';
import { app, BrowserWindow, dialog, ipcMain, safeStorage, shell } from 'electron';
import { routeAiRequest, testOllamaConnection } from '../shared/aiRouter.js';
import { buildDesktopBook, retrievePassages } from '../shared/bookRetriever.js';
import { ConflictResolver, processSyncQueue } from '../shared/conflictResolver.js';
import { evaluateAnswerOffline } from '../shared/examEngine.js';
import {
  FirebaseDesktopClient,
  isFirebaseDesktopConfigured,
  readFirebaseDesktopConfig
} from './firebaseSyncClient.js';
import {
  buildGoogleAuthUrl,
  createCodeChallenge,
  createCodeVerifier,
  createOAuthState,
  exchangeGoogleAuthCode,
  isGoogleDesktopConfigured,
  parseGoogleOAuthCallback
} from './googleOAuth.js';
import {
  validateAskBookArgs,
  validateAuthCredentials,
  validateEntityId,
  validateEvaluateAnswerArgs,
  validateNoteInput,
  validateSecretKeyName,
  validateSecretValue,
  validateWorkspaceStateInput
} from './ipcValidators.js';
import { extractPdfFromFile } from './pdfExtractor.js';
import { DesktopVaultStore } from './vaultStore.js';

let vault: DesktopVaultStore;

export function createWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 1220,
    height: 820,
    minWidth: 880,
    minHeight: 620,
    title: 'SŌRA',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true
    }
  });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (event, targetUrl) => {
    // Allow only local packaged renderer HTML file
    if (!targetUrl.startsWith('file://')) {
      event.preventDefault();
    }
  });
  void win.loadFile(path.join(__dirname, '../../src/renderer/index.html'));
  return win;
}

function registerIpcHandlers(): void {
  const fbCfg = readFirebaseDesktopConfig();
  const fbClient = new FirebaseDesktopClient(fbCfg);
  let googleOAuthInFlight: Promise<{ uid: string; email: string; displayName: string }> | null = null;

  const htmlEscape = (value: string): string =>
    value.replace(/[&<>"']/g, (char) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[char] ?? char));

  const runGoogleDesktopOAuth = async (): Promise<{ uid: string; email: string; displayName: string }> => {
    if (!isFirebaseDesktopConfigured(fbCfg)) {
      throw new Error('CLOUD_NOT_CONFIGURED: Firebase desktop env vars missing.');
    }
    const clientId = (fbCfg.googleClientId ?? '').trim();
    if (!isGoogleDesktopConfigured(clientId)) {
      throw new Error('GOOGLE_NOT_CONFIGURED: Set SORA_GOOGLE_DESKTOP_CLIENT_ID to enable Google sign-in.');
    }

    const codeVerifier = createCodeVerifier();
    const codeChallenge = createCodeChallenge(codeVerifier);
    const state = createOAuthState();
    const redirectPath = '/oauth2callback';

    return await new Promise((resolve, reject) => {
      let settled = false;
      let redirectUri = '';
      let server: http.Server | undefined;
      let timer: ReturnType<typeof setTimeout> | undefined;

      const finish = (err: Error | null, value?: { uid: string; email: string; displayName: string }): void => {
        if (settled) return;
        settled = true;
        if (timer) clearTimeout(timer);
        try { server?.close(); } catch { /* ignore close errors */ }
        if (err) reject(err);
        else resolve(value!);
      };

      const writeResultPage = (res: http.ServerResponse, title: string, message: string): void => {
        res.statusCode = 200;
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'");
        res.end(
          `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${htmlEscape(title)}</title>` +
          '<style>body{font-family:Segoe UI,sans-serif;background:#0e101c;color:#eef1ff;padding:24px}</style></head>' +
          `<body><h2>${htmlEscape(title)}</h2><p>${htmlEscape(message)}</p><p>You can close this window and return to SORA Desktop.</p></body></html>`
        );
      };

      server = http.createServer((req, res) => {
        void (async () => {
          try {
            const url = new URL(req.url ?? '/', 'http://127.0.0.1');
            if (url.pathname !== redirectPath) {
              res.statusCode = 404;
              res.setHeader('Content-Type', 'text/plain; charset=utf-8');
              res.end('Not found');
              return;
            }
            const parsed = parseGoogleOAuthCallback(url, { state, redirectPath });
            if ('error' in parsed) {
              writeResultPage(res, 'SORA sign-in', parsed.error);
              finish(new Error(parsed.error));
              return;
            }
            writeResultPage(res, 'SORA sign-in complete', 'Your Google account is connected. Return to SORA Desktop.');
            const token = await exchangeGoogleAuthCode({
              code: parsed.code,
              clientId,
              codeVerifier,
              redirectUri,
              fetchImpl: fetch
            });
            if ('error' in token) {
              finish(new Error(token.error));
              return;
            }
            const session = await fbClient.signInWithGoogleIdToken(token.idToken, redirectUri);
            vault.saveAuthSession(session);
            finish(null, { uid: session.uid, email: session.email, displayName: session.displayName });
          } catch (err) {
            try {
              if (!res.headersSent) {
                writeResultPage(res, 'SORA sign-in', 'Google sign-in could not be completed.');
              }
            } catch { /* ignore response errors */ }
            finish(err instanceof Error ? err : new Error('Google sign-in failed.'));
          }
        })();
      });
      server.on('error', (err) => finish(err));

      timer = setTimeout(() => finish(new Error('Google sign-in timed out. Please try again.')), 5 * 60 * 1000);
      server.listen(0, '127.0.0.1', () => {
        const addr = server?.address();
        if (!addr || typeof addr === 'string') {
          finish(new Error('Could not start the local Google sign-in callback listener.'));
          return;
        }
        redirectUri = `http://127.0.0.1:${addr.port}${redirectPath}`;
        const authUrl = buildGoogleAuthUrl({ clientId, redirectUri, state, codeChallenge });
        void shell.openExternal(authUrl).catch(() => {
          finish(new Error('Could not open a browser for Google sign-in. Check your default browser and try again.'));
        });
      });
    });
  };

  ipcMain.handle('sora:loadState', () => {
    const uid = vault.loadAuthSession()?.uid;
    return vault.loadWorkspace(uid);
  });

  ipcMain.handle('sora:saveState', (_evt, nextState: unknown) => {
    const validated = validateWorkspaceStateInput(nextState);
    const uid = vault.loadAuthSession()?.uid;
    vault.saveWorkspace(validated, uid);
    vault.enqueueOperation(
      {
        id: `op_${Date.now()}`,
        opType: 'SYNC_PREFS',
        entityId: 'app',
        payloadJson: JSON.stringify({
          languageCode: validated.language,
          aiStrategy: validated.aiConfig.strategy,
          ollamaModel: validated.aiConfig.ollamaModel,
          geminiModel: validated.aiConfig.geminiModel,
          aiTimeoutMs: validated.aiConfig.timeoutMs,
          clientUpdatedAtMillis: validated.settingsUpdatedAtMillis ?? Date.now()
        }),
        createdAtMillis: Date.now(),
        attempts: 0,
        lastError: ''
      },
      uid
    );
    return true;
  });

  ipcMain.handle('sora:openBookFile', async () => {
    const picked = await dialog.showOpenDialog({
      properties: ['openFile'],
      filters: [{ name: 'Study Materials', extensions: ['txt', 'md', 'pdf'] }]
    });
    if (picked.canceled || picked.filePaths.length === 0) return { book: null, error: null };
    const filePath = picked.filePaths[0];
    const ext = path.extname(filePath).toLowerCase();
    const title = path.basename(filePath, ext);
    const session = vault.loadAuthSession();

    let built: ReturnType<typeof buildDesktopBook>;
    if (ext === '.pdf') {
      const pdfRes = await extractPdfFromFile(filePath);
      if (!pdfRes.ok) {
        return { book: null, error: pdfRes.errorMessage ?? pdfRes.errorCode ?? 'PDF extraction failed' };
      }
      built = buildDesktopBook(title, 'General', pdfRes.fullText.slice(0, 300_000), pdfRes.pages);
    } else {
      const stat = fs.statSync(filePath);
      if (stat.size > 50 * 1024 * 1024) {
        return { book: null, error: 'Text file exceeds 50 MB size limit.' };
      }
      const decoded = fs.readFileSync(filePath, 'utf8');
      built = buildDesktopBook(title, 'General', decoded.slice(0, 300_000));
    }

    const uid = session?.uid;
    const ws = vault.loadWorkspace(uid);
    ws.books.unshift(built.book);
    ws.questions.unshift(...built.questions);
    ws.flashcards.unshift(...built.flashcards);
    vault.saveWorkspace(ws, uid);
    vault.enqueueOperation(
      {
        id: `op_${Date.now()}_b`,
        opType: 'UPSERT_BOOK',
        entityId: built.book.id,
        payloadJson: JSON.stringify({
          title: built.book.title,
          subjectName: built.book.subjectName,
          totalPages: built.book.totalPages,
          processedPages: built.book.totalPages,
          currentPage: built.book.currentPage
        }),
        createdAtMillis: Date.now(),
        attempts: 0,
        lastError: ''
      },
      uid
    );
    vault.enqueueOperation(
      {
        id: `op_${Date.now()}_p`,
        opType: 'SYNC_BOOK_PAGES',
        entityId: built.book.id,
        payloadJson: JSON.stringify({
          pages: built.book.pages.slice(0, 200),
          extractionMethod: ext === '.pdf' ? 'PDFJS_TEXT' : 'PLAIN_TEXT',
          clientUpdatedAtMillis: Date.now()
        }),
        createdAtMillis: Date.now(),
        attempts: 0,
        lastError: ''
      },
      uid
    );
    return { book: built.book, error: null };
  });

  ipcMain.handle('sora:deleteBook', (_evt, rawBookId: unknown) => {
    const bookId = validateEntityId(rawBookId);
    const uid = vault.loadAuthSession()?.uid;
    const ws = vault.loadWorkspace(uid);
    ws.books = ws.books.filter((b) => b.id !== bookId);
    ws.questions = ws.questions.filter((q) => q.bookId !== bookId);
    ws.flashcards = ws.flashcards.filter((c) => c.bookId !== bookId);
    ws.notes = ws.notes.filter((n) => n.bookId !== bookId);
    vault.saveWorkspace(ws, uid);
    vault.enqueueOperation(
      {
        id: `op_${Date.now()}_delb`,
        opType: 'DELETE_BOOK',
        entityId: bookId,
        payloadJson: JSON.stringify({ deletedAtMillis: Date.now() }),
        createdAtMillis: Date.now(),
        attempts: 0,
        lastError: ''
      },
      uid
    );
    return true;
  });

  ipcMain.handle('sora:upsertNote', (_evt, rawNote: unknown) => {
    const note = validateNoteInput(rawNote);
    const uid = vault.loadAuthSession()?.uid;
    const ws = vault.loadWorkspace(uid);
    const idx = ws.notes.findIndex((n) => n.id === note.id);
    if (idx >= 0) ws.notes[idx] = note;
    else ws.notes.unshift(note);
    vault.saveWorkspace(ws, uid);
    vault.enqueueOperation(
      {
        id: `op_${Date.now()}_note`,
        opType: 'UPSERT_NOTE',
        entityId: note.id,
        payloadJson: JSON.stringify(note),
        createdAtMillis: Date.now(),
        attempts: 0,
        lastError: ''
      },
      uid
    );
    return true;
  });

  ipcMain.handle('sora:deleteNote', (_evt, rawNoteId: unknown) => {
    const noteId = validateEntityId(rawNoteId);
    const uid = vault.loadAuthSession()?.uid;
    const ws = vault.loadWorkspace(uid);
    ws.notes = ws.notes.filter((n) => n.id !== noteId);
    vault.saveWorkspace(ws, uid);
    vault.enqueueOperation(
      {
        id: `op_${Date.now()}_deln`,
        opType: 'DELETE_NOTE',
        entityId: noteId,
        payloadJson: JSON.stringify({ deletedAtMillis: Date.now() }),
        createdAtMillis: Date.now(),
        attempts: 0,
        lastError: ''
      },
      uid
    );
    return true;
  });

  ipcMain.handle('sora:askBook', async (_evt, rawBookId: unknown, rawQuery: unknown) => {
    const { bookId, query } = validateAskBookArgs(rawBookId, rawQuery);
    const ws = vault.loadWorkspace(vault.loadAuthSession()?.uid);
    const book = ws.books.find((b) => b.id === bookId);
    if (!book) return { passages: [], answer: 'Book not found.' };
    const passages = retrievePassages(query, book.pages, book.chapters, 5, 6000);
    const contextText = passages.map((p) => `[Ch.${p.chapterNumber || 1}, p.${p.pageNumber}] ${p.excerpt}`).join('\n\n');
    const geminiKey = vault.getSecret('gemini_api_key');
    try {
      const res = await routeAiRequest(
        `Textbook: ${book.title}\nQuestion: ${query}\n\nPassages:\n${contextText}`,
        `Answer accurately using textbook citations in ${ws.language === 'ar' ? 'Arabic' : 'English'}.`,
        ws.aiConfig,
        geminiKey,
        fetch,
        { localOnlyPrivacyMode: ws.localOnlyPrivacyMode }
      );
      return { passages, answer: `${res.text}\n\n(${res.provider} • ${res.model})` };
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      return {
        passages,
        answer:
          passages.length > 0
            ? `${msg ? `[${msg}]\n\n` : ''}${passages.map((p) => `• [Ch.${p.chapterNumber || 1}, p.${p.pageNumber}] ${p.excerpt.slice(0, 220)}…`).join('\n\n')}`
            : msg || 'Configure Ollama or encrypted Gemini key.'
      };
    }
  });

  ipcMain.handle('sora:analyzeChapters', async (_evt, rawBookId: unknown) => {
    const bookId = validateEntityId(rawBookId);
    const uid = vault.loadAuthSession()?.uid;
    const ws = vault.loadWorkspace(uid);
    const idx = ws.books.findIndex((b) => b.id === bookId);
    if (idx < 0) throw new Error('Book not found');
    const book = ws.books[idx];
    const geminiKey = vault.getSecret('gemini_api_key');
    const updatedChapters = [...book.chapters];
    for (let i = 0; i < updatedChapters.length; i++) {
      const ch = updatedChapters[i];
      const text = book.pages
        .filter((p) => p.pageNumber >= ch.startPage && p.pageNumber <= ch.endPage)
        .map((p) => `[p.${p.pageNumber}] ${p.text}`)
        .join('\n')
        .slice(0, 6000);
      const res = await routeAiRequest(
        `Summarize Chapter ${ch.chapterNumber} (${ch.title}) concisely:\n\n${text}`,
        `Respond in ${ws.language === 'ar' ? 'Arabic' : 'English'} with bullet takeaways.`,
        ws.aiConfig,
        geminiKey,
        fetch,
        { localOnlyPrivacyMode: ws.localOnlyPrivacyMode }
      );
      updatedChapters[i] = { ...ch, summary: res.text.slice(0, 1200) };
    }
    ws.books[idx] = { ...book, chapters: updatedChapters, lastUpdatedMillis: Date.now() };
    vault.saveWorkspace(ws, uid);
    return ws.books[idx];
  });

  ipcMain.handle('sora:testOllama', async () => {
    const ws = vault.loadWorkspace(vault.loadAuthSession()?.uid);
    return testOllamaConnection(ws.aiConfig);
  });

  ipcMain.handle('sora:evaluateExamAnswer', (_evt, rawQuestion: unknown, rawAnswer: unknown) => {
    const { question, answer } = validateEvaluateAnswerArgs(rawQuestion, rawAnswer);
    return evaluateAnswerOffline(question, answer);
  });

  ipcMain.handle('sora:setSecret', (_evt, rawKeyName: unknown, rawValue: unknown) => {
    const keyName = validateSecretKeyName(rawKeyName);
    const value = validateSecretValue(rawValue);
    vault.setSecret(keyName, value);
    return true;
  });

  ipcMain.handle('sora:getSecretStatus', (_evt, rawKeyName: unknown) => {
    const keyName = validateSecretKeyName(rawKeyName);
    return vault.getSecret(keyName).length > 0;
  });

  ipcMain.handle('sora:exportJson', async () => {
    const uid = vault.loadAuthSession()?.uid;
    const json = vault.exportNonSecretJson(uid);
    const saved = await dialog.showSaveDialog({
      defaultPath: 'sora_desktop_backup.json',
      filters: [{ name: 'JSON', extensions: ['json'] }]
    });
    if (!saved.canceled && saved.filePath) {
      fs.writeFileSync(saved.filePath, json, 'utf8');
      return saved.filePath;
    }
    return null;
  });

  ipcMain.handle('sora:authStatus', () => {
    const profile = vault.loadAuthSession();
    return {
      configured: isFirebaseDesktopConfigured(fbCfg),
      googleConfigured: isGoogleDesktopConfigured(fbCfg.googleClientId),
      signedIn: Boolean(profile),
      uid: profile?.uid ?? '',
      email: profile?.email ?? '',
      displayName: profile?.displayName ?? ''
    };
  });

  ipcMain.handle('sora:authSignIn', async (_evt, email: unknown, password: unknown) => {
    const creds = validateAuthCredentials(email, password);
    const session = await fbClient.signIn(creds.email, creds.password);
    vault.saveAuthSession(session);
    return { uid: session.uid, email: session.email, displayName: session.displayName };
  });

  ipcMain.handle('sora:authSignUp', async (_evt, email: unknown, password: unknown, displayName: unknown) => {
    const creds = validateAuthCredentials(email, password, displayName);
    const session = await fbClient.signUp(creds.email, creds.password, creds.displayName);
    vault.saveAuthSession(session);
    return { uid: session.uid, email: session.email, displayName: session.displayName };
  });

  ipcMain.handle('sora:authSignInGoogle', async () => {
    if (googleOAuthInFlight) return await googleOAuthInFlight;
    googleOAuthInFlight = runGoogleDesktopOAuth().finally(() => {
      googleOAuthInFlight = null;
    });
    return await googleOAuthInFlight;
  });

  ipcMain.handle('sora:authSignOut', () => {
    vault.saveAuthSession(null);
    return true;
  });

  ipcMain.handle('sora:authDeleteAccount', async (_evt, confirmText: unknown) => {
    if (confirmText !== 'DELETE') throw new Error('Confirmation text DELETE required.');
    const session = vault.loadAuthSession();
    if (!session) throw new Error('Not signed in.');
    const fresh = await fbClient.ensureFreshSession(session);
    const wipe = await fbClient.deleteAllCloudUserData(fresh);
    if (!wipe.ok) {
      throw new Error(`Cloud data wipe incomplete: ${wipe.errors[0] ?? 'unknown'}`);
    }
    await fbClient.deleteAccount(fresh);
    vault.clearAccountData(fresh.uid);
    return true;
  });

  ipcMain.handle('sora:retryDeadLetters', () => {
    const session = vault.loadAuthSession();
    return vault.requeueDeadLetters(session?.uid);
  });

  ipcMain.handle('sora:syncNow', async () => {
    const session = vault.loadAuthSession();
    const uid = session?.uid;
    const ws = vault.loadWorkspace(uid);
    const queue = vault.loadQueue(uid);

    if (ws.localOnlyPrivacyMode) {
      const meta = {
        ...vault.loadSyncMeta(uid),
        status: queue.length > 0 ? ('OFFLINE_QUEUED' as const) : ('IDLE' as const),
        pendingCount: queue.length,
        localOnlyMode: true
      };
      vault.saveSyncMeta(meta, uid);
      return meta;
    }

    if (!isFirebaseDesktopConfigured(fbCfg)) {
      const errMeta = {
        ...vault.loadSyncMeta(uid),
        status: 'ERROR' as const,
        pendingCount: queue.length + vault.loadDeadLetters(uid).length,
        lastError: 'CLOUD_NOT_CONFIGURED: Firebase desktop env vars missing.'
      };
      vault.saveSyncMeta(errMeta, uid);
      return errMeta;
    }

    if (!session) {
      const errMeta = {
        ...vault.loadSyncMeta(uid),
        status: 'ERROR' as const,
        pendingCount: queue.length + vault.loadDeadLetters(uid).length,
        lastError: 'AUTH_REQUIRED: Sign in to sync with SŌRA Cloud.'
      };
      vault.saveSyncMeta(errMeta, uid);
      return errMeta;
    }

    try {
      const fresh = await fbClient.ensureFreshSession(session);
      if (fresh.idToken !== session.idToken) vault.saveAuthSession(fresh);
      await fbClient.ensureUserProfile(fresh);

      const res = await processSyncQueue(queue, (op) => fbClient.pushOperation(op, fresh));
      const maxAttempts = 4;
      const dead = [...vault.loadDeadLetters(fresh.uid)];
      const activeRemaining = res.remaining.filter((op) => {
        if (op.attempts >= maxAttempts) {
          dead.push(op);
          return false;
        }
        return true;
      });
      vault.saveQueue(activeRemaining, fresh.uid);
      vault.saveDeadLetters(dead, fresh.uid);

      const pulled = await fbClient.pullWorkspace(fresh);
      let conflicts = 0;
      const mergedWs = vault.loadWorkspace(fresh.uid);
      const bMap = new Map(mergedWs.books.map((b) => [b.id, b]));
      for (const rb of pulled.books) {
        const lb = bMap.get(rb.id);
        if (!lb) bMap.set(rb.id, rb);
        else {
          const m = ConflictResolver.mergeBook(lb, rb);
          if (m.hadConflict) conflicts++;
          bMap.set(rb.id, m.book);
        }
      }
      const nMap = new Map(mergedWs.notes.map((n) => [n.id, n]));
      for (const rn of pulled.notes) {
        const ln = nMap.get(rn.id);
        if (!ln || rn.updatedAtMillis > ln.updatedAtMillis) {
          nMap.set(rn.id, rn);
        }
      }
      mergedWs.books = Array.from(bMap.values());
      mergedWs.notes = Array.from(nMap.values());
      if (pulled.preferences && pulled.preferences.clientUpdatedAtMillis > (mergedWs.settingsUpdatedAtMillis ?? 0)) {
        mergedWs.language = pulled.preferences.language;
        mergedWs.settingsUpdatedAtMillis = pulled.preferences.clientUpdatedAtMillis;
        mergedWs.aiConfig = {
          ...mergedWs.aiConfig,
          ...(pulled.preferences.aiConfig ?? {})
        };
      }
      vault.saveWorkspace(mergedWs, fresh.uid);

      const pendingCount = activeRemaining.length + dead.length;
      const finalMeta = {
        status:
          pendingCount > 0
            ? ('ERROR' as const)
            : conflicts > 0
              ? ('CONFLICT_RESOLVED' as const)
              : ('SYNCED' as const),
        pendingCount,
        deadLetterCount: dead.length,
        conflictsResolved: conflicts,
        lastSyncedAtMillis: pendingCount === 0 ? Date.now() : vault.loadSyncMeta(fresh.uid).lastSyncedAtMillis,
        lastError: pendingCount === 0 ? '' : (activeRemaining[0]?.lastError ?? dead[0]?.lastError ?? 'Sync failed'),
        localOnlyMode: false
      };
      vault.saveSyncMeta(finalMeta, fresh.uid);
      return finalMeta;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Cloud sync failed';
      const errMeta = {
        ...vault.loadSyncMeta(uid),
        status: 'ERROR' as const,
        lastError: msg
      };
      vault.saveSyncMeta(errMeta, uid);
      return errMeta;
    }
  });
}

void app.whenReady().then(() => {
  vault = new DesktopVaultStore(path.join(app.getPath('userData'), 'sora-vault'), safeStorage);
  registerIpcHandlers();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
