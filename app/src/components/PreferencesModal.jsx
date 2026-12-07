import React, { useEffect } from 'react';
import { AlignJustify, AlignLeft, X } from 'lucide-react';
import AppearanceSettings from './AppearanceSettings.jsx';

export default function PreferencesModal({ settings, onChange, onClose }) {
  useEffect(() => {
    const handler = (event) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onClose]);

  return (
    <div className="modal-backdrop modal-backdrop--sheet" onMouseDown={onClose}>
      <div
        className="preferences-modal"
        role="dialog"
        aria-modal="true"
        aria-label="阅读外观设置"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="modal-head">
          <div>
            <h2>阅读外观</h2>
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="关闭">
            <X size={18} />
          </button>
        </header>

        <div className="modal-scroll">
          <AppearanceSettings settings={settings} onChange={onChange} showAlign={false} />
        </div>

        <footer className="modal-footer">
          <div className="align-toggle">
            <button
              type="button"
              className={settings.align === 'left' ? 'is-active' : ''}
              onClick={() => onChange({ align: 'left' })}
            >
              <AlignLeft size={15} />
              左对齐
            </button>
            <button
              type="button"
              className={settings.align === 'justify' ? 'is-active' : ''}
              onClick={() => onChange({ align: 'justify' })}
            >
              <AlignJustify size={15} />
              两端对齐
            </button>
          </div>
          <button type="button" className="primary-button" onClick={onClose}>
            完成
          </button>
        </footer>
      </div>
    </div>
  );
}
