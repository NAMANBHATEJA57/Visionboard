import {
  ArrowDown,
  ArrowUp,
  ArrowsClockwise,
  ArrowsCounterClockwise,
  Copy,
  FlipHorizontal,
  MagnifyingGlassMinus,
  MagnifyingGlassPlus,
  PencilSimple,
  Shuffle,
  TextAlignCenter,
  TextAlignLeft,
  TextAlignRight,
  Trash,
} from '@phosphor-icons/react';
import { randomSeed } from '@shared/prng';
import type {
  BoardItem,
  ImageFrameStyle,
  NoteColor,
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

const DOODLE_COLORS = ['#2E2A26', '#9E5861', '#6A5488', '#4D6B52', '#8B7020', '#506D80'];

/**
 * Contextual floating toolbar for the selected piece.
 * Provides single-pointer & keyboard alternatives for rotate, resize, and reorder (WCAG 2.5.7).
 */
export function ContextualToolbar() {
  const selectedId = useBoardStore((s) => s.selectedId);
  const editingId = useBoardStore((s) => s.editingId);
  const item = useBoardStore((s) => s.items.find((i) => i.id === s.selectedId) ?? null);
  const commitItemUpdate = useBoardStore((s) => s.commitItemUpdate);
  const deleteItem = useBoardStore((s) => s.deleteItem);
  const duplicateItem = useBoardStore((s) => s.duplicateItem);
  const reorderItem = useBoardStore((s) => s.reorderItem);
  const setEditingId = useBoardStore((s) => s.setEditingId);

  if (!selectedId || !item || editingId === item.id) return null;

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

  const cycleTape = () => {
    if (item.type !== 'image' && item.type !== 'note') return;
    const order: TapeStyle[] = ['none', 'top', 'corners', 'sides'];
    const idx = order.indexOf(item.props.tape);
    const next = order[(idx + 1) % order.length];
    patchProps({ tape: next }, { tape: item.props.tape });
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

  const btnBase =
    'flex h-9 min-w-[36px] shrink-0 items-center justify-center gap-1 rounded-lg px-2 text-xs font-semibold transition-colors hover:bg-black/5';

  return (
    <div
      data-export-ignore="true"
      className="fixed bottom-[76px] left-1/2 max-w-[calc(100vw-24px)] -translate-x-1/2 md:bottom-4 md:left-auto md:right-4 md:translate-x-0"
      style={{ zIndex: 'var(--z-context-bar)' }}
    >
      <div
        role="toolbar"
        aria-label="Selected piece controls"
        className="floating-panel no-scrollbar flex items-center gap-1 overflow-x-auto rounded-2xl p-1.5"
      >
        {/* Image frame style switcher */}
        {item.type === 'image' && (
          <>
            {(['poster', 'print', 'polaroid'] as ImageFrameStyle[]).map((style) => (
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
                  commitItemUpdate(
                    item.id,
                    { height: item.height, props: { frameStyle: prevFrame } },
                    {
                      height: Math.max(80, item.height + heightDelta),
                      props: { frameStyle: style },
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
                {style === 'poster' ? 'Poster' : style === 'print' ? 'Print' : 'Polaroid'}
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
              onClick={cycleTape}
              className={btnBase}
              style={{ color: 'var(--color-ink)' }}
              title="Cycle tape placement"
            >
              Tape: {item.props.tape}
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
              title={`Text alignment: ${item.props.align} (click to cycle)`}
              aria-label={`Text alignment: ${item.props.align}. Click to change.`}
              style={{ color: 'var(--color-ink)' }}
            >
              {alignIcon(item.props.align)}
              <span className="capitalize">{item.props.align}</span>
            </button>
            <button
              type="button"
              onClick={cycleTearStyle}
              className={btnBase}
              title={`Paper edge: ${item.props.tearStyle} (click to cycle soft, rough, clean)`}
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
              onClick={cycleTape}
              className={btnBase}
              style={{ color: 'var(--color-ink)' }}
            >
              Tape: {item.props.tape}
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
              title={`Text alignment: ${item.props.align} (click to cycle)`}
              aria-label={`Text alignment: ${item.props.align}. Click to change.`}
              style={{ color: 'var(--color-ink)' }}
            >
              {alignIcon(item.props.align)}
              <span className="capitalize">{item.props.align}</span>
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

        {/* Doodle options */}
        {item.type === 'doodle' && (
          <>
            <div className="flex shrink-0 items-center gap-1 px-1">
              {DOODLE_COLORS.map((hex) => (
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
              onClick={() =>
                patchProps({ seed: randomSeed() }, { seed: item.props.seed })
              }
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
