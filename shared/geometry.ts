export interface ViewportState {
  x: number;
  y: number;
  zoom: number;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export const MIN_ZOOM = 0.25;
export const MAX_ZOOM = 3;

export function clampZoom(zoom: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Number.isFinite(zoom) ? zoom : 1));
}

export function screenToWorld(
  screenX: number,
  screenY: number,
  viewport: ViewportState,
): { x: number; y: number } {
  return {
    x: (screenX - viewport.x) / viewport.zoom,
    y: (screenY - viewport.y) / viewport.zoom,
  };
}

export function worldToScreen(
  worldX: number,
  worldY: number,
  viewport: ViewportState,
): { x: number; y: number } {
  return {
    x: worldX * viewport.zoom + viewport.x,
    y: worldY * viewport.zoom + viewport.y,
  };
}

export function zoomAroundPoint(
  viewport: ViewportState,
  screenX: number,
  screenY: number,
  nextZoomRaw: number,
): ViewportState {
  const nextZoom = clampZoom(nextZoomRaw);
  const world = screenToWorld(screenX, screenY, viewport);
  return {
    zoom: nextZoom,
    x: screenX - world.x * nextZoom,
    y: screenY - world.y * nextZoom,
  };
}

export function getRotatedItemBounds(item: {
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
}): { minX: number; minY: number; maxX: number; maxY: number } {
  const cx = item.x + item.width / 2;
  const cy = item.y + item.height / 2;
  const rad = (item.rotation * Math.PI) / 180;
  const cos = Math.abs(Math.cos(rad));
  const sin = Math.abs(Math.sin(rad));
  const hw = (item.width * cos + item.height * sin) / 2;
  const hh = (item.width * sin + item.height * cos) / 2;
  return { minX: cx - hw, minY: cy - hh, maxX: cx + hw, maxY: cy + hh };
}

export function computeContentBounds(
  items: Array<{ x: number; y: number; width: number; height: number; rotation: number }>,
  padding = 64,
): Rect {
  if (items.length === 0) {
    return { x: 0, y: 0, width: 1200, height: 800 };
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const item of items) {
    const b = getRotatedItemBounds(item);
    if (b.minX < minX) minX = b.minX;
    if (b.minY < minY) minY = b.minY;
    if (b.maxX > maxX) maxX = b.maxX;
    if (b.maxY > maxY) maxY = b.maxY;
  }
  return {
    x: minX - padding,
    y: minY - padding,
    width: Math.max(100, maxX - minX + padding * 2),
    height: Math.max(100, maxY - minY + padding * 2),
  };
}

export function fitBoundsToViewport(
  bounds: Rect,
  containerWidth: number,
  containerHeight: number,
  insets = { top: 72, right: 48, bottom: 72, left: 88 },
): ViewportState {
  const availW = Math.max(200, containerWidth - insets.left - insets.right);
  const availH = Math.max(200, containerHeight - insets.top - insets.bottom);
  const zoom = clampZoom(Math.min(availW / bounds.width, availH / bounds.height, 1.15));
  const cx = bounds.x + bounds.width / 2;
  const cy = bounds.y + bounds.height / 2;
  const targetScreenX = insets.left + availW / 2;
  const targetScreenY = insets.top + availH / 2;
  return {
    zoom,
    x: targetScreenX - cx * zoom,
    y: targetScreenY - cy * zoom,
  };
}

export function computeAngleDeg(
  cx: number,
  cy: number,
  px: number,
  py: number,
): number {
  return (Math.atan2(py - cy, px - cx) * 180) / Math.PI;
}

/**
 * Resizes a possibly-rotated rectangle when dragging a corner handle (`nw`, `ne`, `sw`, `se`)
 * by delta `(dx, dy)` in world space, keeping the opposite corner anchored.
 */
export function resizeRotatedRect(
  orig: { x: number; y: number; width: number; height: number; rotation: number },
  handle: 'nw' | 'ne' | 'sw' | 'se',
  worldDx: number,
  worldDy: number,
  lockAspect: boolean,
  minSize = 48,
): { x: number; y: number; width: number; height: number } {
  const rad = (orig.rotation * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  // Rotate world delta into item's local axis space
  const localDx = worldDx * cos + worldDy * sin;
  const localDy = -worldDx * sin + worldDy * cos;

  const signX = handle.includes('e') ? 1 : -1;
  const signY = handle.includes('s') ? 1 : -1;

  let nextW = Math.max(minSize, orig.width + signX * localDx);
  let nextH = Math.max(minSize, orig.height + signY * localDy);

  if (lockAspect && orig.height > 0) {
    const ratio = orig.width / orig.height;
    if (Math.abs(localDx) >= Math.abs(localDy)) {
      nextH = Math.max(minSize, nextW / ratio);
      nextW = nextH * ratio;
    } else {
      nextW = Math.max(minSize, nextH * ratio);
      nextH = nextW / ratio;
    }
  }

  const dW = nextW - orig.width;
  const dH = nextH - orig.height;

  // Shift center in local coordinates so opposite corner stays fixed
  const localShiftX = (signX * dW) / 2;
  const localShiftY = (signY * dH) / 2;
  const worldShiftX = localShiftX * cos - localShiftY * sin;
  const worldShiftY = localShiftX * sin + localShiftY * cos;

  const origCx = orig.x + orig.width / 2;
  const origCy = orig.y + orig.height / 2;
  const nextCx = origCx + worldShiftX;
  const nextCy = origCy + worldShiftY;

  return {
    x: nextCx - nextW / 2,
    y: nextCy - nextH / 2,
    width: nextW,
    height: nextH,
  };
}
