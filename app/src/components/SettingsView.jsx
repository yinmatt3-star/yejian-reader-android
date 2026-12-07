import React from 'react';
import AppearanceSettings from './AppearanceSettings.jsx';

export default function SettingsView({ settings, onChange }) {
  return (
    <main className="library-view settings-view">
      <header className="settings-head">
        <h1>设置</h1>
      </header>

      <section className="settings-appearance">
        <h2 className="settings-group-title">阅读外观</h2>
        <div className="settings-appearance-body">
          <AppearanceSettings settings={settings} onChange={onChange} />
        </div>
      </section>
    </main>
  );
}
