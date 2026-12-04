# SŌRA Master Progress Report

Updated: 2026-12-04 (Asia/Amman)

This report summarizes all work from the SŌRA development session, including its earlier continuations and the latest work. It distinguishes implemented code from production verification. The mission remains in progress.

## Latest continuation (2026-12-04): AI findings become durable study artifacts

- **Shared learning bridge.** New `web/src/engine/learningBridge.ts` converts AI output into the objects the rest of the workspace already understands. `createAiFindingNote` produces a bounded, source-linked `StudyNote` (question, answer, provider/model, up to six evidence passages, linked book/chapter/page, explicit "no passages retrieved" text when applicable). `createFlashcardsFromQuestions` produces SM-2-ready cards with options on the front and answer/explanation on the back, suppressing duplicates against existing cards and within the batch with stable hashed IDs. All text is length-bounded so it cannot bypass storage sanitizers.
- **Assistant integration.** `AiAssistantPanel.tsx`/`App.tsx` now expose **Save finding to Notes** (research and Tutor), **Save last explanation to Notes** (Tutor transcript), and **Create review cards** (generated questions). Notes use the existing `UPSERT_NOTE` queue and cards use `UPSERT_FLASHCARD`; user-visible status reports the outcome. Provider/model provenance is captured per result.
- **Gap-to-research connection.** Every `KnowledgeGapRadar` item now has **Research sources**, opening Evidence Research with a bilingual prompt derived from the gap topic/book and an instruction to state what the sources do not establish. This reuses the existing research engine rather than duplicating retrieval logic.
- **Evidence navigation fixed.** Opening a cited passage now closes the AI dialog, clears pending Tutor/research seeds, switches to the Reader, and moves to the evidence page. Previously the parent changed book/page while leaving the modal open, so the action appeared to do nothing.
- **Dashboard next step.** The dashboard shows `adaptivePlan.priorities[0]` (topic, book, recorded attempts, measured accuracy) with a direct action. The Analytics handler was extracted into one `runAdaptiveAction` path for practice/source/flashcards/Tutor/evidence, so both surfaces behave identically and reading is still never treated as mastery.
- **Study Studio reuse.** Reviewed AI practice-quiz questions in Study Studio now also offer **Create review cards**, using the same bridge and `UPSERT_FLASHCARD` path. Shared `studioQuestionsValid`/`studioQuestionsAllSaved` checks keep the bank and card actions aligned on source-page, answer, and duplicate rules.
- **Exam mistakes become study actions.** Submitted exams with missed questions now expose **Ask Tutor about mistakes** (bounded prompt with each missed question/key, opened in Socratic Tutor mode) and **Create cards from mistakes**. A shared `missedExamQuestions` derivation feeds retake, Tutor, and cards with identical evidence.
- **Verification.** `npm run typecheck` passed; `npm test -- --reporter=dot` passed 106 tests in 15 files; `npm run test:quality` passed (13 citation / 16 conflict labeled cases). `npm run build` passed with initial JS 441.48 kB (137.07 kB gzip) and CSS 31.98 kB (7.61 kB gzip); deferred PDF parser 500.13 kB and worker 2,436.16 kB still warn. New browser smokes (stubbed provider, local Vite): (4) Gap Radar `Research sources` prefilled Evidence Research; saving the stubbed answer created a note with `linkedPage=1`, `[S1] Cell Biology · Ch.1 · p.1`, and `OLLAMA` provenance; opening the citation closed the dialog and moved the Reader to p.1; the note appeared in Notes. (5) a stubbed targeted-exam response produced 2 questions; `Create review cards` persisted 2 `fc_ai_*` cards with options/answers and status `Added 2 review card(s)...`; Flashcards showed `2 due for review`. (6) Dashboard `Recommended next step` showed `Mitochondria · Cell Biology`, `4 attempt(s) · 25% accuracy`; clicking opened `Mitochondria — Targeted practice` with both matching questions. (7) a stubbed Studio practice-quiz artifact produced two reviewed questions; `Create review cards` persisted 2 `fc_ai_*` cards. (8) a two-question MCQ exam answered incorrectly exposed retake/Tutor/card actions; `Create cards from mistakes` persisted 2 cards and `Ask Tutor about mistakes` opened Socratic Tutor with the missed questions/keys prefilled. Console clean; providers stubbed, not live.

## Continuation (2026-12-03): research integrity, gap radar, Tutor toolkit

