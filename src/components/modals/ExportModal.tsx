import { useMemo, useState } from 'react';
import {
  Desktop,
  DeviceMobile,
  DeviceTablet,
  DownloadSimple,
  Monitor,
  SpinnerGap,
  WarningCircle,
} from '@phosphor-icons/react';
import {
  computeWallpaperLayout,
  exportBoardToPng,
  exportWallpaperToPng,
  findUncachedExternalImages,
  WALLPAPER_PRESETS,
  type WallpaperPreset,
  type WallpaperPresetId,
} from '@/lib/exportBoard';
import { api } from '@/lib/api';
import type { ViewportState } from '@shared/geometry';
import type { BoardBackground, BoardItem } from '@shared/types';
import { useBoardStore } from '@/store/useBoardStore';
import { AccessibleDialog } from '../ui/AccessibleDialog';

interface ExportModalProps {
  getWorldElement: () => HTMLElement | null;
  getViewportElement: () => HTMLElement | null;
  viewport: ViewportState;
}

const NOTE_PREVIEW_HEX: Record<string, string> = {
  blush: '#F1D2D3',
  lavender: '#E1D7EE',
  butter: '#F8EBB8',
  sage: '#D3E1D3',
  cream: '#F7F1E5',
  mist: '#DAE5EC',
};

function getItemPreviewFill(item: BoardItem): string {
  if (item.type === 'note') return NOTE_PREVIEW_HEX[item.props.color] ?? '#F8EBB8';
  if (item.type === 'image') return '#D4C7BA';
  if (item.type === 'title_cutout') return '#2E2A26';
  if (item.type === 'stamp') return item.props.inkColor || '#9E5861';
  if (item.type === 'doodle') return item.props.strokeColor || '#6A5488';
  return '#625951';
}

function WallpaperPreview({
  items,
  preset,
  fit,
  clockSafeTop,
  boardBackground,
}: {
  items: BoardItem[];
  preset: WallpaperPreset;
  fit: 'fit' | 'fill';
  clockSafeTop: boolean;
  boardBackground: BoardBackground;
}) {
  const activeItems = useMemo(() => items.filter((i) => !i.deletedAt), [items]);
  const layout = useMemo(
    () => computeWallpaperLayout(activeItems, preset, fit, clockSafeTop),
    [activeItems, preset, fit, clockSafeTop],
  );

  const bg =
    boardBackground === 'kraft'
      ? '#EFE5D5'
      : boardBackground === 'blush'
        ? '#F9EFEF'
        : '#FBF8F3';
  const maxPreviewH = 128;
  const maxPreviewW = 240;
  const aspect = preset.width / preset.height;
  const frameH = Math.min(maxPreviewH, maxPreviewW / aspect);
  const frameW = frameH * aspect;

  return (
    <div
      className="flex flex-col items-center justify-center rounded-xl py-3"
      style={{ backgroundColor: 'var(--color-canvas)', border: '1px solid var(--color-border)' }}
    >
      <div
        className="relative overflow-hidden rounded-lg shadow-sm"
        style={{
          width: `${Math.round(frameW)}px`,
          height: `${Math.round(frameH)}px`,
          backgroundColor: bg,
          border: '1px solid var(--color-border-strong)',
        }}
      >
        <svg
          viewBox={`0 0 ${preset.width} ${preset.height}`}
          className="block h-full w-full"
          aria-hidden="true"
        >
          <g transform={`translate(${layout.tx} ${layout.ty}) scale(${layout.scale})`}>
            {activeItems.map((item) => (
              <rect
                key={item.id}
                x={item.x}
                y={item.y}
                width={item.width}
                height={item.height}
                rx={item.type === 'stamp' ? 14 : 6}
                fill={getItemPreviewFill(item)}
                opacity={item.type === 'doodle' ? 0.55 : 0.92}
                stroke="rgba(46,42,38,0.12)"
                strokeWidth={4}
                transform={`rotate(${item.rotation} ${item.x + item.width / 2} ${item.y + item.height / 2})`}
              />
            ))}
          </g>
        </svg>

        {preset.supportsClockSpace && clockSafeTop && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-[11%] left-1/2 -translate-x-1/2 text-center font-semibold tabular-nums"
            style={{
              fontSize: '12px',
              lineHeight: 1,
              color: 'rgba(46,42,38,0.38)',
            }}
          >
            9:41
          </div>
        )}
      </div>
      <span className="mt-1.5 text-[11px] tabular-nums" style={{ color: 'var(--color-ink-subtle)' }}>
        {preset.width} × {preset.height} px · {preset.ratioLabel}
      </span>
    </div>
  );
}

