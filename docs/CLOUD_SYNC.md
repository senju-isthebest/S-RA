# SŌRA Cloud Book Sync Architecture

This document covers the Task 2 cloud synchronization system built for SŌRA across Android, Web, and Windows.

## Overview

SŌRA uses an **offline-first, deterministic synchronization model** backed by Firebase Authentication (Google Sign-In via Jetpack Credential Manager) and Cloud Firestore (`ai-studio-android-sra-0948eeb3-9b5b-4546-903e-674d8a8de041`, configured by `firebase.json` and the web/Android/Windows defaults). Every user's study artifacts reside under strict zero-trust ownership isolation:

```
users/{uid}                   # Root user profile fields (userId, displayName, streaks, dailyGoal)
  preferences/app             # Non-secret settings (language, theme, AI endpoint prefs, pomodoro)
  books/{bookId}/
    chapters/{chapterId}
    glossary/{entryId}
    pages/{pageId}            # Extracted textbook page chunks (chunked <= 12,000 chars)
  questions/{questionId}
  flashcards/{flashcardId}
  exams/{examId}
  notes/{noteId}
  plannerTasks/{taskId}
  focusSessions/{sessionId}
  tutorMessages/{messageId}
  citations/{citationId}
```

## Security & Secret Isolation

- **Zero Secrets in Cloud Sync**: Sensitive credentials (such as a user-provided optional Gemini API key) are **never** placed in `SyncedUserPreferences` or written to Firestore. Local API keys remain strictly inside device-local encrypted storage (`EncryptedSecretBox` / AES-256-GCM on Android, `safeStorage` on Windows Electron).
- **Local-Only Privacy Mode**: Users can toggle `localOnlyPrivacyMode` inside Account & Security. When enabled:
  - Remote writes from `CloudSyncManager.enqueueOrRun(...)` are blocked and remain local or queued on-device.
  - Exams save locally in `OfflineExamCache` without uploading to Firestore.
- **Firestore Rules (`firestore.rules`)**: Every document and subcollection enforces `request.auth != null && request.auth.uid == userId`, strict schema type validation, and bounded string/array limits (including `pages` and `preferences`).

## Offline-First Queue & Retry

- `CloudSyncManager` persists pending `OfflineSyncOperation` entries atomically into `filesDir/sync/queue_<sanitized_uid>.json`.
- Supported operations: `SYNC_BOOK_PAGES`, `UPDATE_BOOK_FIELDS`, `SYNC_PREFERENCES`, `UPSERT_NOTE`, `DELETE_NOTE`, `SUBMIT_EXAM`.
- When offline (`NetworkConnectivityProvider.isOnline() == false`) or when a transient network error occurs, operations stay queued cleanly with `SyncStatus.OFFLINE_QUEUED` or `SyncStatus.ERROR`.
- `flushPendingQueue(maxRetries = 3, localOnlyPrivacyMode = ...)` retries queued items with exponential backoff (`500L shl attempt`), surfacing retry errors in `SyncCenterDialog`.

## Conflict Resolution (`ConflictResolver`)

- **Reading Progress (`mergeReadingPage`)**: Last-write-wins by updated timestamp, with a `1,500ms` near-simultaneous tie-breaker picking the furthest page (`max(localPage, remotePage)`).
- **Bookmarks (`mergeBookmarks`)**: Deterministic sorted set union capped at 500 pages so multi-device bookmarks never overwrite one another.
- **Highlights (`mergeHighlightsJson`)**: Per-page bullet deduplication merging annotations added offline across multiple devices.
- **Preferences (`shouldApplyRemotePreferences`)**: Remote preferences override local settings only when `remote.clientUpdatedAtMillis > local.updatedAtMillis`.
- **Page Hydration (`hydrateMissingBookPages`)**: Opening a synced book on a second device with empty local pages automatically restores `BookPageDoc`s from `users/{uid}/books/{bookId}/pages` into local storage.

## Sync Status Reconciliation (Android, Web & Windows Desktop)

Web (`web/src/storage/offlineStore.ts`) and Windows desktop (`windows/src/main/vaultStore.ts`, exposed through `sora:getSyncState`) reconcile persisted sync metadata with the actual queue and dead-letter state whenever status is loaded or saved:

- Cached `ERROR`, `OFFLINE_QUEUED`, or `SYNCING` metadata with zero pending and dead-letter work clears to `IDLE`, preventing stale failure badges after restart, offline recovery, or successful sync.
- Active dead letters and failures recorded in the current session keep `ERROR` visible.
- A corrupted queue file is quarantined rather than discarded and records a sticky `ERROR` that stays visible across restarts and successful sync attempts.
- Successful sync clears transient errors and records `SYNCED` (or `CONFLICT_RESOLVED`); local-only mode leaves edits queued locally without uploading.
- The Windows renderer refreshes the displayed status on startup, auth changes, local saves/note/book mutations, Sync Now, and dead-letter retry.

Android (`app/src/main/java/com/example/data/sync/CloudSyncManager.kt`) derives `SyncState.status` directly from the on-disk queue and connectivity instead of persisting a cached status, so stale `ERROR`/`OFFLINE_QUEUED`/`SYNCING` badges cannot survive a restart:

- Transient failures stay `ERROR` for the current session and clear to `SYNCED` after a successful flush; a restart with pending work shows `OFFLINE_QUEUED`, and an empty recovered queue returns to `IDLE`.
- A corrupted queue file is quarantined and its warning is persisted to `filesDir/sync/sticky_error_<uid>.json`, keeping `ERROR` visible across restarts and successful sync attempts until local app data is cleared.
- Android 1.0.2 (versionCode 3) includes this parity update; it was verified with unit/Robolectric tests and a signed release build, not on a physical device.

## Deployment configuration note

The Firestore database ID is configured in the root `firebase.json`. Web and Windows example environment files should use the same database ID as that Firebase CLI configuration. If you deploy to a different Firebase project, verify its actual database ID in the Firebase/Google Cloud console and update `firebase.json` and the client environment values together; do not assume a database named `(default)` or `sora-db` exists. The Firebase Web API key is a client configuration value, not an Admin/service-account credential. Never put service-account JSON or private keys in Vite environment variables.
