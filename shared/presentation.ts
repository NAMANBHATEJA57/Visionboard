import { computeContentBounds, fitBoundsToViewport, type ViewportState } from './geometry.js';
import { getItemDisplayName } from './itemMeta.js';
import type { BoardItem } from './types.js';

export interface PresentationStop {
  id: string;
  label: string;
  kind: 'overview' | 'item';
  itemId?: string;
  bounds: { x: number; y: number; width: number; height: number };
}

/**
 * Builds presentation stops in natural reading order (top-to-bottom bands, left-to-right).
 * Always starts with a Full Board Overview stop.
 * If the user had items selected when entering Presentation Mode, steps through those;
 * otherwise steps through visible focal pieces (skipping decorative doodles and empty labels).
 */
export function buildPresentationStops(
  items: BoardItem[],
  selectedIds: string[] = [],
): PresentationStop[] {
  const visible = items.filter((i) => !i.deletedAt && !i.props.hidden);
  if (visible.length === 0) {
    return [
      {
        id: 'overview',
        label: 'Board overview',
        kind: 'overview',
        bounds: { x: 0, y: 0, width: 1200, height: 800 },
      },
    ];
  }

  const overview: PresentationStop = {
    id: 'overview',
    label: 'Board overview',
    kind: 'overview',
    bounds: computeContentBounds(visible, 68),
  };

  const selectedSet = new Set(selectedIds);
  const chosen =
    selectedSet.size > 0
      ? visible.filter((i) => selectedSet.has(i.id))
      : visible.filter((i) => {
          if (i.type === 'doodle') return false;
          if (i.type === 'text' && !i.props.text.trim()) return false;
          if (i.type === 'note' && !i.props.text.trim()) return false;
          return true;
        });

  // Sort by gentle 140px vertical bands so slightly tilted rows read left-to-right naturally
  const sorted = [...chosen].sort((a, b) => {
    const bandA = Math.round((a.y + a.height / 2) / 140);
    const bandB = Math.round((b.y + b.height / 2) / 140);
    if (bandA !== bandB) return bandA - bandB;
    return a.x + a.width / 2 - (b.x + b.width / 2);
  });

  const itemStops: PresentationStop[] = sorted.map((item) => ({
    id: `stop-${item.id}`,
    label: getItemDisplayName(item),
    kind: 'item',
    itemId: item.id,
    bounds: computeContentBounds([item], item.type === 'title_cutout' ? 64 : 88),
  }));

  return [overview, ...itemStops];
}

export function getViewportForStop(
  stop: PresentationStop,
  width: number,
  height: number,
): ViewportState {
  const isCompact = width < 768;
  const insets =
    stop.kind === 'overview'
      ? isCompact
        ? { top: 40, right: 20, bottom: 92, left: 20 }
        : { top: 44, right: 48, bottom: 96, left: 48 }
      : isCompact
        ? { top: 56, right: 24, bottom: 108, left: 24 }
        : { top: 64, right: 96, bottom: 112, left: 96 };
  return fitBoundsToViewport(stop.bounds, width, height, insets);
}
