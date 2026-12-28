import { useCallback, useEffect, useState } from 'react';
import {
  ArrowsOutCardinal,
  CheckCircle,
  DownloadSimple,
  Image as ImageIcon,
  NotePencil,
  Play,
  Stack,
  X,
} from '@phosphor-icons/react';
import { useBoardStore } from '@/store/useBoardStore';
import { AccessibleDialog } from '../ui/AccessibleDialog';

interface TourStep {
  title: string;
  body: string;
  viewerBody?: string;
  selector: string;
  fallbackCanvas?: boolean;
  icon: React.ReactNode;
}

const TOUR_STEPS: TourStep[] = [
  {
    title: 'Add a photo',
    body: 'Click Photo to upload from your device, paste a link with preview, or drop an image right onto the board. Turn any photo into a Poster, Print, Polaroid, or die-cut Sticker.',
    viewerBody: 'You have view-only access on this board. Board owners and editors use the Photo tool to add posters, prints, Polaroids, and stickers.',
    selector: '[data-tour="tool-photo"]',
    icon: <ImageIcon size={18} weight="bold" aria-hidden="true" />,
  },
  {
    title: 'Add a note',
    body: 'Click Note to place a soft pastel torn-paper note, then type right on it (Enter saves). Customize its torn edge, alignment, ink color, and tape, pin, or clip.',
    viewerBody: 'Editors can place pastel torn-paper notes, text labels, doodles, and 2027 date stamps anywhere on the board.',
    selector: '[data-tour="tool-note"]',
    icon: <NotePencil size={18} weight="bold" aria-hidden="true" />,
  },
  {
    title: 'Move & resize a piece',
    body: 'Drag any piece with your mouse or one finger. Grab a corner handle to resize, the bottom stem to rotate, and pinch or scroll to zoom around the collage.',
    viewerBody: 'Pan with one finger or drag the canvas, and pinch or scroll to zoom in closer on any photo or note.',
    selector: '[data-board-item]',
    fallbackCanvas: true,
    icon: <ArrowsOutCardinal size={18} weight="bold" aria-hidden="true" />,
  },
  {
    title: 'Change layer order',
    body: 'Open Layers to drag pieces front-to-back, rename them, hide or lock background items, and keep dense collages tidy.',
    selector: '[data-tour="btn-layers"]',
    icon: <Stack size={18} weight="bold" aria-hidden="true" />,
  },
  {
    title: 'Save or export your board',
    body: 'Changes autosave live when signed in — click the Saved pill anytime for Version history. Use Export to download crisp PNGs or Phone & Desktop wallpapers.',
    selector: '[data-tour="btn-export"]',
    icon: <DownloadSimple size={18} weight="bold" aria-hidden="true" />,
  },
];

interface SpotlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

function findVisibleTargetRect(selector: string, fallbackCanvas?: boolean): SpotlightRect | null {
  const candidates = Array.from(document.querySelectorAll<HTMLElement>(selector));
  for (const el of candidates) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0 && r.right > 0 && r.bottom > 0 && r.left < window.innerWidth && r.top < window.innerHeight) {
      const pad = selector === '[data-board-item]' ? 10 : 6;
      return {
        top: Math.max(4, r.top - pad),
        left: Math.max(4, r.left - pad),
        width: Math.min(window.innerWidth - 8, r.width + pad * 2),
        height: Math.min(window.innerHeight - 8, r.height + pad * 2),
      };
    }
  }
  if (fallbackCanvas) {
    const w = Math.min(340, window.innerWidth - 64);
    const h = Math.min(220, window.innerHeight - 240);
    return {
      top: Math.round((window.innerHeight - h) / 2),
      left: Math.round((window.innerWidth - w) / 2),
      width: w,
      height: h,
    };
  }
  return null;
}

