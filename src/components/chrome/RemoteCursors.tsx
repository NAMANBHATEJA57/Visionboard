import { worldToScreen, type ViewportState } from '@shared/geometry';
import type { CollaboratorPresence } from '@shared/types';

interface RemoteCursorsProps {
  presence: CollaboratorPresence[];
  selfClientId: string | null;
  viewport: ViewportState;
}

export function RemoteCursors({ presence, selfClientId, viewport }: RemoteCursorsProps) {
  const remote = presence.filter(
    (p) => p.clientId !== selfClientId && p.cursor !== null && p.cursor !== undefined,
  );

  if (remote.length === 0) return null;

  return (
    <div
      data-export-ignore="true"
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden"
      style={{ zIndex: 'var(--z-cursors)' }}
    >
      {remote.map((person) => {
        const pt = worldToScreen(person.cursor!.x, person.cursor!.y, viewport);
        return (
          <div
            key={person.clientId}
            className="absolute top-0 left-0 flex items-start gap-1"
            style={{
              transform: `translate3d(${pt.x}px, ${pt.y}px, 0)`,
              transition: 'transform 60ms linear',
            }}
          >
            <svg width="18" height="20" viewBox="0 0 18 20" fill="none" className="drop-shadow-sm">
              <path
                d="M2.5 2 L15.5 10.5 L9.2 11.4 L6.4 17.6 Z"
                fill={person.avatarColor}
                stroke="#FFFDF9"
                strokeWidth="1.6"
                strokeLinejoin="round"
              />
            </svg>
            <span
              className="mt-3 rounded-full px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap text-white shadow-sm"
              style={{ backgroundColor: person.avatarColor }}
            >
              {person.displayName}
            </span>
          </div>
        );
      })}
    </div>
  );
}
