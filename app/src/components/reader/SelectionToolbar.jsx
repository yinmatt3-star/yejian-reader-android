import React from 'react';
import { Highlighter, NotebookPen } from 'lucide-react';

export default function SelectionToolbar({
  top,
  left,
  placement,
  onHighlight,
  onNote,
  onPointerDown,
}) {
  return (
    <div
      className={`selection-toolbar ${placement === 'below' ? 'is-below' : ''}`}
      style={{ top: `${top}px`, left: `${left}px` }}
      onPointerDown={onPointerDown}
      role="toolbar"
      aria-label="划线或添加笔记"
    >
      <button
        type="button"
        className="selection-toolbar-action"
        onClick={onHighlight}
        title="划线　H"
        aria-label="划线"
      >
        <Highlighter size={17} strokeWidth={1.9} />
      </button>
      <span className="selection-toolbar-divider" />
      <button
        type="button"
        className="selection-toolbar-action"
        onClick={onNote}
        title="划线并写笔记"
        aria-label="划线并写笔记"
      >
        <NotebookPen size={17} strokeWidth={1.9} />
      </button>
    </div>
  );
}
