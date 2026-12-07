import DOMPurify from 'dompurify';
import { escapeHtml, stripHtml } from './utils.js';

const ALLOWED_TAGS = [
  'p', 'div', 'span', 'br', 'hr', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'blockquote', 'pre', 'code', 'em', 'strong', 'i', 'b', 'u', 's', 'sub', 'sup',
  'ul', 'ol', 'li', 'dl', 'dt', 'dd', 'table', 'thead', 'tbody', 'tfoot', 'tr',
  'th', 'td', 'caption', 'figure', 'figcaption', 'img', 'a', 'small', 'cite',
  'q', 'ruby', 'rt', 'rp', 'section', 'article', 'aside', 'header', 'footer',
  'mark', 'del', 'ins', 'abbr', 'time', 'wbr', 'details', 'summary',
];

const ALLOWED_ATTR = [
  'href', 'src', 'alt', 'title', 'colspan', 'rowspan', 'class', 'id',
  'width', 'height', 'align', 'lang',
];

export function sanitizeHtml(html = '') {
  const clean = DOMPurify.sanitize(String(html), {
    ALLOWED_TAGS,
    ALLOWED_ATTR,
    ALLOW_DATA_ATTR: false,
    FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed', 'form', 'input', 'button'],
  });
  const doc = new DOMParser().parseFromString(`<body>${clean}</body>`, 'text/html');
  doc.body.querySelectorAll('style, script, link, meta').forEach((node) => node.remove());
  doc.body.querySelectorAll('*').forEach((node) => {
    node.removeAttribute('style');
    node.removeAttribute('color');
    node.removeAttribute('bgcolor');
    node.removeAttribute('face');
    node.removeAttribute('onclick');
    if (node.tagName === 'IMG') {
      node.setAttribute('loading', 'lazy');
      node.setAttribute('decoding', 'async');
    }
    if (node.tagName === 'A') {
      node.setAttribute('rel', 'noreferrer noopener');
    }
  });
  return doc.body.innerHTML;
}

export function decodeBytes(buffer) {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return new TextDecoder('utf-8').decode(bytes.subarray(3));
  }
  if (bytes[0] === 0xff && bytes[1] === 0xfe) {
    return new TextDecoder('utf-16le').decode(bytes.subarray(2));
  }
  if (bytes[0] === 0xfe && bytes[1] === 0xff) {
    return new TextDecoder('utf-16be').decode(bytes.subarray(2));
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    for (const encoding of ['gb18030', 'big5', 'shift_jis', 'windows-1252']) {
      try {
        const text = new TextDecoder(encoding, { fatal: true }).decode(bytes);
        if (!text.includes('\uFFFD')) return text;
      } catch {
        /* try next */
      }
    }
  }
  return new TextDecoder('utf-8').decode(bytes);
}

function meaningfulNode(node) {
  if (!node) return false;
  if (node.nodeType === Node.TEXT_NODE) return Boolean(node.textContent.trim());
  if (node.nodeType !== Node.ELEMENT_NODE) return false;
  if (node.matches('script, style, link, meta')) return false;
  return Boolean(node.textContent.trim()) || Boolean(node.querySelector?.('img, hr, br, table'));
}

function htmlFromNodes(nodes) {
  const container = document.createElement('div');
  nodes.forEach((node) => container.appendChild(node.cloneNode(true)));
  return container.innerHTML;
}

function cleanDocument(html) {
  const safe = sanitizeHtml(html);
  const doc = new DOMParser().parseFromString(`<body>${safe}</body>`, 'text/html');
  doc.body.querySelectorAll('script, style, link, meta, iframe, object, embed').forEach((node) => node.remove());
  return doc;
}

/**
 * Split an HTML document at h1/h2 boundaries, or into readable chunks.
 * Returns normalized sections that can be rendered by the reader.
 */
