import type { ClaimSupport, ResearchEvidence } from '../../src/engine/researchEngine';
import type { ConflictSignal } from '../../src/engine/evidenceConflicts';

/**
 * Author-labeled quality fixtures for the offline research triage engines.
 *
 * These are small, deterministic examples written to expose false positives and
 * false negatives, not a statistically representative corpus. Every conflict
 * case is a pair of excerpts from two different books unless it says otherwise.
 * Citation labels describe whether the claim is genuinely supported by the
 * cited excerpt, so paraphrases the lexical audit cannot see are labelled
 * SUPPORTED on purpose.
 */

export interface ConflictEvalSource {
  bookId: string;
  title: string;
  excerpt: string;
}

export interface ConflictEvalCase {
  id: string;
  note: string;
  sources: ConflictEvalSource[];
  expected: ConflictSignal | 'NONE';
}

export interface CitationEvalCase {
  id: string;
  note: string;
  answer: string;
  sources: Array<{ id: string; excerpt: string }>;
  /** null means the answer contains no reviewable claim at all. */
  expected: ClaimSupport | null;
}

export function toEvidence(
  sources: Array<{ id?: string; excerpt: string; bookId?: string; title?: string }>
): ResearchEvidence[] {
  return sources.map((source, index) => ({
    id: source.id ?? `S${index + 1}`,
    bookId: source.bookId ?? `book_${source.id}`,
    bookTitle: source.title ?? `Book ${source.id}`,
    subjectName: 'Science',
    chapterNumber: 1,
    pageNumber: index + 1,
    excerpt: source.excerpt,
    relevance: 1
  }));
}

