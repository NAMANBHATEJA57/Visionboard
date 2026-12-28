import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Copy,
  DotsSixVertical,
  Eye,
  EyeSlash,
  LockSimple,
  LockSimpleOpen,
  MagnifyingGlass,
  PencilSimple,
  Stack,
  Trash,
  X,
} from '@phosphor-icons/react';
import { getItemDisplayName, getItemTypeLabel, itemMatchesFilters } from '@shared/itemMeta';
import type { BoardItem, ItemType } from '@shared/types';
import { sortByZIndex } from '@shared/zIndex';
import { useBoardStore } from '@/store/useBoardStore';

const TYPE_FILTERS: Array<{ id: ItemType | 'all'; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'image', label: 'Photos' },
  { id: 'note', label: 'Notes' },
  { id: 'text', label: 'Text' },
  { id: 'stamp', label: 'Stamps' },
  { id: 'doodle', label: 'Doodles' },
];

const NOTE_THUMB: Record<string, string> = {
  blush: '#F1D2D3',
  lavender: '#E1D7EE',
  butter: '#F8EBB8',
  sage: '#D3E1D3',
  cream: '#F7F1E5',
  mist: '#DAE5EC',
};

function LayerThumb({ item }: { item: BoardItem }) {
  if (item.type === 'image') {
    return (
      <img
        src={item.props.src}
        alt=""
        className="h-8 w-8 shrink-0 rounded-md border border-black/10 object-cover"
      />
    );
  }
  if (item.type === 'note') {
    return (
      <span
        aria-hidden="true"
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-black/10 text-[11px] font-bold"
        style={{ backgroundColor: NOTE_THUMB[item.props.color] ?? '#F8EBB8', color: '#2E2A26' }}
      >
        N
      </span>
    );
  }
  if (item.type === 'text') {
    return (
      <span
        aria-hidden="true"
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-black/10 text-sm font-bold"
        style={{ backgroundColor: '#FFFDF9', color: item.props.color, fontFamily: 'var(--font-serif)' }}
      >
        T
      </span>
    );
  }
  if (item.type === 'stamp') {
    return (
      <span
        aria-hidden="true"
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[8px] font-extrabold uppercase"
        style={{
          border: `1.5px dashed ${item.props.inkColor}`,
          color: item.props.inkColor,
          backgroundColor: '#FFFDF9',
        }}
      >
        27
      </span>
    );
  }
  if (item.type === 'title_cutout') {
    return (
      <span
        aria-hidden="true"
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-xs font-extrabold"
        style={{ backgroundColor: '#2E2A26', color: '#F8EBB8' }}
      >
        Aa
      </span>
    );
  }
  return (
    <span
      aria-hidden="true"
      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-black/10 text-xs font-bold"
      style={{ backgroundColor: '#FFFDF9', color: item.props.strokeColor }}
    >
      ✦
    </span>
  );
}

