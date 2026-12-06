# SŌRA Engineering Progress and Handoff

Updated: 2026-12-04

## Continuation 2026-12-04 — AI findings become durable, source-linked study artifacts

### Implemented

- `web/src/engine/learningBridge.ts`: new pure bridge from AI output to existing learning objects. `createAiFindingNote` builds a bounded Markdown `StudyNote` from an AI answer, its question, provider/model provenance, and up to six retrieved source passages. The note links to the first evidence page (falling back to the current page) and carries book/chapter provenance so Notes, export, and Knowledge Universe work unchanged. Evidence and note text are capped (title 140, answer 6,000, content 20,000, excerpt 500 chars). When no passage was retrieved, the note says so explicitly instead of implying support. `createFlashcardsFromQuestions` converts generated/saved questions into SM-2-ready cards, includes options on the front, keeps the correct answer/explanation on the back, and skips duplicates both against existing cards and within the batch using stable hashed IDs.
- `web/src/components/AiAssistantPanel.tsx`, `web/src/App.tsx`: research and Tutor results now expose **Save finding to Notes**; Provider/model metadata is captured per result, and the saved note is written to the workspace plus queued with the existing `UPSERT_NOTE` sync path. Tutor transcripts offer **Save last explanation to Notes**. Generated questions expose **Create review cards**, written through `UPSERT_FLASHCARD`. User-visible status confirms how many cards were added or that matching cards already exist. The note/flashcard construction lives in the shared helper rather than being duplicated in components.
- `web/src/components/KnowledgeGapRadar.tsx`, `web/src/components/AnalyticsSection.tsx`, `web/src/App.tsx`: each gap now offers **Research sources**, which opens the AI Studio in Evidence Research mode with a bilingual prompt naming the gap topic/book (and explicitly asking what the sources do not establish). This connects diagnosis to source investigation without duplicating retrieval or recommendation logic.
- `web/src/App.tsx`: opening a cited source from the AI panel now closes the panel, clears pending Tutor/research seeds, switches to the Reader, and moves the selected book to the evidence page. Previously the parent only changed book/page while the modal stayed open, so evidence links appeared to do nothing.
- `web/src/components/AiAssistantPanel.tsx`: added `initialResearchPrompt` handling so seeded research opens on `MULTI_SOURCE_RESEARCH` scoped to the workspace, while Tutor seeds remain scoped to the selected book.
- `web/src/App.tsx`: Study Studio's reviewed AI practice-quiz questions now also offer **Create review cards**, writing through the same learning bridge and `UPSERT_FLASHCARD` path. The existing question-bank validation was extracted into `studioQuestionsValid`/`studioQuestionsAllSaved` so both actions share the same source-page, answer, and duplicate rules instead of drifting.
- `web/src/App.tsx`: submitted exams with missed questions now offer **Ask Tutor about mistakes** (a bounded prompt listing the missed questions and keys, opened in Socratic Tutor mode) and **Create cards from mistakes** (review cards via the same bridge). The previous inline missed-question filter was extracted into `missedExamQuestions` so retake, Tutor, and cards use identical evidence.
- `web/src/App.tsx`: dashboard now shows a **Recommended next step** card built from `adaptivePlan.priorities[0]` (topic, book, recorded attempts, measured accuracy) with a direct action. The existing Analytics handler was extracted into a single `runAdaptiveAction` path covering practice, source reading, flashcard review, Tutor, and evidence collection, so dashboard and analytics cannot drift. The action launches the existing targeted-practice flow and never treats reading as mastery evidence.
- `web/tests/learningBridge.test.ts`: regressions for source-linked note content and provenance, Arabic note structure, empty-input rejection, note size bounds, options on card fronts, duplicate suppression (existing and in-batch), unusable-question rejection, and stable card IDs.

### Verified

- `npm run typecheck`: passed.
- `npm test -- --reporter=dot`: 106 tests in 15 files passed.
- `npm run test:quality`: passed; citation supported precision 1.00 / recall 0.88 / unsupported-risk recall 1.00 (13 cases, one intentional paraphrase miss); conflict precision/recall/signal agreement 1.00 (16 cases). Author-labeled fixtures only.
- `npm run build`: passed; initial JS 441.48 kB (137.07 kB gzip), CSS 31.98 kB (7.61 kB gzip); deferred PDF parser 500.13 kB and worker 2,436.16 kB still warn.
- Browser smoke 4 (local Vite `127.0.0.1:5212`, seeded one-book workspace, stubbed `/api/chat`): Analytics Gap Radar **Research sources** opened Evidence Research with the prefilled bilingual prompt; the stubbed evidence answer showed `Save finding to Notes`; saving produced a note with `bookId=b1`, `linkedPage=1`, `[S1] Cell Biology · Ch.1 · p.1`, and provider `OLLAMA`, plus the status `Saved to Notes with source pages.` Opening the cited evidence closed the dialog and opened the Reader at p.1. The Notes tab showed the saved source-linked note.
- Browser smoke 5 (same workspace, stubbed exam-generator JSON): Targeted Exam Generator returned 2 questions; **Add Questions to Exam Bank (2)** and **Create review cards** appeared. Creating cards persisted 2 `fc_ai_*` cards with correct book/chapter, options on the front, answer plus explanation on the back, and status `Added 2 review card(s) linked to these questions.` The Flashcards tab then showed `2 due for review` and the first generated card. Console had no errors across both smokes; provider responses were stubbed, not live.
- Browser smoke 6 (local Vite `127.0.0.1:5213`, seeded workspace with two Mitochondria questions and recorded wrong answers): Dashboard rendered **Recommended next step** with `Mitochondria · Cell Biology`, `Evidence: 4 attempt(s) · 25% accuracy`, and **Start recommended practice**. Clicking it opened Exams with `Mitochondria — Targeted practice`, the two matching MCQ questions, and **Submit Exam**. Console had no errors.
- Browser smoke 7 (local Vite `127.0.0.1:5214`, seeded one-book workspace, stubbed `/api/chat` returning a valid practice-quiz artifact with [p:1]/[p:2] citations): AI Studio generated a quiz with two reviewed questions and showed **Create review cards** alongside **Add reviewed questions to bank**. Creating cards persisted 2 `fc_ai_*` cards with options on the front and answer/explanation on the back; console had no errors. Provider response was stubbed, not live.
- Browser smoke 8 (local Vite `127.0.0.1:5215`, seeded two-question MCQ exam): answered both questions incorrectly and submitted. After submission the UI showed **Retake Missed Questions**, **Ask Tutor about mistakes**, and **Create cards from mistakes**. Creating cards persisted 2 `fc_ai_*` cards from the missed questions. `Ask Tutor about mistakes` opened the AI panel in `Socratic Tutor` with the bilingual prompt prefilled from both missed questions and keys. Console had no errors.

### Not verified

- Real-provider (Ollama/Gemini) research, Tutor, and exam-generation quality; the smokes used stubbed HTTP responses.
- Cross-device sync of AI-created notes/cards (local `UPSERT_*` queue only; no Firestore emulator/account check).
- Real-world note--source entailment: the note records provenance and lexical review output; it does not prove the answer is true.

## Continuation 2026-12-03 — research integrity, gap radar, and Tutor toolkit

### Implemented

