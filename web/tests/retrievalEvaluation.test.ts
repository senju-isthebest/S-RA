import { describe, expect, it } from 'vitest';
import { retrievePassagesHybrid } from '../src/engine/semanticRetrieval';
import { retrievePassages } from '../src/engine/textbookEngine';
import type { BookPage, Chapter, RetrievedPassage } from '../src/types/sora';

/**
 * Fixed, offline retrieval evaluation. Queries are chosen to represent real
 * learner phrasing: exact terms, inflection/plural variants, partial phrases,
 * and Arabic definite forms. Relevance is a hand-checked page label, not a
 * model judgement. This guards the production ranker without adding a
 * dependency or shipping evaluation data to the app bundle.
 */
interface EvaluationQuery {
  query: string;
  relevantPages: number[];
  note: string;
}

const englishPages: BookPage[] = [
  { pageNumber: 1, text: 'Photosynthesis happens inside the chloroplast. Chlorophyll pigment absorbs sunlight and turns carbon dioxide and water into glucose and oxygen.' },
  { pageNumber: 2, text: 'Cellular respiration takes place in mitochondria. Glucose is broken down to release usable energy stored as ATP.' },
  { pageNumber: 3, text: 'The plasma membrane is selectively permeable. It controls transport of nutrients and waste in and out of the cell.' },
  { pageNumber: 4, text: 'Ribosomes translate messenger RNA into chains of amino acids to build proteins.' },
  { pageNumber: 5, text: 'Osmosis is the movement of water across a semipermeable membrane from a dilute solution to a concentrated one.' },
  { pageNumber: 6, text: 'The nucleus stores DNA and coordinates inheritance of genetic information.' },
  { pageNumber: 7, text: 'Enzymes catalyze biochemical reactions and can denature at high temperature.' },
  { pageNumber: 8, text: 'The microscope was improved during the seventeenth century and enabled early biological observations.' }
];

const arabicPages: BookPage[] = [
  { pageNumber: 1, text: 'تحتوي الخلايا على الميتوكوندريا التي تنتج الطاقة اللازمة للخلية من خلال التنفس الخلوي.' },
  { pageNumber: 2, text: 'تقع البلاستيدات الخضراء في الخلايا النباتية ويمتص الكلوروفيل ضوء الشمس لصنع السكر.' },
  { pageNumber: 3, text: 'يتحكم الغشاء البلازمي في نقل المواد إلى داخل الخلية وخارجها.' },
  { pageNumber: 4, text: 'تسرع الإنزيمات التفاعلات الكيميائية داخل الخلية وقد تتلف في الحرارة العالية.' }
];

function chaptersFor(pages: BookPage[]): Chapter[] {
  return pages.map((page, index) => ({
    id: `eval_ch_${index + 1}`,
    chapterNumber: index + 1,
    title: `Evaluation chapter ${index + 1}`,
    startPage: page.pageNumber,
    endPage: page.pageNumber,
    summary: ''
  }));
}

const englishQueries: EvaluationQuery[] = [
  { query: 'chloroplasts', relevantPages: [1], note: 'English plural against singular source term' },
  { query: 'mitochondria ATP production', relevantPages: [2], note: 'multi-term English phrase' },
  { query: 'cell membrane controls transport', relevantPages: [3], note: 'partial phrase with common words' },
  { query: 'water across semipermeable membrane', relevantPages: [5], note: 'distinctive concept phrase' },
  { query: 'ribosomes build proteins', relevantPages: [4], note: 'exact English terms' },
  { query: 'genetic information stored in nucleus', relevantPages: [6], note: 'reordered English phrase' }
];

const arabicQueries: EvaluationQuery[] = [
  { query: 'الخلايا', relevantPages: [1, 2, 3, 4], note: 'Arabic definite form' },
  { query: 'بلاستيدات خضراء', relevantPages: [2], note: 'Arabic indefinite query against definite source' },
  { query: 'الإنزيمات', relevantPages: [4], note: 'Arabic definite plural' },
  { query: 'الغشاء البلازمي نقل المواد', relevantPages: [3], note: 'Arabic multi-term phrase' }
];

// A second, unrelated book keeps the evaluation from overfitting the first
// fixture. These pages and relevance labels were hand-checked independently.
const heldOutEnglishPages: BookPage[] = [
  { pageNumber: 1, text: 'A catalyst lowers the activation energy of a chemical reaction and is not consumed by the reaction.' },
  { pageNumber: 2, text: 'Catalysts speed up reactions by providing an alternative pathway with lower activation energy.' },
  { pageNumber: 3, text: 'An acid donates protons, while a base accepts protons in aqueous solutions.' },
  { pageNumber: 4, text: 'The pH scale measures hydrogen ion concentration; a low pH indicates an acidic solution.' },
  { pageNumber: 5, text: 'Exothermic reactions release heat to the surroundings, while endothermic reactions absorb heat.' },
  { pageNumber: 6, text: 'A solution reaches equilibrium when forward and reverse reaction rates become equal.' },
  { pageNumber: 7, text: 'Electrons move through a conductor when a voltage difference creates an electric current.' }
];

