import { useMemo, useState } from 'react';
import { buildKnowledgeGraph } from '../engine/knowledgeGraph';
import type { AppLanguage, Book, StudyNote } from '../types/sora';

export function KnowledgeUniverse({ books, notes, lang, onOpenEvidence, onOpenNote }: {
  books: Book[];
  notes: StudyNote[];
  lang: AppLanguage;
  onOpenEvidence: (bookId: string, pageNumber: number) => void;
  onOpenNote?: (noteId: string) => void;
}) {
  const ar = lang === 'ar';
  const graph = useMemo(() => buildKnowledgeGraph(books, notes), [books, notes]);
  const [query, setQuery] = useState('');
  const [selectedTerm, setSelectedTerm] = useState('');
  const filteredNodes = useMemo(() => {
    const term = query.trim().toLocaleLowerCase();
    return graph.nodes.filter((node) => !term || node.term.includes(term));
  }, [graph.nodes, query]);
  const selected = filteredNodes.find((node) => node.term === selectedTerm) ?? filteredNodes[0];

  return (
    <section className="universe-page" dir={ar ? 'rtl' : 'ltr'}>
      <header className="universe-hero">
        <div>
          <p className="universe-eyebrow">{ar ? 'مساحة المعرفة الشخصية' : 'YOUR PERSONAL KNOWLEDGE SPACE'}</p>
          <h2>{ar ? 'كون المعرفة' : 'Knowledge Universe'}</h2>
          <p>{ar
            ? 'خريطة محلية تربط المصطلحات التي تظهر معاً في صفحات كتبك وملاحظاتك.'
            : 'A local map of terms that appear together across your book pages and study notes.'}</p>
        </div>
        <div className="universe-stats" aria-label={ar ? 'مصادر الخريطة' : 'Map sources'}>
          <span><strong>{graph.nodes.length}</strong>{ar ? 'مصطلحاً' : 'terms'}</span>
          <span><strong>{graph.passageCount}</strong>{ar ? 'مقطعاً' : 'passages'}</span>
          <span><strong>{graph.noteCount}</strong>{ar ? 'ملاحظة' : 'notes'}</span>
        </div>
      </header>

      {graph.nodes.length === 0 ? (
        <div className="card universe-empty">
          <span aria-hidden="true">◎</span>
          <h2>{ar ? 'ابدأ ببناء خريطتك' : 'Your map starts with your materials'}</h2>
          <p className="muted">{ar
            ? 'أضف كتاباً يحتوي على نص أو ملاحظة دراسية؛ تُحلل الخريطة محلياً على هذا الجهاز.'
            : 'Add a book with readable text or a study note. The map is computed locally on this device.'}</p>
        </div>
      ) : (
        <div className="universe-layout">
          <aside className="card universe-term-panel">
            <label htmlFor="universe-search">{ar ? 'ابحث في المصطلحات' : 'Find a term'}</label>
            <input id="universe-search" type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={ar ? 'مثال: الطاقة' : 'For example: energy'} />
            <div className="universe-term-list" role="list" aria-label={ar ? 'مصطلحات من موادك' : 'Terms from your materials'}>
              {filteredNodes.map((node) => (
                <div role="listitem" key={node.term}>
                  <button
                    type="button"
                    aria-pressed={selected?.term === node.term}
                    className={`universe-term ${selected?.term === node.term ? 'active' : ''}`}
                    onClick={() => setSelectedTerm(node.term)}
                  >
                    <span>{node.term}</span>
                    <small>{node.passageCount} {ar ? 'مقطع' : 'passages'}</small>
                  </button>
                </div>
              ))}
              {filteredNodes.length === 0 && <p className="muted">{ar ? 'لا توجد نتائج.' : 'No matching terms.'}</p>}
            </div>
          </aside>

          {selected && (
            <div className="card universe-detail">
              <div className="universe-term-title">
                <div><span className="universe-eyebrow">{ar ? 'مصطلح موثق في موادك' : 'TERM IN YOUR MATERIALS'}</span><h2>{selected.term}</h2></div>
                <span className="badge">{selected.occurrences} {ar ? 'ظهور' : 'mentions'}</span>
              </div>
              <p className="universe-provenance">
                {ar
                  ? `ظهر في ${selected.bookCount ?? 0} كتاب و${selected.noteCount ?? 0} ملاحظة.`
                  : `Found in ${selected.bookCount ?? 0} book${(selected.bookCount ?? 0) === 1 ? '' : 's'} and ${selected.noteCount ?? 0} saved note${(selected.noteCount ?? 0) === 1 ? '' : 's'}.`}
              </p>

              <section aria-labelledby="universe-related-title">
                <h3 id="universe-related-title">{ar ? 'مصطلحات تظهر معه' : 'Appears alongside'}</h3>
                {selected.relatedTerms.length === 0 ? <p className="muted">{ar ? 'لا توجد روابط ضمن المقاطع المتاحة.' : 'No shared-passage links in the available material.'}</p> : (
                  <div className="universe-related-list">
                    {selected.relatedTerms.map((relation) => (
                      <button type="button" className="universe-related" key={relation.term} onClick={() => { setQuery(''); setSelectedTerm(relation.term); }}>
                        <span>{relation.term}</span><small>{relation.sharedPassages} {ar ? 'مقطع مشترك' : 'shared passages'}</small>
                      </button>
                    ))}
                  </div>
                )}
              </section>

              <section aria-labelledby="universe-evidence-title">
                <h3 id="universe-evidence-title">{ar ? 'المقاطع الداعمة' : 'Source passages'}</h3>
                <div className="universe-evidence-list">
                  {selected.evidence.map((evidence, index) => (
                    <article className="universe-evidence" key={`${evidence.bookId}:${evidence.pageNumber}:${index}`}>
                      {evidence.sourceKind === 'NOTE' ? (
                        <div className="row-wrap universe-evidence-provenance">
                          <span className="badge">{ar ? 'ملاحظة' : 'Note'}</span>
                          <strong>{evidence.sourceTitle || (ar ? 'ملاحظة محفوظة' : 'Saved note')}</strong>
                          {onOpenNote && evidence.noteId && (
                            <button type="button" className="text-link" onClick={() => onOpenNote(evidence.noteId as string)}>
                              {ar ? 'افتح الملاحظة' : 'Open note'}
                            </button>
                          )}
                          <button type="button" className="text-link" onClick={() => onOpenEvidence(evidence.bookId, evidence.pageNumber)}>
                            {ar ? `الصفحة المرتبطة p.${evidence.pageNumber}` : `Linked page p.${evidence.pageNumber}`}
                          </button>
                        </div>
                      ) : (
                        <button type="button" className="research-source-link" onClick={() => onOpenEvidence(evidence.bookId, evidence.pageNumber)}>
                          {evidence.bookTitle} · p.{evidence.pageNumber}
                        </button>
                      )}
                      <p>{evidence.excerpt}</p>
                    </article>
                  ))}
                </div>
              </section>
            </div>
          )}
        </div>
      )}

      <p className="universe-method-note">{ar
        ? 'طريقة الربط: مصطلحان يرتبطان عندما يوجدان في الصفحة أو الملاحظة نفسها. هذه خريطة تكرار محلية وليست حكماً بأن العلاقة سببية أو دلالية.'
        : 'Connection method: two terms link when they occur on the same page or note. This is a local co-occurrence map, not a claim that the relationship is causal or semantic.'}</p>
    </section>
  );
}