- **Claim-level citation review.** `researchEngine.ts` now adds sentence-level lexical-support results to the existing citation-ID audit. Claims are classified `SUPPORTED`, `WEAK_SUPPORT`, `UNKNOWN_CITATION`, or `UNCITED`, with matched terms, coverage, and `unverifiedNumbers` for claim figures absent from every cited excerpt (which downgrades the claim to weak support). Number comparison canonicalizes ASCII/Arabic-Indic numerals. `AiAssistantPanel.tsx` shows weak-support/uncited/unknown-citation counts plus a bounded review list. This is a deterministic review aid, not entailment proof; paraphrase and inference can still be correct with low word overlap.
- **Evidence Conflict Explorer.** New `evidenceConflicts.ts` compares retrieved passages from different books and flags possible negation (including privative and standalone Arabic cues), opposing direction, or different measured values in the same unit. A sentence-similarity floor reduces false alarms from loosely related sentences. Each result includes both source IDs/titles, shared terms, bounded claims, LOW/MODERATE confidence, and a caveat. It never declares a winner; definitions, dates, or scope may explain the difference. Integrated into the research panel.
- **Knowledge Gap Radar.** New `knowledgeGapRadar.ts` and `KnowledgeGapRadar.tsx` combine recorded attempts/accuracy/staleness/due cards with local source retrieval coverage. Gaps are capped at 12 and labeled by kind; weak retrieval is explicitly "source coverage needs review", not learner weakness. Actions reuse existing practice, flashcard, source, and Tutor flows through `AnalyticsSection.tsx` and `App.tsx`.
- **Expanded Tutor toolkit and local continuity.** Tutor now offers eight modes (Socratic, step-by-step, examples, explain simply, exam prep, misconception correction, compare concepts, research assistance). Conversations persist locally per book/workspace, bounded to 12 conversations × 40 turns × 6,000 characters, with malformed data dropped on load and an explicit "New conversation" action. They are **not** synced to Firestore.
- **Verification.** `npm run typecheck` passed; `npm test -- --reporter=dot` passed 106 tests in 15 files as of the latest continuation (98 tests in 14 files when this section was written); `npm run test:quality` passed (13 citation / 16 conflict labeled cases, verbose metrics). `npm run build` passed with initial JS 441.48 kB (137.07 kB gzip) as of the latest continuation (430.26 kB / 133.40 kB gzip when this section was written) and CSS 31.98 kB (7.61 kB gzip). Deferred PDF parser 500.13 kB and worker 2,436.16 kB still warn. Browser smokes (stubbed provider, local Vite): (1) seeded two-book workspace rendered Gap Radar, an `Opposing negation` conflict with both books/caveat, weak-support/uncited counts, and saved Tutor transcript; `New conversation` cleared/persisted it; console clean. (2) stubbed “92 percent” vs “most participants” showed `figures not in cited passage: 92`. (3) stubbed answer with invented `[S99]` showed `Unverified citation IDs in 1 claim(s): S99`, rendered `[unverified citation]`, and the review list showed `UNKNOWN CITATION`; console recorded one expected `ERR_CONNECTION_REFUSED` for the unstubbed localhost Ollama probe (no local Ollama), no app/runtime exception. Author-labeled fixtures measured citation supported precision 1.00 / recall 0.88 / unsupported-risk recall 1.00 and conflict precision/recall/signal agreement 1.00 on 16 cases (13 citation cases include Arabic-Indic numeral equivalence); these are regression fixtures, not independently labeled or live-world precision evidence.
- **Research limitation.** Live competitor research was unavailable: `websearch` returned HTTP 402 and the targeted `webfetch` URLs returned 404. The matrix below is an offline/known-pattern assessment, not a live-verified competitive audit.

### Competitive capability matrix (offline assessment, not live-verified)

| Capability | SŌRA state | Category pattern | Position |
| --- | --- | --- | --- |
| Source-grounded chat | Local bilingual hybrid retrieval, evidence IDs, claim-level support audit | Assistants with inline source citations | Offline deterministic review layer; no external retrieval service |
| Cross-source conflicts | Candidate tensions with negation/opposing/value signals and caveats | Research tools increasingly surface disagreements | Triage only; never auto-adjudicates truth |
| Weak-topic diagnosis | Attempts, accuracy, staleness, due cards, local coverage | Study apps infer gaps from activity | Recorded outcomes only; reading is not mastery |
| Spaced repetition | SM-2 due queue, bounded history, UID cloud card sync | Mature SRS schedulers | Existing queue; no new paid infrastructure |
| Tutoring | Eight explicit teaching modes, bounded local transcript | Modes plus conversational memory | Learner-controlled modes; local transcript |
| Source-to-classroom | Source-guided/AI lessons, deterministic checks, promotion gate | AI course/slide builders | Human review before bank promotion |
| Privacy/offline | Local-first workspace, no mandatory paid service | Mostly cloud-first | Differentiator with explicit untested limits |

The strategic gap is trust and learner ownership, not another chat surface. Next: replace the author-labeled fixtures with an independently labeled corpus and measure real-world precision before presenting signals as more than triage; then implement cross-device sync only after the `docs/SYNC_READINESS.md` gates (rules/schema parity, emulator allow/deny, conflict policy, Android/web parity).

## Latest dependency, accessibility, SEO, and PWA hardening (2026-12-02)