- `web/src/engine/researchEngine.ts`: `auditResearchCitations` now performs bounded claim-level lexical support checking in addition to ID validation. It splits the answer into citeable sentences, extracts content terms with the existing bilingual tokenizer, compares each claim with its cited excerpt(s), and returns `SUPPORTED`, `WEAK_SUPPORT`, `UNKNOWN_CITATION`, or `UNCITED` plus matched terms, coverage, and `unverifiedNumbers` (claim figures absent from every cited excerpt). A precise figure that the source does not contain downgrades the claim from supported to weak support. Number matching is canonicalized across ASCII/Arabic-Indic numerals so equivalent figures do not create false "missing number" warnings. The UI deliberately labels weak overlap as "needs verification", not "false", because paraphrase and inference cannot be proven by word overlap.
- `web/src/components/AiAssistantPanel.tsx`, `web/src/styles.css`: research responses now show counts for weak-support and uncited claims, an explicit caveat, and a bounded expandable review list (weak support, uncited, or unknown citation IDs) with shared terms and any figures absent from the cited passage. Unknown citation IDs are also reported with the affected claim count. Existing citation-ID warnings, source links, focus trap, and provider labeling are unchanged.
- `web/package.json`: added `npm run test:quality` (`vitest run tests/researchQuality.test.ts --reporter=verbose`) so the labeled citation/conflict metrics can be re-run without scanning the whole suite output.
- `docs/SYNC_READINESS.md`: design-only cross-device sync gate checklist (UID scope, schema/rules parity, bounded payloads, conflict policy, emulator/real-account verification). No Firebase rules, schemas, or sync behavior changed.
- `web/src/engine/evidenceConflicts.ts`: new offline Evidence Conflict Explorer triage. It compares only retrieved excerpts from different books, requires shared content terms, and flags `NEGATION`, `OPPOSING_TERMS`, or `DIFFERENT_VALUES` (same unit, different number) with source IDs, book titles, shared terms, bounded claims, and LOW/MODERATE confidence. Negation cues include English `not/no/never/without/lacks/unable/absent/neither/nor/none/fails to` and standalone Arabic particles; a Jaccard floor rejects loosely related sentence pairs so a negated claim is not paired with a neutral statement about the same subject. Results are candidate tensions for review; the engine never declares a source correct or wrong.
- `web/src/components/AiAssistantPanel.tsx`: adds a "Possible source conflicts" section with a caveat that definitions, dates, or scope may explain a difference, and opens either cited book page for inspection.
- `web/src/engine/knowledgeGapRadar.ts`, `web/src/components/KnowledgeGapRadar.tsx`, `web/src/components/AnalyticsSection.tsx`, `web/src/App.tsx`, `web/src/styles.css`: new Knowledge Gap Radar combines recorded learning evidence with local source coverage. It reports repeated mistakes, low measured accuracy, unattempted concepts, stale practice, and weak local source coverage, capped at 12 items. Weak retrieval is labeled "source coverage needs review" rather than learner weakness. Actions route to targeted practice, flashcards, source pages, or Tutor through existing flows.
- `web/src/types/sora.ts`, `web/src/ai/studyAssistant.ts`, `web/src/components/AiAssistantPanel.tsx`, `web/src/storage/offlineStore.ts`: Tutor now offers eight selectable modes: Socratic, step-by-step, examples/analogies, explain simply, exam preparation, misconception correction, compare concepts, and research assistance. Every mode changes the actual provider instruction.
- `web/src/types/sora.ts`, `web/src/storage/offlineStore.ts`, `web/src/App.tsx`, `web/src/components/AiAssistantPanel.tsx`: bounded Tutor conversations are now saved locally per book (or the general workspace), capped at 12 conversations, 40 turns per conversation, and 6,000 characters per turn. Persisted malformed roles/conversations are dropped; the UI reports local saving and offers an explicit "New conversation" clear action. Conversations are **not** added to Firestore sync.
- `web/tests/researchEngine.test.ts`, `web/tests/evidenceConflicts.test.ts`, `web/tests/knowledgeGapRadar.test.ts`, `web/tests/tutorEngine.test.ts`, `web/tests/soraWeb.test.ts`: added support/weak/uncited citation cases, a numeric-claim regression (source says "most participants", answer claims "92 percent" => `WEAK_SUPPORT` with `unverifiedNumbers`), conflict detection and non-detection/bounds, gap radar behavior/bounds, all eight Tutor instructions, and Tutor conversation persistence plus sanitizer bounds.
- `web/tests/fixtures/researchQualitySet.ts`, `web/tests/researchQuality.test.ts`: new author-labeled quality set with 13 citation cases (supported exact/variant/Arabic/Arabic-Indic numeral/multi-citation/numeric, weak, uncited, unknown, unverified figure, paraphrase miss, heading, no-claim) and 16 conflict cases (English/Arabic negation, privative and condition-scoped negation, opposing direction/causal terms, different values, same book, neutral overlap, negated-vs-neutral, different subjects, unit mismatch, low overlap, balanced review). The test computes citation support precision/recall/risk-recall and conflict precision/recall/signal accuracy and enforces regression floors. `npm run test:quality` runs the harness with verbose output.

### Measured offline research quality (author-labeled fixtures)

- Citation audit: supported precision **1.00**, supported recall **0.88**, unsupported-claim risk recall **1.00**. The single miss is a genuine paraphrase whose surface terms barely overlap, so it is flagged "needs verification" rather than supported. Labels are author-authored and small-sample, not an independent expert corpus.
- Conflict triage: precision **1.00**, recall **1.00**, signal agreement **1.00** across 16 labeled cases after adding the broader negation cues and the sentence-overlap floor. This is a regression fixture result, not evidence of real-world precision; real passages are longer, noisier, and often condition-scoped.
- Numeric audit: a claim figure absent from every cited excerpt (for example "92 percent" against "most participants") now yields `WEAK_SUPPORT` with the unverified number listed.

### Verified

- `npm run typecheck`: passed.
- `npm test -- --reporter=dot`: 106 tests in 15 files passed as of the latest continuation (98 tests in 14 files at the time of this section).
- `npm run build`: passed; initial JS 441.48 kB (137.07 kB gzip) as of the latest continuation (430.26 kB / 133.40 kB gzip at the time of this section), CSS 31.98 kB (7.61 kB gzip); deferred PDF parser 500.13 kB and worker 2,436.16 kB still warn.
- Browser smoke test 1 (local Vite, seeded local workspace with two related books, one fetch stub returning a synthetic Ollama-shaped answer): Analytics rendered the Knowledge Gap Radar with repeated-mistake, unattempted-concept, and weak-source-coverage items and their actions; the research panel rendered the conflicting-passage section with `Opposing negation`, both book titles, and the caveat; it showed `1 claim(s) need verification` and `1 claim(s) have no citation`, with a bounded review list. Opening the Socratic Tutor restored the saved two-turn local transcript; `New conversation` removed the transcript and persisted an empty conversation list. Console had no errors.
- Browser smoke test 2 (local Vite, seeded one-book workspace, stubbed answer "reduced symptoms in 92 percent of participants [S1]" against a source saying "most participants"): the research panel showed `1 claim(s) need verification: weak lexical overlap or unverified figures in their cited passages`; expanding the review list showed `VERIFY ... — shared terms: treatment, reduc, symptom, participant — figures not in cited passage: 92`. Console had no errors. Provider responses in both smoke tests were stubbed, not live.
- Browser smoke test 3 (local Vite `127.0.0.1:5211`, imported one-book workspace, stubbed `/api/chat` response containing `[S1]` and invented `[S99]`): Evidence Research showed `Unverified citation IDs in 1 claim(s): S99`, rendered `[unverified citation]` in the answer text, and the expanded review list showed `UNKNOWN CITATION` for the invented-citation claim. Provider was stubbed; browser console recorded one `ERR_CONNECTION_REFUSED` resource error for the unstubbed localhost Ollama probe (no local Ollama running), with no app/runtime exception.
- Not verified: live model entailment quality and real-world conflict precision/recall (fixture results above are author-labeled, not an independent expert corpus), and real-provider Tutor behavior. The citation and conflict engines are deterministic lexical triage, not fact checking.
- Web research for the competitive matrix was unavailable in this environment: `websearch` returned HTTP 402 and `webfetch` returned 404 for the NotebookLM, OpenAI Study Mode, Claude Learning Mode, Perplexity Pages, and Anki manual URLs. The matrix below is therefore an offline/known-pattern assessment, not a live-verified competitive audit.

### Offline competitive capability matrix (not live-verified)

| Capability | SŌRA current state | Known category pattern | Deliberate position |
| --- | --- | --- | --- |
| Grounded source chat | Local bilingual hybrid retrieval, evidence IDs, claim-level lexical support audit | Source-grounded assistants with inline citations | Deterministic offline core; no external retrieval service |
| Cross-source contradictions | Possible-conflict triage with negation/opposing/value signals and caveats | Emerging research tools surface conflicting claims | Review aid only; never auto-adjudicates truth |
| Study gap diagnosis | Gap Radar from attempts, accuracy, staleness, due cards, and local coverage | Study apps infer weak topics from activity | Uses recorded outcomes; reading is not mastery |
| Flashcards/spaced repetition | SM-2 queue, bounded history, UID-scoped cloud card sync | Mature SRS schedulers | Existing queue; no new paid dependency |
| Active tutoring | Eight explicit teaching modes plus saved local transcript | Conversational tutors with modes/memory | Learner-controlled modes; local transcript |
| Source-to-course/classroom | Source-guided/AI classroom, deterministic checks, promotion gate | AI slide/lesson builders | Human-reviewed promotion; no server runtime |
| Local-first/privacy | Offline workspace, no mandatory paid service, no secret persistence | Mostly cloud-first | Differentiator, with explicit untested limits |

The highest-value remaining differentiation is not another chat surface: it is trustworthy evidence review, learner-owned diagnosis, and offline resilience. The next engineering priorities remain source entailment evaluation, conflict precision measurement, and cross-device sync design after UID-scoped schema/rules review.

## Continuation 2026-12-03 — durable workspace failure handling

### Implemented

