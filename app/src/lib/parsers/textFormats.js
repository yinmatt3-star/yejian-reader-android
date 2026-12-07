import { marked } from 'marked';
import { createCover } from '../covers.js';
import { decodeBytes, splitHtmlIntoSections, splitPlainText, sanitizeHtml } from '../text.js';

function cleanName(name = '') {
  return name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim() || '未命名书籍';
}

function makeMeta(title, author, format, charCount, sectionCount, palette) {
  return {
    title,
    author,
    description: `${format} 文档 · ${sectionCount} 个章节 · 约 ${Math.round(charCount / 1000)} 千字`,
    cover: createCover({ title, author, palette, format }),
    format,
    charCount,
    sectionCount,
  };
}

export function parseTxt(buffer, file) {
  const title = cleanName(file?.name);
  const text = decodeBytes(buffer);
  const { sections, toc } = splitPlainText(text, title);
  if (!sections.length) throw new Error('文本文件是空的，或编码无法识别');
  const charCount = sections.reduce((sum, item) => sum + item.chars, 0);
  return {
    meta: makeMeta(title, '佚名', 'TXT', charCount, sections.length, 'clay'),
    content: { kind: 'flow', sections, toc, sectionChars: sections.map((item) => item.chars) },
  };
}

export function parseMarkdown(buffer, file) {
  const title = cleanName(file?.name);
  const text = decodeBytes(buffer);
  marked.setOptions({ gfm: true, breaks: false });
  const html = marked.parse(text);
  const { sections, toc } = splitHtmlIntoSections(html, title);
  if (!sections.length) throw new Error('Markdown 文件中没有可阅读的正文');
  const charCount = sections.reduce((sum, item) => sum + item.chars, 0);
  return {
    meta: makeMeta(title, '佚名', 'Markdown', charCount, sections.length, 'slate'),
    content: { kind: 'flow', sections, toc, sectionChars: sections.map((item) => item.chars) },
  };
}

export function parseHtml(buffer, file) {
  const title = cleanName(file?.name);
  const text = decodeBytes(buffer);
  const { sections, toc } = splitHtmlIntoSections(text, title);
  if (!sections.length) throw new Error('HTML 文件中没有可阅读的正文');
  const charCount = sections.reduce((sum, item) => sum + item.chars, 0);
  return {
    meta: makeMeta(title, '佚名', 'HTML', charCount, sections.length, 'sage'),
    content: { kind: 'flow', sections, toc, sectionChars: sections.map((item) => item.chars) },
  };
}

export async function parseDocx(buffer, file) {
  const mammoth = (await import('mammoth')).default;
  const title = cleanName(file?.name);
  const result = await mammoth.convertToHtml(
    { arrayBuffer: buffer },
    {
      convertImage: mammoth.images.imgElement(async (image) => {
        const base64 = await image.read('base64');
        return { src: `data:${image.contentType};base64,${base64}` };
      }),
    },
  );
  const { sections, toc } = splitHtmlIntoSections(result.value, title);
  if (!sections.length) throw new Error('Word 文档中没有可提取的正文');
  const charCount = sections.reduce((sum, item) => sum + item.chars, 0);
  return {
    meta: makeMeta(title, '佚名', 'DOCX', charCount, sections.length, 'slate'),
    content: { kind: 'flow', sections, toc, sectionChars: sections.map((item) => item.chars) },
  };
}

export { sanitizeHtml };
