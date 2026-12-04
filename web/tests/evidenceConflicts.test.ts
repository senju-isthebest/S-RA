import { describe, expect, it } from 'vitest';
import { detectEvidenceConflicts } from '../src/engine/evidenceConflicts';
import type { ResearchEvidence } from '../src/engine/researchEngine';

function evidence(id: string, bookId: string, bookTitle: string, excerpt: string): ResearchEvidence {
  return {
    id,
    bookId,
    bookTitle,
    subjectName: 'Science',
    chapterNumber: 1,
    pageNumber: 1,
    excerpt,
    relevance: 1
  };
}

describe('offline evidence conflict triage', () => {
  it('finds a negation tension across two books with shared concepts', () => {
    const conflicts = detectEvidenceConflicts([
      evidence('S1', 'a', 'Source A', 'Mitochondria produce ATP during cellular respiration in animal cells.'),
      evidence('S2', 'b', 'Source B', 'Mitochondria do not produce ATP during cellular respiration in animal cells under these conditions.')
    ]);

    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]).toMatchObject({
      signal: 'NEGATION',
      evidenceIds: ['S1', 'S2'],
      bookTitles: ['Source A', 'Source B']
    });
    expect(conflicts[0].sharedTerms).toContain('mitochondria');
  });

  it('finds opposing direction words without choosing a winning source', () => {
    const conflicts = detectEvidenceConflicts([
      evidence('S1', 'a', 'Source A', 'Regular exercise improves memory retention in healthy adults over several weeks.'),
      evidence('S2', 'b', 'Source B', 'Regular exercise reduces memory retention in healthy adults over several weeks.')
    ]);

    expect(conflicts[0]?.signal).toBe('OPPOSING_TERMS');
    expect(conflicts[0]?.claimA).toContain('improves');
    expect(conflicts[0]?.claimB).toContain('reduces');
  });

  it('finds different measured values with the same unit and shared context', () => {
    const conflicts = detectEvidenceConflicts([
      evidence('S1', 'a', 'Source A', 'The reaction reaches equilibrium at 40 degrees Celsius under standard laboratory conditions.'),
      evidence('S2', 'b', 'Source B', 'The reaction reaches equilibrium at 80 degrees Celsius under standard laboratory conditions.')
    ]);

    expect(conflicts[0]?.signal).toBe('DIFFERENT_VALUES');
  });

  it('does not invent conflicts between unrelated passages or within one book', () => {
    expect(detectEvidenceConflicts([
      evidence('S1', 'a', 'Source A', 'Mitochondria produce ATP through cellular respiration inside cells.'),
      evidence('S2', 'b', 'Source B', 'Ribosomes build proteins from amino acids inside cells.')
    ])).toEqual([]);

    expect(detectEvidenceConflicts([
      evidence('S1', 'a', 'Source A', 'Mitochondria produce ATP during cellular respiration in animal cells.'),
      evidence('S2', 'a', 'Source A', 'Mitochondria do not produce ATP during cellular respiration in animal cells.')
    ])).toEqual([]);
  });

  it('detects a standalone Arabic negation without matching inside unrelated words', () => {
    const conflicts = detectEvidenceConflicts([
      evidence('S1', 'a', 'Source A', 'تنتج الميتوكوندريا الطاقة خلال التنفس الخلوي في الخلايا الحيوانية.'),
      evidence('S2', 'b', 'Source B', 'لا تنتج الميتوكوندريا الطاقة خلال التنفس الخلوي في الخلايا الحيوانية.')
    ]);

    expect(conflicts[0]?.signal).toBe('NEGATION');
  });

  it('does not call a negated claim and a neutral claim a conflict', () => {
    const conflicts = detectEvidenceConflicts([
      evidence('S1', 'a', 'Source A', 'Mitochondria do not produce ATP during cellular respiration under anaerobic conditions in animal cells.'),
      evidence('S2', 'b', 'Source B', 'Mitochondria are organelles found in animal cells and contain their own DNA.')
    ]);

    expect(conflicts).toEqual([]);
  });

  it('does not pair opposing direction words from different subjects', () => {
    const conflicts = detectEvidenceConflicts([
      evidence('S1', 'a', 'Source A', 'Regular exercise improves memory retention in healthy adults.'),
      evidence('S2', 'b', 'Source B', 'Chronic stress reduces memory retention in healthy adults.')
    ]);

    expect(conflicts).toEqual([]);
  });

  it('bounds the result set even with many candidate pairs', () => {
    const excerpts = Array.from({ length: 7 }, (_, index) =>
      evidence(`S${index + 1}`, `book_${index}`, `Book ${index}`,
        `Mitochondria produce ATP during cellular respiration in animal cells in scenario ${index + 1}.`));
    const withOpposite = [
      ...excerpts,
      evidence('S8', 'book_opposite', 'Opposite', 'Mitochondria do not produce ATP during cellular respiration in animal cells.')
    ];

    const conflicts = detectEvidenceConflicts(withOpposite, 3);
    expect(conflicts.length).toBeLessThanOrEqual(3);
    expect(conflicts.every((conflict) => conflict.signal === 'NEGATION')).toBe(true);
  });
});