- `web/src/storage/offlineStore.ts`: clearing a UID's persistent workspace now always removes the legacy localStorage fallback copy, even when IndexedDB deletion fails. The IndexedDB error is still rethrown after the fallback copy is removed, so deleted study data cannot linger behind a broken or blocked IndexedDB.
- `web/src/storage/offlineStore.ts`: a failed or blocked IndexedDB open no longer poisons the cached database promise for the rest of the session; later saves retry the open and can use the durable store again.
- `web/src/storage/offlineStore.ts`: UID scope keys now encode punctuation injectively instead of collapsing every unsafe character to `_`. Distinct UIDs such as `user.name` and `user_name` can no longer share localStorage/IndexedDB records; existing alphanumeric and underscore keys are unchanged.
- `web/src/storage/offlineStore.ts`: `parseClassrooms` now preserves `learningObjectives` when reloading a saved classroom, trimming, deduplicating, bounding each objective to 240 characters and the list to five entries. Previously every save/load silently discarded the objectives.
- `web/tests/soraWeb.test.ts`: added a controllable IndexedDB mock and regressions for write failure fallback, simultaneous write failure, read-failure migration, failed-deletion cleanup, and retry after a transient open failure. A separate test locks punctuation-bearing UID isolation. The persisted-classroom test now also checks that learning objectives survive the reload.
- Removed temporary debug logging after reproducing the mock-handler ordering problem; the final tests contain no diagnostics.

### Verified

- `npm run typecheck`: passed.
- `npm test -- --reporter=dot`: 79 tests in 11 files passed.
- `npm run build`: passed; initial JS 407.40 kB (126.26 kB gzip), CSS 30.62 kB (7.42 kB gzip); deferred PDF parser 500.13 kB and worker 2,436.16 kB still warn.
- Not verified: real-browser IndexedDB quota exhaustion, `blocked`/`versionchange` events, and storage pressure behavior. The regressions use a deterministic mock rather than a browser database.

## Continuation 2026-12-02 — dependency audit and Windows packaging

### Implemented

- `windows/package.json` and `windows/package-lock.json`: added a root `tar` override at `8.0.5` for electron-builder 26.18.1's transitive `tar` dependency. The previous 7.5.24 tree was affected by multiple high-severity archive-extraction advisories. Both `app-builder-lib` and `node-gyp` now dedupe to `tar` 8.0.5, which requires Node.js 22 or newer.
- `scripts/owner-admin/package.json`, `package-lock.json` (new), and `README.md`: upgraded `firebase-admin` from `^13.5.0` to `^14.5.1` to clear moderate transitive advisories, and raised the documented Node.js requirement to 22 or newer. The claim script still uses the modular `firebase-admin/app` and `firebase-admin/auth` APIs.

### Verified

- `npm audit` in `web`: 0 vulnerabilities (86 dependencies).
- `npm audit` in `windows`: 0 vulnerabilities (280 dependencies) after the override.
- `npm audit` in `scripts/owner-admin`: 0 vulnerabilities (133 dependencies) after adding the lockfile and upgrade.
- `windows`: `npm run typecheck` passed; `npm test` passed 9/9 with `TEMP`/`TMP` inside the workspace.
- `windows`: NSIS and MSI packaging both exited successfully using `tar` 8.0.5 into temporary output directories. The NSIS installer was 146,664,330 bytes and the MSI 152,494,080 bytes. The prior MSI cleanup `EBUSY` did not recur. Both remain unsigned because no certificate is configured, and neither was installed or launch-tested.
- `scripts/owner-admin`: `node --check` passed, and `firebase-admin@14.5.1` exported the expected `applicationDefault`, `initializeApp`, and `getAuth` functions. No live service-account credentials were available, so an actual claim grant/revoke was not performed.
- Not verified: live owner-claim mutation against Firebase, installer execution/update/signing, and advisories published later. The existing `windows/release` artifacts were not overwritten.

## Continuation 2026-12-02 — PWA installability and offline verification

### Verified

- A separate headless Chrome instance against the production preview reported an `activated` service worker, `controller: true`, a manifest with no parse errors, and **`Page.getInstallabilityErrors` returned an empty list**. Chrome resolved the app ID, loaded a primary manifest icon, and the existing data-URL icons satisfied the local installability check.
- Offline testing used the real service worker and cache: after one controlled online load, the shell and hashed JS/CSS were cached. With browser network emulation set to offline, both a reload and a **cold navigation to a new URL** loaded the full app shell (`main` present, service worker controlling the page) with no console errors.
- `web/tests/staticAssets.test.ts` now also checks manifest installability fields (name, short name, `start_url`, standalone display, 192/512 icons, maskable purpose) and the service worker's shell cache, offline `/index.html` fallback, and secret-query bypass.
- `npm run typecheck`: passed. `npm test -- --reporter=dot`: 73 tests in 11 files passed at this checkpoint (79 after the later durable-workspace regressions). `npm run build`: passed with JS 406.97 kB / 126.15 kB gzip and CSS 30.62 kB / 7.42 kB gzip at this checkpoint (latest: 407.40 kB JS).
- Not verified: the real browser install prompt, installed-window behavior, deployed HTTPS origin behavior, and physical-device offline install/update.

## Continuation 2026-12-02 — accessibility and SEO hardening

### Implemented

- `web/src/styles.css`: added `--primary-fill` (button fill with >=4.5:1 white text), `--primary-ink` (readable small purple text), and `--badge-ink`; darkened light-theme `--muted`/`--success` and lightened dark `--danger` to clear borderline contrast. `.btn.secondary` now uses theme text instead of always-white text. The fixed dark Knowledge Universe hero now forces light text instead of inheriting light-theme ink. The owner search input now restores the shared `:focus-visible` ring instead of suppressing focus with `outline: 0`.
- `web/src/App.tsx`: the loaded workspace is wrapped in a single `<main>` landmark (loading state already had one); added screen-reader-only `<h2>` tab titles for Dashboard, Reader, and Security; normalized skipped heading levels in Reader/Exams; associated visible labels with Library/AI-routing inputs and added bilingual `aria-label`s to placeholder-only inputs in Reader, Flashcards, Notes, and the focus-session form.
- `web/src/components/KnowledgeUniverse.tsx`: page title changed from a second `<h1>` to `<h2>` so the document has one main heading.
- `web/src/components/AnalyticsSection.tsx`, `ExportPreviewModal.tsx`, `AiAssistantPanel.tsx`: associated all form labels with their controls, added names to otherwise unnamed selects (including conditionally rendered chapter/summary selectors), and named the export dialog close button. The export dialog now traps Tab/Shift+Tab, closes on Escape, focuses its first control, and restores focus to the opener.
- `web/public/robots.txt` (new): a valid `User-agent: *` / `Allow: /` file replaces the SPA HTML fallback that Lighthouse flagged as malformed. `web/tests/staticAssets.test.ts` (new) locks robots.txt validity, document language, and meta description; `web/src/vite-env.d.ts` plus Vite `?raw` imports keep the test dependency-free and typecheck-clean.

### Verification

- `npm run typecheck`: passed.
- `npm test -- --reporter=dot`: 71 tests in 11 files passed at this checkpoint (now 73 after the two PWA regressions above).
- `npm run build`: passed. Initial JS 406.97 kB (126.15 kB gzip), CSS 30.62 kB (7.42 kB gzip); PDF parser 500.13 kB and PDF worker 2,436.16 kB remain deferred and still trigger the Vite chunk-size warning.
- Browser: after clearing service-worker registrations and caches, Lighthouse scored **100 accessibility, 100 best practices, and 100 SEO on all 11 tabs in English dark, English light, and Arabic RTL dark** (33 audits), plus **100/100/100 on the export-preview and AI-assistant dialogs in both English and Arabic** (4 audits). A separate in-page DOM audit found zero contrast failures, zero heading-level skips, one `<main>` and one `<h1>` per tab, and zero unnamed form controls across all tabs in both themes. Gradient-backed hero text was excluded from the scripted contrast calculation and checked by forced text-color rules instead.
- Responsive: emulated 320 px, 390 px, and 768 px viewports across all 11 tabs in English, and 320 px/390 px across all 11 tabs in Arabic RTL. No horizontal overflow or element outside the viewport was found at any tab/viewport combination.
- Keyboard: verified a visible 2 px focus ring on the previously suppressed owner-search control, export-dialog focus on open, Tab wrap from the last to first control, Escape close, and focus restoration to the opener.
- This is scoped automated/browser UI verification, not full screen-reader, physical-device, or live-provider QA.

### Unchanged decisions and blockers

- `attemptHistory` and Study Studio artifacts remain local-only; no Firestore schema or rules were changed. No secrets, credentials, or Firebase configuration were exposed or modified.
- Still unverified: Android build/tests, live Firebase/Firestore behavior, live Ollama/Gemini output quality, Windows installer execution/signing, physical-device install prompt/offline update, and deployed-HTTPS PWA behavior. Local production-preview installability and offline navigation are now verified above; dependency audits were refreshed successfully in the latest dependency section. Git state is unchanged (see below); nothing was committed, pushed, published, or deployed.

