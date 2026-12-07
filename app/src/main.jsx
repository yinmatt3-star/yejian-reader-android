import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import { IS_ANDROID_APP } from './lib/platform.js';
import { initSystemBars } from './lib/systemBars.js';
import './styles/base.css';
import './styles/library.css';
import './styles/reader.css';
import './styles/mobile.css';
import './styles/cloud.css';

// 移动端构建：给 <html> 打标记，所有移动端样式只在 .is-mobile 下生效，桌面端不受影响
if (IS_ANDROID_APP) {
  document.documentElement.classList.add('is-mobile');
  const themeColor = document.querySelector('meta[name="theme-color"]');
  if (themeColor) themeColor.setAttribute('content', '#ece9e2');
  // 读取原生状态栏 / 导航栏安全区，写入 --safe-* 变量
  initSystemBars();
}

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
