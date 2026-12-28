import { useState } from 'react';
import {
  ClockCounterClockwise,
  FloppyDisk,
  Trash,
  X,
} from '@phosphor-icons/react';
import { formatDiffSummary } from '@shared/itemMeta';
import type { BoardVersionSummary } from '@shared/types';
import { useBoardStore } from '@/store/useBoardStore';

const REASON_LABELS: Record<BoardVersionSummary['reason'], { text: string; bg: string }> = {
  manual: { text: 'Saved', bg: 'var(--color-pastel-sage)' },
  auto: { text: 'Auto', bg: 'var(--color-pastel-mist)' },
  restore: { text: 'Restored', bg: 'var(--color-pastel-butter)' },
  pre_restore: { text: 'Before restore', bg: 'var(--color-pastel-cream)' },
  pre_template: { text: 'Before layout', bg: 'var(--color-pastel-lavender)' },
  pre_clear_samples: { text: 'Before clear', bg: 'var(--color-pastel-blush)' },
};

function formatVersionTime(ts: number): string {
  return new Date(ts).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function MiniVersionThumb({ version }: { version: BoardVersionSummary }) {
  const rects = version.previewItems ?? [];
  const bg =
    version.backgroundStyle === 'kraft'
      ? '#EFE5D5'
      : version.backgroundStyle === 'blush'
        ? '#F9EFEF'
        : '#FBF8F3';

  if (rects.length === 0) {
    return (
      <div
        aria-hidden="true"
        className="flex h-9 w-12 shrink-0 items-center justify-center rounded-md border text-[9px]"
        style={{ backgroundColor: bg, borderColor: 'var(--color-border)', color: 'var(--color-ink-subtle)' }}
      >
        Empty
      </div>
    );
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const r of rects) {
    if (r.x < minX) minX = r.x;
    if (r.y < minY) minY = r.y;
    if (r.x + r.width > maxX) maxX = r.x + r.width;
    if (r.y + r.height > maxY) maxY = r.y + r.height;
  }
  const pad = 40;
  return (
    <svg
      viewBox={`${minX - pad} ${minY - pad} ${Math.max(200, maxX - minX + pad * 2)} ${Math.max(140, maxY - minY + pad * 2)}`}
      className="h-9 w-12 shrink-0 rounded-md border"
      style={{ backgroundColor: bg, borderColor: 'var(--color-border)' }}
      aria-hidden="true"
    >
      {rects.map((r, i) => (
        <rect
          key={i}
          x={r.x}
          y={r.y}
          width={Math.max(24, r.width)}
          height={Math.max(18, r.height)}
          rx={r.type === 'stamp' ? 14 : 6}
          fill={r.fill}
          stroke="rgba(46,42,38,0.12)"
          strokeWidth={6}
          transform={`rotate(${r.rotation} ${r.x + r.width / 2} ${r.y + r.height / 2})`}
        />
      ))}
    </svg>
  );
}

export function VersionHistoryPanel() {
  const activePanel = useBoardStore((s) => s.activePanel);
  const setActivePanel = useBoardStore((s) => s.setActivePanel);
  const versions = useBoardStore((s) => s.versions);
  const versionsLoading = useBoardStore((s) => s.versionsLoading);
  const previewVersion = useBoardStore((s) => s.previewVersion);
  const autoSnapshotsEnabled = useBoardStore((s) => s.autoSnapshotsEnabled);
  const myRole = useBoardStore((s) => s.myRole);
  const user = useBoardStore((s) => s.user);
  const isGuestPreview = useBoardStore((s) => s.isGuestPreview);
  const openAuthModal = useBoardStore((s) => s.openAuthModal);
  const saveSnapshot = useBoardStore((s) => s.saveSnapshot);
  const previewVersionById = useBoardStore((s) => s.previewVersionById);
  const clearPreviewVersion = useBoardStore((s) => s.clearPreviewVersion);
  const restoreVersionById = useBoardStore((s) => s.restoreVersionById);
  const deleteVersionById = useBoardStore((s) => s.deleteVersionById);
  const toggleAutoSnapshots = useBoardStore((s) => s.toggleAutoSnapshots);

  const [labelDraft, setLabelDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const [restoring, setRestoring] = useState(false);

  if (activePanel !== 'history') return null;

  const isAccountOnlyBlocked = isGuestPreview || !user;
  const isReadOnly = myRole === 'viewer' && !isGuestPreview;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    await saveSnapshot(labelDraft);
    setLabelDraft('');
    setSaving(false);
  };

  const handleRestore = async () => {
    if (!previewVersion) return;
    setRestoring(true);
    await restoreVersionById(previewVersion.version.id);
    setRestoring(false);
  };

  const totalKb = (versions.reduce((sum, v) => sum + v.byteSize, 0) / 1024).toFixed(1);

  return (
    <aside
      data-export-ignore="true"
      aria-label="Version history"
      className="popover-enter fixed right-0 bottom-0 left-0 flex max-h-[58dvh] flex-col rounded-t-2xl border-t lg:top-[72px] lg:right-4 lg:bottom-[76px] lg:left-auto lg:max-h-none lg:w-[316px] lg:rounded-2xl lg:border"
      style={{
        zIndex: 'var(--z-popover)',
        backgroundColor: 'var(--color-paper)',
        borderColor: 'var(--color-border)',
        boxShadow: 'var(--shadow-modal)',
        paddingBottom: 'max(8px, env(safe-area-inset-bottom))',
      }}
    >
      <div className="flex justify-center pt-2 lg:hidden" aria-hidden="true">
        <span className="h-1 w-9 rounded-full" style={{ backgroundColor: 'var(--color-border-strong)', opacity: 0.4 }} />
      </div>

      <div
        className="flex items-center justify-between border-b px-3.5 py-2.5"
        style={{ borderColor: 'var(--color-border)' }}
      >
        <div className="flex items-center gap-2">
          <ClockCounterClockwise size={16} weight="bold" aria-hidden="true" style={{ color: 'var(--color-ink)' }} />
          <h2 className="m-0 text-sm font-bold" style={{ color: 'var(--color-ink)' }}>
            Version history
          </h2>
        </div>
        <button
          type="button"
          onClick={() => setActivePanel('none')}
          aria-label="Close version history"
          className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-black/5"
          style={{ color: 'var(--color-ink-muted)' }}
        >
          <X size={16} aria-hidden="true" />
        </button>
      </div>

      {isAccountOnlyBlocked ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
          <span
            className="flex h-11 w-11 items-center justify-center rounded-2xl"
            style={{ backgroundColor: 'var(--color-pastel-lavender)', color: 'var(--color-ink)' }}
          >
            <ClockCounterClockwise size={22} weight="bold" aria-hidden="true" />
          </span>
          <div>
            <p className="m-0 text-sm font-bold" style={{ color: 'var(--color-ink)' }}>
              Account required
            </p>
            <p className="mt-1 mb-0 text-xs leading-relaxed" style={{ color: 'var(--color-ink-muted)' }}>
              Sign in to save boards and browse or restore version history.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setActivePanel('none');
              openAuthModal('register');
            }}
            className="min-h-[40px] rounded-xl px-4 text-xs font-semibold transition-opacity hover:opacity-90"
            style={{ backgroundColor: 'var(--color-ink)', color: 'var(--color-on-ink)' }}
          >
            Create account / Sign in
          </button>
        </div>
      ) : (
        <>
          {/* Save snapshot form + lean storage toggle */}
          {!isReadOnly && (
        <div className="space-y-2 border-b p-3" style={{ borderColor: 'var(--color-border)' }}>
          <form onSubmit={(e) => void handleSave(e)} className="flex gap-1.5">
            <input
              type="text"
              value={labelDraft}
              maxLength={60}
              onChange={(e) => setLabelDraft(e.target.value)}
              placeholder="Optional label (e.g. Spring draft)"
              aria-label="Snapshot label"
              className="min-w-0 flex-1 rounded-xl px-2.5 py-2 text-sm outline-none"
              style={{
                backgroundColor: 'var(--color-canvas)',
                border: '1px solid var(--color-border-strong)',
                color: 'var(--color-ink)',
              }}
            />
            <button
              type="submit"
              disabled={saving}
              className="flex min-h-[38px] shrink-0 items-center gap-1 rounded-xl px-3 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-60"
              style={{ backgroundColor: 'var(--color-accent-sage)' }}
            >
              <FloppyDisk size={14} aria-hidden="true" />
              Save
            </button>
          </form>

          <div className="flex items-center justify-between gap-2 text-[11px]" style={{ color: 'var(--color-ink-muted)' }}>
            <label className="flex cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                checked={autoSnapshotsEnabled}
                onChange={toggleAutoSnapshots}
                className="h-3.5 w-3.5 accent-[#2E2A26]"
              />
              <span>Auto checkpoints (every 15m, max 5)</span>
            </label>
            <span className="shrink-0 tabular-nums" style={{ color: 'var(--color-ink-subtle)' }}>
              {versions.length}/15 · {totalKb} KB
            </span>
          </div>
        </div>
      )}

      {/* Selected version restore explanation */}
      {previewVersion && (
        <div
          className="space-y-2 border-b p-3 text-xs"
          style={{
            backgroundColor: 'var(--color-pastel-cream)',
            borderColor: 'var(--color-border)',
            color: 'var(--color-ink)',
          }}
        >
          <p className="m-0 font-bold">
            Previewing {formatVersionTime(previewVersion.version.createdAt)}
          </p>
          <p className="m-0 leading-relaxed" style={{ color: 'var(--color-ink-muted)' }}>
            {formatDiffSummary(previewVersion.diff)}
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={clearPreviewVersion}
              className="min-h-[34px] flex-1 rounded-lg px-2 text-xs font-semibold"
              style={{ backgroundColor: 'var(--color-paper)', border: '1px solid var(--color-border)', color: 'var(--color-ink)' }}
            >
              Exit preview
            </button>
            {!isReadOnly && (
              <button
                type="button"
                disabled={restoring}
                onClick={() => void handleRestore()}
                className="min-h-[34px] flex-1 rounded-lg px-2 text-xs font-semibold text-white disabled:opacity-60"
                style={{ backgroundColor: 'var(--color-ink)' }}
              >
                {restoring ? 'Restoring…' : 'Restore version'}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Snapshot list */}
      <ul className="modal-scroll m-0 flex-1 list-none space-y-1 p-2">
        {versionsLoading ? (
          <li className="p-4 text-center text-xs" style={{ color: 'var(--color-ink-subtle)' }}>
            Loading snapshots…
          </li>
        ) : versions.length === 0 ? (
          <li className="p-5 text-center text-xs leading-relaxed" style={{ color: 'var(--color-ink-subtle)' }}>
            No snapshots yet. Click <strong>Save</strong> above to keep a compressed checkpoint (~1–2 KB each). Safety snapshots are also saved automatically before restoring or replacing a layout.
          </li>
        ) : (
          versions.map((v) => {
            const isPreviewing = previewVersion?.version.id === v.id;
            const meta = REASON_LABELS[v.reason] ?? REASON_LABELS.manual;
            return (
              <li
                key={v.id}
                className="flex items-center gap-1.5 rounded-xl p-1.5 transition-colors"
                style={{
                  backgroundColor: isPreviewing ? 'var(--color-pastel-cream)' : 'transparent',
                  border: isPreviewing ? '1px solid var(--color-selection)' : '1px solid transparent',
                }}
              >
                <button
                  type="button"
                  onClick={() => void previewVersionById(v.id)}
                  className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                >
                  <MiniVersionThumb version={v} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span
                        className="shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-bold"
                        style={{ backgroundColor: meta.bg, color: 'var(--color-ink)' }}
                      >
                        {meta.text}
                      </span>
                      <span className="truncate text-xs font-semibold" style={{ color: 'var(--color-ink)' }}>
                        {v.label}
                      </span>
                    </div>
                    <div className="mt-0.5 truncate text-[10px] tabular-nums" style={{ color: 'var(--color-ink-subtle)' }}>
                      {formatVersionTime(v.createdAt)} · {v.itemCount} items · {v.createdByName}
                    </div>
                  </div>
                </button>
                {!isReadOnly && (
                  <button
                    type="button"
                    aria-label={`Delete snapshot ${v.label}`}
                    onClick={() => void deleteVersionById(v.id)}
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md hover:bg-red-50"
                    style={{ color: 'var(--color-ink-subtle)' }}
                  >
                    <Trash size={13} aria-hidden="true" />
                  </button>
                )}
              </li>
            );
          })
        )}
      </ul>
        </>
      )}
    </aside>
  );
}
