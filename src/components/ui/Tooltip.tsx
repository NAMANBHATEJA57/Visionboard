import {
  cloneElement,
  isValidElement,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type FocusEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactElement,
} from 'react';
import { createPortal } from 'react-dom';

interface TooltipChildProps {
  onPointerEnter?: (e: PointerEvent<HTMLElement>) => void;
  onPointerLeave?: (e: PointerEvent<HTMLElement>) => void;
  onPointerDown?: (e: PointerEvent<HTMLElement>) => void;
  onFocus?: (e: FocusEvent<HTMLElement>) => void;
  onBlur?: (e: FocusEvent<HTMLElement>) => void;
  onMouseLeave?: (e: MouseEvent<HTMLElement>) => void;
  'aria-describedby'?: string;
}

interface TooltipProps {
  label: string;
  shortcut?: string;
  children: ReactElement<TooltipChildProps>;
}

/**
 * Portal-based hover & keyboard-focus tooltip:
 * - Always opens ABOVE the trigger (flips below only when cramped near top edge)
 * - Uses fixed positioning inside document.body so overflow-x toolbars never clip it
 * - Touch-safe: never lingers open after tap interactions
 */
export function Tooltip({ label, shortcut, children }: TooltipProps) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ left: number; top: number; placement: 'top' | 'bottom' } | null>(null);
  const anchorElRef = useRef<HTMLElement | null>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef<number | null>(null);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const hide = useCallback(() => {
    clearTimer();
    setOpen(false);
  }, [clearTimer]);

  const scheduleShow = useCallback(
    (el: HTMLElement, delayMs: number) => {
      anchorElRef.current = el;
      clearTimer();
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        setOpen(true);
      }, delayMs);
    },
    [clearTimer],
  );

  useEffect(() => clearTimer, [clearTimer]);

  useEffect(() => {
    if (!open) return;
    const onScrollOrResize = () => hide();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') hide();
    };
    window.addEventListener('scroll', onScrollOrResize, true);
    window.addEventListener('resize', onScrollOrResize);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('scroll', onScrollOrResize, true);
      window.removeEventListener('resize', onScrollOrResize);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, hide]);

  useLayoutEffect(() => {
    if (!open || !anchorElRef.current) return;
    const rect = anchorElRef.current.getBoundingClientRect();
    const tipEl = tipRef.current;
    const tipW = tipEl?.offsetWidth ?? 110;
    const tipH = tipEl?.offsetHeight ?? 28;
    const gap = 8;
    const margin = 8;

    const placement: 'top' | 'bottom' = rect.top >= tipH + gap + margin ? 'top' : 'bottom';
    const idealLeft = rect.left + rect.width / 2 - tipW / 2;
    const left = Math.max(margin, Math.min(window.innerWidth - tipW - margin, idealLeft));
    const top = placement === 'top' ? rect.top - tipH - gap : rect.bottom + gap;

    setCoords({ left, top, placement });
  }, [open, label, shortcut]);

  if (!isValidElement(children)) return children;

  const childProps = children.props;
  const mergedDescribedBy = open
    ? [childProps['aria-describedby'], id].filter(Boolean).join(' ')
    : childProps['aria-describedby'];

  const trigger = cloneElement(children, {
    'aria-describedby': mergedDescribedBy,
    onPointerEnter: (e: PointerEvent<HTMLElement>) => {
      childProps.onPointerEnter?.(e);
      if (e.pointerType === 'mouse' || e.pointerType === 'pen') {
        scheduleShow(e.currentTarget, 160);
      }
    },
    onPointerLeave: (e: PointerEvent<HTMLElement>) => {
      childProps.onPointerLeave?.(e);
      hide();
    },
    onMouseLeave: (e: MouseEvent<HTMLElement>) => {
      childProps.onMouseLeave?.(e);
      hide();
    },
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      childProps.onPointerDown?.(e);
      hide();
    },
    onFocus: (e: FocusEvent<HTMLElement>) => {
      childProps.onFocus?.(e);
      // Only show on keyboard focus (:focus-visible), never lingering after mouse click
      if (e.currentTarget.matches(':focus-visible')) {
        scheduleShow(e.currentTarget, 40);
      }
    },
    onBlur: (e: FocusEvent<HTMLElement>) => {
      childProps.onBlur?.(e);
      hide();
    },
  });

  return (
    <>
      {trigger}
      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={tipRef}
            id={id}
            role="tooltip"
            className="tooltip-enter pointer-events-none fixed flex items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] font-semibold leading-none whitespace-nowrap"
            style={{
              left: `${coords?.left ?? -9999}px`,
              top: `${coords?.top ?? -9999}px`,
              zIndex: 'var(--z-toast)',
              backgroundColor: 'var(--color-ink)',
              color: 'var(--color-on-ink)',
              boxShadow: 'var(--shadow-chrome)',
              visibility: coords ? 'visible' : 'hidden',
            }}
          >
            <span>{label}</span>
            {shortcut && (
              <kbd
                className="rounded px-1 py-0.5 text-[9px] font-bold"
                style={{
                  backgroundColor: 'rgba(255, 253, 249, 0.16)',
                  color: 'var(--color-on-ink)',
                }}
              >
                {shortcut}
              </kbd>
            )}
          </div>,
          document.body,
        )}
    </>
  );
}
