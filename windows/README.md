# SŌRA Windows Desktop App (`/windows`)

Standalone Electron + TypeScript desktop companion for Windows 10/11 (`x64`).

## Security & Architecture
- **Process Isolation**: `BrowserWindow` enforces `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, and `webSecurity: true`.
- **Strict ContextBridge (`src/main/preload.ts`)**: Renderer communicates only over vetted IPC channels (`sora:loadState`, `sora:saveState`, `sora:openBookFile`, `sora:setSecret`, `sora:getSecretStatus`, `sora:exportJson`, `sora:authSignInGoogle`, `sora:syncNow`). Google OAuth runs only in the main process; the renderer receives only `{ uid, email, displayName }`, never Google/Firebase tokens.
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
