import { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle, Info, WarningCircle } from '@phosphor-icons/react';
import type { ViewportState } from '@shared/geometry';
import { BoardViewport, type BoardViewportHandle } from './components/BoardViewport';
import { BoardSwitcherPill } from './components/chrome/BoardSwitcherPill';
import { BottomStatusBar } from './components/chrome/BottomStatusBar';
import { ContextualToolbar } from './components/chrome/ContextualToolbar';
import { ToolDock } from './components/chrome/ToolDock';
import { TopRightCluster } from './components/chrome/TopRightCluster';
import { AuthModal } from './components/modals/AuthModal';
import { ExportModal } from './components/modals/ExportModal';
import { RevokedNoticeModal } from './components/modals/RevokedNoticeModal';
import { ShareModal } from './components/modals/ShareModal';
import { useBoardStore } from './store/useBoardStore';

export function App() {
  const bootstrap = useBoardStore((s) => s.bootstrap);
  const toast = useBoardStore((s) => s.toast);
  const clearToast = useBoardStore((s) => s.clearToast);
  const isGuestPreview = useBoardStore((s) => s.isGuestPreview);
  const selectedId = useBoardStore((s) => s.selectedId);

  const viewportRef = useRef<BoardViewportHandle>(null);
  const [viewport, setViewport] = useState<ViewportState>({ x: 0, y: 0, zoom: 1 });

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  const getViewportCenter = useCallback(() => {
    return viewportRef.current?.getViewportCenter() ?? { x: 520, y: 360 };
  }, []);

  return (
    <main className="relative h-dvh w-screen overflow-hidden">
      {/* Full-screen tactile collage board */}
      <BoardViewport ref={viewportRef} onViewportChange={setViewport} />

      {/* Minimal floating UI chrome (zero persistent headers or navbars) */}
      <BoardSwitcherPill />
      <TopRightCluster />
      <ToolDock getViewportCenter={getViewportCenter} />
      <BottomStatusBar
        zoom={viewport.zoom}
        onZoomIn={() => viewportRef.current?.zoomIn()}
        onZoomOut={() => viewportRef.current?.zoomOut()}
        onResetZoom={() => viewportRef.current?.resetZoom()}
        onFitBoard={() => viewportRef.current?.fitBoard()}
      />
      <ContextualToolbar />

      {/* Subtle guest hint pill at bottom-center on desktop (hidden while a piece toolbar is open) */}
      {isGuestPreview && !selectedId && (
        <div
          className="pointer-events-none fixed bottom-4 left-1/2 hidden -translate-x-1/2 md:block"
          style={{ zIndex: 'var(--z-chrome)' }}
        >
          <span
            className="floating-panel rounded-full px-3.5 py-1.5 text-xs font-medium whitespace-nowrap"
            style={{ color: 'var(--color-ink-muted)' }}
          >
            Double-click any note or Polaroid to edit · Sign in to save &amp; collaborate
          </span>
        </div>
      )}

      {/* Dialogs */}
      <AuthModal />
      <ShareModal />
      <ExportModal
        getWorldElement={() => viewportRef.current?.getWorldElement() ?? null}
        getViewportElement={() => viewportRef.current?.getViewportElement() ?? null}
        viewport={viewport}
      />
      <RevokedNoticeModal />

      {/* Transient toast notifications */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="popover-enter fixed top-16 left-1/2 -translate-x-1/2 sm:top-5"
          style={{ zIndex: 'var(--z-toast)' }}
        >
          <button
            type="button"
            onClick={clearToast}
            className="floating-panel flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold shadow-md"
            style={{
              color:
                toast.tone === 'error'
                  ? 'var(--color-error)'
                  : toast.tone === 'success'
                    ? 'var(--color-saved)'
                    : 'var(--color-ink)',
            }}
          >
            {toast.tone === 'error' ? (
              <WarningCircle size={15} weight="fill" aria-hidden="true" />
            ) : toast.tone === 'success' ? (
              <CheckCircle size={15} weight="fill" aria-hidden="true" />
            ) : (
              <Info size={15} weight="fill" aria-hidden="true" />
            )}
            <span>{toast.text}</span>
          </button>
        </div>
      )}
    </main>
  );
}