- **Landmarks and heading order.** `App.tsx` now renders one `<main>` landmark around loaded tab content, with screen-reader-only tab titles and corrected heading levels; `KnowledgeUniverse.tsx` uses a second-level page title so each tab has exactly one `<h1>` and no skipped levels.
- **Readable color tokens.** `styles.css` adds dedicated button-fill and small-text tokens (`--primary-fill`, `--primary-ink`, `--badge-ink`), fixes white-on-light secondary buttons, and adjusts light `--muted`/`--success` and dark `--danger` to clear 4.5:1. The fixed dark Universe hero now uses forced light text, and the owner search input restores the shared focus ring.
- **Form names and dialogs.** Visible labels are associated with their inputs in `App.tsx`, `AnalyticsSection.tsx`, `ExportPreviewModal.tsx`, and `AiAssistantPanel.tsx`; placeholder-only fields, conditionally rendered selects, and the export close button have explicit bilingual accessible names. The export dialog traps focus, closes on Escape, focuses its first control, and restores focus to the opener.
- **Valid robots.txt.** `web/public/robots.txt` replaces the SPA HTML fallback, with `web/tests/staticAssets.test.ts` guarding it alongside document language and meta description. The test uses Vite `?raw` imports and `web/src/vite-env.d.ts`, so typecheck needs no Node types.
- **PWA installability and offline.** Headless Chrome CDP against the production preview found an activated service worker, `controller: true`, a valid manifest, and no `Page.getInstallabilityErrors`. Offline network emulation served the full app shell on both reload and cold navigation with no console errors. `staticAssets.test.ts` now also guards manifest fields and the service worker's shell cache, offline fallback, and secret-query bypass.
- **Dependency audits and Windows packaging.** Added a `tar` 8.0.5 override for electron-builder's transitive dependency to clear high-severity extraction advisories, and upgraded owner-admin to `firebase-admin` 14.5.1 with its missing lockfile. Latest `npm audit` runs report zero vulnerabilities for Web (86 dependencies), Windows (280), and owner-admin (133). Windows typecheck and 9/9 tests passed, and both NSIS (146,664,330 bytes) and MSI (152,494,080 bytes) built successfully with the override into temporary output directories; the earlier MSI `EBUSY` did not recur. Owner-admin passed `node --check` and modular API import checks. Installers remain unsigned and were not installed/launched; live owner-claim mutation was not performed.
- **Durable workspace failure handling.** `web/src/storage/offlineStore.ts` now always removes the localStorage fallback copy when clearing a UID workspace, even if IndexedDB deletion fails, then reports the IndexedDB error. Failed or blocked IndexedDB opens are no longer cached for the session. UID scope keys now encode punctuation injectively, so `user.name` and `user_name` cannot share records while existing alphanumeric keys remain unchanged. Mocked regressions cover write fallback, simultaneous write failure, read-failure migration, failed-deletion cleanup, open-failure retry, and UID isolation. Real-browser quota/blocked/versionchange behavior is still untested.
- **Preserved classroom objectives.** Saved classrooms now retain `learningObjectives` after a persistence reload, sanitized to trimmed, deduplicated strings capped at 240 characters and five entries. Previously the reload path silently discarded them; the persistence regression now asserts the round-trip.
- **Verification.** Typecheck passed; 79 tests in 11 files passed; build passed with initial JS 407.40 kB (126.26 kB gzip) and CSS 30.62 kB (7.42 kB gzip), deferred PDF chunks unchanged. In the in-app browser, Lighthouse scored 100 accessibility / 100 best practices / 100 SEO on all 11 tabs in English dark, English light, and Arabic RTL dark (33 audits), and on both dialogs in English and Arabic (4 audits); a custom DOM audit found no contrast, heading, landmark, or form-name violations. Emulated 320/390/768 px English and 320/390 px Arabic RTL sweeps found no horizontal overflow, and keyboard checks passed for focus visibility, focus trap, Escape close, and focus restoration. Local production-preview PWA installability and offline navigation are verified; this is scoped automated UI verification, not full screen-reader, physical-device install/update, deployed-HTTPS, or live-provider QA.
- **Unchanged.** No Firebase rules, sync schema, secrets, commits, pushes, publishes, or deployments. Android, live Firebase/provider, installer execution/signing, physical-device PWA install/update, deployed-HTTPS PWA behavior, and live owner-claim mutation remain outstanding.

## 1. Repository and Git state

- Upstream project: `senju-isthebest/S-RA`.
- The opened extracted directory lacked Git metadata. Work was placed in a safe clone at `D:\downloads\S-RA-main\S-RA-main\.sora-git-worktree`; the original extracted folder was not overwritten.
- Current branch: `codex/full-sora-development-2026-11-29`.
- HEAD/base commit: `2f03af7e87085ffd83974c26a2f5fb20ba0fd032` (`Redesign SŌRA Owner Dashboard`).
- Many source and documentation files are modified or untracked in the worktree. No commit was created: Git requires `user.name` and `user.email`, and no identity was assumed. Nothing was pushed, published, or deployed.
- The current change set is based on the clone and current branch; inspect `git status --short --branch` before editing or committing. Do not reset or discard it.

## 2. Executive summary

The session addressed reliability, privacy, storage, source-based research, learning workflows, and product usability. Implemented work includes a bilingual local research interface, source-linked Knowledge Universe, due-card review and flashcard synchronization, a source-based Study Studio, an OpenMAIC-inspired native Interactive Classroom, source-matched locally graded classroom checkpoints, timestamp-aware practice analytics, and provider-backed educational drafts. Work also improved workspace persistence, large-book Firestore page batching, theme/accessibility behavior, Android auth configuration handling, Firebase diagnostic privacy, and Windows packaging metadata.

The implementation is still primarily in the Web/PWA client. It is not a complete redesign across all platforms, a semantic/embedding research engine, a durable adaptive learner model, or a multi-agent classroom. Android compilation, Firebase production behavior, and Windows installer execution were unavailable or not performed. Section 2b records scoped browser smoke tests of the newest web flows; those are functional checks, not full visual/accessibility or production verification.

## 2a. Latest continuation (2026-11-30)

Implemented and locally verified in the web/PWA client:

- **Evidence-bounded adaptive learning.** `web/src/engine/adaptiveLearning.ts` and `AdaptiveCoach.tsx` build an explainable plan from saved question counters/timestamps, a bounded newest-first attempt history, and due-card dates. Mastery is withheld below 2 distinct questions/4 attempts (high confidence at 4/8); recommendations cite unresolved mistakes, low accuracy, recent decline, stale practice, unattempted questions, due cards, or limited evidence. Suggested difficulty is used as a practice tie-breaker, never above urgency. Missing legacy timestamps are reported, not backfilled. Integrated with `AnalyticsSection.tsx` and `App.tsx`; 8 tests in `adaptiveLearning.test.ts`.
- **Offline hybrid retrieval.** `web/src/engine/semanticRetrieval.ts` combines bilingual light stemming, trigram variants, local pseudo-relevance expansion, phrase/coverage bonuses, and a lexical fallback. It is used by reader Q&A, cross-book research, and Tutor context, and exposes expansion terms. This is not an embedding model, is not cross-lingual translation, and may surface incidental corpus terms. 7 tests in `semanticRetrieval.test.ts`, plus 2 fixed bilingual evaluation cases in `retrievalEvaluation.test.ts`.
- **Classroom objectives and multiple checks.** Lessons carry optional source-grounded `learningObjectives`. Source-guided lessons copy trimmed summary sentences; AI lessons request, sanitize, dedupe, and bound them, with an explicit verification label. Lessons also expose up to three locally gradable saved-question checkpoints from cited pages, prioritized by mistakes, unseen status, and accuracy, with next-check navigation. When no saved question matches, a deterministic source quiz sequence is built from cited page sentences: up to four alternating fill-in-the-blank and multiple-choice checks with exact source-word keys and distractors drawn only from the same cited page. They are explicitly labeled, are not AI output, and introduce no outside claims; they are not added to the bank automatically, but section 2b adds explicit user-controlled promotion into the reviewed local bank. Classrooms export to Markdown with objectives, source pages, reflections, and checks. UI in `InteractiveClassroom.tsx`; 6 added tests at that stage.
- **Knowledge Universe provenance.** Each excerpt is labeled book page vs saved note (with note title/ID), and each term reports book/note counts. Note excerpts are no longer mislabeled as book-page links; the linked page is offered separately, and saved-note excerpts open and focus the note in the Notes tab. 1 added test.
- **Study Studio persistence.** Saved materials are stored in a bounded local `studyArtifacts` workspace collection (40 max, 24k chars), with reopen, in-place update, delete, and Markdown download. They are included in non-secret export and are **not** synced to Firestore. 1 added persistence test.
- **Bounded attempt history.** Each question can store up to 20 newest-first attempt records; invalid/future timestamps are rejected on record and dropped when loading persisted workspaces. This feeds recent-decline detection without replacing the historical counters. 2 added tests.

