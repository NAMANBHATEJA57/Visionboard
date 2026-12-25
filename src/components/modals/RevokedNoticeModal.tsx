import { LockSimple } from '@phosphor-icons/react';
import { useBoardStore } from '@/store/useBoardStore';
import { AccessibleDialog } from '../ui/AccessibleDialog';

export function RevokedNoticeModal() {
  const revokedReason = useBoardStore((s) => s.revokedReason);
  const dismissRevokedNotice = useBoardStore((s) => s.dismissRevokedNotice);

  return (
    <AccessibleDialog
      open={Boolean(revokedReason)}
      onClose={() => void dismissRevokedNotice()}
      title="Access removed"
      description={revokedReason ?? undefined}
    >
      <div className="mb-5 flex items-center gap-3 rounded-xl p-3.5" style={{ backgroundColor: 'var(--color-pastel-blush)' }}>
        <LockSimple size={22} weight="fill" aria-hidden="true" style={{ color: 'var(--color-ink)' }} />
        <p className="m-0 text-sm leading-relaxed" style={{ color: 'var(--color-ink)' }}>
          This board is private. You have been disconnected from its live session.
        </p>
      </div>
      <button
        type="button"
        onClick={() => void dismissRevokedNotice()}
        className="min-h-[42px] w-full rounded-xl text-sm font-semibold"
        style={{ backgroundColor: 'var(--color-ink)', color: 'var(--color-on-ink)' }}
      >
        Back to my boards
      </button>
    </AccessibleDialog>
  );
}
