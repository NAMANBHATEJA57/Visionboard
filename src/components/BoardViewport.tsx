import { useCallback, useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import {
  computeContentBounds,
  fitBoundsToViewport,
  screenToWorld,
  zoomAroundPoint,
  type ViewportState,
} from '@shared/geometry';
import { useBoardStore } from '@/store/useBoardStore';
import { api } from '@/lib/api';
import { BoardItemView } from './BoardItemView';
import { RemoteCursors } from './chrome/RemoteCursors';

export interface BoardViewportHandle {
  getViewportCenter: () => { x: number; y: number };
  getViewportElement: () => HTMLDivElement | null;
  getWorldElement: () => HTMLDivElement | null;
  zoomIn: () => void;
  zoomOut: () => void;
  resetZoom: () => void;
  fitBoard: () => void;
}

interface BoardViewportProps {
  ref?: Ref<BoardViewportHandle>;
  onViewportChange: (vp: ViewportState) => void;
}

export function BoardViewport({ ref, onViewportChange }: BoardViewportProps) {
  const items = useBoardStore((s) => s.items);
  const selectedId = useBoardStore((s) => s.selectedId);
  const editingId = useBoardStore((s) => s.editingId);
  const backgroundStyle = useBoardStore((s) => s.backgroundStyle);
  const activeTool = useBoardStore((s) => s.activeTool);
  const drawSettings = useBoardStore((s) => s.drawSettings);
  const boardId = useBoardStore((s) => s.boardId);
  const authLoading = useBoardStore((s) => s.authLoading);
  const isGuestPreview = useBoardStore((s) => s.isGuestPreview);
  const presence = useBoardStore((s) => s.presence);
  const selfClientId = useBoardStore((s) => s.selfClientId);

  const setSelectedId = useBoardStore((s) => s.setSelectedId);
  const setEditingId = useBoardStore((s) => s.setEditingId);
  const setActiveTool = useBoardStore((s) => s.setActiveTool);
  const addItem = useBoardStore((s) => s.addItem);
  const deleteItem = useBoardStore((s) => s.deleteItem);
  const duplicateItem = useBoardStore((s) => s.duplicateItem);
  const reorderItem = useBoardStore((s) => s.reorderItem);
  const commitItemUpdate = useBoardStore((s) => s.commitItemUpdate);
  const undo = useBoardStore((s) => s.undo);
  const redo = useBoardStore((s) => s.redo);
  const broadcastCursor = useBoardStore((s) => s.broadcastCursor);
  const showToast = useBoardStore((s) => s.showToast);

  const containerRef = useRef<HTMLDivElement>(null);
  const worldRef = useRef<HTMLDivElement>(null);
  const fittedBoardRef = useRef<string | null>(null);

  const [viewport, setViewport] = useState<ViewportState>({ x: 0, y: 0, zoom: 1 });
  const viewportRef = useRef(viewport);
  viewportRef.current = viewport;

  const [isDragOver, setIsDragOver] = useState(false);
  const [drawPoints, setDrawPoints] = useState<Array<[number, number]> | null>(null);
  const spaceDownRef = useRef(false);

  // Active touch pointers for two-finger pinch zoom
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchStateRef = useRef<{
    dist: number;
    midX: number;
    midY: number;
    startViewport: ViewportState;
  } | null>(null);

  const updateViewport = useCallback(
    (next: ViewportState) => {
      viewportRef.current = next;
      setViewport(next);
      onViewportChange(next);
    },
    [onViewportChange],
  );

  const fitBoard = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    const activeItems = useBoardStore.getState().items.filter((i) => !i.deletedAt);
    const bounds = computeContentBounds(activeItems, 68);
    const isNarrow = el.clientWidth < 768;
    const insets = isNarrow
      ? { top: 108, right: 16, bottom: 92, left: 16 }
      : { top: 68, right: 56, bottom: 76, left: 88 };
    updateViewport(fitBoundsToViewport(bounds, el.clientWidth, el.clientHeight, insets));
  }, [updateViewport]);

  // Fit automatically only when switching to a board that already has items
  // (wait for authLoading to finish so initial sample board always auto-fits,
  // and avoid jumping the camera when creating the first item on a blank board)
  useEffect(() => {
    if (authLoading) return;
    const key = isGuestPreview ? 'guest' : boardId;
    if (!key || fittedBoardRef.current === key) return;
    fittedBoardRef.current = key;
    if (items.length > 0) {
      fitBoard();
    } else {
      updateViewport({ x: 0, y: 0, zoom: 1 });
    }
  }, [authLoading, boardId, isGuestPreview, items.length, fitBoard, updateViewport]);

  const zoomAtCenter = useCallback(
    (factor: number) => {
      const el = containerRef.current;
      if (!el) return;
      updateViewport(
        zoomAroundPoint(viewportRef.current, el.clientWidth / 2, el.clientHeight / 2, viewportRef.current.zoom * factor),
      );
    },
    [updateViewport],
  );

  useImperativeHandle(ref, () => ({
    getViewportCenter: () => {
      const el = containerRef.current;
      if (!el) return { x: 500, y: 360 };
      return screenToWorld(el.clientWidth / 2, el.clientHeight / 2, viewportRef.current);
    },
    getViewportElement: () => containerRef.current,
    getWorldElement: () => worldRef.current,
    zoomIn: () => zoomAtCenter(1.2),
    zoomOut: () => zoomAtCenter(1 / 1.2),
    resetZoom: () => {
      const el = containerRef.current;
      if (!el) return;
      updateViewport(zoomAroundPoint(viewportRef.current, el.clientWidth / 2, el.clientHeight / 2, 1));
    },
    fitBoard,
  }));

  // Wheel & trackpad pinch zoom listener (passive: false)
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      if (e.ctrlKey || e.metaKey) {
        const factor = Math.exp(-e.deltaY * 0.008);
        updateViewport(zoomAroundPoint(viewportRef.current, sx, sy, viewportRef.current.zoom * factor));
      } else {
        updateViewport({
          ...viewportRef.current,
          x: viewportRef.current.x - e.deltaX,
          y: viewportRef.current.y - e.deltaY,
        });
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [updateViewport]);

  // Keep focused inline editor above mobile soft keyboard via visualViewport
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv || !editingId) return;
    const onVvResize = () => {
      const active = document.querySelector<HTMLElement>(`[data-board-item="${editingId}"]`);
      if (!active) return;
      const rect = active.getBoundingClientRect();
      if (rect.bottom > vv.height - 24) {
        const shift = rect.bottom - (vv.height - 48);
        updateViewport({ ...viewportRef.current, y: viewportRef.current.y - shift });
      }
    };
    vv.addEventListener('resize', onVvResize);
    return () => vv.removeEventListener('resize', onVvResize);
  }, [editingId, updateViewport]);

  // Global keyboard shortcuts
  useEffect(() => {
    const isTypingTarget = (target: EventTarget | null) => {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName.toLowerCase();
      return tag === 'input' || tag === 'textarea' || tag === 'select' || target.isContentEditable;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !isTypingTarget(e.target)) {
        spaceDownRef.current = true;
      }

      if (isTypingTarget(e.target)) return;

      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        undo();
        return;
      }
      if ((mod && e.key.toLowerCase() === 'z' && e.shiftKey) || (mod && e.key.toLowerCase() === 'y')) {
        e.preventDefault();
        redo();
        return;
      }
      if (mod && (e.key === '=' || e.key === '+')) {
        e.preventDefault();
        zoomAtCenter(1.2);
        return;
      }
      if (mod && e.key === '-') {
        e.preventDefault();
        zoomAtCenter(1 / 1.2);
        return;
      }
      if (mod && e.key === '0') {
        e.preventDefault();
        fitBoard();
        return;
      }
      if (e.key === 'Escape') {
        if (activeTool === 'draw') setActiveTool('select');
        setEditingId(null);
        setSelectedId(null);
        return;
      }
      if (!selectedId) return;

      if (e.key === 'Enter' && selectedId) {
        const target = useBoardStore.getState().items.find((i) => i.id === selectedId);
        if (
          target &&
          (target.type === 'note' ||
            target.type === 'text' ||
            target.type === 'title_cutout' ||
            (target.type === 'image' && target.props.frameStyle === 'polaroid'))
        ) {
          e.preventDefault();
          setEditingId(selectedId);
          return;
        }
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        deleteItem(selectedId);
        return;
      }
      if (mod && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        duplicateItem(selectedId);
        return;
      }
      if (e.key === '[') {
        e.preventDefault();
        reorderItem(selectedId, 'backward');
        return;
      }
      if (e.key === ']') {
        e.preventDefault();
        reorderItem(selectedId, 'forward');
        return;
      }

      const step = e.shiftKey ? 10 : 2;
      const target = useBoardStore.getState().items.find((i) => i.id === selectedId);
      if (!target) return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        commitItemUpdate(target.id, { x: target.x }, { x: target.x - step }, true);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        commitItemUpdate(target.id, { x: target.x }, { x: target.x + step }, true);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        commitItemUpdate(target.id, { y: target.y }, { y: target.y - step }, true);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        commitItemUpdate(target.id, { y: target.y }, { y: target.y + step }, true);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') spaceDownRef.current = false;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [
    activeTool,
    selectedId,
    undo,
    redo,
    zoomAtCenter,
    fitBoard,
    setActiveTool,
    setEditingId,
    setSelectedId,
    deleteItem,
    duplicateItem,
    reorderItem,
    commitItemUpdate,
  ]);

  const handleFileUpload = useCallback(
    async (file: File, dropPoint?: { x: number; y: number }) => {
      if (!file.type.startsWith('image/') || file.type === 'image/svg+xml') {
        showToast('Please upload a JPG, PNG, WebP, or GIF image.', 'error');
        return;
      }

      const center = dropPoint ?? { x: 520, y: 360 };
      try {
        if (isGuestPreview || !boardId) {
          const dataUrl = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result));
            reader.onerror = () => reject(new Error('read error'));
            reader.readAsDataURL(file);
          });
          const dims = await new Promise<{ w: number; h: number }>((resolve) => {
            const img = new Image();
            img.onload = () => resolve({ w: img.naturalWidth || 900, h: img.naturalHeight || 900 });
            img.onerror = () => resolve({ w: 900, h: 900 });
            img.src = dataUrl;
          });
          const width = 240;
          const height = Math.round((width * dims.h) / Math.max(1, dims.w));
          addItem(
            'image',
            {
              src: dataUrl,
              frameStyle: 'print',
              caption: '',
              captionFont: 'hand',
              tape: 'top',
              tapeColor: 'cream',
              alt: file.name,
              naturalWidth: dims.w,
              naturalHeight: dims.h,
            },
            { x: center.x - width / 2, y: center.y - height / 2, width, height, rotation: -1.5 },
          );
          return;
        }

        const uploaded = await api.uploadAsset(boardId, file);
        const width = 240;
        const height = Math.round((width * uploaded.height) / Math.max(1, uploaded.width));
        addItem(
          'image',
          {
            src: uploaded.url,
            assetId: uploaded.id,
            frameStyle: 'print',
            caption: '',
            captionFont: 'hand',
            tape: 'top',
            tapeColor: 'cream',
            alt: file.name,
            naturalWidth: uploaded.width,
            naturalHeight: uploaded.height,
          },
          { x: center.x - width / 2, y: center.y - height / 2, width, height, rotation: -1.5 },
        );
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Upload failed.', 'error');
      }
    },
    [addItem, boardId, isGuestPreview, showToast],
  );

  // Paste image directly from clipboard
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const files = Array.from(e.clipboardData?.files ?? []);
      const imgFile = files.find((f) => f.type.startsWith('image/'));
      if (!imgFile) return;
      const el = containerRef.current;
      const center = el
        ? screenToWorld(el.clientWidth / 2, el.clientHeight / 2, viewportRef.current)
        : { x: 520, y: 360 };
      void handleFileUpload(imgFile, center);
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [handleFileUpload]);

  // Canvas pointer handling (pan, two-finger pinch, and freeform doodle drawing)
  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;

    pointersRef.current.set(e.pointerId, { x: sx, y: sy });

    // Two-finger pinch gesture on touch screens
    if (pointersRef.current.size === 2) {
      const pts = Array.from(pointersRef.current.values());
      pinchStateRef.current = {
        dist: Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1,
        midX: (pts[0].x + pts[1].x) / 2,
        midY: (pts[0].y + pts[1].y) / 2,
        startViewport: { ...viewportRef.current },
      };
      return;
    }

    // Freeform doodle drawing mode
    if (activeTool === 'draw' && e.button === 0) {
      el.setPointerCapture(e.pointerId);
      const wp = screenToWorld(sx, sy, viewportRef.current);
      setDrawPoints([[wp.x, wp.y]]);
      return;
    }

    // Single-pointer empty-canvas pan (or Space+drag)
    if (e.target === e.currentTarget || e.target === worldRef.current || spaceDownRef.current || e.button === 1) {
      setSelectedId(null);
      setEditingId(null);
      const startX = e.clientX;
      const startY = e.clientY;
      const startVp = { ...viewportRef.current };
      el.setPointerCapture(e.pointerId);

      const onMove = (ev: PointerEvent) => {
        if (pointersRef.current.size >= 2) return;
        updateViewport({
          ...startVp,
          x: startVp.x + (ev.clientX - startX),
          y: startVp.y + (ev.clientY - startY),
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
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    }
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;

    // Broadcast live world-space cursor to collaborators
    const wp = screenToWorld(sx, sy, viewportRef.current);
    broadcastCursor(wp.x, wp.y);

    if (pointersRef.current.has(e.pointerId)) {
      pointersRef.current.set(e.pointerId, { x: sx, y: sy });
    }

    // Pinch zoom + simultaneous two-finger pan
    if (pointersRef.current.size === 2 && pinchStateRef.current) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1;
      const midX = (pts[0].x + pts[1].x) / 2;
      const midY = (pts[0].y + pts[1].y) / 2;
      const p = pinchStateRef.current;
      const scaleFactor = dist / p.dist;
      const zoomed = zoomAroundPoint(p.startViewport, p.midX, p.midY, p.startViewport.zoom * scaleFactor);
      updateViewport({
        zoom: zoomed.zoom,
        x: zoomed.x + (midX - p.midX),
        y: zoomed.y + (midY - p.midY),
      });
      return;
    }

    if (activeTool === 'draw' && drawPoints) {
      setDrawPoints((prev) => {
        if (!prev) return null;
        const last = prev[prev.length - 1];
        if (last && Math.hypot(wp.x - last[0], wp.y - last[1]) < 3) return prev;
        if (prev.length >= 600) return prev;
        return [...prev, [wp.x, wp.y]];
      });
    }
  };

  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) {
      pinchStateRef.current = null;
    }

    if (activeTool === 'draw' && drawPoints) {
      if (drawPoints.length >= 2) {
        let minX = Infinity;
        let minY = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;
        for (const [px, py] of drawPoints) {
          if (px < minX) minX = px;
          if (py < minY) minY = py;
          if (px > maxX) maxX = px;
          if (py > maxY) maxY = py;
        }
        const pad = 10;
        const width = Math.max(36, maxX - minX + pad * 2);
        const height = Math.max(36, maxY - minY + pad * 2);
        const normalized: Array<[number, number]> = drawPoints.map(([px, py]) => [
          Number((px - minX + pad).toFixed(1)),
          Number((py - minY + pad).toFixed(1)),
        ]);
        addItem(
          'doodle',
          {
            kind: 'freeform',
            points: normalized,
            strokeColor: drawSettings.strokeColor,
            strokeWidth: drawSettings.strokeWidth,
            seed: Math.floor(Math.random() * 10000),
          },
          { x: minX - pad, y: minY - pad, width, height, rotation: 0 },
        );
      }
      setDrawPoints(null);
    }
  };

  const activeCollabByItem = new Map(
    presence
      .filter((p) => p.clientId !== selfClientId && p.activeItemId)
      .map((p) => [p.activeItemId!, p]),
  );

  const gridSpacing = Math.max(12, 24 * viewport.zoom);

  return (
    <div
      ref={containerRef}
      role="application"
      aria-label="Vision board collage canvas"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onPointerLeave={() => broadcastCursor(null, null)}
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragOver(true);
      }}
      onDragLeave={() => setIsDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragOver(false);
        const file = Array.from(e.dataTransfer.files).find((f) => f.type.startsWith('image/'));
        if (!file || !containerRef.current) return;
        const rect = containerRef.current.getBoundingClientRect();
        const dropPt = screenToWorld(e.clientX - rect.left, e.clientY - rect.top, viewportRef.current);
        void handleFileUpload(file, dropPt);
      }}
      className="relative h-full w-full overflow-hidden select-none"
      style={{
        backgroundColor: 'var(--color-canvas)',
        backgroundImage:
          backgroundStyle === 'dotted'
            ? `radial-gradient(var(--color-dot-grid) ${Math.max(1, 1.35 * Math.min(viewport.zoom, 1.2)).toFixed(2)}px, transparent 1.35px)`
            : 'none',
        backgroundSize: `${gridSpacing}px ${gridSpacing}px`,
        backgroundPosition: `${viewport.x}px ${viewport.y}px`,
        cursor: activeTool === 'draw' ? 'crosshair' : 'default',
        touchAction: 'none',
      }}
    >
      {/* World space layer */}
      <div
        ref={worldRef}
        className="absolute top-0 left-0 origin-top-left"
        style={{
          transform: `translate3d(${viewport.x}px, ${viewport.y}px, 0) scale(${viewport.zoom})`,
          width: 0,
          height: 0,
        }}
      >
        {items.map((item) => (
          <BoardItemView
            key={item.id}
            item={item}
            isSelected={selectedId === item.id}
            isEditing={editingId === item.id}
            viewport={viewport}
            activeTool={activeTool}
            collaboratorActivity={activeCollabByItem.get(item.id) ?? null}
          />
        ))}

        {/* In-progress freeform doodle stroke */}
        {drawPoints && drawPoints.length >= 2 && (
          <svg
            data-export-ignore="true"
            className="pointer-events-none absolute top-0 left-0 overflow-visible"
            width={1}
            height={1}
          >
            <path
              d={drawPoints
                .map(([x, y], i) => `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`)
                .join(' ')}
              fill="none"
              stroke={drawSettings.strokeColor}
              strokeWidth={drawSettings.strokeWidth}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        )}
      </div>

      {/* Live remote collaborator cursors */}
      <RemoteCursors presence={presence} selfClientId={selfClientId} viewport={viewport} />

      {/* Drawing mode calm indicator pill */}
      {activeTool === 'draw' && (
        <div
          data-export-ignore="true"
          className="fixed top-16 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-semibold shadow-sm"
          style={{
            zIndex: 'var(--z-chrome)',
            backgroundColor: 'var(--color-ink)',
            color: 'var(--color-on-ink)',
          }}
        >
          <span>Draw freely on the board</span>
          <button
            type="button"
            onClick={() => setActiveTool('select')}
            className="rounded-full bg-white/20 px-2 py-0.5 text-[11px] hover:bg-white/30"
          >
            Done
          </button>
        </div>
      )}

      {/* Drag-and-drop overlay */}
      {isDragOver && (
        <div
          data-export-ignore="true"
          className="pointer-events-none fixed inset-4 flex items-center justify-center rounded-3xl"
          style={{
            zIndex: 'var(--z-toast)',
            backgroundColor: 'rgba(241, 210, 211, 0.25)',
            border: '2px dashed var(--color-selection)',
            color: 'var(--color-ink)',
          }}
        >
          <span
            className="rounded-full px-5 py-2 text-sm font-bold shadow-sm"
            style={{ backgroundColor: 'var(--color-paper)' }}
          >
            Drop image to pin onto your board
          </span>
        </div>
      )}
    </div>
  );
}
