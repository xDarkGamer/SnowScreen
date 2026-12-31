import type { ImageMediaItem, PresetId, TextItem } from '../types/canvas';
import { createId } from './id';

export interface PresetMeta {
  id: PresetId;
  name: string;
  emoji: string;
  desc: string;
  swatch: string;
  enableSnowfall: boolean;
}

export interface BuiltPresetScene {
  presetId: PresetId;
  mediaItems: ImageMediaItem[];
  texts: TextItem[];
  enableSnowfall: boolean;
}

export const PRESET_CATALOG: PresetMeta[] = [
  {
    id: 'newyear',
    name: 'Yılbaşı Gecesi',
    emoji: '🎄',
    desc: 'Köşe çam ağaçları, ışık çelengi ve 2027 rozeti',
    swatch: 'linear-gradient(135deg, #0f5132 0%, #dc2626 55%, #facc15 100%)',
    enableSnowfall: true,
  },
  {
    id: 'winter',
    name: 'Kış Harikalar Diyarı',
    emoji: '❄️',
    desc: 'Buzlu köşe motifleri ve kar sınırı',
    swatch: 'linear-gradient(135deg, #e0f2fe 0%, #38bdf8 55%, #0369a1 100%)',
    enableSnowfall: true,
  },
  {
    id: 'cyber',
    name: 'Cyber Streamer HUD',
    emoji: '⚡',
    desc: 'Neon cyan & mor yayıncı köşe çerçeveleri',
    swatch: 'linear-gradient(135deg, #090714 0%, #a855f7 50%, #22d3ee 100%)',
    enableSnowfall: false,
  },
  {
    id: 'sakura',
    name: 'Sakura Baharı',
    emoji: '🌸',
    desc: 'Çapraz köşelerde kiraz çiçeği dalları',
    swatch: 'linear-gradient(135deg, #fdf2f8 0%, #f472b6 60%, #be185d 100%)',
    enableSnowfall: false,
  },
  {
    id: 'presentation',
    name: 'Sunum & Ders Stüdyosu',
    emoji: '🎓',
    desc: 'Minimal köşe kılavuzları ve düzenlenebilir başlık',
    swatch: 'linear-gradient(135deg, #1e293b 0%, #3b82f6 100%)',
    enableSnowfall: false,
  },
];

function svgToDataUrl(svg: string): string {
  const bytes = new TextEncoder().encode(svg.trim());
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return `data:image/svg+xml;base64,${btoa(binary)}`;
}

function makeMedia(
  presetId: PresetId,
  name: string,
  svg: string,
  x: number,
  y: number,
  width: number,
  height: number,
  opacity = 1,
): ImageMediaItem {
  return {
    id: createId(`preset_${presetId}`),
    kind: 'image',
    name,
    dataUrl: svgToDataUrl(svg),
    x: Math.round(x),
    y: Math.round(y),
    width: Math.max(24, Math.round(width)),
    height: Math.max(24, Math.round(height)),
    rotation: 0,
    scaleX: 1,
    scaleY: 1,
    opacity,
    bgRemoved: true,
    presetId,
  };
}

