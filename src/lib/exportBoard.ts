import { toPng } from 'html-to-image';
import { computeContentBounds, type ViewportState } from '@shared/geometry';
import type { BoardBackground, BoardItem } from '@shared/types';

export type WallpaperPresetId = 'phone' | 'desktop' | 'tablet' | 'ultrawide';

export interface WallpaperPreset {
  id: WallpaperPresetId;
  label: string;
  width: number;
  height: number;
  ratioLabel: string;
  supportsClockSpace?: boolean;
}

export const WALLPAPER_PRESETS: WallpaperPreset[] = [
  {
    id: 'phone',
    label: 'Phone',
    width: 1290,
    height: 2796,
    ratioLabel: '9:19.5',
    supportsClockSpace: true,
  },
  {
    id: 'desktop',
    label: 'Desktop',
    width: 2560,
    height: 1440,
    ratioLabel: '16:9',
  },
  {
    id: 'tablet',
    label: 'Tablet',
    width: 2048,
    height: 2732,
    ratioLabel: '3:4',
  },
  {
    id: 'ultrawide',
    label: 'Ultrawide',
    width: 3440,
    height: 1440,
    ratioLabel: '21:9',
  },
];

export interface ExportOptions {
  scope: 'full' | 'view';
  scale: 1 | 2;
  background: 'paper' | 'transparent';
  boardBackground?: BoardBackground;
  boardTitle: string;
  items: BoardItem[];
  worldElement: HTMLElement;
  viewportElement: HTMLElement;
  viewport: ViewportState;
}

export interface WallpaperExportOptions {
  preset: WallpaperPreset;
  fit: 'fit' | 'fill';
  clockSafeTop: boolean;
  boardBackground?: BoardBackground;
  boardTitle: string;
  items: BoardItem[];
  worldElement: HTMLElement;
}

export interface ExportResult {
  ok: true;
  filename: string;
}

export interface ExportError {
  ok: false;
  reason: 'cors' | 'empty' | 'failed';
  message: string;
  taintedUrls?: string[];
}

function sanitizeFileName(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'vision-board'
  );
}

export function findUncachedExternalImages(items: BoardItem[]): string[] {
  const origin = window.location.origin;
  const risky: string[] = [];
  for (const item of items) {
    if (item.type !== 'image' || item.deletedAt) continue;
    const src = item.props.src;
    if (src.startsWith('http://') || src.startsWith('https://')) {
      try {
        const u = new URL(src);
        if (u.origin !== origin) {
          risky.push(src);
        }
      } catch {
        // ignore
      }
    }
  }
  return Array.from(new Set(risky));
}

async function inlineSameOriginImages(root: HTMLElement): Promise<void> {
  const origin = window.location.origin;

  const toDataUrl = async (rawSrc: string): Promise<string | null> => {
    let resolvedUrl: URL | null = null;
    try {
      resolvedUrl = new URL(rawSrc, origin);
    } catch {
      return null;
    }
    if (resolvedUrl.origin !== origin) return null;
    try {
      const res = await fetch(resolvedUrl.href, { credentials: 'include' });
      if (!res.ok) return null;
      const blob = await res.blob();
      return await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('read failed'));
        reader.readAsDataURL(blob);
      });
    } catch {
      return null;
    }
  };

  const imgs = Array.from(root.querySelectorAll('img'));
  const svgImages = Array.from(root.querySelectorAll('image'));

  await Promise.all([
    ...imgs.map(async (img) => {
      const rawSrc = img.getAttribute('src') || img.src;
      if (rawSrc && !rawSrc.startsWith('data:')) {
        const dataUrl = await toDataUrl(rawSrc);
        if (dataUrl) img.src = dataUrl;
      }
      img.decoding = 'sync';
      if (!img.complete) {
        await new Promise<void>((resolve) => {
          img.addEventListener('load', () => resolve(), { once: true });
          img.addEventListener('error', () => resolve(), { once: true });
        });
      }
      await img.decode().catch(() => {});
    }),
    // Also inline SVG <image> hrefs used by Heart / Star shape stickers
    ...svgImages.map(async (el) => {
      const rawHref = el.getAttribute('href') || el.getAttributeNS('http://www.w3.org/1999/xlink', 'href');
      if (!rawHref || rawHref.startsWith('data:')) return;
      const dataUrl = await toDataUrl(rawHref);
      if (dataUrl) {
        el.setAttribute('href', dataUrl);
      }
    }),
  ]);
}

