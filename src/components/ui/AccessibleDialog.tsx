import { useEffect, useRef, type ReactNode } from 'react';
import { X } from '@phosphor-icons/react';

interface AccessibleDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  maxWidthClass?: string;
  children: ReactNode;
}

export function AccessibleDialog({
  open,
  onClose,
  title,
  description,
  maxWidthClass = 'max-w-md',
  children,
}: AccessibleDialogProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    triggerRef.current = document.activeElement as HTMLElement | null;

    const focusTimer = window.setTimeout(() => {
      const firstInput = panelRef.current?.querySelector<HTMLElement>(
        'input:not([disabled]), textarea:not([disabled])',
      );
      if (firstInput) {
        firstInput.focus();
      } else {
        panelRef.current?.focus();
      }
    }, 10);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key === 'Tab' && panelRef.current) {
        const focusables = Array.from(
          panelRef.current.querySelectorAll<HTMLElement>(
            'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
          ),
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (
          e.shiftKey &&
          (document.activeElement === first || document.activeElement === panelRef.current)
        ) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', onKeyDown);
      triggerRef.current?.focus?.();
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 flex items-center justify-center p-4"
      style={{
        zIndex: 'var(--z-modal)',
        backgroundColor: 'rgba(46, 42, 38, 0.28)',
        backdropFilter: 'blur(3px)',
      }}
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="dlg-title"
        aria-describedby={description ? 'dlg-desc' : undefined}
        tabIndex={-1}
        className={`popover-enter modal-scroll relative max-h-[90dvh] w-full ${maxWidthClass} rounded-2xl p-6 outline-none`}
        style={{
          backgroundColor: 'var(--color-paper)',
          border: '1px solid var(--color-border)',
          boxShadow: 'var(--shadow-modal)',
          color: 'var(--color-ink)',
        }}
      >
        <div className="mb-4 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2
              id="dlg-title"
              className="m-0 text-lg font-bold tracking-tight"
              style={{ color: 'var(--color-ink)' }}
            >
              {title}
            </h2>
            {description && (
              <p
                id="dlg-desc"
                className="mt-1 mb-0 text-sm leading-relaxed"
                style={{ color: 'var(--color-ink-muted)' }}
              >
                {description}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-black/5"
            style={{ color: 'var(--color-ink-muted)' }}
          >
            <X size={20} weight="regular" aria-hidden="true" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