function christmasTreeSvg(mirror = false): string {
  const transform = mirror ? 'transform="translate(260,0) scale(-1,1)"' : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 260 360" width="260" height="360">
    <defs>
      <radialGradient id="starGlow" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#fef08a" stop-opacity="0.95"/>
        <stop offset="55%" stop-color="#facc15" stop-opacity="0.35"/>
        <stop offset="100%" stop-color="#facc15" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="pineA" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#15803d"/>
        <stop offset="100%" stop-color="#064e3b"/>
      </linearGradient>
      <linearGradient id="pineB" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#16a34a"/>
        <stop offset="100%" stop-color="#065f46"/>
      </linearGradient>
    </defs>
    <g ${transform}>
      <!-- Trunk -->
      <rect x="112" y="294" width="36" height="44" rx="5" fill="#78350f"/>
      <!-- Soft ground snow -->
      <ellipse cx="130" cy="342" rx="108" ry="14" fill="#e0f2fe" fill-opacity="0.85"/>
      <!-- Pine tiers -->
      <path d="M130 165 L28 300 Q130 322 232 300 Z" fill="url(#pineA)"/>
      <path d="M130 112 L46 238 Q130 258 214 238 Z" fill="url(#pineB)"/>
      <path d="M130 62 L66 176 Q130 192 194 176 Z" fill="url(#pineA)"/>
      <path d="M130 28 L88 118 Q130 130 172 118 Z" fill="url(#pineB)"/>
      <!-- Snow dusting -->
      <path d="M130 28 L99 95 Q116 86 130 96 Q146 84 161 95 Z" fill="#f8fafc" fill-opacity="0.88"/>
      <path d="M84 146 Q104 156 122 146 Q142 158 164 146 Q178 154 190 144 L176 124 Q130 138 88 124 Z" fill="#f0f9ff" fill-opacity="0.52"/>
      <!-- Warm fairy light garlands -->
      <path d="M90 116 Q130 142 170 114" fill="none" stroke="#fef08a" stroke-width="2.5" stroke-dasharray="1 10" stroke-linecap="round"/>
      <path d="M64 188 Q130 226 198 184" fill="none" stroke="#fde047" stroke-width="3" stroke-dasharray="1 12" stroke-linecap="round"/>
      <path d="M40 264 Q130 302 222 258" fill="none" stroke="#fef08a" stroke-width="3.2" stroke-dasharray="1 13" stroke-linecap="round"/>
      <!-- Colorful ornaments -->
      <circle cx="106" cy="144" r="7" fill="#ef4444"/><circle cx="104" cy="142" r="2" fill="#fecaca"/>
      <circle cx="152" cy="152" r="6.5" fill="#facc15"/><circle cx="150" cy="150" r="1.8" fill="#fef9c3"/>
      <circle cx="88" cy="212" r="8" fill="#38bdf8"/><circle cx="86" cy="210" r="2.2" fill="#e0f2fe"/>
      <circle cx="134" cy="206" r="7" fill="#a855f7"/><circle cx="132" cy="204" r="2" fill="#f3e8ff"/>
      <circle cx="176" cy="222" r="7.5" fill="#ef4444"/><circle cx="174" cy="220" r="2" fill="#fecaca"/>
      <circle cx="72" cy="276" r="8.5" fill="#facc15"/><circle cx="70" cy="274" r="2.2" fill="#fef9c3"/>
      <circle cx="122" cy="284" r="8" fill="#ec4899"/><circle cx="120" cy="282" r="2" fill="#fce7f3"/>
      <circle cx="182" cy="278" r="8.5" fill="#38bdf8"/><circle cx="180" cy="276" r="2.2" fill="#e0f2fe"/>
      <!-- Gifts -->
      <rect x="46" y="302" width="44" height="36" rx="5" fill="#dc2626"/>
      <rect x="64" y="302" width="8" height="36" fill="#facc15"/>
      <rect x="46" y="317" width="44" height="7" fill="#facc15"/>
      <rect x="166" y="308" width="48" height="30" rx="5" fill="#2563eb"/>
      <rect x="186" y="308" width="8" height="30" fill="#f8fafc"/>
      <rect x="166" y="320" width="48" height="6" fill="#f8fafc"/>
      <!-- Star topper -->
      <circle cx="130" cy="28" r="28" fill="url(#starGlow)"/>
      <polygon points="130,6 136,21 152,22 140,32 144,48 130,39 116,48 120,32 108,22 124,21" fill="#facc15" stroke="#fef9c3" stroke-width="1.5" stroke-linejoin="round"/>
    </g>
  </svg>`;
}

function topGarlandSvg(): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 760 110" width="760" height="110">
    <defs>
      <radialGradient id="gWarm" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#fef08a" stop-opacity="0.95"/>
        <stop offset="100%" stop-color="#f59e0b" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <!-- Draped pine swags -->
    <path d="M10 18 Q195 76 380 26 Q565 76 750 18" fill="none" stroke="#065f46" stroke-width="26" stroke-linecap="round"/>
    <path d="M10 18 Q195 74 380 24 Q565 74 750 18" fill="none" stroke="#15803d" stroke-width="16" stroke-linecap="round" stroke-dasharray="18 8"/>
    <path d="M10 18 Q195 76 380 26 Q565 76 750 18" fill="none" stroke="#f0f9ff" stroke-opacity="0.45" stroke-width="6" stroke-dasharray="10 26" stroke-linecap="round"/>
    <!-- Twinkling bulbs -->
    ${[
      [70, 38, '#ef4444'],
      [140, 50, '#facc15'],
      [215, 52, '#38bdf8'],
      [290, 42, '#f97316'],
      [380, 28, '#facc15'],
      [470, 42, '#ef4444'],
      [545, 52, '#a855f7'],
      [620, 50, '#facc15'],
      [690, 38, '#38bdf8'],
    ]
      .map(
        ([cx, cy, fill]) =>
          `<circle cx="${cx}" cy="${Number(cy) + 12}" r="14" fill="url(#gWarm)"/><circle cx="${cx}" cy="${Number(cy) + 12}" r="5.5" fill="${fill}" stroke="#ffffff" stroke-width="1"/>`,
      )
      .join('')}
    <!-- Center golden 2027 crest -->
    <g transform="translate(380, 74)">
      <rect x="-56" y="-17" width="112" height="34" rx="17" fill="#064e3b" fill-opacity="0.92" stroke="#facc15" stroke-width="2"/>
      <text x="0" y="6" text-anchor="middle" font-family="Segoe UI, Inter, sans-serif" font-size="18" font-weight="800" letter-spacing="3" fill="#fef08a">2027</text>
    </g>
  </svg>`;
}

