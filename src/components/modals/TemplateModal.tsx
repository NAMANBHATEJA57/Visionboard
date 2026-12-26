import { useEffect, useMemo, useState } from 'react';
import { BOARD_TEMPLATES, buildTemplateItems } from '@shared/templates';
import type { BoardItem, BoardTemplateId } from '@shared/types';
import { useBoardStore } from '@/store/useBoardStore';
import { AccessibleDialog } from '../ui/AccessibleDialog';

const NOTE_HEX: Record<string, string> = {
  blush: '#F1D2D3',
  lavender: '#E1D7EE',
  butter: '#F8EBB8',
  sage: '#D3E1D3',
  cream: '#F7F1E5',
  mist: '#DAE5EC',
};

function layoutFill(item: BoardItem): string {
  if (item.type === 'note') return NOTE_HEX[item.props.color] ?? '#F8EBB8';
  if (item.type === 'image') return '#D4C7BA';
  if (item.type === 'title_cutout') return '#2E2A26';
  if (item.type === 'stamp') return item.props.inkColor || '#9E5861';
  if (item.type === 'doodle') return item.props.strokeColor || '#6A5488';
  return '#625951';
}

function LayoutMiniCanvas({ templateId }: { templateId: BoardTemplateId }) {
  const meta = BOARD_TEMPLATES.find((t) => t.id === templateId)!;
  const items = useMemo(() => buildTemplateItems(templateId, 'preview', 'preview'), [templateId]);
  const bg =
    meta.defaultBackground === 'kraft'
      ? '#EFE5D5'
      : meta.defaultBackground === 'blush'
        ? '#F9EFEF'
        : '#FBF8F3';

  if (items.length === 0) {
    return (
      <div
        aria-hidden="true"
        className="flex h-[96px] w-full items-center justify-center rounded-xl border text-xs font-medium"
        style={{
          backgroundColor: bg,
          borderColor: 'var(--color-border)',
          backgroundImage: 'radial-gradient(#DCD3C6 1px, transparent 1px)',
          backgroundSize: '12px 12px',
          color: 'var(--color-ink-subtle)',
        }}
      >
        Open canvas
      </div>
    );
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const r of items) {
    if (r.x < minX) minX = r.x;
    if (r.y < minY) minY = r.y;
    if (r.x + r.width > maxX) maxX = r.x + r.width;
    if (r.y + r.height > maxY) maxY = r.y + r.height;
  }
  const pad = 48;
  return (
    <svg
      viewBox={`${minX - pad} ${minY - pad} ${Math.max(240, maxX - minX + pad * 2)} ${Math.max(160, maxY - minY + pad * 2)}`}
      className="h-[96px] w-full rounded-xl border"
      style={{ backgroundColor: bg, borderColor: 'var(--color-border)' }}
      aria-hidden="true"
    >
      {items.map((r) => (
        <rect
          key={r.id}
          x={r.x}
          y={r.y}
          width={Math.max(26, r.width)}
          height={Math.max(20, r.height)}
          rx={r.type === 'stamp' ? 14 : 6}
          fill={layoutFill(r)}
          stroke="rgba(46,42,38,0.12)"
          strokeWidth={5}
          transform={`rotate(${r.rotation} ${r.x + r.width / 2} ${r.y + r.height / 2})`}
        />
      ))}
    </svg>
  );
}

