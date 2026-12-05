import type { ResearchEvidence } from './researchEngine';
import { normalizeBilingual } from './textbookEngine';
import { tokenizeSemantic } from './semanticRetrieval';

/**
 * Offline, bounded "possible conflict" detector.
 *
 * This is deliberately a triage aid, not a fact checker. It compares only
 * retrieved excerpts from different books, requires shared content terms, and
 * reports negation, opposing direction words, or different measured values.
 * Every result includes a caveat because differing definitions, dates, scopes,
 * or conditions can explain the same surface-level tension.
 */

export type ConflictSignal = 'NEGATION' | 'OPPOSING_TERMS' | 'DIFFERENT_VALUES';

export interface EvidenceConflict {
  id: string;
  signal: ConflictSignal;
  evidenceIds: [string, string];
  bookTitles: [string, string];
  sharedTerms: string[];
  claimA: string;
  claimB: string;
  confidence: 'LOW' | 'MODERATE';
  priorityScore: number;
}

const CONFLICT_STOPWORDS = new Set([
  'also', 'across', 'after', 'before', 'because', 'between', 'during', 'each',
  'evidence', 'example', 'following', 'however', 'include', 'including',
  'inside', 'instead', 'itself', 'other', 'others', 'same', 'several',
  'similar', 'source', 'sources', 'study', 'studies', 'such', 'their',
  'therefore', 'these', 'those', 'throughout', 'within', 'whereas', 'dur',
  'التي', 'الذي', 'هذه', 'هذا', 'ذلك', 'لكن', 'لذلك', 'ايضا', 'ايضاً',
  'حيث', 'حسب', 'وفقا', 'وفقاً', 'مصدر', 'مصادر', 'دليل', 'ادله'
]);

const NEGATION_RE = /\b(not|no|never|cannot|can't|doesn't|isn't|aren't|without|lacks?|lacking|unable|absent|neither|nor|none|fails?\s+to)\b/i;
const ARABIC_NEGATION_RE = /(?:^|[\s،؛:.,!?])(لا|ليس|لم|لن|غير|بدون)(?=$|[\s،؛:.,!?])/u;

const OPPOSITE_PAIRS: Array<{ left: RegExp; right: RegExp }> = [
  {
    left: /\b(increas\w*|higher|more|improv\w*|beneficial|safe|faster|stronger|positive)\b/i,
    right: /\b(decreas\w*|lower|less|reduc\w*|harmful|unsafe|slower|weaker|negative)\b/i
  },
  {
    left: /\b(caus\w*|produc\w*|promot\w*|support\w*|enabl\w*)\b/i,
    right: /\b(prevent\w*|inhibit\w*|suppress\w*|block\w*)\b/i
  },
  {
    left: /(يزيد|تزيد|زيادة|اعلي|اكبر|يحسن|تحسن|تحسين|مفيد|نافع|امن)/u,
    right: /(يقل|تقل|انخفاض|اقل|يضعف|ضعف|تدهور|ضار|مضر|خطر)/u
  }
];

const MEASURE_RE = /(\d+(?:\.\d+)?)\s*(%|percent|percentage|degrees?|°\s*c|celsius|milligrams?|mg|kilograms?|kg|kilometers?|km|minutes?|hours?|days?|years?)/gi;

function contentTerms(raw: string): Set<string> {
  return new Set(tokenizeSemantic(raw).filter((term) =>
    term.length >= 3 && !CONFLICT_STOPWORDS.has(term) && !/^\d+$/.test(term)));
}

function splitSentences(raw: string): string[] {
  return raw
    .split(/\n+|[.!?؟。؛]+/u)
    .map((part) => part.trim())
    .filter((part) => part.length >= 25)
    .slice(0, 20);
}

function bestSentencePair(left: string[], right: string[]): {
  left: string;
  right: string;
  shared: number;
  jaccard: number;
} {
  let best = { left: '', right: '', shared: 0, jaccard: 0 };
  for (const leftSentence of left) {
    const leftTerms = contentTerms(leftSentence);
    for (const rightSentence of right) {
      const rightTerms = contentTerms(rightSentence);
      let shared = 0;
      for (const term of leftTerms) if (rightTerms.has(term)) shared++;
      const union = new Set([...leftTerms, ...rightTerms]).size;
      const jaccard = union > 0 ? shared / union : 0;
      if (shared > best.shared || (shared === best.shared && jaccard > best.jaccard)) {
        best = { left: leftSentence, right: rightSentence, shared, jaccard };
      }
    }
  }
  return best;
}

