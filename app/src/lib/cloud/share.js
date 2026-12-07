// 云盘分享链接识别
// 支持整段分享文案，例如：
//   「我用夸克网盘给你分享了「xxx.epub」…链接：https://pan.quark.cn/s/8b04a28eeac3 提取码：mbWC」
//   「链接: https://pan.baidu.com/s/1xxxx?pwd=abcd 提取码: abcd」

export const CLOUD_PROVIDERS = [
  {
    id: 'quark',
    name: '夸克网盘',
    short: '夸克',
    color: '#2f6bff',
    tint: 'rgba(47, 107, 255, 0.12)',
    home: 'https://pan.quark.cn',
    hint: '粘贴夸克分享链接和提取码',
  },
  {
    id: 'baidu',
    name: '百度网盘',
    short: '百度',
    color: '#2b6cff',
    tint: 'rgba(43, 108, 255, 0.12)',
    home: 'https://pan.baidu.com',
    hint: '粘贴百度网盘分享链接和提取码',
  },
  {
    id: 'nutstore',
    name: '坚果云',
    short: '坚果云',
    color: '#1f9d63',
    tint: 'rgba(31, 157, 99, 0.12)',
    home: 'https://www.jianguoyun.com',
    hint: '用坚果云账号浏览网盘里的书',
  },
];

export const EBOOK_EXTENSIONS = [
  'epub', 'pdf', 'txt', 'md', 'markdown', 'html', 'htm',
  'docx', 'fb2', 'cbz', 'mobi', 'azw', 'azw3',
];

export function extensionOf(name = '') {
  const match = String(name).toLowerCase().match(/\.([a-z0-9]+)(?:[?#].*)?$/);
  return match ? match[1] : '';
}

export function isEbookName(name = '') {
  return EBOOK_EXTENSIONS.includes(extensionOf(name));
}

const MIME_EXTENSION = {
  'application/epub+zip': 'epub',
  'application/pdf': 'pdf',
  'text/plain': 'txt',
  'text/markdown': 'md',
  'text/html': 'html',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/x-mobipocket-ebook': 'mobi',
  'application/vnd.amazon.ebook': 'azw',
  'application/x-cbz': 'cbz',
  'application/vnd.comicbook+zip': 'cbz',
  'application/x-fictionbook+xml': 'fb2',
};

/** 文件名没有可识别后缀时，尝试从 MIME 补一个。 */
export function ensureEbookName(name, mime = '') {
  const clean = sanitizeName(name || '');
  if (clean && isEbookName(clean)) return clean;
  const ext = MIME_EXTENSION[String(mime || '').toLowerCase().split(';')[0].trim()];
  if (ext) return `${clean || '云端书籍'}.${ext}`;
  return clean || '云端书籍';
}

export function sanitizeName(name = '') {
  return String(name)
    .replace(/[\\/:*?"<>|\r\n\t]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);
}

/** 从链接 / 分享文案里解析出网盘类型、文件 id、提取码。 */
export function parseShareInput(input = '') {
  const text = String(input || '').trim();
  if (!text) return null;

  const quark = text.match(/https?:\/\/pan\.quark\.cn\/s\/([0-9a-zA-Z]+)/i);
  const baidu = text.match(/https?:\/\/pan\.baidu\.com\/s\/([\w-]+)/i);

  const pwdMatch =
    text.match(/(?:提取码|访问码|密码)\s*[:：]?\s*([0-9a-zA-Z]{4})/) ||
    text.match(/[?&]pwd=([0-9a-zA-Z]{4})/i);
  const pwd = pwdMatch ? pwdMatch[1] : '';

  if (quark) {
    return {
      provider: 'quark',
      id: quark[1],
      pwd,
      url: `https://pan.quark.cn/s/${quark[1]}`,
      pageUrl: `https://pan.quark.cn/s/${quark[1]}${pwd ? `?pwd=${encodeURIComponent(pwd)}` : ''}`,
    };
  }
  if (baidu) {
    return {
      provider: 'baidu',
      id: baidu[1],
      pwd,
      url: `https://pan.baidu.com/s/${baidu[1]}`,
      pageUrl: `https://pan.baidu.com/s/${baidu[1]}${pwd ? `?pwd=${encodeURIComponent(pwd)}` : ''}`,
    };
  }
  const direct = text.match(/^(https?:\/\/\S+)$/i);
  if (direct) {
    return {
      provider: 'direct',
      id: '',
      pwd: '',
      url: direct[1],
      pageUrl: direct[1],
    };
  }
  return null;
}

export function providerById(id) {
  return CLOUD_PROVIDERS.find((item) => item.id === id) || CLOUD_PROVIDERS[0];
}
