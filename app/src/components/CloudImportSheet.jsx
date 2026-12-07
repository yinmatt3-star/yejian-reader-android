import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Cloud,
  Copy,
  Download,
  ExternalLink,
  FileText,
  FolderOpen,
  Info,
  Link2,
  Loader2,
  LogIn,
  LogOut,
  RefreshCw,
  Smartphone,
  X,
} from 'lucide-react';
import {
  formatBytes,
  hasExternalApp,
  isCloudNativeAvailable,
  nativeDownload,
  nativeFileToFile,
  openExternalApp,
  setCapturedHandler,
} from '../lib/cloud/native.js';
import { ensureEbookName, isEbookName, parseShareInput } from '../lib/cloud/share.js';
import {
  clearNutAccount,
  downloadNutstoreFile,
  listNutstore,
  loadNutAccount,
  parentPath,
  saveNutAccount,
} from '../lib/cloud/nutstore.js';

const TABS = [
  { id: 'local', label: '本地', icon: Smartphone },
  { id: 'quark', label: '夸克', icon: Cloud },
  { id: 'baidu', label: '百度', icon: Cloud },
  { id: 'nutstore', label: '坚果云', icon: FolderOpen },
  { id: 'direct', label: '直链', icon: Link2 },
];

// 按优先级尝试：夸克网盘 App → 夸克浏览器；百度网盘 App。
const APP_PACKAGES = {
  quark: ['com.quark.clouddrive', 'com.quark.browser'],
  baidu: ['com.baidu.netdisk'],
};

function filenameFromUrl(url = '') {
  try {
    const pathname = new URL(url).pathname;
    const last = decodeURIComponent(pathname.split('/').filter(Boolean).pop() || '');
    return last;
  } catch {
    return '';
  }
}

function Status({ status, progress }) {
  if (!status) return null;
  const Icon =
    status.kind === 'error'
      ? AlertCircle
      : status.kind === 'success'
        ? CheckCircle2
        : status.kind === 'busy'
          ? Loader2
          : Info;
  return (
    <div className={`cloud-status is-${status.kind}`}>
      <Icon size={16} className={status.kind === 'busy' ? 'is-spinning' : undefined} />
      <div>
        <p>{status.text}</p>
        {progress ? <small>已接收 {formatBytes(progress)}</small> : null}
      </div>
    </div>
  );
}

