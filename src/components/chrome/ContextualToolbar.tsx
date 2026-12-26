import { useEffect, useRef, useState } from 'react';
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignLeft,
  AlignTop,
  ArrowDown,
  ArrowUp,
  ArrowsClockwise,
  ArrowsCounterClockwise,
  Copy,
  FlipHorizontal,
  LockSimple,
  LockSimpleOpen,
  MagnifyingGlassMinus,
  MagnifyingGlassPlus,
  PencilSimple,
  Shuffle,
  SlidersHorizontal,
  Tag,
  TextAlignCenter,
  TextAlignLeft,
  TextAlignRight,
  Trash,
  X,
} from '@phosphor-icons/react';
import { collectBoardTags, normalizeTag } from '@shared/itemMeta';
import { randomSeed } from '@shared/prng';
import type {
  BoardItem,
  FastenerStyle,
  ImageFilter,
  ImageFrameStyle,
  NoteColor,
  PolaroidTint,
  StickerBorder,
  StickerShape,
  TapeStyle,
  TextAlign,
  TextFont,
} from '@shared/types';
import { useBoardStore } from '@/store/useBoardStore';

const NOTE_SWATCHES: Array<{ key: NoteColor; hex: string; label: string }> = [
  { key: 'blush', hex: '#F1D2D3', label: 'Dusty blush' },
  { key: 'lavender', hex: '#E1D7EE', label: 'Pale lavender' },
  { key: 'butter', hex: '#F8EBB8', label: 'Butter yellow' },
  { key: 'sage', hex: '#D3E1D3', label: 'Soft sage' },
  { key: 'cream', hex: '#F7F1E5', label: 'Warm cream' },
  { key: 'mist', hex: '#DAE5EC', label: 'Sky mist' },
];

const INK_COLORS = ['#2E2A26', '#9E5861', '#6A5488', '#4D6B52', '#8B7020', '#506D80'];

const IMAGE_FILTERS: Array<{ id: ImageFilter; label: string }> = [
  { id: 'none', label: 'Original' },
  { id: 'warm35', label: 'Warm 35mm' },
  { id: 'matte', label: 'Matte' },
  { id: 'bw', label: 'B&W' },
  { id: 'fade', label: 'Fade' },
];

const STICKER_SHAPES: Array<{ id: StickerShape; label: string }> = [
  { id: 'auto', label: 'Auto' },
  { id: 'rounded', label: 'Rounded' },
  { id: 'circle', label: 'Circle' },
  { id: 'arch', label: 'Arch' },
  { id: 'heart', label: 'Heart' },
  { id: 'star', label: 'Star' },
];

const STICKER_BORDERS: Array<{ id: StickerBorder; label: string }> = [
  { id: 'none', label: 'None' },
  { id: 'thin', label: 'Thin' },
  { id: 'medium', label: 'Med' },
  { id: 'thick', label: 'Thick' },
];

const POLAROID_TINTS: Array<{ id: PolaroidTint; hex: string; label: string }> = [
  { id: 'white', hex: '#FFFFFF', label: 'Classic white' },
  { id: 'cream', hex: '#F6EFE2', label: 'Warm cream' },
  { id: 'blush', hex: '#F6E7E8', label: 'Soft blush' },
];

const FASTENERS: Array<{ id: FastenerStyle; label: string }> = [
  { id: 'tape', label: 'Tape' },
  { id: 'pin', label: 'Pin' },
  { id: 'clip', label: 'Clip' },
];

const TAPE_SPOTS: Array<{ id: TapeStyle; label: string }> = [
  { id: 'none', label: 'None' },
  { id: 'top', label: 'Top' },
  { id: 'corners', label: 'Corners' },
  { id: 'sides', label: 'Sides' },
];

/**
 * Contextual floating toolbar for the selected piece (or multi-selection group).
 * Provides single-pointer & keyboard alternatives for rotate, resize, align, and reorder.
 */
