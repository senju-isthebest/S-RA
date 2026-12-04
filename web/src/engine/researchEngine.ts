import type { Book } from '../types/sora';
import { retrievePassagesHybrid, tokenizeSemantic } from './semanticRetrieval';

export interface ResearchEvidence {
  id: string;
  bookId: string;
  bookTitle: string;
  subjectName: string;
  chapterNumber: number;
  pageNumber: number;
  excerpt: string;
  relevance: number;
}

export type ClaimSupport = 'SUPPORTED' | 'WEAK_SUPPORT' | 'UNKNOWN_CITATION' | 'UNCITED';

export interface ClaimCitationAudit {
  sentence: string;
  citationIds: string[];
  support: ClaimSupport;
  /** Content terms from the claim that also occur in one of its cited passages. */
  matchedTerms: string[];
  coveragePercent: number;
  /** Numbers in the claim that do not appear in any cited passage. */
  unverifiedNumbers: string[];
}

export interface CitationAudit {
  citedEvidenceIds: string[];
  unknownEvidenceIds: string[];
  /** Claims with citations but insufficient lexical overlap with those passages. */
  weakSupportClaimCount: number;
  uncitedClaimCount: number;
  /** Claims that cite an evidence ID not present in retrieved sources. */
  unknownCitationClaimCount: number;
  claimAudits: ClaimCitationAudit[];
}

const AUDIT_STOPWORDS = new Set([
  'also', 'because', 'based', 'between', 'both', 'claim', 'claims', 'different',
  'during', 'each', 'evidence', 'finding', 'findings', 'following', 'however',
  'including', 'instead', 'itself', 'other', 'others', 'result', 'results', 'same',
  'several', 'similar', 'source', 'sources', 'such', 'therefore', 'throughout',
  'although', 'whereas', 'whether', 'within', 'across', 'according', 'study',
  'studies', 'shows', 'shown', 'these', 'those', 'their', 'there', 'here', 'dur',
  'كانت', 'هذه', 'هذا', 'ذلك', 'لكن', 'لذلك', 'ايضا', 'ايضاً', 'حيث', 'حسب',
  'وفقا', 'وفقاً', 'مصدر', 'مصادر', 'دليل', 'ادله', 'نتيجة', 'نتائج'
]);

const CLAIM_HEADING_RE = /^(answer|evidence across sources|agreements and differences|limits or open questions|source passages|research question|الجواب|الإجابة|الأدلة|مصادر|noun|limitations|limits)\s*:?\s*$/i;
const NUMBER_RE = /[\d٠-٩۰-۹]+(?:\.[\d٠-٩۰-۹]+)?/gu;

function canonicalNumbers(raw: string): string[] {
  return Array.from(raw.matchAll(new RegExp(NUMBER_RE)), (match) => match[0]
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0)))
    .slice(0, 12);
}

function contentTerms(raw: string): Set<string> {
  return new Set(tokenizeSemantic(raw).filter((term) =>
    term.length >= 3 && !AUDIT_STOPWORDS.has(term) && !/^\d+$/.test(term)));
}

