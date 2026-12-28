import { useEffect, useRef, useState } from 'react';
import {
  CaretDown,
  ClockCounterClockwise,
  Copy,
  DownloadSimple,
  Eraser,
  Hash,
  Layout,
  Plus,
  Question,
  Trash,
  Users,
} from '@phosphor-icons/react';
import type { BoardBackground, BoardSummary } from '@shared/types';
import { useBoardStore } from '@/store/useBoardStore';

const PAPER_SWATCHES: Array<{
  id: BoardBackground;
  label: string;
  bg: string;
  image?: string;
  size?: string;
}> = [
  {
    id: 'dotted',
    label: 'Dotted paper',
    bg: '#FBF8F3',
    image: 'radial-gradient(#C8BDB0 1px, transparent 1px)',
    size: '6px 6px',
  },
  { id: 'plain', label: 'Warm plain', bg: '#FBF8F3' },
  {
    id: 'grid',
    label: 'Graph paper',
    bg: '#FBF8F3',
    image:
      'linear-gradient(to right, rgba(190,178,164,0.45) 1px, transparent 1px), linear-gradient(to bottom, rgba(190,178,164,0.45) 1px, transparent 1px)',
    size: '7px 7px',
  },
  { id: 'kraft', label: 'Kraft paper', bg: '#EFE5D5' },
  {
    id: 'blush',
    label: 'Soft blush',
    bg: '#F9EFEF',
    image: 'radial-gradient(rgba(158,88,97,0.22) 1px, transparent 1px)',
    size: '6px 6px',
  },
];

