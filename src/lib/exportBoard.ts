import { toPng } from 'html-to-image';
import { computeContentBounds, type ViewportState } from '@shared/geometry';
import type { BoardItem } from '@shared/types';

export interface ExportOptions {
  scope: 'full' | 'view';
  scale: 1 | 2;
  background: 'paper' | 'transparent';
  boardTitle: string;
  items: BoardItem[];
  worldElement: HTMLElement;
  viewportElement: HTMLElement;
  viewport: ViewportState;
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

  const bgColor = opts.background === 'paper' ? '#FBF8F3' : undefined;

  // Build an off-screen export wrapper so zoom/selection handles/cursors never appear in the PNG
  const stage = document.createElement('div');
  stage.style.position = 'fixed';
  stage.style.left = '-99999px';
  stage.style.top = '0';
  stage.style.width = `${Math.ceil(bounds.width)}px`;
  stage.style.height = `${Math.ceil(bounds.height)}px`;
  stage.style.overflow = 'hidden';
  stage.style.pointerEvents = 'none';
  if (opts.background === 'paper') {
    stage.style.backgroundColor = '#FBF8F3';
    stage.style.backgroundImage = 'radial-gradient(#DCD3C6 1.25px, transparent 1.25px)';
    stage.style.backgroundSize = '24px 24px';
  }

  const clone = opts.worldElement.cloneNode(true) as HTMLElement;
  clone.style.position = 'absolute';
  clone.style.left = '0';
  clone.style.top = '0';
  clone.style.transformOrigin = '0 0';

  if (isFull) {
    clone.style.transform = `translate3d(${-bounds.x}px, ${-bounds.y}px, 0) scale(1)`;
  } else {
    clone.style.transform = `translate3d(${opts.viewport.x}px, ${opts.viewport.y}px, 0) scale(${opts.viewport.zoom})`;
  }

  // Strip UI-only selection rings, handles, and collaborator overlays from cloned DOM
  clone.querySelectorAll('[data-export-ignore="true"]').forEach((el) => el.remove());
  // Also unwrap active focus/selected outline rings
  clone.querySelectorAll<HTMLElement>('[data-board-item]').forEach((el) => {
    el.style.outline = 'none';
  });

  stage.appendChild(clone);
  document.body.appendChild(stage);

  try {
    // Allow cloned images to finish settling
    const imgs = Array.from(stage.querySelectorAll('img'));
    await Promise.all(
      imgs.map((img) =>
        img.complete
          ? Promise.resolve()
          : new Promise<void>((resolve) => {
              img.addEventListener('load', () => resolve(), { once: true });
              img.addEventListener('error', () => resolve(), { once: true });
            }),
      ),
    );

    // Clamp pixelRatio so oversized boards don't exceed browser max canvas dimensions (e.g. Safari 4096px)
    const maxCanvasSide = 4096;
    const maxSafeRatio = Math.min(
      opts.scale,
      maxCanvasSide / Math.max(1, bounds.width, bounds.height),
    );
    const effectiveRatio = Math.max(0.5, Number(maxSafeRatio.toFixed(2)));

    const dataUrl = await toPng(stage, {
      cacheBust: false,
      pixelRatio: effectiveRatio,
      width: Math.ceil(bounds.width),
      height: Math.ceil(bounds.height),
      backgroundColor: bgColor,
      skipAutoScale: true,
    });

    const filename = `${sanitizeFileName(opts.boardTitle)}-${opts.scale}x.png`;
    const link = document.createElement('a');
    link.download = filename;
    link.href = dataUrl;
    document.body.appendChild(link);
    link.click();
    link.remove();
    return { ok: true, filename };
  } catch (err) {
    const risky = findUncachedExternalImages(activeItems);
    const msg = err instanceof Error ? err.message : '';
    if (risky.length > 0 || msg.toLowerCase().includes('taint') || msg.toLowerCase().includes('security')) {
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
    stage.remove();
  }
}