function winterCornerSvg(flipX: boolean, flipY: boolean): string {
  const tx = flipX ? 180 : 0;
  const ty = flipY ? 180 : 0;
  const sx = flipX ? -1 : 1;
  const sy = flipY ? -1 : 1;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 180" width="180" height="180">
    <g transform="translate(${tx},${ty}) scale(${sx},${sy})">
      <path d="M8 140 L8 24 Q8 8 24 8 L140 8" fill="none" stroke="#bae6fd" stroke-width="3.5" stroke-linecap="round"/>
      <path d="M18 110 L18 32 Q18 18 32 18 L110 18" fill="none" stroke="#38bdf8" stroke-width="1.8" stroke-opacity="0.85" stroke-linecap="round"/>
      <!-- Crystal snowflake motif -->
      <g transform="translate(38,38)" stroke="#f0f9ff" stroke-width="2.4" stroke-linecap="round">
        <path d="M0 -22 L0 22 M-19 -11 L19 11 M19 -11 L-19 11"/>
        <circle cx="0" cy="0" r="4" fill="#38bdf8" stroke="#f0f9ff" stroke-width="1.5"/>
      </g>
      <circle cx="96" cy="14" r="3" fill="#e0f2fe"/>
      <circle cx="14" cy="96" r="3" fill="#e0f2fe"/>
      <circle cx="132" cy="8" r="2.2" fill="#7dd3fc"/>
      <circle cx="8" cy="132" r="2.2" fill="#7dd3fc"/>
    </g>
  </svg>`;
}

function winterIciclesSvg(): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 68" width="720" height="68">
    <defs>
      <linearGradient id="ice" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#f0f9ff" stop-opacity="0.95"/>
        <stop offset="100%" stop-color="#38bdf8" stop-opacity="0.45"/>
      </linearGradient>
    </defs>
    <path d="M0 0 L720 0 L720 14 Q690 22 678 52 Q664 16 635 16 Q618 20 610 42 Q598 14 560 15 Q540 24 532 58 Q518 14 480 14 Q455 20 448 38 Q434 12 395 14 Q370 28 360 62 Q348 14 310 14 Q282 18 274 44 Q260 14 222 14 Q198 20 190 54 Q176 14 140 15 Q116 18 108 38 Q94 12 58 14 Q36 22 28 48 Q16 16 0 12 Z" fill="url(#ice)"/>
  </svg>`;
}

