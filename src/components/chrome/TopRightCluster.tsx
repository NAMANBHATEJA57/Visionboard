import { useEffect, useRef } from 'react';
import { DownloadSimple, GearSix, Layout, MagnifyingGlass, Play, Question, SignIn, SignOut, Stack, UsersThree } from '@phosphor-icons/react';
import { useBoardStore } from '@/store/useBoardStore';

function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');
}

export function TopRightCluster() {
  const user = useBoardStore((s) => s.user);
  const isGuestPreview = useBoardStore((s) => s.isGuestPreview);
  const presence = useBoardStore((s) => s.presence);
  const selfClientId = useBoardStore((s) => s.selfClientId);
  const openPopover = useBoardStore((s) => s.openPopover);
  const activePanel = useBoardStore((s) => s.activePanel);
  const setOpenPopover = useBoardStore((s) => s.setOpenPopover);
  const setActivePanel = useBoardStore((s) => s.setActivePanel);
  const setPresentationMode = useBoardStore((s) => s.setPresentationMode);
  const openTemplateModal = useBoardStore((s) => s.openTemplateModal);
  const triggerHowToUse = useBoardStore((s) => s.triggerHowToUse);
  const setShareOpen = useBoardStore((s) => s.setShareOpen);
  const setExportOpen = useBoardStore((s) => s.setExportOpen);
  const setAccountModalOpen = useBoardStore((s) => s.setAccountModalOpen);
  const jumpToCollaborator = useBoardStore((s) => s.jumpToCollaborator);
  const openAuthModal = useBoardStore((s) => s.openAuthModal);
  const signOut = useBoardStore((s) => s.signOut);

  const accountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (openPopover !== 'account') return;
    const onDown = (e: PointerEvent) => {
      if (accountRef.current && !accountRef.current.contains(e.target as Node)) {
        setOpenPopover('none');
      }
    };
    window.addEventListener('pointerdown', onDown);
    return () => window.removeEventListener('pointerdown', onDown);
  }, [openPopover, setOpenPopover]);

  // Deduplicate active viewers by userId so multi-tab users don't clutter stack
  const uniqueViewers = Array.from(
    new Map(presence.map((p) => [p.userId, p])).values(),
  );

  return (
    <div
      className="safe-top-bar safe-right-edge lg-safe-top lg-safe-right fixed flex items-center gap-1.5 sm:gap-2"
      style={{ zIndex: openPopover === 'account' ? 'var(--z-popover)' : 'var(--z-chrome)' }}
    >
      {/* Active viewers stack (click collaborator avatar to jump to their spot) */}
      {!isGuestPreview && uniqueViewers.length > 0 && (
        <div
          aria-label={`${uniqueViewers.length} ${uniqueViewers.length === 1 ? 'person' : 'people'} viewing this board`}
          className="floating-panel hidden h-11 items-center -space-x-1.5 rounded-full px-2 sm:flex"
        >
          {uniqueViewers.slice(0, 4).map((v) => {
            const isSelf = v.clientId === selfClientId || v.userId === user?.id;
            return (
              <button
                key={v.userId}
                type="button"
                onClick={() => {
                  if (isSelf) {
                    setShareOpen(true);
                  } else {
                    jumpToCollaborator(v.clientId);
                  }
                }}
                aria-label={isSelf ? `${v.displayName} (you) — manage sharing` : `Jump to ${v.displayName}`}
                title={isSelf ? `${v.displayName} (you)` : `Jump to ${v.displayName}`}
                className="flex h-7 w-7 items-center justify-center rounded-full text-[11px] font-bold text-white ring-2 ring-[#FFFDF9] transition-transform hover:z-10 hover:scale-110"
                style={{ backgroundColor: v.avatarColor }}
              >
                {getInitials(v.displayName)}
              </button>
            );
          })}
          {uniqueViewers.length > 4 && (
            <button
              type="button"
              onClick={() => setShareOpen(true)}
              aria-label={`View all ${uniqueViewers.length} people`}
              className="flex h-7 w-7 items-center justify-center rounded-full text-[11px] font-semibold tabular-nums ring-2 ring-[#FFFDF9]"
              style={{ backgroundColor: 'var(--color-pastel-cream)', color: 'var(--color-ink)' }}
            >
              +{uniqueViewers.length - 4}
            </button>
          )}
        </div>
      )}

      {/* Compact Search / Layers / Present pill on laptops, desktops & landscape iPads */}
      <div className="floating-panel hidden h-11 items-center gap-0.5 rounded-full p-1 lg:flex">
        <button
          type="button"
          onClick={() => setActivePanel(activePanel === 'search' ? 'none' : 'search')}
          aria-label="Search and filter items"
          aria-pressed={activePanel === 'search'}
          title="Search & filter (Ctrl/Cmd+F)"
          className="flex h-9 w-9 items-center justify-center rounded-full transition-colors hover:bg-black/5"
          style={{
            backgroundColor: activePanel === 'search' ? 'var(--color-ink)' : 'transparent',
            color: activePanel === 'search' ? 'var(--color-on-ink)' : 'var(--color-ink)',
          }}
        >
          <MagnifyingGlass size={17} aria-hidden="true" />
        </button>
        <button
          type="button"
          data-tour="btn-layers"
          onClick={() => setActivePanel(activePanel === 'layers' ? 'none' : 'layers')}
          aria-label="Open layers panel"
          aria-pressed={activePanel === 'layers'}
          title="Layers"
          className="flex h-9 w-9 items-center justify-center rounded-full transition-colors hover:bg-black/5"
          style={{
            backgroundColor: activePanel === 'layers' ? 'var(--color-ink)' : 'transparent',
            color: activePanel === 'layers' ? 'var(--color-on-ink)' : 'var(--color-ink)',
          }}
        >
          <Stack size={17} aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => setPresentationMode(true)}
          aria-label="Enter presentation mode"
          title="Present board"
          className="flex h-9 w-9 items-center justify-center rounded-full transition-colors hover:bg-black/5"
          style={{ color: 'var(--color-ink)' }}
        >
          <Play size={16} weight="fill" aria-hidden="true" />
        </button>
      </div>

      {/* Prominent visible "Layouts" button on laptops, desktops & landscape iPads */}
      <button
        type="button"
        data-tour="btn-layouts"
        onClick={() => openTemplateModal(isGuestPreview ? 'apply' : 'create')}
        aria-label="Starter layouts"
        title="Starter layouts"
        className="floating-panel hidden h-11 items-center gap-1.5 rounded-full px-3 text-sm font-semibold transition-colors hover:bg-white lg:flex"
        style={{ color: 'var(--color-ink)' }}
      >
        <Layout size={18} weight="regular" aria-hidden="true" />
        <span className="whitespace-nowrap">Layouts</span>
      </button>

      {/* Prominent visible "How to use" button on laptops, desktops & landscape iPads */}
      <button
        type="button"
        onClick={triggerHowToUse}
        aria-label="How to use Vision Board 2027"
        className="floating-panel hidden h-11 items-center gap-1.5 rounded-full px-3 text-sm font-semibold transition-colors hover:bg-white lg:flex"
        style={{ color: 'var(--color-ink)' }}
      >
        <Question size={18} weight="bold" aria-hidden="true" />
        <span className="whitespace-nowrap">How to use</span>
      </button>

      {/* Export button */}
      <button
        type="button"
        data-tour="btn-export"
        onClick={() => setExportOpen(true)}
        aria-label="Export vision board"
        className="floating-panel flex h-11 min-w-[44px] items-center justify-center gap-1.5 rounded-full px-2.5 text-sm font-semibold transition-colors hover:bg-white sm:px-3.5"
        style={{ color: 'var(--color-ink)' }}
      >
        <DownloadSimple size={18} weight="regular" aria-hidden="true" />
        <span className="hidden sm:inline">Export</span>
      </button>

      {/* Share / Sign-in primary pill */}
      {isGuestPreview ? (
        <button
          type="button"
          onClick={() => openAuthModal('register')}
          className="flex h-11 items-center gap-1.5 rounded-full px-3.5 text-sm font-semibold shadow-sm transition-opacity hover:opacity-90 sm:px-4"
          style={{
            backgroundColor: 'var(--color-ink)',
            color: 'var(--color-on-ink)',
          }}
        >
          <SignIn size={18} weight="regular" aria-hidden="true" />
          <span className="whitespace-nowrap">Sign in</span>
        </button>
      ) : (
        <>
          <button
            type="button"
            onClick={() => setShareOpen(true)}
            aria-label="Share and collaborate"
            className="flex h-11 min-w-[44px] items-center justify-center gap-1.5 rounded-full px-2.5 text-sm font-semibold shadow-sm transition-opacity hover:opacity-90 sm:px-3.5"
            style={{
              backgroundColor: 'var(--color-ink)',
              color: 'var(--color-on-ink)',
            }}
          >
            <UsersThree size={18} weight="regular" aria-hidden="true" />
            <span className="hidden sm:inline">Share</span>
          </button>

          <div ref={accountRef} className="relative">
            <button
              type="button"
              onClick={() => setOpenPopover(openPopover === 'account' ? 'none' : 'account')}
              aria-expanded={openPopover === 'account'}
              aria-label={`Account menu for ${user?.displayName ?? 'user'}`}
              className="flex h-11 w-11 items-center justify-center rounded-full text-xs font-bold text-white shadow-sm ring-2 ring-[#FFFDF9]"
              style={{ backgroundColor: user?.avatarColor ?? 'var(--color-accent-blush)' }}
            >
              {getInitials(user?.displayName ?? '?')}
            </button>

            {openPopover === 'account' && (
              <div
                role="dialog"
                aria-label="Account"
                className="popover-enter absolute right-0 mt-2 w-56 rounded-2xl p-3"
                style={{
                  backgroundColor: 'var(--color-paper)',
                  border: '1px solid var(--color-border)',
                  boxShadow: 'var(--shadow-modal)',
                }}
              >
                <p className="m-0 truncate text-sm font-bold" style={{ color: 'var(--color-ink)' }}>
                  {user?.displayName}
                </p>
                <p className="m-0 mb-2 truncate text-xs" style={{ color: 'var(--color-ink-subtle)' }}>
                  {user?.email}
                </p>
                <button
                  type="button"
                  onClick={() => setAccountModalOpen(true)}
                  className="mb-1 flex min-h-[40px] w-full items-center gap-2 rounded-xl px-3 text-sm font-semibold transition-colors hover:bg-black/5"
                  style={{ color: 'var(--color-ink)' }}
                >
                  <GearSix size={16} aria-hidden="true" />
                  Account settings
                </button>
                <button
                  type="button"
                  onClick={() => void signOut()}
                  className="flex min-h-[40px] w-full items-center gap-2 rounded-xl px-3 text-sm font-semibold transition-colors hover:bg-black/5"
                  style={{ color: 'var(--color-ink)' }}
                >
                  <SignOut size={16} aria-hidden="true" />
                  Sign out
                </button>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
