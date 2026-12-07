import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Bookmark,
  Highlighter,
  NotebookPen,
  Trash2,
} from 'lucide-react';
import { coverForBook } from '../lib/covers.js';
import { relativeDate } from '../lib/utils.js';

const TABS = [
  { id: 'bookmarks', label: '书签', icon: Bookmark },
  { id: 'notes', label: '笔记', icon: NotebookPen },
  { id: 'highlights', label: '划线', icon: Highlighter },
];

const EMPTY_COPY = {
  bookmarks: {
    icon: Bookmark,
    title: '暂无书签',
    hint: '点右上角书签收藏本页。',
  },
  notes: {
    icon: NotebookPen,
    title: '暂无笔记',
    hint: '选中文字后添加笔记。',
  },
  highlights: {
    icon: Highlighter,
    title: '暂无划线',
    hint: '选中文字后划线。',
  },
};

function itemTime(item) {
  return item.updatedAt || item.createdAt || 0;
}

function SavedCard({ item, onOpen, onDelete }) {
  const percent = Math.round((item.progress || 0) * 100);
  const excerpt = (item.text || item.excerpt || '').trim();
  const chapter =
    item.chapter || (item.kind === 'page' ? `第 ${(item.pageIndex || 0) + 1} 页` : '正文');
  const isNote = item.type === 'note';

  return (
    <article className={`saved-card saved-card--${item.type}`}>
      <img className="saved-cover" src={coverForBook(item.book)} alt="" />
      <div className="saved-body">
        <div className="saved-topline">
          <strong className="saved-book">{item.book.title}</strong>
          <span className="saved-dot">·</span>
          <span className="saved-chapter">{chapter}</span>
          <span className="saved-percent">{percent}%</span>
        </div>

        {excerpt ? (
          <blockquote className="saved-quote">{excerpt}</blockquote>
        ) : item.type === 'bookmark' ? (
          <blockquote className="saved-quote is-muted">此处已加入书签。</blockquote>
        ) : null}

        {isNote ? (
          <div className="saved-note">
            <span className="saved-note-tag">笔记</span>
            <p>{item.note}</p>
          </div>
        ) : null}

        <div className="saved-footer">
          <span className="saved-date">{relativeDate(itemTime(item))}</span>
          <div className="saved-actions">
            <button type="button" className="saved-open" onClick={onOpen}>
              继续阅读
              <ArrowRight size={13} />
            </button>
            <button
              type="button"
              className="saved-delete"
              aria-label={isNote ? '删除笔记' : item.type === 'highlight' ? '删除划线' : '删除书签'}
              onClick={onDelete}
            >
              <Trash2 size={14} />
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}

export default function BookmarksView({
  books,
  onOpenAt,
  onOpenAnnotation,
  onDeleteBookmark,
  onDeleteAnnotation,
}) {
  const items = useMemo(() => {
    const groups = { bookmarks: [], notes: [], highlights: [] };
    books.forEach((book) => {
      (book.bookmarks || []).forEach((bookmark) => {
        groups.bookmarks.push({ ...bookmark, book, type: 'bookmark' });
      });
      (book.annotations || []).forEach((annotation) => {
        const note = (annotation.note || '').trim();
        if (note) {
          groups.notes.push({ ...annotation, note, book, type: 'note' });
        } else if (annotation.kind !== 'page') {
          groups.highlights.push({ ...annotation, book, type: 'highlight' });
        }
      });
    });
    Object.values(groups).forEach((list) => list.sort((a, b) => itemTime(b) - itemTime(a)));
    return groups;
  }, [books]);

  const [tab, setTab] = useState(() => {
    if (items.bookmarks.length) return 'bookmarks';
    if (items.notes.length) return 'notes';
    if (items.highlights.length) return 'highlights';
    return 'bookmarks';
  });

  const activeItems = items[tab] || [];
  const empty = EMPTY_COPY[tab];
  const EmptyIcon = empty.icon;

  return (
    <main className="library-view bookmarks-view">
      <header className="library-header bookmarks-header">
        <div className="library-heading">
          <h1>书签</h1>
        </div>
      </header>

      <div className="saved-tabs" role="tablist" aria-label="收藏类型">
        {TABS.map((entry) => {
          const Icon = entry.icon;
          return (
            <button
              type="button"
              key={entry.id}
              role="tab"
              aria-selected={tab === entry.id}
              className={`saved-tab ${tab === entry.id ? 'is-active' : ''}`}
              onClick={() => setTab(entry.id)}
            >
              <Icon size={14} strokeWidth={1.9} />
              <span>{entry.label}</span>
              <span className="saved-tab-count">{items[entry.id].length}</span>
            </button>
          );
        })}
      </div>

      {activeItems.length ? (
        <div className="saved-list">
          {activeItems.map((item) => (
            <SavedCard
              key={`${item.type}-${item.book.id}-${item.id}`}
              item={item}
              onOpen={() => {
                if (item.type === 'bookmark') {
                  onOpenAt(item.book, {
                    sectionIndex: item.sectionIndex,
                    pageIndex: item.pageIndex || 0,
                    scrollTop: item.scrollTop || 0,
                  });
                } else {
                  onOpenAnnotation(item.book, item);
                }
              }}
              onDelete={() => {
                if (item.type === 'bookmark') onDeleteBookmark(item.book.id, item.id);
                else onDeleteAnnotation(item.book.id, item.id, tab === 'notes');
              }}
            />
          ))}
        </div>
      ) : (
        <div className="empty-state saved-empty">
          <div className="empty-orbit">
            <EmptyIcon size={27} />
          </div>
          <h3>{empty.title}</h3>
          <p>{empty.hint}</p>
        </div>
      )}
    </main>
  );
}
