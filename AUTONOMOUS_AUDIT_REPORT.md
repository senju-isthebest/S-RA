# AUTONOMOUS_AUDIT_REPORT

Date: 2026-12-10
Repository: `senju-isthebest/S-RA`
Worktree (only workspace modified): `D:\downloads\S-RA-main\S-RA-main\.sora-git-worktree`
Base folder: `D:\downloads\S-RA-main\S-RA-main` (not modified; left with pre-existing untracked contents)

## Scope / constraints honored
- No secrets, tokens, keys, keystores, passwords, or private credentials added to git, logs, or this report.
- No destructive production/data operations run. No Firebase rules deployed. No Cloudflare deployment triggered.
- No Android identity/signing/Firebase/Electron security weakened. No unrelated dependency/Gradle/SDK upgrades.
- Existing unrelated/untracked files were not committed (`app/google-services.json`, `artifacts/`).

## Branch / baseline
- Starting branch in worktree: `codex/public-landing-auth` @ `2af22c2` (tracked to `origin/codex/public-landing-auth`).
- Repair branch created: `codex/audit-firestore-sync-repair` (from `codex/public-landing-auth`).
- `main` points to `5515f13` (older). `origin/codex/sora-ai-studio-reconcile` contains release/download-manifest work (`9e1755f`) not in this branch; not used as base because it is behind current web/auth/sync code.

## Audit findings (evidence)

### 1) Firestore named-database config mismatch (plausible cause of reported 403)
- Symptom reported: `Signed in; cloud sync is unavailable: Firestore list HTTP 403`.
- Firestore rules deploy target (`firebase.json`): named database `ai-studio-android-sra-0948eeb3-9b5b-4546-903e-674d8a8de041` (rules file `firestore.rules`).
- Android client uses named database resource `firestore_database_id = ai-studio-android-sra-0948eeb3-9b5b-4546-903e-674d8a8de041` (`app/src/main/res/values/firebase_applet_config.xml`, referenced by `SoraApp.kt` / `SoraRepository.kt`).
- Web bridge default (`web/src/sync/firebaseBridge.ts`) already falls back to the same named DB when `VITE_FIREBASE_DATABASE_ID` is unset.
- **Mismatch found:** `web/.env.example` set `VITE_FIREBASE_DATABASE_ID=sora-db` (wrong DB name). A deployment/dev environment copied from this example would send Firestore REST requests to `/databases/sora-db/...` while rules are configured/deployed for the named DB, producing permission/config failures (403/permission denied) for owner list/get operations.
- Web sync path affected: `pullWorkspaceFromFirestore` lists `users/{uid}/books|notes|exams|preferences` (`web/src/sync/firebaseBridge.ts`), surfaced by `web/src/App.tsx` as “Signed in; cloud sync is unavailable: …”.

### 2) Firestore rules coverage (owner-only)
- `firestore.rules` enforces owner-only access (`isOwner(userId)`) for list/get/create/update/delete on required user subcollections including `books` (and `pages`/`chapters`/`glossary`), `notes`, `exams`, and `preferences`. No public read/write. Default deny remains.
- Owner-claim read/list exceptions are limited to the user profile document as coded (`users/{userId}` get/list for owner claim) and do not grant access to nested student content subcollections.
- `firebase.json` maps rules to the named DB only; it does not target `(default)`.

### 3) Sync error handling
- Current branch already maps Firestore REST 401/403/404/network errors to safe `FirebaseSyncError` codes/messages without leaking upstream/private details (covered by `web/tests/firebaseBridge.test.ts`). The older `origin/codex/sora-ai-studio-reconcile` version exposed raw `Firestore list HTTP ...` messages; this branch is newer.

### 4) Unverified / environment-blocked
- Could not verify live Firebase project/Firestore console state, deployed rules on the named DB, or real Google sign-in/cloud sync E2E (no Firebase/Google/Cloudflare credentials or live env in this session; no `.env.local` present).
- Firestore emulator rules tests (`firestore.test.js`) were **not executed**: Firebase CLI not installed in environment (`npx firebase --version` failed; no `firebase` binary). CI workflow includes Firestore emulator rules test job.
- Cloudflare Pages deployment config/auth not available; no deploy attempted.
- Android runtime install/launch not verified (no device/emulator). Gradle/Android builds not re-run in this audit pass (previous session recorded passing unit/release builds; not re-verified now).
- Windows/macOS signing/notarization/runtime smoke not verified in this audit pass.

## Repairs applied (safe, evidence-based)
1. `web/.env.example`: corrected `VITE_FIREBASE_DATABASE_ID` from `sora-db` to `ai-studio-android-sra-0948eeb3-9b5b-4546-903e-674d8a8de041` to match `firebase.json`, web default, Android named DB resource, and docs.
2. `web/tests/firebaseEnv.test.ts`: added a small unit test asserting `readFirebaseWebEnv()` defaults to the named SORA Firestore DB when env vars are unset.

No Firestore rules/schema/auth model changes were made (none evidenced as required beyond config alignment). No secrets committed.

## Verification run (this session)
- `web`: `npm test -- --reporter=dot` — PASS (4 files, 26 tests). Includes existing `firebaseBridge` sync/error-mapping tests and new env-default test.
- `web`: `npm run typecheck` — PASS.
- `web`: `npm run build` — PASS (Vite build succeeded; existing chunk-size warning only).
- Firestore emulator rules tests — NOT RUN (Firebase CLI unavailable).
- Android/Windows/Cloudflare runtime/deploy checks — NOT RUN (see blocked/unverified).

## Files changed
- `web/.env.example` (config example fix)
- `web/tests/firebaseEnv.test.ts` (new test)

## Recommended next safe actions (not performed)
1. Confirm the deployed web/Cloudflare environment sets `VITE_FIREBASE_DATABASE_ID=ai-studio-android-sra-0948eeb3-9b5b-4546-903e-674d8a8de041` (or the intended named DB) and same Firebase project/api key as the Android app.
2. Deploy `firestore.rules` to the named database in `firebase.json` using authenticated Firebase CLI (`firebase deploy --only firestore:rules --project <project-id>`), only after owner confirmation.
3. Run Firestore emulator rules tests locally/CI: `npx firebase emulators:exec --only firestore "node --test firestore.test.js"`.
4. Perform real signed-in E2E on web: sign in, confirm pull/push/list for books/notes/exams/preferences succeeds against named DB; verify no 403.
5. If 403 persists after env/rules alignment, inspect Firebase Auth token audience/project mismatch and Cloudflare/hosting env vars (no secret values in logs).
