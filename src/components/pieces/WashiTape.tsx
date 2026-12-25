import type { FastenerStyle, NoteColor, TapeStyle } from '@shared/types';
import { createPrng } from '@shared/prng';

const TAPE_BG: Record<NoteColor, string> = {
  blush: 'rgba(241, 210, 211, 0.80)',
  lavender: 'rgba(225, 215, 238, 0.82)',
  butter: 'rgba(248, 235, 184, 0.82)',
  sage: 'rgba(211, 225, 211, 0.82)',
  cream: 'rgba(247, 241, 229, 0.86)',
  mist: 'rgba(218, 229, 236, 0.82)',
};

const PIN_COLOR: Record<NoteColor, { top: string; shadow: string }> = {
  blush: { top: '#C77A84', shadow: '#7D3F47' },
  lavender: { top: '#8E78AC', shadow: '#514169' },
  butter: { top: '#D0AE4C', shadow: '#80651B' },
  sage: { top: '#6B8B70', shadow: '#3D5441' },
  cream: { top: '#C4AE8D', shadow: '#776347' },
  mist: { top: '#6E8FA4', shadow: '#3C5464' },
};

interface WashiTapeProps {
  style: TapeStyle;
  color: NoteColor;
  seed: number;
  fastener?: FastenerStyle;
}

export function WashiTape({ style, color, seed, fastener = 'tape' }: WashiTapeProps) {
  if (style === 'none') return null;

  if (fastener === 'pin') {
    const tone = PIN_COLOR[color];
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-2 left-1/2 h-5 w-5 -translate-x-1/2"
      >
        <div
          className="absolute inset-0 rounded-full"
          style={{
            background: `radial-gradient(circle at 34% 30%, #FFFDF9 0%, ${tone.top} 34%, ${tone.shadow} 100%)`,
            boxShadow: '2px 4px 6px rgba(46, 42, 38, 0.30), inset 0 1px 1px rgba(255,255,255,0.45)',
          }}
        />
      </div>
    );
  }

  if (fastener === 'clip') {
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 28 52"
        className="pointer-events-none absolute -top-5 left-1/2 h-11 w-6 -translate-x-1/2 drop-shadow-sm"
      >
        <path
          d="M9 36 V13 C9 7 19 7 19 13 V38 C19 46 6 46 6 38 V16"
          fill="none"
          stroke="#8E8277"
          strokeWidth="2.8"
          strokeLinecap="round"
        />
        <path
          d="M9 36 V13 C9 7 19 7 19 13 V38 C19 46 6 46 6 38 V16"
          fill="none"
          stroke="#EDE6DC"
          strokeWidth="1"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  const rand = createPrng(seed + 77);
  const bg = TAPE_BG[color];
  const baseStyle = {
    backgroundColor: bg,
    backgroundImage:
      'repeating-linear-gradient(45deg, rgba(255,255,255,0.18) 0px, rgba(255,255,255,0.18) 3px, transparent 3px, transparent 7px)',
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
