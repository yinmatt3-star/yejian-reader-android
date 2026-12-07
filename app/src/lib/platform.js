// 运行平台判定
// 移动端构建通过 vite --mode mobile（.env.mobile 里 VITE_TARGET=android）注入标记，
// 桌面端（Electron / 浏览器预览）保持原有行为不变。
export const IS_ANDROID_APP = import.meta.env.VITE_TARGET === 'android';
export const IS_DESKTOP_APP =
  typeof window !== 'undefined' && Boolean(window.desktop?.isDesktop);
export const IS_TOUCH = IS_ANDROID_APP;
