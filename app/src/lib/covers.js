const PALETTES = {
  dune: {
    from: '#E6B58D',
    to: '#8E5844',
    ink: '#FFF9ED',
    accent: '#452E25',
    soft: 'rgba(255, 249, 237, 0.24)',
    motif: 'mountain',
  },
  midnight: {
    from: '#263653',
    to: '#070B16',
    ink: '#F1E6CC',
    accent: '#C6A76B',
    soft: 'rgba(198, 167, 107, 0.2)',
    motif: 'moon',
  },
  sage: {
    from: '#B9C7AE',
    to: '#4F6752',
    ink: '#F7F7EB',
    accent: '#E2E6CC',
    soft: 'rgba(247, 247, 235, 0.18)',
    motif: 'leaf',
  },
  vermilion: {
    from: '#F0E5D1',
    to: '#D2A780',
    ink: '#552A20',
    accent: '#A6382A',
    soft: 'rgba(85, 42, 32, 0.12)',
    motif: 'letter',
  },
  deco: {
    from: '#182B49',
    to: '#07101E',
    ink: '#EAD9B2',
    accent: '#C8A55B',
    soft: 'rgba(200, 165, 91, 0.18)',
    motif: 'deco',
  },
  ink: {
    from: '#F1EEE5',
    to: '#D8D1C2',
    ink: '#25221C',
    accent: '#8B3026',
    soft: 'rgba(37, 34, 28, 0.08)',
    motif: 'ink',
  },
  clay: {
    from: '#D8C2A8',
    to: '#A26D52',
    ink: '#FFF6E9',
    accent: '#5B3327',
    soft: 'rgba(255, 246, 233, 0.2)',
    motif: 'wave',
  },
  slate: {
    from: '#C9D3D2',
    to: '#5D7477',
    ink: '#F5F1E7',
    accent: '#263C3F',
    soft: 'rgba(245, 241, 231, 0.2)',
    motif: 'mountain',
  },
};

function hashString(value) {
  let hash = 0;
  for (let i = 0; i < value.length; i += 1) {
    hash = (hash * 31 + value.charCodeAt(i)) >>> 0;
  }
  return hash;
}