const heldOutArabicPages: BookPage[] = [
  { pageNumber: 1, text: 'المحفز يقلل طاقة التنشيط في التفاعل الكيميائي ولا يستهلك أثناء التفاعل.' },
  { pageNumber: 2, text: 'تسرع المحفزات التفاعلات عبر مسار بديل ذي طاقة تنشيط اقل.' },
  { pageNumber: 3, text: 'الحمض يمنح البروتونات بينما القاعدة تستقبل البروتونات في المحاليل المائية.' },
  { pageNumber: 4, text: 'يقيس مقياس الاس الهيدروجيني تركيز ايونات الهيدروجين في المحلول.' },
  { pageNumber: 5, text: 'التفاعلات الطاردة للحرارة تحرر الحرارة بينما التفاعلات الماصة للحرارة تمتصها.' },
  { pageNumber: 6, text: 'يصل المحلول إلى الاتزان عندما تتساوى سرعة التفاعل الأمامي والعكسي.' }
];

const heldOutEnglishQueries: EvaluationQuery[] = [
  { query: 'catalysts lower activation energy', relevantPages: [1, 2], note: 'plural query against singular and plural held-out pages' },
  { query: 'base proton acceptor', relevantPages: [3], note: 'reordered wording and morphology' },
  { query: 'hydrogen ion concentration pH', relevantPages: [4], note: 'distinctive chemistry phrase' },
  { query: 'endothermic reactions absorb heat', relevantPages: [5], note: 'exact held-out phrase' },
  { query: 'electric current voltage conductor', relevantPages: [7], note: 'unseen physics vocabulary' },
  { query: 'equilibrium forward reverse rates', relevantPages: [6], note: 'reordered multi-term phrase' }
];

const heldOutArabicQueries: EvaluationQuery[] = [
  { query: 'المحفزات طاقة التنشيط', relevantPages: [1, 2], note: 'Arabic plural against singular/plural forms in a held-out book' },
  { query: 'القاعدة تستقبل البروتونات', relevantPages: [3], note: 'Arabic exact concept phrase' },
  { query: 'تركيز ايونات الهيدروجين', relevantPages: [4], note: 'Arabic phrase with spelling variants' },
  { query: 'التفاعلات الماصة للحرارة', relevantPages: [5], note: 'Arabic definite form and adjective order' },
  { query: 'سرعة التفاعلين في الاتزان', relevantPages: [6], note: 'reordered Arabic phrase with dual suffix' }
];

type Retriever = (query: string, pages: BookPage[], chapters: Chapter[], topK: number, maxChars: number) => RetrievedPassage[];

function evaluate(retriever: Retriever, pages: BookPage[], queries: EvaluationQuery[]) {
  const chapters = chaptersFor(pages);
  let reciprocalRank = 0;
  let top1 = 0;
  const failures: string[] = [];
  for (const item of queries) {
    const hits = retriever(item.query, pages, chapters, 3, 8000);
    const rank = hits.findIndex((hit) => item.relevantPages.includes(hit.pageNumber));
    if (rank === 0) top1++;
    if (rank >= 0) reciprocalRank += 1 / (rank + 1);
    else failures.push(`${item.query} (${item.note}) -> ${hits.map((hit) => hit.pageNumber).join(', ') || 'no evidence'}`);
  }
  return {
    mrr: reciprocalRank / queries.length,
    p1: top1 / queries.length,
    failures
  };
}

describe('fixed bilingual retrieval evaluation', () => {
  it('improves or matches lexical BM25 on English learner queries', () => {
    const lexical = evaluate(retrievePassages, englishPages, englishQueries);
    const hybrid = evaluate(retrievePassagesHybrid, englishPages, englishQueries);
    // BM25 misses the plural/singular pair; the query set is discriminative.
    expect(lexical.mrr).toBeCloseTo(5 / 6, 5);
    expect(hybrid.mrr).toBe(1);
    expect(hybrid.p1).toBe(1);
    expect(hybrid.mrr).toBeGreaterThan(lexical.mrr);
    expect(hybrid.p1).toBeGreaterThan(lexical.p1);
    expect(hybrid.failures).toEqual([]);
  });

  it('improves or matches lexical BM25 on Arabic learner queries', () => {
    const lexical = evaluate(retrievePassages, arabicPages, arabicQueries);
    const hybrid = evaluate(retrievePassagesHybrid, arabicPages, arabicQueries);
    // BM25 misses the indefinite/definite Arabic form; the set is discriminative.
    expect(lexical.mrr).toBeCloseTo(0.75, 5);
    expect(hybrid.mrr).toBe(1);
    expect(hybrid.p1).toBe(1);
    expect(hybrid.mrr).toBeGreaterThan(lexical.mrr);
    expect(hybrid.p1).toBeGreaterThan(lexical.p1);
    expect(hybrid.failures).toEqual([]);
  });

  it('generalizes to a held-out English book with unseen query types', () => {
    const lexical = evaluate(retrievePassages, heldOutEnglishPages, heldOutEnglishQueries);
    const hybrid = evaluate(retrievePassagesHybrid, heldOutEnglishPages, heldOutEnglishQueries);
    expect(hybrid.mrr).toBeGreaterThanOrEqual(lexical.mrr);
    expect(hybrid.p1).toBeGreaterThanOrEqual(lexical.p1);
    expect(hybrid.failures).toEqual([]);
  });

  it('generalizes to a held-out Arabic book with unseen query types', () => {
    const lexical = evaluate(retrievePassages, heldOutArabicPages, heldOutArabicQueries);
    const hybrid = evaluate(retrievePassagesHybrid, heldOutArabicPages, heldOutArabicQueries);
    expect(hybrid.mrr).toBeGreaterThanOrEqual(lexical.mrr);
    expect(hybrid.p1).toBeGreaterThanOrEqual(lexical.p1);
    expect(hybrid.failures).toEqual([]);
  });
});
