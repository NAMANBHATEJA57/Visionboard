import { useEffect, useRef, useState } from 'react';
import {
  CaretDown,
  Copy,
  Eraser,
  GridFour,
  Plus,
  Trash,
  Users,
} from '@phosphor-icons/react';
import { useBoardStore } from '@/store/useBoardStore';

export function BoardSwitcherPill() {
  const boardId = useBoardStore((s) => s.boardId);
  const boardTitle = useBoardStore((s) => s.boardTitle);
  const backgroundStyle = useBoardStore((s) => s.backgroundStyle);
  const myRole = useBoardStore((s) => s.myRole);
  const boards = useBoardStore((s) => s.boards);
  const isGuestPreview = useBoardStore((s) => s.isGuestPreview);
  const items = useBoardStore((s) => s.items);
  const openPopover = useBoardStore((s) => s.openPopover);
  const setOpenPopover = useBoardStore((s) => s.setOpenPopover);
  const loadBoard = useBoardStore((s) => s.loadBoard);
  const createNewBoard = useBoardStore((s) => s.createNewBoard);
  const duplicateCurrentBoard = useBoardStore((s) => s.duplicateCurrentBoard);
  const deleteBoardById = useBoardStore((s) => s.deleteBoardById);
  const renameBoard = useBoardStore((s) => s.renameBoard);
  const toggleBackgroundStyle = useBoardStore((s) => s.toggleBackgroundStyle);
  const clearSamples = useBoardStore((s) => s.clearSamples);
  const openAuthModal = useBoardStore((s) => s.openAuthModal);

  const isOpen = openPopover === 'boards';
  const [titleDraft, setTitleDraft] = useState(boardTitle);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setTitleDraft(boardTitle);
  }, [boardTitle]);

  useEffect(() => {
    if (!isOpen) {
      setConfirmDeleteId(null);
      return;
    }
    const onDown = (e: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpenPopover('none');
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenPopover('none');
    };
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [isOpen, setOpenPopover]);

  const hasSamples = items.some((i) => i.isSample);
  const ownBoards = boards.filter((b) => b.role === 'owner');
  const sharedBoards = boards.filter((b) => b.role === 'editor');

  return (
    <div
      ref={wrapRef}
      className="fixed top-3 left-3 sm:top-4 sm:left-4"
      style={{ zIndex: 'var(--z-popover)' }}
    >
      <button
        type="button"
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        aria-label={`Board menu: ${boardTitle}`}
        onClick={() => setOpenPopover(isOpen ? 'none' : 'boards')}
        className="floating-panel flex h-11 max-w-[200px] items-center gap-2 rounded-full px-3.5 text-sm font-semibold transition-colors hover:bg-white sm:max-w-[260px]"
        style={{ color: 'var(--color-ink)' }}
      >
        <span
          className="h-2.5 w-2.5 shrink-0 rounded-full"
          style={{ backgroundColor: 'var(--color-accent-blush)' }}
          aria-hidden="true"
        />
        <span className="min-w-0 truncate whitespace-nowrap">{boardTitle}</span>
        <CaretDown
          size={14}
          weight="bold"
          aria-hidden="true"
          className="shrink-0"
          style={{ color: 'var(--color-ink-subtle)' }}
        />
      </button>

      {isOpen && (
        <div
          role="dialog"
          aria-label="Manage boards"
          className="popover-enter modal-scroll mt-2 max-h-[75dvh] w-[290px] rounded-2xl p-3 sm:w-[310px]"
          style={{
            backgroundColor: 'var(--color-paper)',
            border: '1px solid var(--color-border)',
            boxShadow: 'var(--shadow-modal)',
          }}
        >
          {/* Current board rename */}
          <div className="mb-3">
            <label
              htmlFor="board-title-input"
              className="mb-1 block text-xs font-semibold uppercase tracking-wider"
              style={{ color: 'var(--color-ink-subtle)' }}
            >
              Board name
            </label>
            <input
              id="board-title-input"
              type="text"
              value={titleDraft}
              maxLength={80}
              onChange={(e) => setTitleDraft(e.target.value)}
              onBlur={() => {
                if (titleDraft.trim() && titleDraft !== boardTitle) renameBoard(titleDraft);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  renameBoard(titleDraft);
                  (e.target as HTMLInputElement).blur();
                }
              }}
              className="w-full rounded-lg px-2.5 py-2 text-sm font-medium outline-none"
              style={{
                backgroundColor: 'var(--color-canvas)',
                border: '1px solid var(--color-border-strong)',
                color: 'var(--color-ink)',
              }}
            />
          </div>

          {/* Quick board actions */}
          <div className="mb-3 grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={toggleBackgroundStyle}
              className="flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-semibold transition-colors hover:bg-black/5"
              style={{ border: '1px solid var(--color-border)', color: 'var(--color-ink)' }}
            >
              <GridFour size={16} aria-hidden="true" />
              {backgroundStyle === 'dotted' ? 'Hide dots' : 'Show dots'}
            </button>
            <button
              type="button"
              onClick={() => void duplicateCurrentBoard()}
              className="flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-semibold transition-colors hover:bg-black/5"
              style={{ border: '1px solid var(--color-border)', color: 'var(--color-ink)' }}
            >
              <Copy size={16} aria-hidden="true" />
              Duplicate
            </button>
          </div>

          {hasSamples && (
            <button
              type="button"
              onClick={() => void clearSamples()}
              className="mb-3 flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition-colors hover:bg-black/5"
              style={{ border: '1px solid var(--color-border)', color: 'var(--color-ink-muted)' }}
            >
              <Eraser size={16} aria-hidden="true" />
              Clear sample pieces
            </button>
          )}

          <div className="my-2 border-t" style={{ borderColor: 'var(--color-border)' }} />

          {isGuestPreview ? (
            <div className="py-2 text-center">
              <p className="m-0 mb-2.5 text-xs leading-relaxed" style={{ color: 'var(--color-ink-muted)' }}>
                You are exploring a sample board. Sign in to save multiple private boards and collaborate live.
              </p>
              <button
                type="button"
                onClick={() => openAuthModal('register')}
                className="min-h-[40px] w-full rounded-xl text-sm font-semibold transition-opacity hover:opacity-90"
                style={{ backgroundColor: 'var(--color-ink)', color: 'var(--color-on-ink)' }}
              >
                Create account to save
              </button>
            </div>
          ) : (
            <>
              <div className="mb-2 flex items-center justify-between">
                <span
                  className="text-xs font-semibold uppercase tracking-wider"
                  style={{ color: 'var(--color-ink-subtle)' }}
                >
                  My boards
                </span>
                <button
                  type="button"
                  onClick={() => void createNewBoard('Untitled board', false)}
                  className="inline-flex min-h-[32px] items-center gap-1 rounded-full px-2.5 text-xs font-semibold transition-colors hover:bg-black/5"
                  style={{ color: 'var(--color-accent-sage)' }}
                >
                  <Plus size={14} weight="bold" aria-hidden="true" />
                  New board
                </button>
              </div>

              <ul className="m-0 list-none space-y-1 p-0">
                {ownBoards.map((b) => {
                  const active = b.id === boardId;
                  return (
                    <li key={b.id} className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => void loadBoard(b.id)}
                        className="flex min-h-[38px] min-w-0 flex-1 items-center justify-between gap-2 rounded-lg px-2.5 text-left text-sm transition-colors hover:bg-black/5"
                        style={{
                          backgroundColor: active ? 'var(--color-pastel-cream)' : 'transparent',
                          fontWeight: active ? 600 : 500,
                          color: 'var(--color-ink)',
                        }}
                      >
                        <span className="min-w-0 truncate">{b.title}</span>
                        <span
                          className="shrink-0 text-[11px] tabular-nums"
                          style={{ color: 'var(--color-ink-subtle)' }}
                        >
                          {b.memberCount > 1 ? `${b.memberCount} shared` : 'Private'}
                        </span>
                      </button>
                      {confirmDeleteId === b.id ? (
                        <button
                          type="button"
                          onClick={() => void deleteBoardById(b.id)}
                          className="min-h-[34px] shrink-0 rounded-lg px-2 text-xs font-semibold text-white"
                          style={{ backgroundColor: 'var(--color-error)' }}
                        >
                          Delete
                        </button>
                      ) : (
                        <button
                          type="button"
                          aria-label={`Delete board ${b.title}`}
                          onClick={() => setConfirmDeleteId(b.id)}
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-black/5"
                          style={{ color: 'var(--color-ink-subtle)' }}
                        >
                          <Trash size={15} aria-hidden="true" />
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>

              {sharedBoards.length > 0 && (
                <>
                  <div
                    className="mt-3 mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider"
                    style={{ color: 'var(--color-ink-subtle)' }}
                  >
                    <Users size={13} aria-hidden="true" />
                    Shared with me
                  </div>
                  <ul className="m-0 list-none space-y-1 p-0">
                    {sharedBoards.map((b) => {
                      const active = b.id === boardId;
                      return (
                        <li key={b.id}>
                          <button
                            type="button"
                            onClick={() => void loadBoard(b.id)}
                            className="flex min-h-[38px] w-full items-center justify-between gap-2 rounded-lg px-2.5 text-left text-sm transition-colors hover:bg-black/5"
                            style={{
                              backgroundColor: active ? 'var(--color-pastel-lavender)' : 'transparent',
                              fontWeight: active ? 600 : 500,
                              color: 'var(--color-ink)',
                            }}
                          >
                            <span className="min-w-0 truncate">{b.title}</span>
                            <span className="shrink-0 text-[11px]" style={{ color: 'var(--color-ink-muted)' }}>
                              Editor
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </>
              )}

              {myRole === 'editor' && (
                <p className="mt-3 mb-0 text-[11px]" style={{ color: 'var(--color-ink-subtle)' }}>
                  You are collaborating on this shared board.
                </p>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
