import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Bookmark,
  ChevronLeft,
  ChevronRight,
  ListTree,
  Loader2,
  Search,
} from 'lucide-react';
import SettingsPanel from './reader/SettingsPanel.jsx';
import TocPanel from './reader/TocPanel.jsx';
import SearchPanel from './reader/SearchPanel.jsx';
import PdfStage from './reader/PdfStage.jsx';
import ComicStage from './reader/ComicStage.jsx';
import SelectionToolbar from './reader/SelectionToolbar.jsx';
import AnnotationDialog from './reader/AnnotationDialog.jsx';
import { DEFAULT_SETTINGS, fontById, themeById } from '../lib/settings.js';
import { IS_ANDROID_APP } from '../lib/platform.js';
import { setSelectionMenuSuppressed } from '../lib/systemBars.js';
import {
  annotationsForPage,
  annotationsForSection,
  applyMarks,
  createAnnotationId,
  readSelection,
} from '../lib/annotations.js';
import { clamp, stripHtml, truncate } from '../lib/utils.js';

const PAGE_GAP = 84;

// 分栏布局：单栏时一屏一列；双栏时一屏两列，翻页步长随之翻倍。
// 宽度统一取整，并给分栏容器锁定整数宽度：视口宽度带小数时，浏览器按
// width:100% 计算出的栏宽和 JS 算出的平移量会逐页累积偏差，导致行尾切字。
function columnMetrics(width, columnsPerView) {
  if (!width) return { columnWidth: 0, pageStep: 0, sheetWidth: 0 };
  const total = Math.floor(width);
  if (columnsPerView === 2) {
    const columnWidth = Math.floor((total - PAGE_GAP) / 2);
    const sheetWidth = columnWidth * 2 + PAGE_GAP;
    return { columnWidth, pageStep: sheetWidth + PAGE_GAP, sheetWidth };
  }
  return { columnWidth: total, pageStep: total + PAGE_GAP, sheetWidth: total };
}

function sectionFromProgress(sectionChars, progress) {
  const total = sectionChars.reduce((sum, value) => sum + value, 0) || 1;
  const target = total * clamp(progress || 0, 0, 1);
  let cursor = 0;
  for (let i = 0; i < sectionChars.length; i += 1) {
    cursor += sectionChars[i];
    if (target <= cursor) return i;
  }
  return Math.max(0, sectionChars.length - 1);
}

function isEditableElement(element) {
  if (!element) return false;
  return (
    element.tagName === 'INPUT' ||
    element.tagName === 'TEXTAREA' ||
    element.tagName === 'SELECT' ||
    element.isContentEditable
  );
}

function ChapterMarker({ index, section, book }) {
  if (!section) return null;
  return (
    <div className="chapter-marker">
      <div className="chapter-marker-kicker">
        <span />
        CHAPTER {String(index + 1).padStart(2, '0')}
      </div>
      <h2>{section.title}</h2>
      <div className="chapter-marker-rule" />
      <div className="chapter-marker-byline">
        {book.title} · {book.author}
      </div>
    </div>
  );
}