export default function CloudImportSheet({ open, onClose, onPickLocal, onImportFile }) {
  const [tab, setTab] = useState('local');
  const [status, setStatus] = useState(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [shareText, setShareText] = useState('');
  const [directUrl, setDirectUrl] = useState('');
  const [directName, setDirectName] = useState('');
  const [nutAccount, setNutAccount] = useState(() => loadNutAccount());
  const [nutEmail, setNutEmail] = useState(() => loadNutAccount()?.email || '');
  const [nutPassword, setNutPassword] = useState(() => loadNutAccount()?.password || '');
  const [nutPath, setNutPath] = useState('/');
  const [nutItems, setNutItems] = useState(null);
  const [nutLoading, setNutLoading] = useState(false);
  const nutAccountRef = useRef(nutAccount);
  const nutAutoRef = useRef(false);

  const nativeReady = isCloudNativeAvailable();
  const parsed = useMemo(() => parseShareInput(shareText), [shareText]);
  const parsedProvider = parsed && parsed.provider !== 'direct' ? parsed : null;

  useEffect(() => {
    nutAccountRef.current = nutAccount;
  }, [nutAccount]);

  useEffect(() => {
    if (!open) return;
    setStatus(null);
    setProgress(0);
  }, [open]);

  useEffect(() => {
    if (tab !== 'quark' && tab !== 'baidu') {
      setCapturedHandler(null);
    }
    setStatus(null);
  }, [tab]);

  const runImport = useCallback(
    async (fileInfo, mime) => {
      setStatus({ kind: 'busy', text: `正在下载《${fileInfo.name}》…` });
      const downloaded = await nativeDownload({
        url: fileInfo.url,
        headers: fileInfo.headers || {},
        name: fileInfo.name,
        onProgress: (bytes) => setProgress(bytes),
      });
      if (downloaded.size > 200 * 1024 * 1024) {
        throw new Error('文件超过 200 MB，建议在网盘里先压缩或转成 EPUB 再导入');
      }
      setStatus({ kind: 'busy', text: '下载完成，正在解析书籍…' });
      const file = await nativeFileToFile({
        path: downloaded.path,
        name: fileInfo.name,
        type: mime || '',
      });
      await onImportFile(file);
      setProgress(0);
      onClose();
    },
    [onClose, onImportFile],
  );

  // 原生 WebView 里点「下载」后，浏览器会回调这里
  useEffect(() => {
    if (!open) return undefined;
    if (tab !== 'quark' && tab !== 'baidu') return undefined;
    setCapturedHandler(async (info) => {
      if (busy) return;
      if (info.error) {
        setStatus({ kind: 'error', text: info.error });
        return;
      }
      const rawName =
        info.name || filenameFromUrl(info.url) || info.pageTitle || '云端书籍';
      const name = ensureEbookName(rawName, info.mime);
      if (!isEbookName(name)) {
        setStatus({
          kind: 'error',
          text: `「${rawName}」不是可导入的书籍格式（EPUB / PDF / TXT / MOBI 等）。`,
        });
        return;
      }
      setBusy(true);
      try {
        // 网盘 CDN 会校验来源页，补上对应网盘的 Referer
        const referer = tab === 'quark' ? 'https://pan.quark.cn/' : 'https://pan.baidu.com/';
        await runImport({ url: info.url, name, headers: { Referer: referer } }, info.mime);
      } catch (error) {
        setStatus({ kind: 'error', text: error?.message || '下载失败，请重试' });
      } finally {
        setBusy(false);
      }
    });
    return () => setCapturedHandler(null);
  }, [open, tab, busy, runImport]);

  const openProviderApp = () => {
    if (!parsedProvider || parsedProvider.provider !== tab) {
      setStatus({ kind: 'error', text: '请先粘贴分享链接' });
      return;
    }
    if (!nativeReady) {
      setStatus({ kind: 'error', text: '此功能需要在 Android 版应用内使用' });
      return;
    }
    const packages = APP_PACKAGES[tab] || [];
    if (!hasExternalApp(packages)) {
      setStatus({ kind: 'error', text: `请先安装${tab === 'quark' ? '夸克' : '百度网盘'}应用` });
      return;
    }
    if (openExternalApp(parsedProvider.pageUrl, packages)) {
      setStatus({ kind: 'info', text: '已跳转到应用，下载后回到书库导入。' });
    } else {
      setStatus({ kind: 'error', text: '跳转失败，请稍后重试' });
    }
  };

  const copyPwd = async () => {
    if (!parsedProvider?.pwd) return;
    try {
      await navigator.clipboard.writeText(parsedProvider.pwd);
      setStatus({ kind: 'success', text: '提取码已复制' });
    } catch {
      setStatus({ kind: 'info', text: `提取码：${parsedProvider.pwd}` });
    }
  };

  const loadNutDir = useCallback(
    async (account, path) => {
      setNutLoading(true);
      setStatus(null);
      try {
        const items = await listNutstore({ email: account.email, password: account.password, path });
        setNutItems(items);
        setNutPath(path);
      } catch (error) {
        if (error?.status === 401) {
          clearNutAccount();
          setNutAccount(null);
          setNutItems(null);
        }
        setStatus({ kind: 'error', text: error?.message || '读取坚果云目录失败' });
      } finally {
        setNutLoading(false);
      }
    },
    [],
  );

  // 已保存过账号：每次打开坚果云页签只自动连一次，避免网络异常时反复请求
  useEffect(() => {
    if (!open || tab !== 'nutstore') {
      nutAutoRef.current = false;
      return;
    }
    if (nutAutoRef.current) return;
    const account = nutAccountRef.current;
    if (account) {
      nutAutoRef.current = true;
      loadNutDir(account, '/');
    }
  }, [open, tab, loadNutDir]);

  const connectNutstore = async () => {
    const email = nutEmail.trim();
    const password = nutPassword.trim();
    if (!email || !password) {
      setStatus({ kind: 'error', text: '请填写坚果云邮箱和应用密码' });
      return;
    }
    setNutLoading(true);
    setStatus({ kind: 'busy', text: '正在连接坚果云…' });
    const account = { email, password };
    try {
      const items = await listNutstore({ ...account, path: '/' });
      saveNutAccount(account);
      setNutAccount(account);
      setNutItems(items);
      setNutPath('/');
      setStatus({ kind: 'success', text: '坚果云已连接' });
    } catch (error) {
      setStatus({ kind: 'error', text: error?.message || '连接坚果云失败' });
    } finally {
      setNutLoading(false);
    }
  };

  const importNutFile = async (item) => {
    if (busy) return;
    const name = ensureEbookName(item.name);
    if (!isEbookName(name)) {
      setStatus({ kind: 'error', text: '这个文件不是可导入的书籍格式' });
      return;
    }
    setBusy(true);
    setStatus({ kind: 'busy', text: `正在下载《${name}》…` });
    try {
      const downloaded = await downloadNutstoreFile({
        email: nutAccount.email,
        password: nutAccount.password,
        path: item.path,
        name,
        onProgress: (bytes) => setProgress(bytes),
      });
      setStatus({ kind: 'busy', text: '下载完成，正在解析书籍…' });
      const file = await nativeFileToFile({ path: downloaded.path, name });
      await onImportFile(file);
      setProgress(0);
      onClose();
    } catch (error) {
      setStatus({ kind: 'error', text: error?.message || '下载失败，请重试' });
    } finally {
      setBusy(false);
    }
  };

  const importDirect = async () => {
    const url = directUrl.trim();
    if (!/^https?:\/\//i.test(url)) {
      setStatus({ kind: 'error', text: '请填写以 http(s):// 开头的下载直链' });
      return;
    }
    if (!nativeReady) {
      setStatus({ kind: 'error', text: '此功能需要在 Android 版应用内使用' });
      return;
    }
    const guessed = directName.trim() || filenameFromUrl(url);
    const name = ensureEbookName(guessed);
    if (!isEbookName(name)) {
      setStatus({ kind: 'error', text: '链接里识别不出书籍文件名，请在下方填写完整文件名（含后缀）' });
      return;
    }
    setBusy(true);
    try {
      await runImport({ url, name }, '');
    } catch (error) {
      setStatus({ kind: 'error', text: error?.message || '下载失败，请重试' });
    } finally {
      setBusy(false);
    }
  };

  const logoutNutstore = () => {
    clearNutAccount();
    setNutAccount(null);
    setNutItems(null);
    setNutPath('/');
    setNutPassword('');
    setStatus({ kind: 'info', text: '已退出坚果云' });
  };

  if (!open) return null;

  const account = nutAccount;
  const showLogin = !account;

  return (
    <div className="cloud-backdrop" role="presentation" onClick={onClose}>
      <div
        className="cloud-sheet"
        role="dialog"
        aria-modal="true"
        aria-label="从网盘导入书籍"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="cloud-grab" aria-hidden="true" />
        <header className="cloud-head">
          <div>
            <h2>导入书籍</h2>
          </div>
          <button type="button" className="cloud-close" onClick={onClose} aria-label="关闭">
            <X size={18} />
          </button>
        </header>

        <div className="cloud-tabs" role="tablist" aria-label="导入来源">
          {TABS.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={tab === item.id}
                className={`cloud-tab ${tab === item.id ? 'is-active' : ''}`}
                onClick={() => setTab(item.id)}
              >
                <Icon size={14} />
                {item.label}
              </button>
            );
          })}
        </div>

        <div className="cloud-scroll">
          {tab === 'local' ? (
            <section className="cloud-panel">
              <button
                type="button"
                className="cloud-drop"
                onClick={() => {
                  onPickLocal();
                  onClose();
                }}
              >
                <span className="cloud-drop-icon">
                  <BookOpen size={24} strokeWidth={1.6} />
                </span>
                <strong>从手机里选择书籍</strong>
                <small>EPUB、PDF、TXT、Markdown、HTML、DOCX、FB2、CBZ、MOBI、AZW、AZW3</small>
              </button>
            </section>
          ) : null}

          {tab === 'quark' || tab === 'baidu' ? (
            <section className="cloud-panel">
              <label className="cloud-field">
                <span>分享链接</span>
                <textarea
                  rows={3}
                  value={shareText}
                  onChange={(event) => setShareText(event.target.value)}
                  placeholder={`粘贴${tab === 'quark' ? '夸克' : '百度网盘'}分享链接和提取码`}
                  spellCheck={false}
                />
              </label>

              {parsedProvider && parsedProvider.provider === tab ? (
                <div className="cloud-parsed">
                  <span className="cloud-parsed-dot" style={{ background: tab === 'quark' ? '#2f6bff' : '#2b6cff' }} />
                  <div>
                    <strong>已识别分享 {parsedProvider.id}</strong>
                    <small>
                      {parsedProvider.pwd ? `提取码 ${parsedProvider.pwd}` : '无提取码'}
                    </small>
                  </div>
                  {parsedProvider.pwd ? (
                    <button type="button" className="cloud-mini" onClick={copyPwd}>
                      <Copy size={12} />
                      复制
                    </button>
                  ) : null}
                </div>
              ) : shareText.trim() ? (
                <p className="cloud-error-line">没有识别出{tab === 'quark' ? '夸克' : '百度网盘'}分享链接</p>
              ) : null}

              <div className="cloud-app-actions">
                <button
                  type="button"
                  className="cloud-primary"
                  onClick={openProviderApp}
                  disabled={!parsedProvider || parsedProvider.provider !== tab || busy}
                >
                  <ExternalLink size={16} />
                  在{tab === 'quark' ? '夸克' : '百度网盘'}中打开
                </button>
              </div>

              <p className="cloud-note">下载后回到书库导入。</p>

              {!nativeReady ? (
                <p className="cloud-warn">
                  <AlertCircle size={14} />
                  仅 Android 版可用。
                </p>
              ) : null}
            </section>
          ) : null}

          {tab === 'nutstore' ? (
            <section className="cloud-panel">
              {showLogin ? (
                <>
                  <div className="cloud-login-card">
                    <div className="cloud-login-title">
                      <span className="cloud-provider-mark" style={{ background: 'rgba(31,157,99,0.12)', color: '#1f9d63' }}>
                        <Cloud size={16} />
                      </span>
                      <div>
                        <strong>连接坚果云</strong>
                        <small>用应用密码登录</small>
                      </div>
                    </div>
                    <label className="cloud-field">
                      <span>坚果云邮箱</span>
                      <input
                        type="email"
                        autoComplete="username"
                        value={nutEmail}
                        onChange={(event) => setNutEmail(event.target.value)}
                        placeholder="you@example.com"
                      />
                    </label>
                    <label className="cloud-field">
                      <span>应用密码</span>
                      <input
                        type="password"
                        autoComplete="current-password"
                        value={nutPassword}
                        onChange={(event) => setNutPassword(event.target.value)}
                        placeholder="应用密码"
                      />
                    </label>
                    <button
                      type="button"
                      className="cloud-primary"
                      onClick={connectNutstore}
                      disabled={nutLoading || !nativeReady}
                    >
                      {nutLoading ? <Loader2 size={16} className="is-spinning" /> : <LogIn size={16} />}
                      连接并浏览
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div className="cloud-pathbar">
                    <button
                      type="button"
                      className="cloud-mini"
                      onClick={() => loadNutDir(account, parentPath(nutPath))}
                      disabled={nutPath === '/' || nutLoading}
                    >
                      <ChevronLeft size={13} />
                      上一级
                    </button>
                    <span className="cloud-path" title={nutPath}>
                      {nutPath}
                    </span>
                    <button
                      type="button"
                      className="cloud-mini"
                      onClick={() => loadNutDir(account, nutPath)}
                      disabled={nutLoading}
                    >
                      <RefreshCw size={13} className={nutLoading ? 'is-spinning' : undefined} />
                    </button>
                    <button type="button" className="cloud-mini" onClick={logoutNutstore}>
                      <LogOut size={13} />
                      退出
                    </button>
                  </div>

                  {nutLoading && !nutItems ? (
                    <div className="cloud-loading">
                      <Loader2 size={18} className="is-spinning" />
                      正在读取目录…
                    </div>
                  ) : nutItems && nutItems.length ? (
                    <div className="cloud-list">
                      {nutItems.map((item) => (
                        <button
                          key={item.path}
                          type="button"
                          className={`cloud-row ${item.isDir ? 'is-dir' : ''} ${
                            !item.isDir && !item.isEbook ? 'is-unsupported' : ''
                          }`}
                          disabled={(!item.isDir && !item.isEbook) || busy}
                          onClick={() => (item.isDir ? loadNutDir(account, item.path) : importNutFile(item))}
                        >
                          <span className="cloud-row-icon">
                            {item.isDir ? <FolderOpen size={18} /> : <FileText size={18} />}
                          </span>
                          <span className="cloud-row-text">
                            <strong>{item.name}</strong>
                            <small>{item.isDir ? '文件夹' : item.isEbook ? formatBytes(item.size) : '不是书籍格式'}</small>
                          </span>
                          {item.isDir ? <ChevronRight size={15} /> : null}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div className="cloud-empty">
                      <FolderOpen size={22} />
                      <p>暂无书籍</p>
                      <small>EPUB · PDF · TXT · 更多</small>
                    </div>
                  )}

                  <p className="cloud-note">点文件即可导入。</p>
                </>
              )}
            </section>
          ) : null}

          {tab === 'direct' ? (
            <section className="cloud-panel">
              <label className="cloud-field">
                <span>下载直链</span>
                <input
                  type="url"
                  value={directUrl}
                  onChange={(event) => setDirectUrl(event.target.value)}
                  placeholder="https://…/book.epub"
                  spellCheck={false}
                />
              </label>
              <label className="cloud-field">
                <span>文件名（可选，带后缀）</span>
                <input
                  value={directName}
                  onChange={(event) => setDirectName(event.target.value)}
                  placeholder="例如：纳瓦尔宝典.epub"
                  spellCheck={false}
                />
              </label>
              <button type="button" className="cloud-primary" onClick={importDirect} disabled={busy || !directUrl.trim()}>
                <Download size={16} />
                导入
              </button>
            </section>
          ) : null}

          <Status status={status} progress={progress} />
        </div>
      </div>
    </div>
  );
}
