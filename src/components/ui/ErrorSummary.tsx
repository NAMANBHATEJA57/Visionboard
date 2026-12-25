import { useEffect, useRef } from 'react';
import { WarningCircle } from '@phosphor-icons/react';

export interface FormErrorItem {
  fieldId?: string;
  message: string;
}

interface ErrorSummaryProps {
  title?: string;
  errors: FormErrorItem[];
}

export function ErrorSummary({ title = 'Please check the following', errors }: ErrorSummaryProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (errors.length > 0) {
      ref.current?.focus();
    }
  }, [errors]);

  if (errors.length === 0) return null;

  return (
    <div
      ref={ref}
      role="alert"
      tabIndex={-1}
      aria-labelledby="err-summary-title"
      className="mb-4 rounded-xl px-3.5 py-3 text-sm outline-none"
      style={{
        backgroundColor: 'rgba(180, 62, 62, 0.08)',
        border: '1px solid rgba(180, 62, 62, 0.35)',
        color: 'var(--color-ink)',
      }}
    >
      <div className="flex items-center gap-2 font-semibold" style={{ color: 'var(--color-error)' }}>
        <WarningCircle size={18} weight="fill" aria-hidden="true" className="shrink-0" />
        <span id="err-summary-title">{title}</span>
      </div>
      <ul className="mt-1.5 mb-0 list-disc space-y-1 pl-6">
        {errors.map((err, i) => (
          <li key={i}>
            {err.fieldId ? (
              <a
                href={`#${err.fieldId}`}
                onClick={(e) => {
                  e.preventDefault();
                  document.getElementById(err.fieldId!)?.focus();
                }}
                className="underline"
                style={{ color: 'var(--color-ink)' }}
              >
                {err.message}
              </a>
            ) : (
              err.message
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