export function LayersPanel() {
  const activePanel = useBoardStore((s) => s.activePanel);
  const setActivePanel = useBoardStore((s) => s.setActivePanel);
  const items = useBoardStore((s) => s.items);
  const selectedIds = useBoardStore((s) => s.selectedIds);
  const searchQuery = useBoardStore((s) => s.searchQuery);
  const filterType = useBoardStore((s) => s.filterType);
  const setSearchQuery = useBoardStore((s) => s.setSearchQuery);
  const setFilterType = useBoardStore((s) => s.setFilterType);
  const clearSearchFilters = useBoardStore((s) => s.clearSearchFilters);
  const myRole = useBoardStore((s) => s.myRole);
  const isGuestPreview = useBoardStore((s) => s.isGuestPreview);
  const focusItem = useBoardStore((s) => s.focusItem);
  const setItemMeta = useBoardStore((s) => s.setItemMeta);
  const moveItemToVisualIndex = useBoardStore((s) => s.moveItemToVisualIndex);
  const duplicateItem = useBoardStore((s) => s.duplicateItem);
  const deleteItem = useBoardStore((s) => s.deleteItem);

  const isReadOnly = myRole === 'viewer' && !isGuestPreview;
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [nameDraft, setNameDraft] = useState('');
  const [dragId, setDragId] = useState<string | null>(null);
  const [dragStartIndex, setDragStartIndex] = useState<number | null>(null);
  const [dropIndex, setDropIndex] = useState<number | null>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const rowRefs = useRef<Map<string, HTMLLIElement>>(new Map());
  const dragCleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      dragCleanupRef.current?.();
      dragCleanupRef.current = null;
    };
  }, []);

  // Focus the built-in search input when opened via Ctrl/Cmd+F
  useEffect(() => {
    const onFocusSearch = () => {
      window.requestAnimationFrame(() => searchInputRef.current?.focus());
    };
    window.addEventListener('vb:focus-layer-search', onFocusSearch);
    return () => window.removeEventListener('vb:focus-layer-search', onFocusSearch);
  }, []);

  // Front-to-back order (highest zIndex at top)
  const frontToBack = useMemo(
    () => [...sortByZIndex(items.filter((i) => !i.deletedAt))].reverse(),
    [items],
  );
  const hasFilter = searchQuery.trim() !== '' || filterType !== 'all';
  const visibleLayers = useMemo(
    () =>
      hasFilter
        ? frontToBack.filter((i) => itemMatchesFilters(i, searchQuery, filterType, []))
        : frontToBack,
    [frontToBack, hasFilter, searchQuery, filterType],
  );

  // Scroll selected canvas item into view inside Layers panel
  const primarySelectedId = selectedIds.length === 1 ? selectedIds[0] : null;
  useEffect(() => {
    if (activePanel !== 'layers' || !primarySelectedId) return;
    const el = rowRefs.current.get(primarySelectedId);
    el?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [activePanel, primarySelectedId]);

  if (activePanel !== 'layers') return null;

  const commitRename = (item: BoardItem) => {
    const trimmed = nameDraft.trim();
    if (trimmed !== (item.props.name ?? '')) {
      setItemMeta(item.id, { name: trimmed });
    }
    setRenamingId(null);
  };

  // Pointer-based drag reorder (smooth across mouse, trackpad, iPad, and phones)
  const startPointerDrag = (item: BoardItem, e: React.PointerEvent) => {
    if (isReadOnly || hasFilter || !e.isPrimary) return;
    e.stopPropagation();
    e.preventDefault();
    const listEl = listRef.current;
    if (!listEl) return;

    const handle = e.currentTarget as HTMLElement;
    try {
      handle.setPointerCapture(e.pointerId);
    } catch {
      // ignore if capture is unsupported
    }
    const startIdx = frontToBack.findIndex((x) => x.id === item.id);
    setDragId(item.id);
    setDragStartIndex(startIdx);
    setDropIndex(startIdx);
    let currentTarget = startIdx;
    let lastClientY = e.clientY;
    let dragging = true;
    let rafId: number | null = null;

    const updateDropTarget = (clientY: number) => {
      const rows = Array.from(listEl.querySelectorAll<HTMLLIElement>('li[data-layer-idx]'));
      if (rows.length === 0) return;
      let nextIdx = rows.length - 1;
      for (let i = 0; i < rows.length; i++) {
        const rect = rows[i].getBoundingClientRect();
        if (clientY < rect.top + rect.height / 2) {
          nextIdx = i;
          break;
        }
      }
      currentTarget = nextIdx;
      setDropIndex(nextIdx);
    };

    const autoScrollStep = () => {
      if (!dragging) return;
      const rect = listEl.getBoundingClientRect();
      const edgeZone = 48;
      const baseSpeed = 8;
      let delta = 0;
      if (lastClientY < rect.top + edgeZone) {
        const ratio = Math.min(2, (rect.top + edgeZone - lastClientY) / edgeZone);
        delta = -Math.ceil(ratio * baseSpeed);
      } else if (lastClientY > rect.bottom - edgeZone) {
        const ratio = Math.min(2, (lastClientY - (rect.bottom - edgeZone)) / edgeZone);
        delta = Math.ceil(ratio * baseSpeed);
      }
      if (delta !== 0) {
        const prevScroll = listEl.scrollTop;
        listEl.scrollTop += delta;
        if (listEl.scrollTop !== prevScroll) {
          updateDropTarget(lastClientY);
        }
      }
      rafId = window.requestAnimationFrame(autoScrollStep);
    };

    const onMove = (ev: PointerEvent) => {
      lastClientY = ev.clientY;
      updateDropTarget(ev.clientY);
    };

    const onListScroll = () => {
      if (dragging) updateDropTarget(lastClientY);
    };

    const cleanup = () => {
      dragging = false;
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      listEl.removeEventListener('scroll', onListScroll);
      dragCleanupRef.current = null;
    };

    const onUp = (ev: PointerEvent) => {
      try {
        handle.releasePointerCapture(ev.pointerId);
      } catch {
        // ignore
      }
      cleanup();
      setDragId(null);
      setDragStartIndex(null);
      setDropIndex(null);
      if (currentTarget !== startIdx) {
        moveItemToVisualIndex(item.id, currentTarget);
      }
    };

    dragCleanupRef.current = cleanup;
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    listEl.addEventListener('scroll', onListScroll, { passive: true });
    rafId = window.requestAnimationFrame(autoScrollStep);
  };

  return (
    <aside
      data-export-ignore="true"
      aria-label="Layers, search and filter panel"
      className="popover-enter fixed right-0 bottom-0 left-0 flex max-h-[56dvh] flex-col rounded-t-2xl border-t lg:top-[72px] lg:right-4 lg:bottom-[76px] lg:left-auto lg:max-h-none lg:w-[324px] lg:rounded-2xl lg:border"
      style={{
        zIndex: 'var(--z-popover)',
        backgroundColor: 'var(--color-paper)',
        borderColor: 'var(--color-border)',
        boxShadow: 'var(--shadow-modal)',
        paddingBottom: 'max(8px, env(safe-area-inset-bottom))',
      }}
    >
      {/* Mobile sheet grabber */}
      <div className="flex justify-center pt-2 lg:hidden" aria-hidden="true">
        <span className="h-1 w-9 rounded-full" style={{ backgroundColor: 'var(--color-border-strong)', opacity: 0.4 }} />
      </div>

      <div
        className="flex items-center justify-between border-b px-3.5 py-2.5"
        style={{ borderColor: 'var(--color-border)' }}
      >
        <div className="flex items-center gap-2">
          <Stack size={16} weight="bold" aria-hidden="true" style={{ color: 'var(--color-ink)' }} />
          <h2 className="m-0 text-sm font-bold" style={{ color: 'var(--color-ink)' }}>
            Layers
          </h2>
          <span
            className="rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums"
            style={{ backgroundColor: 'var(--color-pastel-cream)', color: 'var(--color-ink-muted)' }}
          >
            {hasFilter ? `${visibleLayers.length}/${frontToBack.length}` : frontToBack.length}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setActivePanel('none')}
          aria-label="Close layers panel"
          className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-black/5"
          style={{ color: 'var(--color-ink-muted)' }}
        >
          <X size={16} aria-hidden="true" />
        </button>
      </div>

      {/* Combined search & type filters */}
      {frontToBack.length > 0 && (
        <div className="space-y-2 border-b p-2.5" style={{ borderColor: 'var(--color-border)' }}>
          <div className="relative">
            <MagnifyingGlass
              size={14}
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2"
              style={{ color: 'var(--color-ink-subtle)' }}
            />
            <input
              ref={searchInputRef}
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search layers…"
              aria-label="Search layers"
              className="w-full rounded-xl py-2 pr-8 pl-8 text-base outline-none lg:py-1.5 lg:text-xs"
              style={{
                backgroundColor: 'var(--color-canvas)',
                border: '1px solid var(--color-border-strong)',
                color: 'var(--color-ink)',
              }}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search query"
                className="absolute top-1/2 right-1.5 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full hover:bg-black/5"
                style={{ color: 'var(--color-ink-subtle)' }}
              >
                <X size={12} aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="no-scrollbar flex items-center gap-1 overflow-x-auto pb-0.5">
            {TYPE_FILTERS.map((tf) => {
              const active = filterType === tf.id;
              return (
                <button
                  key={tf.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setFilterType(tf.id)}
                  className="min-h-[28px] shrink-0 rounded-full px-2.5 text-[11px] font-semibold transition-colors"
                  style={{
                    backgroundColor: active ? 'var(--color-ink)' : 'var(--color-canvas)',
                    color: active ? 'var(--color-on-ink)' : 'var(--color-ink)',
                    border: '1px solid var(--color-border)',
                  }}
                >
                  {tf.label}
                </button>
              );
            })}
          </div>

          {hasFilter && (
            <div className="flex items-center justify-between px-0.5 text-[11px]">
              <span style={{ color: 'var(--color-ink-muted)' }}>
                Clear filters to reorder
              </span>
              <button
                type="button"
                onClick={clearSearchFilters}
                className="font-semibold underline"
                style={{ color: 'var(--color-selection)' }}
              >
                Clear filters
              </button>
            </div>
          )}
        </div>
      )}

      {frontToBack.length === 0 ? (
        <div className="p-6 text-center text-xs" style={{ color: 'var(--color-ink-subtle)' }}>
          No pieces on this board yet. Add a photo, note, text label, or stamp to manage layers here.
        </div>
      ) : visibleLayers.length === 0 ? (
        <div className="p-6 text-center text-xs" style={{ color: 'var(--color-ink-subtle)' }}>
          No layers match your search or filter.
        </div>
      ) : (
        <ul ref={listRef} className="modal-scroll m-0 flex-1 list-none space-y-1 p-2">
          {visibleLayers.map((item, idx) => {
            const isSelected = selectedIds.includes(item.id);
            const isHidden = Boolean(item.props.hidden);
            const isLocked = Boolean(item.props.locked);
            const displayName = getItemDisplayName(item);
            const isDraggingThis = dragId === item.id;
            const showDropLineBefore =
              Boolean(dragId) &&
              !isDraggingThis &&
              dropIndex === idx &&
              dragStartIndex !== null &&
              dropIndex < dragStartIndex;
            const showDropLineAfter =
              Boolean(dragId) &&
              !isDraggingThis &&
              dropIndex === idx &&
              dragStartIndex !== null &&
              dropIndex > dragStartIndex;

            return (
              <li
                key={item.id}
                ref={(node) => {
                  if (node) rowRefs.current.set(item.id, node);
                  else rowRefs.current.delete(item.id);
                }}
                data-layer-idx={idx}
                onKeyDown={(e) => {
                  if (isReadOnly || hasFilter || !e.altKey) return;
                  if (e.key === 'ArrowUp' && idx > 0) {
                    e.preventDefault();
                    moveItemToVisualIndex(item.id, idx - 1);
                  } else if (e.key === 'ArrowDown' && idx < frontToBack.length - 1) {
                    e.preventDefault();
                    moveItemToVisualIndex(item.id, idx + 1);
                  }
                }}
                className="relative flex items-center gap-1.5 rounded-xl px-1.5 py-1.5 transition-colors"
                style={{
                  backgroundColor: isSelected ? 'var(--color-pastel-cream)' : 'transparent',
                  border: isSelected ? '1px solid var(--color-selection)' : '1px solid transparent',
                  opacity: dragId === item.id ? 0.45 : isHidden ? 0.55 : 1,
                  borderTopColor: showDropLineBefore ? 'var(--color-selection)' : undefined,
                  borderTopWidth: showDropLineBefore ? '2px' : undefined,
                  borderBottomColor: showDropLineAfter ? 'var(--color-selection)' : undefined,
                  borderBottomWidth: showDropLineAfter ? '2px' : undefined,
                }}
              >
                {/* Pointer drag handle */}
                {!isReadOnly && (
                  <button
                    type="button"
                    disabled={hasFilter}
                    aria-label={hasFilter ? 'Clear filters to reorder layers' : `Drag to reorder ${displayName}`}
                    title={hasFilter ? 'Clear filters to reorder' : 'Drag to reorder (or Alt+↑/↓)'}
                    onPointerDown={(e) => startPointerDrag(item, e)}
                    className="flex h-8 w-5 shrink-0 items-center justify-center rounded hover:bg-black/5 disabled:opacity-30"
                    style={{
                      color: 'var(--color-ink-subtle)',
                      cursor: hasFilter ? 'not-allowed' : 'grab',
                      touchAction: 'none',
                    }}
                  >
                    <DotsSixVertical size={15} weight="bold" aria-hidden="true" />
                  </button>
                )}

                {/* Thumbnail + name/type button */}
                {renamingId === item.id ? (
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    <LayerThumb item={item} />
                    <input
                      type="text"
                      autoFocus
                      value={nameDraft}
                      maxLength={80}
                      aria-label="Rename layer"
                      onChange={(e) => setNameDraft(e.target.value)}
                      onBlur={() => commitRename(item)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') commitRename(item);
                        if (e.key === 'Escape') setRenamingId(null);
                      }}
                      className="min-w-0 flex-1 rounded-md bg-white px-1.5 py-1 text-xs font-semibold outline-none"
                      style={{
                        border: '1px solid var(--color-selection)',
                        color: 'var(--color-ink)',
                        fontSize: '14px',
                      }}
                    />
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => focusItem(item.id)}
                    onDoubleClick={() => {
                      if (!isReadOnly) {
                        setNameDraft(item.props.name ?? displayName);
                        setRenamingId(item.id);
                      }
                    }}
                    className="flex min-w-0 flex-1 items-center gap-2 text-left"
                  >
                    <LayerThumb item={item} />
                    <div className="min-w-0 flex-1">
                      <div
                        className="truncate text-xs font-semibold"
                        style={{ color: 'var(--color-ink)' }}
                      >
                        {displayName}
                      </div>
                      <div
                        className="flex items-center gap-1 truncate text-[10px]"
                        style={{ color: 'var(--color-ink-subtle)' }}
                      >
                        <span>{getItemTypeLabel(item.type)}</span>
                        {isLocked && <span>· Locked</span>}
                        {isHidden && <span>· Hidden</span>}
                      </div>
                    </div>
                  </button>
                )}

                {/* Compact row actions */}
                {!isReadOnly && renamingId !== item.id && (
                  <div className="flex shrink-0 items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setNameDraft(item.props.name ?? displayName);
                        setRenamingId(item.id);
                      }}
                      aria-label={`Rename ${displayName}`}
                      title="Rename"
                      className="flex h-7 w-7 items-center justify-center rounded-md hover:bg-black/5"
                      style={{ color: 'var(--color-ink-subtle)' }}
                    >
                      <PencilSimple size={13} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      aria-pressed={isHidden}
                      aria-label={isHidden ? `Show ${displayName}` : `Hide ${displayName}`}
                      title={isHidden ? 'Show' : 'Hide'}
                      onClick={() => setItemMeta(item.id, { hidden: !isHidden })}
                      className="flex h-7 w-7 items-center justify-center rounded-md hover:bg-black/5"
                      style={{ color: isHidden ? 'var(--color-selection)' : 'var(--color-ink-subtle)' }}
                    >
                      {isHidden ? <EyeSlash size={13} aria-hidden="true" /> : <Eye size={13} aria-hidden="true" />}
                    </button>
                    <button
                      type="button"
                      aria-pressed={isLocked}
                      aria-label={isLocked ? `Unlock ${displayName}` : `Lock ${displayName}`}
                      title={isLocked ? 'Unlock' : 'Lock'}
                      onClick={() => setItemMeta(item.id, { locked: !isLocked })}
                      className="flex h-7 w-7 items-center justify-center rounded-md hover:bg-black/5"
                      style={{ color: isLocked ? 'var(--color-accent-butter-deep)' : 'var(--color-ink-subtle)' }}
                    >
                      {isLocked ? (
                        <LockSimple size={13} weight="fill" aria-hidden="true" />
                      ) : (
                        <LockSimpleOpen size={13} aria-hidden="true" />
                      )}
                    </button>
                    <button
                      type="button"
                      aria-label={`Duplicate ${displayName}`}
                      title="Duplicate"
                      onClick={() => duplicateItem(item.id)}
                      className="hidden h-7 w-7 items-center justify-center rounded-md hover:bg-black/5 sm:flex"
                      style={{ color: 'var(--color-ink-subtle)' }}
                    >
                      <Copy size={13} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete ${displayName}`}
                      title="Delete"
                      onClick={() => deleteItem(item.id)}
                      className="flex h-7 w-7 items-center justify-center rounded-md hover:bg-red-50"
                      style={{ color: 'var(--color-error)' }}
                    >
                      <Trash size={13} aria-hidden="true" />
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </aside>
  );
}
