export const THEMES = [
  {
    id: 'paper',
    name: '宣纸',
    swatch: '#FAF7EF',
    bg: '#E9E5DC',
    sheet: '#FCFAF5',
    text: '#2D2A24',
    muted: '#8B8375',
    faint: '#B8B0A2',
    line: 'rgba(74, 63, 45, 0.12)',
    glass: 'rgba(252, 250, 245, 0.78)',
    accent: '#A5653F',
    shadow: 'rgba(82, 68, 48, 0.18)',
  },
  {
    id: 'sepia',
    name: '暖棕',
    swatch: '#F3E4C8',
    bg: '#DCCBAE',
    sheet: '#F6E8CF',
    text: '#4A3826',
    muted: '#8E7558',
    faint: '#B9A181',
    line: 'rgba(93, 67, 37, 0.14)',
    glass: 'rgba(246, 232, 207, 0.8)',
    accent: '#9A5D2F',
    shadow: 'rgba(89, 62, 32, 0.2)',
  },
  {
    id: 'sage',
    name: '青苔',
    swatch: '#EAF1E6',
    bg: '#D6E0D3',
    sheet: '#EFF5EC',
    text: '#2C3A30',
    muted: '#6E816F',
    faint: '#9EAF9F',
    line: 'rgba(48, 72, 54, 0.12)',
    glass: 'rgba(239, 245, 236, 0.8)',
    accent: '#4F7358',
    shadow: 'rgba(40, 61, 44, 0.16)',
  },
  {
    id: 'dusk',
    name: '暮紫',
    swatch: '#EEEAF5',
    bg: '#D9D4E4',
    sheet: '#F2EFF7',
    text: '#312E44',
    muted: '#79738E',
    faint: '#A9A2BB',
    line: 'rgba(61, 53, 91, 0.12)',
    glass: 'rgba(242, 239, 247, 0.8)',
    accent: '#6C5C93',
    shadow: 'rgba(49, 42, 74, 0.18)',
  },
  {
    id: 'night',
    name: '深夜',
    swatch: '#17181D',
    bg: '#0C0D10',
    sheet: '#15161B',
    text: '#C9C6BE',
    muted: '#7F7D77',
    faint: '#5A5954',
    line: 'rgba(255, 255, 255, 0.08)',
    glass: 'rgba(21, 22, 27, 0.82)',
    accent: '#C8A96B',
    shadow: 'rgba(0, 0, 0, 0.55)',
  },
];

export const FONTS = [
  {
    id: 'serif',
    name: '宋体',
    sample: '春江花月夜',
    stack: '"Songti SC", "STSong", "SimSun", "Noto Serif CJK SC", serif',
  },
  {
    id: 'kaiti',
    name: '楷体',
    sample: '山色有无中',
    stack: '"Kaiti SC", "STKaiti", "KaiTi", "Noto Serif CJK SC", serif',
  },
  {
    id: 'hei',
    name: '黑体',
    sample: '万物静默如谜',
    stack: '"PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif',
  },
  {
    id: 'fangsong',
    name: '仿宋',
    sample: '一蓑烟雨任平生',
    stack: '"FangSong", "STFangsong", "FangSong_GB2312", serif',
  },
  {
    id: 'georgia',
    name: '西文',
    sample: 'The quiet hour',
    stack: 'Georgia, "Times New Roman", "Songti SC", serif',
  },
];

export const DEFAULT_SETTINGS = {
  theme: 'paper',
  font: 'serif',
  fontSize: 19,
  lineHeight: 1.9,
  letterSpacing: 0.2,
  margin: 66,
  paragraphSpacing: 1.15,
  align: 'justify',
  mode: 'paged',
  columns: 1,
};

const KEY = 'yejian.settings.v1';

export function loadSettings() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw);
    return { ...DEFAULT_SETTINGS, ...parsed };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    /* storage may be unavailable */
  }
}

export function themeById(id) {
  return THEMES.find((theme) => theme.id === id) || THEMES[0];
}

export function fontById(id) {
  return FONTS.find((font) => font.id === id) || FONTS[0];
}
