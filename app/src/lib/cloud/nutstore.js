// 坚果云（Nutstore）WebDAV 客户端
// 坚果云为每个账号提供 WebDAV：https://dav.jianguoyun.com/dav/
// 账号 = 登录邮箱，密码 = 「账号信息 → 安全选项 → 第三方应用管理」里生成的应用密码。
import { nativeDownload, nativeRequest } from './native.js';
import { isEbookName } from './share.js';

const BASE = 'https://dav.jianguoyun.com/dav';
const ACCOUNT_KEY = 'yejian.cloud.nutstore.v1';

const PROPFIND_BODY = `<?xml version="1.0" encoding="utf-8"?>
<d:propfind xmlns:d="DAV:">
  <d:prop>
    <d:displayname/>
    <d:getcontentlength/>
    <d:getlastmodified/>
    <d:resourcetype/>
  </d:prop>
</d:propfind>`;

export function loadNutAccount() {
  try {
    const raw = localStorage.getItem(ACCOUNT_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data?.email || !data?.password) return null;
    return data;
  } catch {
    return null;
  }
}

export function saveNutAccount(account) {
  if (!account?.email || !account?.password) return;
  localStorage.setItem(ACCOUNT_KEY, JSON.stringify(account));
}

export function clearNutAccount() {
  localStorage.removeItem(ACCOUNT_KEY);
}

function encodeBasic(value) {
  const bytes = new TextEncoder().encode(value);
  let binary = '';
  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte);
  });
  return btoa(binary);
}

function authHeader(email, password) {
  return `Basic ${encodeBasic(`${email}:${password}`)}`;
}

function encodePath(path = '/') {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  if (normalized === '/') return '/';
  return normalized
    .split('/')
    .map((part, index) => (index === 0 ? '' : encodeURIComponent(part)))
    .join('/');
}

function normalizePath(path = '/') {
  const normalized = `/${String(path).replace(/^\/+|\/+$/g, '')}`;
  return normalized === '/' ? '/' : normalized;
}

export function joinPath(dir, name) {
  const base = normalizePath(dir);
  return normalizePath(`${base === '/' ? '' : base}/${name}`);
}

export function parentPath(path) {
  const normalized = normalizePath(path);
  if (normalized === '/') return '/';
  const parts = normalized.split('/').filter(Boolean);
  parts.pop();
  return parts.length ? `/${parts.join('/')}` : '/';
}

function childText(element, localName) {
  if (!element) return '';
  const nodes = element.getElementsByTagName('*');
  for (let index = 0; index < nodes.length; index += 1) {
    if (nodes[index].localName === localName) return nodes[index].textContent || '';
  }
  return '';
}

function pathFromHref(href) {
  if (!href) return '';
  let pathname = href;
  try {
    pathname = new URL(href, BASE).pathname;
  } catch {
    /* 已经是路径 */
  }
  let decoded = pathname;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    /* 保持原样 */
  }
  const marker = decoded.indexOf('/dav');
  if (marker >= 0) decoded = decoded.slice(marker + 4);
  return normalizePath(decoded || '/');
}

function parseMultiStatus(xmlText, currentPath) {
  const doc = new DOMParser().parseFromString(xmlText, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length) {
    throw new Error('坚果云返回的数据无法解析');
  }
  const responses = Array.from(doc.getElementsByTagName('*')).filter(
    (node) => node.localName === 'response',
  );
  const items = [];
  for (const response of responses) {
    const path = pathFromHref(childText(response, 'href'));
    if (!path) continue;
    if (path === normalizePath(currentPath)) continue;
    const isDir = Array.from(response.getElementsByTagName('*')).some(
      (node) => node.localName === 'collection',
    );
    const name = path.split('/').filter(Boolean).pop() || '';
    if (!name) continue;
    const size = Number(childText(response, 'getcontentlength')) || 0;
    items.push({
      name,
      path,
      isDir,
      size,
      modified: childText(response, 'getlastmodified'),
      isEbook: !isDir && isEbookName(name),
    });
  }
  items.sort((a, b) => {
    if (a.isDir !== b.isDir) return a.isDir ? -1 : 1;
    return a.name.localeCompare(b.name, 'zh-Hans-CN');
  });
  return items;
}

export async function listNutstore({ email, password, path = '/' }) {
  const res = await nativeRequest({
    method: 'PROPFIND',
    url: `${BASE}${encodePath(path)}`,
    headers: {
      Authorization: authHeader(email, password),
      Depth: '1',
      'Content-Type': 'application/xml; charset=utf-8',
      'User-Agent': 'YejianReader/2.0 (Android)',
    },
    body: PROPFIND_BODY,
  });
  if (res.status >= 400) {
    const error = new Error(
      res.status === 401
        ? '坚果云邮箱或应用密码不正确'
        : res.status === 404
          ? '这个目录不存在'
          : `坚果云返回错误 ${res.status}`,
    );
    error.status = res.status;
    throw error;
  }
  return parseMultiStatus(res.body || '', path);
}

export async function downloadNutstoreFile({ email, password, path, name, onProgress }) {
  const file = await nativeDownload({
    url: `${BASE}${encodePath(path)}`,
    headers: {
      Authorization: authHeader(email, password),
      'User-Agent': 'YejianReader/2.0 (Android)',
    },
    name,
    onProgress,
  });
  return file;
}
