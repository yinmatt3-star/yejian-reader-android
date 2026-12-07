import React from 'react';

function WindowDot({ kind, label, onClick }) {
  return (
    <button
      type="button"
      className={`window-dot window-dot--${kind}`}
      aria-label={label}
      title={label}
      onClick={onClick}
    >
      <span />
    </button>
  );
}

export default function TitleBar({ dark = false, label = '叶间 · 阅读器', status = '本地书库' }) {
  const desktop = typeof window !== 'undefined' ? window.desktop : null;
  const handle = (action) => {
    if (desktop?.[action]) desktop[action]();
  };

  return (
    <header
      className={`titlebar ${dark ? 'titlebar--dark' : ''}`}
      onDoubleClick={() => handle('maximize')}
    >
      <div className="traffic-lights no-drag">
        <WindowDot kind="close" label="关闭窗口" onClick={() => handle('close')} />
        <WindowDot kind="min" label="最小化窗口" onClick={() => handle('minimize')} />
        <WindowDot kind="max" label="最大化窗口" onClick={() => handle('maximize')} />
      </div>
      <div className="titlebar-label">
        <span className="titlebar-label-dot" />
        {label}
      </div>
      <div className="titlebar-status">
        <span className="status-dot" />
        {status}
      </div>
    </header>
  );
}
