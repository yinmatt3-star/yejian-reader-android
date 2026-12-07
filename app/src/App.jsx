import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Leaf, RotateCcw } from 'lucide-react';
import TitleBar from './components/TitleBar.jsx';
import Sidebar from './components/Sidebar.jsx';
import LibraryView from './components/LibraryView.jsx';
import BookmarksView from './components/BookmarksView.jsx';
import StatsView from './components/StatsView.jsx';
import SettingsView from './components/SettingsView.jsx';
import ReaderView from './components/ReaderView.jsx';
import PreferencesModal from './components/PreferencesModal.jsx';
import Toast from './components/Toast.jsx';
import ImportOverlay from './components/ImportOverlay.jsx';
import CloudImportSheet from './components/CloudImportSheet.jsx';
import ConfirmDialog from './components/ConfirmDialog.jsx';
import ContextMenu from './components/ContextMenu.jsx';
import DropOverlay from './components/DropOverlay.jsx';
import { SEED_VERSION, SAMPLE_BOOKS } from './data/samples.js';
import {
  deleteImportedBook,
  getContent,
  putBook,
  resetDatabase,
  saveImportedBook,
  seedLibrary,
} from './lib/db.js';
import { parseBookFile } from './lib/importBook.js';
import { IS_ANDROID_APP } from './lib/platform.js';
import { setDarkSystemBarIcons } from './lib/systemBars.js';
import { loadSettings, saveSettings, themeById } from './lib/settings.js';
import { addReadingSession, loadStats, saveStats } from './lib/stats.js';

const DISPLAY_KEY = 'yejian.display.v1';

