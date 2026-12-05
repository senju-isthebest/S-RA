import { describe, expect, it } from 'vitest';
import { buildKnowledgeGraph } from '../src/engine/knowledgeGraph';
import { parseUploadedTextBook } from '../src/engine/textbookEngine';
import type { StudyNote } from '../src/types/sora';

describe('offline knowledge map', () => {
  it('links terms that share source passages and carries page evidence', () => {
    const first = parseUploadedTextBook('Cell Biology', 'Biology', 'Cellular respiration produces ATP in the mitochondria. Energy is stored in chemical bonds.').book;
    first.id = 'book_cells';
    const second = parseUploadedTextBook('Human Physiology', 'Biology', 'Mitochondria support cellular respiration and ATP production. Oxygen enables efficient energy conversion.').book;
    second.id = 'book_human';
    const note: StudyNote = {
      id: 'note_1', bookId: first.id, chapterNumber: 1, linkedPage: 1,
      title: 'Energy review', contentMarkdown: 'ATP stores usable energy for cellular work.', updatedAtMillis: 1
    };

    const graph = buildKnowledgeGraph([first, second], [note]);
    const cellular = graph.nodes.find((node) => node.term === 'cellular');
    expect(cellular?.relatedTerms.some((relation) => relation.term === 'respiration' && relation.sharedPassages >= 2)).toBe(true);
    expect(cellular?.evidence.some((item) => item.bookId === first.id && item.pageNumber === 1)).toBe(true);
    expect(graph.bookCount).toBe(2);
    expect(graph.noteCount).toBe(1);
    expect(graph.passageCount).toBe(3);
  });

  it('handles empty libraries and bounds the number of displayed terms', () => {
    const book = parseUploadedTextBook('Long Notes', 'General', 'learning memory recall practice memory learning recall').book;
    expect(buildKnowledgeGraph([], []).nodes).toEqual([]);
    expect(buildKnowledgeGraph([book], [], 2).nodes).toHaveLength(2);
  });

  it('labels whether each excerpt came from a book page or a saved note', () => {
    const book = parseUploadedTextBook('Cell Biology', 'Biology', 'Mitochondria produce ATP for the cell.').book;
    book.id = 'book_atp';
    const note: StudyNote = {
      id: 'note_atp', bookId: book.id, chapterNumber: 1, linkedPage: 3,
      title: 'ATP review', contentMarkdown: 'ATP is the energy currency used by the cell.', updatedAtMillis: 2
    };

    const graph = buildKnowledgeGraph([book], [note]);
    const atp = graph.nodes.find((node) => node.term === 'atp');
    expect(atp?.bookCount).toBe(1);
    expect(atp?.noteCount).toBe(1);
    const noteEvidence = atp?.evidence.filter((item) => item.sourceKind === 'NOTE');
    expect(noteEvidence).toHaveLength(1);
    expect(noteEvidence?.[0]).toMatchObject({ sourceTitle: 'ATP review', noteId: 'note_atp', pageNumber: 3 });
    expect(atp?.evidence.some((item) => item.sourceKind === 'BOOK' && item.pageNumber === 1)).toBe(true);
  });
});
