/**
 * Generates clean, brand-consistent SVG product illustrations for the seed catalogue.
 * These are placeholders for real product photography, which should be uploaded through
 * the admin dashboard (Products → Images) before launch.
 */

export type Shape =
  | 'tall-bottle'
  | 'gallon'
  | 'flask'
  | 'slim-flask'
  | 'sports'
  | 'straw-bottle'
  | 'glass-can'
  | 'glass-tumbler'
  | 'glass-handle'
  | 'acrylic'
  | 'studded'
  | 'big-tumbler'
  | 'travel'
  | 'coffee-tumbler'
  | 'straws'
  | 'brush'
  | 'sleeve'
  | 'strap';

const BACKGROUNDS = ['#F3ECE1', '#E7EFE5', '#ECE7F4', '#F7EFD4', '#E2EDF3', '#F6E4DD'];

function shade(hex: string, amt: number) {
  const n = parseInt(hex.slice(1), 16);
  const clamp = (v: number) => Math.max(0, Math.min(255, v));
  const r = clamp((n >> 16) + amt);
  const g = clamp(((n >> 8) & 0xff) + amt);
  const b = clamp((n & 0xff) + amt);
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
}

const charcoal = '#24211E';

function body(shape: Shape, c: string, glass: boolean): string {
  const dark = shade(c, -40);
  const light = shade(c, 50);
  const fillOpacity = glass ? 0.45 : 1;
  const shine = `<rect x="0" y="0" width="14" height="100%" fill="#fff" opacity="0.25"/>`;
  switch (shape) {
    case 'tall-bottle':
      return `
        <rect x="235" y="120" width="130" height="40" rx="10" fill="${charcoal}"/>
        <rect x="250" y="95" width="100" height="30" rx="8" fill="${charcoal}"/>
        <path d="M300 96 h70 a14 14 0 0 1 0 40" fill="none" stroke="${charcoal}" stroke-width="9"/>
        <rect x="215" y="155" width="170" height="380" rx="38" fill="${c}" opacity="${glass ? 0.55 : 0.92}"/>
        <rect x="215" y="330" width="170" height="205" rx="38" fill="${dark}" opacity="0.35"/>
        ${[0, 1, 2, 3, 4, 5].map((i) => `<line x1="232" x2="262" y1="${200 + i * 52}" y2="${200 + i * 52}" stroke="#fff" stroke-width="4" stroke-linecap="round"/><text x="272" y="${206 + i * 52}" font-family="Arial, sans-serif" font-size="16" font-weight="700" fill="#fff">${['8AM', '10AM', '12PM', '2PM', '4PM', '6PM'][i]}</text>`).join('')}
        <rect x="228" y="170" width="10" height="340" rx="5" fill="#fff" opacity="0.35"/>`;
    case 'gallon':
      return `
        <rect x="260" y="110" width="80" height="34" rx="10" fill="${charcoal}"/>
        <path d="M200 150 h200 v40 h-200z" fill="${charcoal}" opacity="0.15"/>
        <rect x="190" y="140" width="220" height="400" rx="46" fill="${c}" opacity="0.6"/>
        <rect x="190" y="320" width="220" height="220" rx="46" fill="${dark}" opacity="0.35"/>
        <path d="M410 200 q60 0 60 70 v90 q0 60 -60 60" fill="none" stroke="${charcoal}" stroke-width="16" stroke-linecap="round"/>
        ${[0, 1, 2, 3].map((i) => `<line x1="210" x2="250" y1="${210 + i * 75}" y2="${210 + i * 75}" stroke="#fff" stroke-width="5" stroke-linecap="round"/><text x="260" y="${217 + i * 75}" font-family="Arial, sans-serif" font-size="18" font-weight="700" fill="#fff">${['YOU GOT THIS', 'KEEP GOING', 'ALMOST THERE', 'DONE!'][i]}</text>`).join('')}
        <rect x="205" y="160" width="12" height="360" rx="6" fill="#fff" opacity="0.3"/>`;
    case 'flask':
      return `
        <rect x="245" y="95" width="110" height="60" rx="16" fill="${dark}"/>
        <rect x="262" y="80" width="76" height="20" rx="8" fill="${dark}"/>
        <path d="M245 160 h110 q25 15 25 60 v290 q0 30 -30 30 h-100 q-30 0 -30 -30 v-290 q0 -45 25 -60z" fill="${c}"/>
        <rect x="232" y="200" width="14" height="300" rx="7" fill="${light}" opacity="0.7"/>
        <rect x="220" y="455" width="160" height="8" fill="${dark}" opacity="0.35"/>`;
    case 'slim-flask':
      return `
        <rect x="262" y="90" width="76" height="70" rx="14" fill="${charcoal}"/>
        <path d="M262 165 h76 q20 15 20 50 v300 q0 25 -25 25 h-66 q-25 0 -25 -25 v-300 q0 -35 20 -50z" fill="${c}"/>
        <rect x="252" y="210" width="10" height="290" rx="5" fill="${light}" opacity="0.6"/>`;
    case 'sports':
      return `
        <path d="M255 115 h90 l12 45 h-114z" fill="${charcoal}"/>
        <rect x="285" y="88" width="30" height="34" rx="6" fill="${charcoal}"/>
        <path d="M300 92 q-50 -20 -60 30" fill="none" stroke="${charcoal}" stroke-width="7"/>
        <path d="M230 160 h140 v80 q-18 30 0 60 v210 q0 30 -30 30 h-80 q-30 0 -30 -30 v-210 q18 -30 0 -60z" fill="${c}" opacity="${glass ? 0.6 : 1}"/>
        <rect x="230" y="255" width="140" height="38" fill="${dark}" opacity="0.3"/>
        <rect x="245" y="320" width="10" height="190" rx="5" fill="#fff" opacity="0.35"/>`;
    case 'straw-bottle':
      return `
        <rect x="292" y="60" width="16" height="90" rx="7" fill="${charcoal}"/>
        <rect x="245" y="125" width="110" height="45" rx="14" fill="${charcoal}"/>
        <path d="M355 135 q40 0 40 30" fill="none" stroke="${charcoal}" stroke-width="10" stroke-linecap="round"/>
        <rect x="225" y="165" width="150" height="365" rx="40" fill="${c}" opacity="${glass ? 0.55 : 0.95}"/>
        <rect x="296" y="170" width="8" height="340" fill="${charcoal}" opacity="0.25"/>
        <rect x="240" y="185" width="10" height="320" rx="5" fill="#fff" opacity="0.35"/>`;
    case 'glass-can':
      return `
        <rect x="318" y="40" width="14" height="130" rx="7" transform="rotate(12 325 105)" fill="${shade(c, -10)}" opacity="0.9"/>
        <rect x="225" y="150" width="150" height="26" rx="8" fill="#C9A27A"/>
        <path d="M228 176 h144 v320 q0 34 -34 34 h-76 q-34 0 -34 -34z" fill="${c}" opacity="${fillOpacity}" stroke="#ffffff" stroke-width="3"/>
        <path d="M232 300 h136 v196 q0 30 -30 30 h-76 q-30 0 -30 -30z" fill="${dark}" opacity="0.45"/>
        ${[0, 1, 2, 3, 4].map((i) => `<rect x="${245 + (i % 3) * 38}" y="${320 + Math.floor(i / 3) * 50 + (i % 2) * 18}" width="26" height="26" rx="4" fill="#fff" opacity="0.55" transform="rotate(${i * 13} ${258 + (i % 3) * 38} ${333 + Math.floor(i / 3) * 50})"/>`).join('')}
        <rect x="240" y="190" width="10" height="310" rx="5" fill="#fff" opacity="0.5"/>`;
    case 'glass-tumbler':
      return `
        <rect x="320" y="50" width="12" height="130" rx="6" transform="rotate(10 326 115)" fill="${charcoal}" opacity="0.8"/>
        <ellipse cx="300" cy="165" rx="92" ry="16" fill="${charcoal}" opacity="0.85"/>
        <path d="M208 170 h184 l-22 340 q-2 22 -24 22 h-92 q-22 0 -24 -22z" fill="${c}" opacity="${fillOpacity}" stroke="#fff" stroke-width="3"/>
        <path d="M220 330 h160 l-11 180 q-2 18 -20 18 h-98 q-18 0 -20 -18z" fill="${dark}" opacity="0.4"/>
        <rect x="226" y="190" width="9" height="300" rx="4" fill="#fff" opacity="0.5" transform="rotate(-3 230 340)"/>`;
    case 'glass-handle':
      return `
        <rect x="300" y="55" width="12" height="120" rx="6" transform="rotate(8 306 115)" fill="${shade(c, -30)}"/>
        <ellipse cx="290" cy="170" rx="85" ry="14" fill="#D9C3A5"/>
        <path d="M205 172 h170 v300 q0 50 -50 50 h-70 q-50 0 -50 -50z" fill="${c}" opacity="${fillOpacity}" stroke="#fff" stroke-width="3"/>
        <path d="M375 230 q70 0 70 75 q0 75 -70 75" fill="none" stroke="#fff" stroke-width="18" opacity="0.8"/>
        <path d="M375 230 q70 0 70 75 q0 75 -70 75" fill="none" stroke="${c}" stroke-width="10" opacity="0.6"/>
        <path d="M210 330 h160 v140 q0 45 -45 45 h-70 q-45 0 -45 -45z" fill="${dark}" opacity="0.4"/>
        <rect x="220" y="190" width="9" height="290" rx="4" fill="#fff" opacity="0.5"/>`;
    case 'acrylic':
      return `
        <rect x="310" y="45" width="14" height="140" rx="7" transform="rotate(10 317 115)" fill="${dark}"/>
        <path d="M215 160 h170 v28 h-170z" fill="${dark}" rx="10"/>
        <path d="M220 188 h160 l-18 330 q-2 20 -22 20 h-80 q-20 0 -22 -20z" fill="${c}" opacity="0.85"/>
        <path d="M222 188 h156 l-3 60 h-150z" fill="#fff" opacity="0.25"/>
        <rect x="235" y="200" width="9" height="310" rx="4" fill="#fff" opacity="0.4" transform="rotate(-3 240 350)"/>`;
    case 'studded':
      return `
        <rect x="308" y="40" width="14" height="140" rx="7" transform="rotate(10 315 110)" fill="${dark}"/>
        <rect x="212" y="158" width="176" height="32" rx="10" fill="${dark}"/>
        <path d="M218 190 h164 l-16 320 q-2 24 -26 24 h-80 q-24 0 -26 -24z" fill="${c}" opacity="0.82"/>
        ${Array.from({ length: 30 }, (_, i) => {
          const row = Math.floor(i / 5);
          const col = i % 5;
          const x = 240 + col * 30 + (row % 2) * 14;
          const y = 215 + row * 48;
          return `<path d="M${x} ${y} l10 12 l-10 12 l-10 -12z" fill="#fff" opacity="0.45"/>`;
        }).join('')}`;
    case 'big-tumbler':
      return `
        <rect x="322" y="40" width="16" height="110" rx="7" fill="${charcoal}"/>
        <rect x="200" y="135" width="190" height="40" rx="12" fill="${light}"/>
        <path d="M205 175 h180 l-14 160 q-6 20 -6 40 l-6 135 q-2 22 -24 22 h-80 q-22 0 -24 -22 l-6 -135 q0 -20 -6 -40z" fill="${c}"/>
        <path d="M385 200 q75 0 75 70 v80 q0 60 -75 60" fill="none" stroke="${c}" stroke-width="26" stroke-linecap="round"/>
        <path d="M385 200 q75 0 75 70 v80 q0 60 -75 60" fill="none" stroke="${dark}" stroke-width="26" stroke-linecap="round" opacity="0.25"/>
        <rect x="222" y="190" width="10" height="320" rx="5" fill="#fff" opacity="0.3"/>`;
    case 'travel':
      return `
        <rect x="225" y="120" width="150" height="42" rx="14" fill="${charcoal}"/>
        <rect x="330" y="126" width="28" height="10" rx="5" fill="#fff" opacity="0.5"/>
        <path d="M228 162 h144 l-12 350 q-2 24 -26 24 h-68 q-24 0 -26 -24z" fill="${c}"/>
        <rect x="232" y="290" width="136" height="80" fill="${dark}" opacity="0.25"/>
        <rect x="244" y="180" width="10" height="330" rx="5" fill="${light}" opacity="0.6"/>`;
    case 'coffee-tumbler':
      return `
        <path d="M222 125 h156 q8 0 8 10 v28 h-172 v-28 q0 -10 8 -10z" fill="${dark}"/>
        <rect x="282" y="112" width="36" height="16" rx="6" fill="${dark}"/>
        <path d="M218 163 h164 l-10 345 q-2 26 -28 26 h-88 q-26 0 -28 -26z" fill="${c}"/>
        <rect x="222" y="300" width="156" height="70" fill="#C9A27A" opacity="0.9"/>
        <rect x="236" y="180" width="10" height="320" rx="5" fill="${light}" opacity="0.6"/>`;
    case 'straws':
      return [0, 1, 2, 3].map((i) => `<rect x="${215 + i * 45}" y="${110 + i * 8}" width="18" height="400" rx="9" fill="${i % 2 ? c : shade(c, -35)}" transform="rotate(${-8 + i * 5} ${224 + i * 45} 310)"/>`).join('') +
        `<rect x="185" y="505" width="230" height="26" rx="12" fill="${charcoal}" opacity="0.15"/>`;
    case 'brush':
      return `
        <rect x="292" y="100" width="16" height="300" rx="8" fill="${charcoal}"/>
        ${Array.from({ length: 14 }, (_, i) => `<line x1="${270 - (i % 2) * 10}" x2="${330 + (i % 2) * 10}" y1="${400 + i * 9}" y2="${400 + i * 9}" stroke="${c}" stroke-width="7" stroke-linecap="round"/>`).join('')}
        <rect x="380" y="200" width="12" height="200" rx="6" fill="${charcoal}"/>
        <ellipse cx="386" cy="420" rx="22" ry="34" fill="${c}"/>`;
    case 'sleeve':
      return `
        <rect x="215" y="150" width="170" height="360" rx="40" fill="${c}"/>
        ${Array.from({ length: 8 }, (_, i) => `<line x1="225" x2="375" y1="${190 + i * 42}" y2="${190 + i * 42}" stroke="${dark}" stroke-width="4" opacity="0.5"/>`).join('')}
        <path d="M385 230 q60 0 60 80 q0 80 -60 80" fill="none" stroke="${dark}" stroke-width="14"/>`;
    case 'strap':
      return `
        <path d="M200 140 q100 -60 200 0 l-20 360 q-80 40 -160 0z" fill="none" stroke="${c}" stroke-width="28" stroke-linejoin="round"/>
        <rect x="260" y="420" width="80" height="60" rx="14" fill="${charcoal}"/>
        <circle cx="300" cy="450" r="12" fill="#fff" opacity="0.6"/>`;
  }
}

