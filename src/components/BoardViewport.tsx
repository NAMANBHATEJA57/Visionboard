import { useCallback, useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import {
  computeContentBounds,
  fitBoundsToViewport,
  screenToWorld,
  zoomAroundPoint,
  type ViewportState,
} from '@shared/geometry';
import { itemMatchesFilters } from '@shared/itemMeta';
import { getViewportForStop, type PresentationStop } from '@shared/presentation';
import type { BoardBackground } from '@shared/types';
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
  presentationStops: PresentationStop[];
}

interface MarqueeBox {
  startX: number;
  startY: number;
  curX: number;
  curY: number;
}

function getBackgroundCss(style: BoardBackground, zoom: number, vp: ViewportState) {
  const dotSpacing = Math.max(12, 24 * zoom);
  const gridSpacing = Math.max(16, 32 * zoom);
  const dotRadius = Math.max(1, 1.35 * Math.min(zoom, 1.2)).toFixed(2);
  switch (style) {
    case 'plain':
      return {
        backgroundColor: '#FBF8F3',
        backgroundImage: 'none',
        backgroundSize: 'auto',
        backgroundPosition: '0 0',
      };
    case 'grid':
      return {
        backgroundColor: '#FBF8F3',
        backgroundImage:
          'linear-gradient(to right, rgba(220,211,198,0.45) 1px, transparent 1px), linear-gradient(to bottom, rgba(220,211,198,0.45) 1px, transparent 1px)',
        backgroundSize: `${gridSpacing}px ${gridSpacing}px`,
        backgroundPosition: `${vp.x}px ${vp.y}px`,
      };
    case 'kraft':
      return {
        backgroundColor: '#EFE5D5',
        backgroundImage:
          'radial-gradient(rgba(116,106,98,0.12) 1px, transparent 1px)',
        backgroundSize: `${Math.max(10, 18 * zoom)}px ${Math.max(10, 18 * zoom)}px`,
        backgroundPosition: `${vp.x}px ${vp.y}px`,
      };
    case 'blush':
      return {
        backgroundColor: '#F9EFEF',
        backgroundImage: `radial-gradient(rgba(158,88,97,0.15) ${dotRadius}px, transparent ${dotRadius}px)`,
        backgroundSize: `${dotSpacing}px ${dotSpacing}px`,
        backgroundPosition: `${vp.x}px ${vp.y}px`,
      };
    case 'dotted':
    default:
      return {
        backgroundColor: 'var(--color-canvas)',
        backgroundImage: `radial-gradient(var(--color-dot-grid) ${dotRadius}px, transparent 1.35px)`,
        backgroundSize: `${dotSpacing}px ${dotSpacing}px`,
        backgroundPosition: `${vp.x}px ${vp.y}px`,
      };
  }
}