function getBoardPaperStyle(bg: BoardBackground, dotScale = 1): {
  color: string;
  image?: string;
  size?: string;
} {
  const dot = (1.25 * dotScale).toFixed(2);
  const gap = Math.round(24 * dotScale);
  const gridGap = Math.round(28 * dotScale);
  const kraftGap = Math.round(22 * dotScale);
  switch (bg) {
    case 'plain':
      return { color: '#FBF8F3' };
    case 'grid':
      return {
        color: '#FBF8F3',
        image:
          'linear-gradient(to right, rgba(220,211,198,0.48) 1px, transparent 1px), linear-gradient(to bottom, rgba(220,211,198,0.48) 1px, transparent 1px)',
        size: `${gridGap}px ${gridGap}px`,
      };
    case 'kraft':
      return {
        color: '#EFE5D5',
        image: `radial-gradient(rgba(116,106,98,0.16) ${dot}px, transparent ${dot}px)`,
        size: `${kraftGap}px ${kraftGap}px`,
      };
    case 'blush':
      return {
        color: '#F9EFEF',
        image: `radial-gradient(rgba(158,88,97,0.18) ${dot}px, transparent ${dot}px)`,
        size: `${gap}px ${gap}px`,
      };
    case 'dotted':
    default:
      return {
        color: '#FBF8F3',
        image: `radial-gradient(#DCD3C6 ${dot}px, transparent ${dot}px)`,
        size: `${gap}px ${gap}px`,
      };
  }
}

async function renderClonedStageToPng(params: {
  stageW: number;
  stageH: number;
  pixelRatio: number;
  paintPaper: boolean;
  boardBackground: BoardBackground;
  paperScale?: number;
  paperOffset?: { x: number; y: number };
  worldElement: HTMLElement;
  transform: string;
  filename: string;
  activeItems: BoardItem[];
}): Promise<ExportResult | ExportError> {
  const resolvedBg = getBoardPaperStyle(params.boardBackground, params.paperScale ?? 1);
  const bgColor = params.paintPaper ? resolvedBg.color : undefined;

  // Keep the hidden host clipped at (0,0) while keeping `stage` itself positioned at (0,0)
  // (putting `position: fixed; left: -99999px` on `stage` copies off-screen coords into the
  // SVG <foreignObject> inside html-to-image, producing a blank PNG!).
  const host = document.createElement('div');
  host.style.position = 'fixed';
  host.style.left = '0';
  host.style.top = '0';
  host.style.width = '0';
  host.style.height = '0';
  host.style.overflow = 'hidden';
  host.style.pointerEvents = 'none';
  host.style.zIndex = '-1';
  host.setAttribute('aria-hidden', 'true');

  const stage = document.createElement('div');
  stage.style.position = 'relative';
  stage.style.left = '0';
  stage.style.top = '0';
  stage.style.margin = '0';
  stage.style.padding = '0';
  stage.style.width = `${params.stageW}px`;
  stage.style.height = `${params.stageH}px`;
  stage.style.overflow = 'hidden';
  stage.style.pointerEvents = 'none';
  if (params.paintPaper) {
    stage.style.backgroundColor = resolvedBg.color;
    if (resolvedBg.image) {
      stage.style.backgroundImage = resolvedBg.image;
      stage.style.backgroundSize = resolvedBg.size ?? '24px 24px';
      if (params.paperOffset) {
        stage.style.backgroundPosition = `${params.paperOffset.x}px ${params.paperOffset.y}px`;
      }
    }
  }

  const clone = params.worldElement.cloneNode(true) as HTMLElement;
  clone.style.position = 'absolute';
  clone.style.left = '0';
  clone.style.top = '0';
  clone.style.width = `${params.stageW}px`;
  clone.style.height = `${params.stageH}px`;
  clone.style.overflow = 'visible';
  clone.style.transformOrigin = '0 0';
  clone.style.transform = params.transform;

  // Strip UI-only selection rings, handles, and collaborator overlays from cloned DOM
  clone.querySelectorAll('[data-export-ignore="true"]').forEach((el) => el.remove());
  // Reset outlines and convert translate3d -> 2D translate so Safari/Chromium render every layer in <foreignObject>
  clone.querySelectorAll<HTMLElement>('[data-board-item]').forEach((el) => {
    el.style.outline = 'none';
    if (el.style.transform && el.style.transform.includes('translate3d(')) {
      el.style.transform = el.style.transform.replace(
        /translate3d\(([^,]+),\s*([^,]+),\s*[^)]+\)/g,
        'translate($1, $2)',
      );
    }
  });

  stage.appendChild(clone);
  host.appendChild(stage);
  document.body.appendChild(host);

  try {
    await inlineSameOriginImages(stage);
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

    const dataUrl = await toPng(stage, {
      cacheBust: false,
      pixelRatio: params.pixelRatio,
      width: params.stageW,
      height: params.stageH,
      backgroundColor: bgColor,
      skipAutoScale: true,
      style: {
        position: 'relative',
        left: '0',
        top: '0',
        margin: '0',
        transform: 'none',
      },
    });

    const link = document.createElement('a');
    link.download = params.filename;
    link.href = dataUrl;
    document.body.appendChild(link);
    link.click();
    link.remove();
    return { ok: true, filename: params.filename };
  } catch (err) {
    const risky = findUncachedExternalImages(params.activeItems);
    const msg = err instanceof Error ? err.message : '';
    if (
      risky.length > 0 ||
      msg.toLowerCase().includes('taint') ||
      msg.toLowerCase().includes('security')
    ) {
      return {
        ok: false,
        reason: 'cors',
        message:
          'One or more linked external images block cross-origin export. Cache them to your board first, or replace them with uploaded files.',
        taintedUrls: risky,
      };
    }
    return {
      ok: false,
      reason: 'failed',
      message: 'Could not generate the PNG export right now. Please try again.',
    };
  } finally {
    host.remove();
  }
}

