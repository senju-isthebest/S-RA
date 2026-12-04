import type { BookPage, Chapter, RetrievedPassage } from '../types/sora';
import { normalizeBilingual, retrievePassages, tokenizeBilingual } from './textbookEngine';

/**
 * Offline semantic retrieval helpers.
 *
 * No embedding model or network service is required. The approach combines:
 *  - bilingual light stemming (Arabic prefixes/suffixes, common English inflections)
 *  - character-trigram fuzzy matching for spelling and morphological variants
 *  - pseudo-relevance expansion from the strongest lexical passages
 *  - BM25 scoring and a phrase-coverage bonus
 *
 * Expansion is derived only from the local corpus and is surfaced to the UI so
 * learners can see which related terms influenced retrieval. If expansion
 * produces nothing useful, callers can fall back to plain BM25.
 */

const AR_PREFIXES = ['وال', 'بال', 'كال', 'فال', 'ال', 'لل', 'و', 'ب', 'ك', 'ل', 'ف'];
const AR_SUFFIXES = ['ها', 'هم', 'هن', 'كم', 'كن', 'نا', 'ات', 'ون', 'ين', 'يه'];
const EN_SUFFIXES = ['ingly', 'edly', 'ing', 'ies', 'ers', 'ed', 'es', 'ly', 's'];

function stemEnglish(token: string): string {
  for (const suffix of EN_SUFFIXES) {
    if (token.endsWith(suffix) && token.length - suffix.length >= 3) {
      if (suffix === 'ies') return `${token.slice(0, -3)}y`;
      if (suffix === 's' && token.endsWith('ss')) return token;
      return token.slice(0, -suffix.length);
    }
  }
  return token;
}

function stemArabic(token: string): string {
  let value = token;
  for (const prefix of AR_PREFIXES) {
    if (value.startsWith(prefix) && value.length - prefix.length >= 3) {
      value = value.slice(prefix.length);
      break;
    }
  }
  for (const suffix of AR_SUFFIXES) {
    if (value.endsWith(suffix) && value.length - suffix.length >= 3) {
      value = value.slice(0, -suffix.length);
      break;
    }
  }
  // Normalization converts ة to ه. Removing a trailing ه is a light plural /
  // feminine-form fold, but only when enough consonants remain.
  if (value.endsWith('ه') && value.length > 3) value = value.slice(0, -1);
  return value;
}

export function stemSemanticToken(token: string): string {
  const normalized = normalizeBilingual(token);
  if (!normalized) return '';
  if (/^[\p{Script=Arabic}\p{N}]+$/u.test(normalized)) return stemArabic(normalized);
  return stemEnglish(normalized);
}

export function tokenizeSemantic(raw: string): string[] {
  return Array.from(new Set(tokenizeBilingual(raw).map(stemSemanticToken).filter((token) => token.length >= 2)));
}

function trigrams(value: string): Set<string> {
  const padded = `  ${value}  `;
  const grams = new Set<string>();
  for (let index = 0; index < padded.length - 2; index++) grams.add(padded.slice(index, index + 3));
  return grams;
}

function trigramSimilarity(left: string, right: string): number {
  if (!left || !right) return 0;
  const a = trigrams(left);
  const b = trigrams(right);
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const gram of a) if (b.has(gram)) intersection++;
  return intersection / (a.size + b.size - intersection);
}

interface SemanticChunk {
  chapterNumber: number;
  pageNumber: number;
  excerpt: string;
  normalized: string;
  tf: Map<string, number>;
  length: number;
}

interface ScoredChunk {
  chunk: SemanticChunk;
  score: number;
  matchedQueryTerms: number;
}

function buildChunks(pages: BookPage[], chapters: Chapter[]): SemanticChunk[] {
  const chunks: SemanticChunk[] = [];
  for (const page of pages) {
    const text = page.text.trim();
    if (!text) continue;
    const chapter = chapters.find((candidate) => page.pageNumber >= candidate.startPage && page.pageNumber <= candidate.endPage);
    for (let index = 0; index < text.length; index += 780) {
      const excerpt = text.slice(index, index + 950).trim();
      if (!excerpt) continue;
      const tokens = tokenizeBilingual(excerpt).map(stemSemanticToken).filter((token) => token.length >= 2);
      if (tokens.length === 0) continue;
      const tf = new Map<string, number>();
      for (const token of tokens) tf.set(token, (tf.get(token) ?? 0) + 1);
      chunks.push({
        chapterNumber: chapter?.chapterNumber ?? 0,
        pageNumber: page.pageNumber,
        excerpt,
        normalized: normalizeBilingual(excerpt),
        tf,
        length: tokens.length
      });
    }
  }
  return chunks;
}

function buildVariants(queryTokens: string[], vocabulary: string[]): Map<string, number> {
  const variants = new Map<string, number>();
  for (const token of queryTokens) variants.set(token, 1);
  for (const token of queryTokens) {
    for (const candidate of vocabulary) {
      if (candidate === token) continue;
      const similarity = trigramSimilarity(token, candidate);
      if (similarity >= 0.58) {
        variants.set(candidate, Math.max(variants.get(candidate) ?? 0, 0.35 + similarity * 0.3));
      }
    }
  }
  return variants;
}

