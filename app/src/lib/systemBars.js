// Android 系统栏适配（仅 APK 内生效）
// MainActivity 通过 JavaScript 桥暴露：
//   AndroidSystemBars.getSafeInsets() -> '{"top":24,"bottom":48,"left":0,"right":0}'（单位 dp）
//   AndroidSystemBars.setDarkIcons(bool)
// 安全区写入 :root 的 --safe-* 变量，mobile.css 里的页面布局统一消费这些变量；
// 万一原生桥不可用，CSS 里还有 env(safe-area-inset-*) 兜底。
const NATIVE =
  typeof window !== 'undefined' && window.AndroidSystemBars ? window.AndroidSystemBars : null;

export const HAS_NATIVE_SYSTEM_BARS = Boolean(NATIVE);

function toPx(value) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? `${Math.round(number)}px` : '0px';
}

function applyInsets(insets) {
  if (!insets || typeof insets !== 'object') return;
  const root = document.documentElement;
  root.style.setProperty('--safe-top', toPx(insets.top));
  root.style.setProperty('--safe-bottom', toPx(insets.bottom));
  root.style.setProperty('--safe-left', toPx(insets.left));
  root.style.setProperty('--safe-right', toPx(insets.right));
}

export function initSystemBars() {
  if (!NATIVE) return;
  window.__applySafeInsets = applyInsets;
  const read = () => {
    try {
      applyInsets(JSON.parse(NATIVE.getSafeInsets()));
    } catch (error) {
      console.warn('读取 Android 安全区失败', error);
    }
  };
  read();
  // 冷启动时原生 insets 可能比首个 JS 帧稍晚分发，补读两次
  setTimeout(read, 150);
  setTimeout(read, 800);
}

/** 状态栏 / 导航栏图标：浅色背景传 true（深色图标），深夜主题传 false（浅色图标）。 */
export function setDarkSystemBarIcons(dark) {
  if (!NATIVE) return;
  try {
    NATIVE.setDarkIcons(Boolean(dark));
  } catch (error) {
    /* 桥不可用时忽略 */
  }
}

/**
 * 原生层是否要屏蔽系统的文字选中菜单（复制 / 全选 / 翻译）。
 * 只在正文里有选区时为 true；输入框里的系统菜单保持可用。
 */
export function setSelectionMenuSuppressed(suppressed) {
  if (!NATIVE) return;
  try {
    NATIVE.setSelectionMenuSuppressed(Boolean(suppressed));
  } catch (error) {
    /* 桥不可用时忽略 */
  }
}
