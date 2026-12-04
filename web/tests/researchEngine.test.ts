import { describe, expect, it } from 'vitest';
import { auditResearchCitations, formatResearchEvidence, retrieveResearchEvidence } from '../src/engine/researchEngine';
import { parseUploadedTextBook } from '../src/engine/textbookEngine';
import type { Book } from '../src/types/sora';

function makeBook(id: string, title: string, body: string): Book {
  return { ...parseUploadedTextBook(title, 'Biology', body).book, id };
}

describe('multi-source research retrieval', () => {
  const library = [
    makeBook('bio_a', 'Cell Biology', 'Mitochondria generate ATP through cellular respiration and oxidative phosphorylation. Oxygen is the final electron acceptor.'),
    makeBook('bio_b', 'Human Physiology', 'Cellular respiration in mitochondria converts glucose energy into ATP. Oxygen availability affects the process.'),
    makeBook('history', 'Medieval History', 'Trade routes connected distant cities. Merchants moved spices, textiles, and other goods across regions.')
  ];

  it('finds evidence across books, labels its source, and leaves irrelevant books out', () => {
    const evidence = retrieveResearchEvidence('mitochondria cellular respiration ATP', library);
    expect(new Set(evidence.map((item) => item.bookId))).toEqual(new Set(['bio_a', 'bio_b']));
    expect(evidence.map((item) => item.id)).toEqual(evidence.map((_, index) => `S${index + 1}`));
    expect(formatResearchEvidence(evidence)).toContain('[S1]');
    expect(evidence.every((item) => item.pageNumber > 0 && item.excerpt.length > 0)).toBe(true);
  });

  it('obeys the evidence character budget and audits invented citation IDs', () => {
    const evidence = retrieveResearchEvidence('mitochondria cellular respiration ATP', library, 8, 500);
    expect(evidence.reduce((sum, item) => sum + item.excerpt.length, 0)).toBeLessThanOrEqual(500);
    const audit = auditResearchCitations(
      'Claim [S1]. Another claim with an invented citation marker [S1] [S99].',
      evidence
    );
    expect(audit).toMatchObject({
      citedEvidenceIds: ['S1'],
      unknownEvidenceIds: ['S99'],
      unknownCitationClaimCount: 1
    });
    expect(audit.claimAudits.some((claim) => claim.support === 'UNKNOWN_CITATION')).toBe(true);
  });

  it('flags weak lexical support and uncited claims without calling them false', () => {
    const evidence = retrieveResearchEvidence('mitochondria cellular respiration ATP', library);
    const audit = auditResearchCitations([
      'Mitochondria generate ATP through cellular respiration and oxidative phosphorylation [S1].',
      'Quantum chromodynamics predicts entirely unrelated particles [S1].',
      'The library also describes several unrelated historical trade networks in detail.'
    ].join('\n'), evidence);

    expect(audit.citedEvidenceIds).toContain('S1');
    expect(audit.weakSupportClaimCount).toBeGreaterThanOrEqual(1);
    expect(audit.uncitedClaimCount).toBeGreaterThanOrEqual(1);
    expect(audit.claimAudits.some((claim) => claim.support === 'SUPPORTED')).toBe(true);
    expect(audit.claimAudits.some((claim) => claim.support === 'WEAK_SUPPORT')).toBe(true);
  });

  it('marks cited claims with figures absent from the source as needing verification', () => {
    const audit = auditResearchCitations(
      'The treatment reduced symptoms in 92 percent of participants [S1].',
      [{
        id: 'S1',
        bookId: 'b1',
        bookTitle: 'Clinical Trial Methods',
        subjectName: 'Medicine',
        chapterNumber: 1,
        pageNumber: 1,
        excerpt: 'The treatment reduced symptoms in most participants during the eight-week trial.',
        relevance: 1
      }]
    );

    expect(audit.weakSupportClaimCount).toBe(1);
    expect(audit.claimAudits[0]).toMatchObject({
      support: 'WEAK_SUPPORT',
      unverifiedNumbers: ['92']
    });
  });

  it('treats equivalent ASCII and Arabic-Indic numerals as the same cited figure', () => {
    const audit = auditResearchCitations(
      'انخفضت الأعراض لدى 40 بالمئة من المشاركين [S1].',
      [{
        id: 'S1',
        bookId: 'b1',
        bookTitle: 'تجربة',
        subjectName: 'طب',
        chapterNumber: 1,
        pageNumber: 1,
        excerpt: 'انخفضت الأعراض لدى ٤٠ بالمئة من المشاركين خلال التجربة.',
        relevance: 1
      }]
    );

    expect(audit.weakSupportClaimCount).toBe(0);
    expect(audit.claimAudits[0]).toMatchObject({
      support: 'SUPPORTED',
      unverifiedNumbers: []
    });
  });

  it('returns no evidence for blank or unrelated questions', () => {
    expect(retrieveResearchEvidence('  ', library)).toEqual([]);
    expect(retrieveResearchEvidence('quantum chromodynamics quarks', library)).toEqual([]);
  });
});
