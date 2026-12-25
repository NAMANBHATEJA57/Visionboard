/**
 * Deterministic PRNG (Mulberry32) so torn-paper edges, cutout letter rotations,
 * and tape micro-angles remain identical across reloads, collaborators, and exports.
 */
export function createPrng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function randomSeed(): number {
  return Math.floor(Math.random() * 2147483647);
}

/**
 * Generates a normalized SVG polygon clip-path string (`polygon(x% y%, ...)`)
 * representing hand-torn pastel paper edges.
 */
export function generateTornClipPath(
  seed: number,
  style: 'clean' | 'soft' | 'rough' = 'soft',
): string {
  if (style === 'clean') return 'none';
  const rand = createPrng(seed);
  const amp = style === 'rough' ? 3.2 : 1.7;
  const edgeSteps = style === 'rough' ? 14 : 11;
  const points: string[] = [];

  // Top edge (left -> right)
  for (let i = 0; i <= edgeSteps; i++) {
    const t = i / edgeSteps;
    const x = t * 100;
    const jitter = i === 0 || i === edgeSteps ? rand() * amp * 0.5 : rand() * amp;
    points.push(`${x.toFixed(1)}% ${jitter.toFixed(1)}%`);
  }

  // Right edge (top -> bottom)
  for (let i = 1; i <= edgeSteps; i++) {
    const t = i / edgeSteps;
    const y = t * 100;
    const jitter = i === edgeSteps ? rand() * amp * 0.5 : rand() * amp;
    points.push(`${(100 - jitter).toFixed(1)}% ${y.toFixed(1)}%`);
  }

  // Bottom edge (right -> left)
  for (let i = 1; i <= edgeSteps; i++) {
    const t = 1 - i / edgeSteps;
    const x = t * 100;
    const jitter = i === edgeSteps ? rand() * amp * 0.5 : rand() * (amp * 1.15);
    points.push(`${x.toFixed(1)}% ${(100 - jitter).toFixed(1)}%`);
  }

  // Left edge (bottom -> top)
  for (let i = 1; i < edgeSteps; i++) {
    const t = 1 - i / edgeSteps;
    const y = t * 100;
    const jitter = rand() * amp;
    points.push(`${jitter.toFixed(1)}% ${y.toFixed(1)}%`);
  }

  return `polygon(${points.join(', ')})`;
}

export interface CutoutLetterSpec {
  char: string;
  bg: string;
  fg: string;
  fontFamily: string;
  fontWeight: number;
  fontStyle: 'normal' | 'italic';
  rotation: number;
  offsetY: number;
  scale: number;
  clipPath: string;
  isSpace: boolean;
  paddingX: number;
  paddingY: number;
  uppercase: boolean;
}

const CUTOUT_PALETTES: Array<{ bg: string; fg: string }> = [
  { bg: '#2E2A26', fg: '#FFFDF9' },
  { bg: '#F1D2D3', fg: '#2E2A26' },
  { bg: '#F8EBB8', fg: '#2E2A26' },
  { bg: '#D3E1D3', fg: '#2E2A26' },
  { bg: '#E1D7EE', fg: '#2E2A26' },
  { bg: '#FFFDF9', fg: '#2E2A26' },
  { bg: '#DAE5EC', fg: '#2E2A26' },
  { bg: '#9E5861', fg: '#FFFDF9' },
  { bg: '#4D6B52', fg: '#FFFDF9' },
];

const CUTOUT_FONTS: Array<{
  family: string;
  weight: number;
  style: 'normal' | 'italic';
}> = [
  { family: 'var(--font-serif)', weight: 800, style: 'normal' },
  { family: 'var(--font-display)', weight: 800, style: 'normal' },
  { family: 'var(--font-italic-serif)', weight: 700, style: 'italic' },
  { family: 'var(--font-ui)', weight: 800, style: 'normal' },
  { family: 'var(--font-serif)', weight: 600, style: 'italic' },
];

export function generateCutoutSpecs(text: string, seed: number): CutoutLetterSpec[] {
  const rand = createPrng(seed);
  let lastBg = '';

  return Array.from(text).map((char, idx) => {
    if (char === ' ') {
      return {
        char: ' ',
        bg: 'transparent',
        fg: 'transparent',
        fontFamily: 'var(--font-ui)',
        fontWeight: 400,
        fontStyle: 'normal',
        rotation: 0,
        offsetY: 0,
        scale: 1,
        clipPath: 'none',
        isSpace: true,
        paddingX: 0,
        paddingY: 0,
        uppercase: false,
      };
    }

    let palette = CUTOUT_PALETTES[Math.floor(rand() * CUTOUT_PALETTES.length)];
    if (palette.bg === lastBg) {
      palette = CUTOUT_PALETTES[(idx + 3) % CUTOUT_PALETTES.length];
    }
    lastBg = palette.bg;

    const font = CUTOUT_FONTS[Math.floor(rand() * CUTOUT_FONTS.length)];
    const rotation = (rand() - 0.5) * 11; // -5.5 to +5.5 deg
    const offsetY = (rand() - 0.5) * 7;
    const scale = 0.94 + rand() * 0.14;
    const c1 = (rand() * 4).toFixed(1);
    const c2 = (rand() * 4).toFixed(1);
    const c3 = (rand() * 4).toFixed(1);
    const c4 = (rand() * 4).toFixed(1);
    const clipPath = `polygon(${c1}% ${c2}%, ${(100 - Number(c2)).toFixed(1)}% ${c3}%, ${(100 - Number(c3)).toFixed(1)}% ${(100 - Number(c4)).toFixed(1)}%, ${c4}% ${(100 - Number(c1)).toFixed(1)}%)`;

    return {
      char,
      bg: palette.bg,
      fg: palette.fg,
      fontFamily: font.family,
      fontWeight: font.weight,
      fontStyle: font.style,
      rotation,
      offsetY,
      scale,
      clipPath,
      isSpace: false,
      paddingX: 6 + Math.round(rand() * 5),
      paddingY: 3 + Math.round(rand() * 4),
      uppercase: idx === 0 ? true : rand() > 0.68,
    };
  });
}