export const conflictEvalCases: ConflictEvalCase[] = [
  {
    id: 'negation-english',
    note: 'Direct negation of the same claim.',
    expected: 'NEGATION',
    sources: [
      { bookId: 'a', title: 'Source A', excerpt: 'Mitochondria produce ATP during cellular respiration in animal cells.' },
      { bookId: 'b', title: 'Source B', excerpt: 'Mitochondria do not produce ATP during cellular respiration in animal cells.' }
    ]
  },
  {
    id: 'negation-arabic',
    note: 'Standalone Arabic negation of the same claim.',
    expected: 'NEGATION',
    sources: [
      { bookId: 'a', title: 'Source A', excerpt: 'تنتج الميتوكوندريا الطاقة خلال التنفس الخلوي في الخلايا الحيوانية.' },
      { bookId: 'b', title: 'Source B', excerpt: 'لا تنتج الميتوكوندريا الطاقة خلال التنفس الخلوي في الخلايا الحيوانية.' }
    ]
  },
  {
    id: 'opposing-terms-english',
    note: 'Same subject and condition with opposite direction verbs.',
    expected: 'OPPOSING_TERMS',
    sources: [
      { bookId: 'a', title: 'Source A', excerpt: 'Regular aerobic exercise improves memory retention in healthy older adults.' },
      { bookId: 'b', title: 'Source B', excerpt: 'Regular aerobic exercise reduces memory retention in healthy older adults.' }
    ]
  },
  {
    id: 'opposing-terms-arabic',
    note: 'Arabic direction verbs with the same subject.',
    expected: 'OPPOSING_TERMS',
    sources: [
      { bookId: 'a', title: 'Source A', excerpt: 'يزيد التمرين المنتظم من قوة الذاكرة عند كبار السن الأصحاء.' },
      { bookId: 'b', title: 'Source B', excerpt: 'يقلل التمرين المنتظم من قوة الذاكرة عند كبار السن الأصحاء.' }
    ]
  },
  {
    id: 'opposing-causal',
    note: 'One source says the practice prevents an outcome, the other says it causes it.',
    expected: 'OPPOSING_TERMS',
    sources: [
      { bookId: 'a', title: 'Source A', excerpt: 'Regular hand washing prevents the spread of respiratory infections in crowded schools.' },
      { bookId: 'b', title: 'Source B', excerpt: 'Regular hand washing causes the spread of respiratory infections in crowded schools.' }
    ]
  },
  {
    id: 'different-values',
    note: 'Same measured quantity with the same unit but different values.',
    expected: 'DIFFERENT_VALUES',
    sources: [
      { bookId: 'a', title: 'Source A', excerpt: 'The reaction reaches equilibrium at 25 degrees celsius in the sealed chamber.' },
      { bookId: 'b', title: 'Source B', excerpt: 'The reaction reaches equilibrium at 40 degrees celsius in the sealed chamber.' }
    ]
  },
  {
    id: 'same-book',
    note: 'The same contradiction inside one book is out of scope for cross-source triage.',
    expected: 'NONE',
    sources: [
      { bookId: 'a', title: 'Source A', excerpt: 'Mitochondria produce ATP during cellular respiration in animal cells.' },
      { bookId: 'a', title: 'Source A', excerpt: 'Mitochondria do not produce ATP during cellular respiration in animal cells.' }
    ]
  },
  {
    id: 'neutral-overlap',
    note: 'Shared topic words with no negation, direction, or value tension.',
    expected: 'NONE',
    sources: [
      { bookId: 'a', title: 'Source A', excerpt: 'Photosynthesis converts light energy into chemical energy in plant chloroplasts.' },
      { bookId: 'b', title: 'Source B', excerpt: 'Photosynthesis occurs in the chloroplasts of plant leaf cells.' }
    ]
  },
  {
    id: 'negated-versus-neutral',
    note: 'A negated claim and a neutral claim about the same subject are compatible.',
    expected: 'NONE',
    sources: [
      { bookId: 'a', title: 'Source A', excerpt: 'Mitochondria do not produce ATP during cellular respiration under anaerobic conditions in animal cells.' },
      { bookId: 'b', title: 'Source B', excerpt: 'Mitochondria are organelles found in animal cells and contain their own DNA.' }
    ]
  },
  {
    id: 'different-subjects',
    note: 'Opposing verbs attached to different causes are not a contradiction.',
    expected: 'NONE',
    sources: [
      { bookId: 'a', title: 'Source A', excerpt: 'Regular exercise improves memory retention in healthy adults.' },
      { bookId: 'b', title: 'Source B', excerpt: 'Chronic stress reduces memory retention in healthy adults.' }
    ]
  },
  {
    id: 'unit-mismatch',
    note: 'Different units for the same number are not a measured-value conflict.',
    expected: 'NONE',
    sources: [
      { bookId: 'a', title: 'Source A', excerpt: 'The incubation step lasts 30 minutes for the enzyme sample in the buffer.' },
      { bookId: 'b', title: 'Source B', excerpt: 'The incubation step reaches 30 degrees celsius for the enzyme sample in the buffer.' }
    ]
  },
  {
    id: 'negation-lacks',
    note: 'A privative verb other than "not" contradicts an affirmative claim.',
    expected: 'NEGATION',
    sources: [
      { bookId: 'a', title: 'Source A', excerpt: 'The adult human body produces vitamin C in the liver.' },
      { bookId: 'b', title: 'Source B', excerpt: 'The adult human body lacks the enzyme needed to produce vitamin C in the liver.' }
    ]
  },
  {
    id: 'negation-scope',
    note: 'A condition-scoped negation is still a tension worth surfacing with the caveat.',
    expected: 'NEGATION',
    sources: [
      { bookId: 'a', title: 'Source A', excerpt: 'Plants produce oxygen during photosynthesis in sunlight.' },
      { bookId: 'b', title: 'Source B', excerpt: 'Plants do not produce oxygen during photosynthesis in darkness.' }
    ]
  },
  {
    id: 'balanced-review',
    note: 'A review sentence that already states both directions is not contradicting a one-sided restatement.',
    expected: 'NONE',
    sources: [
      { bookId: 'a', title: 'Source A', excerpt: 'Reviews report that caffeine improves alertness, while other studies report that it reduces alertness in the evening.' },
      { bookId: 'b', title: 'Source B', excerpt: 'Caffeine reduces alertness in the evening for some adults.' }
    ]
  },
  {
    id: 'different-subjects-predicate',
    note: 'Hormones with opposite effects on the same quantity are not a contradiction.',
    expected: 'NONE',
    sources: [
      { bookId: 'a', title: 'Source A', excerpt: 'Insulin lowers blood glucose after meals.' },
      { bookId: 'b', title: 'Source B', excerpt: 'Glucagon raises blood glucose after meals.' }
    ]
  },
  {
    id: 'low-overlap',
    note: 'A stray shared word pair should not be enough to report a conflict.',
    expected: 'NONE',
    sources: [
      { bookId: 'a', title: 'Source A', excerpt: 'The museum east wing closes early during winter storms.' },
      { bookId: 'b', title: 'Source B', excerpt: 'The novel does not include a chapter about winter storms.' }
    ]
  }
];

