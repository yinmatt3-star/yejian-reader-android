import { createCover } from '../covers.js';
import { sanitizeHtml, splitHtmlIntoSections } from '../text.js';
import { stripHtml, truncate } from '../utils.js';

function latin1(view, offset, length) {
  let out = '';
  for (let i = 0; i < length; i += 1) out += String.fromCharCode(view.getUint8(offset + i));
  return out;
}

function decodeText(bytes, encoding) {
  const labels = {
    65001: 'utf-8',
    1252: 'windows-1252',
    1251: 'windows-1251',
    1250: 'windows-1250',
    936: 'gb18030',
    950: 'big5',
    932: 'shift_jis',
    949: 'euc-kr',
    874: 'windows-874',
  };
  const label = labels[encoding] || 'utf-8';
  try {
    return new TextDecoder(label).decode(bytes);
  } catch {
    return new TextDecoder('utf-8').decode(bytes);
  }
}

function decompressPalmDoc(input, expected = 0) {
  let capacity = Math.max(input.length * 5, expected * 1.2, 65536);
  let output = new Uint8Array(Math.ceil(capacity));
  let out = 0;
  const ensure = (needed) => {
    if (out + needed <= output.length) return;
    const next = new Uint8Array(Math.max(output.length * 2, out + needed + 1024));
    next.set(output.subarray(0, out));
    output = next;
  };
  let i = 0;
  while (i < input.length) {
    const byte = input[i++];
    if (byte === 0) {
      ensure(1);
      output[out++] = 0;
    } else if (byte <= 8) {
      ensure(byte);
      for (let j = 0; j < byte && i < input.length; j += 1) output[out++] = input[i++];
    } else if (byte <= 0x7f) {
      ensure(1);
      output[out++] = byte;
    } else if (byte <= 0xbf) {
      if (i >= input.length) break;
      const next = input[i++];
      const distance = ((byte & 0x3f) << 5) | (next >> 3);
      const length = (next & 0x07) + 3;
      if (distance <= 0 || distance > out) continue;
      ensure(length);
      for (let j = 0; j < length; j += 1) {
        output[out] = output[out - distance];
        out += 1;
      }
    } else {
      ensure(2);
      output[out++] = 0x20;
      output[out++] = byte ^ 0x80;
    }
  }
  return output.slice(0, out);
}

function bytesToBase64(bytes) {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function imageMime(bytes) {
  if (bytes.length < 12) return null;
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return 'image/jpeg';
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'image/png';
  if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) return 'image/gif';
  if (bytes[0] === 0x42 && bytes[1] === 0x4d) return 'image/bmp';
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp';
  }
  return null;
}

function parseExth(view, start, end, encoding) {
  const records = new Map();
  if (start + 12 > end) return records;
  if (latin1(view, start, 4) !== 'EXTH') return records;
  const count = view.getUint32(start + 8, false);
  let offset = start + 12;
  for (let i = 0; i < count && offset + 8 <= end; i += 1) {
    const type = view.getUint32(offset, false);
    const length = view.getUint32(offset + 4, false);
    if (length < 8 || offset + length > end) break;
    const data = new Uint8Array(view.buffer, view.byteOffset + offset + 8, length - 8);
    if (type === 201 || type === 202) {
      records.set(type, data[0] | (data[1] << 8) | (data[2] << 16) | (data[3] << 24));
    } else {
      const text = decodeText(data, encoding).replace(/\u0000+$/g, '').trim();
      if (!records.has(type)) records.set(type, text);
      else records.set(type, `${records.get(type)} · ${text}`);
    }
    offset += length;
  }
  return records;
}

