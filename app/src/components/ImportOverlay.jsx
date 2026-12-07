import React from 'react';

export default function ImportOverlay({ state }) {
  if (!state) return null;
  return (
    <div className="import-overlay">
      <div className="import-card">
        <div className="import-orbit">
          <span className="import-ring import-ring--one" />
          <span className="import-ring import-ring--two" />
          <span className="import-book">
            <i />
            <i />
            <i />
          </span>
        </div>
        <h3>{state.title || '正在把书放上书架'}</h3>
        <p>{state.stage}</p>
        <span className="import-file-name">{state.name}</span>
        <div className="import-progress">
          <span />
        </div>
      </div>
    </div>
  );
}
