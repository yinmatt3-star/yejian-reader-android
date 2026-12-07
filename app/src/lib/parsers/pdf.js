import { makePdfCover } from '../pdfEngine.js';

function cleanName(name = '') {
  return name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim() || '未命名文档';
}

export async function parsePdf(buffer, file) {
  const fallbackTitle = cleanName(file?.name);
  let info;
  try {
    info = await makePdfCover(buffer, fallbackTitle, '未知作者');
  } catch (error) {
    throw new Error(`PDF 解析失败：${error?.message || '文件可能已加密或损坏'}`);
  }
  const title = info.title || fallbackTitle;
  const author = info.author || '未知作者';
  const pageCount = info.pageCount;
  const source = buffer.slice(0);
  return {
    meta: {
      title,
      author,
      description: info.description || `PDF 文档 · ${pageCount} 页`,
      cover: info.cover,
      format: 'PDF',
      charCount: pageCount * 900,
      pageCount,
      sectionCount: pageCount,
    },
    content: {
      kind: 'pdf',
      source,
      pageCount,
      toc: [],
    },
  };
}