function presetIcon(id: WallpaperPresetId) {
  switch (id) {
    case 'phone':
      return <DeviceMobile size={16} aria-hidden="true" />;
    case 'desktop':
      return <Desktop size={16} aria-hidden="true" />;
    case 'tablet':
      return <DeviceTablet size={16} aria-hidden="true" />;
    case 'ultrawide':
      return <Monitor size={16} aria-hidden="true" />;
  }
}

export function ExportModal({
  getWorldElement,
  getViewportElement,
  viewport,
}: ExportModalProps) {
  const open = useBoardStore((s) => s.exportOpen);
  const setExportOpen = useBoardStore((s) => s.setExportOpen);
  const boardTitle = useBoardStore((s) => s.boardTitle);
  const backgroundStyle = useBoardStore((s) => s.backgroundStyle);
  const boardId = useBoardStore((s) => s.boardId);
  const isGuestPreview = useBoardStore((s) => s.isGuestPreview);
  const items = useBoardStore((s) => s.items);
  const visibleItems = useMemo(() => items.filter((i) => !i.props.hidden), [items]);
  const commitItemUpdate = useBoardStore((s) => s.commitItemUpdate);
  const showToast = useBoardStore((s) => s.showToast);

  const [tab, setTab] = useState<'png' | 'wallpaper'>('png');
  const [scope, setScope] = useState<'full' | 'view'>('full');
  const [scale, setScale] = useState<1 | 2>(2);
  const [background, setBackground] = useState<'paper' | 'transparent'>('paper');

  const [presetId, setPresetId] = useState<WallpaperPresetId>('phone');
  const [fit, setFit] = useState<'fit' | 'fill'>('fit');
  const [clockSafeTop, setClockSafeTop] = useState(true);

  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [caching, setCaching] = useState(false);

  const activePreset = WALLPAPER_PRESETS.find((p) => p.id === presetId) ?? WALLPAPER_PRESETS[0];
  const uncachedUrls = findUncachedExternalImages(items);

  const handleCacheExternal = async () => {
    if (!boardId || isGuestPreview) return;
    setCaching(true);
    try {
      for (const item of items) {
        if (item.type !== 'image') continue;
        if (!uncachedUrls.includes(item.props.src)) continue;
        const cached = await api.cacheLinkedImage(boardId, item.props.src);
        commitItemUpdate(
          item.id,
          { props: { src: item.props.src } },
          { props: { src: cached.url, assetId: cached.id } },
          false,
        );
      }
      setError(null);
      showToast('Linked images cached for export', 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not cache linked images.');
    } finally {
      setCaching(false);
    }
  };

  const handleExport = async () => {
    const worldEl = getWorldElement();
    const vpEl = getViewportElement();
    if (!worldEl || !vpEl) return;

    setExporting(true);
    setError(null);
    const result =
      tab === 'wallpaper'
        ? await exportWallpaperToPng({
            preset: activePreset,
            fit,
            clockSafeTop,
            boardBackground: backgroundStyle,
            boardTitle,
            items: visibleItems,
            worldElement: worldEl,
          })
        : await exportBoardToPng({
            scope,
            scale,
            background,
            boardBackground: backgroundStyle,
            boardTitle,
            items: visibleItems,
            worldElement: worldEl,
            viewportElement: vpEl,
            viewport,
          });
    setExporting(false);

    if (!result.ok) {
      setError(result.message);
      return;
    }
    showToast(`Exported ${result.filename}`, 'success');
    setExportOpen(false);
  };

  return (
    <AccessibleDialog
      open={open}
      onClose={() => setExportOpen(false)}
      title="Export board"
      description="Download a crisp PNG snapshot or a sized wallpaper without toolbars or handles."
    >
      <div className="space-y-4">
        {/* Mode switcher: Board PNG vs Wallpaper */}
        <div
          className="grid grid-cols-2 rounded-xl p-1"
          style={{ backgroundColor: 'var(--color-canvas)' }}
          role="tablist"
          aria-label="Export format"
        >
          {(
            [
              { id: 'png', label: 'Board PNG' },
              { id: 'wallpaper', label: 'Wallpaper' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              role="tab"
              aria-selected={tab === opt.id}
              onClick={() => {
                setTab(opt.id);
                setError(null);
              }}
              className="min-h-[38px] rounded-lg text-sm font-semibold transition-colors"
              style={{
                backgroundColor: tab === opt.id ? 'var(--color-paper)' : 'transparent',
                color: 'var(--color-ink)',
                boxShadow: tab === opt.id ? '0 1px 3px rgba(46,42,38,0.08)' : 'none',
              }}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {tab === 'png' ? (
          <>
            {/* Area */}
            <div>
              <span
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider"
                style={{ color: 'var(--color-ink-subtle)' }}
              >
                Area
              </span>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { id: 'full', label: 'Full collage' },
                    { id: 'view', label: 'Current view' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={scope === opt.id}
                    onClick={() => setScope(opt.id)}
                    className="min-h-[40px] rounded-xl text-sm font-semibold"
                    style={{
                      backgroundColor: scope === opt.id ? 'var(--color-ink)' : 'var(--color-canvas)',
                      color: scope === opt.id ? 'var(--color-on-ink)' : 'var(--color-ink)',
                      border: '1px solid var(--color-border)',
                    }}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Resolution */}
            <div>
              <span
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider"
                style={{ color: 'var(--color-ink-subtle)' }}
              >
                Quality
              </span>
              <div className="grid grid-cols-2 gap-2">
                {([1, 2] as const).map((val) => (
                  <button
                    key={val}
                    type="button"
                    aria-pressed={scale === val}
                    onClick={() => setScale(val)}
                    className="min-h-[40px] rounded-xl text-sm font-semibold"
                    style={{
                      backgroundColor: scale === val ? 'var(--color-ink)' : 'var(--color-canvas)',
                      color: scale === val ? 'var(--color-on-ink)' : 'var(--color-ink)',
                      border: '1px solid var(--color-border)',
                    }}
                  >
                    {val === 2 ? '2× Crisp (Retina)' : '1× Standard'}
                  </button>
                ))}
              </div>
            </div>

            {/* Background */}
            <div>
              <span
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider"
                style={{ color: 'var(--color-ink-subtle)' }}
              >
                Background
              </span>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { id: 'paper', label: 'Board paper' },
                    { id: 'transparent', label: 'Transparent' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={background === opt.id}
                    onClick={() => setBackground(opt.id)}
                    className="min-h-[40px] rounded-xl text-sm font-semibold"
                    style={{
                      backgroundColor:
                        background === opt.id ? 'var(--color-ink)' : 'var(--color-canvas)',
                      color: background === opt.id ? 'var(--color-on-ink)' : 'var(--color-ink)',
                      border: '1px solid var(--color-border)',
                    }}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </>
        ) : (
          <>
            <WallpaperPreview
              items={visibleItems}
              preset={activePreset}
              fit={fit}
              clockSafeTop={clockSafeTop}
              boardBackground={backgroundStyle}
            />

            {/* Device preset */}
            <div>
              <span
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider"
                style={{ color: 'var(--color-ink-subtle)' }}
              >
                Device size
              </span>
              <div className="grid grid-cols-2 gap-2">
                {WALLPAPER_PRESETS.map((p) => {
                  const active = p.id === presetId;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setPresetId(p.id)}
                      className="flex min-h-[44px] items-center gap-2 rounded-xl px-3 text-left text-sm font-semibold"
                      style={{
                        backgroundColor: active ? 'var(--color-ink)' : 'var(--color-canvas)',
                        color: active ? 'var(--color-on-ink)' : 'var(--color-ink)',
                        border: '1px solid var(--color-border)',
                      }}
                    >
                      {presetIcon(p.id)}
                      <span className="min-w-0 flex-1 truncate">{p.label}</span>
                      <span
                        className="shrink-0 text-[10px] font-medium tabular-nums"
                        style={{ opacity: active ? 0.78 : 0.65 }}
                      >
                        {p.ratioLabel}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Framing */}
            <div>
              <span
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider"
                style={{ color: 'var(--color-ink-subtle)' }}
              >
                Framing
              </span>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { id: 'fit', label: 'Fit whole collage' },
                    { id: 'fill', label: 'Fill screen' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={fit === opt.id}
                    onClick={() => setFit(opt.id)}
                    className="min-h-[40px] rounded-xl text-sm font-semibold"
                    style={{
                      backgroundColor: fit === opt.id ? 'var(--color-ink)' : 'var(--color-canvas)',
                      color: fit === opt.id ? 'var(--color-on-ink)' : 'var(--color-ink)',
                      border: '1px solid var(--color-border)',
                    }}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Lock-screen clock space toggle for phones */}
            {activePreset.supportsClockSpace && (
              <label
                className="flex cursor-pointer items-center gap-2.5 text-xs font-medium"
                style={{ color: 'var(--color-ink-muted)' }}
              >
                <input
                  type="checkbox"
                  checked={clockSafeTop}
                  onChange={(e) => setClockSafeTop(e.target.checked)}
                  className="h-4 w-4 accent-[#2E2A26]"
                />
                Leave space at top for the lock-screen clock
              </label>
            )}
          </>
        )}

        {uncachedUrls.length > 0 && !isGuestPreview && (
          <div
            className="rounded-xl p-3 text-xs leading-relaxed"
            style={{ backgroundColor: 'var(--color-pastel-butter)', color: 'var(--color-ink)' }}
          >
            <p className="m-0 mb-2 font-medium">
              {uncachedUrls.length} external linked image{uncachedUrls.length > 1 ? 's' : ''} may block export.
            </p>
            <button
              type="button"
              disabled={caching}
              onClick={() => void handleCacheExternal()}
              className="min-h-[34px] rounded-lg px-3 text-xs font-semibold text-white"
              style={{ backgroundColor: 'var(--color-ink)' }}
            >
              {caching ? 'Caching…' : 'Cache images to board'}
            </button>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl p-3 text-xs"
            style={{ backgroundColor: 'rgba(180,62,62,0.08)', color: 'var(--color-error)' }}
          >
            <WarningCircle size={16} weight="fill" className="mt-0.5 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <button
          type="button"
          disabled={exporting}
          onClick={() => void handleExport()}
          className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl text-sm font-semibold transition-opacity hover:opacity-90 disabled:opacity-60"
          style={{ backgroundColor: 'var(--color-accent-sage)', color: '#FFFFFF' }}
        >
          {exporting ? (
            <SpinnerGap size={18} className="animate-spin" aria-hidden="true" />
          ) : (
            <DownloadSimple size={18} aria-hidden="true" />
          )}
          {exporting
            ? 'Rendering PNG…'
            : tab === 'wallpaper'
              ? `Download ${activePreset.label} Wallpaper`
              : 'Download PNG'}
        </button>
      </div>
    </AccessibleDialog>
  );
}
