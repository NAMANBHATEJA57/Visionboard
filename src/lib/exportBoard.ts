import { toPng } from 'html-to-image';
import { computeContentBounds, type ViewportState } from '@shared/geometry';
import type { BoardBackground, BoardItem } from '@shared/types';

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
  const imgs = Array.from(root.querySelectorAll('img'));
  await Promise.all(
    imgs.map(async (img) => {
      const rawSrc = img.getAttribute('src') || img.src;
      if (!rawSrc || rawSrc.startsWith('data:')) {
        img.decoding = 'sync';
        await img.decode().catch(() => {});
        return;
      }

      let resolvedUrl: URL | null = null;
      try {
        resolvedUrl = new URL(rawSrc, origin);
      } catch {
        resolvedUrl = null;
      }

      if (resolvedUrl && resolvedUrl.origin === origin) {
        try {
          const res = await fetch(resolvedUrl.href, { credentials: 'include' });
          if (res.ok) {
            const blob = await res.blob();
            const dataUrl = await new Promise<string>((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => resolve(String(reader.result));
              reader.onerror = () => reject(new Error('read failed'));
              reader.readAsDataURL(blob);
            });
            img.src = dataUrl;
          }
        } catch {
          // Keep original src if inline fetch fails
        }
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
  );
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

  const bgStyles: Record<BoardBackground, { color: string; image?: string; size?: string }> = {
    dotted: {
      color: '#FBF8F3',
      image: 'radial-gradient(#DCD3C6 1.25px, transparent 1.25px)',
      size: '24px 24px',
    },
    plain: { color: '#FBF8F3' },
    grid: {
      color: '#FBF8F3',
      image:
        'linear-gradient(to right, rgba(220,211,198,0.45) 1px, transparent 1px), linear-gradient(to bottom, rgba(220,211,198,0.45) 1px, transparent 1px)',
      size: '28px 28px',
    },
    kraft: {
      color: '#EFE6D8',
      image: 'radial-gradient(rgba(142,130,119,0.22) 1px, transparent 1px)',
      size: '22px 22px',
    },
    blush: {
      color: '#F8EEEE',
      image: 'radial-gradient(rgba(201,139,144,0.25) 1.15px, transparent 1.15px)',
      size: '24px 24px',
    },
  };
  const resolvedBg = bgStyles[opts.boardBackground ?? 'dotted'];
  const bgColor = opts.background === 'paper' ? resolvedBg.color : undefined;

  const stageW = Math.ceil(bounds.width);
  const stageH = Math.ceil(bounds.height);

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
  stage.style.width = `${stageW}px`;
  stage.style.height = `${stageH}px`;
  stage.style.overflow = 'hidden';
  stage.style.pointerEvents = 'none';
  if (opts.background === 'paper') {
    stage.style.backgroundColor = resolvedBg.color;
    if (resolvedBg.image) {
      stage.style.backgroundImage = resolvedBg.image;
      stage.style.backgroundSize = resolvedBg.size ?? '24px 24px';
      if (!isFull) {
        stage.style.backgroundPosition = `${opts.viewport.x}px ${opts.viewport.y}px`;
      }
    }
  }

  const clone = opts.worldElement.cloneNode(true) as HTMLElement;
  clone.style.position = 'absolute';
  clone.style.left = '0';
  clone.style.top = '0';
  clone.style.width = `${stageW}px`;
  clone.style.height = `${stageH}px`;
  clone.style.overflow = 'visible';
  clone.style.transformOrigin = '0 0';

  if (isFull) {
    clone.style.transform = `translate(${-bounds.x}px, ${-bounds.y}px) scale(1)`;
  } else {
    clone.style.transform = `translate(${opts.viewport.x}px, ${opts.viewport.y}px) scale(${opts.viewport.zoom})`;
  }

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

    // Clamp pixelRatio so oversized boards don't exceed browser max canvas dimensions (e.g. Safari 4096px)
    const maxCanvasSide = 4096;
    const maxSafeRatio = Math.min(
      opts.scale,
      maxCanvasSide / Math.max(1, stageW, stageH),
    );
    const effectiveRatio = Math.max(0.5, Number(maxSafeRatio.toFixed(2)));

    const dataUrl = await toPng(stage, {
      cacheBust: false,
      pixelRatio: effectiveRatio,
      width: stageW,
      height: stageH,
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
    host.remove();
  }
}