## Continuation 2026-12-01 - browser verification, reviewed quiz promotion, held-out retrieval evaluation

### Implemented in this continuation

- `web/src/engine/classroomEngine.ts`, `web/src/components/InteractiveClassroom.tsx`, `web/src/App.tsx`, `web/src/styles.css`, `web/tests/classroomEngine.test.ts`: generated source checks can now be promoted into the reviewed local question bank only after an explicit confirmation. Validation rejects wrong books/pages, duplicate IDs, ungradable types, empty keys, and MCQs whose key is absent from the options; promoted items start with zero attempts and an empty bounded history so analytics never treats them as practiced.
- `web/tests/retrievalEvaluation.test.ts`: added a hand-labeled held-out English book (6 queries) and Arabic book (5 queries) with unseen vocabulary, reordered phrases, plural/definite variants, and spelling forms. Hybrid retrieval matched or exceeded plain BM25 on both held-out sets and returned a relevant page in the top three for every query. This remains an offline regression guard, not a user study.
- `web/index.html`: removed an invalid CSP `connect-src` IPv6 source (`http://[::1]:*`) that Chromium logged as ignored. Browser reload now produces no CSP error; existing `localhost` and `127.0.0.1` loopback sources remain.

### Browser smoke test performed

- A local Vite dev server was opened in the in-app browser with a small imported textbook. Verified: classroom generation from source text, up to four alternating source checks, correct/incorrect local grading, next-check navigation, source-derived quiz promotion with a confirmation dialog, classroom Markdown export and downloaded file contents, Arabic RTL classroom rendering and reflection-to-note save, Knowledge Universe note excerpt opening/focusing the saved note, Adaptive Coach Arabic rendering and English/Arabic priority actions to Exams/Flashcards, Study Studio source artifact create/edit/update/open/download/delete with downloaded Markdown contents, and Reader Q&A hybrid retrieval showing `Matched Passages (1)` plus an evidence-limited fallback when no AI provider was configured.
- Browser console had no CSP error after the fix. An Ollama/Gemini connection or configuration error is expected in this environment because no live provider was configured; no live provider output quality was inferred.

### Verification

- `npm run typecheck`: passed.
- `npm test -- --reporter=dot`: 69 tests in 10 files passed (up from 66/10).
- `npm run build`: passed. Initial JS 404.63 kB (125.51 kB gzip), CSS 30.06 kB (7.30 kB gzip); PDF parser 500.13 kB and PDF worker 2,436.16 kB remain deferred, and Vite still warns about the PDF chunk size.

### Decisions and remaining blockers

- `attemptHistory` remains web-local. The Android `QuestionItem` model uses `@IgnoreExtraProperties`, so an unknown field would not break deserialization, but its `toCreateMap()` would drop it on Android writes. No sync schema/rules change was made; cross-platform history should be designed deliberately before syncing.
- Study Studio artifacts and classroom progress remain local-only; Firestore sync needs a safe UID-scoped schema, rules, and conflict behavior first.
- Still unverified: live Ollama/Gemini output quality, live Firebase/Firestore behavior, Android build/tests, installer execution, and physical-device/deployed-origin PWA install/update. Local production-preview PWA installability/offline navigation is recorded in the 2026-12-02 PWA section above; dependency audits and packaging were refreshed in the latest dependency section.

### Resume here

1. Decide whether bounded attempt history should remain web-local or become an explicit versioned sync field after Android compatibility review.
2. Add Firestore sync for saved Study Studio artifacts and classroom progress only after defining UID-scoped rules/schema and conflict behavior.
3. Evaluate live provider output against a curated source-citation set before changing retrieval or generation prompts.
4. Re-run browser checks after any UI change; the flows listed above now have a smoke-test baseline, not exhaustive visual/accessibility coverage.

## Continuation 2026-11-30 - adaptive evidence, hybrid retrieval, classroom/Universe/Studio

### Implemented

- `web/src/engine/adaptiveLearning.ts` and `web/src/components/AdaptiveCoach.tsx`: an evidence-bounded adaptive plan derived only from saved question counters/timestamps, a bounded newest-first attempt history (max 20 per question), and due-flashcard dates. It withholds mastery percentages until at least 2 distinct questions and 4 attempts exist (high confidence at 4/8), explains every recommendation (unresolved mistakes, low accuracy, recent decline, staleness, unattempted questions, due cards, limited evidence), and suggests EASY/MEDIUM/HARD without silently treating reading cursor or a single lucky answer as mastery. Integrated into `AnalyticsSection.tsx` and `App.tsx`; adaptive practice passes the recommended difficulty into `selectQuestionsForTopicPractice` as a tie-breaker without overriding urgency. Legacy attempts with no timestamp are reported as `MISSING_TIMESTAMPS` instead of being dated today; malformed future/invalid history entries are ignored.
- `web/src/engine/semanticRetrieval.ts`: offline hybrid retrieval with bilingual light stemming, character-trigram spelling/morphology variants, local pseudo-relevance expansion, phrase and query-coverage bonuses, and a guaranteed lexical fallback. Expansion terms come only from the strongest local passages and are surfaced with the passage. Integrated into reader Q&A, whole-library research evidence, and Tutor source context. This is not an embedding model and does not translate between languages.
- `web/tests/retrievalEvaluation.test.ts`: fixed offline bilingual evaluation set (6 English + 4 Arabic queries with hand-checked relevant pages) measuring MRR@3 and P@1 for plain BM25 versus the hybrid ranker. It lives only in tests, so no evaluation data is shipped in the app bundle. Hybrid reaches MRR/P@1 1.00 on both sets; BM25 reaches 0.83 English and 0.75 Arabic, missing plural/definite-form variants.
- `web/src/types/sora.ts`, `web/src/engine/classroomEngine.ts`, `web/src/components/InteractiveClassroom.tsx`: optional lesson `learningObjectives`. Source-guided lessons derive aims only from existing chapter-summary sentences; AI lessons request, sanitize, dedupe, and bound 1-4 objectives, and the UI labels AI objectives for source verification. Lessons now offer up to three locally gradable checkpoints from saved questions on cited pages, ordered by unresolved mistakes, then unseen items, then lower accuracy, with progress and next-check navigation. When no saved question matches, a deterministic source quiz sequence is built from cited page sentences: up to four alternating fill-in-the-blank and multiple-choice checks whose keys are exact words from the sentence and whose distractors are other words from the same cited page. These are not AI-generated and introduce no outside claims; they are not written into the question bank automatically, but the 2026-12-01 continuation adds explicit user-controlled promotion into the reviewed local bank. A whole classroom can be downloaded as Markdown including objectives, source pages, reflections, and saved or source-derived checks.
- `web/src/types/sora.ts`, `web/src/engine/textbookEngine.ts`, `web/src/storage/offlineStore.ts`: question attempts now append to a bounded newest-first `attemptHistory` (20 entries) with invalid timestamps rejected; historical counters remain the source of totals, and malformed persisted entries are dropped on load.
- `web/src/engine/knowledgeGraph.ts`, `web/src/components/KnowledgeUniverse.tsx`: provenance for every graph excerpt (book page vs saved note, with note title/ID) plus per-term book/note counts. Note excerpts are no longer presented as clickable book pages; the linked page is offered separately, and saved-note excerpts now open and focus the corresponding note in the Notes tab.
- `web/src/types/sora.ts`, `web/src/storage/offlineStore.ts`, `web/src/App.tsx`: Study Studio materials can now be saved to a bounded local `studyArtifacts` collection (40 max, 24k chars each, clamped page IDs), reopened, edited in place, deleted, or downloaded. Saved material is local-only and is included in non-secret JSON export; it is not synced to Firestore.

### Verification

- `npm run typecheck`: passed.
- `npm test`: 66 tests in 10 files passed at that point (now 69/10 after the 2026-12-01 continuation). New coverage then: 8 adaptive-plan cases, 7 semantic-retrieval cases, 2 fixed bilingual retrieval-evaluation cases, 2 classroom-objective cases, 1 multiple-checkpoint case, 1 classroom-export case, 1 source-cloze case, 1 source-quiz-sequence case, 1 Knowledge Universe provenance case, 1 Study Studio persistence case, 1 attempt-history bound case, and 1 attempt-history load-sanitization case.
- `npm run build`: passed at that point. Initial JS was 402.43 kB (124.89 kB gzip), CSS 29.87 kB (7.25 kB gzip); PDF parser 500.13 kB and PDF worker 2,436.16 kB remain deferred; Vite still warns about the PDF chunk size. Latest sizes are in the 2026-12-02 accessibility section above.

### Git state and blockers