export function ContextualToolbar() {
  const myRole = useBoardStore((s) => s.myRole);
  const isGuestPreview = useBoardStore((s) => s.isGuestPreview);
  const selectedIds = useBoardStore((s) => s.selectedIds);
  const selectedId = useBoardStore((s) => s.selectedId);
  const editingId = useBoardStore((s) => s.editingId);
  const allItems = useBoardStore((s) => s.items);
  const item = useBoardStore((s) => s.items.find((i) => i.id === s.selectedId) ?? null);
  const commitItemUpdate = useBoardStore((s) => s.commitItemUpdate);
  const setItemMeta = useBoardStore((s) => s.setItemMeta);
  const deleteItem = useBoardStore((s) => s.deleteItem);
  const deleteSelected = useBoardStore((s) => s.deleteSelected);
  const duplicateItem = useBoardStore((s) => s.duplicateItem);
  const duplicateSelected = useBoardStore((s) => s.duplicateSelected);
  const alignSelected = useBoardStore((s) => s.alignSelected);
  const reorderItem = useBoardStore((s) => s.reorderItem);
  const setEditingId = useBoardStore((s) => s.setEditingId);

  const [styleOpen, setStyleOpen] = useState(false);
  const [tagsOpen, setTagsOpen] = useState(false);
  const [tagDraft, setTagDraft] = useState('');
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setStyleOpen(false);
    setTagsOpen(false);
    setTagDraft('');
  }, [selectedId, selectedIds.length]);

  useEffect(() => {
    if (!styleOpen && !tagsOpen) return;
    const onDown = (e: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setStyleOpen(false);
        setTagsOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setStyleOpen(false);
        setTagsOpen(false);
      }
    };
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [styleOpen, tagsOpen]);

  if (myRole === 'viewer' && !isGuestPreview) return null;

  const btnBase =
    'flex h-10 min-w-[40px] shrink-0 items-center justify-center gap-1 rounded-lg px-2 text-xs font-semibold transition-colors hover:bg-black/5 active:bg-black/10 lg:h-9 lg:min-w-[36px]';

  // Multi-select group alignment toolbar
  if (selectedIds.length > 1) {
    return (
      <div
        data-export-ignore="true"
        className="above-mobile-dock lg-safe-right lg-safe-bottom fixed left-1/2 max-w-[calc(100vw-24px)] -translate-x-1/2 lg:bottom-4 lg:left-auto lg:right-4 lg:max-w-[calc(100vw-380px)] lg:translate-x-0"
        style={{ zIndex: 'var(--z-context-bar)' }}
      >
        <div
          role="toolbar"
          aria-label="Selected group controls"
          className="floating-panel no-scrollbar flex items-center gap-1 overflow-x-auto rounded-2xl p-1.5"
        >
          <span
            className="shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold tabular-nums"
            style={{ backgroundColor: 'var(--color-pastel-cream)', color: 'var(--color-ink)' }}
          >
            {selectedIds.length} selected
          </span>
          <Divider />
          <button
            type="button"
            onClick={() => alignSelected('left')}
            aria-label="Align left edges"
            title="Align left"
            className={btnBase}
            style={{ color: 'var(--color-ink)' }}
          >
            <AlignLeft size={16} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => alignSelected('centerX')}
            aria-label="Align horizontal centers"
            title="Center horizontally"
            className={btnBase}
            style={{ color: 'var(--color-ink)' }}
          >
            <AlignCenterHorizontal size={16} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => alignSelected('top')}
            aria-label="Align top edges"
            title="Align top"
            className={btnBase}
            style={{ color: 'var(--color-ink)' }}
          >
            <AlignTop size={16} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => alignSelected('centerY')}
            aria-label="Align vertical centers"
            title="Center vertically"
            className={btnBase}
            style={{ color: 'var(--color-ink)' }}
          >
            <AlignCenterVertical size={16} aria-hidden="true" />
          </button>
          <Divider />
          <button
            type="button"
            onClick={duplicateSelected}
            aria-label="Duplicate selected pieces"
            title="Duplicate selected"
            className={btnBase}
            style={{ color: 'var(--color-ink)' }}
          >
            <Copy size={15} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={deleteSelected}
            aria-label="Delete selected pieces"
            title="Delete selected"
            className={btnBase}
            style={{ color: 'var(--color-error)' }}
          >
            <Trash size={15} aria-hidden="true" />
          </button>
        </div>
      </div>
    );
  }

  if (!selectedId || !item || editingId === item.id) return null;

  const isLocked = Boolean(item.props.locked);
  const itemTags = item.props.tags ?? [];
  const boardTags = collectBoardTags(allItems);

  const addTag = (raw: string) => {
    const clean = normalizeTag(raw);
    if (!clean || itemTags.includes(clean) || itemTags.length >= 10) return;
    setItemMeta(item.id, { tags: [...itemTags, clean] });
    setTagDraft('');
  };

  const removeTag = (tag: string) => {
    setItemMeta(item.id, { tags: itemTags.filter((t) => t !== tag) });
  };

  if (isLocked) {
    return (
      <div
        data-export-ignore="true"
        className="above-mobile-dock lg-safe-right lg-safe-bottom fixed left-1/2 -translate-x-1/2 lg:bottom-4 lg:left-auto lg:right-4 lg:translate-x-0"
        style={{ zIndex: 'var(--z-context-bar)' }}
      >
        <div
          role="toolbar"
          aria-label="Locked piece controls"
          className="floating-panel flex items-center gap-1.5 rounded-2xl p-1.5"
        >
          <span
            className="inline-flex items-center gap-1 px-2 text-xs font-semibold"
            style={{ color: 'var(--color-accent-butter-deep)' }}
          >
            <LockSimple size={14} weight="fill" aria-hidden="true" />
            Locked
          </span>
          <Divider />
          <button
            type="button"
            onClick={() => setItemMeta(item.id, { locked: false })}
            className={btnBase}
            style={{ color: 'var(--color-ink)' }}
          >
            <LockSimpleOpen size={15} aria-hidden="true" />
            Unlock
          </button>
        </div>
      </div>
    );
  }

  const patchProps = (patch: Record<string, unknown>, prev: Record<string, unknown>) => {
    commitItemUpdate(item.id, { props: prev }, { props: patch }, true);
  };

  const rotateBy = (delta: number) => {
    commitItemUpdate(
      item.id,
      { rotation: item.rotation },
      { rotation: Number(((item.rotation + delta + 180) % 360 - 180).toFixed(1)) },
      true,
    );
  };

  const scaleBy = (factor: number) => {
    const nextW = Math.min(1200, Math.max(48, Math.round(item.width * factor)));
    const nextH = Math.min(1200, Math.max(40, Math.round(item.height * factor)));
    const dx = (nextW - item.width) / 2;
    const dy = (nextH - item.height) / 2;
    commitItemUpdate(
      item.id,
      { x: item.x, y: item.y, width: item.width, height: item.height },
      { x: item.x - dx, y: item.y - dy, width: nextW, height: nextH },
      true,
    );
  };

  const cycleAlign = () => {
    if (item.type !== 'note' && item.type !== 'text') return;
    const order: TextAlign[] = ['left', 'center', 'right'];
    const idx = order.indexOf(item.props.align);
    const next = order[(idx + 1) % order.length];
    patchProps({ align: next }, { align: item.props.align });
  };

  const cycleTearStyle = () => {
    if (item.type !== 'note') return;
    const order: Array<'soft' | 'rough' | 'clean'> = ['soft', 'rough', 'clean'];
    const idx = order.indexOf(item.props.tearStyle);
    const next = order[(idx + 1) % order.length];
    patchProps({ tearStyle: next }, { tearStyle: item.props.tearStyle });
  };

  const alignIcon = (align: TextAlign) => {
    if (align === 'center') return <TextAlignCenter size={16} aria-hidden="true" />;
    if (align === 'right') return <TextAlignRight size={16} aria-hidden="true" />;
    return <TextAlignLeft size={16} aria-hidden="true" />;
  };

  const hasStylePopover = item.type === 'image' || item.type === 'note' || item.type === 'text';

  return (
    <div
      ref={wrapRef}
      data-export-ignore="true"
      className="above-mobile-dock lg-safe-right lg-safe-bottom fixed left-1/2 max-w-[calc(100vw-24px)] -translate-x-1/2 lg:bottom-4 lg:left-auto lg:right-4 lg:max-w-[calc(100vw-380px)] lg:translate-x-0"
      style={{ zIndex: 'var(--z-context-bar)' }}
    >
      {/* Floating Tags popover rendered outside horizontal scroll track */}
      {tagsOpen && (
        <div
          role="dialog"
          aria-label="Edit item tags"
          className="popover-enter modal-scroll mx-auto mb-2 max-h-[50dvh] w-[268px] max-w-[calc(100vw-28px)] space-y-2.5 rounded-2xl p-3 lg:mr-0 lg:ml-auto"
          style={{
            backgroundColor: 'var(--color-paper)',
            border: '1px solid var(--color-border)',
            boxShadow: 'var(--shadow-modal)',
          }}
        >
          <SectionLabel>Tags ({itemTags.length}/10)</SectionLabel>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              addTag(tagDraft);
            }}
            className="flex gap-1.5"
          >
            <input
              type="text"
              autoFocus
              value={tagDraft}
              maxLength={24}
              onChange={(e) => setTagDraft(e.target.value)}
              placeholder="e.g. travel, career"
              aria-label="Add a tag"
              className="min-w-0 flex-1 rounded-lg px-2.5 py-1.5 text-sm outline-none"
              style={{
                backgroundColor: 'var(--color-canvas)',
                border: '1px solid var(--color-border-strong)',
                color: 'var(--color-ink)',
              }}
            />
            <button
              type="submit"
              className="min-h-[34px] shrink-0 rounded-lg px-2.5 text-xs font-semibold text-white"
              style={{ backgroundColor: 'var(--color-ink)' }}
            >
              Add
            </button>
          </form>

          {itemTags.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {itemTags.map((t) => (
                <span
                  key={t}
                  className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold"
                  style={{ backgroundColor: 'var(--color-pastel-lavender)', color: 'var(--color-ink)' }}
                >
                  #{t}
                  <button
                    type="button"
                    aria-label={`Remove tag ${t}`}
                    onClick={() => removeTag(t)}
                    className="flex h-4 w-4 items-center justify-center rounded-full hover:bg-black/10"
                  >
                    <X size={10} weight="bold" aria-hidden="true" />
                  </button>
                </span>
              ))}
            </div>
          )}

          {boardTags.some((b) => !itemTags.includes(b.tag)) && (
            <div className="border-t pt-2" style={{ borderColor: 'var(--color-border)' }}>
              <SectionLabel>Existing on board</SectionLabel>
              <div className="flex flex-wrap gap-1">
                {boardTags
                  .filter((b) => !itemTags.includes(b.tag))
                  .slice(0, 8)
                  .map((b) => (
                    <button
                      key={b.tag}
                      type="button"
                      onClick={() => addTag(b.tag)}
                      className="rounded-full px-2 py-0.5 text-[10px] font-semibold hover:bg-black/5"
                      style={{
                        backgroundColor: 'var(--color-canvas)',
                        border: '1px solid var(--color-border)',
                        color: 'var(--color-ink-muted)',
                      }}
                    >
                      + {b.tag}
                    </button>
                  ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Floating Style popover rendered outside horizontal scroll track */}
      {styleOpen && hasStylePopover && (
        <div
          role="dialog"
          aria-label="Piece style options"
          className="popover-enter modal-scroll mx-auto mb-2 max-h-[55dvh] w-[288px] max-w-[calc(100vw-28px)] space-y-3 rounded-2xl p-3 lg:mr-0 lg:ml-auto"
          style={{
            backgroundColor: 'var(--color-paper)',
            border: '1px solid var(--color-border)',
            boxShadow: 'var(--shadow-modal)',
          }}
        >
          {item.type === 'image' && (
            <>
              <div>
                <SectionLabel>Film look</SectionLabel>
                <div className="flex flex-wrap gap-1.5">
                  {IMAGE_FILTERS.map((f) => {
                    const active = (item.props.filter ?? 'none') === f.id;
                    return (
                      <ChipButton
                        key={f.id}
                        active={active}
                        onClick={() =>
                          patchProps({ filter: f.id }, { filter: item.props.filter ?? 'none' })
                        }
                      >
                        {f.label}
                      </ChipButton>
                    );
                  })}
                </div>
              </div>

              {item.props.frameStyle === 'sticker' && (
                <div className="space-y-2.5 border-t pt-2.5" style={{ borderColor: 'var(--color-border)' }}>
                  <div>
                    <SectionLabel>Sticker cutout</SectionLabel>
                    <div className="flex flex-wrap gap-1.5">
                      {STICKER_SHAPES.map((sh) => (
                        <ChipButton
                          key={sh.id}
                          active={(item.props.stickerShape ?? 'auto') === sh.id}
                          onClick={() =>
                            patchProps(
                              { stickerShape: sh.id },
                              { stickerShape: item.props.stickerShape ?? 'auto' },
                            )
                          }
                        >
                          {sh.label}
                        </ChipButton>
                      ))}
                    </div>
                  </div>
                  <div>
                    <SectionLabel>Sticker border</SectionLabel>
                    <div className="flex gap-1.5">
                      {STICKER_BORDERS.map((b) => (
                        <ChipButton
                          key={b.id}
                          active={(item.props.stickerBorder ?? 'medium') === b.id}
                          onClick={() =>
                            patchProps(
                              { stickerBorder: b.id },
                              { stickerBorder: item.props.stickerBorder ?? 'medium' },
                            )
                          }
                        >
                          {b.label}
                        </ChipButton>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {item.props.frameStyle === 'polaroid' && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <SectionLabel>Frame tint</SectionLabel>
                    <div className="flex items-center gap-1.5">
                      {POLAROID_TINTS.map((t) => {
                        const active = (item.props.polaroidTint ?? 'white') === t.id;
                        return (
                          <button
                            key={t.id}
                            type="button"
                            aria-label={t.label}
                            aria-pressed={active}
                            onClick={() =>
                              patchProps(
                                { polaroidTint: t.id },
                                { polaroidTint: item.props.polaroidTint ?? 'white' },
                              )
                            }
                            className="h-6 w-6 rounded-full"
                            style={{
                              backgroundColor: t.hex,
                              border: active
                                ? '2px solid var(--color-ink)'
                                : '1px solid rgba(46,42,38,0.25)',
                            }}
                          />
                        );
                      })}
                    </div>
                  </div>
                  <div>
                    <SectionLabel>Caption font</SectionLabel>
                    <div className="flex gap-1">
                      {(['hand', 'sans'] as const).map((fn) => (
                        <ChipButton
                          key={fn}
                          active={item.props.captionFont === fn}
                          onClick={() =>
                            patchProps({ captionFont: fn }, { captionFont: item.props.captionFont })
                          }
                        >
                          {fn === 'hand' ? 'Hand' : 'Sans'}
                        </ChipButton>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              <FastenerControls
                fastener={item.props.fastener ?? 'tape'}
                tape={item.props.tape}
                tapeColor={item.props.tapeColor}
                onChangeFastener={(next) =>
                  patchProps({ fastener: next }, { fastener: item.props.fastener ?? 'tape' })
                }
                onChangeTape={(next) => patchProps({ tape: next }, { tape: item.props.tape })}
                onChangeTapeColor={(next) =>
                  patchProps({ tapeColor: next }, { tapeColor: item.props.tapeColor })
                }
              />
            </>
          )}

          {item.type === 'note' && (
            <>
              <div className="flex items-end justify-between gap-3">
                <div>
                  <SectionLabel>Font</SectionLabel>
                  <div className="flex gap-1">
                    {(['hand', 'sans'] as const).map((fn) => (
                      <ChipButton
                        key={fn}
                        active={item.props.font === fn}
                        onClick={() => patchProps({ font: fn }, { font: item.props.font })}
                      >
                        {fn === 'hand' ? 'Hand' : 'Sans'}
                      </ChipButton>
                    ))}
                  </div>
                </div>
                <div>
                  <SectionLabel>Size</SectionLabel>
                  <div className="flex items-center gap-1">
                    <ChipButton
                      active={false}
                      onClick={() =>
                        patchProps(
                          { fontSize: Math.max(14, item.props.fontSize - 2) },
                          { fontSize: item.props.fontSize },
                        )
                      }
                    >
                      −
                    </ChipButton>
                    <span className="w-7 text-center text-xs font-semibold tabular-nums" style={{ color: 'var(--color-ink)' }}>
                      {item.props.fontSize}
                    </span>
                    <ChipButton
                      active={false}
                      onClick={() =>
                        patchProps(
                          { fontSize: Math.min(48, item.props.fontSize + 2) },
                          { fontSize: item.props.fontSize },
                        )
                      }
                    >
                      +
                    </ChipButton>
                  </div>
                </div>
              </div>

              <div>
                <SectionLabel>Ink color</SectionLabel>
                <div className="flex items-center gap-1.5">
                  {INK_COLORS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      aria-label={`Ink color ${hex}`}
                      aria-pressed={(item.props.inkColor ?? '#2E2A26') === hex}
                      onClick={() =>
                        patchProps(
                          { inkColor: hex },
                          { inkColor: item.props.inkColor ?? '#2E2A26' },
                        )
                      }
                      className="h-6 w-6 rounded-full"
                      style={{
                        backgroundColor: hex,
                        outline:
                          (item.props.inkColor ?? '#2E2A26') === hex
                            ? '2px solid var(--color-selection)'
                            : 'none',
                        outlineOffset: '1.5px',
                      }}
                    />
                  ))}
                </div>
              </div>

              <FastenerControls
                fastener={item.props.fastener ?? 'tape'}
                tape={item.props.tape}
                tapeColor={item.props.tapeColor}
                onChangeFastener={(next) =>
                  patchProps({ fastener: next }, { fastener: item.props.fastener ?? 'tape' })
                }
                onChangeTape={(next) => patchProps({ tape: next }, { tape: item.props.tape })}
                onChangeTapeColor={(next) =>
                  patchProps({ tapeColor: next }, { tapeColor: item.props.tapeColor })
                }
              />
            </>
          )}

          {item.type === 'text' && (
            <>
              <div className="flex items-end justify-between gap-3">
                <div>
                  <SectionLabel>Weight</SectionLabel>
                  <div className="flex gap-1">
                    {(['normal', 'medium', 'bold'] as const).map((w) => (
                      <ChipButton
                        key={w}
                        active={item.props.weight === w}
                        onClick={() => patchProps({ weight: w }, { weight: item.props.weight })}
                      >
                        {w === 'normal' ? 'Light' : w === 'medium' ? 'Med' : 'Bold'}
                      </ChipButton>
                    ))}
                  </div>
                </div>
                <div>
                  <SectionLabel>Size</SectionLabel>
                  <div className="flex items-center gap-1">
                    <ChipButton
                      active={false}
                      onClick={() =>
                        patchProps(
                          { fontSize: Math.max(12, item.props.fontSize - 2) },
                          { fontSize: item.props.fontSize },
                        )
                      }
                    >
                      −
                    </ChipButton>
                    <span className="w-7 text-center text-xs font-semibold tabular-nums" style={{ color: 'var(--color-ink)' }}>
                      {item.props.fontSize}
                    </span>
                    <ChipButton
                      active={false}
                      onClick={() =>
                        patchProps(
                          { fontSize: Math.min(72, item.props.fontSize + 2) },
                          { fontSize: item.props.fontSize },
                        )
                      }
                    >
                      +
                    </ChipButton>
                  </div>
                </div>
              </div>

              <div>
                <SectionLabel>Text color</SectionLabel>
                <div className="flex items-center gap-1.5">
                  {INK_COLORS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      aria-label={`Text color ${hex}`}
                      aria-pressed={item.props.color === hex}
                      onClick={() => patchProps({ color: hex }, { color: item.props.color })}
                      className="h-6 w-6 rounded-full"
                      style={{
                        backgroundColor: hex,
                        outline:
                          item.props.color === hex ? '2px solid var(--color-selection)' : 'none',
                        outlineOffset: '1.5px',
                      }}
                    />
                  ))}
                </div>
              </div>

              <div>
                <SectionLabel>Highlight wash</SectionLabel>
                <div className="flex items-center gap-1.5">
                  <ChipButton
                    active={(item.props.highlightBg ?? 'none') === 'none'}
                    onClick={() =>
                      patchProps(
                        { highlightBg: 'none' },
                        { highlightBg: item.props.highlightBg ?? 'none' },
                      )
                    }
                  >
                    None
                  </ChipButton>
                  {NOTE_SWATCHES.map((sw) => (
                    <button
                      key={sw.key}
                      type="button"
                      aria-label={`Highlight ${sw.label}`}
                      aria-pressed={item.props.highlightBg === sw.key}
                      onClick={() =>
                        patchProps(
                          { highlightBg: sw.key },
                          { highlightBg: item.props.highlightBg ?? 'none' },
                        )
                      }
                      className="h-6 w-6 rounded-full"
                      style={{
                        backgroundColor: sw.hex,
                        border:
                          item.props.highlightBg === sw.key
                            ? '2px solid var(--color-ink)'
                            : '1px solid rgba(46,42,38,0.22)',
                      }}
                    />
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      )}

      <div
        role="toolbar"
        aria-label="Selected piece controls"
        className="floating-panel no-scrollbar flex items-center gap-1 overflow-x-auto rounded-2xl p-1.5"
      >
        {/* Image frame style switcher */}
        {item.type === 'image' && (
          <>
            {(['poster', 'print', 'polaroid', 'sticker'] as ImageFrameStyle[]).map((style) => (
              <button
                key={style}
                type="button"
                aria-pressed={item.props.frameStyle === style}
                onClick={() => {
                  const prevFrame = item.props.frameStyle;
                  const heightDelta =
                    style === 'polaroid' && prevFrame !== 'polaroid'
                      ? 36
                      : prevFrame === 'polaroid' && style !== 'polaroid'
                        ? -36
                        : 0;
                  const extraPatch =
                    style === 'sticker'
                      ? {
                          stickerShape: item.props.stickerShape ?? 'auto',
                          stickerBorder: item.props.stickerBorder ?? 'medium',
                          tape: 'none' as TapeStyle,
                        }
                      : {};
                  commitItemUpdate(
                    item.id,
                    {
                      height: item.height,
                      props: {
                        frameStyle: prevFrame,
                        ...(style === 'sticker' ? { tape: item.props.tape } : {}),
                      },
                    },
                    {
                      height: Math.max(80, item.height + heightDelta),
                      props: { frameStyle: style, ...extraPatch },
                    },
                    true,
                  );
                }}
                className={btnBase}
                style={{
                  backgroundColor:
                    item.props.frameStyle === style ? 'var(--color-ink)' : 'transparent',
                  color:
                    item.props.frameStyle === style ? 'var(--color-on-ink)' : 'var(--color-ink)',
                }}
              >
                {style === 'poster'
                  ? 'Poster'
                  : style === 'print'
                    ? 'Print'
                    : style === 'polaroid'
                      ? 'Polaroid'
                      : 'Sticker'}
              </button>
            ))}
            {item.props.frameStyle === 'polaroid' && (
              <button
                type="button"
                onClick={() => setEditingId(item.id)}
                className={btnBase}
                aria-label="Edit caption"
                style={{ color: 'var(--color-ink)' }}
              >
                <PencilSimple size={15} aria-hidden="true" />
                Caption
              </button>
            )}
            <button
              type="button"
              aria-expanded={styleOpen}
              onClick={() => setStyleOpen((o) => !o)}
              className={btnBase}
              style={{
                backgroundColor: styleOpen ? 'var(--color-pastel-cream)' : 'transparent',
                color: 'var(--color-ink)',
              }}
            >
              <SlidersHorizontal size={15} aria-hidden="true" />
              Style
            </button>
            <Divider />
          </>
        )}

        {/* Note colors & tear shuffle */}
        {item.type === 'note' && (
          <>
            <div className="flex shrink-0 items-center gap-1 px-1">
              {NOTE_SWATCHES.map((sw) => (
                <button
                  key={sw.key}
                  type="button"
                  aria-label={`Set note color to ${sw.label}`}
                  aria-pressed={item.props.color === sw.key}
                  onClick={() => patchProps({ color: sw.key }, { color: item.props.color })}
                  className="h-6 w-6 rounded-full transition-transform hover:scale-110"
                  style={{
                    backgroundColor: sw.hex,
                    border:
                      item.props.color === sw.key
                        ? '2px solid var(--color-ink)'
                        : '1px solid rgba(46,42,38,0.2)',
                  }}
                />
              ))}
            </div>
            <button
              type="button"
              onClick={cycleAlign}
              className={btnBase}
              title={`Text alignment: ${item.props.align}`}
              aria-label={`Text alignment: ${item.props.align}. Click to change.`}
              style={{ color: 'var(--color-ink)' }}
            >
              {alignIcon(item.props.align)}
            </button>
            <button
              type="button"
              onClick={cycleTearStyle}
              className={btnBase}
              title={`Paper edge: ${item.props.tearStyle}`}
              aria-label={`Paper edge: ${item.props.tearStyle}. Click to change.`}
              style={{ color: 'var(--color-ink)' }}
            >
              Edge: {item.props.tearStyle}
            </button>
            {item.props.tearStyle !== 'clean' && (
              <button
                type="button"
                onClick={() =>
                  patchProps({ tearSeed: randomSeed() }, { tearSeed: item.props.tearSeed })
                }
                className={btnBase}
                title="Shuffle torn contour"
                aria-label="Shuffle torn paper contour"
                style={{ color: 'var(--color-ink)' }}
              >
                <Shuffle size={15} aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              aria-expanded={styleOpen}
              onClick={() => setStyleOpen((o) => !o)}
              className={btnBase}
              style={{
                backgroundColor: styleOpen ? 'var(--color-pastel-cream)' : 'transparent',
                color: 'var(--color-ink)',
              }}
            >
              <SlidersHorizontal size={15} aria-hidden="true" />
              Style
            </button>
            <button
              type="button"
              onClick={() => setEditingId(item.id)}
              className={btnBase}
              aria-label="Edit note text"
              style={{ color: 'var(--color-ink)' }}
            >
              <PencilSimple size={15} aria-hidden="true" />
            </button>
            <Divider />
          </>
        )}

        {/* Text options */}
        {item.type === 'text' && (
          <>
            {(['sans', 'hand', 'serif'] as TextFont[]).map((f) => (
              <button
                key={f}
                type="button"
                aria-pressed={item.props.font === f}
                onClick={() => patchProps({ font: f }, { font: item.props.font })}
                className={btnBase}
                style={{
                  backgroundColor: item.props.font === f ? 'var(--color-ink)' : 'transparent',
                  color: item.props.font === f ? 'var(--color-on-ink)' : 'var(--color-ink)',
                }}
              >
                {f === 'sans' ? 'Sans' : f === 'hand' ? 'Hand' : 'Serif'}
              </button>
            ))}
            <button
              type="button"
              onClick={cycleAlign}
              className={btnBase}
              title={`Text alignment: ${item.props.align}`}
              aria-label={`Text alignment: ${item.props.align}. Click to change.`}
              style={{ color: 'var(--color-ink)' }}
            >
              {alignIcon(item.props.align)}
            </button>
            <button
              type="button"
              aria-expanded={styleOpen}
              onClick={() => setStyleOpen((o) => !o)}
              className={btnBase}
              style={{
                backgroundColor: styleOpen ? 'var(--color-pastel-cream)' : 'transparent',
                color: 'var(--color-ink)',
              }}
            >
              <SlidersHorizontal size={15} aria-hidden="true" />
              Style
            </button>
            <button
              type="button"
              onClick={() => setEditingId(item.id)}
              className={btnBase}
              aria-label="Edit text"
              style={{ color: 'var(--color-ink)' }}
            >
              <PencilSimple size={15} aria-hidden="true" />
            </button>
            <Divider />
          </>
        )}

        {/* Stamp options */}
        {item.type === 'stamp' && (
          <>
            {(['rect', 'pill', 'round'] as const).map((shape) => (
              <button
                key={shape}
                type="button"
                aria-pressed={item.props.shape === shape}
                onClick={() => {
                  const nextW = shape === 'round' ? 92 : 126;
                  const nextH = shape === 'round' ? 92 : 40;
                  commitItemUpdate(
                    item.id,
                    { width: item.width, height: item.height, props: { shape: item.props.shape } },
                    { width: nextW, height: nextH, props: { shape } },
                    true,
                  );
                }}
                className={`${btnBase} capitalize`}
                style={{
                  backgroundColor: item.props.shape === shape ? 'var(--color-ink)' : 'transparent',
                  color: item.props.shape === shape ? 'var(--color-on-ink)' : 'var(--color-ink)',
                }}
              >
                {shape}
              </button>
            ))}
            <div className="flex shrink-0 items-center gap-1 px-1">
              {INK_COLORS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  aria-label={`Set stamp ink ${hex}`}
                  aria-pressed={item.props.inkColor === hex}
                  onClick={() => patchProps({ inkColor: hex }, { inkColor: item.props.inkColor })}
                  className="h-5 w-5 rounded-full"
                  style={{
                    backgroundColor: hex,
                    outline:
                      item.props.inkColor === hex ? '2px solid var(--color-selection)' : 'none',
                    outlineOffset: '1px',
                  }}
                />
              ))}
            </div>
            <button
              type="button"
              onClick={() => setEditingId(item.id)}
              className={btnBase}
              aria-label="Edit stamp text"
              style={{ color: 'var(--color-ink)' }}
            >
              <PencilSimple size={15} aria-hidden="true" />
              Edit
            </button>
            <Divider />
          </>
        )}

        {/* Doodle options */}
        {item.type === 'doodle' && (
          <>
            <div className="flex shrink-0 items-center gap-1 px-1">
              {INK_COLORS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  aria-label={`Set doodle color ${hex}`}
                  aria-pressed={item.props.strokeColor === hex}
                  onClick={() =>
                    patchProps({ strokeColor: hex }, { strokeColor: item.props.strokeColor })
                  }
                  className="h-5 w-5 rounded-full"
                  style={{
                    backgroundColor: hex,
                    outline:
                      item.props.strokeColor === hex ? '2px solid var(--color-selection)' : 'none',
                    outlineOffset: '1px',
                  }}
                />
              ))}
            </div>
            <button
              type="button"
              onClick={() =>
                patchProps({ flipX: !item.props.flipX }, { flipX: Boolean(item.props.flipX) })
              }
              className={btnBase}
              aria-label="Flip doodle horizontally"
              style={{ color: 'var(--color-ink)' }}
            >
              <FlipHorizontal size={16} aria-hidden="true" />
            </button>
            <Divider />
          </>
        )}

        {/* Cutout heading options */}
        {item.type === 'title_cutout' && (
          <>
            <button
              type="button"
              onClick={() => setEditingId(item.id)}
              className={btnBase}
              aria-label="Edit cutout title"
              style={{ color: 'var(--color-ink)' }}
            >
              <PencilSimple size={15} aria-hidden="true" />
              Edit
            </button>
            <button
              type="button"
              onClick={() => patchProps({ seed: randomSeed() }, { seed: item.props.seed })}
              className={btnBase}
              aria-label="Shuffle letter cutout scraps"
              title="Shuffle scraps"
              style={{ color: 'var(--color-ink)' }}
            >
              <Shuffle size={15} aria-hidden="true" />
              Shuffle
            </button>
            <Divider />
          </>
        )}

        {/* Universal single-pointer scale / rotate / reorder / duplicate / delete */}
        <button
          type="button"
          onClick={() => scaleBy(0.9)}
          aria-label="Make piece smaller"
          title="Smaller"
          className={btnBase}
          style={{ color: 'var(--color-ink)' }}
        >
          <MagnifyingGlassMinus size={15} aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => scaleBy(1.12)}
          aria-label="Make piece larger"
          title="Larger"
          className={btnBase}
          style={{ color: 'var(--color-ink)' }}
        >
          <MagnifyingGlassPlus size={15} aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => rotateBy(-8)}
          aria-label="Rotate left"
          title="Rotate left"
          className={btnBase}
          style={{ color: 'var(--color-ink)' }}
        >
          <ArrowsCounterClockwise size={15} aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => rotateBy(8)}
          aria-label="Rotate right"
          title="Rotate right"
          className={btnBase}
          style={{ color: 'var(--color-ink)' }}
        >
          <ArrowsClockwise size={15} aria-hidden="true" />
        </button>

        <Divider />

        <button
          type="button"
          onClick={() => reorderItem(item.id, 'backward')}
          aria-label="Send backward"
          title="Send backward ([)"
          className={btnBase}
          style={{ color: 'var(--color-ink)' }}
        >
          <ArrowDown size={15} aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => reorderItem(item.id, 'forward')}
          aria-label="Bring forward"
          title="Bring forward (])"
          className={btnBase}
          style={{ color: 'var(--color-ink)' }}
        >
          <ArrowUp size={15} aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => {
            setTagsOpen((o) => !o);
            setStyleOpen(false);
          }}
          aria-expanded={tagsOpen}
          aria-label="Edit item tags"
          title="Tags"
          className={btnBase}
          style={{
            backgroundColor: tagsOpen ? 'var(--color-pastel-lavender)' : 'transparent',
            color: 'var(--color-ink)',
          }}
        >
          <Tag size={15} aria-hidden="true" />
          {itemTags.length > 0 && (
            <span className="text-[10px] font-bold tabular-nums">{itemTags.length}</span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setItemMeta(item.id, { locked: true })}
          aria-label="Lock piece"
          title="Lock piece"
          className={btnBase}
          style={{ color: 'var(--color-ink)' }}
        >
          <LockSimpleOpen size={15} aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => duplicateItem(item.id)}
          aria-label="Duplicate piece"
          title="Duplicate (Ctrl/Cmd+D)"
          className={btnBase}
          style={{ color: 'var(--color-ink)' }}
        >
          <Copy size={15} aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => deleteItem(item.id)}
          aria-label="Delete piece"
          title="Delete"
          className={btnBase}
          style={{ color: 'var(--color-error)' }}
        >
          <Trash size={15} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

function FastenerControls({
  fastener,
  tape,
  tapeColor,
  onChangeFastener,
  onChangeTape,
  onChangeTapeColor,
}: {
  fastener: FastenerStyle;
  tape: TapeStyle;
  tapeColor: NoteColor;
  onChangeFastener: (next: FastenerStyle) => void;
  onChangeTape: (next: TapeStyle) => void;
  onChangeTapeColor: (next: NoteColor) => void;
}) {
  return (
    <div className="space-y-2.5 border-t pt-2.5" style={{ borderColor: 'var(--color-border)' }}>
      <div>
        <SectionLabel>Fastener</SectionLabel>
        <div className="flex gap-1">
          {FASTENERS.map((f) => (
            <ChipButton
              key={f.id}
              active={fastener === f.id}
              onClick={() => onChangeFastener(f.id)}
            >
              {f.label}
            </ChipButton>
          ))}
        </div>
      </div>

      <div>
        <SectionLabel>Placement</SectionLabel>
        <div className="flex flex-wrap gap-1">
          {TAPE_SPOTS.map((sp) => (
            <ChipButton key={sp.id} active={tape === sp.id} onClick={() => onChangeTape(sp.id)}>
              {sp.label}
            </ChipButton>
          ))}
        </div>
      </div>

      {tape !== 'none' && (
        <div>
          <SectionLabel>Color</SectionLabel>
          <div className="flex items-center gap-1.5">
            {NOTE_SWATCHES.map((sw) => (
              <button
                key={sw.key}
                type="button"
                aria-label={`Fastener color ${sw.label}`}
                aria-pressed={tapeColor === sw.key}
                onClick={() => onChangeTapeColor(sw.key)}
                className="h-5 w-5 rounded-full"
                style={{
                  backgroundColor: sw.hex,
                  border:
                    tapeColor === sw.key
                      ? '2px solid var(--color-ink)'
                      : '1px solid rgba(46,42,38,0.22)',
                }}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <span
      className="mb-1.5 block text-[10px] font-bold uppercase tracking-wider"
      style={{ color: 'var(--color-ink-subtle)' }}
    >
      {children}
    </span>
  );
}

function ChipButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className="min-h-[28px] rounded-lg px-2 text-[11px] font-semibold transition-colors"
      style={{
        backgroundColor: active ? 'var(--color-ink)' : 'var(--color-canvas)',
        color: active ? 'var(--color-on-ink)' : 'var(--color-ink)',
        border: '1px solid var(--color-border)',
      }}
    >
      {children}
    </button>
  );
}

function Divider() {
  return (
    <span
      aria-hidden="true"
      className="mx-0.5 h-5 w-px shrink-0"
      style={{ backgroundColor: 'var(--color-border)' }}
    />
  );
}

export type { BoardItem };