Verification at that stage: `npm run typecheck` passed; `npm test` passed 66 tests in 10 files (previously 39/7); `npm run build` passed with initial JS 402.43 kB (124.89 kB gzip), CSS 29.87 kB (7.25 kB gzip), deferred PDF parser 500.13 kB, and PDF worker 2,436.16 kB (Vite still warns on the PDF chunk). On a fixed 10-query bilingual evaluation set, hybrid retrieval reached MRR@3/P@1 1.00 for both languages, versus BM25 0.83 English and 0.75 Arabic; this is an offline regression guard, not a user study. Browser interaction was unverified at that point but was smoke-tested in section 2b. Live provider output quality, Firestore sync for these new local features, Android build, and installer execution remain unverified; the dependency audit was later refreshed successfully in the latest section.

Git: branch `codex/full-sora-development-2026-11-29`; HEAD remains `2f03af7e87085ffd83974c26a2f5fb20ba0fd032`. Nothing was committed, pushed, published, or deployed. This environment has no `git` executable, so status/diff could not be produced; the uncommitted worktree must not be reset or cleaned.

At that point the next steps were browser checks of the adaptive coach, multiple classroom checks, generated source quizzes, classroom export, and hybrid retrieval, plus widening the evaluation. Section 2b records those browser checks, the held-out evaluation, and the attempt-history decision.

## 2b. Final continuation (2026-12-01)

Completed after the previous handoff:

- **Reviewed source-check promotion.** Deterministic classroom source checks can be added to the local question bank only after an explicit confirmation. `prepareSourceQuestionsForBank` filters invalid books/pages, duplicate IDs, ungradable types, empty answer keys, and inconsistent MCQ options, and initializes attempts/counters/history to zero. The classroom UI, App handler, styles, and regression test were updated together.
- **Held-out retrieval evaluation.** `retrievalEvaluation.test.ts` now includes a second English book (6 queries) and a second Arabic book (5 queries) with unseen vocabulary, reordered phrases, plurals/definite forms, and spelling variants. Hand-checked relevant pages are returned in the top three for every query; hybrid matches or beats BM25 on both held-out sets.
- **Browser smoke test.** The in-app browser exercised classroom generation/navigation/grading, next-check navigation, promotion confirmation, classroom Markdown export and contents, Arabic RTL and reflection-to-note save, Knowledge Universe note focus, Adaptive Coach Arabic rendering and Exams/Flashcards actions, Study Studio create/edit/update/open/download/delete and downloaded Markdown, and Reader & Q&A hybrid matched-passage fallback. This is a functional smoke test, not full responsive/accessibility QA or live-provider evaluation.
- **CSP fix.** Removed the invalid IPv6 loopback source `http://[::1]:*` from `web/index.html`; Chromium had logged it as ignored. A post-fix reload showed no CSP console error.
- **Decision on attempt history.** It remains web-local. Android's `QuestionItem` is annotated `@IgnoreExtraProperties`, so an unknown field does not break deserialization, but its `toCreateMap()` would drop it on Android-originated writes. A versioned sync field and rules/schema design are required before cross-platform reliance.
- **Latest verification.** `npm run typecheck` passed; `npm test -- --reporter=dot` passed 79 tests in 11 files; `npm run build` passed with initial JS 407.40 kB (126.26 kB gzip), CSS 30.62 kB (7.42 kB gzip), deferred PDF parser 500.13 kB and PDF worker 2,436.16 kB. Vite still warns about the deferred PDF chunk. Dependency audits and Windows packaging are recorded in the latest section above.
- **Git state.** Branch `codex/full-sora-development-2026-11-29`, HEAD `2f03af7e87085ffd83974c26a2f5fb20ba0fd032`, uncommitted work preserved. No `git` executable was available, so status/diff could not be produced; nothing was committed, pushed, published, or deployed.

## 3. OpenMAIC research and decision

### Inspected

