import { useRef } from 'react';
import { ArrowsClockwise, LockSimple } from '@phosphor-icons/react';
import { computeAngleDeg, resizeRotatedRect, type ViewportState } from '@shared/geometry';
import type { BoardItem, CollaboratorPresence, ItemPatch } from '@shared/types';
import { useBoardStore } from '@/store/useBoardStore';
import { CutoutTitle } from './pieces/CutoutTitle';
import { DoodlePiece } from './pieces/DoodlePiece';
import { ImagePiece } from './pieces/ImagePiece';
import { NotePiece } from './pieces/NotePiece';
import { StampPiece } from './pieces/StampPiece';
import { TextPiece } from './pieces/TextPiece';

interface BoardItemViewProps {
  item: BoardItem;
  isSelected: boolean;
  isEditing: boolean;
  isReadOnly?: boolean;
  isDimmed?: boolean;
  isHighlighted?: boolean;
  showHandles?: boolean;
  viewport: ViewportState;
  collaboratorActivity?: CollaboratorPresence | null;
  activeTool: 'select' | 'draw';
}

const HANDLES: Array<{ id: 'nw' | 'ne' | 'sw' | 'se'; className: string; cursor: string }> = [
  { id: 'nw', className: '-top-1.5 -left-1.5', cursor: 'nwse-resize' },
  { id: 'ne', className: '-top-1.5 -right-1.5', cursor: 'nesw-resize' },
  { id: 'sw', className: '-bottom-1.5 -left-1.5', cursor: 'nesw-resize' },
  { id: 'se', className: '-bottom-1.5 -right-1.5', cursor: 'nwse-resize' },
];

