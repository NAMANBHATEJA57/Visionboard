import type { DoodleItemProps } from '@shared/types';

interface DoodlePieceProps {
  props: DoodleItemProps;
}

export function DoodlePiece({ props }: DoodlePieceProps) {
  const { kind, strokeColor, strokeWidth, fillColor, flipX, points } = props;

  if (kind === 'freeform' && points && points.length >= 2) {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const [px, py] of points) {
      if (px < minX) minX = px;
      if (py < minY) minY = py;
      if (px > maxX) maxX = px;
      if (py > maxY) maxY = py;
    }
    const pad = strokeWidth + 4;
    const vbW = Math.max(10, maxX - minX + pad * 2);
    const vbH = Math.max(10, maxY - minY + pad * 2);
    const d = points
      .map(
        ([px, py], idx) =>
          `${idx === 0 ? 'M' : 'L'} ${(px - minX + pad).toFixed(1)} ${(py - minY + pad).toFixed(1)}`,
      )
      .join(' ');

    return (
      <svg
        viewBox={`0 0 ${vbW} ${vbH}`}
        className="h-full w-full overflow-visible"
        style={{ transform: flipX ? 'scaleX(-1)' : undefined }}
        aria-label="Hand-drawn doodle"
        role="img"
      >
        <path
          d={d}
          fill="none"
          stroke={strokeColor}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 100 100"
      className="h-full w-full overflow-visible"
      style={{ transform: flipX ? 'scaleX(-1)' : undefined }}
      aria-label={`${kind} doodle`}
      role="img"
    >
      {kind === 'heart' && (
        <path
          d="M50 86 C36 74 14 57 14 35 C14 21 25 13 36 14 C43 15 47 21 50 27 C53 20 59 13 67 13 C79 13 87 22 86 36 C85 56 64 73 50 86 Z"
          fill={fillColor ?? 'none'}
          fillOpacity={fillColor ? 0.68 : 0}
          stroke={strokeColor}
          strokeWidth={strokeWidth * 1.4}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
      {kind === 'star' && (
        <path
          d="M50 10 L60 36 L88 38 L66 56 L73 84 L50 69 L26 85 L33 56 L12 37 L39 36 Z"
          fill={fillColor ?? 'none'}
          fillOpacity={fillColor ? 0.62 : 0}
          stroke={strokeColor}
          strokeWidth={strokeWidth * 1.4}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
      {kind === 'sparkle' && (
        <g stroke={strokeColor} strokeWidth={strokeWidth * 1.4} strokeLinecap="round" strokeLinejoin="round">
          <path d="M50 12 Q52 44 86 50 Q52 56 50 88 Q48 56 14 50 Q48 44 50 12 Z" fill="none" />
          <path d="M78 18 L78 28 M73 23 L83 23" />
          <circle cx="22" cy="76" r="2.2" fill={strokeColor} stroke="none" />
        </g>
      )}
      {kind === 'arrow' && (
        <g fill="none" stroke={strokeColor} strokeWidth={strokeWidth * 1.5} strokeLinecap="round" strokeLinejoin="round">
          <path d="M10 74 Q36 24 88 32" />
          <path d="M72 17 L90 32 L73 48" />
        </g>
      )}
      {kind === 'underline' && (
        <path
          d="M4 58 Q26 42 50 56 T96 48"
          fill="none"
          stroke={strokeColor}
          strokeWidth={strokeWidth * 1.8}
          strokeLinecap="round"
        />
      )}
    </svg>
  );
}
