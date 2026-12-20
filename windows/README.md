# SŌRA Windows Desktop App (`/windows`)

Standalone Electron + TypeScript desktop companion for Windows 10/11 (`x64`).

## Security & Architecture
- **Process Isolation**: `BrowserWindow` enforces `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, and `webSecurity: true`.
- **Strict ContextBridge (`src/main/preload.ts`)**: Renderer communicates only over vetted IPC channels (`sora:loadState`, `sora:saveState`, `sora:getSyncState`, `sora:deleteBook`, `sora:upsertNote`, `sora:deleteNote`, `sora:openBookFile`, `sora:setSecret`, `sora:getSecretStatus`, `sora:exportJson`, `sora:authStatus`, `sora:authSignIn`, `sora:authSignUp`, `sora:authSignInGoogle`, `sora:authSignOut`, `sora:authDeleteAccount`, `sora:syncNow`, `sora:retryDeadLetters`, etc.). Google OAuth runs only in the main process; the renderer receives only `{ uid, email, displayName }`, never Google/Firebase tokens.
- **Encrypted Credential Vault (`src/main/vaultStore.ts`)**: Uses Windows DPAPI via Electron `safeStorage` when available, with an AES-256-GCM device-scoped cipher fallback and strict path-traversal sanitization (`assertSafeChildPath`). Secrets are excluded from JSON exports and cloud sync.
- **Full Study Parity**: Bilingual EN | عربي (`dir="rtl"|"ltr"`), textbook import (`.txt`, `.md`, readable `.pdf` text), BM25 full-book passage retrieval with page citations, Exam Engine (all 20 question types, calculation tolerance, keyword rubric + optional AI grading), SM-2 flashcards, notes, and offline sync queue.

## Google Sign-In (Windows)

Google sign-in is implemented as a **Desktop OAuth client** flow in the Electron main process:

1. In Google Cloud Console, create an OAuth client ID of type **Desktop app**.
2. Add `http://127.0.0.1/oauth2callback` to its authorized redirect URIs. SORA binds an ephemeral loopback port at runtime and injects the exact port into the request, so the registered URI uses the loopback host/path without a fixed port.
3. Enable the Google sign-in provider in the Firebase project and, if the project enforces authorized domains, allow `http://127.0.0.1` for desktop loopback sign-in. SORA does not change Firebase rules or production configuration.
4. Set `SORA_GOOGLE_DESKTOP_CLIENT_ID` (and the existing `SORA_FIREBASE_*` variables) in the desktop environment before packaging/running. See `.env.example`.
5. The flow uses random `state` plus PKCE `S256`; the callback state is validated before any token exchange. The Google ID token is exchanged for a Firebase session in the main process, stored encrypted in the vault, and refreshed through the existing Firebase session refresh path.
6. Email/password sign-in remains available; no Firebase rules or production config are changed by this flow.

The client ID is public configuration (not a secret). Never place a client secret, ID token, refresh token, or access token in `.env.example`, source control, logs, or IPC responses.

## Sync Status Reconciliation

The renderer reads sync status through `sora:getSyncState` (`vault.loadSyncMeta(uid)` in the main process) and refreshes it on app startup, authentication changes, local state saves, note/book mutations, Sync Now, and dead-letter retry.

Persisted sync metadata is reconciled against the real pending queue and dead-letter files on load:

- A cached `ERROR`, `OFFLINE_QUEUED`, or `SYNCING` status with no pending or dead-letter work clears to `IDLE`, so an old failure badge does not persist after restart or recovery.
- Active dead letters and failures recorded in the current session keep `ERROR` visible.
- A corrupted queue file is quarantined (`sync_queue_<uid>.corrupt.<timestamp>.json`) and records a sticky `ERROR` that remains visible across restarts and successful sync attempts.
- A successful cloud sync clears transient failures and records `SYNCED` (or `CONFLICT_RESOLVED`); local-only mode keeps edits queued locally without uploading.

Regression coverage lives in `web/tests/soraWeb.test.ts` and `windows/src/tests/soraDesktop.test.ts`.

## Local Build & Verification

```bash
cd windows
npm install
npm run typecheck
npm test
```

## Windows Packaging (Run on Windows Host or `windows-latest` CI)

```bash
npm run package:win   # Generates NSIS .exe & .msi under windows/release/
```

Public Firebase/OAuth configuration is injected at package time from environment variables; no end-user environment variables are needed by the installed app.

## v1.0.2 Verification Summary

- Local checks: `npm --prefix web run typecheck`, `npm --prefix web test` (5 files / 32 tests), `npm --prefix web run build`; `npm --prefix windows run typecheck`, `npm --prefix windows test` (13/13 tests); `npm --prefix windows run package:win`.
- Installers: `SORA-Setup-1.0.2-x64.exe` (NSIS, 165,206,908 bytes) and `SORA-Setup-1.0.2-x64.msi` (MSI, 182,546,432 bytes); SHA-256 values are recorded in `web/public/releases/latest.json`.
- Real Windows verification: silent NSIS upgrade over installed v1.0.0, MSI install/uninstall/reinstall, launch of the installed app, preservation of vault file hashes across upgrade/uninstall/reinstall, email/password auth (sign-up, sign-in, sign-out, account deletion), local storage, Firestore note/book/preferences sync and delete, local-only offline queue recovery, restart persistence, stale cached `ERROR` clearing, and corrupt-queue sticky `ERROR` persistence.
- Scope: interactive Google Sign-In and cross-platform sync were not re-verified in this Windows pass. Android was not built, installed, published, or tested in this pass.
