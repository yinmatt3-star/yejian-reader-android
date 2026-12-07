import React, { useEffect, useRef } from 'react';
import { Check, Trash2, X } from 'lucide-react';

export default function AnnotationDialog({
  mode,
  excerpt,
  initialNote,
  onSave,
  onDelete,
  deleteLabel = '删除划线',
  onClose,
}) {
  const textareaRef = useRef(null);

  useEffect(() => {
    const timer = setTimeout(() => textareaRef.current?.focus(), 40);
    return () => clearTimeout(timer);
  }, []);

  // 软键盘弹出时把底部抽屉顶到键盘上方（--keyboard-inset 只在弹窗打开期间存在）
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return undefined;
    const root = document.documentElement;
    const update = () => {
      const inset = Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop);
      root.style.setProperty('--keyboard-inset', `${Math.round(inset)}px`);
    };
    update();
    viewport.addEventListener('resize', update);
    viewport.addEventListener('scroll', update);
    return () => {
      viewport.removeEventListener('resize', update);
      viewport.removeEventListener('scroll', update);
      root.style.removeProperty('--keyboard-inset');
    };
  }, []);

  const submit = () => onSave(textareaRef.current?.value ?? '');

  return (
    <div
      className="annotation-overlay"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="annotation-dialog"
        role="dialog"
        aria-modal="true"
        aria-label={mode === 'create' ? '添加笔记' : '编辑笔记'}
      >
        <header className="annotation-head">
          <h2>{mode === 'create' ? '添加笔记' : '编辑笔记'}</h2>
          <div className="annotation-head-actions">
            <button
              type="button"
              className="annotation-save-icon"
              onClick={submit}
              title="保存笔记"
              aria-label="保存笔记"
            >
              <Check size={17} strokeWidth={2.2} />
            </button>
            <button type="button" className="icon-button" onClick={onClose} aria-label="关闭">
              <X size={17} />
            </button>
          </div>
        </header>

        {excerpt ? (
          <blockquote className="annotation-excerpt">
            {excerpt.length > 240 ? `${excerpt.slice(0, 240)}…` : excerpt}
          </blockquote>
        ) : null}

        <textarea
          ref={textareaRef}
          className="annotation-textarea"
          defaultValue={initialNote || ''}
          rows={5}
          placeholder="写下此刻的想法…"
          onKeyDown={(event) => {
            if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
              event.preventDefault();
              submit();
            }
            if (event.key === 'Escape') {
              event.preventDefault();
              event.stopPropagation();
              onClose();
            }
          }}
        />

        {onDelete ? (
          <footer className="annotation-footer">
            <button
              type="button"
              className="annotation-delete"
              onClick={onDelete}
              title={deleteLabel}
              aria-label={deleteLabel}
            >
              <Trash2 size={15} />
            </button>
          </footer>
        ) : null}
      </div>
    </div>
  );
}
