import type { NoteColor, TapeStyle } from '@shared/types';
import { createPrng } from '@shared/prng';

const TAPE_BG: Record<NoteColor, string> = {
  blush: 'rgba(241, 210, 211, 0.78)',
  lavender: 'rgba(225, 215, 238, 0.80)',
  butter: 'rgba(248, 235, 184, 0.80)',
  sage: 'rgba(211, 225, 211, 0.80)',
  cream: 'rgba(247, 241, 229, 0.84)',
  mist: 'rgba(218, 229, 236, 0.80)',
};

interface WashiTapeProps {
  style: TapeStyle;
  color: NoteColor;
  seed: number;
}

export function WashiTape({ style, color, seed }: WashiTapeProps) {
  if (style === 'none') return null;

  const rand = createPrng(seed + 77);
  const bg = TAPE_BG[color];
  const baseStyle = {
    backgroundColor: bg,
    backgroundImage:
      'repeating-linear-gradient(45deg, rgba(255,255,255,0.16) 0px, rgba(255,255,255,0.16) 3px, transparent 3px, transparent 7px)',
    boxShadow: '0 1px 3px rgba(46, 42, 38, 0.12)',
    clipPath: 'polygon(0% 8%, 3% 0%, 97% 3%, 100% 10%, 98% 92%, 95% 100%, 4% 96%, 0% 88%)',
    borderTop: '1px solid rgba(255,255,255,0.45)',
    borderBottom: '1px solid rgba(46,42,38,0.06)',
  } as const;

  if (style === 'top') {
    const angle = (rand() - 0.5) * 6;
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-2.5 left-1/2 h-5 w-16 -translate-x-1/2"
        style={{ ...baseStyle, transform: `translateX(-50%) rotate(${angle.toFixed(1)}deg)` }}
      />
    );
  }

  if (style === 'corners') {
    return (
      <>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-2 -left-3 h-4 w-12"
          style={{ ...baseStyle, transform: `rotate(${(-38 + (rand() - 0.5) * 6).toFixed(1)}deg)` }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-2 -right-3 h-4 w-12"
          style={{ ...baseStyle, transform: `rotate(${(38 + (rand() - 0.5) * 6).toFixed(1)}deg)` }}
        />
      </>
    );
  }

  if (style === 'sides') {
    return (
      <>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 -left-2 h-12 w-4 -translate-y-1/2"
          style={{ ...baseStyle, transform: `translateY(-50%) rotate(${((rand() - 0.5) * 6).toFixed(1)}deg)` }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 -right-2 h-12 w-4 -translate-y-1/2"
          style={{ ...baseStyle, transform: `translateY(-50%) rotate(${((rand() - 0.5) * 6).toFixed(1)}deg)` }}
        />
      </>
    );
  }

  // Fallback corner single tape (used for 'corner' note style if passed)
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute -top-2 -right-3 h-4 w-12"
      style={{ ...baseStyle, transform: `rotate(${(34 + (rand() - 0.5) * 8).toFixed(1)}deg)` }}
    />
  );
}
