import { useEffect, useId, useState } from 'react';
import type { StickerBorder, StickerShape } from '@shared/types';
import { WashiTape } from './WashiTape';
import type { ImageItemProps } from '@shared/types';

const BORDER_PX: Record<StickerBorder, number> = {
  none: 0,
  thin: 4,
  medium: 7,
  thick: 11,
};

const STICKER_COLOR = '#FFFDF9';

// In-memory cache so resizing/dragging or duplicating a sticker never re-bakes the outline canvas
const dieCutCache = new Map<string, string>();

function buildDieCutDataUrl(src: string, borderPx: number, filterCss: string): Promise<string | null> {
  const key = `${src.slice(0, 128)}|${src.length}|${borderPx}|${filterCss}`;
  const cached = dieCutCache.get(key);
  if (cached) return Promise.resolve(cached);

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const maxSide = 680;
        const natW = img.naturalWidth || 500;
        const natH = img.naturalHeight || 500;
        const scale = Math.min(1, maxSide / Math.max(natW, natH));
        const dw = Math.max(1, Math.round(natW * scale));
        const dh = Math.max(1, Math.round(natH * scale));
        // Scale border in canvas space so even high-res cutouts get a bold, consistent vinyl edge
        const r = Math.max(0, Math.round(borderPx * (maxSide / 240) * Math.min(1, Math.max(dw, dh) / maxSide)));
        const pad = r + 3;
        const cw = dw + pad * 2;
        const ch = dh + pad * 2;

        const out = document.createElement('canvas');
        out.width = cw;
        out.height = ch;
        const ctx = out.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }

        if (r > 0) {
          // Stamp image silhouette into an offscreen mask canvas around a 24-angle ring
          const mask = document.createElement('canvas');
          mask.width = cw;
          mask.height = ch;
          const mctx = mask.getContext('2d');
          if (mctx) {
            const steps = 24;
            for (let i = 0; i < steps; i++) {
              const angle = (i / steps) * Math.PI * 2;
              const ox = Math.cos(angle) * r;
              const oy = Math.sin(angle) * r;
              mctx.drawImage(img, pad + ox, pad + oy, dw, dh);
            }
            // Inner half-ring ensures thick borders never leave pinholes on narrow tips
            if (r >= 6) {
              for (let i = 0; i < 12; i++) {
                const angle = (i / 12) * Math.PI * 2;
                const ox = Math.cos(angle) * (r * 0.55);
                const oy = Math.sin(angle) * (r * 0.55);
                mctx.drawImage(img, pad + ox, pad + oy, dw, dh);
              }
            }
            mctx.globalCompositeOperation = 'source-in';
            mctx.fillStyle = STICKER_COLOR;
            mctx.fillRect(0, 0, cw, ch);
            ctx.drawImage(mask, 0, 0);
          }
        }

        if (filterCss && filterCss !== 'none') {
          ctx.filter = filterCss;
        }
        ctx.drawImage(img, pad, pad, dw, dh);
        ctx.filter = 'none';

        const url = out.toDataURL('image/png');
        if (dieCutCache.size > 40) {
          const oldest = dieCutCache.keys().next().value;
          if (oldest) dieCutCache.delete(oldest);
        }
        dieCutCache.set(key, url);
        resolve(url);
      } catch {
        // Cross-origin tainted canvas falls back to live image + CSS shadow border
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function getSvgShapePath(shape: 'heart' | 'star', w: number, h: number, inset: number): string {
  const iw = Math.max(10, w - inset * 2);
  const ih = Math.max(10, h - inset * 2);
  const ox = inset;
  const oy = inset;

  if (shape === 'heart') {
    const sx = (nx: number) => (ox + nx * iw).toFixed(2);
    const sy = (ny: number) => (oy + ny * ih).toFixed(2);
    return [
      `M ${sx(0.5)} ${sy(0.95)}`,
      `C ${sx(0.18)} ${sy(0.72)}, ${sx(0.02)} ${sy(0.52)}, ${sx(0.02)} ${sy(0.31)}`,
      `C ${sx(0.02)} ${sy(0.13)}, ${sx(0.16)} ${sy(0.02)}, ${sx(0.31)} ${sy(0.02)}`,
      `C ${sx(0.41)} ${sy(0.02)}, ${sx(0.47)} ${sy(0.09)}, ${sx(0.5)} ${sy(0.17)}`,
      `C ${sx(0.53)} ${sy(0.09)}, ${sx(0.59)} ${sy(0.02)}, ${sx(0.69)} ${sy(0.02)}`,
      `C ${sx(0.84)} ${sy(0.02)}, ${sx(0.98)} ${sy(0.13)}, ${sx(0.98)} ${sy(0.31)}`,
      `C ${sx(0.98)} ${sy(0.52)}, ${sx(0.82)} ${sy(0.72)}, ${sx(0.5)} ${sy(0.95)}`,
      'Z',
    ].join(' ');
  }

  // 5-point rounded-feeling star
  const cx = ox + iw / 2;
  const cy = oy + ih / 2 + ih * 0.03;
  const outerR = Math.min(iw, ih) * 0.49;
  const innerR = outerR * 0.44;
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    pts.push(`${(cx + Math.cos(angle) * r).toFixed(2)} ${(cy + Math.sin(angle) * r).toFixed(2)}`);
  }
  return `M ${pts.join(' L ')} Z`;
}