The investigation reviewed the official [OpenMAIC repository](https://github.com/THU-MAIC/OpenMAIC), its root README, `package.json`, `SECURITY.md`, `LICENSE`, generation and DSL package documentation, `lib/agent-runtime/lifecycle.ts`, `lib/agent-runtime/stage-writer-tools.ts`, and generation package source paths. Findings recorded during inspection:

- Current repository metadata reported v1.5.0, a private pnpm workspace, Node >=22.19, and a Next.js 16 / React 19 application with a substantial dependency set.
- The verified design includes outline-to-scene generation, a provider-neutral AI call seam, a typed/versioned classroom DSL with validation/migration, playback and action systems, and a durable agent lifecycle using server storage and streaming events. Postgres is part of the durable service architecture; optional media storage and export systems add operational scope.
- Security documentation warns that an unset `ACCESS_CODE` does not authenticate access, an anonymous browser cookie is identification rather than account authentication, and a shared access code is not per-user isolation. Admitted hosted/sandbox runs may incur model costs.
- Root license is MIT; repository README notes a package exception for `packages/mathml2omml` under LGPL-3.0-or-later.
- The official website returned HTTP 502 during the session, and a shallow clone attempt failed because GitHub DNS could not resolve. Official repository pages and raw source were used instead. This is source-backed research but not a locally built/tested checkout.

### Adopted and rejected

- Adopted architectural ideas selectively: structured lesson generation, typed output validation, bounded source context, source-linked scene/lesson content, explicit provider abstraction, and native lesson playback/checkpoints.
- Rejected direct dependency, wholesale source copy, or hosted integration for now. OpenMAIC's Node/server/Postgres runtime and identity/deployment model do not fit the present browser-first, UID-scoped SŌRA workspace/Firebase client without creating a separately authenticated, operated, and funded service. Its LGPL package exception also needs care for any future code/package reuse.
- Implemented an independent native SŌRA classroom using existing Ollama/Gemini routing, local workspace persistence, real source page links, reflection notes, Tutor handoff, and optional existing objective-question checkpoints. No OpenMAIC source, package, SDK, assets, or copied implementation were added.
- Sources: [repository](https://github.com/THU-MAIC/OpenMAIC), [security policy](https://github.com/THU-MAIC/OpenMAIC/blob/main/SECURITY.md), [license](https://github.com/THU-MAIC/OpenMAIC/blob/main/LICENSE), [generation package](https://github.com/THU-MAIC/OpenMAIC/tree/main/packages/@openmaic/generation), [DSL package](https://github.com/THU-MAIC/OpenMAIC/tree/main/packages/@openmaic/dsl), [agent lifecycle](https://github.com/THU-MAIC/OpenMAIC/blob/main/lib/agent-runtime/lifecycle.ts).

## 4. Work completed across the session

### Reliability, repository, privacy, and security

- Safely recovered Git history in a clone and created a dedicated development branch rather than initializing history in the extracted project.
- Android `AuthHelper.kt` now resolves generated `default_web_client_id` at runtime, allowing missing Firebase configuration to follow the existing error path instead of a compile-time resource reference. Configured behavior still expects Google Services generation.
- Android `FirestoreErrorHandler.kt` removes user-identifying email/UID/provider/tenant values from Logcat while retaining useful Firebase error codes, operations, and redacted document paths.
- Owner dashboard text now describes profile snapshots refreshed on demand instead of implying live telemetry.
- Web Ollama endpoint validation and provider request protections are covered by tests; Firebase ownership and retry behavior were not weakened. No Firestore security rules were relaxed or changed during this work.
- Existing keys are stripped from persistent workspace exports/storage paths and Gemini credentials remain session-only. Firebase and AI errors use existing redaction/handling where applicable.
- Git author identity could not be configured safely from available information. No remote operations were done.

### Research, search, knowledge, and Tutor

- `web/src/engine/researchEngine.ts`: bounded bilingual BM25 retrieval over local books/notes, stable source evidence IDs, page-diverse selection, context caps, citation-ID audit, and deterministic per-claim lexical-support review. New `evidenceConflicts.ts` triages possible cross-source tensions without declaring a winner.
- `web/src/ai/studyAssistant.ts`, `AiAssistantPanel.tsx`: whole-library research action and evidence display/source navigation; generated research synthesis is restricted to retrieved evidence and unknown evidence IDs are flagged/removed. No evidence yields a local evidence-limited response.
- `web/src/engine/knowledgeGraph.ts`, `KnowledgeUniverse.tsx`: local term co-occurrence graph across source pages/notes with snippets, filtering/search, and source navigation. Edges are presented as co-occurrence, not verified semantic or causal relationships.
- Tutor gained a bilingual Socratic mode with one-question-at-a-time guidance, source context, and respectful correction instructions. It now supports eight selectable modes (Socratic, step-by-step, examples, explain simply, exam prep, misconception correction, compare concepts, research assistance) whose instructions reach the provider request.
- Tutor transcripts persist only in the UID-scoped local workspace, per book/workspace, bounded to 12 conversations × 40 turns × 6,000 characters, sanitized on load, and clearable with an explicit action. They are not uploaded to Firestore or used as telemetry, and no durable learner model is claimed.
- Analytics recommendations link to the actual due-card queue or weak-topic source book.

### Study Studio and interactive classroom

- Source-only Study Studio materials include chapter guides, saved question banks, and flashcard sheets, filtered by selected book. They are editable, can be saved as Notes (normal sync queue), or downloaded as Markdown. The safe scientific calculator remains available.
- Provider-backed Study Studio now creates editable practice quiz, glossary, lesson plan, and comparison-table drafts via the existing AI router. It bounds source context and validates inline `[p:N]` citations plus declared page numbers against the selected book. Bad/missing citations reject the draft; AI drafts display a source-review reminder. Regeneration, Notes save, and Markdown download are wired. This verifies page IDs, not claim entailment.
- AI quiz drafts now also require 1–12 structured MCQ/true-false/short-answer items with valid source pages, difficulty/type, answer keys, and MCQ option matches. Learners can edit question/answer/options/explanation, then explicitly add reviewed items to the local question bank. The items use existing exam and analytics paths. Cloud question-bank sync was not added.
- The quiz question editor clarifies that structured bank edits and the separately editable Markdown note are distinct; learners can keep them in sync by editing both before saving.
- Weak-topic recommendations now launch targeted practice from the matching book/chapter/topic question pool, ordered by unresolved errors, unseen questions, then remaining low-accuracy items. If the pool is empty, the source chapter opens instead.
- Native Interactive Classroom generates up to eight lessons from bounded imported page text through existing providers, validates page references, and falls back to source-guided lessons when generation fails/invalidates. It provides passage links, hints, self-checks, reviewed progress, reflection-to-note saving, and Tutor handoff. Saved classes/progress are bounded in the UID-local workspace and are not Firestore synced.
- At that stage classroom practice could display one saved MCQ/true-false/fill-blank item per lesson only if the question page was one of the lesson's source pages, graded offline against the saved key and updating attempt counters. The 2026-11-30 continuation adds up to three such checks plus deterministic source quiz sequences; there is still no AI grading.

### Learning and analytics

- Added due-only/all flashcard review ordering (overdue first) and SM-2 schedule behavior using existing stored card state.
- Flashcards upload/pull through the existing UID-scoped Firestore retry queue; imported/created/rated cards enqueue writes, pending writes coalesce, newer review timestamps win merges, and book deletion targets that user's cards.
- Question answer outcomes update attempt counts and resolved-mistake status. Question records store `lastAttemptAtMillis` on classroom checkpoints and exam submission plus a bounded newest-first `attemptHistory` (20 entries; invalid timestamps rejected, malformed persisted entries dropped).
- Unanswered exam items no longer count as attempted or incorrect, and do not overwrite mistake resolution or last-practice time. The previous implementation had counted blank responses as wrong; this data-integrity issue is fixed and regression-tested.
- Daily/weekly activity charts include distinct questions practiced only when valid actual timestamps exist. Legacy counters are not backfilled into dates; future timestamps are ignored. Existing reader cursor is explicitly called saved reader position and does not inflate mastery/progress.
- This does not yet implement an unbounded learning history, prerequisite graphs, adaptive spacing for questions, or a personalized learner profile; the attempt history is deliberately capped and recent-decline only.

### Storage, sync, PDF, UI and platform packaging

- Web workspace persistence now uses IndexedDB keyed by UID, ordered writes, migration from prior localStorage, secret stripping, and localStorage fallback. Auth transitions hydrate the active account before showing/saving. Account deletion clears the corresponding local record. Mocked tests now cover read/write/delete failures, including fallback-copy cleanup when IndexedDB deletion fails; real browser quota/blocked/versionchange behavior is still untested.
- Large books queue page ranges (max 200 pages), resolve page contents from the active UID workspace, batch page creates, and preserve immutable `createdAt` for existing records. Range bounds/coalescing were tested with mocked Firestore REST; no live Firestore test occurred.
- PDF.js is lazy-loaded to reduce initial bundle; BM25 document frequencies are precomputed. Current PDF parser and worker assets remain large.
- A rejected lazy PDF.js import no longer stays cached forever: later imports retry, while concurrent successful requests share the loaded module. A mocked-loader regression test covers retry and cache behavior.
- Firestore sync queue flush no longer replaces the live queue with an old pre-network snapshot. It reconciles by operation ID after awaits, preserving newer coalesced edits, avoids dead-lettering superseded failures, and leaves new operations queued. Mocked tests cover success and failure races.
- Added persisted light/dark setting, bilingual control, focus styles, reduced motion support, responsive classroom styling, and accessible AI dialog focus/keyboard behavior. This is not a complete redesign of all pages/platforms and has not received visual/browser QA.
- Windows app metadata now has an icon and WiX-friendly ASCII installer metadata. The latest validation built both NSIS and MSI successfully with the `tar` 8.0.5 override into temporary output directories; the earlier MSI temp-cleanup `EBUSY` did not recur. Neither installer was installed/launched.

## 5. Dependencies and architecture/file inventory

No server, database, AI library, or new mandatory service was added. The implementation uses existing React/Vite, Firebase REST, PDF.js, and Ollama/Gemini provider flows.

- Web dependency changes: Vite `^8.4.0`, Vitest `^5.1.2`, React plugin `^6.3.0`; `pdfjs-dist` `^6.5.438`; React remains `^18.3.1`. Lockfile changed substantially.
- Windows dependency changes: Electron `^45.5.0`, electron-builder `^26.18.0`, `pdfjs-dist` `^6.5.438`; targeted overrides pin `app-builder-lib` transitive `minimatch` to `11.0.9`, `@electron/universal` to `3.0.6`, and transitive `tar` to `8.0.5`. Owner-admin now uses `firebase-admin` `^14.5.1` and has a lockfile. An optional `electron-winstaller` install script was blocked; configured NSIS/MSI paths do not depend on it.
- Latest registry-connected `npm audit` runs report zero vulnerabilities for Web, Windows, and owner-admin.

Primary modified/new paths (full `git status` contains the exact working tree):

- Docs/project: `README.md`, `docs/PROGRESS.md`, `docs/GOOGLE_AI_STUDIO_HANDOFF.md`, this report, `web/index.html`.
- Android: `app/src/main/java/com/example/core/AuthHelper.kt`, `app/src/main/java/com/example/core/FirestoreErrorHandler.kt`.
- Web entry/AI: `web/src/App.tsx`, `web/src/ai/studyAssistant.ts`.
- Web UI: `web/src/components/AdaptiveCoach.tsx`, `AiAssistantPanel.tsx`, `AnalyticsSection.tsx`, `InteractiveClassroom.tsx`, `KnowledgeUniverse.tsx`, `OwnerDashboard.tsx`; `web/src/i18n/translations.ts`; `web/src/styles.css`.
- Web engines: `web/src/engine/adaptiveLearning.ts`, `analyticsEngine.ts`, `classroomEngine.ts`, `knowledgeGraph.ts`, `pdfExporter.ts`, `pdfExtractor.ts`, `researchEngine.ts`, `semanticRetrieval.ts`, `studyStudio.ts`, `textbookEngine.ts`.
- Web persistence/types/cloud: `web/src/storage/offlineStore.ts`, `web/src/sync/firebaseBridge.ts`, `web/src/types/sora.ts`.
- Web tests: `web/tests/classroomEngine.test.ts`, `knowledgeGraph.test.ts`, `learningAnalytics.test.ts`, `researchEngine.test.ts`, `soraWeb.test.ts`, `studyStudio.test.ts`, `tutorEngine.test.ts`.
- Windows: `windows/package.json`, `windows/package-lock.json`, `windows/electron-builder.yml`, `windows/assets/sora.ico`.
- Owner-admin: `scripts/owner-admin/package.json`, `scripts/owner-admin/package-lock.json`, `scripts/owner-admin/README.md`.

## 6. Verification actually performed

Latest after all current web, dependency, and packaging changes:

| Check | Exact result |
|---|---|
| Web `npm run typecheck` in `web/` | Passed |
| Web `npm test` | Passed, 79/79 tests in 11 files (latest; earlier 39/7, 66/10, 69/10, 71/11, 73/11, then 77/11) |
| Web `npm run build` | Passed; initial JS 407.40 kB (126.26 kB gzip), CSS 30.62 kB (7.42 kB gzip); PDF chunk warning remains (PDF parser 500.13 kB, worker 2,436.16 kB) |
| Windows `npm run typecheck` | Passed in latest verification |
| Windows `npm test` | Passed 9/9 in latest verification with `TEMP`/`TMP` pointed inside the workspace |
| Windows NSIS `npx electron-builder --win nsis` | Latest run exit 0; unsigned 146,664,330-byte installer built in a temporary output directory; not installed/launched |
| Windows MSI `npx electron-builder --win msi` | Latest run exit 0; unsigned 152,494,080-byte MSI built in a temporary output directory; earlier `EBUSY` did not recur; not installed/launched |
| Web/Windows/owner-admin `npm audit` | 0 vulnerabilities in all three latest runs |
| Owner-admin `node --check` and modular API import | Passed; live claim mutation not run |
| `git diff --check` | Passed on prior verification; Git emitted LF-to-CRLF conversion warnings. Re-run after current changes before handoff/commit. |

AI provider tests use mocked local Ollama replies; they do not test a live model. Firebase tests mock REST; they do not test deployed rules, App Check, auth config, or production credentials.

## 7. Completed, partial, missing, blocked

### Implemented and test-covered (scope-specific)

- Local BM25 cross-document retrieval and evidence-ID validation.
- Local source-linked co-occurrence Knowledge Universe.
- Due-card selection/SM-2 scheduling and mocked UID-scoped flashcard cloud paths.
- Accessible, short-lived Socratic turn orchestration.
- Analytics boundaries for reader cursor, actual answer outcomes, and timestamped question practice.
- Source-only Study Studio materials and mocked AI Studio output/citation validation.
- Classroom generation/fallback validation, local persistence bounds, source-page checkpoint selection, and mock local-provider path.
- Web typecheck, 79 web tests in 11 files, web production build; Windows typecheck/tests; NSIS and MSI package generation; zero-vulnerability Web, Windows, and owner-admin audits as listed above.

### Implemented but incompletely tested

- Scoped browser smoke tests now exist for the newest web flows (section 2b), plus the 2026-12-02 responsive/ARIA/RTL, local PWA installability/offline, and mocked IndexedDB failure tests. Real-browser IndexedDB quota/blocked/versionchange behavior, screen-reader testing, real AI provider output quality, AI claim entailment, and physical-device/deployed-origin PWA install/update remain untested.
- Real Firestore sync, theme preference cloud merge, flashcard writes against project rules, all cross-device continuity, and the reported HTTP 403 cause.
- Android auth fallback and logging changes have not been compiled.
- Windows IPC/navigation security has unit coverage, but packaged installer startup, updates, signing, and actual file operations need a Windows smoke test.

### Partially implemented / missing

- Search is lexical BM25, not semantic embeddings or external web research. Research citation IDs are validated against retrieved evidence, but supporting entailment is not established. Contradiction/evidence-quality scoring is absent.
- Knowledge graph is term co-occurrence with source snippets; no entity resolution, relation confidence, semantic graph, or evolving learner knowledge model.
- Tutor does not retain a user-controlled persistent learner model, reliably detect misconceptions from measured performance, or adapt a durable path. Current guidance is prompt-driven and short-lived.
- Study Studio now produces structured, locally addable reviewed quiz questions, but has no version history, collaborative editing, rich deck/canvas, or broad import/export formats. Question bank sync is not implemented.
- Classroom has no OpenMAIC-style agent runtime, AI classmates/roundtable, scene/slide canvas, whiteboard, voice, simulation engine, group collaboration, exportable interactive package, or Firestore session sync. It does have a deterministic local source-question sequence with optional reviewed bank promotion.
- Learning analytics have counters and last-touched-question dates, not complete attempt event history. Question histories without timestamps are intentionally absent from dates.
- Owner view remains profile snapshots, not operational analytics, live usage telemetry, health checks, sync monitoring, or audit-log command center.
- Product redesign is partial: new/updated surfaces are not a full redesign of web, Android, and Windows; full RTL/accessibility audits and visual validation remain.

### Environment blockers and failed attempts

- Android build and Firebase Emulator checks: Java and Gradle wrapper/executable were unavailable. No `google-services.json` was present. Android 17 compatibility is unverified.
- Production Firestore HTTP 403: no Firebase project credentials/config, deployed rules, or App Check access. Cause remains unknown; rules were not weakened.
- Live owner-claim mutation: no service-account credentials were available; only script syntax and modular API imports were verified.
- OpenMAIC site 502 and GitHub DNS blocked clone; source was inspected through repository web/raw sources.
- An earlier Windows MSI build exited on cleanup `EBUSY`; the latest rebuild succeeded into a temporary output directory. Installer install/run/signing remains untested.
- Windows default temp caused atomic rename failures in tests; rerunning with `TEMP` and `TMP` under workspace passed.
- Optional `electron-winstaller` install script was blocked; NSIS/MSI builder paths were still available.
- The browser relay was offline in an earlier phase; section 2b records the later successful scoped browser smoke test.
- Git commit attempt failed because author name/email were unset; no identity was fabricated.

## 8. Ranked project backlog

1. **Data integrity and Firebase:** run Emulator rules tests in a configured environment; reproduce the Firestore 403 with exact project/database/rules/App Check evidence; inspect sync queue durability, tombstones, conflicts, account transition races, and recovery. Keep rules strict.
2. **Platform build validation:** install/use a configured Android toolchain and `google-services.json` outside version control; build/tests and verify Google client-ID generation and modern target compatibility. Install/launch-test Windows NSIS/MSI outputs in a disposable VM.
3. **Security/dependency review:** audits are currently clean for Web, Windows, and owner-admin; refresh periodically, review new transitive diffs, and verify Electron IPC/preload paths, auth/owner authorization, and file import limits.
4. **Adaptive learning:** a bounded newest-first attempt history (20 per question) and linked practice actions now exist; decide whether to sync it as a versioned field or keep it web-local, add explicit learner controls, and use real answer/review outcomes for scheduling. Avoid inferred historical data.
5. **AI Tutor:** persist opt-in learner goals/preferences and mastery evidence with deletion controls; contextually use wrong-answer patterns, prerequisites, hints, and remediation. Evaluate provider responses on a curated set with citations.
6. **Research/search:** offline hybrid lexical/statistical ranking, graceful fallback, and a fixed bilingual evaluation with held-out books now exist; next are optional local embeddings with explicit availability/privacy lifecycle, evidence coverage, contradiction workflows, and live-provider quality evaluation.
7. **Knowledge graph:** add explainable concept/entity extraction with confidence/provenance and user review; connect notes/questions/classes with verified source links; keep inferred edges labeled.
8. **AI Studio:** convert validated generated quiz drafts into editable typed `QuestionItem`s, with source-page constraints and explicit review before bank insertion. Add regenerate/import/export versioning.
9. **Interactive Classroom:** the local typed lesson model, deterministic source quiz sequences, navigation, explicit reviewed-bank promotion, and Markdown export now exist; next are local progress events and safe cloud sync only after owner-scoped schema/rules and conflict strategy are tested. Keep agent runtime/resource use modular.
10. **Owner command center:** add minimal privacy-conscious event telemetry with consent/retention limits, secure owner authorization, operational error/sync metrics, and audit trails. Distinguish profile snapshots from events.
11. **Web/PWA UX:** scoped smoke tests now cover responsive widths in English and Arabic RTL, Lighthouse accessibility/SEO, keyboard dialog behavior, and local production-preview PWA installability/offline navigation; next are physical-device/deployed-origin install/update, screen-reader testing, route/error boundary review, and reducing PDF bundle/worker transfer cost.
12. **Android UX/reliability:** auth/navigation lifecycle tests, offline persistence/sync, notifications/permissions, large PDF handling, accessibility, memory/startup/battery review, compatibility matrix.
13. **Windows:** install/update lifecycle, native file dialogs/access, offline behavior, keyboard shortcuts, and packaging/signing plan. Latest NSIS/MSI builds both pass; install/launch and signing still need validation.
14. **Cross-platform product design:** shared design tokens and interaction patterns, but use native layouts where appropriate; complete Arabic RTL and dark/light visual review.

## 9. Exact handoff: resume here

1. Use `D:\downloads\S-RA-main\S-RA-main\.sora-git-worktree`; current branch is `codex/full-sora-development-2026-11-29`, HEAD is `2f03af7e87085ffd83974c26a2f5fb20ba0fd032`. Do not initialize or reset Git.
2. Run `git status --short --branch` and preserve all existing tracked/untracked edits. The full status is expected to include work from all phases plus this master report.
3. Web commands (in `web/`): `npm run typecheck`, `npm test -- --reporter=dot`, `npm run build`. Latest results are pass / 79 of 79 in 11 files / pass; build reports PDF chunks above 500 kB.
4. Structured AI quiz review/add-to-bank and targeted weak-topic practice are implemented locally and tested; inspect them before extending.
5. Tutor approach is now an explicit local per-account preference and bounded per-attempt history exists. Next, decide its sync scope and add Tutor guidance from verified outcomes. Do not backfill old timestamps or claim model quality without evaluation.
6. In parallel only where tools allow: Windows typecheck/tests with workspace-scoped temp and installer install/launch checks; check Android tool availability and Firebase test configuration; refresh audits periodically now that registry access is available.
7. Keep `docs/PROGRESS.md`, `docs/GOOGLE_AI_STUDIO_HANDOFF.md`, and this report consistent after meaningful phases. No commit/push/deploy until the user separately authorizes release operations; do not guess Git identity.

## 10. Change files and test inventory

The main changed source paths are listed in Section 5. Current automated suites are:

- `web/tests/soraWeb.test.ts`
- `web/tests/researchEngine.test.ts`
- `web/tests/knowledgeGraph.test.ts`
- `web/tests/tutorEngine.test.ts`
- `web/tests/learningAnalytics.test.ts`
- `web/tests/studyStudio.test.ts`
- `web/tests/classroomEngine.test.ts`
- `web/tests/adaptiveLearning.test.ts`
- `web/tests/semanticRetrieval.test.ts`
- `web/tests/retrievalEvaluation.test.ts`
- `web/tests/staticAssets.test.ts`
- Windows Node tests under `windows/tests/` (9 passed in latest run)

No tests were disabled. No production Firebase writes, pushes, deployments, or destructive migrations were performed.
