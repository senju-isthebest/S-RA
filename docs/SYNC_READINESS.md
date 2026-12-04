# SŌRA Sync Readiness (Design Only)

Date: 2026-12-03  
Status: **Design only. Not implemented. No Firebase rules, schemas, or sync behavior changed.**

## Purpose

Identify what must be true before local-only study features can sync across devices without leaking data, breaking existing clients, or creating silent conflicts.

## Current verified local-only / partially-synced state

- **Synced today (web -> Firestore REST, UID-scoped):** workspace prefs/profile bootstrap, books + book pages, questions, flashcards, notes, and delete-all user data. Rules require `request.auth.uid == userId` and validate field shapes.
- **Local-only by design (web):** `studyArtifacts` (Study Studio saves), `tutorConversations` (Socratic Tutor transcripts), `attemptHistory` inside questions, and classroom progress artifacts beyond existing question/note primitives. `SoraWorkspaceState` comments mark Tutor transcripts as never Firestore-synced.
- **Android mismatch / caution:** Android `QuestionItem` currently has no `attemptHistory` field and Android tutor messages are stored as per-message `tutorMessages` documents (role/mode/text/citations), not as bounded conversation transcripts. Web `TutorConversation` is a different shape.
- **Rules already present but unused by web sync:** `tutorMessages` collection rules exist (UID-owned, bounded strings, role USER/MODEL). There are no rules for `studyArtifacts`, `tutorConversations`, classroom sessions/checkpoints as web-shaped objects, or question `attemptHistory`.

## Preconditions before any sync implementation

1. **UID isolation proof:** every document path remains under `users/{userId}/...`; no shared/global collection; owner-only views remain explicit admin-gated flows.
2. **Schema compatibility matrix:** define web TypeScript shape, Android/Kotlin shape, Firestore rule shape, defaults, and migration for missing fields. Unknown fields must be ignored safely by older clients.
3. **Rules first, client second:** add/adjust Firestore rules in a reviewed change before enabling writes. Preserve existing field validation and `createdAt`/`updatedAt` server-timestamp semantics.
4. **Bounded size/cost:** enforce max item counts and max string/array sizes in both client and rules (Tutor turns, artifact markdown, attempt history). Avoid unbounded arrays in hot documents.
5. **Conflict policy:** define per-feature merge rule (last-write-wins by `updatedAt` only where safe; append/merge for histories; never delete user content on parse failure).
6. **Delete semantics:** account/data deletion must include any new collections/subcollections.
7. **Offline/queue behavior:** operations must be idempotent, retry-safe, and visible in sync status; no silent drops.
8. **Verification gate:** emulator/rules tests for allow/deny + schema bounds, web/Android serialization tests, migration tests for old local data, and manual multi-device conflict checks.

## Recommended rollout order (lowest risk first)

1. **Question `attemptHistory` (careful):** only after Android model/rules parity; keep bounded to 20 newest attempts; merge by timestamp+correctness, not replace-wholesale.
2. **Study Studio artifacts:** new UID-scoped collection (e.g. `studyArtifacts/{artifactId}`) with bounded markdown/title/sourcePages; explicit create/update/delete; include in delete-all.
3. **Tutor conversations:** do **not** reuse per-message `tutorMessages` shape blindly. Either (a) keep local-only, or (b) add a new bounded `tutorConversations` document schema with rules and Android parity. Prefer (a) until product need is proven.
4. **Classroom session/checkpoint state:** only after defining authoritative progress fields and conflict behavior; avoid syncing transient UI state.

## Explicit non-goals until verified

- No silent enablement of Tutor transcript cloud sync.
- No weakening of Firestore rules.
- No storing secrets, provider keys, or raw sensitive prompts beyond existing bounded study data policy.
- No claim of cross-device sync correctness without emulator + real-account verification.
