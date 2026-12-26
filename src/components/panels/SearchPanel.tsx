import { useMemo } from 'react';
import { MagnifyingGlass, Tag, X } from '@phosphor-icons/react';
import {
  collectBoardTags,
  getItemDisplayName,
  getItemTypeLabel,
  itemMatchesFilters,
} from '@shared/itemMeta';
import type { ItemType } from '@shared/types';
import { useBoardStore } from '@/store/useBoardStore';

const TYPE_FILTERS: Array<{ id: ItemType | 'all'; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'image', label: 'Photos' },
  { id: 'note', label: 'Notes' },
  { id: 'text', label: 'Text' },
  { id: 'stamp', label: 'Stamps' },
  { id: 'doodle', label: 'Doodles' },
];

export function SearchPanel() {
  const activePanel = useBoardStore((s) => s.activePanel);
  const setActivePanel = useBoardStore((s) => s.setActivePanel);
  const items = useBoardStore((s) => s.items);
  const searchQuery = useBoardStore((s) => s.searchQuery);
  const filterType = useBoardStore((s) => s.filterType);
  const filterTags = useBoardStore((s) => s.filterTags);
  const setSearchQuery = useBoardStore((s) => s.setSearchQuery);
  const setFilterType = useBoardStore((s) => s.setFilterType);
  const toggleFilterTag = useBoardStore((s) => s.toggleFilterTag);
  const clearSearchFilters = useBoardStore((s) => s.clearSearchFilters);
  const focusItem = useBoardStore((s) => s.focusItem);
  const selectedIds = useBoardStore((s) => s.selectedIds);

  const activeItems = useMemo(() => items.filter((i) => !i.deletedAt), [items]);
  const allTags = useMemo(() => collectBoardTags(activeItems), [activeItems]);
  const matches = useMemo(
    () => activeItems.filter((i) => itemMatchesFilters(i, searchQuery, filterType, filterTags)),
    [activeItems, searchQuery, filterType, filterTags],
  );

  if (activePanel !== 'search') return null;

  const hasFilter = searchQuery.trim() !== '' || filterType !== 'all' || filterTags.length > 0;

  return (
    <aside
      data-export-ignore="true"
      aria-label="Search and filter board items"
      className="popover-enter fixed right-0 bottom-0 left-0 flex max-h-[52dvh] flex-col rounded-t-2xl border-t lg:top-[72px] lg:right-4 lg:bottom-auto lg:left-auto lg:max-h-[72dvh] lg:w-[300px] lg:rounded-2xl lg:border"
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
          <MagnifyingGlass size={16} weight="bold" aria-hidden="true" style={{ color: 'var(--color-ink)' }} />
          <h2 className="m-0 text-sm font-bold" style={{ color: 'var(--color-ink)' }}>
            Search &amp; Filter
          </h2>
        </div>
        <button
          type="button"
          onClick={() => setActivePanel('none')}
          aria-label="Close search panel"
          className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-black/5"
          style={{ color: 'var(--color-ink-muted)' }}
        >
          <X size={16} aria-hidden="true" />
        </button>
      </div>

      <div className="space-y-2.5 border-b p-3" style={{ borderColor: 'var(--color-border)' }}>
        <div className="relative">
          <MagnifyingGlass
            size={15}
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2"
            style={{ color: 'var(--color-ink-subtle)' }}
          />
          <input
            type="search"
            autoFocus
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search notes, captions, tags…"
            aria-label="Search board items"
            className="w-full rounded-xl py-2.5 pr-9 pl-9 text-base outline-none lg:py-2 lg:text-sm"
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
              className="absolute top-1/2 right-2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full hover:bg-black/5"
              style={{ color: 'var(--color-ink-subtle)' }}
            >
              <X size={13} aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Type filter chips */}
        <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5">
          {TYPE_FILTERS.map((tf) => {
            const active = filterType === tf.id;
            return (
              <button
                key={tf.id}
                type="button"
                aria-pressed={active}
                onClick={() => setFilterType(tf.id)}
                className="min-h-[34px] shrink-0 rounded-full px-2.5 text-xs font-semibold transition-colors"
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

        {/* Tag filter chips */}
        {allTags.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {allTags.map(({ tag, count }) => {
              const active = filterTags.includes(tag);
              return (
                <button
                  key={tag}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleFilterTag(tag)}
                  className="inline-flex min-h-[28px] items-center gap-1 rounded-full px-2 text-[11px] font-semibold transition-colors"
                  style={{
                    backgroundColor: active ? 'var(--color-accent-lavender)' : 'var(--color-pastel-lavender)',
                    color: active ? '#FFFFFF' : 'var(--color-ink)',
                  }}
                >
                  <Tag size={11} aria-hidden="true" />
                  <span>{tag}</span>
                  <span className="tabular-nums opacity-75">{count}</span>
                </button>
              );
            })}
          </div>
        )}

        {hasFilter && (
          <div className="flex items-center justify-between text-[11px]">
            <span style={{ color: 'var(--color-ink-muted)' }}>
              {matches.length} of {activeItems.length} shown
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

      {/* Results list */}
      <ul className="modal-scroll m-0 flex-1 list-none space-y-1 p-2">
        {matches.length === 0 ? (
          <li className="p-4 text-center text-xs" style={{ color: 'var(--color-ink-subtle)' }}>
            No items match your search or filters.
          </li>
        ) : (
          matches.map((item) => {
            const isSelected = selectedIds.includes(item.id);
            const name = getItemDisplayName(item);
            const snippet =
              item.type === 'note' || item.type === 'text'
                ? item.props.text.replace(/\n+/g, ' · ').slice(0, 60)
                : item.type === 'image'
                  ? item.props.caption || item.props.frameStyle
                  : '';
            return (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => focusItem(item.id)}
                  className="flex min-h-[44px] w-full flex-col items-start rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-black/5"
                  style={{
                    backgroundColor: isSelected ? 'var(--color-pastel-cream)' : 'transparent',
                    border: isSelected ? '1px solid var(--color-selection)' : '1px solid transparent',
                  }}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className="min-w-0 truncate text-xs font-semibold" style={{ color: 'var(--color-ink)' }}>
                      {name}
                    </span>
                    <span className="shrink-0 text-[10px]" style={{ color: 'var(--color-ink-subtle)' }}>
                      {getItemTypeLabel(item.type)}
                    </span>
                  </div>
                  {snippet && snippet !== name && (
                    <span className="mt-0.5 line-clamp-1 text-[11px]" style={{ color: 'var(--color-ink-muted)' }}>
                      {snippet}
                    </span>
                  )}
                  {item.props.tags && item.props.tags.length > 0 && (
                    <div className="mt-1 flex flex-wrap gap-1">
                      {item.props.tags.map((t) => (
                        <span
                          key={t}
                          className="rounded-full px-1.5 py-0.5 text-[10px] font-medium"
                          style={{ backgroundColor: 'var(--color-pastel-lavender)', color: 'var(--color-ink)' }}
                        >
                          #{t}
                        </span>
                      ))}
                    </div>
                  )}
                </button>
              </li>
            );
          })
        )}
      </ul>
    </aside>
  );
}