export const citationEvalCases: CitationEvalCase[] = [
  {
    id: 'supported-exact',
    note: 'Claim repeats the cited passage.',
    expected: 'SUPPORTED',
    answer: 'Mitochondria produce ATP during cellular respiration in animal cells [S1].',
    sources: [{ id: 'S1', excerpt: 'Mitochondria produce ATP during cellular respiration in animal cells.' }]
  },
  {
    id: 'supported-variant',
    note: 'Morphological variants and one connective differ.',
    expected: 'SUPPORTED',
    answer: 'The mitochondria produces ATP through cellular respiration [S1].',
    sources: [{ id: 'S1', excerpt: 'Mitochondria produce ATP during cellular respiration in animal cells.' }]
  },
  {
    id: 'supported-arabic',
    note: 'Arabic claim citing a matching Arabic passage.',
    expected: 'SUPPORTED',
    answer: 'تنتج الميتوكوندريا الطاقة خلال التنفس الخلوي [S1].',
    sources: [{ id: 'S1', excerpt: 'تنتج الميتوكوندريا الطاقة خلال التنفس الخلوي في الخلايا الحيوانية.' }]
  },
  {
    id: 'supported-multi-citation',
    note: 'Two cited passages together cover the claim.',
    expected: 'SUPPORTED',
    answer: 'Animal cells contain mitochondria that generate ATP through respiration [S1][S2].',
    sources: [
      { id: 'S1', excerpt: 'Animal cells contain mitochondria in their cytoplasm.' },
      { id: 'S2', excerpt: 'Mitochondria generate ATP through respiration in living cells.' }
    ]
  },
  {
    id: 'weak-off-topic',
    note: 'A real citation attached to an unrelated claim.',
    expected: 'WEAK_SUPPORT',
    answer: 'Roman aqueducts supplied water to major cities across the empire [S1].',
    sources: [{ id: 'S1', excerpt: 'Mitochondria produce ATP during cellular respiration in animal cells.' }]
  },
  {
    id: 'uncited-claim',
    note: 'A substantial claim with no citation at all.',
    expected: 'UNCITED',
    answer: 'Photosynthesis converts light energy into chemical energy inside chloroplasts.',
    sources: [{ id: 'S1', excerpt: 'Chloroplasts contain chlorophyll and absorb light energy.' }]
  },
  {
    id: 'unknown-citation',
    note: 'The claim cites a source ID that was not retrieved.',
    expected: 'UNKNOWN_CITATION',
    answer: 'Ribosomes assemble proteins from amino acids inside living cells [S9].',
    sources: [{ id: 'S1', excerpt: 'Ribosomes assemble proteins from amino acids inside living cells.' }]
  },
  {
    id: 'unknown-with-known',
    note: 'One known and one unknown citation must not be reported as supported.',
    expected: 'UNKNOWN_CITATION',
    answer: 'Mitochondria produce ATP during cellular respiration in animal cells [S1][S9].',
    sources: [{ id: 'S1', excerpt: 'Mitochondria produce ATP during cellular respiration in animal cells.' }]
  },
  {
    id: 'paraphrase-miss',
    note: 'Genuinely supported paraphrase that shares few surface terms.',
    expected: 'SUPPORTED',
    answer: 'The 1918 agreement concluded hostilities and redrew central European boundaries [S1].',
    sources: [{ id: 'S1', excerpt: 'The treaty ended the war in 1918 and reshaped the borders of central Europe.' }]
  },
  {
    id: 'supported-number-match',
    note: 'A numeric claim whose value appears in the cited passage.',
    expected: 'SUPPORTED',
    answer: 'The treatment reduced symptoms in 40 percent of participants [S1].',
    sources: [{ id: 'S1', excerpt: 'The treatment reduced symptoms in 40 percent of participants.' }]
  },
  {
    id: 'supported-arabic-indic-number',
    note: 'Arabic-Indic numerals in the source match ASCII numerals in the claim.',
    expected: 'SUPPORTED',
    answer: 'انخفضت الأعراض لدى 40 بالمئة من المشاركين [S1].',
    sources: [{ id: 'S1', excerpt: 'انخفضت الأعراض لدى ٤٠ بالمئة من المشاركين خلال التجربة.' }]
  },
  {
    id: 'number-not-in-source',
    note: 'A precise figure that the cited passage does not contain.',
    expected: 'WEAK_SUPPORT',
    answer: 'The treatment reduced symptoms in 92 percent of participants [S1].',
    sources: [{ id: 'S1', excerpt: 'The treatment reduced symptoms in most participants.' }]
  },
  {
    id: 'heading-plus-claim',
    note: 'A markdown heading is not counted; the claim after it is audited.',
    expected: 'SUPPORTED',
    answer: '# Answer\nMitochondria produce ATP during cellular respiration in animal cells [S1].',
    sources: [{ id: 'S1', excerpt: 'Mitochondria produce ATP during cellular respiration in animal cells.' }]
  },
  {
    id: 'no-reviewable-claim',
    note: 'A short fragment is not a claim and should not be audited.',
    expected: null,
    answer: 'See [S1].',
    sources: [{ id: 'S1', excerpt: 'Mitochondria produce ATP during cellular respiration in animal cells.' }]
  }
];
