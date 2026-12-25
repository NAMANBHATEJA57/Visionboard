import { useState } from 'react';
import { BOARD_TEMPLATES } from '@shared/templates';
import type { BoardTemplateId } from '@shared/types';
import { useBoardStore } from '@/store/useBoardStore';
import { AccessibleDialog } from '../ui/AccessibleDialog';

export function TemplateModal() {
  const open = useBoardStore((s) => s.templateModalOpen);
  const setTemplateModalOpen = useBoardStore((s) => s.setTemplateModalOpen);
  const createNewBoard = useBoardStore((s) => s.createNewBoard);

  const [title, setTitle] = useState('Vision Board 2027');
  const [selected, setSelected] = useState<BoardTemplateId>('life-pillars');
  const [creating, setCreating] = useState(false);

  const handleCreate = async () => {
    setCreating(true);
    try {
      await createNewBoard(title.trim() || 'Untitled board', false, selected);
      setTitle('Vision Board 2027');
    } finally {
      setCreating(false);
    }
  };

  return (
    <AccessibleDialog
      open={open}
      onClose={() => setTemplateModalOpen(false)}
      title="Create a new board"
      description="Pick a gentle starting layout — every piece stays editable and removable."
      maxWidthClass="max-w-lg"
    >
      <div className="mb-4">
        <label
          htmlFor="new-board-title"
          className="mb-1.5 block text-xs font-semibold uppercase tracking-wider"
          style={{ color: 'var(--color-ink-subtle)' }}
        >
          Board name
        </label>
        <input
          id="new-board-title"
          type="text"
          value={title}
          maxLength={80}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="e.g. Summer 2027 Mood"
          className="w-full rounded-xl px-3.5 py-2.5 text-sm outline-none"
          style={{
            backgroundColor: 'var(--color-canvas)',
            border: '1px solid var(--color-border-strong)',
            color: 'var(--color-ink)',
          }}
        />
      </div>

      <div className="mb-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {BOARD_TEMPLATES.map((tpl) => {
          const active = selected === tpl.id;
          return (
            <button
              key={tpl.id}
              type="button"
              aria-pressed={active}
              onClick={() => setSelected(tpl.id)}
              className="flex flex-col items-start rounded-2xl p-3 text-left transition-all"
              style={{
                backgroundColor: active ? 'var(--color-pastel-cream)' : 'var(--color-canvas)',
                border: active ? '2px solid var(--color-ink)' : '1px solid var(--color-border)',
              }}
            >
              <div className="mb-2 flex items-center gap-1.5" aria-hidden="true">
                {tpl.swatches.map((hex, i) => (
                  <span
                    key={i}
                    className="h-4 w-6 rounded-sm border border-black/10"
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
              <span className="text-sm font-bold" style={{ color: 'var(--color-ink)' }}>
                {tpl.name}
              </span>
              <span className="mt-0.5 text-xs leading-relaxed" style={{ color: 'var(--color-ink-muted)' }}>
                {tpl.description}
              </span>
            </button>
          );
        })}
      </div>

      <button
        type="button"
        disabled={creating}
        onClick={() => void handleCreate()}
        className="min-h-[44px] w-full rounded-xl text-sm font-semibold transition-opacity hover:opacity-90 disabled:opacity-60"
        style={{ backgroundColor: 'var(--color-ink)', color: 'var(--color-on-ink)' }}
      >
        {creating ? 'Creating board…' : 'Create board'}
      </button>
    </AccessibleDialog>
  );
}
