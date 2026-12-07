import { createCover } from '../covers.js';
import { decodeBytes, sanitizeHtml } from '../text.js';
import { stripHtml, truncate } from '../utils.js';

function children(node) {
  return [...(node?.children || [])];
}

function childNodes(node) {
  return [...(node?.childNodes || [])];
}

function byName(node, name) {
  return children(node).filter((child) => child.localName === name);
}

function first(node, name) {
  return children(node).find((child) => child.localName === name);
}

function textOf(node) {
  return (node?.textContent || '').replace(/\s+/g, ' ').trim();
}

function hrefOf(image) {
  return (
    image.getAttribute('xlink:href') ||
    image.getAttribute('l:href') ||
    image.getAttribute('href') ||
    ''
  );
}

function decodeFb2(buffer) {
  const head = new TextDecoder('latin1').decode(new Uint8Array(buffer).slice(0, 300)).toLowerCase();
  const match = head.match(/encoding=["']([^"']+)["']/);
  if (match) {
    const encoding = match[1].toLowerCase();
    if (encoding.includes('1251')) {
      try {
        return new TextDecoder('windows-1251').decode(buffer);
      } catch {
        /* fall through */
      }
    }
  }
  return decodeBytes(buffer);
}

function renderInline(node, binaries) {
  if (!node) return '';
  if (node.nodeType === 3) {
    return (node.textContent || '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;');
  }
  if (node.nodeType !== 1) return '';
  const name = node.localName;
  if (name === 'image') {
    const id = hrefOf(node).replace(/^#/, '');
    const src = binaries.get(id);
    if (!src) return '';
    return `<img src="${src}" alt="${(node.getAttribute('alt') || '').replaceAll('"', '&quot;')}"/>`;
  }
  const inner = childNodes(node).map((child) => renderInline(child, binaries)).join('');
  switch (name) {
    case 'emphasis':
      return `<em>${inner}</em>`;
    case 'strong':
      return `<strong>${inner}</strong>`;
    case 'strikethrough':
      return `<s>${inner}</s>`;
    case 'code':
      return `<code>${inner}</code>`;
    case 'sup':
      return `<sup>${inner}</sup>`;
    case 'sub':
      return `<sub>${inner}</sub>`;
    case 'style':
      return `<span>${inner}</span>`;
    case 'a':
      return `<span>${inner}</span>`;
    case 'empty-line':
      return '<br/>';
    default:
      return inner;
  }
}

function renderBlock(node, binaries) {
  if (node.nodeType === 3) {
    const text = node.textContent.trim();
    return text ? `<p>${renderInline(node, binaries)}</p>` : '';
  }
  if (node.nodeType !== 1) return '';
  const name = node.localName;
  const kids = children(node);
  switch (name) {
    case 'section':
      return kids.map((child) => renderBlock(child, binaries)).join('');
    case 'title':
      return `<h2>${childNodes(node).map((child) => renderInline(child, binaries)).join(' ')}</h2>`;
    case 'subtitle':
      return `<h3>${childNodes(node).map((child) => renderInline(child, binaries)).join(' ')}</h3>`;
    case 'p':
      return `<p>${childNodes(node).map((child) => renderInline(child, binaries)).join('')}</p>`;
    case 'v':
      return `<p class="fb2-verse">${childNodes(node).map((child) => renderInline(child, binaries)).join('')}</p>`;
    case 'epigraph':
      return `<blockquote>${kids.map((child) => renderBlock(child, binaries)).join('')}</blockquote>`;
    case 'poem':
      return `<div class="fb2-poem">${kids.map((child) => renderBlock(child, binaries)).join('')}</div>`;
    case 'stanza':
      return `<div class="fb2-stanza">${kids.map((child) => renderBlock(child, binaries)).join('')}</div>`;
    case 'text-author':
      return `<p class="fb2-author">${childNodes(node).map((child) => renderInline(child, binaries)).join('')}</p>`;
    case 'cite':
      return `<blockquote>${kids.map((child) => renderBlock(child, binaries)).join('')}</blockquote>`;
    case 'empty-line':
      return '<br/>';
    case 'image': {
      const id = hrefOf(node).replace(/^#/, '');
      const src = binaries.get(id);
      return src ? `<p><img src="${src}" alt=""/></p>` : '';
    }
    case 'table':
      return `<table>${kids.map((child) => renderBlock(child, binaries)).join('')}</table>`;
    case 'tr':
      return `<tr>${kids.map((child) => renderBlock(child, binaries)).join('')}</tr>`;
    case 'td':
    case 'th':
      return `<${name}>${kids.map((child) => renderBlock(child, binaries)).join('')}</${name}>`;
    case 'annotation':
      return `<blockquote>${kids.map((child) => renderBlock(child, binaries)).join('')}</blockquote>`;
    default:
      return kids.map((child) => renderBlock(child, binaries)).join('');
  }
}

export function parseFb2(buffer, file) {
  const raw = decodeFb2(buffer);
  const doc = new DOMParser().parseFromString(raw, 'application/xml');
  if (doc.querySelector('parsererror')) throw new Error('FB2 文件格式异常，无法解析');
  const titleInfo = first(doc.documentElement, 'title-info') || first(first(doc.documentElement, 'description'), 'title-info');
  const title = textOf(first(titleInfo, 'book-title')) || file?.name?.replace(/\.[^.]+$/, '') || '未命名书籍';
  const authorNode = first(titleInfo, 'author');
  const author = authorNode
    ? ['first-name', 'middle-name', 'last-name']
        .map((name) => textOf(first(authorNode, name)))
        .filter(Boolean)
        .join(' ') || textOf(first(authorNode, 'nickname')) || '佚名'
    : '佚名';
  const annotation = textOf(first(titleInfo, 'annotation'));

  const binaries = new Map();
  for (const binary of [...doc.getElementsByTagName('*')].filter((node) => node.localName === 'binary')) {
    const id = binary.getAttribute('id');
    const type = binary.getAttribute('content-type') || 'image/jpeg';
    if (id) binaries.set(id, `data:${type};base64,${(binary.textContent || '').replace(/\s+/g, '')}`);
  }

  let cover = null;
  const coverImage = [...doc.getElementsByTagName('*')]
    .filter((node) => node.localName === 'coverpage')
    .flatMap((node) => children(node))
    .find((node) => node.localName === 'image');
  if (coverImage) cover = binaries.get(hrefOf(coverImage).replace(/^#/, '')) || null;

  const bodies = [...doc.getElementsByTagName('*')].filter((node) => node.localName === 'body');
  const sections = [];
  const toc = [];
  for (const body of bodies) {
    const topSections = byName(body, 'section');
    if (topSections.length) {
      for (const section of topSections) {
        const titleNode = first(section, 'title');
        const sectionTitle = textOf(titleNode) || `第 ${sections.length + 1} 节`;
        const html = sanitizeHtml(renderBlock(section, binaries));
        if (!stripHtml(html).length) continue;
        toc.push({ title: sectionTitle, sectionIndex: sections.length, level: 1 });
        sections.push({
          id: `section-${sections.length}`,
          title: sectionTitle,
          html,
          chars: stripHtml(html).length,
        });
      }
    } else {
      const html = sanitizeHtml(renderBlock(body, binaries));
      if (!stripHtml(html).length) continue;
      sections.push({
        id: 'section-0',
        title: '正文',
        html,
        chars: stripHtml(html).length,
      });
      toc.push({ title: '正文', sectionIndex: 0, level: 1 });
    }
  }
  if (!sections.length) throw new Error('FB2 文件中没有可阅读的正文');
  if (!cover) cover = createCover({ title, author, palette: 'ink', format: 'FB2' });

  const charCount = sections.reduce((sum, section) => sum + section.chars, 0);
  return {
    meta: {
      title,
      author,
      description: truncate(annotation, 220) || `FB2 电子书 · ${sections.length} 个章节`,
      cover,
      format: 'FB2',
      charCount,
      sectionCount: sections.length,
    },
    content: { kind: 'flow', sections, toc, sectionChars: sections.map((section) => section.chars) },
  };
}