function scoreChunks(
  chunks: SemanticChunk[],
  variants: Map<string, number>,
  documentFrequency: Map<string, number>,
  averageLength: number,
  normalizedQuery: string
): ScoredChunk[] {
  const queryTerms = new Set(variants.keys());
  const k1 = 1.5;
  const b = 0.75;
  return chunks.map((chunk) => {
    let score = 0;
    let matchedQueryTerms = 0;
    for (const [term, weight] of variants.entries()) {
      const frequency = chunk.tf.get(term) ?? 0;
      if (frequency === 0) continue;
      if (weight >= 0.95) matchedQueryTerms++;
      const df = documentFrequency.get(term) ?? 0;
      const idf = Math.log(1 + (chunks.length - df + 0.5) / (df + 0.5));
      const numerator = frequency * (k1 + 1);
      const denominator = frequency + k1 * (1 - b + (b * chunk.length) / Math.max(1, averageLength));
      score += weight * idf * (numerator / denominator);
    }
    if (normalizedQuery.length >= 4 && chunk.normalized.includes(normalizedQuery)) score += 3;
    // Reward coverage of the original query rather than only one rare term.
    const originalTerms = Array.from(queryTerms).filter((term) => variants.get(term) === 1);
    if (originalTerms.length > 0) {
      const covered = originalTerms.filter((term) => (chunk.tf.get(term) ?? 0) > 0).length;
      score += (covered / originalTerms.length) * 1.2;
      matchedQueryTerms = Math.max(matchedQueryTerms, covered);
    }
    return { chunk, score, matchedQueryTerms };
  }).filter((item) => item.score > 0);
}

function expandFromTopChunks(
  top: ScoredChunk[],
  variants: Map<string, number>,
  documentFrequency: Map<string, number>,
  chunkCount: number
): string[] {
  const counts = new Map<string, number>();
  for (const item of top.slice(0, 4)) {
    for (const [term, frequency] of item.chunk.tf.entries()) {
      if (variants.has(term) || term.length < 3) continue;
      counts.set(term, (counts.get(term) ?? 0) + frequency);
    }
  }
  return Array.from(counts.entries())
    .map(([term, frequency]) => {
      const df = documentFrequency.get(term) ?? 1;
      const idf = Math.log(1 + (chunkCount - df + 0.5) / (df + 0.5));
      return { term, weight: frequency * Math.max(0.1, idf) };
    })
    .filter((entry) => entry.weight > 0)
    .sort((a, b) => b.weight - a.weight || a.term.localeCompare(b.term))
    .slice(0, 3)
    .map((entry) => entry.term);
}

export function retrievePassagesSemantic(
  query: string,
  pages: BookPage[],
  chapters: Chapter[],
  topK = 5,
  maxTotalChars = 6500
): RetrievedPassage[] {
  const cleanQuery = query.trim().slice(0, 500);
  if (!cleanQuery || pages.length === 0) return [];
  const queryTokens = tokenizeSemantic(cleanQuery);
  if (queryTokens.length === 0) return [];

  const chunks = buildChunks(pages, chapters);
  if (chunks.length === 0) return [];

  const documentFrequency = new Map<string, number>();
  for (const chunk of chunks) {
    for (const term of chunk.tf.keys()) documentFrequency.set(term, (documentFrequency.get(term) ?? 0) + 1);
  }
  const vocabulary = Array.from(documentFrequency.keys());
  const averageLength = chunks.reduce((sum, chunk) => sum + chunk.length, 0) / chunks.length;
  const normalizedQuery = normalizeBilingual(cleanQuery);
  const baseVariants = buildVariants(queryTokens, vocabulary);

  const initial = scoreChunks(chunks, baseVariants, documentFrequency, averageLength, normalizedQuery)
    .sort((a, b) => b.score - a.score);
  if (initial.length === 0) return [];

  // Pseudo-relevance feedback: related local concepts are learned only from the
  // strongest matching passages. This does not call an embedding model and does
  // not introduce outside knowledge.
  const expandedTerms = expandFromTopChunks(initial.slice(0, 4), baseVariants, documentFrequency, chunks.length);
  const variants = new Map(baseVariants);
  for (const term of expandedTerms) variants.set(term, Math.max(variants.get(term) ?? 0, 0.35));

  const rescored = scoreChunks(chunks, variants, documentFrequency, averageLength, normalizedQuery)
    .sort((a, b) => b.score - a.score || b.matchedQueryTerms - a.matchedQueryTerms);

  const selected: RetrievedPassage[] = [];
  let totalChars = 0;
  for (const item of rescored) {
    if (selected.length >= topK) break;
    const remaining = maxTotalChars - totalChars;
    if (remaining <= 80) break;
    const excerpt = item.chunk.excerpt.length <= remaining
      ? item.chunk.excerpt
      : `${item.chunk.excerpt.slice(0, remaining - 1)}…`;
    selected.push({
      chapterNumber: item.chunk.chapterNumber,
      pageNumber: item.chunk.pageNumber,
      score: item.score,
      excerpt,
      expandedTerms: expandedTerms.slice(),
      queryCoveragePercent: queryTokens.length > 0
        ? Math.min(100, Math.round((item.matchedQueryTerms / queryTokens.length) * 100))
        : 0
    });
    totalChars += excerpt.length;
  }
  return selected;
}

/**
 * Hybrid retrieval with a guaranteed lexical fallback.
 *
 * Semantic scoring is preferred because it tolerates morphology and spelling
 * variants. If it yields nothing (for example a query made only of stopwords
 * after stemming), the original BM25 retriever is used instead so behaviour
 * never regresses to an empty evidence set.
 */
export function retrievePassagesHybrid(
  query: string,
  pages: BookPage[],
  chapters: Chapter[],
  topK = 5,
  maxTotalChars = 6500
): RetrievedPassage[] {
  const semantic = retrievePassagesSemantic(query, pages, chapters, topK, maxTotalChars);
  if (semantic.length > 0) return semantic;
  return retrievePassages(query, pages, chapters, topK, maxTotalChars);
}