export function BoardViewport({ ref, onViewportChange, presentationStops }: BoardViewportProps) {
  const items = useBoardStore((s) => s.items);
  const previewVersion = useBoardStore((s) => s.previewVersion);
  const presentationMode = useBoardStore((s) => s.presentationMode);
  const presentationStopIndex = useBoardStore((s) => s.presentationStopIndex);
  const searchQuery = useBoardStore((s) => s.searchQuery);
  const filterType = useBoardStore((s) => s.filterType);
  const focusTarget = useBoardStore((s) => s.focusTarget);
  const highlightedItemId = useBoardStore((s) => s.highlightedItemId);
  const selectedId = useBoardStore((s) => s.selectedId);
  const selectedIds = useBoardStore((s) => s.selectedIds);
  const editingId = useBoardStore((s) => s.editingId);
  const snapGuides = useBoardStore((s) => s.snapGuides);
  const backgroundStyle = useBoardStore((s) => s.backgroundStyle);
  const activeTool = useBoardStore((s) => s.activeTool);
  const drawSettings = useBoardStore((s) => s.drawSettings);
  const boardId = useBoardStore((s) => s.boardId);
  const authLoading = useBoardStore((s) => s.authLoading);
  const isGuestPreview = useBoardStore((s) => s.isGuestPreview);
  const myRole = useBoardStore((s) => s.myRole);
  const presence = useBoardStore((s) => s.presence);
  const selfClientId = useBoardStore((s) => s.selfClientId);
  const followingClientId = useBoardStore((s) => s.followingClientId);
  const jumpTarget = useBoardStore((s) => s.jumpTarget);

  const setSelectedId = useBoardStore((s) => s.setSelectedId);
  const setSelectedIds = useBoardStore((s) => s.setSelectedIds);
  const setEditingId = useBoardStore((s) => s.setEditingId);
  const setActiveTool = useBoardStore((s) => s.setActiveTool);
  const setActivePanel = useBoardStore((s) => s.setActivePanel);
  const setFollowingClientId = useBoardStore((s) => s.setFollowingClientId);
  const addItem = useBoardStore((s) => s.addItem);
  const deleteItem = useBoardStore((s) => s.deleteItem);
  const deleteSelected = useBoardStore((s) => s.deleteSelected);
  const duplicateItem = useBoardStore((s) => s.duplicateItem);
  const duplicateSelected = useBoardStore((s) => s.duplicateSelected);
  const reorderItem = useBoardStore((s) => s.reorderItem);
  const commitItemUpdate = useBoardStore((s) => s.commitItemUpdate);
  const undo = useBoardStore((s) => s.undo);
  const redo = useBoardStore((s) => s.redo);
  const broadcastCursor = useBoardStore((s) => s.broadcastCursor);
  const showToast = useBoardStore((s) => s.showToast);

  const isReadOnly =
    presentationMode ||
    Boolean(previewVersion) ||
    (myRole === 'viewer' && !isGuestPreview);
  const renderItems = previewVersion ? previewVersion.items : items;
  const effectiveBackground = previewVersion
    ? previewVersion.version.backgroundStyle
    : backgroundStyle;
  const hasSearchFilter =
    !presentationMode &&
    !previewVersion &&
    (searchQuery.trim() !== '' || filterType !== 'all');

  const containerRef = useRef<HTMLDivElement>(null);
  const worldRef = useRef<HTMLDivElement>(null);
  const fittedBoardRef = useRef<string | null>(null);
  const hasManualCameraRef = useRef(false);

  const [viewport, setViewport] = useState<ViewportState>({ x: 0, y: 0, zoom: 1 });
  const viewportRef = useRef(viewport);
  viewportRef.current = viewport;

  const [isDragOver, setIsDragOver] = useState(false);
  const [drawPoints, setDrawPoints] = useState<Array<[number, number]> | null>(null);
  const [marquee, setMarquee] = useState<MarqueeBox | null>(null);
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

  const centerWorldPoint = useCallback(
    (wx: number, wy: number) => {
      const el = containerRef.current;
      if (!el) return;
      const z = viewportRef.current.zoom;
      updateViewport({
        zoom: z,
        x: el.clientWidth / 2 - wx * z,
        y: el.clientHeight / 2 - wy * z,
      });
    },
    [updateViewport],
  );

  const animRafRef = useRef<number | null>(null);

  const animateToViewport = useCallback(
    (target: ViewportState, durationMs = 360) => {
      if (animRafRef.current !== null) {
        window.cancelAnimationFrame(animRafRef.current);
        animRafRef.current = null;
      }
      const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      if (reduced || durationMs <= 0) {
        updateViewport(target);
        return;
      }
      const start = { ...viewportRef.current };
      const startTime = performance.now();
      const step = (now: number) => {
        const t = Math.min(1, (now - startTime) / durationMs);
        const eased = 1 - (1 - t) ** 3;
        updateViewport({
          x: start.x + (target.x - start.x) * eased,
          y: start.y + (target.y - start.y) * eased,
          zoom: start.zoom + (target.zoom - start.zoom) * eased,
        });
        if (t < 1) {
          animRafRef.current = window.requestAnimationFrame(step);
        } else {
          animRafRef.current = null;
        }
      };
      animRafRef.current = window.requestAnimationFrame(step);
    },
    [updateViewport],
  );

  // Smooth camera focus when user picks a result in Search or Layers
  useEffect(() => {
    if (!focusTarget) return;
    const el = containerRef.current;
    const item = useBoardStore.getState().items.find((i) => i.id === focusTarget.itemId);
    if (!el || !item) return;
    hasManualCameraRef.current = true;
    const bounds = computeContentBounds([item], 120);
    const targetVp = fitBoundsToViewport(bounds, el.clientWidth, el.clientHeight, {
      top: 96,
      right: el.clientWidth >= 1024 ? 320 : 28,
      bottom: el.clientWidth >= 1024 ? 96 : 220,
      left: el.clientWidth >= 1024 ? 92 : 28,
    });
    animateToViewport(targetVp, 320);
  }, [focusTarget, animateToViewport]);

  // Smooth camera glide between Presentation Mode stops
  useEffect(() => {
    if (!presentationMode) return;
    const el = containerRef.current;
    const stop = presentationStops[presentationStopIndex] ?? presentationStops[0];
    if (!el || !stop) return;
    animateToViewport(getViewportForStop(stop, el.clientWidth, el.clientHeight), 380);
  }, [presentationMode, presentationStopIndex, presentationStops, animateToViewport]);

  // Jump to collaborator's spot when avatar is clicked
  useEffect(() => {
    if (!jumpTarget) return;
    centerWorldPoint(jumpTarget.x, jumpTarget.y);
  }, [jumpTarget, centerWorldPoint]);

  // Smoothly follow collaborator cursor updates while following mode is active
  const followedPerson = followingClientId
    ? presence.find((p) => p.clientId === followingClientId) ?? null
    : null;
  useEffect(() => {
    if (!followedPerson?.cursor) return;
    centerWorldPoint(followedPerson.cursor.x, followedPerson.cursor.y);
  }, [followedPerson?.cursor?.x, followedPerson?.cursor?.y, followedPerson?.clientId, centerWorldPoint]);

  // Stop following if the collaborator disconnects
  useEffect(() => {
    if (followingClientId && !presence.some((p) => p.clientId === followingClientId)) {
      setFollowingClientId(null);
    }
  }, [followingClientId, presence, setFollowingClientId]);

  const fitBoard = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    const activeItems = useBoardStore.getState().items.filter((i) => !i.deletedAt);
    const bounds = computeContentBounds(activeItems, 68);
    // Match the < 1024px (lg:) breakpoint so phones & portrait iPads leave room for bottom dock + status strip
    const isCompact = el.clientWidth < 1024;
    const insets = isCompact
      ? { top: 118, right: 16, bottom: 96, left: 16 }
      : { top: 72, right: 56, bottom: 80, left: 88 };
    updateViewport(fitBoundsToViewport(bounds, el.clientWidth, el.clientHeight, insets));
  }, [updateViewport]);

  // Fit automatically when switching to a board that already has items
  useEffect(() => {
    if (authLoading) return;
    const key = isGuestPreview ? 'guest' : boardId;
    if (!key || fittedBoardRef.current === key) return;
    fittedBoardRef.current = key;
    hasManualCameraRef.current = false;
    if (items.length > 0) {
      fitBoard();
    } else {
      updateViewport({ x: 0, y: 0, zoom: 1 });
    }
  }, [authLoading, boardId, isGuestPreview, items.length, fitBoard, updateViewport]);

  // Re-fit smoothly on iPad/phone orientation change or window resize until user manually pans/zooms
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    let timer: number | null = null;
    const ro = new ResizeObserver(() => {
      if (hasManualCameraRef.current) return;
      if (useBoardStore.getState().items.length === 0) return;
      if (timer !== null) window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (!hasManualCameraRef.current) fitBoard();
      }, 80);
    });
    ro.observe(el);
    return () => {
      if (timer !== null) window.clearTimeout(timer);
      ro.disconnect();
    };
  }, [fitBoard]);

  const zoomAtCenter = useCallback(
    (factor: number) => {
      const el = containerRef.current;
      if (!el) return;
      hasManualCameraRef.current = true;
      setFollowingClientId(null);
      updateViewport(
        zoomAroundPoint(viewportRef.current, el.clientWidth / 2, el.clientHeight / 2, viewportRef.current.zoom * factor),
      );
    },
    [updateViewport, setFollowingClientId],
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
      setFollowingClientId(null);
      updateViewport(zoomAroundPoint(viewportRef.current, el.clientWidth / 2, el.clientHeight / 2, 1));
    },
    fitBoard: () => {
      hasManualCameraRef.current = false;
      setFollowingClientId(null);
      fitBoard();
    },
  }));

  // Wheel & trackpad pinch zoom listener (passive: false)
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      hasManualCameraRef.current = true;
      if (useBoardStore.getState().followingClientId) {
        setFollowingClientId(null);
      }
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
  }, [updateViewport, setFollowingClientId]);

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
        setFollowingClientId(null);
        fitBoard();
        return;
      }
      if (e.key === 'Escape') {
        if (activeTool === 'draw') setActiveTool('select');
        setEditingId(null);
        setSelectedId(null);
        setFollowingClientId(null);
        return;
      }

      if (mod && e.key.toLowerCase() === 'f') {
        if (!presentationMode) {
          e.preventDefault();
          setActivePanel('layers');
          window.dispatchEvent(new Event('vb:focus-layer-search'));
        }
        return;
      }
      if (isReadOnly) return;

      if (mod && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        const allIds = useBoardStore
          .getState()
          .items.filter((i) => !i.deletedAt && !i.props.hidden && !i.props.locked)
          .map((i) => i.id);
        setSelectedIds(allIds);
        return;
      }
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

      const currentSelectedIds = useBoardStore.getState().selectedIds;
      if (currentSelectedIds.length > 1) {
        if (e.key === 'Delete' || e.key === 'Backspace') {
          e.preventDefault();
          deleteSelected();
          return;
        }
        if (mod && e.key.toLowerCase() === 'd') {
          e.preventDefault();
          duplicateSelected();
          return;
        }
        const step = e.shiftKey ? 10 : 2;
        const delta =
          e.key === 'ArrowLeft'
            ? { dx: -step, dy: 0 }
            : e.key === 'ArrowRight'
              ? { dx: step, dy: 0 }
              : e.key === 'ArrowUp'
                ? { dx: 0, dy: -step }
                : e.key === 'ArrowDown'
                  ? { dx: 0, dy: step }
                  : null;
        if (delta) {
          e.preventDefault();
          const targets = useBoardStore.getState().items.filter((i) => currentSelectedIds.includes(i.id));
          for (const t of targets) {
            commitItemUpdate(t.id, { x: t.x, y: t.y }, { x: t.x + delta.dx, y: t.y + delta.dy }, true);
          }
        }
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
            target.type === 'stamp' ||
            (target.type === 'image' && target.props.frameStyle === 'polaroid'))
        ) {
          e.preventDefault();
          setEditingId(selectedId);
          return;
        }
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        const target = useBoardStore.getState().items.find((i) => i.id === selectedId);
        if (target?.props.locked) return;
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
      if (!target || target.props.locked) return;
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
    isReadOnly,
    activeTool,
    selectedId,
    undo,
    redo,
    zoomAtCenter,
    fitBoard,
    setActiveTool,
    setEditingId,
    setSelectedId,
    setSelectedIds,
    setFollowingClientId,
    deleteItem,
    deleteSelected,
    duplicateItem,
    duplicateSelected,
    reorderItem,
    commitItemUpdate,
  ]);

  const handleFileUpload = useCallback(
    async (file: File, dropPoint?: { x: number; y: number }) => {
      if (isReadOnly) {
        showToast('This board is view-only.', 'info');
        return;
      }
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
    [addItem, boardId, isGuestPreview, isReadOnly, showToast],
  );

  // Paste image directly from clipboard
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      if (isReadOnly) return;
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
  }, [handleFileUpload, isReadOnly]);

  // Canvas pointer handling (pan, two-finger pinch, Shift+drag marquee, freeform doodle draw)
  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;

    pointersRef.current.set(e.pointerId, { x: sx, y: sy });

    // Blur any active inline piece editor BEFORE pointer capture or clearing editingId so its onBlur commits the draft
    const flushActiveEditor = () => {
      const activeEl = document.activeElement;
      if (
        useBoardStore.getState().editingId &&
        (activeEl instanceof HTMLTextAreaElement || activeEl instanceof HTMLInputElement) &&
        activeEl.closest('[data-board-item]')
      ) {
        activeEl.blur();
      }
    };

    // Two-finger pinch gesture on touch screens
    if (pointersRef.current.size === 2) {
      flushActiveEditor();
      setFollowingClientId(null);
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
    if (!isReadOnly && activeTool === 'draw' && e.button === 0) {
      flushActiveEditor();
      el.setPointerCapture(e.pointerId);
      const wp = screenToWorld(sx, sy, viewportRef.current);
      setDrawPoints([[wp.x, wp.y]]);
      return;
    }

    const onEmptyCanvas =
      e.target === e.currentTarget || e.target === worldRef.current;

    // Shift+drag marquee multi-select on empty canvas
    if (!isReadOnly && onEmptyCanvas && e.shiftKey && e.button === 0) {
      flushActiveEditor();
      el.setPointerCapture(e.pointerId);
      const startWp = screenToWorld(sx, sy, viewportRef.current);
      const box: MarqueeBox = { startX: startWp.x, startY: startWp.y, curX: startWp.x, curY: startWp.y };
      setMarquee(box);

      const onMove = (ev: PointerEvent) => {
        const curRect = el.getBoundingClientRect();
        const curWp = screenToWorld(ev.clientX - curRect.left, ev.clientY - curRect.top, viewportRef.current);
        setMarquee((prev) => (prev ? { ...prev, curX: curWp.x, curY: curWp.y } : null));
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
        const curRect = el.getBoundingClientRect();
        const endWp = screenToWorld(ev.clientX - curRect.left, ev.clientY - curRect.top, viewportRef.current);
        const minX = Math.min(startWp.x, endWp.x);
        const maxX = Math.max(startWp.x, endWp.x);
        const minY = Math.min(startWp.y, endWp.y);
        const maxY = Math.max(startWp.y, endWp.y);
        if (maxX - minX > 4 || maxY - minY > 4) {
          const matched = useBoardStore
            .getState()
            .items.filter(
              (item) =>
                !item.deletedAt &&
                !item.props.hidden &&
                !item.props.locked &&
                item.x + item.width >= minX &&
                item.x <= maxX &&
                item.y + item.height >= minY &&
                item.y <= maxY,
            )
            .map((i) => i.id);
          setSelectedIds(matched);
        }
        setMarquee(null);
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
      return;
    }

    // Single-pointer empty-canvas pan (or Space+drag / middle click)
    if (onEmptyCanvas || spaceDownRef.current || e.button === 1) {
      flushActiveEditor();
      setSelectedId(null);
      setEditingId(null);
      const startX = e.clientX;
      const startY = e.clientY;
      const startVp = { ...viewportRef.current };
      el.setPointerCapture(e.pointerId);

      const onMove = (ev: PointerEvent) => {
        if (pointersRef.current.size >= 2) return;
        const dx = ev.clientX - startX;
        const dy = ev.clientY - startY;
        if (Math.hypot(dx, dy) > 3) {
          hasManualCameraRef.current = true;
          if (useBoardStore.getState().followingClientId) {
            setFollowingClientId(null);
          }
        }
        updateViewport({
          ...startVp,
          x: startVp.x + dx,
          y: startVp.y + dy,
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
      hasManualCameraRef.current = true;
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

    if (!isReadOnly && activeTool === 'draw' && drawPoints) {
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

    if (!isReadOnly && activeTool === 'draw' && drawPoints) {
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

  const bgCss = getBackgroundCss(effectiveBackground, viewport.zoom, viewport);
  const showHandles = selectedIds.length <= 1;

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
        if (isReadOnly) return;
        e.preventDefault();
        setIsDragOver(true);
      }}
      onDragLeave={() => setIsDragOver(false)}
      onDrop={(e) => {
        if (isReadOnly) return;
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
        ...bgCss,
        cursor: !isReadOnly && activeTool === 'draw' ? 'crosshair' : 'default',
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
        {renderItems
          .filter((item) => !item.deletedAt && !item.props.hidden)
          .map((item) => {
            const dimmed =
              hasSearchFilter &&
              !itemMatchesFilters(item, searchQuery, filterType, []);
            return (
              <BoardItemView
                key={item.id}
                item={item}
                isSelected={!presentationMode && !previewVersion && selectedIds.includes(item.id)}
                isEditing={!presentationMode && !previewVersion && editingId === item.id}
                isReadOnly={isReadOnly}
                isDimmed={dimmed}
                isHighlighted={!presentationMode && highlightedItemId === item.id}
                showHandles={showHandles}
                viewport={viewport}
                activeTool={isReadOnly ? 'select' : activeTool}
                collaboratorActivity={
                  presentationMode || previewVersion ? null : (activeCollabByItem.get(item.id) ?? null)
                }
              />
            );
          })}

        {/* Magnetic alignment snap guides */}
        {snapGuides.x !== null && (
          <div
            data-export-ignore="true"
            className="pointer-events-none absolute"
            style={{
              left: `${snapGuides.x}px`,
              top: '-4000px',
              width: '1px',
              height: '8000px',
              borderLeft: '1px dashed #9E5861',
              opacity: 0.72,
            }}
          />
        )}
        {snapGuides.y !== null && (
          <div
            data-export-ignore="true"
            className="pointer-events-none absolute"
            style={{
              top: `${snapGuides.y}px`,
              left: '-4000px',
              height: '1px',
              width: '8000px',
              borderTop: '1px dashed #9E5861',
              opacity: 0.72,
            }}
          />
        )}

        {/* Shift+drag marquee box selection */}
        {marquee && (
          <div
            data-export-ignore="true"
            className="pointer-events-none absolute"
            style={{
              left: `${Math.min(marquee.startX, marquee.curX)}px`,
              top: `${Math.min(marquee.startY, marquee.curY)}px`,
              width: `${Math.abs(marquee.curX - marquee.startX)}px`,
              height: `${Math.abs(marquee.curY - marquee.startY)}px`,
              backgroundColor: 'rgba(140, 98, 104, 0.12)',
              border: '1.5px dashed var(--color-selection)',
              borderRadius: '4px',
            }}
          />
        )}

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

      {/* Live remote collaborator cursors (hidden during presentation & snapshot preview) */}
      {!presentationMode && !previewVersion && (
        <RemoteCursors presence={presence} selfClientId={selfClientId} viewport={viewport} />
      )}

      {/* Drawing mode calm indicator pill */}
      {!isReadOnly && activeTool === 'draw' && (
        <div
          data-export-ignore="true"
          className="safe-top-bar fixed left-1/2 flex -translate-x-1/2 translate-y-[52px] items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-semibold shadow-sm lg:translate-y-0"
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
      {isDragOver && !isReadOnly && (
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