function cyberCornerSvg(flipX: boolean, flipY: boolean): string {
  const tx = flipX ? 180 : 0;
  const ty = flipY ? 180 : 0;
  const sx = flipX ? -1 : 1;
  const sy = flipY ? -1 : 1;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 180" width="180" height="180">
    <defs>
      <linearGradient id="cy" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#22d3ee"/>
        <stop offset="100%" stop-color="#a855f7"/>
      </linearGradient>
    </defs>
    <g transform="translate(${tx},${ty}) scale(${sx},${sy})">
      <path d="M10 148 L10 30 L30 10 L148 10" fill="none" stroke="url(#cy)" stroke-width="4" stroke-linecap="square"/>
      <path d="M22 86 L22 36 L36 22 L86 22" fill="none" stroke="#22d3ee" stroke-width="1.6" stroke-opacity="0.75"/>
      <rect x="44" y="8" width="22" height="5" fill="#a855f7"/>
      <rect x="8" y="44" width="5" height="22" fill="#22d3ee"/>
      <circle cx="152" cy="10" r="3.5" fill="#22d3ee"/>
      <circle cx="10" cy="152" r="3.5" fill="#a855f7"/>
    </g>
  </svg>`;
}

function cyberTopBarSvg(): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 28" width="640" height="28">
    <defs>
      <linearGradient id="cbar" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stop-color="#22d3ee" stop-opacity="0"/>
        <stop offset="25%" stop-color="#22d3ee"/>
        <stop offset="50%" stop-color="#a855f7"/>
        <stop offset="75%" stop-color="#22d3ee"/>
        <stop offset="100%" stop-color="#22d3ee" stop-opacity="0"/>
      </linearGradient>
    </defs>
    <path d="M10 6 L180 6 L196 18 L444 18 L460 6 L630 6" fill="none" stroke="url(#cbar)" stroke-width="3.5" stroke-linecap="round"/>
    <circle cx="320" cy="18" r="4" fill="#22d3ee"/>
  </svg>`;
}

function sakuraBranchSvg(mirror = false): string {
  const transform = mirror ? 'transform="translate(320,260) scale(-1,-1)"' : '';
  const flower = (cx: number, cy: number, s = 1) =>
    `<g transform="translate(${cx},${cy}) scale(${s})">
      <circle cx="0" cy="-9" r="7" fill="#fbcfe8"/><circle cx="8.5" cy="-2.8" r="7" fill="#f9a8d4"/>
      <circle cx="5.3" cy="7.2" r="7" fill="#fbcfe8"/><circle cx="-5.3" cy="7.2" r="7" fill="#f9a8d4"/>
      <circle cx="-8.5" cy="-2.8" r="7" fill="#fbcfe8"/>
      <circle cx="0" cy="0" r="3.6" fill="#be185d"/>
    </g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 260" width="320" height="260">
    <g ${transform}>
      <path d="M-8 38 Q95 44 182 104 Q238 142 292 152" fill="none" stroke="#5b3a29" stroke-width="11" stroke-linecap="round"/>
      <path d="M98 62 Q128 118 148 188" fill="none" stroke="#5b3a29" stroke-width="6.5" stroke-linecap="round"/>
      <path d="M168 96 Q204 72 252 66" fill="none" stroke="#5b3a29" stroke-width="5.5" stroke-linecap="round"/>
      ${flower(48, 38, 1.05)}
      ${flower(112, 62, 1.15)}
      ${flower(154, 134, 0.9)}
      ${flower(192, 98, 1.2)}
      ${flower(238, 72, 0.85)}
      ${flower(264, 146, 1.0)}
      ${flower(138, 186, 0.8)}
      <ellipse cx="220" cy="196" rx="7" ry="4" fill="#f9a8d4" transform="rotate(-24 220 196)"/>
      <ellipse cx="86" cy="138" rx="6" ry="3.5" fill="#fbcfe8" transform="rotate(32 86 138)"/>
      <ellipse cx="288" cy="198" rx="5.5" ry="3" fill="#f472b6" transform="rotate(-12 288 198)"/>
    </g>
  </svg>`;
}

