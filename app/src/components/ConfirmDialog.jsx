import React, { useEffect } from 'react';
import { AlertTriangle, X } from 'lucide-react';

export default function ConfirmDialog({ dialog, onClose, onConfirm }) {
  useEffect(() => {
    if (!dialog) return undefined;
    const handler = (event) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [dialog, onClose]);

  if (!dialog) return null;
  return (
    <div className="modal-backdrop modal-backdrop--front" onMouseDown={onClose}>
      <div
        className="confirm-dialog"
        role="alertdialog"
        aria-modal="true"
        aria-label={dialog.title}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <button type="button" className="confirm-close" onClick={onClose} aria-label="关闭">
          <X size={16} />
        </button>
        <div className={`confirm-icon ${dialog.danger ? 'is-danger' : ''}`}>
          <AlertTriangle size={22} />
        </div>
        <h3>{dialog.title}</h3>
        <p>{dialog.message}</p>
        <div className="confirm-actions">
          <button type="button" className="ghost-button" onClick={onClose}>
            取消
          </button>
          <button
            type="button"
            className={`primary-button ${dialog.danger ? 'danger-button' : ''}`}
            onClick={onConfirm}
          >
            {dialog.confirmLabel || '确定'}
          </button>
        </div>
      </div>
    </div>
  );
}
