import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  Grid2X2,
  List,
  Plus,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { BookCard, BookRow } from './BookCard.jsx';
import { coverForBook } from '../lib/covers.js';
import { formatDuration, naturalCompare } from '../lib/utils.js';

const FILTERS = [
  { id: 'all', label: '全部' },
  { id: 'reading', label: '在读' },
  { id: 'unread', label: '未读' },
  { id: 'finished', label: '已读完' },
];

const SORT_OPTIONS = [
  { id: 'recent', label: '最近打开' },
  { id: 'added', label: '最近添加' },
  { id: 'title', label: '书名' },
  { id: 'progress', label: '阅读进度' },
];

function ContinueHero({ book, onOpen }) {
  if (!book) return null;
  const cover = coverForBook(book);
  const percent = Math.round((book.progress || 0) * 100);
  const remaining = Math.max(1, Math.round((book.readingMinutes || 60) * (1 - (book.progress || 0))));
  return (
    <section className="continue-hero">
      <div className="hero-backdrop" style={{ backgroundImage: `url("${cover}")` }} />
      <div className="hero-wash" />
      <div className="hero-cover-wrap">
        <img src={cover} alt="" className="hero-cover" />
        <div className="hero-cover-shine" />
      </div>
      <div className="hero-content">
        <div className="hero-eyebrow">
          <span className="hero-pulse" />
          继续阅读
          <span className="hero-divider" />
          {book.format}
        </div>
        <h2>{book.title}</h2>
        <p className="hero-author">{book.author}</p>
        <p className="hero-desc">{book.description}</p>
        <div className="hero-progress">
          <div className="hero-progress-track">
            <span style={{ width: `${percent}%` }} />
          </div>
          <span className="hero-progress-label">{percent}%</span>
          <span className="hero-remaining">约剩 {formatDuration(remaining)}</span>
        </div>
      </div>
      <button type="button" className="hero-action" onClick={() => onOpen(book)}>
        <span>继续阅读</span>
        <span className="hero-action-arrow">
          <ArrowRight size={20} strokeWidth={1.8} />
        </span>
      </button>
      <div className="hero-glyph" aria-hidden="true">读</div>
    </section>
  );
}

function EmptyState({ searching, onClear, onImport }) {
  return (
    <div className="empty-state">
      <div className="empty-orbit">
        {searching ? <Search size={28} /> : <BookOpen size={28} />}
      </div>
      <h3>{searching ? '没有找到相关书籍' : '这里还没有书'}</h3>
      <p>{searching ? '换个关键词试试' : '还没有书籍'}</p>
      <div className="empty-actions">
        {searching ? (
          <button type="button" className="ghost-button" onClick={onClear}>
            清空搜索
          </button>
        ) : null}
        <button type="button" className="primary-button" onClick={onImport}>
          <Plus size={16} />
          导入书籍
        </button>
      </div>
    </div>
  );
}

