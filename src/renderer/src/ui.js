// Static visual assets shared across screens: brand mark, layout glyphs, hero illustration.
import { iconSvg } from './icons.js';

let markSeq = 0;

export function brandMark(size = 28) {
  const n = ++markSeq;
  // Woven "W" mark: warm thread on the left, cool thread on the right, overlapping at the centre.
  return `<svg class="brand-mark-svg" width="${size}" height="${size}" viewBox="16 16 480 480" aria-hidden="true">
    <defs>
      <linearGradient id="bm-bg-${n}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#342A21"/><stop offset=".52" stop-color="#1E1915"/><stop offset="1" stop-color="#110E0C"/></linearGradient>
      <radialGradient id="bm-glow-${n}" cx=".24" cy=".14" r=".85"><stop offset="0" stop-color="#FFD9A8" stop-opacity=".26"/><stop offset="1" stop-color="#FFD9A8" stop-opacity="0"/></radialGradient>
      <linearGradient id="bm-warm-${n}" x1="100" y1="160" x2="262" y2="346" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#FFA664"/><stop offset=".55" stop-color="#FF7C4E"/><stop offset="1" stop-color="#EE5A3F"/></linearGradient>
      <linearGradient id="bm-cool-${n}" x1="412" y1="160" x2="250" y2="346" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#93DCFF"/><stop offset=".55" stop-color="#55CBC3"/><stop offset="1" stop-color="#2FAFA6"/></linearGradient>
    </defs>
    <rect x="16" y="16" width="480" height="480" rx="118" fill="url(#bm-bg-${n})"/>
    <rect x="16" y="16" width="480" height="480" rx="118" fill="url(#bm-glow-${n})"/>
    <g fill="none" stroke-linecap="round" stroke-linejoin="round">
      <path d="M124 168 L190 342 L256 200" stroke="url(#bm-warm-${n})" stroke-width="48"/>
      <path d="M388 168 L322 342 L256 200" stroke="url(#bm-cool-${n})" stroke-width="48"/>
    </g>
  </svg>`;
}