export function productSvg(shape: Shape, color: string, opts: { glass?: boolean; bg?: number; label?: string } = {}): string {
  const bg = BACKGROUNDS[(opts.bg ?? 0) % BACKGROUNDS.length];
  const label = opts.label ? `<text x="300" y="585" text-anchor="middle" font-family="Arial, sans-serif" font-size="18" letter-spacing="3" fill="${charcoal}" opacity="0.55">${opts.label.toUpperCase()}</text>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600" width="600" height="600" role="img">
  <rect width="600" height="600" fill="${bg}"/>
  <circle cx="470" cy="120" r="70" fill="#fff" opacity="0.35"/>
  <ellipse cx="300" cy="545" rx="150" ry="18" fill="${charcoal}" opacity="0.1"/>
  <g>${body(shape, color, !!opts.glass)}</g>
  ${label}
</svg>`;
}

export function bannerSvg(tone: string, accent: string, shapes: { shape: Shape; color: string; glass?: boolean }[]): string {
  const items = shapes
    .map((s, i) => `<g transform="translate(${80 + i * 260} 20) scale(0.95)">${body(s.shape, s.color, !!s.glass)}</g>`)
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 600" width="900" height="600" role="img">
  <rect width="900" height="600" fill="${tone}"/>
  <circle cx="760" cy="110" r="120" fill="${accent}" opacity="0.18"/>
  <circle cx="120" cy="520" r="90" fill="${accent}" opacity="0.12"/>
  <ellipse cx="450" cy="560" rx="380" ry="20" fill="#24211E" opacity="0.08"/>
  ${items}
</svg>`;
}
