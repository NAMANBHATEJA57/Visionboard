import type { BoardBackground, BoardItem, ItemType } from './types.js';

export function normalizeTag(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9-_]/g, '')
    .slice(0, 24);
}

export function normalizeTags(tags: string[] | undefined): string[] {
  if (!tags || tags.length === 0) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const t of tags) {
    const clean = normalizeTag(t);
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
    if (out.length >= 10) break;
  }
  return out;
}

export function getItemTypeLabel(type: ItemType): string {
  switch (type) {
    case 'image':
      return 'Photo';
    case 'note':
      return 'Note';
    case 'text':
      return 'Text';
    case 'doodle':
      return 'Doodle';
    case 'title_cutout':
      return 'Title';
    case 'stamp':
      return 'Stamp';
  }
}

export function getItemDisplayName(item: BoardItem): string {
  const custom = item.props.name?.trim();
  if (custom) return custom;

  switch (item.type) {
    case 'note': {
      const firstLine = item.props.text.split('\n').map((l) => l.trim()).find(Boolean);
      return firstLine ? firstLine.slice(0, 40) : 'Empty note';
    }
    case 'text': {
      const firstLine = item.props.text.split('\n').map((l) => l.trim()).find(Boolean);
      return firstLine ? firstLine.slice(0, 40) : 'Text label';
    }
    case 'image': {
      if (item.props.caption.trim()) return item.props.caption.trim().slice(0, 40);
      if (item.props.alt.trim()) return item.props.alt.trim().slice(0, 40);
      return item.props.frameStyle === 'sticker'
        ? 'Sticker'
        : item.props.frameStyle === 'polaroid'
          ? 'Polaroid'
          : 'Photo';
    }
    case 'title_cutout':
      return item.props.text.trim() || 'Cutout title';
    case 'stamp':
      return item.props.text.trim() || 'Stamp';
    case 'doodle':
      return `${item.props.kind.charAt(0).toUpperCase()}${item.props.kind.slice(1)} doodle`;
  }
}

export function getItemSearchText(item: BoardItem): string {
  const parts: string[] = [item.props.name ?? ''];
  if (item.props.tags?.length) parts.push(...item.props.tags);
  switch (item.type) {
    case 'note':
      parts.push(item.props.text);
      break;
    case 'text':
      parts.push(item.props.text);
      break;
    case 'image':
      parts.push(item.props.caption, item.props.alt, item.props.frameStyle);
      break;
    case 'title_cutout':
      parts.push(item.props.text);
      break;
    case 'stamp':
      parts.push(item.props.text, item.props.kind);
      break;
    case 'doodle':
      parts.push(item.props.kind, 'doodle');
      break;
  }
  return parts.join(' ').toLowerCase();
}

export function itemMatchesFilters(
  item: BoardItem,
  query: string,
  typeFilter: ItemType | 'all',
  tagFilters: string[],
): boolean {
  if (typeFilter !== 'all' && item.type !== typeFilter) return false;
  if (tagFilters.length > 0) {
    const itemTags = new Set(item.props.tags ?? []);
    for (const req of tagFilters) {
      if (!itemTags.has(req)) return false;
    }
  }
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return getItemSearchText(item).includes(q);
}

export function collectBoardTags(items: BoardItem[]): Array<{ tag: string; count: number }> {
  const counts = new Map<string, number>();
  for (const item of items) {
    if (item.deletedAt) continue;
    for (const t of item.props.tags ?? []) {
      counts.set(t, (counts.get(t) ?? 0) + 1);
    }
  }
  return Array.from(counts.entries())
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
}

export interface BoardVersionDiff {
  added: number;
  removed: number;
  modified: number;
  titleChanged: boolean;
  backgroundChanged: boolean;
  fromTitle: string;
  toTitle: string;
  fromBackground: BoardBackground;
  toBackground: BoardBackground;
}

export function computeBoardDiff(
  current: { title: string; backgroundStyle: BoardBackground; items: BoardItem[] },
  target: { title: string; backgroundStyle: BoardBackground; items: BoardItem[] },
): BoardVersionDiff {
  const curMap = new Map(current.items.filter((i) => !i.deletedAt).map((i) => [i.id, i]));
  const tgtMap = new Map(target.items.filter((i) => !i.deletedAt).map((i) => [i.id, i]));

  let added = 0;
  let removed = 0;
  let modified = 0;

  for (const [id, tItem] of tgtMap) {
    const cItem = curMap.get(id);
    if (!cItem) {
      added++;
      continue;
    }
    const changed =
      Math.round(cItem.x) !== Math.round(tItem.x) ||
      Math.round(cItem.y) !== Math.round(tItem.y) ||
      Math.round(cItem.width) !== Math.round(tItem.width) ||
      Math.round(cItem.height) !== Math.round(tItem.height) ||
      Number(cItem.rotation.toFixed(1)) !== Number(tItem.rotation.toFixed(1)) ||
      cItem.zIndex !== tItem.zIndex ||
      JSON.stringify(cItem.props) !== JSON.stringify(tItem.props);
    if (changed) modified++;
  }

  for (const id of curMap.keys()) {
    if (!tgtMap.has(id)) removed++;
  }

  return {
    added,
    removed,
    modified,
    titleChanged: current.title !== target.title,
    backgroundChanged: current.backgroundStyle !== target.backgroundStyle,
    fromTitle: current.title,
    toTitle: target.title,
    fromBackground: current.backgroundStyle,
    toBackground: target.backgroundStyle,
  };
}

export function formatDiffSummary(diff: BoardVersionDiff): string {
  const parts: string[] = [];
  if (diff.added > 0) parts.push(`add ${diff.added} ${diff.added === 1 ? 'piece' : 'pieces'}`);
  if (diff.removed > 0) parts.push(`remove ${diff.removed} ${diff.removed === 1 ? 'piece' : 'pieces'}`);
  if (diff.modified > 0) parts.push(`update ${diff.modified} ${diff.modified === 1 ? 'piece' : 'pieces'}`);
  if (diff.titleChanged) parts.push(`rename the board to “${diff.toTitle}”`);
  if (diff.backgroundChanged) parts.push(`change paper to ${diff.toBackground}`);
  if (parts.length === 0) {
    return 'This version matches your current board.';
  }
  const joined =
    parts.length === 1
      ? parts[0]
      : `${parts.slice(0, -1).join(', ')}, and ${parts[parts.length - 1]}`;
  return `Restoring will ${joined}. Your current board will be saved as a safety snapshot first so you can return anytime.`;
}
