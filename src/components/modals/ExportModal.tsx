import { useState } from 'react';
import { DownloadSimple, SpinnerGap, WarningCircle } from '@phosphor-icons/react';
import { exportBoardToPng, findUncachedExternalImages } from '@/lib/exportBoard';
import { api } from '@/lib/api';
import type { ViewportState } from '@shared/geometry';
import { useBoardStore } from '@/store/useBoardStore';
import { AccessibleDialog } from '../ui/AccessibleDialog';

interface ExportModalProps {
  getWorldElement: () => HTMLElement | null;
  getViewportElement: () => HTMLElement | null;
  viewport: ViewportState;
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
  const commitItemUpdate = useBoardStore((s) => s.commitItemUpdate);
  const showToast = useBoardStore((s) => s.showToast);

  const [scope, setScope] = useState<'full' | 'view'>('full');
  const [scale, setScale] = useState<1 | 2>(2);
  const [background, setBackground] = useState<'paper' | 'transparent'>('paper');
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [caching, setCaching] = useState(false);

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
    const result = await exportBoardToPng({
      scope,
      scale,
      background,
      boardBackground: backgroundStyle,
      boardTitle,
      items,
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
      description="Download a crisp PNG snapshot without selection handles or floating toolbars."
    >
      <div className="space-y-4">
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
          {exporting ? 'Rendering PNG…' : 'Download PNG'}
        </button>
      </div>
    </AccessibleDialog>
  );
}
