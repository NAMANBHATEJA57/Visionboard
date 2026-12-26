import { useEffect, useRef } from 'react';
import { CaretLeft, CaretRight, CornersOut, X } from '@phosphor-icons/react';
import type { PresentationStop } from '@shared/presentation';
import { useBoardStore } from '@/store/useBoardStore';

interface PresentationBarProps {
  stops: PresentationStop[];
}

export function PresentationBar({ stops }: PresentationBarProps) {
  const presentationMode = useBoardStore((s) => s.presentationMode);
  const stopIdx = useBoardStore((s) => s.presentationStopIndex);
  const setStopIdx = useBoardStore((s) => s.setPresentationStopIndex);
  const setPresentationMode = useBoardStore((s) => s.setPresentationMode);
  const swipeStartRef = useRef<number | null>(null);

  const clampedIdx = Math.max(0, Math.min(stops.length - 1, stopIdx));
  const current = stops[clampedIdx] ?? stops[0];

  useEffect(() => {
    if (!presentationMode) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setPresentationMode(false);
      } else if (e.key === 'ArrowRight' || e.key === ' ') {
        e.preventDefault();
        setStopIdx(Math.min(stops.length - 1, clampedIdx + 1));
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setStopIdx(Math.max(0, clampedIdx - 1));
      } else if (e.key === 'Home') {
        e.preventDefault();
        setStopIdx(0);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [presentationMode, clampedIdx, stops.length, setStopIdx, setPresentationMode]);

  if (!presentationMode) return null;

  return (
    <div
      data-export-ignore="true"
      onPointerDown={(e) => {
        swipeStartRef.current = e.clientX;
      }}
      onPointerUp={(e) => {
        if (swipeStartRef.current === null) return;
        const dx = e.clientX - swipeStartRef.current;
        swipeStartRef.current = null;
        if (Math.abs(dx) > 48) {
          if (dx < 0) setStopIdx(Math.min(stops.length - 1, clampedIdx + 1));
          else setStopIdx(Math.max(0, clampedIdx - 1));
        }
      }}
      className="mobile-dock-safe lg-safe-bottom fixed bottom-4 left-1/2 flex max-w-[calc(100vw-24px)] -translate-x-1/2 items-center gap-1.5"
      style={{ zIndex: 'var(--z-popover)' }}
    >
      <div className="floating-panel flex items-center gap-1 rounded-full p-1.5">
        <button
          type="button"
          disabled={clampedIdx <= 0}
          onClick={() => setStopIdx(Math.max(0, clampedIdx - 1))}
          aria-label="Previous slide"
          className="flex h-10 w-10 items-center justify-center rounded-full transition-colors hover:bg-black/5 disabled:opacity-30"
          style={{ color: 'var(--color-ink)' }}
        >
          <CaretLeft size={18} weight="bold" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={() => setStopIdx(0)}
          title="Return to full board overview"
          className="flex min-h-[40px] max-w-[180px] flex-col items-center justify-center rounded-full px-3 text-center transition-colors hover:bg-black/5 sm:max-w-[260px]"
          style={{ color: 'var(--color-ink)' }}
        >
          <span className="max-w-full truncate text-xs font-bold">{current?.label ?? 'Overview'}</span>
          <span className="text-[10px] font-medium tabular-nums" style={{ color: 'var(--color-ink-subtle)' }}>
            {clampedIdx + 1} / {stops.length}
          </span>
        </button>

        <button
          type="button"
          disabled={clampedIdx >= stops.length - 1}
          onClick={() => setStopIdx(Math.min(stops.length - 1, clampedIdx + 1))}
          aria-label="Next slide"
          className="flex h-10 w-10 items-center justify-center rounded-full transition-colors hover:bg-black/5 disabled:opacity-30"
          style={{ color: 'var(--color-ink)' }}
        >
          <CaretRight size={18} weight="bold" aria-hidden="true" />
        </button>

        <span aria-hidden="true" className="mx-0.5 h-5 w-px" style={{ backgroundColor: 'var(--color-border)' }} />

        <button
          type="button"
          onClick={() => setStopIdx(0)}
          aria-label="Show full board overview"
          title="Overview (Home)"
          className="hidden h-10 w-10 items-center justify-center rounded-full transition-colors hover:bg-black/5 sm:flex"
          style={{ color: 'var(--color-ink)' }}
        >
          <CornersOut size={16} aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={() => setPresentationMode(false)}
          aria-label="Exit presentation mode"
          title="Exit (Esc)"
          className="flex h-10 items-center gap-1 rounded-full px-3 text-xs font-semibold transition-opacity hover:opacity-90"
          style={{ backgroundColor: 'var(--color-ink)', color: 'var(--color-on-ink)' }}
        >
          <X size={14} weight="bold" aria-hidden="true" />
          <span>Exit</span>
        </button>
      </div>
    </div>
  );
}
