import React from 'react';
import {
  BarChart3,
  Bookmark,
  Clock3,
  Leaf,
  Library,
  Plus,
  Settings2,
  Sparkles,
} from 'lucide-react';
import { fontById, themeById } from '../lib/settings.js';
import { IS_ANDROID_APP } from '../lib/platform.js';

const NAV_ITEMS = [
  { id: 'library', label: '书库', icon: Library },
  { id: 'recent', label: '最近阅读', icon: Clock3 },
  { id: 'bookmarks', label: '书签', icon: Bookmark },
  { id: 'stats', label: '阅读统计', icon: BarChart3 },
];

// 手机端底栏只保留三个入口：导入收进书库页，阅读设置在阅读界面内。
// 书签页同时承载笔记与划线。
const MOBILE_NAV_ITEMS = [
  { id: 'library', label: '书库', icon: Library },
  { id: 'bookmarks', label: '书签', icon: Bookmark },
  { id: 'stats', label: '阅读统计', icon: BarChart3 },
];

export default function Sidebar({
  view,
  collection,
  counts,
  savedCount,
  settings,
  onNavigate,
  onCollection,
  onImport,
  onPreferences,
}) {
  const theme = themeById(settings.theme);
  const font = fontById(settings.font);
  const importShortcut =
    typeof window !== 'undefined' && window.desktop?.platform === 'darwin' ? '⌘O' : 'Ctrl O';
  const categories = [
    { id: '全部', count: counts.all },
    { id: '文学', count: counts['文学'] || 0 },
    { id: '小说', count: counts['小说'] || 0 },
    { id: '自然', count: counts['自然'] || 0 },
    { id: '经典', count: counts['经典'] || 0 },
    { id: '我的导入', count: counts['我的导入'] || 0 },
  ];
  const navItems = IS_ANDROID_APP ? MOBILE_NAV_ITEMS : NAV_ITEMS;

  return (
    <aside className="sidebar">
      <div className="sidebar-brand">
        <div className="brand-mark">
          <Leaf size={22} strokeWidth={1.7} />
        </div>
        <div>
          <div className="brand-name">叶间</div>
          <div className="brand-sub">LEAF READER</div>
        </div>
      </div>

      <nav className="sidebar-nav" aria-label="主导航">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = view === item.id;
          return (
            <button
              type="button"
              key={item.id}
              className={`nav-row ${active ? 'is-active' : ''}`}
              onClick={() => onNavigate(item.id)}
              aria-label={item.label}
              aria-current={active ? 'page' : undefined}
              title={IS_ANDROID_APP ? item.label : undefined}
            >
              <span className="nav-icon">
                <Icon size={18} strokeWidth={1.8} />
              </span>
              {IS_ANDROID_APP ? null : <span className="nav-label">{item.label}</span>}
              {item.id === 'bookmarks' && savedCount > 0 ? (
                <span className="nav-badge">{savedCount > 99 ? '99+' : savedCount}</span>
              ) : null}
            </button>
          );
        })}
      </nav>

      <div className="sidebar-section-label">
        <span>收藏</span>
        <span className="sidebar-section-count">{counts.all}</span>
      </div>
      <div className="sidebar-collections">
        {categories.map((category) => (
          <button
            type="button"
            key={category.id}
            className={`collection-row ${
              view === 'library' && collection === category.id ? 'is-active' : ''
            }`}
            onClick={() => onCollection(category.id)}
          >
            <span className={`collection-dot collection-dot--${category.id}`} />
            <span className="collection-name">{category.id}</span>
            <span className="collection-count">{category.count}</span>
          </button>
        ))}
      </div>

      <div className="sidebar-spacer" />

      <button type="button" className="preference-card" onClick={onPreferences}>
        <div className="preference-top">
          <span className="preference-label">
            <Sparkles size={14} />
            当前阅读外观
          </span>
          <Settings2 size={15} />
        </div>
        <div className="preference-main">
          <span className="preference-theme-swatch" style={{ background: theme.swatch }} />
          <div>
            <strong>{theme.name}</strong>
            <span>
              {font.name} · {settings.fontSize}px
            </span>
          </div>
        </div>
        <div className="preference-bar">
          <span style={{ width: `${((settings.fontSize - 14) / 14) * 100}%` }} />
        </div>
      </button>

      <button type="button" className="import-button" onClick={onImport}>
        <Plus size={17} strokeWidth={2.1} />
        导入书籍
        <span className="import-shortcut">{importShortcut}</span>
      </button>
    </aside>
  );
}
