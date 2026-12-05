import { describe, expect, it } from 'vitest';
import { runStudyAssistant, tutorApproachInstructions } from '../src/ai/studyAssistant';
import { parseUploadedTextBook } from '../src/engine/textbookEngine';
import { defaultWorkspaceState } from '../src/storage/offlineStore';
import type { TutorApproach } from '../src/types/sora';

const aiConfig = { ...defaultWorkspaceState().settings.aiConfig, strategy: 'GEMINI_ONLY' as const, fallbackEnabled: false };

function mockGemini(reply: string) {
  const bodies: Array<{ systemInstruction: { parts: Array<{ text: string }> }; contents: Array<{ parts: Array<{ text: string }> }> }> = [];
  const fetchImpl: typeof fetch = async (_input, init) => {
    bodies.push(JSON.parse(String(init?.body)));
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: reply }] } }] }), { status: 200 });
  };
  return { bodies, fetchImpl };
}

const physics = parseUploadedTextBook('Physics', 'Science', 'Inertia is the tendency of an object to resist a change in its motion. Mass measures inertia of every object.').book;
const biology = parseUploadedTextBook('Biology', 'Science', 'Mitochondria produce ATP, the energy currency used by most cells for work.').book;

describe('multi-source research action', () => {
  it('grounds the model in numbered sources and audits the citations in its answer', async () => {
    const { bodies, fetchImpl } = mockGemini('Mass measures the inertia of an object [S1]. Nothing here is unsupported by anything at all.');
    const result = await runStudyAssistant(
      { action: 'MULTI_SOURCE_RESEARCH', books: [physics, biology], userPrompt: 'What does mass measure about inertia?' },
      'en', aiConfig, 'test-runtime-key', false, undefined, fetchImpl
    );

    expect(result.provider).toBe('GEMINI');
    expect(result.researchEvidence?.length).toBeGreaterThan(0);
    expect(result.researchEvidence?.[0].bookId).toBe(physics.id);
    expect(result.citationAudit?.citedEvidenceIds).toContain('S1');
    expect(result.citationAudit?.uncitedClaimCount).toBeGreaterThanOrEqual(1);

    const prompt = bodies[0].contents[0].parts[0].text;
    expect(prompt).toContain('Research question: What does mass measure about inertia?');
    expect(prompt).toContain('[S1] Physics');
    expect(bodies[0].systemInstruction.parts[0].text).toContain('Answer ONLY from the numbered source passages');
  });

  it('flags a citation id that was never retrieved', async () => {
    const { fetchImpl } = mockGemini('Mass measures the inertia of an object [S9].');
    const result = await runStudyAssistant(
      { action: 'MULTI_SOURCE_RESEARCH', books: [physics], userPrompt: 'mass inertia' },
      'en', aiConfig, 'test-runtime-key', false, undefined, fetchImpl
    );
    expect(result.citationAudit?.unknownEvidenceIds).toEqual(['S9']);
    expect(result.citationAudit?.unknownCitationClaimCount).toBe(1);
  });

  it('does not call the model when no source passage matches', async () => {
    let calls = 0;
    const fetchImpl: typeof fetch = async () => { calls++; return new Response('{}', { status: 200 }); };
    const english = await runStudyAssistant(
      { action: 'MULTI_SOURCE_RESEARCH', books: [physics, biology], userPrompt: 'quantum chromodynamics gluons' },
      'en', aiConfig, 'test-runtime-key', false, undefined, fetchImpl
    );
    expect(calls).toBe(0);
    expect(english.provider).toBe('LOCAL');
    expect(english.researchEvidence).toEqual([]);
    expect(english.text).toContain('No matching passages');

    const arabic = await runStudyAssistant(
      { action: 'MULTI_SOURCE_RESEARCH', books: [physics], userPrompt: 'quantum chromodynamics gluons' },
      'ar', aiConfig, 'test-runtime-key', false, undefined, fetchImpl
    );
    expect(arabic.text).toContain('لم يتم العثور');
  });

  it('requires a research question', async () => {
    const { fetchImpl } = mockGemini('unused');
    await expect(runStudyAssistant(
      { action: 'MULTI_SOURCE_RESEARCH', books: [physics], userPrompt: '   ' },
      'en', aiConfig, 'test-runtime-key', false, undefined, fetchImpl
    )).rejects.toThrow('research question is required');
  });

  it('falls back to the single `book` field when `books` is not supplied', async () => {
    const { fetchImpl } = mockGemini('Mass measures the inertia of an object [S1].');
    const result = await runStudyAssistant(
      { action: 'MULTI_SOURCE_RESEARCH', book: physics, userPrompt: 'mass inertia' },
      'en', aiConfig, 'test-runtime-key', false, undefined, fetchImpl
    );
    expect(result.researchEvidence?.[0].bookId).toBe(physics.id);
  });
});

describe('Socratic tutor defaults', () => {
  it('opens a new session with the main-idea prompt and the default Socratic approach', async () => {
    const { bodies, fetchImpl } = mockGemini('What do you already know about inertia?');
    await runStudyAssistant(
      { action: 'SOCRATIC_TUTOR', book: physics, userPrompt: '' },
      'en', aiConfig, 'test-runtime-key', false, undefined, fetchImpl
    );
    const prompt = bodies[0].contents[0].parts[0].text;
    expect(prompt).toContain('This session so far: (just started)');
    expect(prompt).toContain("Student's latest message: Help me understand the main idea of this material.");
    expect(bodies[0].systemInstruction.parts[0].text).toContain(tutorApproachInstructions('SOCRATIC'));
  });

  it('uses recent turns to ground retrieval when the latest reply is too short to search on', async () => {
    const { bodies, fetchImpl } = mockGemini('Right. And what does mass measure?');
    await runStudyAssistant(
      {
        action: 'SOCRATIC_TUTOR', book: physics, userPrompt: 'yes',
        tutorHistory: [{ role: 'tutor', text: 'Does inertia resist a change in motion?' }]
      },
      'en', aiConfig, 'test-runtime-key', false, undefined, fetchImpl
    );
    expect(bodies[0].contents[0].parts[0].text).toContain('Inertia is the tendency');
  });

  it('defines non-empty, distinct instructions for every teaching approach', () => {
    const approaches: TutorApproach[] = [
      'SOCRATIC', 'STEP_BY_STEP', 'EXAMPLES', 'EXPLAIN_SIMPLY', 'EXAM_PREP', 'MISCONCEPTION_CORRECTION', 'COMPARE_CONCEPTS', 'RESEARCH_ASSISTANCE'
    ];
    const texts = approaches.map((approach) => tutorApproachInstructions(approach));
    expect(new Set(texts).size).toBe(approaches.length);
    for (const text of texts) expect(text.length).toBeGreaterThan(30);
  });
});
