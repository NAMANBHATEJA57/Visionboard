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
  ListBullets,
  LockSimple,
  LockSimpleOpen,
  MagnifyingGlassMinus,
  MagnifyingGlassPlus,
  PencilSimple,
  Shuffle,
  SlidersHorizontal,
  Smiley,
  TextAlignCenter,
  TextAlignLeft,
  TextAlignRight,
  Trash,
  X,
} from '@phosphor-icons/react';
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
import { hasBullets, toggleBulletLines, VISION_BOARD_EMOJIS } from '@/lib/textFormat';
import { Tooltip } from '../ui/Tooltip';

const NOTE_SWATCHES: Array<{ key: NoteColor; hex: string; label: string }> = [
  { key: 'blush', hex: '#F1D2D3', label: 'Dusty blush' },
  { key: 'lavender', hex: '#E1D7EE', label: 'Pale lavender' },
  { key: 'butter', hex: '#F8EBB8', label: 'Butter yellow' },
  { key: 'sage', hex: '#D3E1D3', label: 'Soft sage' },
  { key: 'cream', hex: '#F7F1E5', label: 'Warm cream' },
  { key: 'mist', hex: '#DAE5EC', label: 'Sky mist' },
];

const INK_SWATCHES: Array<{ hex: string; label: string }> = [
  { hex: '#2E2A26', label: 'Charcoal' },
  { hex: '#9E5861', label: 'Dusty rose' },
  { hex: '#6A5488', label: 'Lavender ink' },
  { hex: '#4D6B52', label: 'Sage ink' },
  { hex: '#8B7020', label: 'Ochre gold' },
  { hex: '#506D80', label: 'Slate mist' },
];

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
  const [emojiOpen, setEmojiOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setStyleOpen(false);
    setEmojiOpen(false);
  }, [selectedId, selectedIds.length]);

  useEffect(() => {
    if (!styleOpen && !emojiOpen) return;
    const onDown = (e: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setStyleOpen(false);
        setEmojiOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setStyleOpen(false);
        setEmojiOpen(false);
      }
    };
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [styleOpen, emojiOpen]);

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
          <Tooltip label="Align left edges">
            <button
              type="button"
              onClick={() => alignSelected('left')}
              aria-label="Align left edges"
              className={btnBase}
              style={{ color: 'var(--color-ink)' }}
            >
              <AlignLeft size={16} aria-hidden="true" />
            </button>
          </Tooltip>
          <Tooltip label="Center horizontally">
            <button
              type="button"
              onClick={() => alignSelected('centerX')}
              aria-label="Align horizontal centers"
              className={btnBase}
              style={{ color: 'var(--color-ink)' }}
            >
              <AlignCenterHorizontal size={16} aria-hidden="true" />
            </button>
          </Tooltip>
          <Tooltip label="Align top edges">
            <button
              type="button"
              onClick={() => alignSelected('top')}
              aria-label="Align top edges"
              className={btnBase}
              style={{ color: 'var(--color-ink)' }}
            >
              <AlignTop size={16} aria-hidden="true" />
            </button>
          </Tooltip>
          <Tooltip label="Center vertically">
            <button
              type="button"
              onClick={() => alignSelected('centerY')}
              aria-label="Align vertical centers"
              className={btnBase}
              style={{ color: 'var(--color-ink)' }}
            >
              <AlignCenterVertical size={16} aria-hidden="true" />
            </button>
          </Tooltip>
          <Divider />
          <Tooltip label="Duplicate selected" shortcut="Ctrl/Cmd+D">
            <button
              type="button"
              onClick={duplicateSelected}
              aria-label="Duplicate selected pieces"
              className={btnBase}
              style={{ color: 'var(--color-ink)' }}
            >
              <Copy size={15} aria-hidden="true" />
            </button>
          </Tooltip>
          <Tooltip label="Delete selected" shortcut="Del">
            <button
              type="button"
              onClick={deleteSelected}
              aria-label="Delete selected pieces"
              className={btnBase}
              style={{ color: 'var(--color-error)' }}
            >
              <Trash size={15} aria-hidden="true" />
            </button>
          </Tooltip>
        </div>
      </div>
    );
  }

  if (!selectedId || !item || editingId === item.id) return null;

  const isLocked = Boolean(item.props.locked);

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
          <Tooltip label="Unlock to edit or move">
            <button
              type="button"
              onClick={() => setItemMeta(item.id, { locked: false })}
              className={btnBase}
              style={{ color: 'var(--color-ink)' }}
            >
              <LockSimpleOpen size={15} aria-hidden="true" />
              Unlock
            </button>
          </Tooltip>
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

  const toggleBullets = () => {
    if (item.type !== 'note' && item.type !== 'text') return;
    const latest = useBoardStore.getState().items.find((i) => i.id === item.id);
    if (!latest || (latest.type !== 'note' && latest.type !== 'text')) return;
    const currentText = latest.props.text;
    const enabling = !hasBullets(currentText);
    const nextText = toggleBulletLines(currentText);
    const prevProps: Record<string, unknown> = { text: currentText };
    const nextProps: Record<string, unknown> = { text: nextText };
    if (enabling && latest.props.align !== 'left') {
      prevProps.align = latest.props.align;
      nextProps.align = 'left';
    }
    const bumpHeight = enabling && latest.type === 'text' && latest.height < 96;
    commitItemUpdate(
      item.id,
      { ...(bumpHeight ? { height: latest.height } : {}), props: prevProps },
      { ...(bumpHeight ? { height: 96 } : {}), props: nextProps },
      true,
    );
    if (enabling && currentText.trim().length === 0) {
      setEditingId(item.id);
    }
  };

  const insertEmoji = (emoji: string) => {
    const latest = useBoardStore.getState().items.find((i) => i.id === item.id);
    if (!latest) return;
    if (latest.type === 'note' || latest.type === 'text') {
      const prev = latest.props.text;
      const limit = latest.type === 'note' ? 2000 : 1000;
      if (prev.length + emoji.length > limit) return;
      patchProps({ text: prev + emoji }, { text: prev });
    } else if (latest.type === 'image' && latest.props.frameStyle === 'polaroid') {
      const prev = latest.props.caption;
      if (prev.length + emoji.length > 120) return;
      patchProps({ caption: prev + emoji }, { caption: prev });
    }
  };

  const canInsertEmoji =
    item.type === 'note' ||
    item.type === 'text' ||
    (item.type === 'image' && item.props.frameStyle === 'polaroid');

  const hasStylePopover = item.type === 'image' || item.type === 'note' || item.type === 'text';

  return (
    <div
      ref={wrapRef}
      data-export-ignore="true"
      className="above-mobile-dock lg-safe-right lg-safe-bottom fixed left-1/2 max-w-[calc(100vw-24px)] -translate-x-1/2 lg:bottom-4 lg:left-auto lg:right-4 lg:max-w-[calc(100vw-380px)] lg:translate-x-0"
      style={{ zIndex: 'var(--z-context-bar)' }}
    >
      {/* Floating Emoji picker popover */}
      {emojiOpen && canInsertEmoji && (
        <div
          role="dialog"
          aria-label="Insert emoji"
          className="popover-enter mx-auto mb-2 w-[276px] max-w-[calc(100vw-28px)] rounded-2xl p-2.5 lg:mr-0 lg:ml-auto"
          style={{
            backgroundColor: 'var(--color-paper)',
            border: '1px solid var(--color-border)',
            boxShadow: 'var(--shadow-modal)',
          }}
        >
          <div className="mb-1.5 flex items-center justify-between px-1">
            <SectionLabel>Add emoji</SectionLabel>
            <Tooltip label="Close emoji picker">
              <button
                type="button"
                onClick={() => setEmojiOpen(false)}
                aria-label="Close emoji picker"
                className="flex h-6 w-6 items-center justify-center rounded-full hover:bg-black/5"
                style={{ color: 'var(--color-ink-muted)' }}
              >
                <X size={13} aria-hidden="true" />
              </button>
            </Tooltip>
          </div>
          <div className="grid grid-cols-8 gap-1">
            {VISION_BOARD_EMOJIS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() => insertEmoji(emoji)}
                aria-label={`Insert ${emoji}`}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-base transition-colors hover:bg-black/5 active:bg-black/10"
                style={{ fontFamily: 'var(--font-ui)' }}
              >
                {emoji}
              </button>
            ))}
          </div>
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
                          <Tooltip key={t.id} label={t.label}>
                            <button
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
                          </Tooltip>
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
                    <Tooltip label="Smaller text">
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
                    </Tooltip>
                    <span className="w-7 text-center text-xs font-semibold tabular-nums" style={{ color: 'var(--color-ink)' }}>
                      {item.props.fontSize}
                    </span>
                    <Tooltip label="Larger text">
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
                    </Tooltip>
                  </div>
                </div>
              </div>

              <div>
                <SectionLabel>Ink color</SectionLabel>
                <div className="flex items-center gap-1.5">
                  {INK_SWATCHES.map((sw) => (
                    <Tooltip key={sw.hex} label={sw.label}>
                      <button
                        type="button"
                        aria-label={`Ink color ${sw.label}`}
                        aria-pressed={(item.props.inkColor ?? '#2E2A26') === sw.hex}
                        onClick={() =>
                          patchProps(
                            { inkColor: sw.hex },
                            { inkColor: item.props.inkColor ?? '#2E2A26' },
                          )
                        }
                        className="h-6 w-6 rounded-full"
                        style={{
                          backgroundColor: sw.hex,
                          outline:
                            (item.props.inkColor ?? '#2E2A26') === sw.hex
                              ? '2px solid var(--color-selection)'
                              : 'none',
                          outlineOffset: '1.5px',
                        }}
                      />
                    </Tooltip>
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
                    <Tooltip label="Smaller text">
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
                    </Tooltip>
                    <span className="w-7 text-center text-xs font-semibold tabular-nums" style={{ color: 'var(--color-ink)' }}>
                      {item.props.fontSize}
                    </span>
                    <Tooltip label="Larger text">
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
                    </Tooltip>
                  </div>
                </div>
              </div>

              <div>
                <SectionLabel>Text color</SectionLabel>
                <div className="flex items-center gap-1.5">
                  {INK_SWATCHES.map((sw) => (
                    <Tooltip key={sw.hex} label={sw.label}>
                      <button
                        type="button"
                        aria-label={`Text color ${sw.label}`}
                        aria-pressed={item.props.color === sw.hex}
                        onClick={() => patchProps({ color: sw.hex }, { color: item.props.color })}
                        className="h-6 w-6 rounded-full"
                        style={{
                          backgroundColor: sw.hex,
                          outline:
                            item.props.color === sw.hex ? '2px solid var(--color-selection)' : 'none',
                          outlineOffset: '1.5px',
                        }}
                      />
                    </Tooltip>
                  ))}
                </div>
              </div>

              <div>
                <SectionLabel>Highlight wash</SectionLabel>
                <div className="flex items-center gap-1.5">
                  <Tooltip label="No highlight">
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
                  </Tooltip>
                  {NOTE_SWATCHES.map((sw) => (
                    <Tooltip key={sw.key} label={sw.label}>
                      <button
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
                    </Tooltip>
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
            {(['poster', 'print', 'polaroid', 'sticker'] as ImageFrameStyle[]).map((style) => {
              const tipByFrame: Record<ImageFrameStyle, string> = {
                poster: 'Borderless poster',
                print: 'Loose print frame',
                polaroid: 'Polaroid with caption',
                sticker: 'Die-cut sticker',
              };
              return (
                <Tooltip key={style} label={tipByFrame[style]}>
                  <button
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
                </Tooltip>
              );
            })}
            {item.props.frameStyle === 'polaroid' && (
              <>
                <Tooltip label="Edit caption">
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
                </Tooltip>
                <Tooltip label="Add emoji to caption">
                  <button
                    type="button"
                    aria-expanded={emojiOpen}
                    aria-label="Add emoji to caption"
                    onClick={() => {
                      setEmojiOpen((o) => !o);
                      setStyleOpen(false);
                    }}
                    className={btnBase}
                    style={{
                      backgroundColor: emojiOpen ? 'var(--color-pastel-butter)' : 'transparent',
                      color: 'var(--color-ink)',
                    }}
                  >
                    <Smiley size={16} aria-hidden="true" />
                  </button>
                </Tooltip>
              </>
            )}
            <Tooltip label="Film look, cutout, tint & fastener">
              <button
                type="button"
                aria-expanded={styleOpen}
                onClick={() => {
                  setStyleOpen((o) => !o);
                  setEmojiOpen(false);
                }}
                className={btnBase}
                style={{
                  backgroundColor: styleOpen ? 'var(--color-pastel-cream)' : 'transparent',
                  color: 'var(--color-ink)',
                }}
              >
                <SlidersHorizontal size={15} aria-hidden="true" />
                Style
              </button>
            </Tooltip>
            <Divider />
          </>
        )}

        {/* Note colors & tear shuffle */}
        {item.type === 'note' && (
          <>
            <div className="flex shrink-0 items-center gap-1 px-1">
              {NOTE_SWATCHES.map((sw) => (
                <Tooltip key={sw.key} label={sw.label}>
                  <button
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
                </Tooltip>
              ))}
            </div>
            <Tooltip label={`Align: ${item.props.align} (click to cycle)`}>
              <button
                type="button"
                onClick={cycleAlign}
                className={btnBase}
                aria-label={`Text alignment: ${item.props.align}. Click to change.`}
                style={{ color: 'var(--color-ink)' }}
              >
                {alignIcon(item.props.align)}
              </button>
            </Tooltip>
            <Tooltip label="Bullet points" shortcut="Shift+Enter">
              <button
                type="button"
                aria-pressed={hasBullets(item.props.text)}
                onClick={toggleBullets}
                className={btnBase}
                aria-label="Toggle bullet points"
                style={{
                  backgroundColor: hasBullets(item.props.text) ? 'var(--color-ink)' : 'transparent',
                  color: hasBullets(item.props.text) ? 'var(--color-on-ink)' : 'var(--color-ink)',
                }}
              >
                <ListBullets size={16} aria-hidden="true" />
              </button>
            </Tooltip>
            <Tooltip label="Add emoji">
              <button
                type="button"
                aria-expanded={emojiOpen}
                aria-label="Add emoji to note"
                onClick={() => {
                  setEmojiOpen((o) => !o);
                  setStyleOpen(false);
                }}
                className={btnBase}
                style={{
                  backgroundColor: emojiOpen ? 'var(--color-pastel-butter)' : 'transparent',
                  color: 'var(--color-ink)',
                }}
              >
                <Smiley size={16} aria-hidden="true" />
              </button>
            </Tooltip>
            <Tooltip label={`Paper edge: ${item.props.tearStyle} (click to cycle)`}>
              <button
                type="button"
                onClick={cycleTearStyle}
                className={btnBase}
                aria-label={`Paper edge: ${item.props.tearStyle}. Click to change.`}
                style={{ color: 'var(--color-ink)' }}
              >
                Edge: {item.props.tearStyle}
              </button>
            </Tooltip>
            {item.props.tearStyle !== 'clean' && (
              <Tooltip label="Shuffle torn edge">
                <button
                  type="button"
                  onClick={() =>
                    patchProps({ tearSeed: randomSeed() }, { tearSeed: item.props.tearSeed })
                  }
                  className={btnBase}
                  aria-label="Shuffle torn paper contour"
                  style={{ color: 'var(--color-ink)' }}
                >
                  <Shuffle size={15} aria-hidden="true" />
                </button>
              </Tooltip>
            )}
            <Tooltip label="Font, size, ink & fastener">
              <button
                type="button"
                aria-expanded={styleOpen}
                onClick={() => {
                  setStyleOpen((o) => !o);
                  setEmojiOpen(false);
                }}
                className={btnBase}
                style={{
                  backgroundColor: styleOpen ? 'var(--color-pastel-cream)' : 'transparent',
                  color: 'var(--color-ink)',
                }}
              >
                <SlidersHorizontal size={15} aria-hidden="true" />
                Style
              </button>
            </Tooltip>
            <Tooltip label="Edit note text">
              <button
                type="button"
                onClick={() => setEditingId(item.id)}
                className={btnBase}
                aria-label="Edit note text"
                style={{ color: 'var(--color-ink)' }}
              >
                <PencilSimple size={15} aria-hidden="true" />
              </button>
            </Tooltip>
            <Divider />
          </>
        )}

        {/* Text options */}
        {item.type === 'text' && (
          <>
            {(['sans', 'hand', 'serif'] as TextFont[]).map((f) => (
              <Tooltip
                key={f}
                label={f === 'sans' ? 'Sans font' : f === 'hand' ? 'Handwritten font' : 'Serif font'}
              >
                <button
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
              </Tooltip>
            ))}
            <Tooltip label={`Align: ${item.props.align} (click to cycle)`}>
              <button
                type="button"
                onClick={cycleAlign}
                className={btnBase}
                aria-label={`Text alignment: ${item.props.align}. Click to change.`}
                style={{ color: 'var(--color-ink)' }}
              >
                {alignIcon(item.props.align)}
              </button>
            </Tooltip>
            <Tooltip label="Bullet points" shortcut="Shift+Enter">
              <button
                type="button"
                aria-pressed={hasBullets(item.props.text)}
                onClick={toggleBullets}
                className={btnBase}
                aria-label="Toggle bullet points"
                style={{
                  backgroundColor: hasBullets(item.props.text) ? 'var(--color-ink)' : 'transparent',
                  color: hasBullets(item.props.text) ? 'var(--color-on-ink)' : 'var(--color-ink)',
                }}
              >
                <ListBullets size={16} aria-hidden="true" />
              </button>
            </Tooltip>
            <Tooltip label="Add emoji">
              <button
                type="button"
                aria-expanded={emojiOpen}
                aria-label="Add emoji to text"
                onClick={() => {
                  setEmojiOpen((o) => !o);
                  setStyleOpen(false);
                }}
                className={btnBase}
                style={{
                  backgroundColor: emojiOpen ? 'var(--color-pastel-butter)' : 'transparent',
                  color: 'var(--color-ink)',
                }}
              >
                <Smiley size={16} aria-hidden="true" />
              </button>
            </Tooltip>
            <Tooltip label="Weight, size, color & highlight">
              <button
                type="button"
                aria-expanded={styleOpen}
                onClick={() => {
                  setStyleOpen((o) => !o);
                  setEmojiOpen(false);
                }}
                className={btnBase}
                style={{
                  backgroundColor: styleOpen ? 'var(--color-pastel-cream)' : 'transparent',
                  color: 'var(--color-ink)',
                }}
              >
                <SlidersHorizontal size={15} aria-hidden="true" />
                Style
              </button>
            </Tooltip>
            <Tooltip label="Edit text">
              <button
                type="button"
                onClick={() => setEditingId(item.id)}
                className={btnBase}
                aria-label="Edit text"
                style={{ color: 'var(--color-ink)' }}
              >
                <PencilSimple size={15} aria-hidden="true" />
              </button>
            </Tooltip>
            <Divider />
          </>
        )}

        {/* Stamp options */}
        {item.type === 'stamp' && (
          <>
            {(['rect', 'pill', 'round'] as const).map((shape) => (
              <Tooltip
                key={shape}
                label={shape === 'rect' ? 'Rectangle stamp' : shape === 'pill' ? 'Pill stamp' : 'Round stamp'}
              >
                <button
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
              </Tooltip>
            ))}
            <div className="flex shrink-0 items-center gap-1 px-1">
              {INK_SWATCHES.map((sw) => (
                <Tooltip key={sw.hex} label={sw.label}>
                  <button
                    type="button"
                    aria-label={`Set stamp ink ${sw.label}`}
                    aria-pressed={item.props.inkColor === sw.hex}
                    onClick={() => patchProps({ inkColor: sw.hex }, { inkColor: item.props.inkColor })}
                    className="h-5 w-5 rounded-full"
                    style={{
                      backgroundColor: sw.hex,
                      outline:
                        item.props.inkColor === sw.hex ? '2px solid var(--color-selection)' : 'none',
                      outlineOffset: '1px',
                    }}
                  />
                </Tooltip>
              ))}
            </div>
            <Tooltip label="Edit stamp text">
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
            </Tooltip>
            <Divider />
          </>
        )}

        {/* Doodle options */}
        {item.type === 'doodle' && (
          <>
            <div className="flex shrink-0 items-center gap-1 px-1">
              {INK_SWATCHES.map((sw) => (
                <Tooltip key={sw.hex} label={sw.label}>
                  <button
                    type="button"
                    aria-label={`Set doodle color ${sw.label}`}
                    aria-pressed={item.props.strokeColor === sw.hex}
                    onClick={() =>
                      patchProps({ strokeColor: sw.hex }, { strokeColor: item.props.strokeColor })
                    }
                    className="h-5 w-5 rounded-full"
                    style={{
                      backgroundColor: sw.hex,
                      outline:
                        item.props.strokeColor === sw.hex ? '2px solid var(--color-selection)' : 'none',
                      outlineOffset: '1px',
                    }}
                  />
                </Tooltip>
              ))}
            </div>
            <Tooltip label="Flip horizontally">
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
            </Tooltip>
            <Divider />
          </>
        )}

        {/* Cutout heading options */}
        {item.type === 'title_cutout' && (
          <>
            <Tooltip label="Edit heading text">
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
            </Tooltip>
            <Tooltip label="Shuffle paper scraps">
              <button
                type="button"
                onClick={() => patchProps({ seed: randomSeed() }, { seed: item.props.seed })}
                className={btnBase}
                aria-label="Shuffle letter cutout scraps"
                style={{ color: 'var(--color-ink)' }}
              >
                <Shuffle size={15} aria-hidden="true" />
                Shuffle
              </button>
            </Tooltip>
            <Divider />
          </>
        )}

        {/* Universal single-pointer scale / rotate / reorder / duplicate / delete */}
        <Tooltip label="Smaller">
          <button
            type="button"
            onClick={() => scaleBy(0.9)}
            aria-label="Make piece smaller"
            className={btnBase}
            style={{ color: 'var(--color-ink)' }}
          >
            <MagnifyingGlassMinus size={15} aria-hidden="true" />
          </button>
        </Tooltip>
        <Tooltip label="Larger">
          <button
            type="button"
            onClick={() => scaleBy(1.12)}
            aria-label="Make piece larger"
            className={btnBase}
            style={{ color: 'var(--color-ink)' }}
          >
            <MagnifyingGlassPlus size={15} aria-hidden="true" />
          </button>
        </Tooltip>
        <Tooltip label="Rotate left">
          <button
            type="button"
            onClick={() => rotateBy(-8)}
            aria-label="Rotate left"
            className={btnBase}
            style={{ color: 'var(--color-ink)' }}
          >
            <ArrowsCounterClockwise size={15} aria-hidden="true" />
          </button>
        </Tooltip>
        <Tooltip label="Rotate right">
          <button
            type="button"
            onClick={() => rotateBy(8)}
            aria-label="Rotate right"
            className={btnBase}
            style={{ color: 'var(--color-ink)' }}
          >
            <ArrowsClockwise size={15} aria-hidden="true" />
          </button>
        </Tooltip>

        <Divider />

        <Tooltip label="Send backward" shortcut="[">
          <button
            type="button"
            onClick={() => reorderItem(item.id, 'backward')}
            aria-label="Send backward"
            className={btnBase}
            style={{ color: 'var(--color-ink)' }}
          >
            <ArrowDown size={15} aria-hidden="true" />
          </button>
        </Tooltip>
        <Tooltip label="Bring forward" shortcut="]">
          <button
            type="button"
            onClick={() => reorderItem(item.id, 'forward')}
            aria-label="Bring forward"
            className={btnBase}
            style={{ color: 'var(--color-ink)' }}
          >
            <ArrowUp size={15} aria-hidden="true" />
          </button>
        </Tooltip>
        <Tooltip label="Lock piece">
          <button
            type="button"
            onClick={() => setItemMeta(item.id, { locked: true })}
            aria-label="Lock piece"
            className={btnBase}
            style={{ color: 'var(--color-ink)' }}
          >
            <LockSimpleOpen size={15} aria-hidden="true" />
          </button>
        </Tooltip>
        <Tooltip label="Duplicate" shortcut="Ctrl/Cmd+D">
          <button
            type="button"
            onClick={() => duplicateItem(item.id)}
            aria-label="Duplicate piece"
            className={btnBase}
            style={{ color: 'var(--color-ink)' }}
          >
            <Copy size={15} aria-hidden="true" />
          </button>
        </Tooltip>
        <Tooltip label="Delete" shortcut="Del">
          <button
            type="button"
            onClick={() => deleteItem(item.id)}
            aria-label="Delete piece"
            className={btnBase}
            style={{ color: 'var(--color-error)' }}
          >
            <Trash size={15} aria-hidden="true" />
          </button>
        </Tooltip>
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
              <Tooltip key={sw.key} label={sw.label}>
                <button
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
              </Tooltip>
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
  ...rest
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
} & React.ButtonHTMLAttributes<HTMLButtonElement>) {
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
      {...rest}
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