const GLYPHS = {
  mindmap: `<rect x="19" y="12" width="11" height="8" rx="2.6"/><path d="M30 16 C35 16 34 6 38 6 M19 16 C14 16 15 26 11 26 M30 16 C35 16 36 26 39 26" fill="none" stroke="currentColor" stroke-opacity=".45" stroke-width="1.4"/><rect x="38" y="3.5" width="8" height="5" rx="1.6"/><rect x="2" y="23.5" width="9" height="5" rx="1.6"/><rect x="39" y="23.5" width="8" height="5" rx="1.6"/>`,
  'logic-right': `<rect x="4" y="12" width="12" height="8" rx="2.6"/><path d="M16 16 C22 16 24 5 30 5 M16 16 H30 M16 16 C22 16 24 27 30 27" fill="none" stroke="currentColor" stroke-opacity=".45" stroke-width="1.4"/><rect x="30" y="2.5" width="15" height="5" rx="1.6"/><rect x="30" y="13.5" width="13" height="5" rx="1.6"/><rect x="30" y="24.5" width="15" height="5" rx="1.6"/>`,
  'logic-left': `<rect x="32" y="12" width="12" height="8" rx="2.6"/><path d="M32 16 C26 16 24 5 18 5 M32 16 H18 M32 16 C26 16 24 27 18 27" fill="none" stroke="currentColor" stroke-opacity=".45" stroke-width="1.4"/><rect x="3" y="2.5" width="15" height="5" rx="1.6"/><rect x="5" y="13.5" width="13" height="5" rx="1.6"/><rect x="3" y="24.5" width="15" height="5" rx="1.6"/>`,
  'org-down': `<rect x="17" y="3" width="14" height="6" rx="2"/><path d="M24 9 V14 M8 14 H40 M8 14 V20 M24 14 V20 M40 14 V20" fill="none" stroke="currentColor" stroke-opacity=".45" stroke-width="1.4"/><rect x="3.5" y="20" width="9" height="6" rx="1.8"/><rect x="19.5" y="20" width="9" height="6" rx="1.8"/><rect x="35.5" y="20" width="9" height="6" rx="1.8"/>`,
  'org-up': `<rect x="17" y="23" width="14" height="6" rx="2"/><path d="M24 23 V18 M8 18 H40 M8 18 V12 M24 18 V12 M40 18 V12" fill="none" stroke="currentColor" stroke-opacity=".45" stroke-width="1.4"/><rect x="3.5" y="6" width="9" height="6" rx="1.8"/><rect x="19.5" y="6" width="9" height="6" rx="1.8"/><rect x="35.5" y="6" width="9" height="6" rx="1.8"/>`,
  tree: `<rect x="18" y="3" width="12" height="6" rx="2"/><path d="M24 9 C24 17 9 14 9 22 M24 9 V22 M24 9 C24 17 39 14 39 22" fill="none" stroke="currentColor" stroke-opacity=".45" stroke-width="1.4"/><rect x="4" y="22" width="10" height="6" rx="1.8"/><rect x="19" y="22" width="10" height="6" rx="1.8"/><rect x="34" y="22" width="10" height="6" rx="1.8"/>`,
  timeline: `<path d="M4 16 H44" fill="none" stroke="currentColor" stroke-opacity=".5" stroke-width="1.6" stroke-linecap="round"/><rect x="2" y="11" width="10" height="10" rx="3"/><circle cx="20" cy="16" r="2.2"/><circle cx="31" cy="16" r="2.2"/><circle cx="41" cy="16" r="2.2"/><rect x="15" y="4" width="11" height="6" rx="1.8"/><rect x="26" y="22" width="11" height="6" rx="1.8"/><rect x="36" y="4" width="9" height="6" rx="1.8"/>`,
  fishbone: `<path d="M4 16 H40" fill="none" stroke="currentColor" stroke-opacity=".55" stroke-width="1.7" stroke-linecap="round"/><rect x="39" y="10.5" width="7.5" height="11" rx="3"/><path d="M31 16 L23 6 M21 16 L14 26 M13 16 L6 6" fill="none" stroke="currentColor" stroke-opacity=".45" stroke-width="1.4" stroke-linecap="round"/><circle cx="23" cy="6" r="2"/><circle cx="14" cy="26" r="2"/><circle cx="6" cy="6" r="2"/>`,
  brace: `<rect x="2.5" y="12" width="10" height="8" rx="2.6"/><path d="M15 16 Q21 16 21 11 L21 7 Q21 4 25 4 M15 16 Q21 16 21 21 L21 25 Q21 28 25 28" fill="none" stroke="currentColor" stroke-opacity=".5" stroke-width="1.5" stroke-linecap="round"/><rect x="27" y="2" width="17" height="4.6" rx="1.6"/><rect x="27" y="13.7" width="14" height="4.6" rx="1.6"/><rect x="27" y="25.4" width="17" height="4.6" rx="1.6"/>`,
  radial: `<circle cx="24" cy="16" r="5"/><path d="M24 11 V6 M29 16 H40 M24 21 V27 M19 16 H7 M27.5 12.5 L35 8 M20.5 19.5 L13 24" fill="none" stroke="currentColor" stroke-opacity=".45" stroke-width="1.4" stroke-linecap="round"/><circle cx="24" cy="4.5" r="2.2"/><circle cx="42" cy="16" r="2.2"/><circle cx="24" cy="28.5" r="2.2"/><circle cx="5.5" cy="16" r="2.2"/><circle cx="36" cy="7" r="2"/><circle cx="12" cy="25" r="2"/>`,
};

export function layoutGlyph(id, cls = '') {
  return `<svg class="layout-glyph ${cls}" viewBox="0 0 48 32" width="48" height="32" fill="currentColor" aria-hidden="true">${GLYPHS[id] || GLYPHS.mindmap}</svg>`;
}