export default function LibraryView({
  books,
  view,
  collection,
  query,
  setQuery,
  filter,
  setFilter,
  display,
  setDisplay,
  sort,
  setSort,
  onOpen,
  onImport,
  onMore,
  onClearFilters,
}) {
  const isRecent = view === 'recent';
  const title = isRecent ? '最近阅读' : collection === '全部' ? '书库' : collection;
  const [sortOpen, setSortOpen] = useState(false);
  const sortRef = useRef(null);

  useEffect(() => {
    if (!sortOpen) return undefined;
    const onPointerDown = (event) => {
      if (!sortRef.current?.contains(event.target)) setSortOpen(false);
    };
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setSortOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [sortOpen]);

  const collectionBooks = useMemo(() => {
    let list = books;
    if (isRecent) list = books.filter((book) => book.lastOpenedAt);
    else if (collection !== '全部') list = books.filter((book) => book.category === collection);
    if (query.trim()) {
      const q = query.trim().toLowerCase();
      list = list.filter((book) =>
        `${book.title} ${book.author} ${book.category} ${book.format}`.toLowerCase().includes(q),
      );
    }
    if (filter === 'reading') list = list.filter((book) => !book.finished && (book.progress || 0) > 0);
    if (filter === 'unread') list = list.filter((book) => !book.progress);
    if (filter === 'finished') list = list.filter((book) => book.finished);
    const sorted = [...list];
    switch (sort) {
      case 'title':
        sorted.sort((a, b) => naturalCompare(a.title, b.title));
        break;
      case 'added':
        sorted.sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0));
        break;
      case 'progress':
        sorted.sort((a, b) => (b.progress || 0) - (a.progress || 0));
        break;
      default:
        sorted.sort((a, b) => (b.lastOpenedAt || b.addedAt || 0) - (a.lastOpenedAt || a.addedAt || 0));
    }
    return sorted;
  }, [books, collection, filter, isRecent, query, sort]);

  const readingCount = books.filter((book) => !book.finished && (book.progress || 0) > 0).length;
  const finishedCount = books.filter((book) => book.finished).length;
  const heroBook = useMemo(() => {
    const reading = books
      .filter((book) => !book.finished && (book.progress || 0) > 0)
      .sort((a, b) => (b.lastOpenedAt || 0) - (a.lastOpenedAt || 0));
    return reading[0] || null;
  }, [books]);

  const showHero = Boolean(heroBook) && !query.trim() && (isRecent || collection === '全部') && filter === 'all';
  const scopeCount = isRecent ? books.filter((book) => book.lastOpenedAt).length : books.length;
  const isSearching = Boolean(query.trim());

  return (
    <main className="library-view">
      <header className="library-header">
        <div className="library-heading">
          <h1>{title}</h1>
        </div>
        <div className="library-actions">
          <label className="search-field">
            <Search size={16} strokeWidth={1.9} />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="搜索书名、作者"
              aria-label="搜索书籍"
            />
            {query ? (
              <button
                type="button"
                className="search-clear"
                aria-label="清空搜索"
                onClick={() => setQuery('')}
              >
                <X size={13} />
              </button>
            ) : (
              <span className="search-shortcut">Ctrl K</span>
            )}
          </label>
          <div className="segmented view-segmented" role="group" aria-label="显示方式">
            <button
              type="button"
              className={display === 'grid' ? 'is-selected' : ''}
              onClick={() => setDisplay('grid')}
              aria-label="网格视图"
            >
              <Grid2X2 size={15} />
            </button>
            <button
              type="button"
              className={display === 'list' ? 'is-selected' : ''}
              onClick={() => setDisplay('list')}
              aria-label="列表视图"
            >
              <List size={16} />
            </button>
          </div>
          <button type="button" className="primary-button import-action" onClick={onImport}>
            <Plus size={16} strokeWidth={2.1} />
            导入
          </button>
        </div>
      </header>

      <div className="library-meta-line">
        <span>
          {isRecent ? `${scopeCount} 本最近打开` : `${scopeCount} 本书`} · {readingCount} 本在读 ·{' '}
          {finishedCount} 本读完
        </span>
      </div>

      {showHero ? <ContinueHero book={heroBook} onOpen={onOpen} /> : null}

      <div className="shelf-toolbar">
        <div className="filter-chips" role="group" aria-label="筛选书架">
          {FILTERS.map((item) => (
            <button
              type="button"
              key={item.id}
              className={`filter-chip ${filter === item.id ? 'is-active' : ''}`}
              onClick={() => setFilter(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div className="shelf-tools">
          <span className="shelf-count">{collectionBooks.length} 本</span>
          <div className="sort-select" ref={sortRef}>
            <button
              type="button"
              className="sort-trigger"
              onClick={() => setSortOpen((value) => !value)}
              aria-haspopup="listbox"
              aria-expanded={sortOpen}
              aria-label="排序"
            >
              <SlidersHorizontal size={14} />
              <span>{SORT_OPTIONS.find((option) => option.id === sort)?.label || '最近打开'}</span>
              <ChevronDown size={13} />
            </button>
            {sortOpen ? (
              <div className="sort-menu" role="listbox" aria-label="排序">
                {SORT_OPTIONS.map((option) => (
                  <button
                    type="button"
                    role="option"
                    aria-selected={sort === option.id}
                    key={option.id}
                    className={sort === option.id ? 'is-selected' : ''}
                    onClick={() => {
                      setSort(option.id);
                      setSortOpen(false);
                    }}
                  >
                    <span>{option.label}</span>
                    {sort === option.id ? <Check size={13} /> : null}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      </div>

      <div className="shelf-title-row">
        <h2>{isSearching ? '搜索结果' : isRecent ? '最近打开' : '全部书籍'}</h2>
        {isSearching ? (
          <button type="button" className="text-button" onClick={() => setQuery('')}>
            清除搜索
          </button>
        ) : null}
      </div>

      {collectionBooks.length ? (
        display === 'grid' ? (
          <div className="book-grid">
            {collectionBooks.map((book) => (
              <BookCard key={book.id} book={book} onOpen={onOpen} onMore={onMore} />
            ))}
          </div>
        ) : (
          <div className="book-list">
            {collectionBooks.map((book) => (
              <BookRow key={book.id} book={book} onOpen={onOpen} onMore={onMore} />
            ))}
            {!isSearching && !isRecent && collection === '全部' ? (
              <button type="button" className="book-list-add" onClick={onImport}>
                <Plus size={18} />
                导入更多书籍
              </button>
            ) : null}
          </div>
        )
      ) : (
        <EmptyState
          searching={isSearching}
          onClear={() => {
            setQuery('');
            onClearFilters();
          }}
          onImport={onImport}
        />
      )}
    </main>
  );
}
