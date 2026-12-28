import {
  ArrowClockwise,
  ArrowCounterClockwise,
  CheckCircle,
  CloudSlash,
  CornersOut,
  Layout,
  MagnifyingGlass,
  Minus,
  Play,
  Plus,
  Question,
  Sparkle,
  Stack,
  WarningCircle,
} from '@phosphor-icons/react';
import { useBoardStore } from '@/store/useBoardStore';

interface BottomStatusBarProps {
  zoom: number;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onResetZoom: () => void;
  onFitBoard: () => void;
}

export function BottomStatusBar({
  zoom,
  onZoomIn,
  onZoomOut,
  onResetZoom,
  onFitBoard,
}: BottomStatusBarProps) {
  const canUndo = useBoardStore((s) => s.canUndo);
  const canRedo = useBoardStore((s) => s.canRedo);
  const saveStatus = useBoardStore((s) => s.saveStatus);
  const activePanel = useBoardStore((s) => s.activePanel);
  const isGuestPreview = useBoardStore((s) => s.isGuestPreview);
  const setActivePanel = useBoardStore((s) => s.setActivePanel);
  const setPresentationMode = useBoardStore((s) => s.setPresentationMode);
  const openTemplateModal = useBoardStore((s) => s.openTemplateModal);
  const triggerHowToUse = useBoardStore((s) => s.triggerHowToUse);
  const undo = useBoardStore((s) => s.undo);
  const redo = useBoardStore((s) => s.redo);

  const statusMeta = {
    saved: {
      label: 'Saved',
      icon: <CheckCircle size={15} weight="fill" aria-hidden="true" />,
      color: 'var(--color-saved)',
    },
    saving: {
      label: 'Saving…',
      icon: <ArrowClockwise size={15} weight="bold" aria-hidden="true" className="animate-spin" />,
      color: 'var(--color-saving)',
    },
    offline: {
      label: 'Offline',
      icon: <CloudSlash size={15} weight="fill" aria-hidden="true" />,
      color: 'var(--color-offline)',
    },
    error: {
      label: 'Save error',
      icon: <WarningCircle size={15} weight="fill" aria-hidden="true" />,
      color: 'var(--color-error)',
    },
    guest: {
      label: 'Sample mode',
      icon: <Sparkle size={14} weight="fill" aria-hidden="true" />,
      color: 'var(--color-accent-lavender)',
    },
  }[saveStatus];

  const pct = `${Math.round(zoom * 100)}%`;

  return (
    <>
      {/* Desktop / iPad landscape bottom-left floating bar */}
      <div
        className="lg-safe-left lg-safe-bottom fixed bottom-4 left-4 hidden items-center gap-2 lg:flex"
        style={{ zIndex: 'var(--z-chrome)' }}
      >
        {/* Undo / Redo */}
        <div className="floating-panel flex h-10 items-center gap-0.5 rounded-full p-1">
          <button
            type="button"
            disabled={!canUndo}
            onClick={undo}
            aria-label="Undo"
            title="Undo (Ctrl/Cmd+Z)"
            className="flex h-8 w-8 items-center justify-center rounded-full transition-colors hover:bg-black/5 disabled:opacity-35"
            style={{ color: 'var(--color-ink)' }}
          >
            <ArrowCounterClockwise size={17} aria-hidden="true" />
          </button>
          <button
            type="button"
            disabled={!canRedo}
            onClick={redo}
            aria-label="Redo"
            title="Redo (Ctrl/Cmd+Shift+Z)"
            className="flex h-8 w-8 items-center justify-center rounded-full transition-colors hover:bg-black/5 disabled:opacity-35"
            style={{ color: 'var(--color-ink)' }}
          >
            <ArrowClockwise size={17} aria-hidden="true" />
          </button>
        </div>

        {/* Zoom controls */}
        <div className="floating-panel flex h-10 items-center gap-0.5 rounded-full p-1">
          <button
            type="button"
            onClick={onZoomOut}
            aria-label="Zoom out"
            className="flex h-8 w-8 items-center justify-center rounded-full transition-colors hover:bg-black/5"
            style={{ color: 'var(--color-ink)' }}
          >
            <Minus size={15} weight="bold" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onResetZoom}
            aria-label={`Reset zoom, currently ${pct}`}
            className="h-8 min-w-[52px] rounded-full px-1.5 text-xs font-semibold tabular-nums transition-colors hover:bg-black/5"
            style={{ color: 'var(--color-ink)' }}
          >
            {pct}
          </button>
          <button
            type="button"
            onClick={onZoomIn}
            aria-label="Zoom in"
            className="flex h-8 w-8 items-center justify-center rounded-full transition-colors hover:bg-black/5"
            style={{ color: 'var(--color-ink)' }}
          >
            <Plus size={15} weight="bold" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onFitBoard}
            aria-label="Fit collage to screen"
            title="Fit board"
            className="flex h-8 w-8 items-center justify-center rounded-full transition-colors hover:bg-black/5"
            style={{ color: 'var(--color-ink)' }}
          >
            <CornersOut size={15} aria-hidden="true" />
          </button>
        </div>

        {/* Single atomic live region for autosave status — click to open Version History */}
        <button
          type="button"
          onClick={() => setActivePanel(activePanel === 'history' ? 'none' : 'history')}
          aria-pressed={activePanel === 'history'}
          title="Open version history"
          className="floating-panel flex h-10 items-center gap-1.5 rounded-full px-3 text-xs font-semibold whitespace-nowrap transition-colors hover:bg-white"
          style={{ color: statusMeta.color }}
        >
          {statusMeta.icon}
          <span role="status" aria-atomic="true">
            {statusMeta.label}
          </span>
        </button>
      </div>

      {/* Phone & iPad portrait compact secondary strip under top pills */}
      <div
        className="mobile-status-strip fixed flex items-center justify-between gap-1.5 lg:hidden"
        style={{ zIndex: 'var(--z-chrome)', pointerEvents: 'none' }}
      >
        <div className="floating-panel pointer-events-auto flex h-10 items-center gap-0.5 rounded-full p-0.5">
          <button
            type="button"
            disabled={!canUndo}
            onClick={undo}
            aria-label="Undo"
            className="flex h-9 w-8 items-center justify-center rounded-full transition-colors active:bg-black/10 disabled:opacity-35 sm:w-9"
            style={{ color: 'var(--color-ink)' }}
          >
            <ArrowCounterClockwise size={17} aria-hidden="true" />
          </button>
          <button
            type="button"
            disabled={!canRedo}
            onClick={redo}
            aria-label="Redo"
            className="flex h-9 w-8 items-center justify-center rounded-full transition-colors active:bg-black/10 disabled:opacity-35 sm:w-9"
            style={{ color: 'var(--color-ink)' }}
          >
            <ArrowClockwise size={17} aria-hidden="true" />
          </button>
          <span
            aria-hidden="true"
            className="mx-0.5 h-5 w-px"
            style={{ backgroundColor: 'var(--color-border)' }}
          />
          <button
            type="button"
            onClick={onResetZoom}
            aria-label={`Reset zoom, currently ${pct}`}
            className="hidden h-9 min-w-[44px] items-center justify-center rounded-full px-1.5 text-xs font-semibold tabular-nums transition-colors active:bg-black/10 sm:flex"
            style={{ color: 'var(--color-ink)' }}
          >
            {pct}
          </button>
          <button
            type="button"
            onClick={onFitBoard}
            aria-label="Fit collage to screen"
            title="Fit to screen"
            className="flex h-9 w-8 items-center justify-center gap-1 rounded-full transition-colors active:bg-black/10 sm:w-auto sm:px-2 sm:text-xs sm:font-semibold"
            style={{ color: 'var(--color-ink)' }}
          >
            <CornersOut size={16} aria-hidden="true" />
            <span className="hidden sm:inline">Fit</span>
          </button>
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5">
          {/* Compact Search / Layers / Present / Layouts / Help triggers on phones & portrait iPads */}
          <div className="floating-panel flex h-10 items-center gap-0.5 rounded-full p-0.5">
            <button
              type="button"
              onClick={() => setActivePanel(activePanel === 'search' ? 'none' : 'search')}
              aria-label="Search and filter items"
              aria-pressed={activePanel === 'search'}
              className="flex h-9 w-8 items-center justify-center rounded-full transition-colors sm:w-9"
              style={{
                backgroundColor: activePanel === 'search' ? 'var(--color-ink)' : 'transparent',
                color: activePanel === 'search' ? 'var(--color-on-ink)' : 'var(--color-ink)',
              }}
            >
              <MagnifyingGlass size={16} aria-hidden="true" />
            </button>
            <button
              type="button"
              data-tour="btn-layers"
              onClick={() => setActivePanel(activePanel === 'layers' ? 'none' : 'layers')}
              aria-label="Open layers panel"
              aria-pressed={activePanel === 'layers'}
              className="flex h-9 w-8 items-center justify-center rounded-full transition-colors sm:w-9"
              style={{
                backgroundColor: activePanel === 'layers' ? 'var(--color-ink)' : 'transparent',
                color: activePanel === 'layers' ? 'var(--color-on-ink)' : 'var(--color-ink)',
              }}
            >
              <Stack size={16} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setPresentationMode(true)}
              aria-label="Enter presentation mode"
              className="flex h-9 w-8 items-center justify-center rounded-full transition-colors hover:bg-black/5 sm:w-9"
              style={{ color: 'var(--color-ink)' }}
            >
              <Play size={15} weight="fill" aria-hidden="true" />
            </button>
            <button
              type="button"
              data-tour="btn-layouts"
              onClick={() => openTemplateModal(isGuestPreview ? 'apply' : 'create')}
              aria-label="Starter layouts"
              title="Starter layouts"
              className="flex h-9 w-8 items-center justify-center gap-1 rounded-full transition-colors hover:bg-black/5 sm:w-auto sm:px-2 sm:text-xs sm:font-semibold"
              style={{ color: 'var(--color-ink)' }}
            >
              <Layout size={16} weight="regular" aria-hidden="true" />
              <span className="hidden sm:inline">Layouts</span>
            </button>
            <button
              type="button"
              onClick={triggerHowToUse}
              aria-label="How to use"
              title="How to use"
              className="flex h-9 w-8 items-center justify-center gap-1 rounded-full transition-colors hover:bg-black/5 sm:w-auto sm:px-2 sm:text-xs sm:font-semibold"
              style={{ color: 'var(--color-ink)' }}
            >
              <Question size={16} weight="bold" aria-hidden="true" />
              <span className="hidden sm:inline">Help</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setActivePanel(activePanel === 'history' ? 'none' : 'history')}
            aria-label={`${statusMeta.label} — open version history`}
            className="floating-panel flex h-10 w-8 items-center justify-center gap-1 rounded-full text-[11px] font-semibold whitespace-nowrap sm:w-auto sm:px-2.5"
            style={{ color: statusMeta.color }}
          >
            {statusMeta.icon}
            <span className="hidden sm:inline">{statusMeta.label}</span>
          </button>
        </div>
      </div>
    </>
  );
}