export function BoardItemView({
  item,
  isSelected,
  isEditing,
  isReadOnly = false,
  isDimmed = false,
  isHighlighted = false,
  showHandles = true,
  viewport,
  collaboratorActivity,
  activeTool,
}: BoardItemViewProps) {
  const setSelectedId = useBoardStore((s) => s.setSelectedId);
  const toggleSelectItem = useBoardStore((s) => s.toggleSelectItem);
  const setEditingId = useBoardStore((s) => s.setEditingId);
  const setSnapGuides = useBoardStore((s) => s.setSnapGuides);
  const updateItemLocal = useBoardStore((s) => s.updateItemLocal);
  const commitItemUpdate = useBoardStore((s) => s.commitItemUpdate);
  const broadcastActivity = useBoardStore((s) => s.broadcastActivity);
  const broadcastEphemeralTransform = useBoardStore((s) => s.broadcastEphemeralTransform);
  const ephemeral = useBoardStore((s) => s.ephemeralTransforms[item.id]);
  const isEntering = useBoardStore((s) => Boolean(s.enteringItemIds[item.id]));

  const wrapperRef = useRef<HTMLDivElement>(null);
  const dragActiveRef = useRef(false);
  const lastTapRef = useRef<number>(0);

  const renderRect = ephemeral && !dragActiveRef.current ? ephemeral : item;

  const isLocked = Boolean(item.props.locked);
  const canMutate = !isReadOnly && !isLocked;

  const isEditablePiece =
    canMutate &&
    (item.type === 'note' ||
      item.type === 'text' ||
      item.type === 'title_cutout' ||
      item.type === 'stamp' ||
      (item.type === 'image' && item.props.frameStyle === 'polaroid'));

  const startDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isReadOnly || activeTool === 'draw' || isEditing || e.button !== 0 || !e.isPrimary) return;
    e.stopPropagation();

    // Locked items stay selectable (so users can unlock from toolbar/Layers) but never drag
    if (isLocked) {
      setSelectedId(item.id);
      return;
    }

    if (e.shiftKey) {
      toggleSelectItem(item.id);
      return;
    }

    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const storeNow = useBoardStore.getState();
    const isGroup = storeNow.selectedIds.includes(item.id) && storeNow.selectedIds.length > 1;
    const groupOrig = (
      isGroup
        ? storeNow.items.filter((i) => storeNow.selectedIds.includes(i.id) && !i.props.locked)
        : [item]
    ).map(
      (i) => ({ id: i.id, x: i.x, y: i.y, width: i.width, height: i.height, rotation: i.rotation }),
    );
    const orig = { x: item.x, y: item.y, width: item.width, height: item.height, rotation: item.rotation };
    let moved = false;
    let captured = false;

    const targetEl = e.currentTarget;
    const pointerId = e.pointerId;
    const wasAlreadySelected = isSelected && !isGroup;
    if (!isGroup) setSelectedId(item.id);

    const siblingItems = storeNow.items.filter(
      (i) => !groupOrig.some((g) => g.id === i.id) && !i.deletedAt,
    );

    const onMove = (ev: PointerEvent) => {
      const dxScreen = ev.clientX - startClientX;
      const dyScreen = ev.clientY - startClientY;
      // 4px movement threshold prevents accidental nudges and keeps dblclick/double-tap crisp
      if (!moved && Math.hypot(dxScreen, dyScreen) < 4) return;
      if (!moved) {
        moved = true;
        dragActiveRef.current = true;
        try {
          targetEl.setPointerCapture(pointerId);
          captured = true;
        } catch {
          // ignore
        }
        broadcastActivity(item.id, 'dragging');
      }

      let dx = dxScreen / viewport.zoom;
      let dy = dyScreen / viewport.zoom;
      let guideX: number | null = null;
      let guideY: number | null = null;

      // Subtle magnetic snap guides (hold Alt to bypass)
      if (!isGroup && !ev.altKey) {
        const snapThreshold = 6 / Math.max(0.4, viewport.zoom);
        const testX = orig.x + dx;
        const testY = orig.y + dy;
        const xCandidates = [
          { val: testX, offset: 0 },
          { val: testX + orig.width / 2, offset: orig.width / 2 },
          { val: testX + orig.width, offset: orig.width },
        ];
        const yCandidates = [
          { val: testY, offset: 0 },
          { val: testY + orig.height / 2, offset: orig.height / 2 },
          { val: testY + orig.height, offset: orig.height },
        ];
        outerX: for (const sib of siblingItems) {
          const targets = [sib.x, sib.x + sib.width / 2, sib.x + sib.width];
          for (const c of xCandidates) {
            for (const t of targets) {
              if (Math.abs(c.val - t) < snapThreshold) {
                dx = t - c.offset - orig.x;
                guideX = t;
                break outerX;
              }
            }
          }
        }
        outerY: for (const sib of siblingItems) {
          const targets = [sib.y, sib.y + sib.height / 2, sib.y + sib.height];
          for (const c of yCandidates) {
            for (const t of targets) {
              if (Math.abs(c.val - t) < snapThreshold) {
                dy = t - c.offset - orig.y;
                guideY = t;
                break outerY;
              }
            }
          }
        }
      }

      setSnapGuides({ x: guideX, y: guideY });

      for (const g of groupOrig) {
        const nextX = g.x + dx;
        const nextY = g.y + dy;
        updateItemLocal(g.id, { x: nextX, y: nextY });
        broadcastEphemeralTransform(g.id, {
          x: nextX,
          y: nextY,
          width: g.width,
          height: g.height,
          rotation: g.rotation,
        });
      }
    };

    const onUp = (ev: PointerEvent) => {
      if (captured) {
        try {
          targetEl.releasePointerCapture(ev.pointerId);
        } catch {
          // ignore
        }
      }
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      setSnapGuides({ x: null, y: null });

      if (moved) {
        dragActiveRef.current = false;
        broadcastActivity(null, null);
        const latestItems = useBoardStore.getState().items;
        for (const g of groupOrig) {
          const latest = latestItems.find((i) => i.id === g.id);
          if (latest) {
            commitItemUpdate(
              g.id,
              { x: g.x, y: g.y },
              { x: Math.round(latest.x), y: Math.round(latest.y) },
              true,
            );
          }
        }
      } else if (isEditablePiece) {
        if (wasAlreadySelected) {
          setEditingId(item.id);
        } else if (ev.pointerType === 'touch') {
          const now = performance.now();
          if (now - lastTapRef.current < 320) {
            lastTapRef.current = 0;
            setEditingId(item.id);
          } else {
            lastTapRef.current = now;
          }
        }
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const startResize = (handle: 'nw' | 'ne' | 'sw' | 'se', e: React.PointerEvent) => {
    if (!e.isPrimary) return;
    e.stopPropagation();
    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const orig = {
      x: item.x,
      y: item.y,
      width: item.width,
      height: item.height,
      rotation: item.rotation,
    };
    const lockAspect = item.type === 'image' && !e.shiftKey;
    dragActiveRef.current = true;
    broadcastActivity(item.id, 'dragging');

    const el = e.currentTarget as HTMLElement;
    el.setPointerCapture(e.pointerId);

    const onMove = (ev: PointerEvent) => {
      const worldDx = (ev.clientX - startClientX) / viewport.zoom;
      const worldDy = (ev.clientY - startClientY) / viewport.zoom;
      const next = resizeRotatedRect(orig, handle, worldDx, worldDy, lockAspect, item.type === 'doodle' ? 32 : 56);
      updateItemLocal(item.id, next);
      broadcastEphemeralTransform(item.id, { ...next, rotation: orig.rotation });
    };

    const onUp = (ev: PointerEvent) => {
      try {
        el.releasePointerCapture(ev.pointerId);
      } catch {
        // ignore
      }
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      dragActiveRef.current = false;
      broadcastActivity(null, null);

      const latest = useBoardStore.getState().items.find((i) => i.id === item.id);
      if (latest) {
        commitItemUpdate(
          item.id,
          { x: orig.x, y: orig.y, width: orig.width, height: orig.height },
          {
            x: Math.round(latest.x),
            y: Math.round(latest.y),
            width: Math.round(latest.width),
            height: Math.round(latest.height),
          },
          true,
        );
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const startRotate = (e: React.PointerEvent) => {
    if (!e.isPrimary) return;
    e.stopPropagation();
    const rect = wrapperRef.current?.getBoundingClientRect();
    if (!rect) return;
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const origRotation = item.rotation;
    const startAngle = computeAngleDeg(cx, cy, e.clientX, e.clientY);

    dragActiveRef.current = true;
    broadcastActivity(item.id, 'dragging');

    const el = e.currentTarget as HTMLElement;
    el.setPointerCapture(e.pointerId);

    const onMove = (ev: PointerEvent) => {
      let nextRot = origRotation + (computeAngleDeg(cx, cy, ev.clientX, ev.clientY) - startAngle);
      if (ev.shiftKey) {
        nextRot = Math.round(nextRot / 15) * 15;
      } else if (Math.abs(nextRot % 90) < 3) {
        nextRot = Math.round(nextRot / 90) * 90;
      }
      updateItemLocal(item.id, { rotation: nextRot });
      broadcastEphemeralTransform(item.id, {
        x: item.x,
        y: item.y,
        width: item.width,
        height: item.height,
        rotation: nextRot,
      });
    };

    const onUp = (ev: PointerEvent) => {
      try {
        el.releasePointerCapture(ev.pointerId);
      } catch {
        // ignore
      }
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      dragActiveRef.current = false;
      broadcastActivity(null, null);

      const latest = useBoardStore.getState().items.find((i) => i.id === item.id);
      if (latest && latest.rotation !== origRotation) {
        commitItemUpdate(
          item.id,
          { rotation: origRotation },
          { rotation: Number(latest.rotation.toFixed(1)) },
          true,
        );
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const commitPropsPatch = (nextProps: Record<string, unknown>, prevProps: Record<string, unknown>) => {
    const before: ItemPatch = { props: prevProps };
    const after: ItemPatch = { props: nextProps };
    commitItemUpdate(item.id, before, after, true);
    setEditingId(null);
  };

  const labelByType: Record<BoardItem['type'], string> = {
    image: item.type === 'image' ? item.props.caption || item.props.alt || 'Photo' : 'Photo',
    note: item.type === 'note' ? `Note: ${item.props.text.slice(0, 40)}` : 'Note',
    text: item.type === 'text' ? `Text: ${item.props.text.slice(0, 40)}` : 'Text',
    doodle: item.type === 'doodle' ? `${item.props.kind} doodle` : 'Doodle',
    title_cutout: item.type === 'title_cutout' ? item.props.text : 'Cutout title',
    stamp: item.type === 'stamp' ? `Stamp: ${item.props.text}` : 'Stamp',
  };

  return (
    <div
      ref={wrapperRef}
      data-board-item={item.id}
      tabIndex={activeTool === 'select' ? 0 : -1}
      role="group"
      aria-label={labelByType[item.type]}
      aria-selected={isSelected}
      onFocus={() => {
        if (activeTool === 'select' && !isSelected) setSelectedId(item.id);
      }}
      onPointerDown={startDrag}
      className={`absolute outline-none ${isEditing ? 'select-text' : 'select-none'}`}
      style={{
        left: 0,
        top: 0,
        width: `${renderRect.width}px`,
        height: `${renderRect.height}px`,
        transform: `translate3d(${renderRect.x}px, ${renderRect.y}px, 0) rotate(${renderRect.rotation}deg)`,
        transformOrigin: 'center center',
        cursor: isReadOnly ? 'default' : activeTool === 'draw' ? 'crosshair' : isLocked ? 'default' : isEditing ? 'text' : 'grab',
        pointerEvents: activeTool === 'draw' || isDimmed ? 'none' : 'auto',
        opacity: isDimmed ? 0.14 : 1,
        transition: 'opacity 180ms ease',
        touchAction: isEditing ? 'auto' : 'none',
      }}
    >
      {/* Piece content wrapped separately so drop-in motion never clashes with world transform */}
      <div
        className={
          isEntering
            ? item.type === 'stamp'
              ? 'piece-stamp-in h-full w-full'
              : 'piece-drop-in h-full w-full'
            : 'h-full w-full'
        }
      >
      {item.type === 'image' && (
        <ImagePiece
          itemId={item.id}
          props={item.props}
          width={renderRect.width}
          height={renderRect.height}
          isDragging={dragActiveRef.current}
          isEditing={isEditing}
          onStartEdit={() => setEditingId(item.id)}
          onCommitCaption={(caption) => {
            if (caption !== item.props.caption) {
              commitPropsPatch({ caption }, { caption: item.props.caption });
            } else {
              setEditingId(null);
            }
          }}
        />
      )}
      {item.type === 'note' && (
        <NotePiece
          props={item.props}
          isDragging={dragActiveRef.current}
          isEditing={isEditing}
          onStartEdit={() => setEditingId(item.id)}
          onCommitText={(text) => {
            if (text !== item.props.text) {
              commitPropsPatch({ text }, { text: item.props.text });
            } else {
              setEditingId(null);
            }
          }}
        />
      )}
      {item.type === 'text' && (
        <TextPiece
          props={item.props}
          isEditing={isEditing}
          onStartEdit={() => setEditingId(item.id)}
          onCommitText={(text) => {
            if (text !== item.props.text) {
              commitPropsPatch({ text }, { text: item.props.text });
            } else {
              setEditingId(null);
            }
          }}
        />
      )}
      {item.type === 'doodle' && <DoodlePiece props={item.props} />}
      {item.type === 'stamp' && (
        <StampPiece
          props={item.props}
          isEditing={isEditing}
          onStartEdit={() => {
            if (!isReadOnly) setEditingId(item.id);
          }}
          onCommitText={(text) => {
            if (text !== item.props.text) {
              commitPropsPatch({ text }, { text: item.props.text });
            } else {
              setEditingId(null);
            }
          }}
        />
      )}
      {item.type === 'title_cutout' && (
        <div className="flex h-full w-full items-center justify-center">
          <CutoutTitle
            text={item.props.text}
            seed={item.props.seed}
            size="lg"
            isEditing={isEditing}
            onStartEdit={() => setEditingId(item.id)}
            onCommitText={(text) => {
              if (text !== item.props.text) {
                commitPropsPatch({ text }, { text: item.props.text });
              } else {
                setEditingId(null);
              }
            }}
          />
        </div>
      )}
      </div>

      {/* Collaborator live activity halo */}
      {collaboratorActivity && (
        <div
          data-export-ignore="true"
          className="pointer-events-none absolute -inset-1.5 rounded-md"
          style={{
            border: `2px solid ${collaboratorActivity.avatarColor}`,
          }}
        >
          <span
            className="absolute -top-6 left-0 rounded-full px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap text-white shadow-sm"
            style={{ backgroundColor: collaboratorActivity.avatarColor }}
          >
            {collaboratorActivity.displayName}
            {collaboratorActivity.activeMode === 'editing' ? ' · editing' : ''}
          </span>
        </div>
      )}

      {/* Search / Layer focus highlight pulse halo */}
      {isHighlighted && (
        <div
          data-export-ignore="true"
          className="pointer-events-none absolute -inset-2 rounded-lg"
          style={{
            border: '2.5px solid var(--color-accent-lavender)',
            boxShadow: '0 0 0 6px rgba(106, 84, 136, 0.22)',
          }}
        />
      )}

      {/* Understated selection bounding box + resize & rotate handles */}
      {isSelected && !isReadOnly && (
        <div
          data-export-ignore="true"
          className="pointer-events-none absolute -inset-[5px] rounded-[4px]"
          style={{
            border: isLocked
              ? '1.5px dashed var(--color-accent-butter-deep)'
              : '1.5px solid var(--color-selection)',
            boxShadow: '0 0 0 1px rgba(255,253,249,0.65)',
          }}
        >
          {isLocked && (
            <span
              className="absolute -top-3 -right-3 flex h-5 w-5 items-center justify-center rounded-full shadow-sm"
              style={{
                backgroundColor: 'var(--color-pastel-butter)',
                border: '1px solid var(--color-accent-butter-deep)',
                color: 'var(--color-accent-butter-deep)',
              }}
              aria-hidden="true"
            >
              <LockSimple size={11} weight="fill" />
            </span>
          )}
          {!isLocked && showHandles && !isEditing &&
            HANDLES.map((h) => (
              <div
                key={h.id}
                role="presentation"
                onPointerDown={(e) => startResize(h.id, e)}
                className={`handle-hit-area pointer-events-auto absolute h-3 w-3 rounded-full bg-white ${h.className}`}
                style={{
                  border: '1.75px solid var(--color-selection)',
                  boxShadow: '0 1px 3px rgba(46,42,38,0.18)',
                  cursor: h.cursor,
                  touchAction: 'none',
                }}
              />
            ))}

          {/* Rotation stem & handle */}
          {!isLocked && showHandles && !isEditing && (
            <div className="pointer-events-none absolute -bottom-9 left-1/2 flex -translate-x-1/2 flex-col items-center">
              <div
                className="h-3.5 w-[1.5px]"
                style={{ backgroundColor: 'var(--color-selection)' }}
              />
              <button
                type="button"
                aria-label="Drag to rotate piece"
                onPointerDown={startRotate}
                className="handle-hit-area relative pointer-events-auto flex h-6 w-6 items-center justify-center rounded-full bg-white shadow-sm"
                style={{
                  border: '1.5px solid var(--color-selection)',
                  color: 'var(--color-selection)',
                  cursor: 'grab',
                  touchAction: 'none',
                }}
              >
                <ArrowsClockwise size={12} weight="bold" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