export async function exportBoardToPng(opts: ExportOptions): Promise<ExportResult | ExportError> {
  const activeItems = opts.items.filter((i) => !i.deletedAt);
  if (opts.scope === 'full' && activeItems.length === 0) {
    return {
      ok: false,
      reason: 'empty',
      message: 'Add at least one piece to your board before exporting.',
    };
  }

  await document.fonts.ready;

  const isFull = opts.scope === 'full';
  const bounds = isFull
    ? computeContentBounds(activeItems, 72)
    : {
        x: 0,
        y: 0,
        width: opts.viewportElement.clientWidth || 1200,
        height: opts.viewportElement.clientHeight || 800,
      };
  const stageW = Math.ceil(bounds.width);
  const stageH = Math.ceil(bounds.height);

  // Clamp pixelRatio so oversized boards don't exceed browser max canvas dimensions (e.g. Safari 4096px)
  const maxCanvasSide = 4096;
  const maxSafeRatio = Math.min(opts.scale, maxCanvasSide / Math.max(1, stageW, stageH));
  const effectiveRatio = Math.max(0.5, Number(maxSafeRatio.toFixed(2)));

  return renderClonedStageToPng({
    stageW,
    stageH,
    pixelRatio: effectiveRatio,
    paintPaper: opts.background === 'paper',
    boardBackground: opts.boardBackground ?? 'dotted',
    paperOffset: isFull ? undefined : { x: opts.viewport.x, y: opts.viewport.y },
    worldElement: opts.worldElement,
    transform: isFull
      ? `translate(${-bounds.x}px, ${-bounds.y}px) scale(1)`
      : `translate(${opts.viewport.x}px, ${opts.viewport.y}px) scale(${opts.viewport.zoom})`,
    filename: `${sanitizeFileName(opts.boardTitle)}-${opts.scale}x.png`,
    activeItems,
  });
}

export function computeWallpaperLayout(
  items: BoardItem[],
  preset: WallpaperPreset,
  fit: 'fit' | 'fill',
  clockSafeTop: boolean,
): { scale: number; tx: number; ty: number; bounds: { x: number; y: number; width: number; height: number } } {
  const pad = fit === 'fit' ? 48 : 20;
  const bounds = computeContentBounds(items, pad);
  const topInset =
    preset.supportsClockSpace && clockSafeTop
      ? Math.round(preset.height * 0.24)
      : Math.round(preset.height * (fit === 'fit' ? 0.08 : 0.02));
  const sideInset = Math.round(preset.width * (fit === 'fit' ? 0.07 : 0.02));
  const bottomInset = Math.round(preset.height * (fit === 'fit' ? 0.08 : 0.02));

  const availW = Math.max(100, preset.width - sideInset * 2);
  const availH = Math.max(100, preset.height - topInset - bottomInset);
  const scale =
    fit === 'fit'
      ? Math.min(availW / bounds.width, availH / bounds.height)
      : Math.max(availW / bounds.width, availH / bounds.height);

  const tx = sideInset + (availW - bounds.width * scale) / 2 - bounds.x * scale;
  const ty = topInset + (availH - bounds.height * scale) / 2 - bounds.y * scale;
  return { scale, tx, ty, bounds };
}

export async function exportWallpaperToPng(
  opts: WallpaperExportOptions,
): Promise<ExportResult | ExportError> {
  const activeItems = opts.items.filter((i) => !i.deletedAt);
  if (activeItems.length === 0) {
    return {
      ok: false,
      reason: 'empty',
      message: 'Add at least one piece to your board before exporting a wallpaper.',
    };
  }

  await document.fonts.ready;

  const { scale, tx, ty } = computeWallpaperLayout(
    activeItems,
    opts.preset,
    opts.fit,
    opts.clockSafeTop,
  );
  // Scale dot/grid texture proportionally so wallpapers stay crisp and understated
  const paperScale = opts.preset.width >= 2000 ? 1.5 : 1.35;

  return renderClonedStageToPng({
    stageW: opts.preset.width,
    stageH: opts.preset.height,
    pixelRatio: 1,
    paintPaper: true,
    boardBackground: opts.boardBackground ?? 'dotted',
    paperScale,
    worldElement: opts.worldElement,
    transform: `translate(${tx.toFixed(2)}px, ${ty.toFixed(2)}px) scale(${scale.toFixed(4)})`,
    filename: `${sanitizeFileName(opts.boardTitle)}-${opts.preset.id}-${opts.preset.width}x${opts.preset.height}.png`,
    activeItems,
  });
}
