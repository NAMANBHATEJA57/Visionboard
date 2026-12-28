import {
  CheckCircle,
  DownloadSimple,
  Image as ImageIcon,
  NotePencil,
  Play,
  Stack,
  UsersThree,
} from '@phosphor-icons/react';
import { useBoardStore } from '@/store/useBoardStore';
import { CutoutTitle } from '../pieces/CutoutTitle';
import { AccessibleDialog } from '../ui/AccessibleDialog';

const GUIDE_CARDS = [
  {
    title: 'Add photos & die-cut stickers',
    body: 'Upload from your device, paste a link with preview, or drop images straight on the canvas. Switch between Poster, Print, Polaroid, or Sticker.',
    bg: 'var(--color-pastel-blush)',
    icon: <ImageIcon size={18} weight="bold" aria-hidden="true" />,
  },
  {
    title: 'Notes, labels, doodles & stamps',
    body: 'Drop pastel torn-paper notes and type right on them (Enter saves). Customize edges, fonts, ink colors, fasteners (tape, pin, clip), and 2027 stamps.',
    bg: 'var(--color-pastel-butter)',
    icon: <NotePencil size={18} weight="bold" aria-hidden="true" />,
  },
  {
    title: 'Arrange, layers & search',
    body: 'Drag, resize, rotate, and multi-select (Shift+drag). Open Layers to reorder, hide, or lock pieces, and Search (Cmd/Ctrl+F) to find items by text or tag.',
    bg: 'var(--color-pastel-sage)',
    icon: <Stack size={18} weight="bold" aria-hidden="true" />,
  },
  {
    title: 'Save, versions & share',
    body: 'Private by default with live autosave and lean Version history (click Saved). Share boards with invite links or 8-character join codes (Editor or Viewer).',
    bg: 'var(--color-pastel-lavender)',
    icon: <UsersThree size={18} weight="bold" aria-hidden="true" />,
  },
  {
    title: 'Present & export wallpapers',
    body: 'Use Presentation mode to step cleanly through your collage, or Export to download crisp PNGs and Phone / Desktop wallpapers with clock safe space.',
    bg: 'var(--color-pastel-mist)',
    icon: <DownloadSimple size={18} weight="bold" aria-hidden="true" />,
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
      title="How Vision Board 2027 works"
      description="Everything you need to arrange your year like a physical collage — at a glance."
      maxWidthClass="max-w-lg"
    >
      <div className="mb-3 flex max-w-full flex-col items-center gap-2 overflow-hidden py-1">
        <CutoutTitle text="Vision board 2027" seed={2027} size="sm" />
        {alreadyDone && (
          <span
            className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
            style={{ backgroundColor: 'var(--color-pastel-sage)', color: 'var(--color-ink)' }}
          >
            <CheckCircle size={13} weight="fill" aria-hidden="true" />
            All caught up
          </span>
        )}
      </div>

      <ul className="m-0 mb-4 list-none space-y-2 p-0">
        {GUIDE_CARDS.map((card) => (
          <li
            key={card.title}
            className="flex items-start gap-3 rounded-xl p-2.5"
            style={{
              backgroundColor: 'var(--color-canvas)',
              border: '1px solid var(--color-border)',
            }}
          >
            <span
              className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
              style={{ backgroundColor: card.bg, color: 'var(--color-ink)' }}
            >
              {card.icon}
            </span>
            <div className="min-w-0">
              <p className="m-0 text-xs font-bold sm:text-[13px]" style={{ color: 'var(--color-ink)' }}>
                {card.title}
              </p>
              <p className="mt-0.5 mb-0 text-[11px] leading-relaxed sm:text-xs" style={{ color: 'var(--color-ink-muted)' }}>
                {card.body}
              </p>
            </div>
          </li>
        ))}
      </ul>

      <p className="mt-0 mb-4 text-center text-[11px]" style={{ color: 'var(--color-ink-subtle)' }}>
        Shortcuts: <kbd className="rounded border px-1 py-0.5 text-[10px]">Enter</kbd> edit ·{' '}
        <kbd className="rounded border px-1 py-0.5 text-[10px]">Shift+drag</kbd> multi-select ·{' '}
        <kbd className="rounded border px-1 py-0.5 text-[10px]">Cmd/Ctrl+F</kbd> search ·{' '}
        <kbd className="rounded border px-1 py-0.5 text-[10px]">Alt</kbd> free drag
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