export function heroArt() {
  return `<svg class="hero-art-svg" viewBox="0 0 470 250" aria-hidden="true">
    <defs>
      <filter id="hero-shadow" x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx="0" dy="14" stdDeviation="14" flood-color="#3b2a1a" flood-opacity="0.16"/></filter>
      <filter id="hero-shadow-sm" x="-30%" y="-30%" width="160%" height="170%"><feDropShadow dx="0" dy="6" stdDeviation="7" flood-color="#2a1c10" flood-opacity="0.24"/></filter>
    </defs>
    <circle class="ha-blob ha-blob-1" cx="356" cy="72" r="98" fill="#EADCC8" opacity=".62"/>
    <circle class="ha-blob ha-blob-2" cx="72" cy="212" r="62" fill="#DCE7E0" opacity=".68"/>
    <circle class="ha-blob ha-blob-3" cx="420" cy="210" r="34" fill="#F4D8CC" opacity=".7"/>
    <g transform="rotate(-4 230 128)">
      <rect x="40" y="42" width="366" height="176" rx="20" fill="#FFFCF6" stroke="#E9E0D2" filter="url(#hero-shadow)"/>
      <circle cx="64" cy="64" r="3.6" fill="#E0704A"/><circle cx="77" cy="64" r="3.6" fill="#EAB55E"/><circle cx="90" cy="64" r="3.6" fill="#6BBDB1"/>
      <rect x="62" y="82" width="44" height="5" rx="2.5" fill="#E7DFD2"/>
      <g font-family="Manrope, 'Microsoft YaHei UI', sans-serif" font-weight="700" font-size="12.5">
        <path d="M250 118 C286 118 276 90 306 90 M250 134 C286 134 278 164 306 164 M166 118 C130 118 140 90 110 90 M166 134 C130 134 140 164 110 164" fill="none" stroke="#C9BFB0" stroke-width="2.2" stroke-linecap="round"/>
        <rect x="160" y="108" width="96" height="38" rx="19" fill="#27221C"/>
        <text x="208" y="132" text-anchor="middle" fill="#FBF5EA">核心想法</text>
        <rect x="304" y="76" width="72" height="28" rx="14" fill="#FBEAE3" stroke="#EDC7B8" stroke-width="1.2"/>
        <text x="340" y="94.5" text-anchor="middle" fill="#9B3D26">目标</text>
        <rect x="304" y="148" width="82" height="28" rx="14" fill="#E4F0ED" stroke="#B9D9D2" stroke-width="1.2"/>
        <text x="345" y="166.5" text-anchor="middle" fill="#22665F">里程碑</text>
        <rect x="52" y="76" width="74" height="28" rx="14" fill="#FAF0DB" stroke="#E8D2A0" stroke-width="1.2"/>
        <text x="89" y="94.5" text-anchor="middle" fill="#86611C">资源</text>
        <rect x="52" y="148" width="80" height="28" rx="14" fill="#E7EDF7" stroke="#BCCEE6" stroke-width="1.2"/>
        <text x="92" y="166.5" text-anchor="middle" fill="#3B5A86">风险</text>
      </g>
    </g>
    <g transform="rotate(5 384 170)">
      <rect x="346" y="148" width="96" height="58" rx="14" fill="#26221D" filter="url(#hero-shadow-sm)"/>
      <circle cx="368" cy="168" r="5" fill="#F0714A"/><circle cx="384" cy="168" r="5" fill="#F2C078"/><circle cx="400" cy="168" r="5" fill="#5BB8AC"/>
      <rect x="360" y="184" width="54" height="5" rx="2.5" fill="#FFFFFF" opacity=".34"/>
      <rect x="360" y="193" width="34" height="4" rx="2" fill="#FFFFFF" opacity=".2"/>
    </g>
    <g transform="rotate(-3 104 36)">
      <rect x="44" y="18" width="112" height="34" rx="17" fill="#FFFFFF" stroke="#E8DFD2" filter="url(#hero-shadow-sm)"/>
      <circle cx="64" cy="35" r="6" fill="#E0704A" opacity=".9"/>
      <text x="78" y="39.5" font-family="Manrope, 'Microsoft YaHei UI', sans-serif" font-size="12" font-weight="700" fill="#2C2620">灵感 · 结构</text>
    </g>
    <path d="M56 118 C36 104 24 88 22 66" fill="none" stroke="#D9C7A8" stroke-width="1.6" stroke-dasharray="3 5" stroke-linecap="round"/>
    <circle cx="22" cy="64" r="4" fill="#E0704A"/>
  </svg>`;
}