function presentationCornerSvg(flipX: boolean, flipY: boolean): string {
  const tx = flipX ? 120 : 0;
  const ty = flipY ? 120 : 0;
  const sx = flipX ? -1 : 1;
  const sy = flipY ? -1 : 1;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="120" height="120">
    <g transform="translate(${tx},${ty}) scale(${sx},${sy})">
      <path d="M10 92 L10 18 Q10 10 18 10 L92 10" fill="none" stroke="#3b82f6" stroke-width="3" stroke-opacity="0.72" stroke-linecap="round"/>
      <circle cx="10" cy="10" r="3" fill="#60a5fa"/>
    </g>
  </svg>`;
}

/**
 * Generates resolution-aware scene preset items positioned along viewport edges/corners
 * so the center workspace always remains clear for drawing and desktop apps.
 */
export function buildPresetScene(
  presetId: PresetId,
  viewportWidth: number,
  viewportHeight: number,
): BuiltPresetScene {
  const w = Math.max(640, viewportWidth);
  const h = Math.max(480, viewportHeight);
  const scale = Math.max(0.55, Math.min(2.2, Math.min(w / 1920, h / 1080)));
  const mediaItems: ImageMediaItem[] = [];
  const texts: TextItem[] = [];

  if (presetId === 'newyear') {
    const treeW = Math.min(Math.round(230 * scale), Math.round(w * 0.2));
    const treeH = Math.round(treeW * (360 / 260));
    // Leave room on the left edge for the floating toolbar (x = 14..68)
    const leftX = Math.min(Math.max(78, Math.round(82 * scale) + 12), Math.max(8, w - treeW - 8));
    const rightX = Math.max(8, w - treeW - 8);
    const bottomY = Math.max(8, h - treeH - 6);

    mediaItems.push(
      makeMedia(presetId, 'yilbasi-agaci-sol.svg', christmasTreeSvg(false), leftX, bottomY, treeW, treeH, 0.96),
      makeMedia(presetId, 'yilbasi-agaci-sag.svg', christmasTreeSvg(true), rightX, bottomY, treeW, treeH, 0.96),
    );

    const garlandW = Math.min(Math.round(620 * scale), Math.round(w * 0.56));
    const garlandH = Math.round(garlandW * (110 / 760));
    const garlandX = Math.max(
      76,
      Math.min(w - garlandW - 245, Math.round((w - garlandW) / 2)),
    );
    mediaItems.push(
      makeMedia(presetId, 'yilbasi-celenk.svg', topGarlandSvg(), garlandX, 0, garlandW, garlandH, 0.95),
    );

    return { presetId, mediaItems, texts, enableSnowfall: true };
  }

  if (presetId === 'winter') {
    const cornerSize = Math.min(Math.round(165 * scale), Math.round(Math.min(w, h) * 0.24));
    mediaItems.push(
      makeMedia(presetId, 'kis-sol-ust.svg', winterCornerSvg(false, false), 6, 6, cornerSize, cornerSize, 0.92),
      makeMedia(presetId, 'kis-sag-ust.svg', winterCornerSvg(true, false), w - cornerSize - 6, 6, cornerSize, cornerSize, 0.92),
      makeMedia(presetId, 'kis-sol-alt.svg', winterCornerSvg(false, true), 6, h - cornerSize - 6, cornerSize, cornerSize, 0.92),
      makeMedia(presetId, 'kis-sag-alt.svg', winterCornerSvg(true, true), w - cornerSize - 6, h - cornerSize - 6, cornerSize, cornerSize, 0.92),
    );
    const iceW = Math.min(Math.round(640 * scale), Math.round(w * 0.6));
    const iceH = Math.round(iceW * (68 / 720));
    const iceX = Math.max(76, Math.min(w - iceW - 230, Math.round((w - iceW) / 2)));
    mediaItems.push(makeMedia(presetId, 'kis-buz-sarkitlari.svg', winterIciclesSvg(), iceX, 0, iceW, iceH, 0.85));

    return { presetId, mediaItems, texts, enableSnowfall: true };
  }

  if (presetId === 'cyber') {
    const cornerSize = Math.min(Math.round(160 * scale), Math.round(Math.min(w, h) * 0.24));
    mediaItems.push(
      makeMedia(presetId, 'cyber-sol-ust.svg', cyberCornerSvg(false, false), 8, 8, cornerSize, cornerSize, 0.95),
      makeMedia(presetId, 'cyber-sag-ust.svg', cyberCornerSvg(true, false), w - cornerSize - 8, 8, cornerSize, cornerSize, 0.95),
      makeMedia(presetId, 'cyber-sol-alt.svg', cyberCornerSvg(false, true), 8, h - cornerSize - 8, cornerSize, cornerSize, 0.95),
      makeMedia(presetId, 'cyber-sag-alt.svg', cyberCornerSvg(true, true), w - cornerSize - 8, h - cornerSize - 8, cornerSize, cornerSize, 0.95),
    );
    const barW = Math.min(Math.round(560 * scale), Math.round(w * 0.52));
    const barH = Math.max(16, Math.round(barW * (28 / 640)));
    const barX = Math.max(76, Math.min(w - barW - 230, Math.round((w - barW) / 2)));
    mediaItems.push(makeMedia(presetId, 'cyber-ust-bar.svg', cyberTopBarSvg(), barX, 4, barW, barH, 0.9));

    return { presetId, mediaItems, texts, enableSnowfall: false };
  }

  if (presetId === 'sakura') {
    const branchW = Math.min(Math.round(300 * scale), Math.round(w * 0.28));
    const branchH = Math.round(branchW * (260 / 320));
    mediaItems.push(
      makeMedia(presetId, 'sakura-sol-ust.svg', sakuraBranchSvg(false), 0, 0, branchW, branchH, 0.94),
      makeMedia(
        presetId,
        'sakura-sag-alt.svg',
        sakuraBranchSvg(true),
        w - branchW,
        h - branchH,
        branchW,
        branchH,
        0.94,
      ),
    );

    return { presetId, mediaItems, texts, enableSnowfall: false };
  }

  // presentation
  const cornerSize = Math.min(Math.round(110 * scale), Math.round(Math.min(w, h) * 0.16));
  mediaItems.push(
    makeMedia(presetId, 'sunum-sol-ust.svg', presentationCornerSvg(false, false), 10, 10, cornerSize, cornerSize, 0.85),
    makeMedia(presetId, 'sunum-sag-ust.svg', presentationCornerSvg(true, false), w - cornerSize - 10, 10, cornerSize, cornerSize, 0.85),
    makeMedia(presetId, 'sunum-sol-alt.svg', presentationCornerSvg(false, true), 10, h - cornerSize - 10, cornerSize, cornerSize, 0.85),
    makeMedia(presetId, 'sunum-sag-alt.svg', presentationCornerSvg(true, true), w - cornerSize - 10, h - cornerSize - 10, cornerSize, cornerSize, 0.85),
  );
  const fontSize = Math.max(20, Math.round(28 * scale));
  texts.push({
    id: createId(`preset_${presetId}_txt`),
    text: 'Ders & Sunum Notları',
    x: Math.max(80, Math.round(w / 2 - fontSize * 5.2)),
    y: Math.max(16, Math.round(22 * scale)),
    fontSize,
    color: '#0284c7',
    rotation: 0,
    scaleX: 1,
    scaleY: 1,
    opacity: 0.95,
    presetId,
  });

  return { presetId, mediaItems, texts, enableSnowfall: false };
}