export default function ReaderView({
  book,
  content,
  initialAnnotationId = null,
  settings,
  onSettingsChange,
  onClose,
  onUpdate,
  onSession,
  onToast,
  onDeleteBookmark,
}) {
  const isFlow = content.kind === 'flow';
  const sections = content.sections || [];
  const theme = themeById(settings.theme);
  const font = fontById(settings.font);
  const sectionChars = useMemo(
    () => (isFlow ? content.sectionChars || sections.map((item) => item.chars || 0) : []),
    [content.sectionChars, isFlow, sections],
  );
  const totalChars = useMemo(
    () => sectionChars.reduce((sum, value) => sum + value, 0) || 1,
    [sectionChars],
  );

  const startingSection = useMemo(() => {
    if (!isFlow) return 0;
    const locator = book.locator;
    if (Number.isInteger(locator?.sectionIndex)) {
      return clamp(locator.sectionIndex, 0, Math.max(0, sections.length - 1));
    }
    return sectionFromProgress(sectionChars, book.progress || 0);
    // Only the opening position matters for the initial state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const initialFixedTotal =
    content.kind === 'pdf' ? Math.max(1, content.pageCount || 1) : content.images?.length || 1;

  const [panel, setPanel] = useState(null);
  const [tocTab, setTocTab] = useState('toc');
  const [sectionIndex, setSectionIndex] = useState(startingSection);
  const [pageIndex, setPageIndex] = useState(() => {
    const locator = book.locator;
    if (isFlow && Number.isInteger(locator?.sectionIndex) && locator.sectionIndex === startingSection) {
      return Math.max(0, locator.pageIndex || 0);
    }
    return 0;
  });
  const [pages, setPages] = useState(0);
  const [viewport, setViewport] = useState({ width: 0, height: 0 });
  // 手机端固定单栏：阅读设置里不再提供单双栏切换，老存档里的双栏设置也不再生效。
  const columnsPerView = 1;
  const [layoutReady, setLayoutReady] = useState(false);
  const [layoutNonce, setLayoutNonce] = useState(0);
  const [scrollRatio, setScrollRatio] = useState(0);
  const [scrollOffset, setScrollOffset] = useState(0);
  const [fixedPage, setFixedPage] = useState(() => {
    if (isFlow) return 0;
    if (book.finished) return Math.max(0, initialFixedTotal - 1);
    const locator = book.locator;
    if (Number.isInteger(locator?.pageIndex)) {
      return clamp(locator.pageIndex, 0, Math.max(0, initialFixedTotal - 1));
    }
    return clamp(
      Math.round((book.progress || 0) * Math.max(0, initialFixedTotal - 1)),
      0,
      Math.max(0, initialFixedTotal - 1),
    );
  });
  const [fixedTotal, setFixedTotal] = useState(initialFixedTotal);
  const [pdfFit, setPdfFit] = useState('page');
  const [pdfZoom, setPdfZoom] = useState(1);
  const [pdfInvert, setPdfInvert] = useState(false);
  const [comicFit, setComicFit] = useState('page');
  const [comicZoom, setComicZoom] = useState(1);
  // 划线与笔记：selection 是当前选区的快照（字符偏移 + 浮条位置），
  // dialog 是正在创建/编辑的标注。
  const [selection, setSelection] = useState(null);
  const [dialog, setDialog] = useState(null);
  const [focusAnnotationId, setFocusAnnotationId] = useState(null);

  const viewportRef = useRef(null);
  const readerRef = useRef(null);
  const columnsRef = useRef(null);
  const scrollRef = useRef(null);
  const pendingPageRef = useRef(book.finished && isFlow ? 'end' : null);
  const pendingScrollTopRef = useRef(null);
  const pendingScrollFractionRef = useRef(null);
  const startingSectionRef = useRef(startingSection);
  const layoutReadyRef = useRef(false);
  const pageTurnsRef = useRef(0);
  const latestPatchRef = useRef(null);
  const sessionStartRef = useRef(Date.now());
  const scrollRafRef = useRef(0);
  const onUpdateRef = useRef(onUpdate);
  const onSessionRef = useRef(onSession);
  const onToastRef = useRef(onToast);
  const selectionRef = useRef(null);
  const selectionTimerRef = useRef(0);
  const toolbarGuardRef = useRef(0);
  const menuSuppressedRef = useRef(false);
  const annotationJumpedRef = useRef(false);

  const annotations = useMemo(() => book.annotations || [], [book.annotations]);
  const sectionAnnotations = useMemo(
    () => (isFlow ? annotationsForSection(annotations, sectionIndex) : []),
    [annotations, isFlow, sectionIndex],
  );

  useEffect(() => {
    onUpdateRef.current = onUpdate;
    onSessionRef.current = onSession;
    onToastRef.current = onToast;
  }, [onUpdate, onSession, onToast]);

  const currentSection = isFlow ? sections[sectionIndex] : null;
  const chapterTitle = isFlow
    ? currentSection?.title || '正文'
    : content.kind === 'pdf'
      ? `第 ${Math.min(fixedPage + 1, fixedTotal)} 页`
      : `第 ${Math.min(fixedPage + 1, fixedTotal)} 页`;
  const showChapterMarker = isFlow
    ? !/^\s*<h[12][\s>]/i.test(currentSection?.html || '')
    : false;

  const progress = useMemo(() => {
    if (isFlow) {
      const before = sectionChars.slice(0, sectionIndex).reduce((sum, value) => sum + value, 0);
      const chars = sectionChars[sectionIndex] || 0;
      const fraction =
        settings.mode === 'scroll'
          ? scrollRatio
          : pages > 0
            ? (pageIndex + 1) / pages
            : 0;
      let value = (before + chars * fraction) / totalChars;
      if (
        sectionIndex === sections.length - 1 &&
        (settings.mode === 'scroll' ? scrollRatio > 0.985 : pages > 0 && pageIndex >= pages - 1)
      ) {
        value = 1;
      }
      return clamp(value, 0, 1);
    }
    if (!fixedTotal) return 0;
    return clamp((fixedPage + 1) / fixedTotal, 0, 1);
  }, [
    fixedPage,
    fixedTotal,
    isFlow,
    pageIndex,
    pages,
    scrollRatio,
    sectionChars,
    sectionIndex,
    sections.length,
    settings.mode,
    totalChars,
  ]);

  const finished = isFlow
    ? sectionIndex === sections.length - 1 &&
      (settings.mode === 'scroll' ? scrollRatio > 0.985 : pages > 0 && pageIndex >= pages - 1)
    : fixedTotal > 0 && fixedPage >= fixedTotal - 1;

  const currentPageKey = isFlow ? pageIndex : fixedPage;
  const currentBookmark = (book.bookmarks || []).find((bookmark) => {
    if (bookmark.sectionIndex !== (isFlow ? sectionIndex : 0)) return false;
    if (isFlow && settings.mode === 'scroll') {
      return Math.abs((bookmark.scrollTop || 0) - scrollOffset) < 48;
    }
    return bookmark.pageIndex === currentPageKey;
  });

  const readyToSave = isFlow ? settings.mode === 'scroll' || pages > 0 : fixedTotal > 0;

  const goSection = useCallback(
    (index, target = {}) => {
      if (!isFlow || !sections.length) return;
      const normalized =
        typeof target === 'number'
          ? { page: target }
          : typeof target === 'string'
            ? { page: target }
            : target || {};
      const { page = null, fraction = null, scrollTop = null } = normalized;
      pendingPageRef.current =
        page === 'end' ? 'end' : page != null ? page : fraction != null ? { fraction } : null;
      pendingScrollTopRef.current = scrollTop;
      pendingScrollFractionRef.current = fraction;
      setSectionIndex(clamp(index, 0, sections.length - 1));
      setPageIndex(page === 'end' ? 0 : typeof page === 'number' ? page : 0);
      setPages(0);
      setLayoutReady(false);
      layoutReadyRef.current = false;
      setLayoutNonce((value) => value + 1);
      setScrollRatio(0);
      setScrollOffset(0);
    },
    [isFlow, sections.length],
  );

  const nextPage = useCallback(() => {
    if (isFlow) {
      if (settings.mode === 'scroll') {
        if (sectionIndex < sections.length - 1) {
          pageTurnsRef.current += 1;
        goSection(sectionIndex + 1);
        } else {
          onToastRef.current?.('已经是最后一章了', 'info');
        }
        return;
      }
      if (pages > 0 && pageIndex < pages - 1) {
        pageTurnsRef.current += 1;
        setPageIndex((value) => value + 1);
      } else if (sectionIndex < sections.length - 1) {
        pageTurnsRef.current += 1;
        goSection(sectionIndex + 1);
      } else {
        onToastRef.current?.('已经是最后一页了', 'info');
      }
      return;
    }
    if (fixedPage < fixedTotal - 1) {
      pageTurnsRef.current += 1;
      setFixedPage((value) => value + 1);
    } else {
      onToastRef.current?.('已经是最后一页了', 'info');
    }
  }, [
    fixedPage,
    fixedTotal,
    goSection,
    isFlow,
    pageIndex,
    pages,
    sectionIndex,
    sections.length,
    settings.mode,
  ]);

  const prevPage = useCallback(() => {
    if (isFlow) {
      if (settings.mode === 'scroll') {
        if (sectionIndex > 0) {
          pageTurnsRef.current += 1;
        goSection(sectionIndex - 1);
        } else {
          onToastRef.current?.('已经是第一章了', 'info');
        }
        return;
      }
      if (pageIndex > 0) {
        pageTurnsRef.current += 1;
        setPageIndex((value) => value - 1);
      } else if (sectionIndex > 0) {
        pageTurnsRef.current += 1;
        goSection(sectionIndex - 1, 'end');
      } else {
        onToastRef.current?.('已经是第一页了', 'info');
      }
      return;
    }
    if (fixedPage > 0) {
      pageTurnsRef.current += 1;
      setFixedPage((value) => value - 1);
    } else {
      onToastRef.current?.('已经是第一页了', 'info');
    }
  }, [fixedPage, goSection, isFlow, pageIndex, sectionIndex, settings.mode]);

  const measurePages = useCallback(() => {
    if (!isFlow || settings.mode !== 'paged') return;
    const viewportElement = viewportRef.current;
    const columns = columnsRef.current;
    if (!viewportElement || !columns) return;
    const width = viewportElement.clientWidth;
    const height = viewportElement.clientHeight;
    if (width < 40 || height < 40) return;
    const { columnWidth } = columnMetrics(width, columnsPerView);
    if (!columnWidth) return;
    const columnStep = columnWidth + PAGE_GAP;
    const columnCount = Math.max(
      1,
      Math.ceil((columns.scrollWidth + PAGE_GAP - 2) / columnStep),
    );
    const count = Math.max(1, Math.ceil(columnCount / columnsPerView));
    setViewport((prev) =>
      prev.width === width && prev.height === height ? prev : { width, height },
    );
    setPages((prev) => (prev === count ? prev : count));
    const pending = pendingPageRef.current;
    if (pending === 'end') {
      pendingPageRef.current = null;
      setPageIndex(count - 1);
    } else if (pending && typeof pending === 'object' && Number.isFinite(pending.fraction)) {
      pendingPageRef.current = null;
      setPageIndex(clamp(Math.floor(pending.fraction * count), 0, count - 1));
    } else if (typeof pending === 'number') {
      pendingPageRef.current = null;
      setPageIndex(clamp(pending, 0, count - 1));
    } else {
      setPageIndex((value) => Math.min(value, count - 1));
    }
    if (!layoutReadyRef.current) {
      layoutReadyRef.current = true;
      requestAnimationFrame(() => requestAnimationFrame(() => setLayoutReady(true)));
    }
  }, [columnsPerView, isFlow, settings.mode]);

  useLayoutEffect(() => {
    if (!isFlow || settings.mode !== 'paged') return undefined;
    const element = viewportRef.current;
    if (!element) return undefined;
    const measure = () => {
      const width = element.clientWidth;
      const height = element.clientHeight;
      if (width > 0 && height > 0) {
        setViewport((prev) =>
          prev.width === width && prev.height === height ? prev : { width, height },
        );
      }
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [isFlow, settings.mode, settings.margin]);

  // 切换单栏 / 双栏时按阅读比例换算页码，避免跳回章首。
  const prevColumnsPerViewRef = useRef(columnsPerView);
  useLayoutEffect(() => {
    if (prevColumnsPerViewRef.current === columnsPerView) return;
    prevColumnsPerViewRef.current = columnsPerView;
    // 用当前页的“起始位置”换算，而不是“已读完成比例”，避免切换到双栏后
    // 直接跳到下一页。
    const fraction = pages > 0 ? (pageIndex + 1) / pages : 0;
    pendingPageRef.current = { fraction };
  }, [columnsPerView, pageIndex, pages]);

  // 把当前章节的划线还原到正文上。字号、纸张、单双栏只会重排文本，
  // 字符偏移不变，所以排版变化后重新套一层标记即可。
  useLayoutEffect(() => {
    if (!isFlow) return;
    const root = readerRef.current?.querySelector('.book-content');
    applyMarks(root, sectionAnnotations);
  }, [isFlow, layoutNonce, sectionAnnotations, sectionIndex, settings.mode]);

  useLayoutEffect(() => {
    if (!isFlow || settings.mode !== 'paged' || !viewport.width || !viewport.height) {
      return undefined;
    }
    let cancelled = false;
    const run = () => {
      if (!cancelled) measurePages();
    };
    const first = requestAnimationFrame(() => {
      run();
      requestAnimationFrame(run);
    });
    const timer = setTimeout(run, 220);
    document.fonts?.ready?.then(run).catch(() => {});
    return () => {
      cancelled = true;
      cancelAnimationFrame(first);
      clearTimeout(timer);
    };
  }, [
    measurePages,
    layoutNonce,
    sectionIndex,
    columnsPerView,
    settings.align,
    settings.font,
    settings.fontSize,
    settings.letterSpacing,
    settings.lineHeight,
    settings.margin,
    settings.mode,
    settings.paragraphSpacing,
    viewport.height,
    viewport.width,
    isFlow,
  ]);

  useEffect(() => {
    if (!isFlow || settings.mode !== 'paged') return undefined;
    const columns = columnsRef.current;
    if (!columns) return undefined;
    const images = [...columns.querySelectorAll('img')];
    const handler = () => measurePages();
    images.forEach((image) => {
      if (!image.complete) image.addEventListener('load', handler);
    });
    return () => images.forEach((image) => image.removeEventListener('load', handler));
  }, [isFlow, layoutNonce, measurePages, sectionIndex, settings.fontSize, settings.mode, viewport.width]);

  useEffect(() => {
    if (!isFlow || settings.mode !== 'scroll') return undefined;
    const element = scrollRef.current;
    if (!element) return undefined;
    const raf = requestAnimationFrame(() => {
      const max = Math.max(0, element.scrollHeight - element.clientHeight);
      let target = 0;
      if (pendingScrollFractionRef.current != null) {
        target = max * clamp(pendingScrollFractionRef.current, 0, 1);
        pendingScrollFractionRef.current = null;
      } else if (pendingScrollTopRef.current != null) {
        target = clamp(pendingScrollTopRef.current, 0, max);
        pendingScrollTopRef.current = null;
      } else if (
        sectionIndex === startingSectionRef.current &&
        Number.isFinite(book.locator?.scrollTop)
      ) {
        target = clamp(book.locator.scrollTop, 0, max);
      }
      element.scrollTop = target;
      setScrollRatio(max > 0 ? target / max : 0);
      setScrollOffset(target);
    });
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isFlow, layoutNonce, sectionIndex, settings.mode]);

  useEffect(() => {
    if (!isFlow) return;
    setFixedPage((value) => clamp(value, 0, Math.max(0, fixedTotal - 1)));
  }, [fixedTotal, isFlow]);

  useEffect(() => {
    const patch = {
      progress,
      finished,
      locator: isFlow
        ? {
            sectionIndex,
            pageIndex: settings.mode === 'paged' ? pageIndex : 0,
            scrollTop: settings.mode === 'scroll' ? scrollOffset : 0,
          }
        : { sectionIndex: 0, pageIndex: fixedPage, scrollTop: 0 },
      lastChapter: chapterTitle,
    };
    if (!readyToSave) return undefined;
    latestPatchRef.current = patch;
    const timer = setTimeout(() => onUpdateRef.current?.(patch), 500);
    return () => clearTimeout(timer);
  }, [
    chapterTitle,
    finished,
    fixedPage,
    isFlow,
    pageIndex,
    progress,
    readyToSave,
    scrollOffset,
    sectionIndex,
    settings.mode,
  ]);

  // 阅读时长：只统计前台停留 + 翻页。切后台 / 离开阅读器前先结算一次，
  // 避免 Android 按 Home 或进程被杀时丢掉这一段时间。
  const flushReadingSession = useCallback(() => {
    const seconds = (Date.now() - sessionStartRef.current) / 1000;
    sessionStartRef.current = Date.now();
    const pages = pageTurnsRef.current;
    pageTurnsRef.current = 0;
    if (seconds < 1 && !pages) return;
    onSessionRef.current?.({ seconds, pages });
  }, []);

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flushReadingSession();
      else sessionStartRef.current = Date.now();
    };
    const onHide = () => flushReadingSession();
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onHide);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onHide);
      flushReadingSession();
      if (latestPatchRef.current) onUpdateRef.current?.(latestPatchRef.current);
      cancelAnimationFrame(scrollRafRef.current);
      setSelectionMenuSuppressed(false);
      menuSuppressedRef.current = false;
    };
  }, [flushReadingSession]);

  const toggleBookmark = useCallback(() => {
    const bookmarks = book.bookmarks || [];
    const current = bookmarks.find(
      (bookmark) =>
        bookmark.sectionIndex === (isFlow ? sectionIndex : 0) &&
        bookmark.pageIndex === (isFlow ? pageIndex : fixedPage),
    );
    if (current) {
      onUpdateRef.current?.({
        bookmarks: bookmarks.filter((bookmark) => bookmark.id !== current.id),
      });
      onToastRef.current?.('书签已移除', 'info');
      return;
    }
    let excerpt = '';
    if (isFlow && currentSection) {
      const plain = stripHtml(currentSection.html).replace(/\s+/g, ' ').trim();
      const fraction =
        settings.mode === 'scroll'
          ? scrollRatio
          : pages > 0
            ? pageIndex / pages
            : 0;
      const start = Math.floor(plain.length * clamp(fraction, 0, 1));
      excerpt = truncate(plain.slice(start, start + 100) || plain.slice(0, 100), 92);
    } else {
      excerpt = `《${book.title}》第 ${fixedPage + 1} 页`;
    }
    const bookmark = {
      id: `${book.id}-bookmark-${Date.now()}`,
      chapter: isFlow ? currentSection?.title || '正文' : `第 ${fixedPage + 1} 页`,
      sectionIndex: isFlow ? sectionIndex : 0,
      pageIndex: isFlow ? pageIndex : fixedPage,
      scrollTop: settings.mode === 'scroll' ? scrollOffset : 0,
      progress,
      excerpt,
      createdAt: Date.now(),
    };
    onUpdateRef.current?.({ bookmarks: [...bookmarks, bookmark] });
    onToastRef.current?.('已加入书签', 'success');
  }, [
    book.bookmarks,
    book.title,
    currentSection,
    fixedPage,
    isFlow,
    pageIndex,
    pages,
    progress,
    scrollOffset,
    scrollRatio,
    sectionIndex,
    settings.mode,
  ]);

  // 同一段文字只保留一个划线：新划线覆盖到的旧标注会被合并掉
  const mergeAnnotation = useCallback(
    (annotation) => {
      const list = book.annotations || [];
      if (annotation.kind === 'page') return [...list, annotation];
      const kept = list.filter(
        (item) =>
          item.kind === 'page' ||
          item.sectionIndex !== annotation.sectionIndex ||
          item.end <= annotation.start ||
          item.start >= annotation.end,
      );
      return [...kept, annotation];
    },
    [book.annotations],
  );

  const buildTextAnnotation = useCallback(
    (draft) => {
      const chars = sectionChars[sectionIndex] || 0;
      const before = sectionChars
        .slice(0, sectionIndex)
        .reduce((sum, value) => sum + value, 0);
      const fraction = draft.total > 0 ? clamp(draft.start / draft.total, 0, 1) : 0;
      return {
        id: createAnnotationId(),
        kind: 'text',
        sectionIndex,
        start: draft.start,
        end: draft.end,
        text: draft.text.slice(0, 2000),
        sectionLength: draft.total,
        note: '',
        chapter: currentSection?.title || '正文',
        progress: clamp((before + chars * fraction) / totalChars, 0, 1),
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
    },
    [currentSection, sectionChars, sectionIndex, totalChars],
  );

  const applyMenuSuppression = useCallback((next) => {
    if (menuSuppressedRef.current === next) return;
    menuSuppressedRef.current = next;
    setSelectionMenuSuppressed(next);
  }, []);

  const clearSelection = useCallback(() => {
    setSelection(null);
    applyMenuSuppression(false);
    try {
      window.getSelection()?.removeAllRanges();
    } catch {
      /* 选区可能已失效 */
    }
  }, [applyMenuSuppression]);

  // 安卓返回键：先关笔记弹窗 / 清选区 / 关面板，再交给 App 关闭阅读器
  useEffect(() => {
    if (!IS_ANDROID_APP) return undefined;
    window.__handleReaderBack = () => {
      if (dialog) {
        setDialog(null);
        return true;
      }
      if (selection) {
        clearSelection();
        return true;
      }
      if (panel) {
        setPanel(null);
        return true;
      }
      return false;
    };
    return () => {
      delete window.__handleReaderBack;
    };
  }, [clearSelection, dialog, panel, selection]);

  const highlightSelection = useCallback(() => {
    const draft = selectionRef.current;
    if (!draft) return;
    const annotation = buildTextAnnotation(draft);
    onUpdateRef.current?.({ annotations: mergeAnnotation(annotation) });
    clearSelection();
    onToastRef.current?.('已划线', 'success');
  }, [buildTextAnnotation, clearSelection, mergeAnnotation]);

  const openNoteForSelection = useCallback(() => {
    const draft = selectionRef.current;
    if (!draft) return;
    const annotation = buildTextAnnotation(draft);
    clearSelection();
    setDialog({
      mode: 'create',
      annotation,
      excerpt: draft.text,
      label: annotation.chapter,
    });
  }, [buildTextAnnotation, clearSelection]);

  const openAnnotation = useCallback((annotation) => {
    setSelection(null);
    setDialog({
      mode: 'edit',
      annotation,
      excerpt: annotation.text || '',
      label: annotation.chapter || `第 ${(annotation.pageIndex || 0) + 1} 页`,
    });
  }, []);

  const openPageNote = useCallback(() => {
    const existing = annotationsForPage(book.annotations, fixedPage)[0];
    if (existing) {
      openAnnotation(existing);
      return;
    }
    const annotation = {
      id: createAnnotationId(),
      kind: 'page',
      sectionIndex: 0,
      pageIndex: fixedPage,
      text: '',
      note: '',
      chapter: `第 ${fixedPage + 1} 页`,
      progress,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    setDialog({ mode: 'create', annotation, excerpt: '', label: annotation.chapter });
  }, [book.annotations, fixedPage, openAnnotation, progress]);

  const editAnnotation = useCallback(
    (annotation) => {
      openAnnotation(annotation);
    },
    [openAnnotation],
  );

  const saveAnnotationNote = useCallback(
    (value) => {
      if (!dialog) return;
      const note = String(value || '').trim();
      const annotation = { ...dialog.annotation, note, updatedAt: Date.now() };
      const current = book.annotations || [];
      // 页笔记没有划线，空笔记直接视为不添加 / 删除，避免留下空白条目
      if (annotation.kind === 'page' && !note) {
        if (dialog.mode === 'edit') {
          onUpdateRef.current?.({
            annotations: current.filter((item) => item.id !== annotation.id),
          });
          onToastRef.current?.('笔记已删除', 'info');
        } else {
          onToastRef.current?.('没有写入笔记', 'info');
        }
        setDialog(null);
        return;
      }
      if (dialog.mode === 'create') {
        const next =
          annotation.kind === 'page' ? [...current, annotation] : mergeAnnotation(annotation);
        onUpdateRef.current?.({ annotations: next });
        onToastRef.current?.(note ? '笔记已保存' : '已划线', 'success');
      } else {
        onUpdateRef.current?.({
          annotations: current.map((item) => (item.id === annotation.id ? annotation : item)),
        });
        onToastRef.current?.(note ? '笔记已更新' : '划线已保留', 'success');
      }
      // 保存后下次打开目录直接落在「笔记」页，避免找不到刚写的笔记
      setTocTab('notes');
      setDialog(null);
    },
    [book.annotations, dialog, mergeAnnotation],
  );

  const deleteAnnotation = useCallback(
    (id) => {
      const target = (book.annotations || []).find((item) => item.id === id);
      onUpdateRef.current?.({
        annotations: (book.annotations || []).filter((item) => item.id !== id),
      });
      setDialog(null);
      onToastRef.current?.(target?.kind === 'page' ? '笔记已删除' : '划线已删除', 'info');
    },
    [book.annotations],
  );

  const selectAnnotation = useCallback(
    (annotation) => {
      setPanel(null);
      setSelection(null);
      if (isFlow) {
        const total =
          annotation.sectionLength || sectionChars[annotation.sectionIndex] || 1;
        goSection(annotation.sectionIndex, {
          fraction: clamp((annotation.start || 0) / total, 0, 1),
        });
      } else {
        setFixedPage(clamp(annotation.pageIndex || 0, 0, Math.max(0, fixedTotal - 1)));
      }
      setFocusAnnotationId(annotation.id);
    },
    [fixedTotal, goSection, isFlow, sectionChars],
  );

  // 从「书签 / 笔记」列表进来时，直接跳到对应的划线或页笔记
  useEffect(() => {
    if (!initialAnnotationId || annotationJumpedRef.current) return;
    const annotation = (book.annotations || []).find((item) => item.id === initialAnnotationId);
    if (!annotation) return;
    annotationJumpedRef.current = true;
    selectAnnotation(annotation);
  }, [book.annotations, initialAnnotationId, selectAnnotation]);

  // 从笔记列表跳过来后，让对应的划线闪一下，方便定位
  useEffect(() => {
    if (!focusAnnotationId) return undefined;
    const timer = setTimeout(() => {
      const marks = [...(readerRef.current?.querySelectorAll('mark.reader-hl') || [])];
      const target = marks.find((mark) => mark.dataset.annotationId === focusAnnotationId);
      if (target) {
        target.classList.add('is-flash');
        setTimeout(() => target.classList.remove('is-flash'), 1600);
      }
      setFocusAnnotationId(null);
    }, 420);
    return () => clearTimeout(timer);
  }, [focusAnnotationId, layoutReady, pageIndex, sectionIndex]);

  useEffect(() => {
    const handler = (event) => {
      if (event.key === 'Escape') {
        if (dialog) {
          event.preventDefault();
          setDialog(null);
          return;
        }
        if (panel) {
          event.preventDefault();
          setPanel(null);
        } else {
          onClose();
        }
        return;
      }
      if (dialog) return;
      if (isEditableElement(event.target)) return;
      const mod = event.metaKey || event.ctrlKey;
      if (mod && event.key.toLowerCase() === 'f' && isFlow) {
        event.preventDefault();
        setPanel('search');
        return;
      }
      if (mod) return;
      if (panel) return;
      if (event.key.toLowerCase() === 'h' && selectionRef.current) {
        event.preventDefault();
        highlightSelection();
        return;
      }
      if (event.key.toLowerCase() === 'b') {
        event.preventDefault();
        toggleBookmark();
        return;
      }
      if (event.key.toLowerCase() === 't') {
        event.preventDefault();
        setPanel('toc');
        return;
      }
      if (isFlow && settings.mode === 'scroll') {
        const scrollElement = scrollRef.current;
        if (
          event.key === ' ' ||
          event.key === 'PageDown' ||
          event.key === 'ArrowDown' ||
          event.key === 'PageUp' ||
          event.key === 'ArrowUp' ||
          event.key === 'Home' ||
          event.key === 'End'
        ) {
          if (!scrollElement) return;
          event.preventDefault();
          if (event.key === 'Home') scrollElement.scrollTo({ top: 0, behavior: 'smooth' });
          else if (event.key === 'End') {
            scrollElement.scrollTo({ top: scrollElement.scrollHeight, behavior: 'smooth' });
          } else {
            const direction =
              event.key === 'PageUp' || event.key === 'ArrowUp' ? -1 : 1;
            scrollElement.scrollBy({
              top: direction * Math.max(140, scrollElement.clientHeight * 0.82),
              behavior: 'smooth',
            });
          }
        } else if (event.key === 'ArrowRight') {
          event.preventDefault();
          nextPage();
        } else if (event.key === 'ArrowLeft') {
          event.preventDefault();
          prevPage();
        }
        return;
      }
      if (event.key === 'ArrowRight' || event.key === 'PageDown' || event.key === ' ') {
        if (event.key === ' ' && isEditableElement(event.target)) return;
        event.preventDefault();
        nextPage();
        return;
      }
      if (event.key === 'ArrowLeft' || event.key === 'PageUp') {
        event.preventDefault();
        prevPage();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [
    dialog,
    highlightSelection,
    isFlow,
    nextPage,
    onClose,
    panel,
    prevPage,
    settings.mode,
    toggleBookmark,
  ]);

  useEffect(() => {
    if (!isFlow || settings.mode !== 'paged' || panel || dialog) return undefined;
    const element = viewportRef.current;
    if (!element) return undefined;
    let lockedUntil = 0;
    const handler = (event) => {
      if (Math.abs(event.deltaY) < 18) return;
      event.preventDefault();
      const now = Date.now();
      if (now < lockedUntil) return;
      lockedUntil = now + 520;
      if (event.deltaY > 0) nextPage();
      else prevPage();
    };
    element.addEventListener('wheel', handler, { passive: false });
    return () => element.removeEventListener('wheel', handler);
  }, [dialog, isFlow, nextPage, panel, prevPage, settings.mode]);

  // 触摸翻页：左右滑动（翻页模式的流式书，以及 PDF / 漫画）
  // 面板 / 笔记弹窗打开时禁用，避免在面板里拖动滑块/划动时误触翻页
  useEffect(() => {
    if (!IS_ANDROID_APP || panel || dialog) return undefined;
    const root = readerRef.current;
    if (!root) return undefined;
    const paged = isFlow && settings.mode === 'paged';
    const host = paged ? viewportRef.current : root.querySelector('.fixed-reader');
    if (!host) return undefined;
    let startX = 0;
    let startY = 0;
    let tracking = false;
    const onStart = (event) => {
      // 面板、滑块、按钮、链接上的触摸不属于翻页
      if (event.target?.closest?.('.reader-side-panel, .search-panel, input, button, a, select, textarea')) {
        tracking = false;
        return;
      }
      if (event.touches.length !== 1) {
        tracking = false;
        return;
      }
      tracking = true;
      startX = event.touches[0].clientX;
      startY = event.touches[0].clientY;
    };
    const onEnd = (event) => {
      if (!tracking) return;
      tracking = false;
      // 正在选字（长按拖动手柄）时不翻页
      const active = window.getSelection();
      if (active && !active.isCollapsed) return;
      const touch = event.changedTouches[0];
      if (!touch) return;
      const dx = touch.clientX - startX;
      const dy = touch.clientY - startY;
      if (Math.abs(dx) < 46 || Math.abs(dx) < Math.abs(dy) * 1.6) return;
      if (dx < 0) nextPage();
      else prevPage();
    };
    host.addEventListener('touchstart', onStart, { passive: true });
    host.addEventListener('touchend', onEnd, { passive: true });
    return () => {
      host.removeEventListener('touchstart', onStart);
      host.removeEventListener('touchend', onEnd);
    };
  }, [dialog, isFlow, layoutNonce, nextPage, panel, prevPage, settings.mode]);

  // 监听正文选区：拖选结束后在选区上方浮出「划线 / 笔记」工具条。
  useEffect(() => {
    if (!isFlow) return undefined;
    const reader = readerRef.current;
    if (!reader) return undefined;

    // Android 的系统选中菜单（复制 / 全选 / 翻译）由原生层拦掉，
    // 只在「正文里确实有选区」时开启，输入框里的系统菜单不受影响。
    const hasValidSelection = () => {
      const root = reader.querySelector('.book-content');
      const active = window.getSelection();
      if (!root || !active || active.isCollapsed || !active.rangeCount) return false;
      const range = active.getRangeAt(0);
      return (
        root.contains(range.startContainer) && root.contains(range.endContainer)
      );
    };

    const update = () => {
      const root = reader.querySelector('.book-content');
      const active = window.getSelection();
      if (!root || !active || active.isCollapsed || !active.rangeCount) {
        // 点按浮条时浏览器会先清掉选区，留一个短暂窗口让点击生效
        if (Date.now() - toolbarGuardRef.current < 800) return;
        setSelection(null);
        applyMenuSuppression(false);
        return;
      }
      const range = active.getRangeAt(0);
      const data = readSelection(root, range);
      if (!data) {
        setSelection(null);
        applyMenuSuppression(false);
        return;
      }
      applyMenuSuppression(true);
      const rects = [...range.getClientRects()].filter(
        (rect) => rect.width > 0 && rect.height > 0,
      );
      const rect = rects[0] || range.getBoundingClientRect();
      if (!rect || (!rect.width && !rect.height)) {
        setSelection(null);
        applyMenuSuppression(false);
        return;
      }
      const readerRect = reader.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2 - readerRect.left;
      const above = rect.top - readerRect.top - 56;
      const placement = above > 64 ? 'above' : 'below';
      const top = placement === 'above' ? above : rect.bottom - readerRect.top + 12;
      const left = clamp(centerX, 96, Math.max(96, readerRect.width - 96));
      setSelection((prev) => {
        if (
          prev &&
          prev.start === data.start &&
          prev.end === data.end &&
          prev.placement === placement &&
          Math.abs(prev.top - top) < 0.5 &&
          Math.abs(prev.left - left) < 0.5
        ) {
          return prev;
        }
        return { ...data, top, left, placement };
      });
    };

    const schedule = (delay = 160) => {
      clearTimeout(selectionTimerRef.current);
      selectionTimerRef.current = setTimeout(update, delay);
    };
    const onSelectionChange = () => {
      applyMenuSuppression(hasValidSelection());
      schedule();
    };
    const onPointerUp = () => schedule(20);
    const onScroll = () => {
      if (selectionRef.current) {
        setSelection(null);
        applyMenuSuppression(false);
      }
    };
    document.addEventListener('selectionchange', onSelectionChange);
    document.addEventListener('mouseup', onPointerUp);
    document.addEventListener('touchend', onPointerUp);
    reader.addEventListener('scroll', onScroll, true);
    return () => {
      clearTimeout(selectionTimerRef.current);
      document.removeEventListener('selectionchange', onSelectionChange);
      document.removeEventListener('mouseup', onPointerUp);
      document.removeEventListener('touchend', onPointerUp);
      reader.removeEventListener('scroll', onScroll, true);
    };
  }, [applyMenuSuppression, isFlow, layoutNonce, sectionIndex, settings.mode]);

  useEffect(() => {
    selectionRef.current = selection;
  }, [selection]);

  // 翻页、切面板、打开笔记弹窗时收起选区浮条
  useEffect(() => {
    setSelection(null);
    applyMenuSuppression(false);
  }, [applyMenuSuppression, dialog, fixedPage, layoutNonce, pageIndex, panel, sectionIndex]);

  const handleScroll = (event) => {
    const element = event.currentTarget;
    cancelAnimationFrame(scrollRafRef.current);
    scrollRafRef.current = requestAnimationFrame(() => {
      const max = Math.max(0, element.scrollHeight - element.clientHeight);
      const ratio = max > 0 ? element.scrollTop / max : 0;
      setScrollRatio((prev) => (Math.abs(prev - ratio) > 0.002 ? ratio : prev));
      setScrollOffset(element.scrollTop);
    });
  };

  const handleContentClick = (event) => {
    const mark = event.target.closest?.('mark.reader-hl');
    if (mark) {
      const annotation = (book.annotations || []).find(
        (item) => item.id === mark.dataset.annotationId,
      );
      if (annotation) {
        event.preventDefault();
        openAnnotation(annotation);
        return;
      }
    }
    const anchor = event.target.closest?.('a');
    if (anchor) {
      event.preventDefault();
      onToastRef.current?.('书内跳转链接暂不支持', 'info');
    }
  };

  const selectSection = (index) => {
    setPanel(null);
    goSection(index);
  };

  const selectBookmark = (bookmark) => {
    setPanel(null);
    if (isFlow) {
      goSection(bookmark.sectionIndex, {
        page: bookmark.pageIndex || 0,
        scrollTop: bookmark.scrollTop || 0,
      });
    } else {
      setFixedPage(clamp(bookmark.pageIndex || 0, 0, Math.max(0, fixedTotal - 1)));
    }
  };

  const selectSearchResult = (index, charIndex) => {
    const fraction = charIndex / Math.max(1, sectionChars[index] || 1);
    setPanel(null);
    goSection(index, { fraction });
  };

  const resetSettings = () => {
    onSettingsChange({ ...DEFAULT_SETTINGS, mode: settings.mode });
    if (!isFlow) {
      setPdfFit('page');
      setPdfZoom(1);
      setPdfInvert(false);
      setComicFit('page');
      setComicZoom(1);
    }
  };

  const readerStyle = {
    '--r-bg': theme.bg,
    '--r-sheet': theme.sheet,
    '--r-text': theme.text,
    '--r-muted': theme.muted,
    '--r-faint': theme.faint,
    '--r-line': theme.line,
    '--r-glass': theme.glass,
    '--r-accent': theme.accent,
    '--r-shadow': theme.shadow,
    '--r-font': font.stack,
    '--r-size': `${settings.fontSize}px`,
    '--r-line-height': settings.lineHeight,
    '--r-letter': `${settings.letterSpacing}px`,
    '--r-margin': `${settings.margin}px`,
    '--r-paragraph': `${settings.paragraphSpacing}em`,
    '--r-align': settings.align,
  };

  const displayControls =
    content.kind === 'pdf'
      ? {
          fitMode: pdfFit,
          setFitMode: setPdfFit,
          zoom: pdfZoom,
          setZoom: setPdfZoom,
          invert: pdfInvert,
          setInvert: setPdfInvert,
        }
      : content.kind === 'comic'
        ? {
            fitMode: comicFit,
            setFitMode: setComicFit,
            zoom: comicZoom,
            setZoom: setComicZoom,
          }
        : null;

  const { columnWidth: pageColumnWidth, pageStep, sheetWidth } = columnMetrics(
    viewport.width,
    columnsPerView,
  );

  const canGoPrev = isFlow
    ? settings.mode === 'scroll'
      ? sectionIndex > 0
      : sectionIndex > 0 || pageIndex > 0
    : fixedPage > 0;
  const canGoNext = isFlow
    ? settings.mode === 'scroll'
      ? sectionIndex < sections.length - 1
      : sectionIndex < sections.length - 1 || (pages > 0 && pageIndex < pages - 1)
    : fixedPage < fixedTotal - 1;

  return (
    <div className="reader" style={readerStyle} ref={readerRef}>
      <header className="reader-topbar">
        <div className="reader-top-left">
          <button type="button" className="reader-back-button" onClick={onClose} title="返回书库">
            <ChevronLeft size={18} strokeWidth={2} />
            <span>书库</span>
          </button>
          <button
            type="button"
            className={`reader-round-button ${panel === 'toc' ? 'is-active' : ''}`}
            onClick={() => setPanel(panel === 'toc' ? null : 'toc')}
            title="目录"
            aria-label="目录与笔记"
          >
            <ListTree size={17} />
            {annotations.length ? <span className="reader-toc-dot" /> : null}
          </button>
        </div>
        <div className="reader-heading">
          <span>{book.title}</span>
          <strong>{chapterTitle}</strong>
        </div>
        <div className="reader-top-actions">
          {isFlow ? (
            <button
              type="button"
              className={`reader-round-button ${panel === 'search' ? 'is-active' : ''}`}
              onClick={() => setPanel(panel === 'search' ? null : 'search')}
              title="搜索书中内容　Ctrl F"
              aria-label="搜索书中内容"
            >
              <Search size={17} />
            </button>
          ) : null}
          <button
            type="button"
            className={`reader-round-button reader-bookmark-button ${
              currentBookmark ? 'is-active' : ''
            }`}
            onClick={toggleBookmark}
            title={currentBookmark ? '移除当前页书签　B' : '收藏当前页　B'}
            aria-label={currentBookmark ? '移除当前页书签' : '收藏当前页'}
          >
            <Bookmark size={17} fill={currentBookmark ? 'currentColor' : 'none'} />
          </button>
          <button
            type="button"
            className={`reader-round-button reader-type-button ${
              panel === 'type' ? 'is-active' : ''
            }`}
            onClick={() => setPanel(panel === 'type' ? null : 'type')}
            title="阅读设置"
            aria-label="阅读设置"
          >
            <span>Aa</span>
          </button>
        </div>
      </header>

      <div className="reader-body">
        {isFlow ? (
          <div className="reader-stage">
            <div
              className={`reader-sheet reader-sheet--${settings.mode}`}
            >
              <div className={`page-area page-area--${settings.mode}`}>
                {settings.mode === 'paged' ? (
                  <div className="page-viewport" ref={viewportRef}>
                    <div
                      key={`${sectionIndex}-${layoutNonce}`}
                      ref={columnsRef}
                      className={`page-columns ${layoutReady ? 'is-ready' : 'is-instant'}`}
                      style={{
                        width: sheetWidth ? `${sheetWidth}px` : undefined,
                        columnWidth: pageColumnWidth ? `${pageColumnWidth}px` : undefined,
                        columnGap: `${PAGE_GAP}px`,
                        height: viewport.height ? `${viewport.height}px` : '100%',
                        transform:
                          pageStep > 0 && pageIndex > 0
                            ? `translate3d(-${pageIndex * pageStep}px, 0, 0)`
                            : 'translate3d(0, 0, 0)',
                        opacity: pages > 0 ? 1 : 0,
                      }}
                    >
                      {showChapterMarker ? (
                        <ChapterMarker
                          index={sectionIndex}
                          section={currentSection}
                          book={book}
                        />
                      ) : null}
                      <div
                        className="book-content"
                        dangerouslySetInnerHTML={{ __html: currentSection?.html || '' }}
                        onClick={handleContentClick}
                      />
                      {sectionIndex === sections.length - 1 ? (
                        <div className="book-end">
                          <span />
                          <p>全书完</p>
                          <span />
                        </div>
                      ) : null}
                    </div>
                    {pages === 0 ? (
                      <div className="layout-loading">
                        <Loader2 size={18} className="spin" />
                        排版中…
                      </div>
                    ) : null}
                  </div>
                ) : (
                  <div className="scroll-viewport" ref={scrollRef} onScroll={handleScroll}>
                    <article className="scroll-article">
                      {showChapterMarker ? (
                        <ChapterMarker
                          index={sectionIndex}
                          section={currentSection}
                          book={book}
                        />
                      ) : null}
                      <div
                        className="book-content"
                        dangerouslySetInnerHTML={{ __html: currentSection?.html || '' }}
                        onClick={handleContentClick}
                      />
                      <div className="scroll-chapter-end">
                        <span className="chapter-end-rule" />
                        <p>{sectionIndex === sections.length - 1 ? '全书完' : '本章完'}</p>
                        <div className="scroll-chapter-actions">
                          <button type="button" onClick={prevPage} disabled={!canGoPrev}>
                            <ChevronLeft size={15} />
                            上一章
                          </button>
                          <button type="button" onClick={nextPage} disabled={!canGoNext}>
                            下一章
                            <ChevronRight size={15} />
                          </button>
                        </div>
                      </div>
                    </article>
                  </div>
                )}
              </div>
              <footer className="sheet-footer">
                <span className="sheet-footer-page">
                  {settings.mode === 'scroll'
                    ? `第 ${sectionIndex + 1} / ${sections.length} 章 · ${Math.round(scrollRatio * 100)}%`
                    : pages
                      ? `第 ${pageIndex + 1} 页 / 共 ${pages} 页`
                      : '正在排版…'}
                </span>
                <div className="sheet-progress" title="全书进度">
                  <span style={{ width: `${Math.round(progress * 100)}%` }} />
                </div>
                <span className="sheet-footer-percent">{Math.round(progress * 100)}%</span>
              </footer>
            </div>
          </div>
        ) : (
          <div className={`fixed-reader fixed-reader--${content.kind}`}>
            {content.kind === 'pdf' ? (
              <PdfStage
                content={content}
                pageNumber={Math.min(fixedPage + 1, fixedTotal)}
                fitMode={pdfFit}
                zoom={pdfZoom}
                invert={pdfInvert}
                onPageCount={(count) => {
                  if (count > 0) {
                    setFixedTotal(count);
                    setFixedPage((value) => clamp(value, 0, count - 1));
                  }
                }}
              />
            ) : (
              <ComicStage
                images={content.images || []}
                pageNumber={Math.min(fixedPage + 1, fixedTotal)}
                fitMode={comicFit}
                zoom={comicZoom}
              />
            )}
            <div className="fixed-footer">
              <span className="fixed-format">{book.format}</span>
              <button
                type="button"
                className="fixed-zoom-button"
                onClick={() => setPanel('type')}
                title="缩放设置"
              >
                {Math.round((content.kind === 'pdf' ? pdfZoom : comicZoom) * 100)}%
              </button>
              <div className="fixed-page-nav">
                <button type="button" onClick={prevPage} disabled={!canGoPrev} aria-label="上一页">
                  <ChevronLeft size={15} />
                </button>
                <span>
                  {Math.min(fixedPage + 1, fixedTotal)} / {fixedTotal}
                </span>
                <button type="button" onClick={nextPage} disabled={!canGoNext} aria-label="下一页">
                  <ChevronRight size={15} />
                </button>
              </div>
              <div className="fixed-progress" title="全书进度">
                <span style={{ width: `${Math.round(progress * 100)}%` }} />
              </div>
              <span className="fixed-percent">{Math.round(progress * 100)}%</span>
            </div>
          </div>
        )}

        {settings.mode !== 'scroll' || !isFlow ? (
          <>
            <button
              type="button"
              className="reader-edge reader-edge--prev"
              onClick={prevPage}
              disabled={!canGoPrev}
              aria-label="上一页"
            >
              <ChevronLeft size={21} />
            </button>
            <button
              type="button"
              className="reader-edge reader-edge--next"
              onClick={nextPage}
              disabled={!canGoNext}
              aria-label="下一页"
            >
              <ChevronRight size={21} />
            </button>
          </>
        ) : null}
      </div>

      {isFlow && selection && !panel && !dialog ? (
        <SelectionToolbar
          top={selection.top}
          left={selection.left}
          placement={selection.placement}
          onHighlight={highlightSelection}
          onNote={openNoteForSelection}
          onPointerDown={() => {
            toolbarGuardRef.current = Date.now();
          }}
        />
      ) : null}

      {panel === 'toc' || panel === 'type' ? (
        <div className="reader-panel-scrim" onClick={() => setPanel(null)} />
      ) : null}

      {panel === 'toc' ? (
        <TocPanel
          book={book}
          kind={content.kind}
          toc={content.toc}
          sections={sections}
          bookmarks={book.bookmarks || []}
          annotations={annotations}
          currentSection={sectionIndex}
          currentPageIndex={pageIndex}
          pageCount={pages}
          fixedPage={fixedPage}
          fixedTotal={fixedTotal}
          tab={tocTab}
          setTab={setTocTab}
          onClose={() => setPanel(null)}
          onSelectSection={selectSection}
          onSelectFixed={(index) => {
            setFixedPage(clamp(index, 0, fixedTotal - 1));
            setPanel(null);
          }}
          onSelectBookmark={selectBookmark}
          onDeleteBookmark={onDeleteBookmark}
          onSelectAnnotation={selectAnnotation}
          onEditAnnotation={editAnnotation}
          onDeleteAnnotation={deleteAnnotation}
          onAddPageNote={openPageNote}
        />
      ) : null}

      {panel === 'type' ? (
        <SettingsPanel
          settings={settings}
          onChange={(patch) => onSettingsChange({ ...settings, ...patch })}
          onClose={() => setPanel(null)}
          kind={content.kind}
          display={displayControls}
          onReset={resetSettings}
        />
      ) : null}

      {panel === 'search' && isFlow ? (
        <SearchPanel
          sections={sections}
          toc={content.toc}
          onSelect={selectSearchResult}
          onClose={() => setPanel(null)}
        />
      ) : null}

      {dialog ? (
        <AnnotationDialog
          key={`${dialog.annotation.id}-${dialog.mode}`}
          mode={dialog.mode}
          excerpt={dialog.excerpt}
          initialNote={dialog.annotation.note || ''}
          deleteLabel={dialog.annotation.kind === 'page' ? '删除笔记' : '删除划线'}
          onSave={saveAnnotationNote}
          onDelete={
            dialog.mode === 'edit'
              ? () => deleteAnnotation(dialog.annotation.id)
              : null
          }
          onClose={() => setDialog(null)}
        />
      ) : null}
    </div>
  );
}
