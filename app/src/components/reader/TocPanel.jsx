import React from 'react';
import {
  Bookmark,
  BookOpen,
  Highlighter,
  Pencil,
  Plus,
  StickyNote,
  Trash2,
  X,
} from 'lucide-react';
import { coverForBook } from '../../lib/covers.js';
import { relativeDate, truncate } from '../../lib/utils.js';

export default function TocPanel({
  book,
  kind,
  toc,
  sections,
  bookmarks,
  annotations,
  currentSection,
  currentPageIndex,
  pageCount,
  fixedPage,
  fixedTotal,
  tab,
  setTab,
  onClose,
  onSelectSection,
  onSelectFixed,
  onSelectBookmark,
  onDeleteBookmark,
  onSelectAnnotation,
  onEditAnnotation,
  onDeleteAnnotation,
  onAddPageNote,
}) {
  const isFlow = kind === 'flow';
  const entries = toc?.length
    ? toc
    : (sections || []).map((section, index) => ({
        title: section.title || `第 ${index + 1} 节`,
        sectionIndex: index,
        level: 1,
      }));
  const notes = [...(annotations || [])].sort(
    (a, b) => (b.createdAt || 0) - (a.createdAt || 0),
  );
  const pageNumbers = Array.from({ length: Math.min(fixedTotal || 0, 2000) }, (_, index) => index);
  const currentProgress = fixedTotal ? ((fixedPage + 1) / fixedTotal) * 100 : 0;

  return (
    <aside className="reader-side-panel reader-side-panel--left" aria-label="目录、书签与笔记">
      <header className="side-panel-head toc-panel-head">
        <div>
          <span className="side-panel-kicker">{isFlow ? 'CONTENTS' : 'PAGES'}</span>
          <h2>{isFlow ? '目录' : kind === 'pdf' ? '页面' : '画页'}</h2>
        </div>
        <button type="button" className="icon-button" onClick={onClose} aria-label="关闭目录">
          <X size={18} />
        </button>
      </header>

      <div className="toc-book-line">
        <img src={coverForBook(book)} alt="" />
        <div>
          <strong>{book.title}</strong>
          <span>{book.author}</span>
        </div>
        <span className="toc-book-format">{book.format}</span>
      </div>

      <div className="toc-tabs">
        <button
          type="button"
          className={tab === 'toc' ? 'is-active' : ''}
          onClick={() => setTab('toc')}
          title={isFlow ? '章节' : '页码'}
          aria-label={isFlow ? '章节' : '页码'}
        >
          <BookOpen size={15} />
        </button>
        <button
          type="button"
          className={tab === 'bookmarks' ? 'is-active' : ''}
          onClick={() => setTab('bookmarks')}
          title="书签"
          aria-label="书签"
        >
          <Bookmark size={15} />
          {bookmarks.length ? <span>{bookmarks.length}</span> : null}
        </button>
        <button
          type="button"
          className={tab === 'notes' ? 'is-active' : ''}
          onClick={() => setTab('notes')}
          title="笔记"
          aria-label="笔记"
        >
          <Highlighter size={15} />
          {notes.length ? <span>{notes.length}</span> : null}
        </button>
      </div>

      <div className="toc-scroll">
        {tab === 'toc' ? (
          isFlow ? (
            <div className="toc-list">
              {entries.map((entry, index) => {
                const active = entry.sectionIndex === currentSection;
                return (
                  <button
                    type="button"
                    key={`${entry.sectionIndex}-${entry.title}-${index}`}
                    className={`toc-row ${active ? 'is-active' : ''}`}
                    style={{ paddingLeft: `${14 + (entry.level - 1) * 16}px` }}
                    onClick={() => onSelectSection(entry.sectionIndex)}
                  >
                    <span className="toc-index">
                      {active ? <span className="toc-playing" /> : String(index + 1).padStart(2, '0')}
                    </span>
                    <span className="toc-title">{entry.title}</span>
                    {active ? <span className="toc-current">在读</span> : null}
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="page-index-wrap">
              <div className="page-index-progress">
                <span>共 {fixedTotal} 页</span>
                <strong>{Math.round(currentProgress)}%</strong>
              </div>
              <div className="page-index-grid">
                {pageNumbers.map((index) => (
                  <button
                    type="button"
                    key={index}
                    className={index === fixedPage ? 'is-active' : ''}
                    onClick={() => onSelectFixed(index)}
                  >
                    {index + 1}
                  </button>
                ))}
                {fixedTotal > 2000 ? <span className="page-index-more">仅显示前 2000 页</span> : null}
              </div>
            </div>
          )
        ) : tab === 'bookmarks' ? (
          <div className="toc-bookmarks">
            {bookmarks.length ? (
              bookmarks.map((bookmark) => (
                <div className="toc-bookmark" key={bookmark.id}>
                  <button
                    type="button"
                    className="toc-bookmark-main"
                    onClick={() => onSelectBookmark(bookmark)}
                  >
                    <span className="toc-bookmark-chapter">
                      <Bookmark size={12} />
                      {bookmark.chapter || `第 ${bookmark.pageIndex + 1} 页`}
                    </span>
                    <span className="toc-bookmark-excerpt">
                      {bookmark.excerpt || '此处已加入书签。'}
                    </span>
                    <span className="toc-bookmark-meta">
                      {Math.round((bookmark.progress || 0) * 100)}% · {relativeDate(bookmark.createdAt)}
                    </span>
                  </button>
                  <button
                    type="button"
                    className="toc-bookmark-delete"
                    aria-label="删除书签"
                    onClick={() => onDeleteBookmark(bookmark.id)}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              ))
            ) : (
              <div className="toc-empty">
                <Bookmark size={23} />
                <strong>暂无书签</strong>
                <p>点书签收藏本页</p>
              </div>
            )}
          </div>
        ) : (
          <div className="toc-notes">
            {!isFlow ? (
              <button type="button" className="toc-note-add" onClick={onAddPageNote}>
                <Plus size={14} />
                为第 {fixedPage + 1} 页写笔记
              </button>
            ) : null}
            {notes.length ? (
              notes.map((annotation) => {
                const isPage = annotation.kind === 'page';
                return (
                  <div className="toc-note" key={annotation.id}>
                    <button
                      type="button"
                      className="toc-note-main"
                      onClick={() => onSelectAnnotation(annotation)}
                    >
                      <span className="toc-note-chapter">
                        {isPage ? <StickyNote size={11} /> : <Highlighter size={11} />}
                        {annotation.chapter || (isPage ? '页笔记' : '划线')}
                      </span>
                      {annotation.text ? (
                        <span className="toc-note-excerpt">“{truncate(annotation.text, 120)}”</span>
                      ) : null}
                      {annotation.note ? (
                        <span className="toc-note-body">{truncate(annotation.note, 160)}</span>
                      ) : null}
                    </button>
                    <div className="toc-note-actions">
                      <button
                        type="button"
                        className="toc-note-edit"
                        aria-label="编辑笔记"
                        onClick={() => onEditAnnotation(annotation)}
                      >
                        <Pencil size={12} />
                      </button>
                      <button
                        type="button"
                        className="toc-note-delete"
                        aria-label={isPage ? '删除笔记' : '删除划线'}
                        onClick={() => onDeleteAnnotation(annotation.id)}
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="toc-empty">
                <Highlighter size={23} />
                <strong>暂无笔记</strong>
                <p>{isFlow ? '选中文字添加笔记' : '为当前页写笔记'}</p>
              </div>
            )}
          </div>
        )}
      </div>

      <footer className="toc-footer">
        {isFlow ? (
          <>
            <span>第 {String(currentSection + 1).padStart(2, '0')} 章</span>
            <span>{pageCount ? `本章 ${currentPageIndex + 1} / ${pageCount} 页` : '正在排版'}</span>
          </>
        ) : (
          <>
            <span>{kind === 'pdf' ? 'PDF 文档' : '图像小说'}</span>
            <span>{fixedTotal} 页</span>
          </>
        )}
      </footer>
    </aside>
  );
}
