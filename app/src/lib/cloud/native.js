// 网盘导入的原生桥
// ---------------------------------------------------------------------------
// 为什么需要原生桥：
// 1. 夸克 / 百度网盘的核心接口都带反爬与登录 Cookie，纯 WebView fetch 会被 CORS 拦死；
// 2. 坚果云的 WebDAV 需要 PROPFIND 方法，浏览器 fetch 与 Java HttpURLConnection 都不允许，
//    只能在原生层用反射设置请求方法；
// 3. 大文件下载如果走 JS Bridge 传 base64 会撑爆内存，所以原生下载到缓存目录，
//    再把文件路径交给页面，用 Capacitor 的本地文件服务读取字节。
import { Capacitor } from '@capacitor/core';

export const CLOUD_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0 Safari/537.36';

const pending = new Map();
let capturedHandler = null;
let seq = 0;

function bridge() {
  if (typeof window === 'undefined') return null;
  const api = window.AndroidCloud;
  return api && typeof api.isAvailable === 'function' ? api : null;
}

export function isCloudNativeAvailable() {
  return Boolean(bridge()?.isAvailable());
}

export function setCapturedHandler(handler) {
  capturedHandler = typeof handler === 'function' ? handler : null;
}

if (typeof window !== 'undefined') {
  window.__yejianCloudEvent = (raw) => {
    let event;
    try {
      event = JSON.parse(raw);
    } catch {
      return;
    }
    if (!event || !event.type) return;
    if (event.type === 'captured') {
      capturedHandler?.(event.data || {});
      return;
    }
    const entry = pending.get(event.id);
    if (!entry) return;
    const data = event.data || {};
    if (event.type === 'progress') {
      entry.onProgress?.(Number(data.bytes) || 0);
      return;
    }
    pending.delete(event.id);
    if (event.type === 'error') {
      entry.reject(new Error(data.message || '网盘请求失败'));
      return;
    }
    entry.resolve(data);
  };
}

function call(method, args, { onProgress } = {}) {
  const api = bridge();
  if (!api) {
    return Promise.reject(new Error('网盘导入需要在 Android 版应用内使用'));
  }
  const id = `c${Date.now().toString(36)}${(seq += 1).toString(36)}`;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject, onProgress });
    try {
      api[method](id, ...args);
    } catch (error) {
      pending.delete(id);
      reject(error);
    }
  });
}

/**
 * 原生发起的 HTTP 请求（支持 WebDAV 这类自定义方法）。
 * 返回 { status, body, headers, url }
 */
export function nativeRequest({ method = 'GET', url, headers = {}, body = '' }) {
  return call('request', [method, url, JSON.stringify(headers || {}), body || '']);
}

/**
 * 原生下载：流式写入 App 缓存目录，返回真实文件路径。
 * 返回 { path, size, name, url }
 */
export function nativeDownload({ url, headers = {}, name = '', onProgress }) {
  return call('download', [url, JSON.stringify(headers || {}), name || ''], { onProgress });
}

export function openCloudWeb(url, hint = '') {
  const api = bridge();
  if (!api) throw new Error('网盘导入需要在 Android 版应用内使用');
  api.openWeb(url, hint || '');
}

export function closeCloudWeb() {
  try {
    bridge()?.closeWeb();
  } catch {
    /* 忽略 */
  }
}

/** 是否安装了指定应用（按优先级传多个包名）。 */
export function hasExternalApp(packages) {
  const api = bridge();
  if (!api || typeof api.hasApp !== 'function') return false;
  const list = Array.isArray(packages) ? packages : [packages];
  return list.some((name) => {
    try {
      return Boolean(api.hasApp(name));
    } catch {
      return false;
    }
  });
}

/** 用本机网盘 App 打开分享链接；返回是否成功发起跳转。 */
export function openExternalApp(url, packages) {
  const api = bridge();
  if (!api || typeof api.openExternal !== 'function') return false;
  const list = Array.isArray(packages) ? packages : [packages];
  const target = list.find((name) => {
    try {
      return Boolean(api.hasApp(name));
    } catch {
      return false;
    }
  });
  if (!target) return false;
  try {
    api.openExternal(url, target);
    return true;
  } catch {
    return false;
  }
}

export function nativeCookie(url) {
  try {
    return bridge()?.getCookie(url) || '';
  } catch {
    return '';
  }
}

/** 把原生缓存的书籍文件读成 File，交给现有的解析器。 */
export async function nativeFileToFile({ path, name, type = '' }) {
  if (!path) throw new Error('没有拿到下载好的文件');
  const res = await fetch(Capacitor.convertFileSrc(path));
  if (!res.ok) throw new Error('读取下载文件失败');
  const buffer = await res.arrayBuffer();
  return new File([buffer], name || 'cloud-book', { type: type || '' });
}

export function formatBytes(bytes) {
  const value = Number(bytes) || 0;
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(0)} KB`;
  if (value < 1024 * 1024 * 1024) return `${(value / (1024 * 1024)).toFixed(1)} MB`;
  return `${(value / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}
