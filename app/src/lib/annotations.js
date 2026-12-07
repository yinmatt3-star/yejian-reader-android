// 划线 / 笔记：定位方式与 DOM 标注
//
// 书籍正文被解析成纯 HTML 后渲染进 .book-content，排版会随字号、纸张宽度、
// 单/双栏、翻页/滚动而变化，因此不能用像素位置或页码做锚点。这里统一用
// 「章节序号 + 章节内字符偏移」记录位置：偏移相对于 .book-content 的
// textContent，渲染时按文本节点重新套上 <mark>，与排版无关。
//
// 标注时只切分文本节点、不移动块级元素，避免 cross-paragraph 选区把 <p>
// 包进行内元素里导致分栏重新流动。

export const TEXT_ANNOTATION = 'text';
export const PAGE_ANNOTATION = 'page';

function isTextAnnotation(annotation) {
  return annotation && annotation.kind !== PAGE_ANNOTATION;
}

export function annotationsForSection(annotations, sectionIndex) {
  return (annotations || []).filter(
    (annotation) =>
      isTextAnnotation(annotation) && annotation.sectionIndex === sectionIndex,
  );
}

export function annotationsForPage(annotations, pageIndex) {
  return (annotations || []).filter(
    (annotation) =>
      annotation.kind === PAGE_ANNOTATION && annotation.pageIndex === pageIndex,
  );
}

export function countAnnotations(annotations) {
  return (annotations || []).length;
}

function markFor(annotation, hasNote) {
  const mark = document.createElement('mark');
  mark.className = `reader-hl${hasNote ? ' has-note' : ''}`;
  mark.dataset.annotationId = annotation.id;
  if (hasNote) mark.setAttribute('title', '点击查看笔记');
  return mark;
}

function wrapTextNode(node, annotation, hasNote) {
  const parent = node.parentNode;
  if (!parent || !node.nodeValue) return;
  const mark = markFor(annotation, hasNote);
  parent.replaceChild(mark, node);
  mark.appendChild(node);
}

// 把单个文本节点里 [start, end) 这一段包进 mark（start/end 是节点内偏移）
function wrapSlice(node, start, end, annotation, hasNote) {
  const length = node.nodeValue.length;
  if (end <= start) return;
  if (start === 0 && end >= length) {
    wrapTextNode(node, annotation, hasNote);
    return;
  }
  // splitText 返回后半段；从后往前切，避免影响前面的偏移
  let target = node;
  if (start > 0) target = target.splitText(start);
  const keep = end - start;
  if (keep < target.nodeValue.length) target.splitText(keep);
  wrapTextNode(target, annotation, hasNote);
}

// 收集与 [start, end) 相交的文本节点（先收集、后修改 DOM）
function collectSegments(root, start, end) {
  const segments = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      const parent = node.parentNode;
      if (!parent) return NodeFilter.FILTER_REJECT;
      if (parent.closest?.('script, style, textarea')) return NodeFilter.FILTER_REJECT;
      return NodeFilter.FILTER_ACCEPT;
    },
  });
  let cursor = 0;
  let node = walker.nextNode();
  while (node) {
    const length = node.nodeValue.length;
    const nodeStart = cursor;
    const nodeEnd = cursor + length;
    if (nodeEnd > start && nodeStart < end) {
      segments.push({
        node,
        start: Math.max(start, nodeStart) - nodeStart,
        end: Math.min(end, nodeEnd) - nodeStart,
      });
    }
    cursor = nodeEnd;
    if (cursor >= end) break;
    node = walker.nextNode();
  }
  return segments;
}

export function clearMarks(root) {
  if (!root) return;
  const marks = [...root.querySelectorAll('mark.reader-hl')];
  marks.forEach((mark) => {
    const parent = mark.parentNode;
    if (!parent) return;
    while (mark.firstChild) parent.insertBefore(mark.firstChild, mark);
    parent.removeChild(mark);
  });
  if (marks.length) root.normalize();
}

// 把某一章节的划线套到已渲染的正文上。可重复调用（内部先清理旧标记）。
export function applyMarks(root, annotations) {
  if (!root) return;
  clearMarks(root);
  const items = (annotations || [])
    .filter(
      (annotation) =>
        isTextAnnotation(annotation) &&
        Number.isFinite(annotation.start) &&
        Number.isFinite(annotation.end) &&
        annotation.end > annotation.start,
    )
    .sort((a, b) => a.start - b.start || a.end - b.end);
  if (!items.length) return;

  const total = root.textContent.length;
  // 重叠区间按先到先得裁开，保证每段文字只属于一个标注
  const clean = [];
  let cursor = 0;
  for (const annotation of items) {
    const start = Math.max(cursor, Math.min(total, annotation.start));
    const end = Math.min(total, Math.max(start, annotation.end));
    if (end <= start) continue;
    clean.push({ ...annotation, start, end });
    cursor = end;
  }

  // 倒序处理：靠后的文本先切分，靠前的位置不受影响
  for (let index = clean.length - 1; index >= 0; index -= 1) {
    const annotation = clean[index];
    const hasNote = Boolean(annotation.note);
    const segments = collectSegments(root, annotation.start, annotation.end);
    for (let i = segments.length - 1; i >= 0; i -= 1) {
      const segment = segments[i];
      wrapSlice(segment.node, segment.start, segment.end, annotation, hasNote);
    }
  }
}

// 读取当前选区相对正文的字符偏移；超出正文或只有空白时返回 null
export function readSelection(root, range) {
  if (!root || !range) return null;
  if (!root.contains(range.startContainer) || !root.contains(range.endContainer)) {
    return null;
  }
  const raw = range.toString();
  if (!raw || !raw.trim()) return null;
  const prefix = document.createRange();
  prefix.selectNodeContents(root);
  prefix.setEnd(range.startContainer, range.startOffset);
  const rawStart = prefix.toString().length;

  let left = 0;
  let right = raw.length;
  while (left < right && /\s/.test(raw[left])) left += 1;
  while (right > left && /\s/.test(raw[right - 1])) right -= 1;
  if (right <= left) return null;
  return {
    start: rawStart + left,
    end: rawStart + right,
    text: raw.slice(left, right),
    total: root.textContent.length,
  };
}

export function createAnnotationId() {
  return `note-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}
