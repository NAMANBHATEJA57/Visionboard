import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle, ClockCounterClockwise, Eye, Info, WarningCircle } from '@phosphor-icons/react';
import type { ViewportState } from '@shared/geometry';
import { buildPresentationStops } from '@shared/presentation';
import { BoardViewport, type BoardViewportHandle } from './components/BoardViewport';
import { BoardSwitcherPill } from './components/chrome/BoardSwitcherPill';
import { BottomStatusBar } from './components/chrome/BottomStatusBar';
import { ContextualToolbar } from './components/chrome/ContextualToolbar';
import { PresentationBar } from './components/chrome/PresentationBar';
import { SplashScreen } from './components/chrome/SplashScreen';
import { ToolDock } from './components/chrome/ToolDock';
import { TopRightCluster } from './components/chrome/TopRightCluster';
import { TutorialOverlay } from './components/chrome/TutorialOverlay';
import { AccountModal } from './components/modals/AccountModal';
import { AuthModal } from './components/modals/AuthModal';
import { ExportModal } from './components/modals/ExportModal';
import { RevokedNoticeModal } from './components/modals/RevokedNoticeModal';
import { ShareModal } from './components/modals/ShareModal';
import { TemplateModal } from './components/modals/TemplateModal';
import { WelcomeGuideModal } from './components/modals/WelcomeGuideModal';
import { LayersPanel } from './components/panels/LayersPanel';
import { SearchPanel } from './components/panels/SearchPanel';
import { VersionHistoryPanel } from './components/panels/VersionHistoryPanel';
import { useBoardStore } from './store/useBoardStore';

export function App() {
  const bootstrap = useBoardStore((s) => s.bootstrap);
  const toast = useBoardStore((s) => s.toast);
  const clearToast = useBoardStore((s) => s.clearToast);
  const isGuestPreview = useBoardStore((s) => s.isGuestPreview);
  const myRole = useBoardStore((s) => s.myRole);
  const items = useBoardStore((s) => s.items);
  const selectedIds = useBoardStore((s) => s.selectedIds);
  const presentationMode = useBoardStore((s) => s.presentationMode);
  const previewVersion = useBoardStore((s) => s.previewVersion);
  const clearPreviewVersion = useBoardStore((s) => s.clearPreviewVersion);
  const followingClientId = useBoardStore((s) => s.followingClientId);
  const presence = useBoardStore((s) => s.presence);
  const setFollowingClientId = useBoardStore((s) => s.setFollowingClientId);
  const followed = followingClientId
    ? presence.find((p) => p.clientId === followingClientId) ?? null
    : null;
  const isReadOnly = myRole === 'viewer' && !isGuestPreview;
  const presentationStops = useMemo(
    () => (presentationMode ? buildPresentationStops(items, selectedIds) : []),
    [presentationMode, items, selectedIds],
  );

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
      <BoardViewport
        ref={viewportRef}
        onViewportChange={setViewport}
        presentationStops={presentationStops}
      />

      {/* Minimal floating UI chrome (hidden during Presentation Mode) */}
      {!presentationMode && (
        <>
          <BoardSwitcherPill />
          <TopRightCluster />
          {!previewVersion && <ToolDock getViewportCenter={getViewportCenter} />}
          <BottomStatusBar
            zoom={viewport.zoom}
            onZoomIn={() => viewportRef.current?.zoomIn()}
            onZoomOut={() => viewportRef.current?.zoomOut()}
            onResetZoom={() => viewportRef.current?.resetZoom()}
            onFitBoard={() => viewportRef.current?.fitBoard()}
          />
          {!previewVersion && <ContextualToolbar />}
          <LayersPanel />
          <SearchPanel />
          <VersionHistoryPanel />
        </>
      )}

      {/* Presentation Mode pill */}
      <PresentationBar stops={presentationStops} />

      {/* Snapshot read-only preview banner */}
      {!presentationMode && previewVersion && (
        <div
          data-export-ignore="true"
          className="safe-top-bar fixed left-1/2 -translate-x-1/2 translate-y-[52px] lg:translate-y-0"
          style={{ zIndex: 'var(--z-popover)' }}
        >
          <div
            className="floating-panel flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap"
            style={{ backgroundColor: 'var(--color-pastel-cream)', color: 'var(--color-ink)' }}
          >
            <ClockCounterClockwise size={14} weight="bold" aria-hidden="true" />
            <span>
              Previewing{' '}
              {new Date(previewVersion.version.createdAt).toLocaleString(undefined, {
                month: 'short',
                day: 'numeric',
                hour: 'numeric',
                minute: '2-digit',
              })}
            </span>
            <button
              type="button"
              onClick={clearPreviewVersion}
              className="rounded-full px-2 py-0.5 text-[11px] font-bold underline"
              style={{ color: 'var(--color-selection)' }}
            >
              Exit
            </button>
          </div>
        </div>
      )}

      {/* Subtle guest hint pill at bottom-center on wide desktops only so it never overlaps controls */}
      {!presentationMode && !previewVersion && isGuestPreview && selectedIds.length === 0 && (
        <div
          className="lg-safe-bottom pointer-events-none fixed bottom-4 left-1/2 hidden -translate-x-1/2 xl:block"
          style={{ zIndex: 'var(--z-chrome)' }}
        >
          <span
            className="floating-panel rounded-full px-3.5 py-1.5 text-xs font-medium whitespace-nowrap"
            style={{ color: 'var(--color-ink-muted)' }}
          >
            Double-click to edit · Sign in to save &amp; collaborate
          </span>
        </div>
      )}

      {/* Calm view-only indicator for viewers */}
      {!presentationMode && !previewVersion && isReadOnly && (
        <div
          className="mobile-dock-safe pointer-events-none fixed left-1/2 -translate-x-1/2 lg:bottom-4"
          style={{ zIndex: 'var(--z-chrome)' }}
        >
          <span
            className="floating-panel inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap"
            style={{ color: 'var(--color-ink-muted)' }}
          >
            <Eye size={14} weight="bold" aria-hidden="true" />
            View only
          </span>
        </div>
      )}

      {/* Live following indicator */}
      {!presentationMode && !previewVersion && followed && (
        <div
          data-export-ignore="true"
          className="safe-top-bar fixed left-1/2 -translate-x-1/2 translate-y-[52px] lg:translate-y-0"
          style={{ zIndex: 'var(--z-chrome)' }}
        >
          <div
            className="floating-panel flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold"
            style={{ color: 'var(--color-ink)' }}
          >
            <span
              className="h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: followed.avatarColor }}
              aria-hidden="true"
            />
            <span>Following {followed.displayName}</span>
            <button
              type="button"
              onClick={() => setFollowingClientId(null)}
              className="rounded-full px-2 py-0.5 text-[11px] font-semibold transition-colors hover:bg-black/5"
              style={{ color: 'var(--color-accent-blush)' }}
            >
              Stop
            </button>
          </div>
        </div>
      )}

      {/* Dialogs */}
      <AuthModal />
      <TemplateModal />
      <AccountModal />
      <ShareModal />
      <WelcomeGuideModal />
      <TutorialOverlay />
      <SplashScreen />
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
          className="popover-enter safe-top-bar fixed left-1/2 -translate-x-1/2 translate-y-[52px] lg:translate-y-0"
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