- Branch `codex/full-sora-development-2026-11-29`; HEAD still `2f03af7e87085ffd83974c26a2f5fb20ba0fd032` (read from `.git/HEAD` and the branch ref). Nothing was committed, pushed, published, or deployed.
- This environment has no `git` executable (`where.exe git` fails), so `git status`/`git diff` could not be run. The worktree contains uncommitted changes and must not be reset or cleaned.
- At that point browser interaction was unverified; the 2026-12-01 section records the completed smoke test. Still not verified: live Ollama/Gemini output quality, Firestore sync of Study Studio/classroom progress, Android build, and Windows installer execution. Dependency audits were later refreshed successfully in the 2026-12-02 dependency section.

### Resume here

1. Adaptive coach Arabic layout and priority actions were browser-checked in the 2026-12-01 continuation; still add attempted-question scenarios for measured accuracy/recent decline if needed.
2. Decide whether the bounded attempt history should sync as part of question payloads; Android tolerates unknown fields but would drop `attemptHistory` on its own writes, so keep it web-local until a versioned field is designed.
3. Add Firestore sync for saved Study Studio artifacts only after defining UID-scoped rules/schema; keep local-only behavior if that is not safe.
4. The fixed retrieval evaluation now includes held-out English/Arabic books, and generated source quizzes now have explicit user-controlled bank promotion; the current resume list is at the top of this file.

## Working copy and source history

- The opened extracted folder had no `.git` metadata. To preserve history safely, the public repository `senju-isthebest/S-RA` was cloned into `.sora-git-worktree`; the original extracted folder was left untouched.
- Branch: `codex/full-sora-development-2026-11-29`.
- Base/current commit: `2f03af7e87085ffd83974c26a2f5fb20ba0fd032` (`Redesign SŌRA Owner Dashboard`). A commit was attempted but Git requires a configured `user.name` and `user.email`; no identity was guessed. Changes remain uncommitted and nothing has been pushed.

## Phase 1 — reliability, privacy, and repository recovery

### Changes

- `app/src/main/java/com/example/core/AuthHelper.kt`: use a runtime lookup for the Google Services generated `default_web_client_id`, so builds without Firebase configuration can compile and show the existing configuration error; configured builds still use the generated value.
- `app/src/main/java/com/example/core/FirestoreErrorHandler.kt`: remove email, UID, provider, and tenant values from Logcat. Preserve Firebase code and operation, with UID-redacted document paths to aid future 403 diagnosis.
- `web/src/components/OwnerDashboard.tsx`: identify dashboard values as profile snapshots refreshed on demand rather than live activity telemetry.
- `README.md`: remove the unsupported claim that all roadmap tasks are complete and inventory implemented areas without implying production verification.

## Phase 2 — local research and knowledge exploration

### Implemented

- `web/src/engine/researchEngine.ts`: bounded bilingual BM25 retrieval across the library, stable source IDs, page-diverse evidence selection, context budgeting, and citation-ID auditing.
- `web/src/ai/studyAssistant.ts`: multi-source research action. It uses retrieved evidence, prompts for cited synthesis, and strips citations that reference unknown IDs. When no evidence is retrieved, it returns a local evidence-limited fallback instead of inventing an answer.
- `web/src/components/AiAssistantPanel.tsx`: whole-library research scope, evidence cards, citation warnings, and source navigation.
- `web/src/engine/knowledgeGraph.ts` and `web/src/components/KnowledgeUniverse.tsx`: bounded, local term co-occurrence map across document pages and notes, with evidence snippets, search, and navigation to source pages. Relationships are explicitly presented as co-occurrence; they are not claims of causation or verified semantic relations.
- `web/src/App.tsx`, `web/src/i18n/translations.ts`, `web/src/styles.css`: navigation integration, English/Arabic labels, responsive presentation, and source jumps.
- Tests in `web/tests/researchEngine.test.ts` and `web/tests/knowledgeGraph.test.ts` cover cross-document retrieval, irrelevant/empty matches, context/citation bounds, co-occurrence evidence, and graph bounds.

## Phase 3 — performance, dependencies, and Windows distribution

- `web/src/engine/textbookEngine.ts`: precompute document frequencies for BM25 rather than repeatedly scanning all chunks for each query term.
- `web/src/engine/pdfExtractor.ts`: lazy-load PDF.js only when PDF parsing is needed.
- `web/package.json` and lockfile: upgraded Vite to 8.4.0 and Vitest to 5.1.2 (with the matching React plugin). The latest registry-connected `npm audit` reports zero vulnerabilities.
- `windows/package.json` and lockfile: upgraded Electron to 45.5.0 and electron-builder to 26.18.1, and pinned vulnerable/incompatible MSI tool transitive dependencies through targeted overrides. The latest audit adds a root `tar` 8.0.5 override and reports zero vulnerabilities. One optional install script (`electron-winstaller`) was blocked during install; the configured NSIS/MSI targets do not use it.
- `windows/assets/sora.ico`, `windows/electron-builder.yml`: add the Windows application icon and use ASCII installer metadata for WiX compatibility; the in-app brand remains SŌRA.
- Generated review artifacts (ignored by Git): the earlier `windows/release` NSIS and MSI outputs were not overwritten. The latest validation rebuilt both targets into temporary output directories: NSIS 146,664,330 bytes and MSI 152,494,080 bytes, both exiting successfully; the prior MSI cleanup `EBUSY` did not recur. Neither installer was installed or launch-smoke-tested; signing was skipped because no certificate is configured.
- Lazy PDF loading reduced the web initial JS bundle from the earlier 814.20 kB minified build to 315.27 kB (98.37 kB gzip); PDF parser is a separate 500.13 kB chunk (152.65 kB gzip). Vite still warns about that deferred chunk’s size. The PDF worker asset is 2,436.16 kB.

## Phase 4 — adaptive learning and flashcard continuity

- `web/src/engine/textbookEngine.ts`: added a deterministic review queue ordered by due time with optional due-only and book filtering.
- `web/src/App.tsx`, `web/src/i18n/translations.ts`: added due-only/all-card controls in English and Arabic. Due-only mode always shows the most overdue card, avoiding skipped cards as the queue shrinks. The review flow records `MEDIUM` (aligned to the Android and Firestore values) rather than the legacy `GOOD` label.
- `web/src/types/sora.ts`, `web/src/sync/firebaseBridge.ts`, `web/src/storage/offlineStore.ts`: added per-user flashcard upload/pull through the existing retry queue; repeated pending updates coalesce by card ID. Card creation, imported starter cards, and review ratings enqueue changes. Pull merges newer reviews by their persisted review timestamp. Book deletion also removes its cloud flashcards. Payloads are clamped to the existing Firestore schema; security rules were not changed.
- `web/src/ai/studyAssistant.ts`, `web/src/components/AiAssistantPanel.tsx`, `web/src/styles.css`: added Socratic Tutor mode with a short, in-memory conversation context, one question at a time, feedback that responds to the learner’s last answer, and bilingual controls. The tutor transcript is not persisted or synchronized.
- Tests: `web/tests/soraWeb.test.ts` verifies due queue ordering, schedule movement, UID-scoped flashcard Firestore writes/pulls, rating normalization, and queue coalescing. `web/tests/tutorEngine.test.ts` verifies that the tutor prompt includes prior turns and book content.

## Phase 5 — analytics accuracy

- `web/src/engine/analyticsEngine.ts`: stopped counting the default/current page cursor as a learning signal in the overall mastery-style progress score. Renamed the page metric to reader position and removed “pages read/completion” claims because the app does not currently track completed pages.
- `web/src/components/AnalyticsSection.tsx`, `web/src/engine/pdfExporter.ts`, `web/src/i18n/translations.ts`: label the value as saved reader position and show cursor totals by subject, rather than presenting them as completed reading.
- `web/tests/learningAnalytics.test.ts`: checks that a new one-page book reports its cursor but zero overall learning progress and no verified activity timeline.

## Phase 6 — AI workspace accessibility

- `web/src/components/AiAssistantPanel.tsx`: added dialog labeling, initial focus, keyboard focus containment, Escape dismissal with request cancellation, and focus restoration to the element that opened the dialog. Socratic transcript content is cleared when the dialog closes.

## Phase 7 — durable web workspace storage

- `web/src/storage/offlineStore.ts`: added an IndexedDB workspace object store with per-UID records, ordered writes, migration from the previous localStorage workspace, API-key stripping, and a localStorage fallback when IndexedDB is unavailable. Small auth and sync queue records remain in their existing storage.
- `web/src/App.tsx`: hydrates the active account workspace before showing or saving it; uses persistent storage for sign-in, sign-out, ongoing changes, local clear, and account deletion. Account deletion removes its IndexedDB record. Save/load errors are surfaced in the app banner.
- `web/tests/soraWeb.test.ts`: checks persistent storage, migration from legacy localStorage, secret stripping, and fallback behavior. The 2026-12-02 durable-workspace continuation adds mocked read/write/delete failure regressions, including removal of the localStorage copy when IndexedDB deletion fails. Real-browser IndexedDB quota, blocked, and versionchange behavior remains untested.