function buildFallbackRingShadow(borderPx: number): string {
  if (borderPx <= 0) return '';
  const r = borderPx;
  const d = (r * 0.71).toFixed(1);
  return [
    `drop-shadow(${r}px 0 0 ${STICKER_COLOR})`,
    `drop-shadow(-${r}px 0 0 ${STICKER_COLOR})`,
    `drop-shadow(0 ${r}px 0 ${STICKER_COLOR})`,
    `drop-shadow(0 -${r}px 0 ${STICKER_COLOR})`,
    `drop-shadow(${d}px ${d}px 0 ${STICKER_COLOR})`,
    `drop-shadow(-${d}px ${d}px 0 ${STICKER_COLOR})`,
    `drop-shadow(${d}px -${d}px 0 ${STICKER_COLOR})`,
    `drop-shadow(-${d}px -${d}px 0 ${STICKER_COLOR})`,
  ].join(' ');
}

interface StickerImageProps {
  props: ImageItemProps;
  width: number;
  height: number;
  cssFilter: string;
  seed: number;
  isDragging: boolean;
  onBroken: () => void;
}

export function StickerImage({
  props,
  width,
  height,
  cssFilter,
  seed,
  isDragging,
  onBroken,
}: StickerImageProps) {
  const shape: StickerShape = props.stickerShape ?? 'auto';
  const border: StickerBorder = props.stickerBorder ?? 'medium';
  const borderPx = BORDER_PX[border];
  const clipId = `vb-sticker-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const [bakedUrl, setBakedUrl] = useState<string | null>(null);

  useEffect(() => {
    if (shape !== 'auto') {
      setBakedUrl(null);
      return;
    }
    let cancelled = false;
    void buildDieCutDataUrl(props.src, borderPx, cssFilter).then((url) => {
      if (!cancelled) setBakedUrl(url);
    });
    return () => {
      cancelled = true;
    };
  }, [shape, props.src, borderPx, cssFilter]);

  const peelShadow = isDragging
    ? 'drop-shadow(0 10px 16px rgba(46,42,38,0.20)) drop-shadow(0 20px 30px rgba(46,42,38,0.12))'
    : 'drop-shadow(0 2px 4px rgba(46,42,38,0.14)) drop-shadow(0 8px 14px rgba(46,42,38,0.10))';

  // Auto die-cut mode (wraps transparent PNG/WebP silhouettes in a smooth white vinyl border!)
  if (shape === 'auto') {
    const useFallbackOutline = !bakedUrl && borderPx > 0;
    const filterChain = [
      useFallbackOutline ? buildFallbackRingShadow(borderPx) : '',
      peelShadow,
    ]
      .filter(Boolean)
      .join(' ');

    return (
      <div
        className="relative h-full w-full"
        style={{
          filter: filterChain,
          transition: isDragging ? 'none' : 'filter var(--dur-settle) var(--ease-out)',
        }}
      >
        <img
          src={bakedUrl ?? props.src}
          alt={props.alt || props.caption || 'Sticker'}
          draggable={false}
          onError={onBroken}
          className="block h-full w-full select-none object-contain"
          style={{
            filter: !bakedUrl && cssFilter !== 'none' ? cssFilter : undefined,
          }}
          loading="eager"
          decoding="async"
        />
        <WashiTape
          style={props.tape}
          color={props.tapeColor}
          seed={seed}
          fastener={props.fastener ?? 'tape'}
        />
      </div>
    );
  }

  // Heart / Star SVG die-cut shapes with crisp rounded vinyl stroke
  if (shape === 'heart' || shape === 'star') {
    const w = Math.max(40, width);
    const h = Math.max(40, height);
    const pathD = getSvgShapePath(shape, w, h, borderPx + 2);
    return (
      <div
        className="relative h-full w-full"
        style={{
          filter: peelShadow,
          transition: isDragging ? 'none' : 'filter var(--dur-settle) var(--ease-out)',
        }}
      >
        <svg
          viewBox={`0 0 ${w} ${h}`}
          className="block h-full w-full overflow-visible"
          aria-label={props.alt || 'Shape sticker'}
        >
          <defs>
            <clipPath id={clipId}>
              <path d={pathD} />
            </clipPath>
          </defs>
          {borderPx > 0 && (
            <path
              d={pathD}
              fill={STICKER_COLOR}
              stroke={STICKER_COLOR}
              strokeWidth={borderPx * 2}
              strokeLinejoin="round"
            />
          )}
          <image
            href={props.src}
            x={0}
            y={0}
            width={w}
            height={h}
            preserveAspectRatio="xMidYMid slice"
            clipPath={`url(#${clipId})`}
            style={{ filter: cssFilter === 'none' ? undefined : cssFilter }}
          />
        </svg>
        <WashiTape
          style={props.tape}
          color={props.tapeColor}
          seed={seed}
          fastener={props.fastener ?? 'tape'}
        />
      </div>
    );
  }

  // Rounded / Circle / Arch die-cut CSS shape stickers
  const borderRadius =
    shape === 'circle'
      ? '9999px'
      : shape === 'arch'
        ? '9999px 9999px 14px 14px'
        : '22px';

  return (
    <div
      className="relative h-full w-full"
      style={{
        borderRadius,
        border: borderPx > 0 ? `${borderPx}px solid ${STICKER_COLOR}` : 'none',
        backgroundColor: borderPx > 0 ? STICKER_COLOR : 'transparent',
        filter: peelShadow,
        transition: isDragging ? 'none' : 'filter var(--dur-settle) var(--ease-out)',
      }}
    >
      <div
        className="relative h-full w-full overflow-hidden"
        style={{
          borderRadius:
            shape === 'circle'
              ? '9999px'
              : shape === 'arch'
                ? `9999px 9999px ${Math.max(4, 14 - borderPx)}px ${Math.max(4, 14 - borderPx)}px`
                : `${Math.max(4, 22 - borderPx)}px`,
        }}
      >
        <img
          src={props.src}
          alt={props.alt || props.caption || 'Sticker'}
          draggable={false}
          onError={onBroken}
          className="block h-full w-full select-none object-cover"
          style={{ filter: cssFilter === 'none' ? undefined : cssFilter }}
          loading="eager"
          decoding="async"
        />
      </div>
      <WashiTape
        style={props.tape}
        color={props.tapeColor}
        seed={seed}
        fastener={props.fastener ?? 'tape'}
      />
    </div>
  );
}
