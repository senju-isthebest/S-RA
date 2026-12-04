import type { Book, StudyNote } from '../types/sora';
import { tokenizeBilingual } from './textbookEngine';

export interface KnowledgeEvidence {
  bookId: string;
  bookTitle: string;
  pageNumber: number;
  excerpt: string;
  /** Where this excerpt came from: an imported book page or a saved study note. */
  sourceKind?: 'BOOK' | 'NOTE';
  /** Title of the note when the excerpt comes from a note. */
  sourceTitle?: string;
  /** Saved note identifier when the excerpt comes from a note. */
  noteId?: string;
}

export interface KnowledgeNode {
  term: string;
  occurrences: number;
  passageCount: number;
  relatedTerms: Array<{ term: string; sharedPassages: number }>;
  evidence: KnowledgeEvidence[];
  /** Distinct books that contain the term. */
  bookCount?: number;
  /** Distinct saved notes that contain the term. */
  noteCount?: number;
}

export interface KnowledgeGraph {
  nodes: KnowledgeNode[];
  passageCount: number;
  bookCount: number;
  noteCount: number;
}

/** Build an offline term-co-occurrence map from pages and linked study notes. */
export function buildKnowledgeGraph(books: Book[], notes: StudyNote[], maxNodes = 60): KnowledgeGraph {
  const bookById = new Map(books.map((book) => [book.id, book]));
  const passages: Array<{
    id: string;
    bookId: string;
    bookTitle: string;
    pageNumber: number;
    text: string;
    kind: 'BOOK' | 'NOTE';
    noteTitle?: string;
  }> = [];
  for (const book of books) {
    for (const page of book.pages) {
      if (page.text.trim()) {
        passages.push({
          id: `${book.id}:p${page.pageNumber}`,
          bookId: book.id,
          bookTitle: book.title,
          pageNumber: page.pageNumber,
          text: page.text.slice(0, 12_000),
          kind: 'BOOK'
        });
      }
    }
  }
  for (const note of notes) {
    const book = bookById.get(note.bookId);
    const text = `${note.title}\n${note.contentMarkdown}`.trim();
    if (text) {
      passages.push({
        id: `note:${note.id}`,
        bookId: note.bookId,
        bookTitle: book?.title ?? note.title,
        pageNumber: Math.max(1, note.linkedPage || 1),
        text: text.slice(0, 4000),
        kind: 'NOTE',
        noteTitle: note.title
      });
    }
  }

  const termOccurrences = new Map<string, number>();
  const termPassages = new Map<string, Set<string>>();
  const termEvidence = new Map<string, KnowledgeEvidence[]>();
  const termBooks = new Map<string, Set<string>>();
  const termNotes = new Map<string, Set<string>>();
  const cooccurrence = new Map<string, { left: string; right: string; passages: Set<string> }>();

  for (const passage of passages) {
    const counts = new Map<string, number>();
    for (const term of tokenizeBilingual(passage.text)) counts.set(term, (counts.get(term) ?? 0) + 1);
    const topTerms = Array.from(counts.entries()).sort((a, b) => b[1] - a[1]).slice(0, 12);
    for (const [term, count] of topTerms) {
      termOccurrences.set(term, (termOccurrences.get(term) ?? 0) + count);
      const seenIn = termPassages.get(term) ?? new Set<string>();
      seenIn.add(passage.id);
      termPassages.set(term, seenIn);
      if (passage.kind === 'NOTE') {
        const noteSet = termNotes.get(term) ?? new Set<string>();
        noteSet.add(passage.id);
        termNotes.set(term, noteSet);
      } else {
        const bookSet = termBooks.get(term) ?? new Set<string>();
        bookSet.add(passage.bookId);
        termBooks.set(term, bookSet);
      }
      const evidence = termEvidence.get(term) ?? [];
      if (evidence.length < 4) {
        evidence.push({
          bookId: passage.bookId,
          bookTitle: passage.bookTitle,
          pageNumber: passage.pageNumber,
          excerpt: passage.text.replace(/\s+/g, ' ').slice(0, 280),
          sourceKind: passage.kind,
          ...(passage.noteTitle ? { sourceTitle: passage.noteTitle } : {}),
          ...(passage.kind === 'NOTE' ? { noteId: passage.id.replace(/^note:/, '') } : {})
        });
        termEvidence.set(term, evidence);
      }
    }
    for (let i = 0; i < topTerms.length; i++) {
      for (let j = i + 1; j < topTerms.length; j++) {
        const [left, right] = [topTerms[i][0], topTerms[j][0]].sort();
        const key = `${left}\u0000${right}`;
        const edge = cooccurrence.get(key) ?? { left, right, passages: new Set<string>() };
        edge.passages.add(passage.id);
        cooccurrence.set(key, edge);
      }
    }
  }

  const selectedTerms = Array.from(termOccurrences.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, Math.max(0, maxNodes))
    .map(([term]) => term);
  const selected = new Set(selectedTerms);
  const related = new Map<string, Map<string, number>>();
  for (const edge of cooccurrence.values()) {
    if (!selected.has(edge.left) || !selected.has(edge.right)) continue;
    const count = edge.passages.size;
    const leftTerms = related.get(edge.left) ?? new Map<string, number>();
    const rightTerms = related.get(edge.right) ?? new Map<string, number>();
    leftTerms.set(edge.right, count);
    rightTerms.set(edge.left, count);
    related.set(edge.left, leftTerms);
    related.set(edge.right, rightTerms);
  }

  return {
    nodes: selectedTerms.map((term) => ({
      term,
      occurrences: termOccurrences.get(term) ?? 0,
      passageCount: termPassages.get(term)?.size ?? 0,
      bookCount: termBooks.get(term)?.size ?? 0,
      noteCount: termNotes.get(term)?.size ?? 0,
      relatedTerms: Array.from(related.get(term)?.entries() ?? [])
        .map(([relatedTerm, sharedPassages]) => ({ term: relatedTerm, sharedPassages }))
        .sort((a, b) => b.sharedPassages - a.sharedPassages || a.term.localeCompare(b.term))
        .slice(0, 8),
      evidence: termEvidence.get(term) ?? []
    })),
    passageCount: passages.length,
    bookCount: books.filter((book) => book.pages.some((page) => page.text.trim())).length,
    noteCount: notes.filter((note) => Boolean(note.title.trim() || note.contentMarkdown.trim())).length
  };
}