## Phase 8 — complete large-book page sync

- `web/src/App.tsx`: queue page ranges of at most 200 items rather than only the first 200 pages or copying page text into localStorage queue records. The sync worker resolves each range from the active UID’s persisted workspace.
- `web/src/storage/offlineStore.ts`: coalesce updates to the same page range without dropping other ranges for that book.
- `web/src/sync/firebaseBridge.ts`: batch up to 200 Firestore page document creates into a commit. If a page already exists, fall back to the existing rules-compatible update path to preserve immutable `createdAt`. Range validation prevents oversized or missing workspace slices from being reported as synced.
- Tests cover range coalescing and a batch for pages 201–205. Live Firestore and deployed rules remain unverified.

## Phase 9 — actionable learning recommendations

- `web/src/components/AnalyticsSection.tsx` and `web/src/App.tsx`: due-card recommendations open the due-only flashcard queue, and weak-topic recommendations open the source book associated with the weakest measured topic. These actions use existing study data and do not invent mastery values.
- Web typecheck, all 21 tests, and the production build passed after this change.

## Phase 10 — source-based Study Studio

- `web/src/engine/studyStudio.ts`: creates editable chapter study guides, question banks, and flashcard sheets from the selected book’s stored text and saved items. Artifacts are filtered by book, with source page references for text and questions.
- `web/src/App.tsx`, `web/src/i18n/translations.ts`: replace the calculator-only toolbox with a bilingual Study Studio that previews/edits output, saves it as a synced note, and downloads Markdown. The existing safe calculator remains available in the same workspace.
- `web/tests/studyStudio.test.ts`: checks source references and book filtering. Web verification now passes 23 tests across 6 files.

## Phase 11 — persistent theme and shared accessibility

- `web/src/types/sora.ts`, `web/src/storage/offlineStore.ts`, `web/src/sync/firebaseBridge.ts`, `web/src/App.tsx`: add a persisted light/dark setting with a language-aware toggle and UID-scoped Firestore preference synchronization/merge.
- `web/src/styles.css`: add light color tokens, visible keyboard focus styles, and reduced-motion handling. Existing dark styling remains the default.
- `web/tests/soraWeb.test.ts`: checks theme persistence through the workspace storage path.

## Phase 12 — OpenMAIC research and native interactive classroom

### OpenMAIC investigation and decision

