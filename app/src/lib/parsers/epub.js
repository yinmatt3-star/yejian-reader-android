import JSZip from 'jszip';
import { sanitizeHtml, splitHtmlIntoSections } from '../text.js';
import { createCover } from '../covers.js';
import { stripHtml, truncate } from '../utils.js';

const IMAGE_EXTENSIONS = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  gif: 'image/gif',
  webp: 'image/webp',
  svg: 'image/svg+xml',
  avif: 'image/avif',
  bmp: 'image/bmp',
};

function resolvePath(baseFile, relative) {
  const clean = decodeURIComponent(String(relative || '').split('#')[0].split('?')[0]);
  if (!clean) return baseFile;
  if (clean.startsWith('/')) return clean.replace(/^\/+/, '');
  const baseParts = baseFile.split('/');
  baseParts.pop();
  const parts = [...baseParts, ...clean.split('/')];
  const output = [];
  for (const part of parts) {
    if (!part || part === '.') continue;
    if (part === '..') output.pop();
    else output.push(part);
  }
  return output.join('/');
}

function firstByLocalName(root, name) {
  return [...root.getElementsByTagName('*')].find((node) => node.localName === name);
}

function allByLocalName(root, name) {
  return [...root.getElementsByTagName('*')].filter((node) => node.localName === name);
}

function mimeFor(path, fallback = 'application/octet-stream') {
  const ext = path.split('.').pop()?.toLowerCase();
  return IMAGE_EXTENSIONS[ext] || fallback;
}

async function readImage(zip, path, zipLookup) {
  const actual = zipLookup.get(path.toLowerCase());
  if (!actual) return null;
  const file = zip.file(actual);
  if (!file) return null;
  const base64 = await file.async('base64');
  return `data:${mimeFor(path)};base64,${base64}`;
}

function parseNavPointList(list, basePath, level = 1) {
  const output = [];
  if (!list) return output;
  const items = [...list.children].filter((node) => node.localName === 'li');
  for (const li of items) {
    const anchor = [...li.children].find((node) => node.localName === 'a');
    if (anchor) {
      const href = anchor.getAttribute('href') || '';
      output.push({
        title: (anchor.textContent || '').replace(/\s+/g, ' ').trim(),
        path: resolvePath(basePath, href),
        level,
      });
    }
    const nested = [...li.children].find((node) => node.localName === 'ol');
    if (nested) output.push(...parseNavPointList(nested, basePath, level + 1));
  }
  return output;
}

function parseNcxNavPoints(navPoints, basePath, level = 1) {
  const output = [];
  for (const point of navPoints) {
    const label = firstByLocalName(point, 'navLabel')?.textContent?.replace(/\s+/g, ' ').trim();
    const src = firstByLocalName(point, 'content')?.getAttribute('src');
    if (src) {
      output.push({
        title: label || '未命名章节',
        path: resolvePath(basePath, src),
        level,
      });
    }
    const children = allByLocalName(point, 'navPoint').filter((node) => node.parentElement?.localName === 'navPoint');
    const direct = [...point.children].filter((node) => node.localName === 'navPoint');
    if (direct.length) output.push(...parseNcxNavPoints(direct, basePath, level + 1));
  }
  return output;
}

async function parseToc(zip, manifest, opfPath, zipLookup) {
  const items = [...manifest.values()];
  const navItem = items.find((item) => (item.properties || '').split(/\s+/).includes('nav'));
  if (navItem) {
    const file = zip.file(zipLookup.get(navItem.path.toLowerCase()) || '');
    if (file) {
      const text = await file.async('string');
      const doc = new DOMParser().parseFromString(text, 'text/html');
      const navs = [...doc.querySelectorAll('nav')];
      const tocNav =
        navs.find((nav) => (nav.getAttribute('epub:type') || nav.getAttribute('role')) === 'toc') ||
        navs[0];
      if (tocNav) {
        const list = tocNav.querySelector('ol, ul');
        const parsed = parseNavPointList(list, navItem.path);
        if (parsed.length) return parsed;
      }
    }
  }
  const ncxItem = items.find(
    (item) => item.mediaType === 'application/x-dtbncx+xml' || item.path.toLowerCase().endsWith('.ncx'),
  );
  if (ncxItem) {
    const file = zip.file(zipLookup.get(ncxItem.path.toLowerCase()) || '');
    if (file) {
      const text = await file.async('string');
      const doc = new DOMParser().parseFromString(text, 'application/xml');
      const points = [...doc.getElementsByTagName('navPoint')].filter(
        (node) => node.parentElement?.localName !== 'navPoint',
      );
      const parsed = parseNcxNavPoints(points, ncxItem.path);
      if (parsed.length) return parsed;
    }
  }
  return [];
}

