import { useState } from 'react';
import { PencilSimple, X } from '@phosphor-icons/react';
import type { DoodleKind } from '@shared/types';
import { useBoardStore } from '@/store/useBoardStore';
import { DoodlePiece } from '../pieces/DoodlePiece';

interface DoodlePopoverProps {
  getViewportCenter: () => { x: number; y: number };
  onClose: () => void;
}

const DOODLE_PRESETS: Array<{ kind: DoodleKind; label: string }> = [
  { kind: 'heart', label: 'Heart' },
  { kind: 'star', label: 'Star' },
  { kind: 'sparkle', label: 'Sparkle' },
  { kind: 'arrow', label: 'Arrow' },
  { kind: 'underline', label: 'Underline' },
];

const COLORS = [
  { hex: '#9E5861', name: 'Dusty rose' },
  { hex: '#6A5488', name: 'Lavender ink' },
  { hex: '#4D6B52', name: 'Sage ink' },
  { hex: '#8B7020', name: 'Ochre gold' },
  { hex: '#506D80', name: 'Slate mist' },
  { hex: '#2E2A26', name: 'Charcoal' },
];

export function DoodlePopover({ getViewportCenter, onClose }: DoodlePopoverProps) {
  const activeTool = useBoardStore((s) => s.activeTool);
  const drawSettings = useBoardStore((s) => s.drawSettings);
  const setActiveTool = useBoardStore((s) => s.setActiveTool);
  const setDrawSettings = useBoardStore((s) => s.setDrawSettings);
  const addDoodlePreset = useBoardStore((s) => s.addDoodlePreset);

  const [color, setColor] = useState(drawSettings.strokeColor);

  return (
    <div
      role="dialog"
      aria-label="Add doodle or draw"
      className="popover-enter fixed bottom-[76px] left-1/2 w-[min(300px,calc(100vw-24px))] -translate-x-1/2 rounded-2xl p-4 md:absolute md:bottom-auto md:top-0 md:left-14 md:w-[260px] md:translate-x-0"
      style={{
        backgroundColor: 'var(--color-paper)',
        border: '1px solid var(--color-border)',
        boxShadow: 'var(--shadow-modal)',
        zIndex: 'var(--z-popover)',
      }}
    >
      <div className="mb-3 flex items-center justify-between">
        <span className="text-sm font-bold" style={{ color: 'var(--color-ink)' }}>
          Doodles
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close doodles menu"
          className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-black/5"
          style={{ color: 'var(--color-ink-muted)' }}
        >
          <X size={16} aria-hidden="true" />
        </button>
      </div>

      {/* Color swatches */}
      <div className="mb-3 flex items-center gap-2">
        {COLORS.map((c) => (
          <button
            key={c.hex}
            type="button"
            aria-label={`Ink color ${c.name}`}
            aria-pressed={color === c.hex}
            onClick={() => {
              setColor(c.hex);
              setDrawSettings({ strokeColor: c.hex });
            }}
            className="h-7 w-7 rounded-full transition-transform hover:scale-110"
            style={{
              backgroundColor: c.hex,
              outline: color === c.hex ? '2px solid var(--color-ink)' : 'none',
              outlineOffset: '2px',
            }}
          />
        ))}
      </div>

      {/* Stamp presets */}
      <div className="mb-3 grid grid-cols-5 gap-1.5">
        {DOODLE_PRESETS.map((preset) => (
          <button
            key={preset.kind}
            type="button"
            aria-label={`Add ${preset.label} doodle`}
            title={preset.label}
            onClick={() => {
              const center = getViewportCenter();
              addDoodlePreset(
                preset.kind,
                {
                  x: center.x + (Math.random() - 0.5) * 40,
                  y: center.y + (Math.random() - 0.5) * 40,
                },
                color,
              );
              setActiveTool('select');
              onClose();
            }}
            className="flex aspect-square items-center justify-center rounded-xl p-2 transition-colors hover:bg-black/5"
            style={{ border: '1px solid var(--color-border)' }}
          >
            <DoodlePiece
              props={{
                kind: preset.kind,
                strokeColor: color,
                strokeWidth: 3.2,
                seed: 1,
              }}
            />
          </button>
        ))}
      </div>

      {/* Freeform drawing mode toggle */}
      <button
        type="button"
        onClick={() => {
          setDrawSettings({ strokeColor: color });
          setActiveTool(activeTool === 'draw' ? 'select' : 'draw');
        }}
        className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl text-sm font-semibold transition-colors"
        style={{
          backgroundColor: activeTool === 'draw' ? 'var(--color-accent-lavender)' : 'var(--color-ink)',
          color: '#FFFFFF',
        }}
      >
        <PencilSimple size={17} aria-hidden="true" />
        {activeTool === 'draw' ? 'Drawing active — tap to finish' : 'Draw freeform mark'}
      </button>

      <div className="mt-3">
        <label
          htmlFor="doodle-width-range"
          className="mb-1 flex items-center justify-between text-xs font-medium"
          style={{ color: 'var(--color-ink-muted)' }}
        >
          <span>Stroke thickness</span>
          <span className="tabular-nums">{drawSettings.strokeWidth}px</span>
        </label>
        <input
          id="doodle-width-range"
          type="range"
          min={2}
          max={10}
          step={1}
          value={drawSettings.strokeWidth}
          onChange={(e) => setDrawSettings({ strokeWidth: Number(e.target.value) })}
          className="w-full accent-[#2E2A26]"
        />
      </div>
    </div>
  );
}