export function TemplateModal() {
  const open = useBoardStore((s) => s.templateModalOpen);
  const initialMode = useBoardStore((s) => s.templateModalMode);
  const isGuestPreview = useBoardStore((s) => s.isGuestPreview);
  const myRole = useBoardStore((s) => s.myRole);
  const setTemplateModalOpen = useBoardStore((s) => s.setTemplateModalOpen);
  const createNewBoard = useBoardStore((s) => s.createNewBoard);
  const applyTemplateToCurrentBoard = useBoardStore((s) => s.applyTemplateToCurrentBoard);

  const canApplyToCurrent = isGuestPreview || myRole !== 'viewer';
  const [mode, setMode] = useState<'create' | 'apply'>(initialMode);
  const [title, setTitle] = useState('Vision Board 2027');
  const [selected, setSelected] = useState<BoardTemplateId>('life-pillars');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setMode(isGuestPreview ? 'apply' : initialMode === 'apply' && canApplyToCurrent ? 'apply' : 'create');
  }, [open, initialMode, isGuestPreview, canApplyToCurrent]);

  const activeMeta = BOARD_TEMPLATES.find((t) => t.id === selected) ?? BOARD_TEMPLATES[0];

  const handleSubmit = async () => {
    setBusy(true);
    try {
      if (mode === 'apply') {
        await applyTemplateToCurrentBoard(selected);
      } else {
        await createNewBoard(title.trim() || activeMeta.name, false, selected);
        setTitle('Vision Board 2027');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <AccessibleDialog
      open={open}
      onClose={() => setTemplateModalOpen(false)}
      title="Starter layouts"
      description="Preview a layout before applying — every piece stays movable, editable, and removable."
      maxWidthClass="max-w-2xl"
    >
      {/* Mode toggle for signed-in editors/owners */}
      {!isGuestPreview && canApplyToCurrent && (
        <div
          className="mb-4 grid grid-cols-2 rounded-xl p-1"
          style={{ backgroundColor: 'var(--color-canvas)' }}
          role="tablist"
          aria-label="How to use starter layout"
        >
          {(
            [
              { id: 'create', label: 'New board' },
              { id: 'apply', label: 'Replace current board' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              role="tab"
              aria-selected={mode === opt.id}
              onClick={() => setMode(opt.id)}
              className="min-h-[38px] rounded-lg text-sm font-semibold transition-colors"
              style={{
                backgroundColor: mode === opt.id ? 'var(--color-paper)' : 'transparent',
                color: 'var(--color-ink)',
                boxShadow: mode === opt.id ? '0 1px 3px rgba(46,42,38,0.08)' : 'none',
              }}
            >
              {opt.label}
            </button>
          ))}
        </div>
      )}

      {mode === 'create' && (
        <div className="mb-4">
          <label
            htmlFor="new-board-title"
            className="mb-1.5 block text-xs font-semibold uppercase tracking-wider"
            style={{ color: 'var(--color-ink-subtle)' }}
          >
            Board name
          </label>
          <input
            id="new-board-title"
            type="text"
            value={title}
            maxLength={80}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Summer 2027 Mood"
            className="w-full rounded-xl px-3.5 py-2.5 text-sm outline-none"
            style={{
              backgroundColor: 'var(--color-canvas)',
              border: '1px solid var(--color-border-strong)',
              color: 'var(--color-ink)',
            }}
          />
        </div>
      )}

      {mode === 'apply' && (
        <p
          className="mt-0 mb-3 rounded-xl px-3 py-2 text-xs leading-relaxed"
          style={{ backgroundColor: 'var(--color-pastel-cream)', color: 'var(--color-ink-muted)' }}
        >
          Your current board will be saved as a safety snapshot in <strong>Version history</strong> before this layout replaces its items.
        </p>
      )}

      <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
        {BOARD_TEMPLATES.map((tpl) => {
          const active = selected === tpl.id;
          return (
            <button
              key={tpl.id}
              type="button"
              aria-pressed={active}
              onClick={() => setSelected(tpl.id)}
              className="flex flex-col items-start gap-2 rounded-2xl p-3 text-left transition-all"
              style={{
                backgroundColor: active ? 'var(--color-pastel-cream)' : 'var(--color-canvas)',
                border: active ? '2px solid var(--color-ink)' : '1px solid var(--color-border)',
              }}
            >
              <LayoutMiniCanvas templateId={tpl.id} />
              <div>
                <span className="block text-sm font-bold" style={{ color: 'var(--color-ink)' }}>
                  {tpl.name}
                </span>
                <span className="mt-0.5 block text-xs leading-relaxed" style={{ color: 'var(--color-ink-muted)' }}>
                  {tpl.description}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      <button
        type="button"
        disabled={busy}
        onClick={() => void handleSubmit()}
        className="min-h-[44px] w-full rounded-xl text-sm font-semibold transition-opacity hover:opacity-90 disabled:opacity-60"
        style={{ backgroundColor: 'var(--color-ink)', color: 'var(--color-on-ink)' }}
      >
        {busy
          ? mode === 'apply'
            ? 'Applying layout…'
            : 'Creating board…'
          : mode === 'apply'
            ? `Apply “${activeMeta.name}” to current board`
            : `Create “${activeMeta.name}”`}
      </button>
    </AccessibleDialog>
  );
}
