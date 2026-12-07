import React, { useEffect } from 'react';
import { BookOpen, CheckCircle2, RotateCcw, Trash2 } from 'lucide-react';

export default function ContextMenu({ menu, onClose, onAction }) {
  useEffect(() => {
    if (!menu) return undefined;
    const close = () => onClose();
    const onKeyDown = (event) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('pointerdown', close);
    window.addEventListener('blur', close);
    window.addEventListener('resize', close);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', close);
      window.removeEventListener('blur', close);
      window.removeEventListener('resize', close);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [menu, onClose]);

  if (!menu) return null;
  const width = 224;
  const height = 214;
  const left = Math.min(menu.x, window.innerWidth - width - 16);
  const top = Math.min(menu.y + 8, window.innerHeight - height - 16);
  const book = menu.book;
  return (
    <div
      className="context-menu"
      style={{ left: Math.max(12, left), top: Math.max(52, top) }}
      onPointerDown={(event) => event.stopPropagation()}
      role="menu"
    >
      <div className="context-head">
        <span>{book.title}</span>
        <small>{book.author}</small>
      </div>
      <button type="button" role="menuitem" onClick={() => onAction('open')}>
        <BookOpen size={15} />
        继续阅读
      </button>
      <button type="button" role="menuitem" onClick={() => onAction('toggle-finished')}>
        {book.finished ? <RotateCcw size={15} /> : <CheckCircle2 size={15} />}
        {book.finished ? '标记为未读完' : '标记为已读完'}
      </button>
      <div className="context-divider" />
      <button type="button" role="menuitem" className="is-danger" onClick={() => onAction('remove')}>
        <Trash2 size={15} />
        移出书架
      </button>
    </div>
  );
}