export function TutorialOverlay() {
  const tutorialOpen = useBoardStore((s) => s.tutorialOpen);
  const tutorialStep = useBoardStore((s) => s.tutorialStep);
  const tutorialTipsOpen = useBoardStore((s) => s.tutorialTipsOpen);
  const presentationMode = useBoardStore((s) => s.presentationMode);
  const myRole = useBoardStore((s) => s.myRole);
  const isGuestPreview = useBoardStore((s) => s.isGuestPreview);
  const setTutorialStep = useBoardStore((s) => s.setTutorialStep);
  const replayTutorial = useBoardStore((s) => s.replayTutorial);
  const finishTutorial = useBoardStore((s) => s.finishTutorial);
  const closeTutorialTips = useBoardStore((s) => s.closeTutorialTips);

  const [rect, setRect] = useState<SpotlightRect | null>(null);
  const [vw, setVw] = useState(() => (typeof window !== 'undefined' ? window.innerWidth : 1280));
  const [vh, setVh] = useState(() => (typeof window !== 'undefined' ? window.innerHeight : 800));

  const isViewer = myRole === 'viewer' && !isGuestPreview;
  const step = TOUR_STEPS[tutorialStep] ?? TOUR_STEPS[0];
  const isLast = tutorialStep === TOUR_STEPS.length - 1;

  const measure = useCallback(() => {
    if (!tutorialOpen) return;
    setVw(window.innerWidth);
    setVh(window.innerHeight);
    setRect(findVisibleTargetRect(step.selector, step.fallbackCanvas));
  }, [tutorialOpen, step.selector, step.fallbackCanvas]);

  useEffect(() => {
    if (!tutorialOpen) return;
    measure();
    const onResize = () => measure();
    window.addEventListener('resize', onResize);
    window.addEventListener('scroll', onResize, true);
    const raf = window.requestAnimationFrame(measure);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('scroll', onResize, true);
      window.cancelAnimationFrame(raf);
    };
  }, [tutorialOpen, tutorialStep, measure]);

  useEffect(() => {
    if (!tutorialOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        finishTutorial();
      } else if (e.key === 'ArrowRight' || e.key === 'Enter') {
        e.preventDefault();
        if (isLast) finishTutorial();
        else setTutorialStep(tutorialStep + 1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (tutorialStep > 0) setTutorialStep(tutorialStep - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [tutorialOpen, tutorialStep, isLast, setTutorialStep, finishTutorial]);

  // Compute responsive card position beside/above/below the spotlight on >= 640px screens
  const cardWidth = Math.min(340, vw - 24);
  const cardEstHeight = 200;
  let cardStyle: React.CSSProperties;

  if (vw < 640 || !rect) {
    cardStyle = {
      left: '50%',
      transform: 'translateX(-50%)',
      bottom: 'max(14px, env(safe-area-inset-bottom))',
      width: `${cardWidth}px`,
    };
  } else {
    const gap = 16;
    const hasSpaceRight = rect.left + rect.width + gap + cardWidth <= vw - 12;
    const hasSpaceBelow = rect.top + rect.height + gap + cardEstHeight <= vh - 12;
    const hasSpaceLeft = rect.left - gap - cardWidth >= 12;
    const hasSpaceAbove = rect.top - gap - cardEstHeight >= 12;

    if (hasSpaceRight) {
      cardStyle = {
        left: `${Math.min(vw - cardWidth - 12, rect.left + rect.width + gap)}px`,
        top: `${Math.max(12, Math.min(vh - cardEstHeight - 12, rect.top))}px`,
        width: `${cardWidth}px`,
      };
    } else if (hasSpaceLeft) {
      cardStyle = {
        left: `${Math.max(12, rect.left - gap - cardWidth)}px`,
        top: `${Math.max(12, Math.min(vh - cardEstHeight - 12, rect.top))}px`,
        width: `${cardWidth}px`,
      };
    } else if (hasSpaceBelow) {
      cardStyle = {
        left: `${Math.max(12, Math.min(vw - cardWidth - 12, rect.left + rect.width / 2 - cardWidth / 2))}px`,
        top: `${rect.top + rect.height + gap}px`,
        width: `${cardWidth}px`,
      };
    } else if (hasSpaceAbove) {
      cardStyle = {
        left: `${Math.max(12, Math.min(vw - cardWidth - 12, rect.left + rect.width / 2 - cardWidth / 2))}px`,
        top: `${Math.max(12, rect.top - gap - cardEstHeight)}px`,
        width: `${cardWidth}px`,
      };
    } else {
      cardStyle = {
        left: '50%',
        transform: 'translateX(-50%)',
        bottom: 'max(16px, env(safe-area-inset-bottom))',
        width: `${cardWidth}px`,
      };
    }
  }

  return (
    <>
      {tutorialOpen && !presentationMode && (
        <div
          className="fixed inset-0"
          style={{ zIndex: 'var(--z-modal)' }}
          data-export-ignore="true"
        >
          {/* Dimmed backdrop with bright cutout around the highlighted control */}
          {rect ? (
            <>
              <div
                aria-hidden="true"
                onClick={finishTutorial}
                className="fixed inset-0"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none fixed rounded-2xl transition-all duration-200"
                style={{
                  top: `${rect.top}px`,
                  left: `${rect.left}px`,
                  width: `${rect.width}px`,
                  height: `${rect.height}px`,
                  boxShadow:
                    '0 0 0 9999px rgba(46, 42, 38, 0.44), 0 0 0 3px var(--color-pastel-butter)',
                  border: '2px solid var(--color-selection)',
                }}
              />
            </>
          ) : (
            <div
              aria-hidden="true"
              onClick={finishTutorial}
              className="fixed inset-0"
              style={{ backgroundColor: 'rgba(46, 42, 38, 0.40)' }}
            />
          )}

          {/* Guided step card */}
          <div
            role="dialog"
            aria-modal="false"
            aria-labelledby="tutorial-step-title"
            className="popover-enter fixed rounded-2xl p-4"
            style={{
              ...cardStyle,
              backgroundColor: 'var(--color-paper)',
              border: '1px solid var(--color-border)',
              boxShadow: 'var(--shadow-modal)',
              color: 'var(--color-ink)',
            }}
          >
            <div className="mb-2 flex items-start justify-between gap-3">
              <div className="flex items-center gap-2">
                <span
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl"
                  style={{
                    backgroundColor: 'var(--color-pastel-butter)',
                    color: 'var(--color-ink)',
                  }}
                >
                  {step.icon}
                </span>
                <div>
                  <span
                    className="block text-[10px] font-bold uppercase tracking-wider tabular-nums"
                    style={{ color: 'var(--color-ink-subtle)' }}
                  >
                    Step {tutorialStep + 1} of {TOUR_STEPS.length}
                  </span>
                  <h2
                    id="tutorial-step-title"
                    className="m-0 text-sm font-bold"
                    style={{ color: 'var(--color-ink)' }}
                  >
                    {step.title}
                  </h2>
                </div>
              </div>
              <button
                type="button"
                onClick={finishTutorial}
                aria-label="Exit tutorial"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full hover:bg-black/5"
                style={{ color: 'var(--color-ink-muted)' }}
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>

            <p
              className="mt-0 mb-3.5 text-xs leading-relaxed sm:text-[13px]"
              style={{ color: 'var(--color-ink-muted)' }}
            >
              {isViewer && step.viewerBody ? step.viewerBody : step.body}
            </p>

            {/* Step progress dots + navigation */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1" aria-hidden="true">
                {TOUR_STEPS.map((_, i) => (
                  <span
                    key={i}
                    className="h-1.5 rounded-full transition-all"
                    style={{
                      width: i === tutorialStep ? '16px' : '6px',
                      backgroundColor:
                        i === tutorialStep ? 'var(--color-ink)' : 'var(--color-border-strong)',
                      opacity: i === tutorialStep ? 1 : 0.35,
                    }}
                  />
                ))}
              </div>

              <div className="flex items-center gap-1.5">
                {tutorialStep > 0 ? (
                  <button
                    type="button"
                    onClick={() => setTutorialStep(tutorialStep - 1)}
                    className="min-h-[38px] rounded-xl px-3 text-xs font-semibold transition-colors hover:bg-black/5"
                    style={{
                      border: '1px solid var(--color-border)',
                      color: 'var(--color-ink)',
                    }}
                  >
                    Back
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={finishTutorial}
                    className="min-h-[38px] rounded-xl px-2.5 text-xs font-semibold transition-colors hover:bg-black/5"
                    style={{ color: 'var(--color-ink-subtle)' }}
                  >
                    Exit
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    if (isLast) finishTutorial();
                    else setTutorialStep(tutorialStep + 1);
                  }}
                  className="min-h-[38px] rounded-xl px-3.5 text-xs font-semibold transition-opacity hover:opacity-90"
                  style={{
                    backgroundColor: 'var(--color-ink)',
                    color: 'var(--color-on-ink)',
                  }}
                >
                  {isLast ? 'Done' : 'Next'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Brief post-completion card shown on subsequent "How to use" clicks */}
      <AccessibleDialog
        open={tutorialTipsOpen}
        onClose={closeTutorialTips}
        title="Tutorial complete"
        description="You’ve already completed the walkthrough. Here’s a quick reminder of the essentials:"
        maxWidthClass="max-w-sm"
      >
        <div
          className="mb-3 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold"
          style={{ backgroundColor: 'var(--color-pastel-sage)', color: 'var(--color-ink)' }}
        >
          <CheckCircle size={14} weight="fill" aria-hidden="true" />
          All caught up
        </div>

        <ul
          className="m-0 mb-4 list-none space-y-2 p-0 text-xs leading-relaxed"
          style={{ color: 'var(--color-ink-muted)' }}
        >
          <li><strong style={{ color: 'var(--color-ink)' }}>Photo &amp; Note:</strong> Use the tool dock to upload, link, paste, or add torn notes.</li>
          <li><strong style={{ color: 'var(--color-ink)' }}>Arrange:</strong> Drag with one finger or mouse, resize corners, rotate from the bottom stem.</li>
          <li><strong style={{ color: 'var(--color-ink)' }}>Shortcuts:</strong> <kbd className="rounded border px-1 py-0.5 text-[10px]">Enter</kbd> edit · <kbd className="rounded border px-1 py-0.5 text-[10px]">Shift+drag</kbd> multi-select · <kbd className="rounded border px-1 py-0.5 text-[10px]">Cmd/Ctrl+F</kbd> search · <kbd className="rounded border px-1 py-0.5 text-[10px]">Alt</kbd> free drag.</li>
          <li><strong style={{ color: 'var(--color-ink)' }}>Layers &amp; History:</strong> Open Layers to reorder, hide, or lock; click <strong style={{ color: 'var(--color-ink)' }}>Saved</strong> for snapshots.</li>
        </ul>

        <div className="flex flex-col gap-2 sm:flex-row">
          <button
            type="button"
            onClick={replayTutorial}
            className="flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl px-3 text-sm font-semibold transition-colors hover:bg-black/5"
            style={{
              backgroundColor: 'var(--color-canvas)',
              border: '1px solid var(--color-border-strong)',
              color: 'var(--color-ink)',
            }}
          >
            <Play size={14} weight="fill" aria-hidden="true" />
            Play how-to again
          </button>
          <button
            type="button"
            onClick={closeTutorialTips}
            className="min-h-[42px] flex-1 rounded-xl px-3 text-sm font-semibold transition-opacity hover:opacity-90"
            style={{ backgroundColor: 'var(--color-ink)', color: 'var(--color-on-ink)' }}
          >
            Got it
          </button>
        </div>
      </AccessibleDialog>
    </>
  );
}
