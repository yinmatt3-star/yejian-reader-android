import React from 'react';
import { AlignJustify, AlignLeft, Check, Minus, Plus } from 'lucide-react';
import { FONTS, THEMES, fontById, themeById } from '../lib/settings.js';

// 阅读外观设置的主体内容：桌面弹窗与手机「设置」页共用，
// 避免两处主题 / 字体 / 排版控件各自维护。
export default function AppearanceSettings({ settings, onChange, showAlign = true }) {
  const theme = themeById(settings.theme);
  const font = fontById(settings.font);

  return (
    <div className="appearance-settings">
      <div className="pref-preview" style={{ background: theme.bg }}>
        <div className="pref-preview-sheet" style={{ background: theme.sheet, color: theme.text }}>
          <div className="pref-preview-title" style={{ fontFamily: font.stack }}>
            山中何事
          </div>
          <p
            style={{
              fontFamily: font.stack,
              fontSize: `${Math.min(settings.fontSize, 21)}px`,
              lineHeight: settings.lineHeight,
              letterSpacing: `${settings.letterSpacing}px`,
              textAlign: settings.align,
            }}
          >
            松花酿酒，春水煎茶。闲书半卷，清坐一窗。
          </p>
          <span style={{ color: theme.muted }}>—— 阅读预览</span>
        </div>
      </div>

      <section className="pref-section">
        <div className="pref-section-head">
          <h3>纸张</h3>
          <span>{theme.name}</span>
        </div>
        <div className="theme-grid">
          {THEMES.map((item) => (
            <button
              type="button"
              key={item.id}
              className={`theme-choice ${settings.theme === item.id ? 'is-active' : ''}`}
              onClick={() => onChange({ theme: item.id })}
              aria-label={item.name}
            >
              <span
                className="theme-choice-swatch"
                style={{ background: item.sheet, color: item.text, borderColor: item.line }}
              >
                <span style={{ background: item.text }} />
                <span style={{ background: item.muted }} />
                <span style={{ background: item.faint }} />
              </span>
              <span className="theme-choice-name">{item.name}</span>
              {settings.theme === item.id ? (
                <span className="theme-choice-check">
                  <Check size={11} />
                </span>
              ) : null}
            </button>
          ))}
        </div>
      </section>

      <section className="pref-section">
        <div className="pref-section-head">
          <h3>字体</h3>
          <span>{font.name}</span>
        </div>
        <div className="font-choice-grid">
          {FONTS.map((item) => (
            <button
              type="button"
              key={item.id}
              className={`font-choice ${settings.font === item.id ? 'is-active' : ''}`}
              onClick={() => onChange({ font: item.id })}
            >
              <span className="font-choice-sample" style={{ fontFamily: item.stack }}>
                {item.sample}
              </span>
              <span className="font-choice-label">
                {item.name}
                {settings.font === item.id ? <Check size={12} /> : null}
              </span>
            </button>
          ))}
        </div>
      </section>

      <section className="pref-section pref-sliders">
        <div className="slider-row">
          <div className="slider-label">
            <span>字号</span>
            <strong>{settings.fontSize}px</strong>
          </div>
          <button
            type="button"
            className="stepper"
            onClick={() => onChange({ fontSize: Math.max(14, settings.fontSize - 1) })}
            aria-label="减小字号"
          >
            <Minus size={14} />
          </button>
          <input
            type="range"
            min="14"
            max="30"
            value={settings.fontSize}
            onChange={(event) => onChange({ fontSize: Number(event.target.value) })}
            aria-label="字号"
          />
          <button
            type="button"
            className="stepper"
            onClick={() => onChange({ fontSize: Math.min(30, settings.fontSize + 1) })}
            aria-label="增大字号"
          >
            <Plus size={14} />
          </button>
        </div>
        <div className="slider-row">
          <div className="slider-label">
            <span>行距</span>
            <strong>{settings.lineHeight.toFixed(2)}</strong>
          </div>
          <input
            type="range"
            min="1.4"
            max="2.4"
            step="0.05"
            value={settings.lineHeight}
            onChange={(event) => onChange({ lineHeight: Number(event.target.value) })}
            aria-label="行距"
          />
        </div>
        <div className="slider-row">
          <div className="slider-label">
            <span>页边距</span>
            <strong>{settings.margin}px</strong>
          </div>
          <input
            type="range"
            min="24"
            max="120"
            step="2"
            value={settings.margin}
            onChange={(event) => onChange({ margin: Number(event.target.value) })}
            aria-label="页边距"
          />
        </div>
      </section>

      {showAlign ? (
        <section className="pref-section pref-align">
          <div className="pref-section-head">
            <h3>对齐</h3>
          </div>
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
        </section>
      ) : null}
    </div>
  );
}