- Reviewed the current [OpenMAIC repository](https://github.com/THU-MAIC/OpenMAIC), root `README.md`, `package.json`, `SECURITY.md`, root `LICENSE`, `packages/@openmaic/generation/README.md`, `packages/@openmaic/dsl/README.md`, `lib/agent-runtime/lifecycle.ts`, `lib/agent-runtime/stage-writer-tools.ts`, and the `packages/@openmaic/generation/src` tree. Its current root package reports v1.5.0, Node >=22.19, pnpm workspace packaging, Next.js/React server app, a two-stage outline→scene generation pipeline, provider-neutral `AICallFn`, typed/versioned DSL with validators and migrations, durable agent sessions and named SSE lifecycle events, playback/action engines, source/document import, and Postgres persistence with optional S3.
- Read OpenMAIC's security assumptions: default `ACCESS_CODE` is unset, so middleware does not require a credential; its anonymous cookie identifies but does not authenticate a user; the optional sandbox can incur provider charges; and self-hosted operators must configure account-backed identity for real users. Its own security policy says a shared access code is not per-user separation. The OpenMAIC website returned HTTP 502 and a shallow clone attempt failed because GitHub DNS was unavailable; repository web pages and raw source files were used instead of a local checkout.
- Root license is MIT, but repository-wide redistribution has package exceptions including `packages/mathml2omml` (LGPL-3.0-or-later). No OpenMAIC source, package, assets, or license-covered implementation was copied into SŌRA.
- Decision: no direct dependency or hosted integration. Its server runtime, PostgreSQL, Node 22.19+, large workspace package graph, and shared/anonymous deployment model do not fit SŌRA's current browser-first, UID-scoped workspace/Firebase architecture. Revisit SDK integration only behind a properly authenticated SŌRA-owned service with a clear deployment and cost plan.

### Implemented native classroom

- `web/src/engine/classroomEngine.ts`: generates up to eight structured lessons through SŌRA's existing Ollama/Gemini router, bounds source context, validates JSON fields and page IDs, and falls back to an honest source-guided sequence if provider output is unavailable or invalid. Model output is explicitly marked and accompanied by its actual source passage; UI asks learners to verify claims rather than asserting entailment.
- `web/src/components/InteractiveClassroom.tsx`, `web/src/App.tsx`, `web/src/i18n/translations.ts`, `web/src/styles.css`: add a responsive English/Arabic classroom workspace with saved lessons, previous/next navigation, actual-source excerpts and reader jumps, hints, self-checks, review progress, and a path into Socratic Tutor. Learner reflections save as ordinary source-linked notes and use the existing sync queue.
- `web/src/types/sora.ts`, `web/src/storage/offlineStore.ts`: add bounded, validated local classroom persistence under each UID. Classroom plans and progress are currently local to this web account/device and are not uploaded to Firestore; notes created from reflections continue to use normal note sync.
- `web/tests/classroomEngine.test.ts`: covers offline source-guided classroom creation, valid and invalid citations, malformed model output fallback, and a mocked local Ollama generation path. This does not test live model quality or browser UI behavior.

### Phase 13 — classroom practice loop

- `web/src/engine/classroomEngine.ts` and `web/src/components/InteractiveClassroom.tsx`: lessons now show a saved multiple-choice, true/false, or fill-in question only when its page is among the lesson's cited source pages. Answers are checked offline against the existing answer key; the UI shows the saved explanation/key and labels the check as local.
- `web/src/App.tsx`: a submitted checkpoint increments the existing attempt/correct/incorrect counters so learning analytics can use real answers. This is not AI grading or generated question content.
- `web/tests/classroomEngine.test.ts`: tests source-page/book filtering and excludes open-response question types.

### Phase 14 — timestamped practice analytics

- `web/src/types/sora.ts`, `web/src/engine/textbookEngine.ts`, and `web/src/App.tsx`: question practice now stores an optional last-attempt timestamp. Correct retries mark a previously missed question resolved; wrong answers keep it unresolved. Exam submissions and classroom checkpoints both update this state.
- `web/src/engine/analyticsEngine.ts` and `web/src/components/AnalyticsSection.tsx`: daily and weekly activity show how many distinct questions were practiced, based only on valid saved timestamps. Legacy attempt counters without timestamps remain available for accuracy/weak-topic calculations but are not assigned to recent dates. Future timestamps are ignored.
- Tests cover mistake resolution and timestamp boundaries.

### Phase 15 — provider-backed AI Study Studio

- `web/src/engine/studyStudio.ts`: adds editable AI-generated practice quizzes, glossaries, lesson plans, and comparison tables through the existing provider router. Source context is bounded; inline `[p:N]` citations and declared page IDs must resolve to actual imported pages, otherwise generation is rejected.
- `web/src/App.tsx`: adds bilingual generation, regeneration, provider/privacy feedback, editable preview, save-to-Notes, and Markdown download. Failed generation preserves the existing artifact. AI drafts are clearly labeled for source review; local source-only materials remain available.
- `web/tests/studyStudio.test.ts`: tests valid/invalid citations and mocked local-provider generation. This does not establish live model accuracy or browser interaction quality.

### Phase 16 — reusable reviewed AI quiz questions

- `web/src/engine/studyStudio.ts`: quiz generation now requires 1–12 typed MCQ, true/false, or short-answer items. Validation checks question type, difficulty, page provenance, non-empty keys, MCQ key/options consistency, and true/false answer variants; invalid quiz structures are rejected.
- `web/src/App.tsx`, `web/src/styles.css`: generated questions appear in a review editor for prompt, answer, options, and explanation. The user must explicitly add reviewed questions to the existing local question bank; invalid/incomplete questions cannot be added, and already-added IDs are not duplicated. Added questions then feed existing exam practice and learning analytics.
- `web/tests/studyStudio.test.ts`: tests a mocked local generation path plus rejection for unsupported types, unsupported pages, and answer-key mismatch.

### Phase 17 — actionable weak-topic practice and answer integrity

- `web/src/engine/analyticsEngine.ts`, `web/src/components/AnalyticsSection.tsx`, and `web/src/App.tsx`: weak-topic recommendations now start a targeted exam from matching saved questions, prioritizing unresolved mistakes, then unseen items, then other low-accuracy questions. If no matching questions remain, the action opens the related source chapter.
- `web/src/engine/textbookEngine.ts` and `web/src/App.tsx`: unanswered exam items no longer increment question attempt/incorrect counters or overwrite last-practice time/mistake state. Actual answered responses continue updating the real metrics.
- Tests check topic/book scoping, priority ordering, and unanswered response behavior.

### Phase 18 — learner-selected tutoring approach

- `web/src/ai/studyAssistant.ts` and `web/src/components/AiAssistantPanel.tsx`: Tutor now offers Socratic questions, step-by-step teaching, or examples/analogies first. The selected approach changes provider instructions; no learner profile or tracking is inferred.
- `web/tests/tutorEngine.test.ts`: checks all approach instructions and verifies that selected step-by-step guidance reaches the actual provider request.

### Phase 19 — local, account-scoped Tutor preference

- `web/src/types/sora.ts`, `web/src/storage/offlineStore.ts`, `web/src/App.tsx`, and `web/src/components/AiAssistantPanel.tsx`: persist the learner-selected teaching approach in the existing per-UID local workspace. Legacy workspaces default to Socratic. The setting is deliberately not uploaded to Firestore and does not add behavioral telemetry.
- `web/tests/soraWeb.test.ts`: checks custom preference round-trip and legacy default behavior.

### Phase 20 — recoverable lazy PDF loading

- `web/src/engine/pdfExtractor.ts`: the lazy PDF.js loader now clears a failed import promise so a later user retry can recover, while concurrent successful requests still share one loaded module.
- `web/tests/soraWeb.test.ts`: verifies rejection recovery, retry, and successful-load caching.

### Phase 21 — sync queue in-flight edit protection

- `web/src/storage/offlineStore.ts`: queue flush now reconciles completed/failed operations by ID against the live queue after network awaits. If a newer coalesced edit replaced an in-flight operation, that new operation survives; failures from the superseded operation are not dead-lettered. New operations arriving during a successful flush remain queued and correctly report `OFFLINE_QUEUED`.
- `web/tests/soraWeb.test.ts`: reproduces both success and failure races with a newer book edit enqueued while the older Firestore operation is in flight.

## Verification performed

- Web in `web/` at that stage: `npm run typecheck` passed; `npm test` passed 39/39 across 7 files; `npm run build` passed. Initial JS was 368.63 kB (114.57 kB gzip). The deferred PDF chunk warning and 500.13 kB PDF parser remain. Latest results are in the 2026-12-02 dependency and accessibility sections above.
- Windows in `windows/`: `npm run typecheck` passed; `npm test` passed 9/9 when `TEMP`/`TMP` pointed inside the permitted workspace. The default restricted temp directory caused two atomic-rename failures; rerunning in the workspace passed. Tests include bilingual key parity, UID isolation/encrypted local vault behavior, Electron navigation/IPC security flags, PDF extraction, bilingual BM25, exam evaluation, Firebase fail-closed/auth and sync request paths, conflict/retry/SSRF/privacy handling. The latest run repeated the typecheck and 9/9 result.
- Windows packaging: the latest NSIS and MSI runs both exited successfully into temporary output directories with the `tar` 8.0.5 override. The earlier MSI cleanup `EBUSY` did not recur. Neither installer was installed or launch-tested.
- Android and Firestore Emulator checks could not run because Java and a Gradle wrapper/executable were not available. No `google-services.json` or live Firebase credentials were present. The `default_web_client_id` change is not Android-compiled here.
- No live Firebase request was made. The reported Firestore HTTP 403 remains unverified against deployed rules, project/database configuration, and App Check.
- The latest registry-connected audits report zero vulnerabilities for `web`, `windows`, and `scripts/owner-admin`. The owner-admin package now has a lockfile for reproducible audits.

## Feature status

- **Fully implemented and tested:** bounded local cross-document retrieval, citation-ID auditing, and deterministic claim-level lexical support review; possible cross-source conflict triage with explicit uncertainty; Knowledge Gap Radar over recorded outcomes and local source coverage; local co-occurrence Knowledge Universe; due-only spaced repetition queue; flashcard per-user cloud upload/pull and review-state reconciliation (mocked REST); bounded large-book page range batching logic (mocked REST); eight-mode Tutor with bounded local per-book conversation persistence; corrected reader-position analytics; web typecheck/tests/build; desktop typecheck/tests; NSIS and MSI package creation; zero-vulnerability Web, Windows, and owner-admin dependency audits.
- **Implemented but not fully tested:** IndexedDB-backed web workspace persistence and account scoping (Node covered migration/fallback; real browser IndexedDB needs browser testing); AI workspace keyboard focus behavior (typechecked/build-tested); light theme palette and Firebase preference sync (local persistence tested; browser visual and live cloud behavior unverified); classroom UI, local persistence, reflection-note creation, saved-question checkpoints, deterministic source quiz sequences, and explicit bank promotion (unit tests + typecheck/build; scoped browser smoke test in 2026-12-01; no live provider; classrooms do not cloud-sync); AI-generated Studio drafts and structured reviewed quiz items use bounded source excerpts and validated page IDs/question fields (mocked Ollama and unit tests; no browser/live provider or factual-entailment evaluation); dated question-practice analytics (unit tests; no historical timestamp backfill); live AI tutor/research response quality; cloud flashcard behavior against a real Firebase project (REST mocked; no emulator/live environment); PDF lazy loading; dependency updates; Android generated-client-ID fallback and privacy-safe Firestore diagnostics; Windows icon/installer metadata. Installers were not installed or launch-tested, and owner-claim mutation was not run against live credentials.
- **Partially implemented:** Knowledge Universe is lexical co-occurrence, not an embedding-powered semantic graph. Research has no independently verified source truth, external web research, entailment model, or calibrated evidence quality; citation support and conflict signals are deterministic lexical triage, not fact checking. Tutor offers eight selectable approaches and a bounded local transcript, but has no durable learner profile or cloud conversation sync. At that stage the classroom had at most one source-matched locally graded saved objective question per lesson; the 2026-11-30 continuation adds multiple checks, deterministic source quiz sequences, and Markdown export, but still no agent runtime, slide canvas, speech/whiteboard, collaboration, or cloud session sync. Reader cursor location is not a measure of pages completed. Owner dashboard remains profile snapshots and has no real event telemetry, health monitoring, or audit log. Broader cross-platform sync, offline conflict recovery, and continuity still need work; this phase adds only flashcard continuity.
- **Planned:** adaptive tutor/knowledge-gap modeling; richer timestamped learning analytics/history and reviewed topic plans; quiz-to-bank items are implemented locally but need lifecycle coverage and optional safe sync design; semantic/embedding retrieval, graph evolution, collaborative spaces, owner event telemetry, broader UI redesign, and full offline/conflict/continuity work.
- **Blocked/unverified:** Android build/tests and Firebase emulator/live checks due missing tools/config/credentials; live 403 diagnosis; signed/installed Windows builds due no signing certificate and no installation smoke test; live owner-claim mutation due no service-account credentials.

## Next engineering priorities

1. Replace the author-labeled citation/conflict fixtures with an independently labeled or user-reviewed real-world corpus; measure precision/recall on real retrieved passages before presenting signals as more than triage. Keep the current fixtures as regression tests.
2. If cross-device continuity is requested, implement the design in `docs/SYNC_READINESS.md` only after UID-scoped rules/schema review, emulator allow/deny tests, and Android/web parity. Do not enable Tutor transcript sync by default.
2. Run Android Gradle and Firestore Emulator tests in a configured environment; diagnose the 403 with project-specific evidence and never weaken Firestore rules to hide it.
3. Verify Google sign-in resource generation in CI and exercise configured/absent Firebase build paths.
4. Periodically refresh dependency audits and review new transitive advisories; the current Web, Windows, and owner-admin trees are clean.
5. Extend adaptive tutoring and study scheduling from actual answer/review events, including richer timestamped history and learner-controlled preferences.
6. Expand retrieval to optional local embeddings and implement citations over stable document/page identities before adding graph claims.
7. Extend reviewed quiz items with targeted practice and versioned export/import while preserving source traceability.
8. Build real event-based owner telemetry with privacy boundaries and owner authorization; do not relabel stored profile snapshots as activity.
9. Add robust classroom cloud sync only after schema/rule migration and conflict behavior are designed; build on the now-implemented local quiz sequences and exportable classrooms with optional bank promotion and synced progress.
10. Continue platform UX redesign and accessibility review, then validate physical-device/deployed-origin PWA install/update and the Electron installer install/update lifecycle.

## External configuration and cost notes

- Android sign-in needs the project’s `google-services.json` (kept out of source control) to generate the Web client ID.
- Live Firebase auth/sync and production 403 investigation need authorized project configuration and credentials. No mandatory paid service was added in this phase. The new research retrieval and Knowledge Universe operate locally; AI synthesis uses the existing provider setup and its existing provider limits/costs.
- Windows signing needs an authorized code-signing certificate; without one, artifacts are unsigned and Windows may show a publisher warning.

## 2026-12-05 - LyrixBot-inspired premium UI redesign pass (Web/PWA + Windows, local)

### Objective
- Start the requested premium redesign for Web/PWA and Windows Desktop (visual inspiration only from LyrixBot: dark layered surfaces, glass panels, violet/cyan accent system, stronger hierarchy, polished controls/cards, responsive behavior) while preserving SORA identity and all existing functionality.

### What changed
- web/src/styles.css: replaced the base design-token/system layer with a cohesive SORA premium theme (dark-first + light tokens), layered ambient background, glass topbar/nav, refined cards/buttons/inputs/badges/KPI/chart/modal styling, focus-visible outlines, RTL-safe borders/radius handling, and responsive dashboard rules. Kept existing component-specific styles below the system layer.
- web/src/App.tsx: redesigned Dashboard into a premium hero + stat tiles + cleaner library/analytics/next-step cards (same data/actions/handlers). Re-inserted the missing Analytics/Knowledge Universe/Classroom tab render blocks (wired to existing handlers/components) so the redesigned shell keeps existing navigation/features intact.
- windows/src/renderer/styles.css: full visual refresh with matching SORA token system (glass surfaces, ambient gradient, premium sidebar/topbar/cards/buttons/inputs/badges/progress/list states, responsive desktop/mobile layout). No renderer logic/IPC contract changes.
- Did not touch Android, Firebase rules/schema/sync behavior, secrets, or Electron main/preload IPC/security settings.

### Verification (exact)
- web: 
pm run typecheck PASS.
- web: 
pm test -- --reporter=dot PASS (**127 passed, 19 files**).
- web: 
pm run test:quality PASS (citation precision 1.00 / recall 0.88 / risk recall 1.00; conflict precision/recall/signal 1.00).
- web: 
pm run build PASS (CSS 28.12 kB / 7.18 kB gzip; main JS 664.57 kB / 203.40 kB gzip; warnings remain for large PDF worker/parser/main chunk).
- windows: 
pm run typecheck PASS.
- windows: 
pm test PASS (**13 pass, 0 fail**).
- windows: 
pm run build PASS.

### Not verified / blocked
- No Windows installer packaging (lectron-builder/signing) run; no install/launch/update/uninstall smoke.
- No browser visual QA screenshots/interactive smoke in this pass (no dev server left running). Real mobile/desktop visual QA, RTL/LTR manual pass, and PWA install checks remain needed.
- Full per-screen bespoke redesign of every web modal/component (AI panel, export modal, classroom/universe internal layouts, owner dashboard internals) is only partially covered by the new shared token system; deeper component-level polish remains.

### Next move
- Run web dev visual QA (desktop/mobile widths, dark/light, Arabic RTL/English LTR) and fix any regressions; then apply the same design language to remaining high-traffic component internals (AI panel, export modal, owner dashboard, classroom/knowledge universe detail states) and build/verify Windows installer output if environment allows.

## 2026-12-05 - Public Inferno site + auth/download/SEO pass (Web/PWA + Windows packaging verified)

### Objective
- Continue the premium redesign into a real public product surface: cinematic landing page, dedicated downloads page, auth-gated web entry, route-aware SEO, and verified Windows packaging. Preserve existing workspace/functionality and avoid fake platform/auth/download claims.

### What changed
- web/src/App.tsx: added public/app routing (/, /download, /app) with intended-destination handling (
ext=/app), session-aware continue-to-web flow, sign-out return to home, and route-aware SEO/OG metadata updates.
- web/src/WorkspaceApp.tsx: preserved existing workspace as the authenticated app shell (renamed component) and added home/sign-out callbacks without changing study feature logic.
- web/src/pages/LandingPage.tsx: new cinematic Inferno landing (animated ember canvas with reduced-motion guard, hero proof strip, product mock visual, real-capability features, how-it-works, platform showcase, FAQ, final CTA/footer, EN/AR copy).
- web/src/pages/DownloadPage.tsx: dedicated /download with honest platform cards. Windows/Android actions render only when real URL env vars are configured (VITE_WINDOWS_DOWNLOAD_URL, VITE_ANDROID_DOWNLOAD_URL); iOS uses Safari Add-to-Home-Screen instructions; macOS marked not available.
- web/src/pages/AuthGate.tsx: premium auth gate for /app with existing Firebase email/password sign-in+sign-up; added real Firebase Google sign-in path via Google Identity Services ID token -> Firebase ccounts:signInWithIdp (only when configured). Clear config/enablement messaging; no fake success.
- web/src/sync/firebaseBridge.ts: added signInWithGoogleIdToken() (Firebase-supported IDP flow) used by web auth gate.
- web/src/styles.css: Inferno public-site/download/auth styling (responsive, focus/hover, floating cards, reduced-motion guard) layered on existing SORA token system.
- web/index.html + web/.env.example: route/base OG tags, theme color, CSP allowances for Google Identity Services, and env placeholders (VITE_GOOGLE_CLIENT_ID, optional download URL vars).
- No changes to Firebase rules/schema/sync contracts, Electron IPC/security, Android UI, secrets, or unrelated workspace features.

### Visual/functional QA (actual)
- Local dev server: 
pm run dev -- --host 127.0.0.1 --port 4173 (Vite ready). Browser tool inspection on http://127.0.0.1:4173/:
  - / rendered (title SORA — AI-Powered Study Companion; hero/features/platform sections present). JS layout probe: overflowX = -15 (no horizontal overflow), w=1000 bodyW=985.
  - /download rendered with honest actions (Web continue; Windows “No public release URL configured…”; Android “No public APK release is published right now.”; macOS not available; iOS PWA steps).
  - /app?next=/app unauthenticated rendered auth gate with Firebase-not-configured warning and Google-config requirement note.
  - AR toggle on / switched dir=rtl, lang=ar, title SORA — رفيق الدراسة المدعوم بالذكاء الاصطناعي (verified via DOM evaluation).
  - Authenticated workspace entry smoke: injected a local session into sessionStorage key sora_web_auth_session_v1 and navigated to /app; workspace rendered (hasTopbar=true, hasWorkspace=true, dashboard hero visible, tab buttons present, overflowX=0). This validates routing/session gate only (no real Firebase network sign-in).
- Screenshots: browser tool captured screenshots but this text model cannot display image artifacts (screenshot.jpeg unsupported). No screenshot files attached.
- Not run: real Firebase Google sign-in end-to-end, real email sign-in against live Firebase, physical/mobile-device/browser-matrix QA, Windows installer install/launch smoke.

### Verification (exact)
- web: 
pm run typecheck PASS.
- web: 
pm test -- --reporter=dot PASS (**127 passed, 19 files**).
- web: 
pm run test:quality PASS (2 passed).
- web: 
pm run build PASS (index-BwtzlFn7.css 49.83 kB / gzip 10.28 kB; index-xAdz_V6o.js 704.72 kB / gzip 214.10 kB; existing PDF worker/parser/main-chunk warnings remain).
- windows: 
pm run typecheck PASS.
- windows: 
pm test PASS (**13 pass, 0 fail**).
- windows: 
pm run package:win PASS (electron-builder 26.18.1). Verified artifacts in windows/release/: SORA-Setup-1.0.0-x64.exe (146,691,964 bytes, 2026-12-05 10:32:00 PM), SORA-Setup-1.0.0-x64.msi (152,506,368 bytes, 2026-12-05 10:31:16 PM), SORA-Setup-1.0.0-x64.exe.blockmap (154,178 bytes). Code signing skipped (no certificate configured).

### Blockers / remaining
- **Web Google Sign-In (real):** code path implemented but **not end-to-end verified**. Requires Firebase Auth Google provider enabled, valid VITE_GOOGLE_CLIENT_ID (Web OAuth client) for the project, and the deployed/local origin added to Firebase Auth Authorized domains. Without these, button shows config guidance / Google flow cannot complete.
- **Windows desktop Google OAuth:** NOT implemented (blocked by safe-architecture/config). Current desktop auth is email/password IPC only. A verifiable secure flow would require: enable Google provider in Firebase, configure OAuth client for desktop, implement main-process system-browser auth (PKCE) + validated loopback/registered callback, exchange code/tokens in main process, sign into Firebase securely, return session via IPC without exposing secrets/tokens to renderer, and handle cancel/expiry/state. No secrets were added.
- **Install smoke/signing:** Windows installer artifacts exist but are unsigned and were not install/launched/uninstalled. No macOS/iOS native builds; no public Android APK.
- **Screenshots:** not attachable from this environment/model; rendered QA was done via browser DOM inspection.
