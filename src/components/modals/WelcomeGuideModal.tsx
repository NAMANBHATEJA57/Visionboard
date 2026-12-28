import {
  CheckCircle,
  DownloadSimple,
  Image as ImageIcon,
  NotePencil,
  Play,
  Stack,
} from '@phosphor-icons/react';
import { useBoardStore } from '@/store/useBoardStore';
import { AccessibleDialog } from '../ui/AccessibleDialog';

const GUIDE_ITEMS = [
  {
    title: 'Photos & stickers',
    body: 'Upload, link, or drop images.',
    bg: 'var(--color-pastel-blush)',
    icon: <ImageIcon size={17} weight="bold" aria-hidden="true" />,
  },
  {
    title: 'Notes & doodles',
    body: 'Torn notes, labels, and stamps.',
    bg: 'var(--color-pastel-butter)',
    icon: <NotePencil size={17} weight="bold" aria-hidden="true" />,
  },
  {
    title: 'Layers & search',
    body: 'Drag, resize, reorder, or lock.',
    bg: 'var(--color-pastel-sage)',
    icon: <Stack size={17} weight="bold" aria-hidden="true" />,
  },
  {
    title: 'Share & export',
    body: 'Links, codes, PNGs, wallpapers.',
    bg: 'var(--color-pastel-lavender)',
    icon: <DownloadSimple size={17} weight="bold" aria-hidden="true" />,
  },
];

export function WelcomeGuideModal() {
  const open = useBoardStore((s) => s.welcomeModalOpen);
  const user = useBoardStore((s) => s.user);
  const isGuestPreview = useBoardStore((s) => s.isGuestPreview);
  const guestTutorialDone = useBoardStore((s) => s.guestTutorialDone);
  const closeWelcomeAndComplete = useBoardStore((s) => s.closeWelcomeAndComplete);
  const replayTutorial = useBoardStore((s) => s.replayTutorial);

  const alreadyDone = isGuestPreview
    ? guestTutorialDone
    : Boolean(user?.tutorialCompletedAt);

  return (
    <AccessibleDialog
      open={open}
      onClose={closeWelcomeAndComplete}
      title="How it works"
      description="Arrange your 2027 collage in seconds."
      maxWidthClass="max-w-md"
    >
      {alreadyDone && (
        <div className="mb-3">
          <span
            className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
            style={{ backgroundColor: 'var(--color-pastel-sage)', color: 'var(--color-ink)' }}
          >
            <CheckCircle size={13} weight="fill" aria-hidden="true" />
            All caught up
          </span>
        </div>
      )}

      <ul className="m-0 mb-3.5 grid list-none grid-cols-1 gap-2 p-0 sm:grid-cols-2">
        {GUIDE_ITEMS.map((item) => (
          <li
            key={item.title}
            className="flex items-center gap-2.5 rounded-xl p-2.5 sm:flex-col sm:items-start sm:gap-2 sm:p-3"
            style={{
              backgroundColor: 'var(--color-canvas)',
              border: '1px solid var(--color-border)',
            }}
          >
            <span
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
              style={{ backgroundColor: item.bg, color: 'var(--color-ink)' }}
            >
              {item.icon}
            </span>
            <div className="min-w-0">
              <p className="m-0 text-xs font-bold leading-snug" style={{ color: 'var(--color-ink)' }}>
                {item.title}
              </p>
              <p
                className="mt-0.5 mb-0 text-[11px] leading-snug"
                style={{ color: 'var(--color-ink-muted)' }}
              >
                {item.body}
              </p>
            </div>
          </li>
        ))}
      </ul>

      <p className="mt-0 mb-4 text-center text-[11px]" style={{ color: 'var(--color-ink-subtle)' }}>
        <kbd className="rounded border px-1 py-0.5 text-[10px]">Enter</kbd> edit ·{' '}
        <kbd className="rounded border px-1 py-0.5 text-[10px]">Shift+drag</kbd> select ·{' '}
        <kbd className="rounded border px-1 py-0.5 text-[10px]">Cmd/Ctrl+F</kbd> search
      </p>

      <div className="flex flex-col gap-2 sm:flex-row">
        <button
          type="button"
          onClick={replayTutorial}
          className="flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl px-3 text-sm font-semibold transition-colors hover:bg-black/5"
          style={{
            backgroundColor: 'var(--color-canvas)',
            border: '1px solid var(--color-border-strong)',
            color: 'var(--color-ink)',
          }}
        >
          <Play size={15} weight="fill" aria-hidden="true" />
          {alreadyDone ? 'Play how-to again' : 'Take guided tour'}
        </button>
        <button
          type="button"
          onClick={closeWelcomeAndComplete}
          className="min-h-[44px] flex-1 rounded-xl px-3 text-sm font-semibold transition-opacity hover:opacity-90"
          style={{ backgroundColor: 'var(--color-ink)', color: 'var(--color-on-ink)' }}
        >
          {alreadyDone ? 'Got it' : 'Start creating'}
        </button>
      </div>
    </AccessibleDialog>
  );
}