async function inlineImages(doc, zip, currentPath, zipLookup) {
  const images = [...doc.querySelectorAll('img[src]')];
  for (const img of images) {
    const src = img.getAttribute('src');
    if (!src || src.startsWith('data:')) continue;
    const path = resolvePath(currentPath, src);
    if (zipLookup.has(path.toLowerCase())) {
      const data = await readImage(zip, path, zipLookup);
      if (data) img.setAttribute('src', data);
      else img.remove();
    } else {
      img.removeAttribute('src');
      img.setAttribute('alt', img.getAttribute('alt') || '');
    }
  }
  [...doc.querySelectorAll('image')].forEach((node) => {
    const href = node.getAttribute('xlink:href') || node.getAttribute('href');
    if (href) {
      const img = doc.createElement('img');
      img.setAttribute('src', href);
      img.setAttribute('alt', '');
      node.replaceWith(img);
    }
  });
}

export async function parseEpub(buffer, file) {
  const zip = await JSZip.loadAsync(buffer);
  const zipLookup = new Map();
  Object.keys(zip.files).forEach((path) => {
    if (!zip.files[path].dir) zipLookup.set(path.toLowerCase(), path);
  });

  const containerFile = zip.file('META-INF/container.xml') || zip.file('meta-inf/container.xml');
  if (!containerFile) throw new Error('EPUB 缺少 container.xml，文件可能已损坏');
  const containerText = await containerFile.async('string');
  const containerDoc = new DOMParser().parseFromString(containerText, 'application/xml');
  const rootfile = containerDoc.getElementsByTagName('rootfile')[0];
  const opfPath = rootfile?.getAttribute('full-path');
  if (!opfPath) throw new Error('EPUB 缺少内容清单（OPF）');

  const actualOpfPath = zipLookup.get(opfPath.toLowerCase()) || opfPath;
  const opfFile = zip.file(actualOpfPath);
  if (!opfFile) throw new Error('无法读取 EPUB 内容清单');
  const opfText = await opfFile.async('string');
  const opfDoc = new DOMParser().parseFromString(opfText, 'application/xml');
  if (opfDoc.querySelector('parsererror')) throw new Error('EPUB 内容清单格式异常');

  const metadataNode = firstByLocalName(opfDoc, 'metadata');
  const metadataText = (name) => {
    if (!metadataNode) return '';
    const nodes = allByLocalName(metadataNode, name);
    return nodes.map((node) => node.textContent.trim()).filter(Boolean).join('、');
  };
  const title = metadataText('title') || file?.name?.replace(/\.[^.]+$/, '') || '未命名书籍';
  const author = metadataText('creator') || '佚名';
  const description = truncate(stripHtml(metadataText('description')), 220);

  const manifestNode = firstByLocalName(opfDoc, 'manifest');
  const manifest = new Map();
  if (manifestNode) {
    for (const item of allByLocalName(manifestNode, 'item')) {
      const href = item.getAttribute('href');
      if (!href) continue;
      manifest.set(item.getAttribute('id'), {
        id: item.getAttribute('id'),
        href,
        path: resolvePath(actualOpfPath, href),
        mediaType: item.getAttribute('media-type') || '',
        properties: item.getAttribute('properties') || '',
      });
    }
  }

  const spineNode = firstByLocalName(opfDoc, 'spine');
  const spineItems = spineNode ? allByLocalName(spineNode, 'itemref') : [];
  const rawToc = await parseToc(zip, manifest, actualOpfPath, zipLookup);

  const sections = [];
  const pathToIndex = new Map();
  for (const itemref of spineItems) {
    const item = manifest.get(itemref.getAttribute('idref'));
    if (!item) continue;
    if (item.mediaType && !/html|xhtml|xml/.test(item.mediaType)) continue;
    if ((item.properties || '').split(/\s+/).includes('nav')) continue;
    const actual = zipLookup.get(item.path.toLowerCase());
    if (!actual) continue;
    const fileEntry = zip.file(actual);
    if (!fileEntry) continue;
    const raw = await fileEntry.async('string');
    const doc = new DOMParser().parseFromString(raw, 'text/html');
    doc.querySelectorAll('script, style, link, iframe, object, embed').forEach((node) => node.remove());
    await inlineImages(doc, zip, item.path, zipLookup);
    const bodyHtml = doc.body?.innerHTML || '';
    const textLength = stripHtml(bodyHtml).length;
    if (!bodyHtml.trim() || (textLength < 8 && !bodyHtml.includes('<img'))) continue;

    const tocEntry = rawToc.find((entry) => entry.path === item.path);
    let heading = doc.body?.querySelector('h1, h2, h3')?.textContent?.replace(/\s+/g, ' ').trim();
    if (!heading) heading = tocEntry?.title;
    const section = {
      id: `section-${sections.length}`,
      title: heading || `第 ${sections.length + 1} 节`,
      html: sanitizeHtml(bodyHtml),
      chars: textLength,
    };
    if (!section.chars) continue;
    pathToIndex.set(item.path, sections.length);
    sections.push(section);
  }

  if (!sections.length) throw new Error('这本 EPUB 没有可阅读的正文');

  const toc = [];
  for (const entry of rawToc) {
    const index = pathToIndex.get(entry.path);
    if (index === undefined) continue;
    if (toc.some((item) => item.sectionIndex === index && item.title === entry.title)) continue;
    toc.push({
      title: entry.title || sections[index].title,
      sectionIndex: index,
      level: Math.min(3, entry.level || 1),
    });
  }

  // If a spine item was merged away, keep TOC still usable by falling forward.
  if (!toc.length) {
    sections.forEach((section, index) => {
      toc.push({ title: section.title, sectionIndex: index, level: 1 });
    });
  }

  const coverItem =
    manifest.get(metadataNode ? allByLocalName(metadataNode, 'meta').find((meta) => meta.getAttribute('name') === 'cover')?.getAttribute('content') : '') ||
    [...manifest.values()].find((item) => (item.properties || '').split(/\s+/).includes('cover-image')) ||
    [...manifest.values()].find((item) => /cover/i.test(item.href) && /image/.test(item.mediaType));
  let cover = null;
  if (coverItem) cover = await readImage(zip, coverItem.path, zipLookup);
  if (!cover) {
    // Some EPUBs wrap the cover image in an SVG or XHTML page.
    const coverPage = [...manifest.values()].find(
      (item) => /cover/i.test(item.href) && /html|xhtml/.test(item.mediaType),
    );
    if (coverPage) {
      const actual = zipLookup.get(coverPage.path.toLowerCase());
      const fileEntry = actual ? zip.file(actual) : null;
      if (fileEntry) {
        const raw = await fileEntry.async('string');
        const doc = new DOMParser().parseFromString(raw, 'text/html');
        const img = doc.querySelector('img[src]');
        if (img) {
          const path = resolvePath(coverPage.path, img.getAttribute('src'));
          cover = await readImage(zip, path, zipLookup);
        }
      }
    }
  }
  if (!cover) cover = createCover({ title, author, palette: 'dune', format: 'EPUB' });

  const charCount = sections.reduce((sum, section) => sum + section.chars, 0);
  return {
    meta: {
      title,
      author,
      description: description || `EPUB 电子书 · ${sections.length} 个章节`,
      cover,
      format: 'EPUB',
      language: metadataText('language'),
      charCount,
      sectionCount: sections.length,
    },
    content: {
      kind: 'flow',
      sections,
      toc,
      sectionChars: sections.map((section) => section.chars),
    },
  };
}