function BoardMiniPreview({ board }: { board: BoardSummary }) {
  const bg =
    board.backgroundStyle === 'kraft'
      ? '#EFE5D5'
      : board.backgroundStyle === 'blush'
        ? '#F9EFEF'
        : '#FBF8F3';
  const rects = board.previewItems ?? [];

  if (rects.length === 0) {
    return (
      <div
        className="flex h-7 w-10 shrink-0 items-center justify-center rounded-md border text-[8px] font-semibold"
        style={{ backgroundColor: bg, borderColor: 'var(--color-border)', color: 'var(--color-ink-subtle)' }}
        aria-hidden="true"
      >
        +
      </div>
    );
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const r of rects) {
    if (r.x < minX) minX = r.x;
    if (r.y < minY) minY = r.y;
    if (r.x + r.width > maxX) maxX = r.x + r.width;
    if (r.y + r.height > maxY) maxY = r.y + r.height;
  }
  const pad = 40;
  const vbX = minX - pad;
  const vbY = minY - pad;
  const vbW = Math.max(200, maxX - minX + pad * 2);
  const vbH = Math.max(140, maxY - minY + pad * 2);

  return (
    <svg
      viewBox={`${vbX} ${vbY} ${vbW} ${vbH}`}
      className="h-7 w-10 shrink-0 rounded-md border"
      style={{ backgroundColor: bg, borderColor: 'var(--color-border)' }}
      aria-hidden="true"
    >
      {rects.map((r, i) => (
        <rect
          key={i}
          x={r.x}
          y={r.y}
          width={Math.max(24, r.width)}
          height={Math.max(18, r.height)}
          rx={r.type === 'stamp' ? 14 : 6}
          fill={r.fill}
          stroke="rgba(46,42,38,0.12)"
          strokeWidth={Math.max(4, vbW * 0.008)}
          transform={`rotate(${r.rotation} ${r.x + r.width / 2} ${r.y + r.height / 2})`}
        />
      ))}
    </svg>
  );
}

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
  const setActivePanel = useBoardStore((s) => s.setActivePanel);
  const openTemplateModal = useBoardStore((s) => s.openTemplateModal);
  const loadBoard = useBoardStore((s) => s.loadBoard);
  const duplicateCurrentBoard = useBoardStore((s) => s.duplicateCurrentBoard);
  const deleteBoardById = useBoardStore((s) => s.deleteBoardById);
  const renameBoard = useBoardStore((s) => s.renameBoard);
  const setBackgroundStyle = useBoardStore((s) => s.setBackgroundStyle);
  const clearSamples = useBoardStore((s) => s.clearSamples);
  const openAuthModal = useBoardStore((s) => s.openAuthModal);
  const joinBoardByCode = useBoardStore((s) => s.joinBoardByCode);
  const triggerHowToUse = useBoardStore((s) => s.triggerHowToUse);

  const isOpen = openPopover === 'boards';
  const isReadOnly = myRole === 'viewer' && !isGuestPreview;
  const [titleDraft, setTitleDraft] = useState(boardTitle);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [joinError, setJoinError] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  const handleJoinCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = joinCodeInput.trim();
    if (!cleaned) {
      setJoinError('Enter an 8-character code.');
      return;
    }
    setJoinError(null);
    setJoining(true);
    const res = await joinBoardByCode(cleaned);
    setJoining(false);
    if (!res.ok) {
      setJoinError(res.error ?? 'Could not join with that code.');
      return;
    }
    setJoinCodeInput('');
  };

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
  const sharedBoards = boards.filter((b) => b.role !== 'owner');

  return (
    <div
      ref={wrapRef}
      className="safe-top-bar safe-left-edge lg-safe-top lg-safe-left fixed"
      style={{ zIndex: isOpen ? 'var(--z-popover)' : 'var(--z-chrome)' }}
    >
      <button
        type="button"
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        aria-label={`Board menu: ${boardTitle}`}
        onClick={() => setOpenPopover(isOpen ? 'none' : 'boards')}
        className="floating-panel flex h-11 max-w-[156px] items-center gap-1.5 rounded-full px-3 text-sm font-semibold transition-colors hover:bg-white sm:max-w-[240px] sm:gap-2 sm:px-3.5"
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
          className="popover-enter modal-scroll mt-2 max-h-[75dvh] w-[min(322px,calc(100vw-24px))] rounded-2xl p-3"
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
              readOnly={isReadOnly}
              value={titleDraft}
              maxLength={80}
              onChange={(e) => setTitleDraft(e.target.value)}
              onBlur={() => {
                if (!isReadOnly && titleDraft.trim() && titleDraft !== boardTitle) {
                  renameBoard(titleDraft);
                }
              }}
              onKeyDown={(e) => {
                if (isReadOnly) return;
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
                opacity: isReadOnly ? 0.8 : 1,
              }}
            />
          </div>

          {/* 5 Paper background swatches */}
          {!isReadOnly && (
            <div className="mb-3">
              <span
                className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider"
                style={{ color: 'var(--color-ink-subtle)' }}
              >
                Paper surface
              </span>
              <div className="grid grid-cols-5 gap-1.5">
                {PAPER_SWATCHES.map((sw) => {
                  const active = backgroundStyle === sw.id;
                  return (
                    <button
                      key={sw.id}
                      type="button"
                      aria-label={sw.label}
                      aria-pressed={active}
                      title={sw.label}
                      onClick={() => setBackgroundStyle(sw.id)}
                      className="flex flex-col items-center gap-1 rounded-lg p-1 transition-colors hover:bg-black/5"
                    >
                      <span
                        className="block h-7 w-full rounded-md"
                        style={{
                          backgroundColor: sw.bg,
                          backgroundImage: sw.image,
                          backgroundSize: sw.size,
                          border: active
                            ? '2px solid var(--color-ink)'
                            : '1px solid var(--color-border-strong)',
                        }}
                      />
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Quick board actions */}
          <div className="mb-2 grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => void duplicateCurrentBoard()}
              className="flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-semibold transition-colors hover:bg-black/5"
              style={{ border: '1px solid var(--color-border)', color: 'var(--color-ink)' }}
            >
              <Copy size={16} aria-hidden="true" />
              Duplicate
            </button>
            <button
              type="button"
              onClick={() => setActivePanel('history')}
              className="flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-semibold transition-colors hover:bg-black/5"
              style={{ border: '1px solid var(--color-border)', color: 'var(--color-ink)' }}
            >
              <ClockCounterClockwise size={16} aria-hidden="true" />
              History
            </button>
          </div>

          <div className="mb-3 grid grid-cols-2 gap-1.5">
            {!isReadOnly && (
              <button
                type="button"
                onClick={() => openTemplateModal('apply')}
                className="flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-semibold transition-colors hover:bg-black/5"
                style={{ border: '1px solid var(--color-border)', color: 'var(--color-ink)' }}
              >
                <Layout size={16} aria-hidden="true" />
                Starter layout
              </button>
            )}
            {!isGuestPreview && boardId ? (
              <a
                href={`/api/boards/${encodeURIComponent(boardId)}/export-json`}
                download
                className={`flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-semibold no-underline transition-colors hover:bg-black/5 ${isReadOnly ? 'col-span-2' : ''}`}
                style={{ border: '1px solid var(--color-border)', color: 'var(--color-ink)' }}
              >
                <DownloadSimple size={16} aria-hidden="true" />
                Backup JSON
              </a>
            ) : (
              <button
                type="button"
                disabled
                className="flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-semibold opacity-45"
                style={{ border: '1px solid var(--color-border)', color: 'var(--color-ink)' }}
              >
                <DownloadSimple size={16} aria-hidden="true" />
                Backup JSON
              </button>
            )}
          </div>

          {!isReadOnly && hasSamples && (
            <button
              type="button"
              onClick={() => void clearSamples()}
              className="mb-2 flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition-colors hover:bg-black/5"
              style={{ border: '1px solid var(--color-border)', color: 'var(--color-ink-muted)' }}
            >
              <Eraser size={16} aria-hidden="true" />
              Clear sample pieces
            </button>
          )}

          <button
            type="button"
            onClick={triggerHowToUse}
            className="mb-3 flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition-colors hover:bg-black/5"
            style={{ border: '1px solid var(--color-border)', color: 'var(--color-ink)' }}
          >
            <Question size={16} aria-hidden="true" />
            How to use
          </button>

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
              {/* Join shared board with code */}
              <form onSubmit={(e) => void handleJoinCode(e)} className="mb-3">
                <label
                  htmlFor="join-code-input"
                  className="mb-1 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider"
                  style={{ color: 'var(--color-ink-subtle)' }}
                >
                  <Hash size={12} aria-hidden="true" />
                  Join with code
                </label>
                <div className="flex gap-1.5">
                  <input
                    id="join-code-input"
                    type="text"
                    value={joinCodeInput}
                    maxLength={12}
                    placeholder="K4M9-P2X7"
                    autoCapitalize="characters"
                    autoCorrect="off"
                    spellCheck={false}
                    onChange={(e) => {
                      setJoinCodeInput(e.target.value.toUpperCase());
                      if (joinError) setJoinError(null);
                    }}
                    className="min-w-0 flex-1 rounded-lg px-2.5 py-1.5 font-mono text-xs uppercase tracking-wider outline-none"
                    style={{
                      backgroundColor: 'var(--color-canvas)',
                      border: '1px solid var(--color-border-strong)',
                      color: 'var(--color-ink)',
                    }}
                  />
                  <button
                    type="submit"
                    disabled={joining}
                    className="min-h-[34px] shrink-0 rounded-lg px-3 text-xs font-semibold transition-opacity hover:opacity-90 disabled:opacity-60"
                    style={{ backgroundColor: 'var(--color-ink)', color: 'var(--color-on-ink)' }}
                  >
                    {joining ? '…' : 'Join'}
                  </button>
                </div>
                {joinError && (
                  <p role="alert" className="mt-1 mb-0 text-[11px]" style={{ color: 'var(--color-error)' }}>
                    {joinError}
                  </p>
                )}
              </form>

              <div className="mb-2 flex items-center justify-between">
                <span
                  className="text-xs font-semibold uppercase tracking-wider"
                  style={{ color: 'var(--color-ink-subtle)' }}
                >
                  My boards
                </span>
                <button
                  type="button"
                  onClick={() => openTemplateModal('create')}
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
                        className="flex min-h-[44px] min-w-0 flex-1 items-center gap-2 rounded-lg px-2 text-left text-sm transition-colors hover:bg-black/5"
                        style={{
                          backgroundColor: active ? 'var(--color-pastel-cream)' : 'transparent',
                          fontWeight: active ? 600 : 500,
                          color: 'var(--color-ink)',
                        }}
                      >
                        <BoardMiniPreview board={b} />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm">{b.title}</div>
                          <div
                            className="text-[10px] tabular-nums"
                            style={{ color: 'var(--color-ink-subtle)' }}
                          >
                            {b.memberCount > 1 ? `${b.memberCount} shared` : 'Private'}
                          </div>
                        </div>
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
                            className="flex min-h-[44px] w-full items-center gap-2 rounded-lg px-2 text-left text-sm transition-colors hover:bg-black/5"
                            style={{
                              backgroundColor: active ? 'var(--color-pastel-lavender)' : 'transparent',
                              fontWeight: active ? 600 : 500,
                              color: 'var(--color-ink)',
                            }}
                          >
                            <BoardMiniPreview board={b} />
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-sm">{b.title}</div>
                              <div
                                className="text-[10px] capitalize"
                                style={{ color: 'var(--color-ink-muted)' }}
                              >
                                {b.role}
                              </div>
                            </div>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </>
              )}

              {myRole !== 'owner' && (
                <p className="mt-3 mb-0 text-[11px]" style={{ color: 'var(--color-ink-subtle)' }}>
                  {myRole === 'viewer'
                    ? 'You have view-only access to this shared board.'
                    : 'You are collaborating on this shared board.'}
                </p>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
