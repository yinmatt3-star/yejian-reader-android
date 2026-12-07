import React from 'react';
import {
  AlignJustify,
  AlignLeft,
  BookOpen,
  Minus,
  Plus,
  RotateCcw,
  Rows3,
  Scan,
  X,
} from 'lucide-react';
import { FONTS, THEMES, fontById, themeById } from '../../lib/settings.js';

function Slider({ label, value, min, max, step = 1, unit = '', onChange }) {
  return (
    <label className="reader-slider">
      <span className="reader-slider-head">
        <span>{label}</span>
        <strong>{value}{unit}</strong>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </label>
  );
}

export default function SettingsPanel({
  settings,
  onChange,
  onClose,
  kind,
  display,
  onReset,
}) {
  const theme = themeById(settings.theme);
  const font = fontById(settings.font);
  const isFlow = kind === 'flow';

  return (
    <aside className="reader-side-panel reader-side-panel--right" aria-label="阅读设置">
      <header className="side-panel-head">
        <div>
          <span className="side-panel-kicker">READING</span>
          <h2>阅读设置</h2>
        </div>
        <button type="button" className="icon-button" onClick={onClose} aria-label="关闭设置">
          <X size={18} />
        </button>
      </header>

      <div className="side-panel-scroll">
        <section className="reader-setting-group">
          <div className="setting-label">
            <span>纸张</span>
            <small>{theme.name}</small>
          </div>
          <div className="reader-theme-row">
            {THEMES.map((item) => (
              <button
                type="button"
                key={item.id}
                className={`reader-theme-swatch ${settings.theme === item.id ? 'is-active' : ''}`}
                style={{
                  background: item.sheet,
                  color: item.text,
                  borderColor: settings.theme === item.id ? item.accent : item.line,
                }}
                onClick={() => onChange({ theme: item.id })}
                title={item.name}
                aria-label={item.name}
              >
                <span style={{ background: item.text }} />
                <span style={{ background: item.muted }} />
                <span style={{ background: item.faint }} />
                {settings.theme === item.id ? <i style={{ background: item.accent }} /> : null}
              </button>
            ))}
          </div>
        </section>

        {isFlow ? (
          <>
            <section className="reader-setting-group">
              <div className="setting-label">
                <span>字体</span>
                <small>{font.name}</small>
              </div>
              <div className="reader-font-grid">
                {FONTS.map((item) => (
                  <button
                    type="button"
                    key={item.id}
                    className={`reader-font-pill ${settings.font === item.id ? 'is-active' : ''}`}
                    style={{ fontFamily: item.stack }}
                    onClick={() => onChange({ font: item.id })}
                  >
                    {item.name}
                  </button>
                ))}
              </div>
            </section>

            <section className="reader-setting-group">
              <div className="setting-label">
                <span>字号</span>
                <div className="size-stepper">
                  <button
                    type="button"
                    onClick={() => onChange({ fontSize: Math.max(14, settings.fontSize - 1) })}
                    aria-label="减小字号"
                  >
                    <Minus size={13} />
                  </button>
                  <strong>{settings.fontSize}</strong>
                  <button
                    type="button"
                    onClick={() => onChange({ fontSize: Math.min(30, settings.fontSize + 1) })}
                    aria-label="增大字号"
                  >
                    <Plus size={13} />
                  </button>
                </div>
              </div>
              <input
                className="font-size-range"
                type="range"
                min="14"
                max="30"
                value={settings.fontSize}
                onChange={(event) => onChange({ fontSize: Number(event.target.value) })}
                aria-label="字号"
              />
              <div className="range-ticks"><span>14</span><span>22</span><span>30</span></div>
            </section>

            <section className="reader-setting-group">
              <Slider
                label="行距"
                value={settings.lineHeight.toFixed(2)}
                min="1.4"
                max="2.4"
                step="0.05"
                onChange={(value) => onChange({ lineHeight: value })}
              />
              <Slider
                label="字间距"
                value={settings.letterSpacing.toFixed(1)}
                unit="px"
                min="0"
                max="2"
                step="0.1"
                onChange={(value) => onChange({ letterSpacing: value })}
              />
              <Slider
                label="页边距"
                value={settings.margin}
                unit="px"
                min="28"
                max="120"
                step="2"
                onChange={(value) => onChange({ margin: value })}
              />
              <Slider
                label="段间距"
                value={settings.paragraphSpacing.toFixed(2)}
                min="0.4"
                max="2"
                step="0.05"
                onChange={(value) => onChange({ paragraphSpacing: value })}
              />
            </section>

            <section className="reader-setting-group">
              <div className="setting-label"><span>对齐</span></div>
              <div className="reader-segment">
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

            <section className="reader-setting-group">
              <div className="setting-label"><span>翻页方式</span></div>
              <div className="reader-segment">
                <button
                  type="button"
                  className={settings.mode === 'paged' ? 'is-active' : ''}
                  onClick={() => onChange({ mode: 'paged' })}
                >
                  <BookOpen size={15} />
                  翻页
                </button>
                <button
                  type="button"
                  className={settings.mode === 'scroll' ? 'is-active' : ''}
                  onClick={() => onChange({ mode: 'scroll' })}
                >
                  <Rows3 size={15} />
                  滚动
                </button>
              </div>
            </section>

          </>
        ) : (
          <section className="reader-setting-group">
            <div className="setting-label">
              <span>版式</span>
              <small>{kind === 'pdf' ? '固定版式' : '图像小说'}</small>
            </div>
            <div className="reader-segment">
              <button
                type="button"
                className={display?.fitMode === 'width' ? 'is-active' : ''}
                onClick={() => display?.setFitMode('width')}
              >
                <Scan size={15} />
                适合宽度
              </button>
              <button
                type="button"
                className={display?.fitMode === 'page' ? 'is-active' : ''}
                onClick={() => display?.setFitMode('page')}
              >
                <BookOpen size={15} />
                适合页面
              </button>
            </div>
            <div className="fixed-zoom-row">
              <span>缩放</span>
              <div className="size-stepper">
                <button
                  type="button"
                  onClick={() => display?.setZoom(Math.max(0.5, Math.round((display.zoom - 0.1) * 10) / 10))}
                  aria-label="缩小"
                >
                  <Minus size={13} />
                </button>
                <strong>{Math.round((display?.zoom || 1) * 100)}%</strong>
                <button
                  type="button"
                  onClick={() => display?.setZoom(Math.min(3, Math.round((display.zoom + 0.1) * 10) / 10))}
                  aria-label="放大"
                >
                  <Plus size={13} />
                </button>
              </div>
            </div>
            {kind === 'pdf' ? (
              <label className="switch-row">
                <span>
                  夜间反色
                  <small>将 PDF 页面转换为深色</small>
                </span>
                <input
                  type="checkbox"
                  checked={Boolean(display?.invert)}
                  onChange={(event) => display?.setInvert(event.target.checked)}
                />
                <i className="switch-track"><span /></i>
              </label>
            ) : null}
            <p className="reader-setting-note">
              {kind === 'pdf'
                ? 'PDF 为固定版式，文字排版设置不可用；可使用缩放与夜间反色。'
                : '图像小说按原始画幅显示，排版设置仅影响界面外观。'}
            </p>
          </section>
        )}

        <button type="button" className="reset-settings" onClick={onReset}>
          <RotateCcw size={14} />
          恢复默认设置
        </button>
      </div>
    </aside>
  );
}
