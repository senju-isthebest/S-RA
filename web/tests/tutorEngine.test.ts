import { describe, expect, it } from 'vitest';
import { runStudyAssistant, tutorApproachInstructions } from '../src/ai/studyAssistant';
import { parseUploadedTextBook } from '../src/engine/textbookEngine';
import { defaultWorkspaceState } from '../src/storage/offlineStore';

describe('Socratic tutor', () => {
  it('adapts its prompt to the current answer and keeps cited book context in the request', async () => {
    const book = parseUploadedTextBook(
      'Physics',
      'Science',
      'Inertia is the tendency of an object to resist a change in its motion. Mass measures inertia.'
    ).book;
    const aiConfig = {
      ...defaultWorkspaceState().settings.aiConfig,
      strategy: 'GEMINI_ONLY' as const,
      fallbackEnabled: false
    };
    let requestBody: Record<string, unknown> | undefined;
    const fetchImpl: typeof fetch = async (_input, init) => {
      requestBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
      return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Good start. What happens to a heavier object when the same force acts on it?' }] } }] }), { status: 200 });
    };

    const result = await runStudyAssistant({
      action: 'SOCRATIC_TUTOR',
      book,
      userPrompt: 'It keeps moving because it has mass.',
      tutorHistory: [
        { role: 'student', text: 'Explain inertia.' },
        { role: 'tutor', text: 'What property resists a change in motion?' }
      ],
      tutorApproach: 'STEP_BY_STEP'
    }, 'en', aiConfig, 'test-runtime-key', false, undefined, fetchImpl);

    expect(result.text).toContain('heavier object');
    expect(requestBody?.systemInstruction).toMatchObject({
      parts: [expect.objectContaining({ text: expect.stringContaining('Ask at most one clear question at a time') })]
    });
    const systemInstruction = requestBody?.systemInstruction as { parts: Array<{ text?: string }> };
    expect(systemInstruction.parts[0].text).toContain('short numbered steps');
    const contents = requestBody?.contents as Array<{ parts?: Array<{ text?: string }> }>;
    expect(contents[0].parts?.[0].text).toContain('This session so far');
    expect(contents[0].parts?.[0].text).toContain('Tutor: What property resists a change in motion?');
    expect(contents[0].parts?.[0].text).toContain('Student\'s latest message: It keeps moving because it has mass.');
    expect(contents[0].parts?.[0].text).toContain('Inertia is the tendency');
  });

  it('provides distinct user-selectable teaching approaches', () => {
    expect(tutorApproachInstructions('SOCRATIC')).toContain('reason toward the idea');
    expect(tutorApproachInstructions('STEP_BY_STEP')).toContain('short numbered steps');
    expect(tutorApproachInstructions('EXAMPLES')).toContain('concrete example or analogy');
    expect(tutorApproachInstructions('EXPLAIN_SIMPLY')).toContain('plain language');
    expect(tutorApproachInstructions('EXAM_PREP')).toContain('likely question');
    expect(tutorApproachInstructions('MISCONCEPTION_CORRECTION')).toContain('precise misconception');
    expect(tutorApproachInstructions('COMPARE_CONCEPTS')).toContain('shared dimensions');
    expect(tutorApproachInstructions('RESEARCH_ASSISTANCE')).toContain('direct source support');
  });
});
