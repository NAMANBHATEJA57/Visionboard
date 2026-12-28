import { useEffect, useRef } from 'react';
import {
  Cursor,
  Image as ImageIcon,
  NotePencil,
  ScribbleLoop,
  TextT,
} from '@phosphor-icons/react';
import { randomSeed } from '@shared/prng';
import { useBoardStore } from '@/store/useBoardStore';
import { DoodlePopover } from '../modals/DoodlePopover';
import { PhotoPopover } from '../modals/PhotoPopover';

interface ToolDockProps {
  getViewportCenter: () => { x: number; y: number };
}

/**
 * Responsive tool dock:
 * - Laptops, desktops & iPad landscape (>= 1024px): compact vertical pill on left edge
 * - Phones & iPad portrait (< 1024px): compact horizontal bottom dock with safe-area padding
 * Always max 5 primary controls, 44x44px hit targets.
 */
export function ToolDock({ getViewportCenter }: ToolDockProps) {
  const myRole = useBoardStore((s) => s.myRole);
  const isGuestPreview = useBoardStore((s) => s.isGuestPreview);
  const activeTool = useBoardStore((s) => s.activeTool);
  const openPopover = useBoardStore((s) => s.openPopover);
  const setActiveTool = useBoardStore((s) => s.setActiveTool);
  const setOpenPopover = useBoardStore((s) => s.setOpenPopover);
  const addItem = useBoardStore((s) => s.addItem);
  const setEditingId = useBoardStore((s) => s.setEditingId);
  const getNextNoteColor = useBoardStore((s) => s.getNextNoteColor);
  const dockRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (openPopover !== 'photo' && openPopover !== 'doodle') return;
    const onDown = (e: PointerEvent) => {
      if (dockRef.current && !dockRef.current.contains(e.target as Node)) {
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
  }, [openPopover, setOpenPopover]);

  if (myRole === 'viewer' && !isGuestPreview) return null;

  const handleAddNote = () => {
    setActiveTool('select');
    const center = getViewportCenter();
    const color = getNextNoteColor();
    const item = addItem(
      'note',
      {
        text: '',
        color,
        tearSeed: randomSeed(),
        tearStyle: Math.random() > 0.5 ? 'soft' : 'rough',
        tape: Math.random() > 0.35 ? 'top' : 'none',
        tapeColor: color === 'butter' ? 'sage' : 'butter',
        font: 'hand',
        fontSize: 26,
        align: 'center',
      },
      {
        x: center.x - 105 + (Math.random() - 0.5) * 40,
        y: center.y - 75 + (Math.random() - 0.5) * 40,
        width: 210,
        height: 150,
        rotation: Math.round((Math.random() - 0.5) * 8),
      },
    );
    setEditingId(item.id);
  };

  const handleAddText = () => {
    setActiveTool('select');
    const center = getViewportCenter();
    const item = addItem(
      'text',
      {
        text: '',
        font: 'serif',
        fontSize: 24,
        color: '#2E2A26',
        weight: 'medium',
        align: 'center',
        highlightBg: 'none',
      },
      {
        x: center.x - 95 + (Math.random() - 0.5) * 30,
        y: center.y - 24 + (Math.random() - 0.5) * 30,
        width: 190,
        height: 48,
        rotation: Math.round((Math.random() - 0.5) * 4),
      },
    );
    setEditingId(item.id);
  };

  const toolBtnClass = (active: boolean) =>
    `flex h-11 w-11 items-center justify-center rounded-xl transition-colors ${
      active ? 'bg-[var(--color-ink)] text-[var(--color-on-ink)]' : 'hover:bg-black/5 text-[var(--color-ink)]'
    }`;

  return (
    <div
      ref={dockRef}
      className="mobile-dock-safe fixed left-1/2 flex -translate-x-1/2 lg:top-1/2 lg:bottom-auto lg:left-4 lg:translate-x-0 lg:-translate-y-1/2"
      style={{
        zIndex:
          openPopover === 'photo' || openPopover === 'doodle'
            ? 'var(--z-popover)'
            : 'var(--z-chrome)',
      }}
    >
      <nav
        aria-label="Collage tools"
        className="floating-panel flex flex-row items-center gap-1.5 rounded-2xl p-1.5 sm:gap-2 lg:flex-col"
      >
        <button
          type="button"
          onClick={() => setActiveTool('select')}
          aria-pressed={activeTool === 'select' && openPopover !== 'photo' && openPopover !== 'doodle'}
          aria-label="Select and move pieces"
          title="Select (V)"
          className={toolBtnClass(
            activeTool === 'select' && openPopover !== 'photo' && openPopover !== 'doodle',
          )}
        >
          <Cursor
            size={20}
            weight={activeTool === 'select' ? 'fill' : 'regular'}
            aria-hidden="true"
          />
        </button>

        <div className="relative">
          <button
            type="button"
            data-tour="tool-photo"
            onClick={() => setOpenPopover(openPopover === 'photo' ? 'none' : 'photo')}
            aria-expanded={openPopover === 'photo'}
            aria-label="Photo: upload or paste image link"
            title="Photo"
            className={toolBtnClass(openPopover === 'photo')}
          >
            <ImageIcon
              size={20}
              weight={openPopover === 'photo' ? 'fill' : 'regular'}
              aria-hidden="true"
            />
          </button>
          {openPopover === 'photo' && (
            <PhotoPopover
              getViewportCenter={getViewportCenter}
              onClose={() => setOpenPopover('none')}
            />
          )}
        </div>

        <button
          type="button"
          data-tour="tool-note"
          onClick={handleAddNote}
          aria-label="Add torn-paper note"
          title="Note"
          className={toolBtnClass(false)}
        >
          <NotePencil size={20} weight="regular" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={handleAddText}
          aria-label="Add text label"
          title="Text"
          className={toolBtnClass(false)}
        >
          <TextT size={20} weight="regular" aria-hidden="true" />
        </button>

        <div className="relative">
          <button
            type="button"
            onClick={() => setOpenPopover(openPopover === 'doodle' ? 'none' : 'doodle')}
            aria-expanded={openPopover === 'doodle'}
            aria-label="Doodle: stamps and freeform drawing"
            title="Doodle"
            className={toolBtnClass(activeTool === 'draw' || openPopover === 'doodle')}
          >
            <ScribbleLoop
              size={20}
              weight={activeTool === 'draw' || openPopover === 'doodle' ? 'fill' : 'regular'}
              aria-hidden="true"
            />
          </button>
          {openPopover === 'doodle' && (
            <DoodlePopover
              getViewportCenter={getViewportCenter}
              onClose={() => setOpenPopover('none')}
            />
          )}
        </div>
      </nav>
    </div>
  );
}