function hasNegation(text: string): boolean {
  const normalized = normalizeBilingual(text);
  return NEGATION_RE.test(text) || ARABIC_NEGATION_RE.test(normalized);
}

function hasOppositeDirection(left: string, right: string): boolean {
  return OPPOSITE_PAIRS.some((pair) =>
    (pair.left.test(left) && pair.right.test(right)) || (pair.right.test(left) && pair.left.test(right)));
}

interface Measure { value: number; unit: string }

function measures(text: string): Measure[] {
  const values: Measure[] = [];
  for (const match of text.matchAll(MEASURE_RE)) {
    const value = Number(match[1]);
    const rawUnit = normalizeBilingual(match[2]);
    if (!Number.isFinite(value)) continue;
    let unit = rawUnit.replace(/s$/, '');
    if (unit === 'percent' || unit === 'percentage' || unit === '%') unit = 'percent';
    else if (unit === 'degree' || unit === 'c' || unit === 'celsius') unit = 'degree';
    else if (unit === 'milligram' || unit === 'mg') unit = 'mg';
    else if (unit === 'kilogram' || unit === 'kg') unit = 'kg';
    else if (unit === 'kilometer' || unit === 'km') unit = 'km';
    values.push({ value, unit });
  }
  return values;
}

function detectSignal(left: string, right: string): ConflictSignal | null {
  if (hasNegation(left) !== hasNegation(right)) return 'NEGATION';
  if (hasOppositeDirection(normalizeBilingual(left), normalizeBilingual(right))) return 'OPPOSING_TERMS';
  const leftValues = measures(left);
  const rightValues = measures(right);
  for (const a of leftValues) {
    for (const b of rightValues) {
      if (a.unit === b.unit && a.value !== b.value) return 'DIFFERENT_VALUES';
    }
  }
  return null;
}

/** Find a small, explainable set of possible tensions across retrieved books. */
export function detectEvidenceConflicts(evidence: ResearchEvidence[], limit = 6): EvidenceConflict[] {
  if (!Array.isArray(evidence) || evidence.length < 2 || limit < 1) return [];
  const conflicts: EvidenceConflict[] = [];

  for (let leftIndex = 0; leftIndex < evidence.length; leftIndex++) {
    for (let rightIndex = leftIndex + 1; rightIndex < evidence.length; rightIndex++) {
      const left = evidence[leftIndex];
      const right = evidence[rightIndex];
      if (left.bookId === right.bookId) continue;

      const leftTerms = contentTerms(left.excerpt);
      const rightTerms = contentTerms(right.excerpt);
      const sharedTerms = Array.from(leftTerms).filter((term) => rightTerms.has(term));
      if (sharedTerms.length < 2) continue;

      const pair = bestSentencePair(splitSentences(left.excerpt), splitSentences(right.excerpt));
      if (pair.shared < 2) continue;
      // A signal on loosely related sentences is usually a false alarm: a
      // negated claim can coexist with a neutral claim about the same subject.
      if (pair.jaccard < 0.5) continue;
      const signal = detectSignal(pair.left, pair.right);
      if (!signal) continue;

      const confidence: EvidenceConflict['confidence'] = sharedTerms.length >= 4 && pair.shared >= 2
        ? 'MODERATE'
        : 'LOW';
      const priorityScore = Math.round((sharedTerms.length * 3 + pair.shared * 2 +
        (signal === 'DIFFERENT_VALUES' ? 6 : 4)) * 10) / 10;
      conflicts.push({
        id: `${left.id}_${right.id}_${signal}`,
        signal,
        evidenceIds: [left.id, right.id],
        bookTitles: [left.bookTitle, right.bookTitle],
        sharedTerms: sharedTerms.slice(0, 8),
        claimA: pair.left.slice(0, 280),
        claimB: pair.right.slice(0, 280),
        confidence,
        priorityScore
      });
    }
  }

  return conflicts
    .sort((a, b) => b.priorityScore - a.priorityScore || a.id.localeCompare(b.id))
    .slice(0, Math.min(limit, 12));
}