export function splitHtmlIntoSections(rawHtml, fallbackTitle = '正文', options = {}) {
  const maxChars = options.maxChars || 10000;
  const doc = cleanDocument(rawHtml);
  const body = doc.body;
  const nodes = [...body.childNodes].filter((node) => meaningfulNode(node) || node.nodeName === 'HR');
  if (!nodes.length) {
    return { sections: [], toc: [] };
  }
  const headingSelector = 'h1, h2';
  const headingNodes = nodes.filter(
    (node) => node.nodeType === Node.ELEMENT_NODE && node.matches(headingSelector),
  );

  const sections = [];
  if (headingNodes.length) {
    let current = null;
    for (const node of nodes) {
      const isHeading = node.nodeType === Node.ELEMENT_NODE && node.matches(headingSelector);
      if (isHeading) {
        if (current && current.nodes.some(meaningfulNode)) {
          sections.push(current);
        }
        const title = node.textContent.replace(/\s+/g, ' ').trim() || fallbackTitle;
        current = { title, nodes: [node] };
      } else {
        if (!current) current = { title: fallbackTitle, nodes: [] };
        current.nodes.push(node);
      }
    }
    if (current && current.nodes.some(meaningfulNode)) sections.push(current);
  } else {
    let bucket = [];
    let bucketLength = 0;
    let index = 1;
    for (const node of nodes) {
      bucket.push(node);
      bucketLength += (node.textContent || '').length;
      if (bucketLength >= maxChars) {
        sections.push({ title: `${fallbackTitle} ${index}`, nodes: bucket });
        bucket = [];
        bucketLength = 0;
        index += 1;
      }
    }
    if (bucket.some(meaningfulNode)) {
      sections.push({
        title: sections.length ? `${fallbackTitle} ${index}` : fallbackTitle,
        nodes: bucket,
      });
    }
  }

  const normalized = sections
    .map((section, index) => {
      const html = htmlFromNodes(section.nodes);
      return {
        id: `section-${index}`,
        title: section.title || `${fallbackTitle} ${index + 1}`,
        html,
        chars: stripHtml(html).length,
      };
    })
    .filter((section) => section.chars > 0 || section.html.includes('<img'));

  const toc = normalized.map((section, index) => ({
    title: section.title,
    sectionIndex: index,
    level: 1,
  }));

  return { sections: normalized, toc };
}

export function splitPlainText(text, fallbackTitle = '正文') {
  const normalized = String(text || '')
    .replace(/\r\n?/g, '\n')
    .replace(/\u0000/g, '')
    .replace(/\n{4,}/g, '\n\n\n')
    .trim();
  if (!normalized) return { sections: [], toc: [] };

  const lines = normalized.split('\n');
  const headingPattern =
    /^\s*(?:第[零〇一二三四五六七八九十百千万两0-9]+[章节回卷部篇集]|Chapter\s+[0-9IVXLCDM]+|CHAPTER\s+[0-9IVXLCDM]+|序章|序言|楔子|尾声|后记|番外)(?:[\s:：、.．-].*)?$/i;
  const groups = [];
  let current = { title: fallbackTitle, lines: [] };
  for (const line of lines) {
    const trimmed = line.trim();
    if (headingPattern.test(trimmed) && trimmed.length <= 42) {
      if (current.lines.some((item) => item.trim())) groups.push(current);
      current = { title: trimmed, lines: [] };
    } else {
      current.lines.push(line);
    }
  }
  if (current.lines.some((item) => item.trim())) groups.push(current);

  let sections = groups
    .map((group, index) => {
      const paragraphs = group.lines
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line) => `<p>${escapeHtml(line)}</p>`)
        .join('\n');
      return {
        id: `section-${index}`,
        title: group.title || `${fallbackTitle} ${index + 1}`,
        html: paragraphs,
        chars: stripHtml(paragraphs).length,
      };
    })
    .filter((section) => section.chars > 0);

  if (sections.length === 1 && sections[0].chars > 16000) {
    const words = sections[0].html.split(/(?=<\/p>)/);
    const chunked = [];
    let bucket = '';
    let count = 0;
    let part = 1;
    for (const piece of words) {
      bucket += piece;
      count += stripHtml(piece).length;
      if (count > 7000) {
        chunked.push({
          id: `section-${chunked.length}`,
          title: `${fallbackTitle} ${part}`,
          html: bucket,
          chars: stripHtml(bucket).length,
        });
        bucket = '';
        count = 0;
        part += 1;
      }
    }
    if (stripHtml(bucket).length) {
      chunked.push({
        id: `section-${chunked.length}`,
        title: `${fallbackTitle} ${part}`,
        html: bucket,
        chars: stripHtml(bucket).length,
      });
    }
    if (chunked.length) sections = chunked;
  }

  const toc = sections.map((section, index) => ({
    title: section.title,
    sectionIndex: index,
    level: 1,
  }));
  return { sections, toc };
}

export function estimateReadingMinutes(charCount = 0) {
  return Math.max(1, Math.round(charCount / 430));
}

export function plainTextOfSections(sections = []) {
  return sections.map((section) => stripHtml(section.html)).join('\n');
}
