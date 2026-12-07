import { coverForBook } from './covers.js';
import { estimateReadingMinutes } from './text.js';
import { makeId } from './utils.js';
import { parseEpub } from './parsers/epub.js';
import { parsePdf } from './parsers/pdf.js';
import { parseDocx, parseHtml, parseMarkdown, parseTxt } from './parsers/textFormats.js';
import { parseFb2 } from './parsers/fb2.js';
import { parseComic } from './parsers/comic.js';
import { parseMobi } from './parsers/mobi.js';

export const ACCEPTED_EXTENSIONS = [
  '.epub', '.pdf', '.txt', '.md', '.markdown', '.html', '.htm',
  '.docx', '.fb2', '.cbz', '.mobi', '.azw', '.azw3',
];

export const FORMAT_LABELS = {
  epub: 'EPUB',
  pdf: 'PDF',
  txt: 'TXT',
  md: 'Markdown',
  markdown: 'Markdown',
  html: 'HTML',
  htm: 'HTML',
  docx: 'DOCX',
  fb2: 'FB2',
  cbz: 'CBZ',
  mobi: 'MOBI',
  azw: 'AZW',
  azw3: 'AZW3',
};

function extensionOf(name = '') {
  const match = name.toLowerCase().match(/\.([a-z0-9]+)$/);
  return match ? match[1] : '';
}

export async function parseBookFile(file, onProgress = () => {}) {
  if (!file) throw new Error('没有选择文件');
  if (file.size > 320 * 1024 * 1024) throw new Error('文件超过 320 MB，请先拆分后再导入');
  const ext = extensionOf(file.name);
  if (!ACCEPTED_EXTENSIONS.includes(`.${ext}`)) {
    throw new Error('暂不支持这个格式。支持 EPUB、PDF、TXT、Markdown、HTML、DOCX、FB2、CBZ、MOBI、AZW3');
  }
  onProgress('正在读取文件…');
  const buffer = await file.arrayBuffer();
  onProgress(`正在解析 ${FORMAT_LABELS[ext] || ext.toUpperCase()}…`);
  let result;
  switch (ext) {
    case 'epub':
      result = await parseEpub(buffer, file);
      break;
    case 'pdf':
      result = await parsePdf(buffer, file);
      break;
    case 'txt':
      result = parseTxt(buffer, file);
      break;
    case 'md':
    case 'markdown':
      result = parseMarkdown(buffer, file);
      break;
    case 'html':
    case 'htm':
      result = parseHtml(buffer, file);
      break;
    case 'docx':
      result = await parseDocx(buffer, file);
      break;
    case 'fb2':
      result = parseFb2(buffer, file);
      break;
    case 'cbz':
      result = await parseComic(buffer, file);
      break;
    case 'mobi':
    case 'azw':
    case 'azw3':
      result = parseMobi(buffer, file);
      break;
    default:
      throw new Error('暂不支持这个格式');
  }
  const meta = {
    ...result.meta,
    id: makeId(),
    category: '我的导入',
    addedAt: Date.now(),
    lastOpenedAt: null,
    progress: 0,
    finished: false,
    bookmarks: [],
    locator: null,
    sourceName: file.name,
    fileSize: file.size,
    readingMinutes: estimateReadingMinutes(result.meta.charCount || 0),
    kind: result.content.kind,
  };
  if (!meta.cover) meta.cover = coverForBook(meta);
  onProgress('正在加入书架…');
  return { meta, content: result.content };
}
