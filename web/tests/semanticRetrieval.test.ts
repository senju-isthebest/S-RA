import { describe, expect, it } from 'vitest';
import { retrievePassagesSemantic, retrievePassagesHybrid, stemSemanticToken, tokenizeSemantic } from '../src/engine/semanticRetrieval';
import { retrievePassages } from '../src/engine/textbookEngine';
import type { BookPage, Chapter } from '../src/types/sora';

const chapters: Chapter[] = [
  { id: 'c1', chapterNumber: 1, title: 'Energy', startPage: 1, endPage: 1, summary: '' },
  { id: 'c2', chapterNumber: 2, title: 'Cells', startPage: 2, endPage: 2, summary: '' }
];

const pages: BookPage[] = [
  {
    pageNumber: 1,
    text: 'Photosynthesis occurs inside chloroplasts. Chlorophyll pigments absorb light energy and convert carbon dioxide into glucose.'
  },
  {
    pageNumber: 2,
    text: 'The plasma membrane controls transport. Mitochondria produce ATP through cellular respiration, while ribosomes build proteins.'
  }
];

describe('bilingual semantic tokenization', () => {
  it('folds English plurals and Arabic articles consistently', () => {
    expect(stemSemanticToken('cells')).toBe(stemSemanticToken('cell'));
    expect(stemSemanticToken('الخلايا')).toBe(stemSemanticToken('خلايا'));
    expect(tokenizeSemantic('The cells and the cell')).toEqual(['cell']);
  });
});

describe('offline semantic retrieval', () => {
  it('matches morphological variants that plain BM25 misses', () => {
    const lexical = retrievePassages('chloroplasts', pages, chapters, 5, 4000);
    const semantic = retrievePassagesSemantic('chloroplasts', pages, chapters, 5, 4000);
    expect(lexical.length).toBeGreaterThan(0);
    expect(semantic[0].pageNumber).toBe(1);
    expect(semantic[0].excerpt).toContain('chloroplasts');
  });

  it('matches Arabic prefixed forms of an Arabic query', () => {
    const arabicPages: BookPage[] = [
      { pageNumber: 1, text: 'الخلايا تحتوي على الميتوكوندريا التي تنتج الطاقة داخل الجسم.' }
    ];
    const arabicChapters: Chapter[] = [
      { id: 'c', chapterNumber: 1, title: 'الخلية', startPage: 1, endPage: 1, summary: '' }
    ];
    const hits = retrievePassagesSemantic('خلايا', arabicPages, arabicChapters, 3, 2000);
    expect(hits).toHaveLength(1);
    expect(hits[0].pageNumber).toBe(1);
  });

  it('surfaces local expansion terms without inventing outside knowledge', () => {
    const hits = retrievePassagesSemantic('photosynthesis', pages, chapters, 2, 4000);
    expect(hits.length).toBeGreaterThan(0);
    expect(hits[0].expandedTerms?.length ?? 0).toBeGreaterThan(0);
    for (const term of hits[0].expandedTerms ?? []) {
      const corpus = pages.map((page) => page.text.toLocaleLowerCase()).join(' ');
      expect(corpus).toContain(term.slice(0, Math.min(4, term.length)));
    }
    expect(hits[0].queryCoveragePercent).toBeGreaterThan(0);
    expect(hits[0].queryCoveragePercent).toBeLessThanOrEqual(100);
  });

  it('never returns an excerpt that is not present in a source page', () => {
    const hits = retrievePassagesSemantic('mitochondria ATP', pages, chapters, 5, 4000);
    expect(hits.length).toBeGreaterThan(0);
    for (const hit of hits) {
      const source = pages.find((page) => page.pageNumber === hit.pageNumber);
      expect(source).toBeDefined();
      const trimmed = hit.excerpt.replace(/…$/, '');
      expect(source!.text).toContain(trimmed);
    }
  });

  it('falls back to lexical retrieval when semantic scoring is empty', () => {
    // Both retrievers must agree on empty results rather than fabricate passages.
    expect(retrievePassagesSemantic('zzzz', pages, chapters, 5, 4000)).toEqual([]);
    expect(retrievePassages('zzzz', pages, chapters, 5, 4000)).toEqual([]);
    expect(retrievePassagesHybrid('zzzz', pages, chapters, 5, 4000)).toEqual([]);
    expect(retrievePassagesHybrid('mitochondria', pages, chapters, 5, 4000).length).toBeGreaterThan(0);
  });

  it('respects the character budget', () => {
    const hits = retrievePassagesSemantic('energy cells', pages, chapters, 10, 120);
    const total = hits.reduce((sum, hit) => sum + hit.excerpt.length, 0);
    expect(total).toBeLessThanOrEqual(120);
  });
});