function claimSentences(answer: string): string[] {
  return answer
    .split(/\n+|[.!?؟。؛]+/u)
    .map((part) => part.replace(/^[\s#*•\-–\d.)]+/, '').trim())
    .filter((part) => {
      const withoutCitations = part.replace(/\[(?:S\d+|unverified citation)\]/gi, '').trim();
      return withoutCitations.length >= 24 && !CLAIM_HEADING_RE.test(withoutCitations);
    })
    .slice(0, 80);
}

/** Retrieve a bounded, page-diverse evidence set from every book in the workspace. */
export function retrieveResearchEvidence(
  query: string,
  books: Book[],
  maxSources = 8,
  maxTotalChars = 7000
): ResearchEvidence[] {
  const cleanQuery = query.trim().slice(0, 500);
  if (!cleanQuery || maxSources < 1 || maxTotalChars < 1) return [];

  const candidates = books.flatMap((book) => {
    if (book.pages.length === 0) return [];
    const hits = retrievePassagesHybrid(cleanQuery, book.pages, book.chapters, 5, 4500);
    const maxScore = Math.max(0, ...hits.map((hit) => hit.score));
    return hits.map((hit, rank) => ({
      book,
      hit,
      // BM25 scores vary with document length. Normalize within each book and
      // add a small rank tie-breaker so one large book cannot crowd out others.
      relevance: maxScore > 0 ? hit.score / maxScore + 1 / (20 + rank) : 0
    }));
  });

  candidates.sort((a, b) => b.relevance - a.relevance);
  const selected: Array<(typeof candidates)[number] & { excerpt: string }> = [];
  const pagesPerBook = new Map<string, Set<number>>();
  const booksSelected = new Map<string, number>();
  let chars = 0;

  for (const item of candidates) {
    const pageSet = pagesPerBook.get(item.book.id) ?? new Set<number>();
    const bookCount = booksSelected.get(item.book.id) ?? 0;
    if (pageSet.has(item.hit.pageNumber) || bookCount >= 3) continue;
    if (selected.length >= maxSources || chars >= maxTotalChars) break;

    const remaining = maxTotalChars - chars;
    if (remaining < 120) break;
    const excerpt = item.hit.excerpt.slice(0, Math.min(1300, remaining));
    selected.push({ ...item, excerpt });
    chars += excerpt.length;
    pageSet.add(item.hit.pageNumber);
    pagesPerBook.set(item.book.id, pageSet);
    booksSelected.set(item.book.id, bookCount + 1);
  }

  return selected.map((item, index) => ({
    id: `S${index + 1}`,
    bookId: item.book.id,
    bookTitle: item.book.title,
    subjectName: item.book.subjectName,
    chapterNumber: item.hit.chapterNumber,
    pageNumber: item.hit.pageNumber,
    excerpt: item.excerpt,
    relevance: item.relevance
  }));
}

export function formatResearchEvidence(evidence: ResearchEvidence[]): string {
  return evidence
    .map((source) =>
      `[${source.id}] ${source.bookTitle} — ${source.subjectName}, Chapter ${source.chapterNumber}, page ${source.pageNumber}\n${source.excerpt}`
    )
    .join('\n\n');
}

/**
 * Audit citation IDs and lexical support.
 *
 * Overlap is only a review signal: a supported claim can be paraphrased with
 * different words, and overlapping words do not prove an inference. The UI
 * therefore calls weak overlap "needs verification" rather than "false".
 */
export function auditResearchCitations(answer: string, evidence: ResearchEvidence[]): CitationAudit {
  const known = new Set(evidence.map((source) => source.id));
  const found = Array.from(answer.matchAll(/\[(S\d+)\]/g), (match) => match[1]);
  const citedEvidenceIds = Array.from(new Set(found.filter((id) => known.has(id))));
  const unknownEvidenceIds = Array.from(new Set(found.filter((id) => !known.has(id))));
  const evidenceTerms = new Map(evidence.map((source) => [source.id, contentTerms(source.excerpt)]));
  const claimAudits: ClaimCitationAudit[] = [];

  for (const sentence of claimSentences(answer)) {
    const ids = Array.from(sentence.matchAll(/\[(S\d+)\]/gi), (match) => match[1]);
    const terms = contentTerms(sentence);
    if (ids.length === 0) {
      if (terms.size >= 3) {
        claimAudits.push({
          sentence: sentence.slice(0, 260),
          citationIds: [],
          support: 'UNCITED',
          matchedTerms: [],
          coveragePercent: 0,
          unverifiedNumbers: []
        });
      }
      continue;
    }

    const knownIds = Array.from(new Set(ids.filter((id) => known.has(id))));
    const hasUnknown = ids.some((id) => !known.has(id));
    const citedTerms = new Set<string>();
    const citedNumbers = new Set<string>();
    for (const id of knownIds) {
      for (const term of evidenceTerms.get(id) ?? []) citedTerms.add(term);
      const cited = evidence.find((source) => source.id === id);
      for (const number of (cited ? canonicalNumbers(cited.excerpt) : [])) citedNumbers.add(number);
    }
    const matchedTerms = Array.from(terms).filter((term) => citedTerms.has(term));
    const coveragePercent = terms.size > 0 ? Math.round((matchedTerms.length / terms.size) * 100) : 0;
    const claimNumbers = canonicalNumbers(
      sentence.replace(/\[(?:S\d+|unverified citation)\]/gi, ' ')
    );
    const unverifiedNumbers = Array.from(new Set(claimNumbers))
      .filter((number) => !citedNumbers.has(number))
      .slice(0, 6);
    claimAudits.push({
      sentence: sentence.slice(0, 260),
      citationIds: Array.from(new Set(ids)),
      support: hasUnknown
        ? 'UNKNOWN_CITATION'
        : matchedTerms.length >= 2 && coveragePercent >= 45 && unverifiedNumbers.length === 0
          ? 'SUPPORTED'
          : 'WEAK_SUPPORT',
      matchedTerms: matchedTerms.slice(0, 8),
      coveragePercent,
      unverifiedNumbers
    });
  }

  return {
    citedEvidenceIds,
    unknownEvidenceIds,
    weakSupportClaimCount: claimAudits.filter((claim) => claim.support === 'WEAK_SUPPORT').length,
    uncitedClaimCount: claimAudits.filter((claim) => claim.support === 'UNCITED').length,
    unknownCitationClaimCount: claimAudits.filter((claim) => claim.support === 'UNKNOWN_CITATION').length,
    claimAudits
  };
}