export default function App() {
  const [books, setBooks] = useState([]);
  const [ready, setReady] = useState(false);
  const [bootError, setBootError] = useState('');
  const [view, setView] = useState('library');
  const [collection, setCollection] = useState('全部');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [display, setDisplay] = useState(() => localStorage.getItem(DISPLAY_KEY) || 'grid');
  const [sort, setSort] = useState('recent');
  const [settings, setSettings] = useState(loadSettings);
  const [stats, setStats] = useState(loadStats);
  const [reader, setReader] = useState(null);
  const [opening, setOpening] = useState(null);
  const [importState, setImportState] = useState(null);
  const [toast, setToast] = useState(null);
  const [preferencesOpen, setPreferencesOpen] = useState(false);
  const [cloudOpen, setCloudOpen] = useState(false);
  const [contextMenu, setContextMenu] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [dragging, setDragging] = useState(false);
  const [libraryRepaired, setLibraryRepaired] = useState(false);

  const booksRef = useRef(books);
  const fileInputRef = useRef(null);
  const dragDepth = useRef(0);
  const toastTimer = useRef(null);

  useEffect(() => {
    booksRef.current = books;
  }, [books]);

  useEffect(() => {
    saveSettings(settings);
  }, [settings]);

  // Android 全屏铺满后状态栏压在应用背景上：浅色背景用深色图标，深夜主题换成浅色图标
  useEffect(() => {
    if (!IS_ANDROID_APP) return;
    const theme = reader ? themeById(settings.theme) : null;
    setDarkSystemBarIcons(theme?.id !== 'night');
  }, [reader, settings.theme]);

  useEffect(() => {
    saveStats(stats);
  }, [stats]);

  useEffect(() => {
    localStorage.setItem(DISPLAY_KEY, display);
  }, [display]);

  useEffect(() => {
    let cancelled = false;
    const applyBooks = (list) => {
      if (cancelled) return;
      const sorted = [...list].sort(
        (a, b) => (b.lastOpenedAt || b.addedAt || 0) - (a.lastOpenedAt || a.addedAt || 0),
      );
      booksRef.current = sorted;
      setBooks(sorted);
      setReady(true);
    };
    (async () => {
      try {
        applyBooks(await seedLibrary(SAMPLE_BOOKS, SEED_VERSION));
      } catch (error) {
        // 本地书库可能被异常退出（进程被强杀）写坏，IndexedDB 打不开时先尝试重建一次
        console.error('打开书库失败，尝试重建', error);
        try {
          await resetDatabase();
          const seeded = await seedLibrary(SAMPLE_BOOKS, SEED_VERSION);
          if (cancelled) return;
          applyBooks(seeded);
          setLibraryRepaired(true);
        } catch (retryError) {
          console.error(retryError);
          if (!cancelled) {
            setBootError(retryError?.message || error?.message || '无法打开本地书库');
            setReady(true);
          }
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const showToast = useCallback((message, kind = 'success') => {
    clearTimeout(toastTimer.current);
    setToast({ message, kind, id: Date.now() });
    toastTimer.current = setTimeout(() => setToast(null), 3400);
  }, []);

  useEffect(() => {
    if (libraryRepaired) showToast('本地书库已自动重建，示例书库已恢复', 'info');
  }, [libraryRepaired, showToast]);

  useEffect(() => () => clearTimeout(toastTimer.current), []);

  const applyBookPatch = useCallback((bookId, patch, persist = true) => {
    const current = booksRef.current.find((book) => book.id === bookId);
    if (!current) return;
    const merged = { ...current, ...patch };
    const next = booksRef.current.map((book) => (book.id === bookId ? merged : book));
    booksRef.current = next;
    setBooks(next);
    setReader((prev) => {
      if (!prev || prev.book.id !== bookId) return prev;
      return { ...prev, book: { ...prev.book, ...patch } };
    });
    if (persist) putBook(merged).catch((error) => console.error('保存阅读进度失败', error));
  }, []);

  const openBook = useCallback(
    async (book, locatorOverride = null, annotationId = null) => {
      if (!book || opening) return;
      setOpening({ name: book.title, stage: '打开中…', title: '打开书籍' });
      try {
        const content = await getContent(book.id);
        if (!content) throw new Error('找不到这本书的内容，它可能已被移除');
        const initialBook = {
          ...book,
          locator: locatorOverride || book.locator || null,
          lastOpenedAt: Date.now(),
        };
        setReader({ book: initialBook, content, annotationId });
        applyBookPatch(book.id, { lastOpenedAt: Date.now() });
      } catch (error) {
        console.error(error);
        showToast(error?.message || '这本书暂时打不开', 'error');
      } finally {
        setOpening(null);
      }
    },
    [applyBookPatch, opening, showToast],
  );

  const closeReader = useCallback(() => setReader(null), []);

  const handleReaderUpdate = useCallback(
    (patch) => {
      if (!reader) return;
      applyBookPatch(reader.book.id, patch);
    },
    [applyBookPatch, reader],
  );

  const handleReadingSession = useCallback((session) => {
    if (!session || (!session.seconds && !session.pages)) return;
    setStats((prev) => {
      const next = addReadingSession(prev, session);
      // 切后台 / 退出前直接落盘，避免页面被冻结时 effect 来不及写
      saveStats(next);
      return next;
    });
  }, []);

  // Android 返回键：先关弹窗 / 面板 / 阅读器，最后才退出应用
  useEffect(() => {
    if (!IS_ANDROID_APP) return undefined;
    window.__handleAndroidBack = () => {
      if (cloudOpen) {
        setCloudOpen(false);
        return true;
      }
      if (preferencesOpen) {
        setPreferencesOpen(false);
        return true;
      }
      if (confirm) {
        setConfirm(null);
        return true;
      }
      if (contextMenu) {
        setContextMenu(null);
        return true;
      }
      if (importState || opening) return true;
      if (reader) {
        if (window.__handleReaderBack?.()) return true;
        closeReader();
        return true;
      }
      if (view !== 'library') {
        setView('library');
        return true;
      }
      return false;
    };
    return () => {
      delete window.__handleAndroidBack;
    };
  }, [
    closeReader,
    cloudOpen,
    confirm,
    contextMenu,
    importState,
    opening,
    preferencesOpen,
    reader,
    view,
  ]);

  const deleteBookmark = useCallback(
    (bookId, bookmarkId) => {
      const book = booksRef.current.find((item) => item.id === bookId);
      if (!book) return;
      const bookmarks = (book.bookmarks || []).filter((item) => item.id !== bookmarkId);
      applyBookPatch(bookId, { bookmarks });
      showToast('书签已删除', 'info');
    },
    [applyBookPatch, showToast],
  );

  const deleteAnnotation = useCallback(
    (bookId, annotationId, isNote = false) => {
      const book = booksRef.current.find((item) => item.id === bookId);
      if (!book) return;
      const annotations = (book.annotations || []).filter((item) => item.id !== annotationId);
      applyBookPatch(bookId, { annotations });
      showToast(isNote ? '笔记已删除' : '划线已删除', 'info');
    },
    [applyBookPatch, showToast],
  );

  const openAnnotation = useCallback(
    (book, annotation) => {
      openBook(
        book,
        {
          sectionIndex: annotation.sectionIndex || 0,
          pageIndex: annotation.pageIndex || 0,
          scrollTop: 0,
        },
        annotation.id,
      );
    },
    [openBook],
  );

  const removeBook = useCallback(
    async (book) => {
      try {
        await deleteImportedBook(book.id);
        const next = booksRef.current.filter((item) => item.id !== book.id);
        booksRef.current = next;
        setBooks(next);
        setReader((prev) => (prev?.book.id === book.id ? null : prev));
        showToast(`《${book.title}》已移出书架`, 'info');
      } catch (error) {
        console.error(error);
        showToast('移出书架失败，请稍后重试', 'error');
      }
    },
    [showToast],
  );

  const toggleFinished = useCallback(
    (book) => {
      const finished = !book.finished;
      applyBookPatch(book.id, {
        finished,
        progress: finished ? 1 : 0,
        lastOpenedAt: book.lastOpenedAt || Date.now(),
        locator: {
          sectionIndex: finished ? Math.max(0, (book.sectionCount || 1) - 1) : 0,
          pageIndex: 0,
          scrollTop: 0,
        },
      });
      showToast(finished ? `已将《${book.title}》标记为读完` : '已标记为未读完', 'success');
    },
    [applyBookPatch, showToast],
  );

  const handleContextAction = useCallback(
    (action) => {
      const book = contextMenu?.book;
      setContextMenu(null);
      if (!book) return;
      if (action === 'open') openBook(book);
      if (action === 'toggle-finished') toggleFinished(book);
      if (action === 'remove') {
        setConfirm({
          title: '移出书架？',
          message: `《${book.title}》的阅读进度、书签和笔记将一并删除，此操作无法撤销。`,
          confirmLabel: '移出书架',
          danger: true,
          action: () => removeBook(book),
        });
      }
    },
    [contextMenu, openBook, removeBook, toggleFinished],
  );

  const importFiles = useCallback(
    async (fileList) => {
      const files = Array.from(fileList || []);
      if (!files.length) return;
      let imported = 0;
      for (const file of files) {
        setImportState({ name: file.name, stage: '准备中…' });
        try {
          const { meta, content } = await parseBookFile(file, (stage) =>
            setImportState({ name: file.name, stage }),
          );
          await saveImportedBook(meta, content);
          const next = [meta, ...booksRef.current.filter((book) => book.id !== meta.id)];
          booksRef.current = next;
          setBooks(next);
          imported += 1;
          setView('library');
          setCollection('全部');
          setFilter('all');
          setQuery('');
        } catch (error) {
          console.error(error);
          showToast(error?.message || `《${file.name}》导入失败`, 'error');
        }
      }
      setImportState(null);
      if (imported) {
        showToast(imported === 1 ? '书籍已加入书架' : `已导入 ${imported} 本书`, 'success');
      }
    },
    [showToast],
  );

  const handleFileInput = (event) => {
    const files = event.target.files;
    if (files?.length) importFiles(files);
    event.target.value = '';
  };

  // Android 版：导入按钮先选择来源（本地文件 / 夸克 / 百度 / 坚果云 / 直链）；
  // 桌面端保持原来的系统文件选择器，行为不变。
  const openImport = useCallback(() => {
    if (IS_ANDROID_APP) setCloudOpen(true);
    else fileInputRef.current?.click();
  }, []);

  useEffect(() => {
    const onKeyDown = (event) => {
      const mod = event.metaKey || event.ctrlKey;
      if (mod && event.key.toLowerCase() === 'o' && !reader) {
        event.preventDefault();
        fileInputRef.current?.click();
      }
      if (mod && event.key.toLowerCase() === 'k' && !reader) {
        event.preventDefault();
        if (view !== 'library' && view !== 'recent') setView('library');
        setTimeout(() => document.querySelector('.search-field input')?.focus(), 60);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [reader, view]);

  useEffect(() => {
    const onDragEnter = (event) => {
      if (!event.dataTransfer?.types?.includes('Files')) return;
      event.preventDefault();
      dragDepth.current += 1;
      setDragging(true);
    };
    const onDragOver = (event) => {
      if (!event.dataTransfer?.types?.includes('Files')) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = 'copy';
    };
    const onDragLeave = (event) => {
      event.preventDefault();
      dragDepth.current = Math.max(0, dragDepth.current - 1);
      if (!dragDepth.current) setDragging(false);
    };
    const onDrop = (event) => {
      event.preventDefault();
      dragDepth.current = 0;
      setDragging(false);
      if (event.dataTransfer?.files?.length) importFiles(event.dataTransfer.files);
    };
    window.addEventListener('dragenter', onDragEnter);
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('dragenter', onDragEnter);
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDrop);
    };
  }, [importFiles]);

  const counts = useMemo(() => {
    const result = { all: books.length };
    books.forEach((book) => {
      result[book.category || '未分类'] = (result[book.category || '未分类'] || 0) + 1;
    });
    return result;
  }, [books]);

  const savedCount = useMemo(() => {
    let total = 0;
    books.forEach((book) => {
      total += book.bookmarks?.length || 0;
      (book.annotations || []).forEach((annotation) => {
        if ((annotation.note || '').trim() || annotation.kind !== 'page') total += 1;
      });
    });
    return total;
  }, [books]);

  const readerTheme = reader ? themeById(settings.theme) : null;
  const isNight = readerTheme?.id === 'night';

  if (!ready) {
    return (
      <div className="app">
        <TitleBar />
        <div className="boot-screen">
          <div className="boot-mark"><Leaf size={30} strokeWidth={1.5} /></div>
          <div className="boot-name">叶间</div>
          <div className="boot-line"><span /></div>
          <p>载入中…</p>
        </div>
      </div>
    );
  }

  if (bootError) {
    return (
      <div className="app">
        <TitleBar />
        <div className="boot-screen">
          <div className="boot-mark is-error"><BookOpen size={28} /></div>
          <div className="boot-name">书库无法打开</div>
          <p>{bootError}</p>
          <div className="boot-error-actions">
            <button type="button" className="primary-button" onClick={() => window.location.reload()}>
              <RotateCcw size={15} />
              重新载入
            </button>
            <button
              type="button"
              className="ghost-button"
              onClick={async () => {
                try {
                  await resetDatabase();
                } catch (error) {
                  console.error(error);
                }
                window.location.reload();
              }}
            >
              重建书库
            </button>
          </div>
          <small className="boot-error-hint">重建会清空本机书库，请重新导入。</small>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`app ${reader ? 'app--reader' : ''}`}
      style={readerTheme ? { '--app-reader-bg': readerTheme.bg } : undefined}
    >
      <TitleBar
        dark={isNight}
        label={reader ? reader.book.title : '叶间 · 阅读器'}
        status={
          reader
            ? `阅读中 · ${Math.round((reader.book.progress || 0) * 100)}%`
            : '本地书库'
        }
      />
      <div className="app-body">
        {reader ? (
          <ReaderView
            key={reader.book.id}
            book={reader.book}
            content={reader.content}
            initialAnnotationId={reader.annotationId}
            settings={settings}
            onSettingsChange={setSettings}
            onClose={closeReader}
            onUpdate={handleReaderUpdate}
            onSession={handleReadingSession}
            onToast={showToast}
            onDeleteBookmark={(bookmarkId) => deleteBookmark(reader.book.id, bookmarkId)}
          />
        ) : (
          <>
            <Sidebar
              view={view}
              collection={collection}
              counts={counts}
              savedCount={savedCount}
              settings={settings}
              onNavigate={(next) => {
                setView(next);
                if (next === 'library') setCollection('全部');
              }}
              onCollection={(category) => {
                setCollection(category);
                setView('library');
                setFilter('all');
              }}
              onImport={openImport}
              onPreferences={() => setPreferencesOpen(true)}
            />
            {view === 'bookmarks' ? (
              <BookmarksView
                books={books}
                onOpenAt={(book, locator) => openBook(book, locator)}
                onOpenAnnotation={openAnnotation}
                onDeleteBookmark={deleteBookmark}
                onDeleteAnnotation={deleteAnnotation}
              />
            ) : view === 'stats' ? (
              <StatsView stats={stats} books={books} onOpen={openBook} />
            ) : view === 'settings' ? (
              <SettingsView
                settings={settings}
                onChange={(patch) => setSettings((prev) => ({ ...prev, ...patch }))}
              />
            ) : (
              <LibraryView
                books={books}
                view={view}
                collection={collection}
                query={query}
                setQuery={setQuery}
                filter={filter}
                setFilter={setFilter}
                display={display}
                setDisplay={setDisplay}
                sort={sort}
                setSort={setSort}
                onOpen={openBook}
                onImport={openImport}
                onMore={(book, rect) =>
                  setContextMenu({ book, x: rect.right - 208, y: rect.bottom })
                }
                onClearFilters={() => setFilter('all')}
              />
            )}
          </>
        )}
      </div>

      <input
        ref={fileInputRef}
        type="file"
        className="hidden-input"
        multiple
        accept=".epub,.pdf,.txt,.md,.markdown,.html,.htm,.docx,.fb2,.cbz,.mobi,.azw,.azw3"
        onChange={handleFileInput}
      />

      {preferencesOpen ? (
        <PreferencesModal
          settings={settings}
          onChange={(patch) => setSettings((prev) => ({ ...prev, ...patch }))}
          onClose={() => setPreferencesOpen(false)}
        />
      ) : null}

      {contextMenu ? (
        <ContextMenu
          menu={contextMenu}
          onClose={() => setContextMenu(null)}
          onAction={handleContextAction}
        />
      ) : null}

      <ConfirmDialog
        dialog={confirm}
        onClose={() => setConfirm(null)}
        onConfirm={() => {
          const action = confirm?.action;
          setConfirm(null);
          action?.();
        }}
      />

      <CloudImportSheet
        open={cloudOpen}
        onClose={() => setCloudOpen(false)}
        onPickLocal={() => fileInputRef.current?.click()}
        onImportFile={(file) => importFiles([file])}
      />

      <ImportOverlay state={importState || opening} />
      <DropOverlay active={dragging} />
      <Toast toast={toast} />
    </div>
  );
}
