import JSZip from 'jszip';
import { createCover } from '../covers.js';
import { naturalCompare } from '../utils.js';

const IMAGE_TYPES = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  avif: 'image/avif',
  bmp: 'image/bmp',
};

function cleanName(name = '') {
  return name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim() || '未命名漫画';
}

export async function parseComic(buffer, file) {
  const zip = await JSZip.loadAsync(buffer);
  const entries = Object.values(zip.files).filter((entry) => {
    if (entry.dir) return false;
    if (entry.name.startsWith('__MACOSX/')) return false;
    const ext = entry.name.split('.').pop()?.toLowerCase();
    return Object.prototype.hasOwnProperty.call(IMAGE_TYPES, ext);
  });
  entries.sort((a, b) => naturalCompare(a.name, b.name));
  if (!entries.length) throw new Error('压缩包中没有找到图片');

  const images = [];
  for (const entry of entries.slice(0, 1200)) {
    const ext = entry.name.split('.').pop()?.toLowerCase();
    const base64 = await entry.async('base64');
    images.push(`data:${IMAGE_TYPES[ext]};base64,${base64}`);
  }
  const title = cleanName(file?.name);
  const cover = images[0] || createCover({ title, author: '佚名', palette: 'slate', format: 'CBZ' });
  return {
    meta: {
      title,
      author: '佚名',
      description: `图像小说 · 共 ${images.length} 页`,
      cover,
      format: 'CBZ',
      charCount: images.length * 60,
      pageCount: images.length,
      sectionCount: images.length,
    },
    content: {
      kind: 'comic',
      images,
      pageCount: images.length,
      toc: [],
    },
  };
}