function escapeXml(value = '') {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function wrapTitle(title, isCjk) {
  const clean = String(title || '未命名').replace(/[《》]/g, '').trim();
  if (isCjk) {
    const chars = Array.from(clean);
    const perLine = chars.length <= 5 ? 4 : chars.length <= 8 ? 4 : 5;
    const lines = [];
    for (let i = 0; i < chars.length; i += perLine) {
      lines.push(chars.slice(i, i + perLine).join(''));
    }
    return lines.slice(0, 3);
  }
  const words = clean.split(/\s+/).filter(Boolean);
  const lines = [];
  let current = '';
  for (const word of words) {
    if ((current + ' ' + word).trim().length > 14 && current) {
      lines.push(current);
      current = word;
    } else {
      current = `${current} ${word}`.trim();
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, 4);
}

function motifMarkup(motif, palette, uid) {
  const { ink, accent, soft } = palette;
  switch (motif) {
    case 'mountain':
      return `
        <g opacity="0.92">
          <path d="M-20 710 L150 500 L255 620 L360 470 L620 720 L620 920 L-20 920 Z" fill="${accent}" opacity="0.24"/>
          <path d="M-20 770 L125 610 L238 700 L338 580 L620 790 L620 920 L-20 920 Z" fill="${accent}" opacity="0.42"/>
          <path d="M-20 835 L150 705 L290 785 L430 680 L620 820 L620 920 L-20 920 Z" fill="${accent}" opacity="0.68"/>
          <path d="M168 500 L190 540 M348 470 L372 516" stroke="${ink}" stroke-width="1.5" opacity="0.35"/>
          <circle cx="444" cy="260" r="86" fill="${ink}" opacity="0.16"/>
        </g>`;
    case 'moon':
      return `
        <g>
          <circle cx="423" cy="270" r="132" fill="url(#moon-${uid})"/>
          <circle cx="423" cy="270" r="132" fill="none" stroke="${accent}" stroke-width="0.8" opacity="0.5"/>
          <circle cx="470" cy="238" r="108" fill="${palette.to}" opacity="0.86"/>
          <circle cx="130" cy="196" r="2" fill="${ink}" opacity="0.6"/>
          <circle cx="190" cy="315" r="1.4" fill="${ink}" opacity="0.5"/>
          <circle cx="330" cy="170" r="1.2" fill="${ink}" opacity="0.45"/>
          <path d="M60 680 C180 640 260 700 360 660 S520 620 620 670" stroke="${ink}" stroke-width="1" fill="none" opacity="0.2"/>
          <path d="M60 712 C180 672 260 732 360 692 S520 652 620 702" stroke="${ink}" stroke-width="1" fill="none" opacity="0.14"/>
        </g>`;
    case 'leaf':
      return `
        <g opacity="0.85" transform="translate(430 610) rotate(-24)">
          <path d="M0 0 C110 -44 210 -8 252 96 C150 148 54 112 0 0 Z" fill="${ink}" opacity="0.14"/>
          <path d="M0 0 C86 4 166 48 236 112" stroke="${ink}" stroke-width="1.4" fill="none" opacity="0.5"/>
          <path d="M62 22 C64 64 60 96 48 126 M122 42 C124 84 120 114 108 146 M180 70 C182 104 176 128 166 152" stroke="${ink}" stroke-width="0.9" fill="none" opacity="0.33"/>
        </g>
        <g opacity="0.6" transform="translate(110 760) rotate(16)">
          <path d="M0 0 C80 -26 154 2 188 82 C108 116 38 84 0 0 Z" fill="${ink}" opacity="0.1"/>
          <path d="M0 0 C62 2 122 34 176 92" stroke="${ink}" stroke-width="1.2" fill="none" opacity="0.36"/>
        </g>
        <circle cx="470" cy="230" r="5" fill="${accent}" opacity="0.7"/>`;
    case 'letter':
      return `
        <g transform="translate(64 604)">
          <rect x="0" y="0" width="472" height="214" rx="4" fill="${ink}" opacity="0.1"/>
          <rect x="0.5" y="0.5" width="471" height="213" rx="4" fill="none" stroke="${accent}" stroke-width="1" opacity="0.28"/>
          <path d="M0 0 L236 128 L472 0" fill="none" stroke="${accent}" stroke-width="1.2" opacity="0.35"/>
          <path d="M38 58 L386 58 M38 86 L320 86 M38 114 L354 114" stroke="${ink}" stroke-width="1" opacity="0.2"/>
          <circle cx="404" cy="160" r="28" fill="none" stroke="${accent}" stroke-width="1.2" opacity="0.5"/>
          <circle cx="404" cy="160" r="23" fill="${accent}" opacity="0.12"/>
        </g>`;
    case 'deco':
      return `
        <g stroke="${accent}" fill="none">
          <rect x="42" y="42" width="516" height="816" stroke-width="1" opacity="0.36"/>
          <rect x="54" y="54" width="492" height="792" stroke-width="0.6" opacity="0.2"/>
          <path d="M300 120 L300 250 M300 120 L262 158 M300 120 L338 158" stroke-width="1.4" opacity="0.7"/>
          <path d="M80 760 L520 760" stroke-width="0.8" opacity="0.35"/>
          <path d="M300 790 L320 822 L300 854 L280 822 Z" stroke-width="1" opacity="0.6"/>
          <path d="M96 690 L504 690 M120 714 L480 714" stroke-width="0.7" opacity="0.25"/>
        </g>
        <g opacity="0.3">
          <circle cx="300" cy="400" r="196" fill="none" stroke="${accent}" stroke-width="0.7"/>
          <circle cx="300" cy="400" r="168" fill="none" stroke="${accent}" stroke-width="0.5"/>
        </g>`;
    case 'wave':
      return `
        <g fill="none" stroke="${ink}" opacity="0.5">
          <path d="M-20 690 C80 620 150 760 250 690 S420 620 620 700" stroke-width="1.2"/>
          <path d="M-20 726 C80 656 150 796 250 726 S420 656 620 736" stroke-width="1" opacity="0.65"/>
          <path d="M-20 762 C80 692 150 832 250 762 S420 692 620 772" stroke-width="0.9" opacity="0.45"/>
          <path d="M-20 798 C80 728 150 868 250 798 S420 728 620 808" stroke-width="0.8" opacity="0.3"/>
        </g>
        <circle cx="430" cy="250" r="58" fill="none" stroke="${ink}" stroke-width="1" opacity="0.4"/>`;
    case 'ink':
    default:
      return `
        <g opacity="0.9">
          <circle cx="430" cy="660" r="178" fill="${accent}" opacity="0.9"/>
          <circle cx="430" cy="660" r="178" fill="none" stroke="${ink}" stroke-width="2" opacity="0.2"/>
          <path d="M290 640 C340 580 440 560 520 618 C586 668 560 752 474 780 C382 810 300 750 302 686" fill="${ink}" opacity="0.06"/>
          <path d="M70 760 C180 730 270 770 340 730" stroke="${accent}" stroke-width="8" fill="none" stroke-linecap="round" opacity="0.32"/>
          <circle cx="148" cy="230" r="4" fill="${accent}" opacity="0.4"/>
          <circle cx="180" cy="262" r="1.8" fill="${accent}" opacity="0.3"/>
        </g>`;
  }
}

/**
 * Draws an editorial, print-inspired cover entirely in SVG.
 */
export function createCover({
  title = '未命名',
  author = '佚名',
  palette = 'dune',
  kicker = 'YEJIAN LIBRARY',
  format = '',
} = {}) {
  const chosen =
    typeof palette === 'object' ? { ...PALETTES.dune, ...palette } : PALETTES[palette] || PALETTES.dune;
  const uid = hashString(`${title}${author}${palette}`).toString(36);
  const isCjk = /[\u4e00-\u9fa5]/.test(title);
  const lines = wrapTitle(title, isCjk);
  const fontSize = isCjk ? (lines.length >= 3 ? 62 : 74) : lines.length > 2 ? 44 : 54;
  const lineHeight = fontSize * 1.2;
  const titleBlockHeight = lines.length * lineHeight;
  const startY = 470 - titleBlockHeight / 2 + fontSize * 0.82;

  const titleMarkup = lines
    .map(
      (line, index) =>
        `<tspan x="66" y="${startY + index * lineHeight}">${escapeXml(line)}</tspan>`,
    )
    .join('');

  const authorText = escapeXml(String(author || '佚名').slice(0, 24));
  const kickerText = escapeXml(kicker).toUpperCase();

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="900" viewBox="0 0 600 900">
    <defs>
      <linearGradient id="bg-${uid}" x1="0" y1="0" x2="0.9" y2="1">
        <stop offset="0" stop-color="${chosen.from}"/>
        <stop offset="1" stop-color="${chosen.to}"/>
      </linearGradient>
      <linearGradient id="shine-${uid}" x1="0" y1="0" x2="1" y2="0.4">
        <stop offset="0" stop-color="#ffffff" stop-opacity="0.22"/>
        <stop offset="0.28" stop-color="#ffffff" stop-opacity="0.03"/>
        <stop offset="0.7" stop-color="#000000" stop-opacity="0.05"/>
        <stop offset="1" stop-color="#000000" stop-opacity="0.24"/>
      </linearGradient>
      <radialGradient id="moon-${uid}" cx="0.4" cy="0.35" r="0.7">
        <stop offset="0" stop-color="${chosen.ink}" stop-opacity="0.92"/>
        <stop offset="1" stop-color="${chosen.ink}" stop-opacity="0.58"/>
      </radialGradient>
      <filter id="grain-${uid}" x="-20%" y="-20%" width="140%" height="140%">
        <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="3" stitchTiles="stitch"/>
        <feColorMatrix type="saturate" values="0"/>
      </filter>
    </defs>
    <rect width="600" height="900" fill="url(#bg-${uid})"/>
    ${motifMarkup(chosen.motif, chosen, uid)}
    <rect width="600" height="900" filter="url(#grain-${uid})" opacity="0.055"/>
    <rect width="600" height="900" fill="url(#shine-${uid})"/>
    <g fill="${chosen.ink}">
      <text x="66" y="92" font-size="11.5" font-family="Helvetica Neue, Arial, sans-serif" letter-spacing="3.4" opacity="0.72">${kickerText}</text>
      <path d="M66 122 L114 122" stroke="${chosen.ink}" stroke-width="1" opacity="0.45"/>
      <text x="66" y="${490 + titleBlockHeight / 2 + 46}" font-size="13" font-family="Georgia, Songti SC, serif" letter-spacing="2.4" opacity="0.68">${escapeXml((format || 'READING EDITION').toUpperCase())}</text>
      <text x="66" y="824" font-size="21" font-family="Georgia, Songti SC, serif" letter-spacing="1.4" opacity="0.92">${authorText}</text>
      <text x="66" y="856" font-size="10" font-family="Helvetica Neue, Arial, sans-serif" letter-spacing="2.8" opacity="0.48">叶 间 文 库</text>
    </g>
    <text x="66" y="${startY}" font-size="${fontSize}" font-weight="600" font-family="${
      isCjk ? 'Songti SC, STSong, SimSun, serif' : 'Georgia, Times New Roman, serif'
    }" fill="${chosen.ink}" letter-spacing="${isCjk ? 4 : 0.5}">${titleMarkup}</text>
    <rect x="16" y="16" width="568" height="868" fill="none" stroke="${chosen.ink}" stroke-width="0.8" opacity="0.15"/>
    <rect x="0" y="0" width="10" height="900" fill="#000" opacity="0.12"/>
  </svg>`;

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export const COVER_PALETTES = Object.keys(PALETTES);

export function coverForBook(book) {
  if (book?.cover) return book.cover;
  const key = hashString(book?.title || book?.id || 'book') % COVER_PALETTES.length;
  return createCover({
    title: book?.title || '未命名',
    author: book?.author || '佚名',
    palette: COVER_PALETTES[key],
    format: book?.format || '',
  });
}
