import React from 'react';
import { Check, MoreHorizontal } from 'lucide-react';
import { coverForBook } from '../lib/covers.js';
import { relativeDate } from '../lib/utils.js';

function progressText(book) {
  if (book.finished) return '已读完';
  if (!book.progress) return '未开始';
  return `已读 ${Math.round(book.progress * 100)}%`;
}

export function BookCard({ book, onOpen, onMore }) {
  const cover = coverForBook(book);
  const percent = Math.max(0, Math.min(100, Math.round((book.progress || 0) * 100)));
  return (
    <article
      className="book-card"
      onClick={() => onOpen(book)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') onOpen(book);
      }}
      tabIndex={0}
      role="button"
      aria-label={`打开《${book.title}》`}
    >
      <div className="book-cover-shell">
        <img className="book-cover" src={cover} alt={`《${book.title}》封面`} draggable="false" />
        <div className="cover-gloss" />
        <span className="format-pill">{book.format}</span>
        {book.finished ? (
          <span className="finished-pill">
            <Check size={11} strokeWidth={2.4} />
            读完
          </span>
        ) : null}
        {!book.finished && percent > 0 ? (
          <div className="cover-progress">
            <span style={{ width: `${percent}%` }} />
          </div>
        ) : null}
        <button
          type="button"
          className="card-more"
          aria-label="更多操作"
          onClick={(event) => {
            event.stopPropagation();
            onMore(book, event.currentTarget.getBoundingClientRect());
          }}
        >
          <MoreHorizontal size={16} />
        </button>
      </div>
      <div className="book-card-info">
        <h3 title={book.title}>{book.title}</h3>
        <p>{book.author || '佚名'}</p>
        <div className={`book-card-state ${book.finished ? 'is-done' : ''}`}>
          <span>{progressText(book)}</span>
          <span className="book-card-sep">·</span>
          <span>{book.lastOpenedAt ? relativeDate(book.lastOpenedAt) : '尚未打开'}</span>
        </div>
      </div>
    </article>
  );
}

export function BookRow({ book, onOpen, onMore }) {
  const cover = coverForBook(book);
  const percent = Math.max(0, Math.min(100, Math.round((book.progress || 0) * 100)));
  return (
    <article className="book-row" onClick={() => onOpen(book)} role="button" tabIndex={0}
      onKeyDown={(event) => {
        if (event.key === 'Enter') onOpen(book);
      }}
    >
      <img src={cover} alt="" className="book-row-cover" />
      <div className="book-row-body">
        <div className="book-row-titleline">
          <h3>{book.title}</h3>
          <span className="book-row-format">{book.format}</span>
          {book.finished ? <span className="row-finished">已读完</span> : null}
        </div>
        <p className="book-row-author">{book.author || '佚名'}</p>
        <div className="book-row-progress">
          <span className="book-row-track"><span style={{ width: `${percent}%` }} /></span>
          <span>{percent}%</span>
          <span className="book-row-dot">·</span>
          <span>{book.lastOpenedAt ? relativeDate(book.lastOpenedAt) : '尚未打开'}</span>
        </div>
      </div>
      <div className="book-row-meta">
        <span>{book.sectionCount ? `${book.sectionCount} 章` : book.pageCount ? `${book.pageCount} 页` : ''}</span>
        <button
          type="button"
          className="row-more"
          aria-label="更多操作"
          onClick={(event) => {
            event.stopPropagation();
            onMore(book, event.currentTarget.getBoundingClientRect());
          }}
        >
          <MoreHorizontal size={17} />
        </button>
      </div>
    </article>
  );
}

export function AddBookCard({ onImport }) {
  return (
    <button type="button" className="add-book-card" onClick={onImport}>
      <span className="add-book-icon">+</span>
      <strong>导入书籍</strong>
      <span>EPUB · PDF · TXT · MOBI 等</span>
    </button>
  );
}