export function parseMobi(buffer, file) {
  const view = new DataView(buffer);
  if (buffer.byteLength < 100) throw new Error('MOBI 文件不完整');
  const recordCount = view.getUint16(76, false);
  if (!recordCount) throw new Error('MOBI 文件没有记录');
  const offsets = [];
  for (let i = 0; i < recordCount; i += 1) {
    offsets.push(view.getUint32(78 + i * 8, false));
  }
  const getRecord = (index) => {
    if (index < 0 || index >= recordCount) return null;
    const start = offsets[index];
    const end =
      index + 1 < recordCount && offsets[index + 1] > start ? offsets[index + 1] : buffer.byteLength;
    if (start >= buffer.byteLength) return null;
    return new Uint8Array(buffer, start, Math.min(end, buffer.byteLength) - start);
  };

  const record0 = getRecord(0);
  if (!record0) throw new Error('无法读取 MOBI 头信息');
  const record0View = new DataView(record0.buffer, record0.byteOffset, record0.byteLength);
  const compression = record0View.getUint16(0, false);
  const textLength = record0View.getUint32(4, false);
  const textRecordCount = record0View.getUint16(8, false);
  const encryption = record0View.getUint16(12, false);
  if (encryption !== 0) throw new Error('这本 Kindle 电子书受 DRM 保护，无法导入');
  if (record0.byteLength < 0x84 || latin1(record0View, 16, 4) !== 'MOBI') {
    throw new Error('暂不支持这种 MOBI 变体');
  }
  const headerLength = record0View.getUint32(20, false);
  const encoding = record0View.getUint32(28, false);
  const firstNonBook = record0View.getUint32(0x50, false);
  const fullNameOffset = record0View.getUint32(0x54, false);
  const fullNameLength = record0View.getUint32(0x58, false);
  const firstImageIndex = record0View.getUint32(0x6c, false);
  const exthFlags = record0View.getUint32(0x80, false);
  const exth = exthFlags & 0x40
    ? parseExth(record0View, 16 + headerLength, record0.byteLength, encoding)
    : new Map();

  let fullName = '';
  if (fullNameOffset && fullNameLength && fullNameOffset + fullNameLength <= record0.byteLength) {
    fullName = decodeText(
      new Uint8Array(record0.buffer, record0.byteOffset + fullNameOffset, fullNameLength),
      encoding,
    ).replace(/\u0000+$/g, '').trim();
  }
  const title =
    (typeof exth.get(503) === 'string' && exth.get(503)) ||
    fullName ||
    file?.name?.replace(/\.[^.]+$/, '') ||
    '未命名书籍';
  const author = (typeof exth.get(100) === 'string' && exth.get(100)) || '佚名';
  const description = typeof exth.get(103) === 'string' ? truncate(exth.get(103), 220) : '';

  if (compression === 17480) throw new Error('这本 MOBI 使用了 HUFF/CDIC 压缩，暂不支持');
  if (compression !== 1 && compression !== 2) throw new Error(`不支持的 MOBI 压缩格式：${compression}`);

  let textLimit = firstNonBook > 1 && firstNonBook < recordCount ? firstNonBook : textRecordCount + 1;
  textLimit = Math.min(recordCount, Math.max(1, textLimit));
  const chunks = [];
  let total = 0;
  for (let i = 1; i < textLimit; i += 1) {
    const record = getRecord(i);
    if (!record) continue;
    const plain = compression === 2 ? decompressPalmDoc(record, textLength) : record;
    chunks.push(plain);
    total += plain.length;
    if (textLength && total >= textLength) break;
  }
  const combined = new Uint8Array(total);
  let cursor = 0;
  for (const chunk of chunks) {
    combined.set(chunk, cursor);
    cursor += chunk.length;
  }
  let rawHtml = decodeText(combined, encoding)
    .replace(/\u0000/g, '')
    .replace(/<\?xml[\s\S]*?\?>/gi, '')
    .replace(/<mbp:pagebreak[^>]*\/?>/gi, '')
    .replace(/<pagebreak[^>]*\/?>/gi, '');

  const doc = new DOMParser().parseFromString(rawHtml, 'text/html');
  doc.querySelectorAll('script, style, link, iframe, object, embed').forEach((node) => node.remove());

  const imageRecords = new Map();
  if (firstImageIndex > 0 && firstImageIndex < recordCount) {
    for (let i = firstImageIndex; i < Math.min(recordCount, firstImageIndex + 400); i += 1) {
      const record = getRecord(i);
      const mime = record && imageMime(record);
      if (mime) {
        imageRecords.set(i - firstImageIndex + 1, `data:${mime};base64,${bytesToBase64(record)}`);
      }
    }
  }

  doc.querySelectorAll('img').forEach((img) => {
    const recindex = img.getAttribute('recindex');
    const src = img.getAttribute('src') || '';
    let index = recindex ? Number.parseInt(recindex, 10) : 0;
    const embedMatch = src.match(/kindle:embed:([0-9A-Fa-f]+)/);
    if (!index && embedMatch) {
      index = Number.parseInt(embedMatch[1], 16);
    }
    if (index && imageRecords.has(index)) img.setAttribute('src', imageRecords.get(index));
    else if (!img.getAttribute('src')?.startsWith('data:')) img.remove();
  });

  let cover = null;
  const coverOffset = exth.get(201);
  if (Number.isInteger(coverOffset) && firstImageIndex > 0) {
    const coverRecord = getRecord(firstImageIndex + coverOffset);
    const mime = coverRecord && imageMime(coverRecord);
    if (mime) cover = `data:${mime};base64,${bytesToBase64(coverRecord)}`;
  }
  if (!cover && imageRecords.size) {
    const firstImage = [...imageRecords.values()][0];
    if (firstImage) cover = firstImage;
  }
  if (!cover) cover = createCover({ title, author, palette: 'midnight', format: 'MOBI' });

  const bodyHtml = doc.body?.innerHTML || rawHtml;
  const { sections, toc } = splitHtmlIntoSections(bodyHtml, title);
  if (!sections.length) {
    const text = stripHtml(bodyHtml);
    if (!text) throw new Error('MOBI 中没有可提取的正文');
    sections.push({
      id: 'section-0',
      title,
      html: `<p>${text.replaceAll('&', '&amp;').replaceAll('<', '&lt;')}</p>`,
      chars: text.length,
    });
  }
  const charCount = sections.reduce((sum, section) => sum + section.chars, 0);
  const finalToc = toc.length
    ? toc
    : sections.map((section, index) => ({ title: section.title, sectionIndex: index, level: 1 }));
  return {
    meta: {
      title,
      author,
      description: description || `Kindle 电子书 · ${sections.length} 个章节`,
      cover,
      format: file?.name?.toLowerCase().endsWith('.azw3') ? 'AZW3' : 'MOBI',
      charCount,
      sectionCount: sections.length,
    },
    content: {
      kind: 'flow',
      sections,
      toc: finalToc,
      sectionChars: sections.map((section) => section.chars),
    },
  };
}
