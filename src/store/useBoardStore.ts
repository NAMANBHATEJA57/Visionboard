import { nanoid } from 'nanoid';
import { create } from 'zustand';
import { api, ApiError } from '@/lib/api';
import { UndoStack } from '@/lib/undoStack';
import { BoardWsClient, type WsConnectionState } from '@/lib/wsClient';
import { buildSampleItems, SAMPLE_BOARD_TITLE } from '@shared/sampleBoard';
import { BOARD_TEMPLATES, buildTemplateItems } from '@shared/templates';
import { computeBoardDiff, normalizeTags } from '@shared/itemMeta';
import type {
  BoardBackground,
  BoardItem,
  BoardMember,
  BoardRole,
  BoardSummary,
  BoardTemplateId,
  BoardVersionDetail,
  BoardVersionSummary,
  CollaboratorPresence,
  CreateItemInput,
  DoodleKind,
  ItemMetaProps,
  ItemPatch,
  ItemType,
  NoteColor,
  UserSummary,
  WsServerMessage,
} from '@shared/types';
import { generateKeyBetween, sortByZIndex } from '@shared/zIndex';

export type SaveStatus = 'saved' | 'saving' | 'offline' | 'error' | 'guest';
export type ActiveTool = 'select' | 'draw';
export type ActivePanel = 'none' | 'layers' | 'search' | 'history';

export interface DrawSettings {
  strokeColor: string;
  strokeWidth: number;
}

export interface EphemeralTransform {
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
}

interface ToastMessage {
  id: string;
  text: string;
  tone: 'info' | 'error' | 'success';
}

export interface SnapGuides {
  x: number | null;
  y: number | null;
}

interface BoardStoreState {
  // Auth & workspace
  authLoading: boolean;
  user: UserSummary | null;
  boards: BoardSummary[];
  boardId: string | null;
  boardTitle: string;
  backgroundStyle: BoardBackground;
  myRole: BoardRole;
  isGuestPreview: boolean;
  guestDirty: boolean;
  members: BoardMember[];

  // Items & selection
  items: BoardItem[];
  selectedId: string | null;
  selectedIds: string[];
  editingId: string | null;
  snapGuides: SnapGuides;

  // Tooling & modals
  activeTool: ActiveTool;
  drawSettings: DrawSettings;
  openPopover: 'none' | 'photo' | 'doodle' | 'boards' | 'account';
  activePanel: ActivePanel;
  shareOpen: boolean;
  exportOpen: boolean;
  templateModalOpen: boolean;
  templateModalMode: 'create' | 'apply';
  accountModalOpen: boolean;
  authModalOpen: boolean;
  authModalMode: 'login' | 'register';
  pendingInviteToken: string | null;
  revokedReason: string | null;

  // Search, filter & presentation
  searchQuery: string;
  filterType: ItemType | 'all';
  filterTags: string[];
  focusTarget: { itemId: string; seq: number } | null;
  highlightedItemId: string | null;
  presentationMode: boolean;
  presentationStopIndex: number;

  // Version history (lean, gzipped, max 15/board; guest mode kept in memory)
  versions: BoardVersionSummary[];
  versionsLoading: boolean;
  previewVersion: BoardVersionDetail | null;
  autoSnapshotsEnabled: boolean;

  // On-demand first-use tutorial & animated splash
  splashDone: boolean;
  welcomeModalOpen: boolean;
  tutorialOpen: boolean;
  tutorialStep: number;
  tutorialTipsOpen: boolean;
  guestTutorialDone: boolean;

  // History & persistence
  canUndo: boolean;
  canRedo: boolean;
  saveStatus: SaveStatus;
  wsState: WsConnectionState;

  // Live collab
  selfClientId: string | null;
  presence: CollaboratorPresence[];
  followingClientId: string | null;
  jumpTarget: { x: number; y: number; seq: number } | null;
  ephemeralTransforms: Record<string, EphemeralTransform>;

  // Notifications
  toast: ToastMessage | null;

  // Internal helpers
  bootstrap: () => Promise<void>;
  loadBoard: (boardId: string) => Promise<void>;
  createNewBoard: (title?: string, withSample?: boolean, templateId?: BoardTemplateId) => Promise<void>;
  duplicateCurrentBoard: () => Promise<void>;
  deleteBoardById: (boardId: string) => Promise<void>;
  renameBoard: (title: string) => void;
  setBackgroundStyle: (style: BoardBackground) => void;
  toggleBackgroundStyle: () => void;
  clearSamples: () => Promise<void>;

  // Auth actions
  openAuthModal: (mode?: 'login' | 'register') => void;
  closeAuthModal: () => void;
  updateUserLocal: (user: UserSummary) => void;
  handleAuthSuccess: (user: UserSummary, boards: BoardSummary[], preferredBoardId?: string) => Promise<void>;
  signOut: () => Promise<void>;
  dismissRevokedNotice: () => Promise<void>;
  tryAcceptInviteToken: (token: string) => Promise<void>;
  joinBoardByCode: (code: string) => Promise<{ ok: boolean; error?: string }>;

  // UI state setters
  setSelectedId: (id: string | null) => void;
  setSelectedIds: (ids: string[]) => void;
  toggleSelectItem: (id: string) => void;
  setEditingId: (id: string | null) => void;
  setSnapGuides: (guides: SnapGuides) => void;
  setActiveTool: (tool: ActiveTool) => void;
  setDrawSettings: (patch: Partial<DrawSettings>) => void;
  setOpenPopover: (popover: BoardStoreState['openPopover']) => void;
  setActivePanel: (panel: ActivePanel) => void;
  setShareOpen: (open: boolean) => void;
  setExportOpen: (open: boolean) => void;
  setTemplateModalOpen: (open: boolean) => void;
  openTemplateModal: (mode: 'create' | 'apply') => void;
  applyTemplateToCurrentBoard: (templateId: BoardTemplateId) => Promise<void>;
  setAccountModalOpen: (open: boolean) => void;

  // Search, filter, focus & presentation
  setSearchQuery: (q: string) => void;
  setFilterType: (t: ItemType | 'all') => void;
  toggleFilterTag: (tag: string) => void;
  clearSearchFilters: () => void;
  focusItem: (itemId: string) => void;
  setPresentationMode: (on: boolean) => void;
  setPresentationStopIndex: (idx: number) => void;

  // Version history
  loadVersions: () => Promise<void>;
  saveSnapshot: (label?: string) => Promise<void>;
  previewVersionById: (versionId: string) => Promise<void>;
  clearPreviewVersion: () => void;
  restoreVersionById: (versionId: string) => Promise<void>;
  deleteVersionById: (versionId: string) => Promise<void>;
  toggleAutoSnapshots: () => void;

  // Layers & item metadata
  setItemMeta: (itemId: string, patch: ItemMetaProps) => void;
  moveItemToVisualIndex: (itemId: string, visualIndex: number) => void;

  // Splash & tutorial actions
  setSplashDone: (done: boolean) => void;
  closeWelcomeAndComplete: () => void;
  triggerHowToUse: () => void;
  replayTutorial: () => void;
  setTutorialStep: (step: number) => void;
  finishTutorial: () => void;
  closeTutorialTips: () => void;
  setMembers: (members: BoardMember[]) => void;
  setFollowingClientId: (clientId: string | null) => void;
  jumpToCollaborator: (clientId: string) => void;
  showToast: (text: string, tone?: ToastMessage['tone']) => void;
  clearToast: () => void;

  // Board piece CRUD & history
  addItem: (
    type: BoardItem['type'],
    props: BoardItem['props'],
    rect: { x: number; y: number; width: number; height: number; rotation?: number },
  ) => BoardItem;
  updateItemLocal: (itemId: string, patch: ItemPatch) => void;
  commitItemUpdate: (
    itemId: string,
    before: ItemPatch,
    after: ItemPatch,
    recordUndo?: boolean,
  ) => void;
  deleteItem: (itemId: string) => void;
  deleteSelected: () => void;
  duplicateItem: (itemId: string) => void;
  duplicateSelected: () => void;
  alignSelected: (axis: 'left' | 'centerX' | 'top' | 'centerY') => void;
  reorderItem: (itemId: string, direction: 'forward' | 'backward' | 'front' | 'back') => void;
  undo: () => void;
  redo: () => void;
  getNextZIndex: () => string;

  // Real-time broadcasts
  broadcastCursor: (x: number | null, y: number | null) => void;
  broadcastActivity: (itemId: string | null, mode: 'dragging' | 'editing' | null) => void;
  broadcastEphemeralTransform: (itemId: string, t: EphemeralTransform) => void;
  addDoodlePreset: (kind: DoodleKind, center: { x: number; y: number }, color?: string) => BoardItem;
  addStampPreset: (
    spec: { kind: 'date' | 'done'; text: string; inkColor: string; shape: 'pill' | 'rect' | 'round' },
    center: { x: number; y: number },
  ) => BoardItem;
  getClaimableItems: () => CreateItemInput[];
  getNextNoteColor: () => NoteColor;
}

const NOTE_COLOR_CYCLE: NoteColor[] = ['blush', 'butter', 'sage', 'lavender', 'cream', 'mist'];
let noteCycleIdx = 0;

let wsClient: BoardWsClient | null = null;
const undoStack = new UndoStack();
let pendingAcks = new Set<string>();
let toastTimer: number | null = null;
let highlightTimer: number | null = null;
let autoSnapshotTimer: number | null = null;
let guestSnapshots: Array<{ summary: BoardVersionSummary; items: BoardItem[] }> = [];

function readAutoSnapshotsPref(): boolean {
  try {
    return window.localStorage.getItem('vb_auto_snapshots') === '1';
  } catch {
    return false;
  }
}

function readGuestTutorialDone(): boolean {
  try {
    return window.localStorage.getItem('vb_tutorial_completed') === '1';
  } catch {
    return false;
  }
}

function buildGuestSnapshot(
  title: string,
  backgroundStyle: BoardBackground,
  items: BoardItem[],
  reason: BoardVersionSummary['reason'],
  label: string,
): { summary: BoardVersionSummary; items: BoardItem[] } {
  const cloned = structuredClone(items.filter((i) => !i.deletedAt));
  const summary: BoardVersionSummary = {
    id: nanoid(10),
    boardId: 'guest-board',
    seq: guestSnapshots.length + 1,
    label,
    reason,
    title,
    backgroundStyle,
    itemCount: cloned.length,
    byteSize: Math.round(JSON.stringify(cloned).length * 0.25),
    createdByName: 'You (sample)',
    createdByColor: '#9E5861',
    createdAt: Date.now(),
    previewItems: cloned.slice(0, 24).map((i) => ({
      x: i.x,
      y: i.y,
      width: i.width,
      height: i.height,
      rotation: i.rotation,
      type: i.type,
      fill: i.type === 'image' ? '#D4C7BA' : i.type === 'title_cutout' ? '#2E2A26' : '#F8EBB8',
    })),
  };
  guestSnapshots = [{ summary, items: cloned }, ...guestSnapshots].slice(0, 10);
  return guestSnapshots[0];
}

function disconnectWs(): void {
  if (wsClient) {
    wsClient.close();
    wsClient = null;
  }
}

function getGuestSampleBoard(): BoardItem[] {
  return buildSampleItems('guest-board', 'guest');
}

export const useBoardStore = create<BoardStoreState>((set, get) => {
  const applyLocalPatch = (items: BoardItem[], itemId: string, patch: ItemPatch): BoardItem[] => {
    const next = items.map((item) => {
      if (item.id !== itemId) return item;
      const mergedProps = patch.props
        ? ({ ...item.props, ...patch.props } as BoardItem['props'])
        : item.props;
      return {
        ...item,
        x: patch.x ?? item.x,
        y: patch.y ?? item.y,
        width: patch.width ?? item.width,
        height: patch.height ?? item.height,
        rotation: patch.rotation ?? item.rotation,
        zIndex: patch.zIndex ?? item.zIndex,
        deletedAt: patch.deletedAt !== undefined ? patch.deletedAt : item.deletedAt,
        props: mergedProps,
        updatedAt: Date.now(),
      } as BoardItem;
    });
    return sortByZIndex(next);
  };

  const clearAck = (reqId?: string) => {
    if (reqId) pendingAcks.delete(reqId);
    if (pendingAcks.size === 0 && !get().isGuestPreview) {
      set({ saveStatus: 'saved' });
    }
  };

  const handleWsMessage = (msg: WsServerMessage) => {
    switch (msg.type) {
      case 'hello': {
        set({
          selfClientId: msg.selfClientId,
          myRole: msg.myRole,
          presence: msg.presence,
          items: sortByZIndex(msg.items.filter((i) => !i.deletedAt)),
          boardTitle: msg.title,
          backgroundStyle: msg.backgroundStyle,
          saveStatus: 'saved',
        });
        return;
      }
      case 'role_changed': {
        set({
          myRole: msg.role,
          selectedId: msg.role === 'viewer' ? null : get().selectedId,
          selectedIds: msg.role === 'viewer' ? [] : get().selectedIds,
          editingId: msg.role === 'viewer' ? null : get().editingId,
          activeTool: msg.role === 'viewer' ? 'select' : get().activeTool,
        });
        get().showToast(
          msg.role === 'viewer'
            ? 'Your access changed to view-only.'
            : 'You can now edit this board!',
          'info',
        );
        return;
      }
      case 'presence': {
        set({ presence: msg.presence });
        return;
      }
      case 'cursor': {
        set((state) => {
          const exists = state.presence.some((p) => p.clientId === msg.clientId);
          if (!exists) return state;
          return {
            presence: state.presence.map((p) =>
              p.clientId === msg.clientId
                ? {
                    ...p,
                    cursor: msg.x === null || msg.y === null ? null : { x: msg.x, y: msg.y },
                    lastSeen: Date.now(),
                  }
                : p,
            ),
          };
        });
        return;
      }
      case 'activity': {
        set((state) => ({
          presence: state.presence.map((p) =>
            p.clientId === msg.clientId
              ? { ...p, activeItemId: msg.itemId, activeMode: msg.mode, lastSeen: Date.now() }
              : p,
          ),
        }));
        return;
      }
      case 'ephemeral_transform': {
        set((state) => ({
          ephemeralTransforms: {
            ...state.ephemeralTransforms,
            [msg.itemId]: {
              x: msg.x,
              y: msg.y,
              width: msg.width,
              height: msg.height,
              rotation: msg.rotation,
            },
          },
        }));
        return;
      }
      case 'item_created': {
        set((state) => {
          const others = state.items.filter((i) => i.id !== msg.item.id);
          return {
            items: sortByZIndex([...others, msg.item]),
          };
        });
        if (msg.reqId) clearAck(msg.reqId);
        return;
      }
      case 'item_updated': {
        set((state) => {
          const nextEphemeral = { ...state.ephemeralTransforms };
          delete nextEphemeral[msg.item.id];
          if (msg.item.deletedAt) {
            const nextIds = state.selectedIds.filter((id) => id !== msg.item.id);
            return {
              items: state.items.filter((i) => i.id !== msg.item.id),
              selectedId: state.selectedId === msg.item.id ? (nextIds.length === 1 ? nextIds[0] : null) : state.selectedId,
              selectedIds: nextIds,
              ephemeralTransforms: nextEphemeral,
            };
          }
          const exists = state.items.some((i) => i.id === msg.item.id);
          const nextItems = exists
            ? state.items.map((i) => (i.id === msg.item.id ? msg.item : i))
            : [...state.items, msg.item];
          return {
            items: sortByZIndex(nextItems),
            ephemeralTransforms: nextEphemeral,
          };
        });
        if (msg.reqId) clearAck(msg.reqId);
        return;
      }
      case 'item_deleted': {
        set((state) => {
          const nextEphemeral = { ...state.ephemeralTransforms };
          delete nextEphemeral[msg.itemId];
          const nextIds = state.selectedIds.filter((id) => id !== msg.itemId);
          return {
            items: state.items.filter((i) => i.id !== msg.itemId),
            selectedId: state.selectedId === msg.itemId ? (nextIds.length === 1 ? nextIds[0] : null) : state.selectedId,
            selectedIds: nextIds,
            editingId: state.editingId === msg.itemId ? null : state.editingId,
            ephemeralTransforms: nextEphemeral,
          };
        });
        if (msg.reqId) clearAck(msg.reqId);
        return;
      }
      case 'board_meta': {
        set((state) => ({
          boardTitle: msg.title,
          backgroundStyle: msg.backgroundStyle,
          boards: state.boards.map((b) =>
            b.id === state.boardId
              ? { ...b, title: msg.title, backgroundStyle: msg.backgroundStyle }
              : b,
          ),
        }));
        if (msg.reqId) clearAck(msg.reqId);
        return;
      }
      case 'samples_cleared': {
        const deletedSet = new Set(msg.deletedIds);
        set((state) => ({
          items: state.items.filter((i) => !deletedSet.has(i.id)),
          selectedId: state.selectedId && deletedSet.has(state.selectedId) ? null : state.selectedId,
          selectedIds: state.selectedIds.filter((id) => !deletedSet.has(id)),
        }));
        return;
      }
      case 'board_restored': {
        undoStack.clear();
        set((state) => ({
          boardTitle: msg.title,
          backgroundStyle: msg.backgroundStyle,
          items: sortByZIndex(msg.items.filter((i) => !i.deletedAt)),
          selectedId: null,
          selectedIds: [],
          editingId: null,
          previewVersion: null,
          canUndo: false,
          canRedo: false,
          saveStatus: 'saved',
          boards: state.boards.map((b) =>
            b.id === state.boardId
              ? { ...b, title: msg.title, backgroundStyle: msg.backgroundStyle }
              : b,
          ),
        }));
        get().showToast(
          msg.reason === 'template' ? 'Starter layout applied' : 'Board restored to earlier version',
          'info',
        );
        return;
      }
      case 'ack': {
        clearAck(msg.reqId);
        return;
      }
      case 'error': {
        if (msg.reqId) pendingAcks.delete(msg.reqId);
        set({ saveStatus: 'error' });
        get().showToast(msg.message, 'error');
        return;
      }
      case 'revoked': {
        disconnectWs();
        set({
          revokedReason: msg.reason,
          shareOpen: false,
          openPopover: 'none',
          presence: [],
          ephemeralTransforms: {},
        });
        return;
      }
      case 'pong':
        return;
    }
  };

  const connectBoardWs = (boardId: string) => {
    disconnectWs();
    pendingAcks.clear();
    wsClient = new BoardWsClient(boardId, handleWsMessage, (wsState) => {
      set({ wsState });
      if (wsState === 'closed' && !get().isGuestPreview && !get().revokedReason) {
        set({ saveStatus: 'offline' });
      }
    });
    wsClient.connect();
  };

  const execDeleteNoHistory = (itemId: string) => {
    const state = get();
    set({
      items: state.items.filter((i) => i.id !== itemId),
      selectedId: state.selectedId === itemId ? null : state.selectedId,
      editingId: state.editingId === itemId ? null : state.editingId,
      guestDirty: state.isGuestPreview ? true : state.guestDirty,
    });
    if (state.isGuestPreview || !state.boardId) return;

    const reqId = nanoid(8);
    if (wsClient?.send({ type: 'op_delete', reqId, itemId })) {
      pendingAcks.add(reqId);
      set({ saveStatus: 'saving' });
    } else {
      set({ saveStatus: 'saving' });
      void api
        .deleteItemRest(state.boardId, itemId)
        .then(() => set({ saveStatus: 'saved' }))
        .catch(() => set({ saveStatus: 'error' }));
    }
  };

  const execRestoreNoHistory = (item: BoardItem) => {
    const state = get();
    set({
      items: sortByZIndex([...state.items.filter((i) => i.id !== item.id), item]),
      selectedId: item.id,
      guestDirty: state.isGuestPreview ? true : state.guestDirty,
    });
    if (state.isGuestPreview || !state.boardId) return;

    const reqId = nanoid(8);
    if (wsClient?.send({ type: 'op_restore', reqId, itemId: item.id })) {
      pendingAcks.add(reqId);
      set({ saveStatus: 'saving' });
    } else {
      set({ saveStatus: 'saving' });
      void api
        .patchItemRest(state.boardId, item.id, { deletedAt: null })
        .then(() => set({ saveStatus: 'saved' }))
        .catch(() => set({ saveStatus: 'error' }));
    }
  };

  const scheduleAutoSnapshot = () => {
    const st = get();
    if (!st.autoSnapshotsEnabled || st.isGuestPreview || !st.boardId || st.myRole === 'viewer') return;
    if (autoSnapshotTimer !== null) return;
    autoSnapshotTimer = window.setTimeout(() => {
      autoSnapshotTimer = null;
      const nowSt = get();
      if (!nowSt.autoSnapshotsEnabled || nowSt.isGuestPreview || !nowSt.boardId || nowSt.myRole === 'viewer') return;
      void api.createVersion(nowSt.boardId, { reason: 'auto' }).then((res) => {
        if (res.created && res.version && get().activePanel === 'history') {
          set((s) => ({ versions: [res.version!, ...s.versions.filter((v) => v.id !== res.version!.id)] }));
        }
      }).catch(() => {});
    }, 15 * 60 * 1000);
  };

  const execPatchNoHistory = (itemId: string, patch: ItemPatch) => {
    const state = get();
    set({
      items: applyLocalPatch(state.items, itemId, patch),
      guestDirty: state.isGuestPreview ? true : state.guestDirty,
    });
    if (state.isGuestPreview || !state.boardId) return;
    scheduleAutoSnapshot();

    const reqId = nanoid(8);
    if (wsClient?.send({ type: 'op_update', reqId, itemId, patch })) {
      pendingAcks.add(reqId);
      set({ saveStatus: 'saving' });
    } else {
      set({ saveStatus: 'saving' });
      void api
        .patchItemRest(state.boardId, itemId, patch)
        .then(() => set({ saveStatus: 'saved' }))
        .catch(() => {
          set({ saveStatus: 'error' });
          get().showToast('Could not save changes — check your connection.', 'error');
        });
    }
  };

  return {
    authLoading: true,
    user: null,
    boards: [],
    boardId: null,
    boardTitle: SAMPLE_BOARD_TITLE,
    backgroundStyle: 'dotted',
    myRole: 'owner',
    isGuestPreview: true,
    guestDirty: false,
    members: [],

    items: [],
    selectedId: null,
    selectedIds: [],
    editingId: null,
    snapGuides: { x: null, y: null },

    activeTool: 'select',
    drawSettings: { strokeColor: '#6A5488', strokeWidth: 3 },
    openPopover: 'none',
    activePanel: 'none',
    shareOpen: false,
    exportOpen: false,
    templateModalOpen: false,
    templateModalMode: 'create',
    accountModalOpen: false,
    authModalOpen: false,
    authModalMode: 'login',
    pendingInviteToken: null,
    revokedReason: null,

    searchQuery: '',
    filterType: 'all',
    filterTags: [],
    focusTarget: null,
    highlightedItemId: null,
    presentationMode: false,
    presentationStopIndex: 0,

    versions: [],
    versionsLoading: false,
    previewVersion: null,
    autoSnapshotsEnabled: readAutoSnapshotsPref(),

    splashDone: false,
    welcomeModalOpen: false,
    tutorialOpen: false,
    tutorialStep: 0,
    tutorialTipsOpen: false,
    guestTutorialDone: readGuestTutorialDone(),

    canUndo: false,
    canRedo: false,
    saveStatus: 'guest',
    wsState: 'closed',

    selfClientId: null,
    presence: [],
    followingClientId: null,
    jumpTarget: null,
    ephemeralTransforms: {},
    toast: null,

    bootstrap: async () => {
      const params = new URLSearchParams(window.location.search);
      const inviteToken = params.get('invite');
      const requestedBoard = params.get('board');

      if (inviteToken) {
        set({ pendingInviteToken: inviteToken });
      }

      try {
        const { user } = await api.me();
        if (!user) {
          set({
            authLoading: false,
            user: null,
            isGuestPreview: true,
            items: getGuestSampleBoard(),
            boardTitle: SAMPLE_BOARD_TITLE,
            saveStatus: 'guest',
            authModalOpen: Boolean(inviteToken),
            authModalMode: 'register',
          });
          return;
        }

        if (inviteToken) {
          try {
            const accepted = await api.acceptInvite(inviteToken);
            params.delete('invite');
            params.set('board', accepted.boardId);
            window.history.replaceState({}, '', `${window.location.pathname}?${params.toString()}`);
            set({ pendingInviteToken: null });
            get().showToast(`Joined "${accepted.title}"`, 'success');
            const { boards } = await api.listBoards();
            set({ user, boards, isGuestPreview: false, authLoading: false });
            await get().loadBoard(accepted.boardId);
            return;
          } catch (err) {
            if (err instanceof ApiError) {
              get().showToast(err.message, 'error');
            }
            set({ pendingInviteToken: null });
          }
        }

        const { boards } = await api.listBoards();
        set({ user, boards, isGuestPreview: false, authLoading: false });

        if (boards.length === 0) {
          await get().createNewBoard(SAMPLE_BOARD_TITLE, true);
          return;
        }

        const targetId =
          requestedBoard && boards.some((b) => b.id === requestedBoard)
            ? requestedBoard
            : boards[0].id;
        await get().loadBoard(targetId);
      } catch {
        set({
          authLoading: false,
          user: null,
          isGuestPreview: true,
          items: getGuestSampleBoard(),
          boardTitle: SAMPLE_BOARD_TITLE,
          saveStatus: 'guest',
        });
      }
    },

    loadBoard: async (boardId: string) => {
      disconnectWs();
      undoStack.clear();
      set({
        selectedId: null,
        selectedIds: [],
        editingId: null,
        followingClientId: null,
        snapGuides: { x: null, y: null },
        canUndo: false,
        canRedo: false,
        ephemeralTransforms: {},
        presence: [],
        revokedReason: null,
        openPopover: 'none',
        activePanel: 'none',
        previewVersion: null,
        versions: [],
        searchQuery: '',
        filterType: 'all',
        filterTags: [],
        presentationMode: false,
        presentationStopIndex: 0,
      });
      try {
        const data = await api.getBoard(boardId);
        const params = new URLSearchParams(window.location.search);
        params.set('board', boardId);
        window.history.replaceState({}, '', `${window.location.pathname}?${params.toString()}`);
        set({
          boardId: data.board.id,
          boardTitle: data.board.title,
          backgroundStyle: data.board.backgroundStyle,
          myRole: data.board.role,
          items: sortByZIndex(data.items),
          members: data.members,
          isGuestPreview: false,
          saveStatus: 'saved',
        });
        connectBoardWs(data.board.id);
      } catch (err) {
        if (err instanceof ApiError && err.status === 404) {
          set({ revokedReason: 'You no longer have access to this board.' });
        } else {
          get().showToast('Could not load that board.', 'error');
        }
      }
    },

    createNewBoard: async (title = 'Untitled board', withSample = false, templateId) => {
      if (get().isGuestPreview) {
        get().openAuthModal('register');
        return;
      }
      try {
        const res = await api.createBoard({ title, withSample, templateId });
        set((state) => ({
          boards: [res.board, ...state.boards],
          openPopover: 'none',
          templateModalOpen: false,
        }));
        await get().loadBoard(res.board.id);
        get().showToast(`Created "${res.board.title}"`, 'success');
      } catch (err) {
        get().showToast(err instanceof Error ? err.message : 'Could not create board.', 'error');
      }
    },

    duplicateCurrentBoard: async () => {
      const boardId = get().boardId;
      if (!boardId || get().isGuestPreview) {
        get().openAuthModal('register');
        return;
      }
      try {
        const res = await api.duplicateBoard(boardId);
        set((state) => ({ boards: [res.board, ...state.boards], openPopover: 'none' }));
        await get().loadBoard(res.board.id);
        get().showToast(`Duplicated board`, 'success');
      } catch {
        get().showToast('Could not duplicate board.', 'error');
      }
    },

    deleteBoardById: async (targetId: string) => {
      if (get().isGuestPreview) return;
      try {
        await api.deleteBoard(targetId);
        const remaining = get().boards.filter((b) => b.id !== targetId);
        set({ boards: remaining, openPopover: 'none' });
        if (get().boardId === targetId) {
          if (remaining.length > 0) {
            await get().loadBoard(remaining[0].id);
          } else {
            await get().createNewBoard(SAMPLE_BOARD_TITLE, true);
          }
        }
        get().showToast('Board deleted.', 'info');
      } catch (err) {
        get().showToast(err instanceof Error ? err.message : 'Could not delete board.', 'error');
      }
    },

    renameBoard: (rawTitle: string) => {
      if (get().myRole === 'viewer' && !get().isGuestPreview) return;
      const title = rawTitle.trim().slice(0, 80) || 'Untitled board';
      set((state) => ({
        boardTitle: title,
        boards: state.boards.map((b) => (b.id === state.boardId ? { ...b, title } : b)),
      }));
      if (get().isGuestPreview || !get().boardId) return;
      const reqId = nanoid(8);
      if (!wsClient?.send({ type: 'board_meta', reqId, title })) {
        void api.updateBoard(get().boardId!, { title });
      }
    },

    setBackgroundStyle: (next: BoardBackground) => {
      if (get().myRole === 'viewer' && !get().isGuestPreview) return;
      set({ backgroundStyle: next });
      if (get().isGuestPreview || !get().boardId) return;
      const reqId = nanoid(8);
      if (!wsClient?.send({ type: 'board_meta', reqId, backgroundStyle: next })) {
        void api.updateBoard(get().boardId!, { backgroundStyle: next });
      }
    },

    toggleBackgroundStyle: () => {
      const next: BoardBackground = get().backgroundStyle === 'dotted' ? 'plain' : 'dotted';
      get().setBackgroundStyle(next);
    },

    clearSamples: async () => {
      if (get().isGuestPreview) {
        set((state) => ({ items: state.items.filter((i) => !i.isSample), selectedId: null }));
        return;
      }
      const boardId = get().boardId;
      if (!boardId) return;
      try {
        const res = await api.clearSampleItems(boardId);
        const setIds = new Set(res.deletedIds);
        set((state) => ({
          items: state.items.filter((i) => !setIds.has(i.id)),
          selectedId: state.selectedId && setIds.has(state.selectedId) ? null : state.selectedId,
          openPopover: 'none',
        }));
        get().showToast('Sample pieces cleared.', 'info');
      } catch {
        get().showToast('Could not clear sample pieces.', 'error');
      }
    },

    openAuthModal: (mode = 'login') =>
      set({ authModalOpen: true, authModalMode: mode, openPopover: 'none' }),
    closeAuthModal: () => set({ authModalOpen: false }),
    updateUserLocal: (user) => set({ user }),

    handleAuthSuccess: async (user, boards, preferredBoardId) => {
      set({ user, boards, isGuestPreview: false, guestDirty: false, authModalOpen: false });
      const pendingToken = get().pendingInviteToken;
      if (pendingToken) {
        await get().tryAcceptInviteToken(pendingToken);
        return;
      }
      const target = preferredBoardId ?? boards[0]?.id;
      if (target) {
        await get().loadBoard(target);
      } else {
        await get().createNewBoard(SAMPLE_BOARD_TITLE, true);
      }
    },

    tryAcceptInviteToken: async (token: string) => {
      try {
        const accepted = await api.acceptInvite(token);
        const { boards } = await api.listBoards();
        set({ boards, pendingInviteToken: null });
        const params = new URLSearchParams(window.location.search);
        params.delete('invite');
        const nextQuery = params.toString();
        window.history.replaceState(
          {},
          '',
          nextQuery ? `${window.location.pathname}?${nextQuery}` : window.location.pathname,
        );
        await get().loadBoard(accepted.boardId);
        get().showToast(`Joined "${accepted.title}"`, 'success');
      } catch (err) {
        set({ pendingInviteToken: null });
        get().showToast(err instanceof Error ? err.message : 'Invite could not be accepted.', 'error');
        const boards = get().boards;
        if (boards[0]) await get().loadBoard(boards[0].id);
      }
    },

    joinBoardByCode: async (code: string) => {
      try {
        const joined = await api.joinWithCode(code);
        const { boards } = await api.listBoards();
        set({ boards, openPopover: 'none' });
        await get().loadBoard(joined.boardId);
        get().showToast(`Joined "${joined.title}"`, 'success');
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Could not join with that code.',
        };
      }
    },

    signOut: async () => {
      disconnectWs();
      await api.logout().catch(() => {});
      undoStack.clear();
      window.history.replaceState({}, '', window.location.pathname);
      set({
        user: null,
        boards: [],
        boardId: null,
        boardTitle: SAMPLE_BOARD_TITLE,
        isGuestPreview: true,
        guestDirty: false,
        items: getGuestSampleBoard(),
        members: [],
        presence: [],
        ephemeralTransforms: {},
        selectedId: null,
        selectedIds: [],
        editingId: null,
        followingClientId: null,
        jumpTarget: null,
        accountModalOpen: false,
        templateModalOpen: false,
        canUndo: false,
        canRedo: false,
        openPopover: 'none',
        shareOpen: false,
        exportOpen: false,
        saveStatus: 'guest',
      });
    },

    dismissRevokedNotice: async () => {
      set({ revokedReason: null });
      const { boards } = await api.listBoards().catch(() => ({ boards: [] }));
      set({ boards });
      if (boards[0]) {
        await get().loadBoard(boards[0].id);
      } else if (get().user) {
        await get().createNewBoard(SAMPLE_BOARD_TITLE, true);
      }
    },

    setSelectedId: (id) => set({ selectedId: id, selectedIds: id ? [id] : [] }),
    setSelectedIds: (ids) =>
      set({ selectedIds: ids, selectedId: ids.length === 1 ? ids[0] : null }),
    toggleSelectItem: (id) => {
      const cur = get().selectedIds;
      const next = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id];
      set({ selectedIds: next, selectedId: next.length === 1 ? next[0] : null });
    },
    setEditingId: (id) => {
      if (id && get().myRole === 'viewer' && !get().isGuestPreview) return;
      set({ editingId: id });
      wsClient?.send({ type: 'activity', itemId: id, mode: id ? 'editing' : null });
    },
    setSnapGuides: (snapGuides) => set({ snapGuides }),
    setActiveTool: (tool) => set({ activeTool: tool, openPopover: 'none' }),
    setDrawSettings: (patch) => set((state) => ({ drawSettings: { ...state.drawSettings, ...patch } })),
    setOpenPopover: (openPopover) => set({ openPopover }),
    setActivePanel: (activePanel) => {
      set({ activePanel, openPopover: 'none' });
      if (activePanel === 'history') {
        void get().loadVersions();
      } else {
        set({ previewVersion: null });
      }
    },
    setShareOpen: (shareOpen) => set({ shareOpen, openPopover: 'none' }),
    setExportOpen: (exportOpen) => set({ exportOpen, openPopover: 'none' }),
    setTemplateModalOpen: (templateModalOpen) => set({ templateModalOpen, openPopover: 'none' }),
    openTemplateModal: (mode) =>
      set({ templateModalOpen: true, templateModalMode: mode, openPopover: 'none' }),
    applyTemplateToCurrentBoard: async (templateId) => {
      const state = get();
      if (state.myRole === 'viewer' && !state.isGuestPreview) return;
      if (state.isGuestPreview || !state.boardId) {
        if (state.items.length > 0) {
          const tplName = BOARD_TEMPLATES.find((t) => t.id === templateId)?.name ?? templateId;
          buildGuestSnapshot(state.boardTitle, state.backgroundStyle, state.items, 'pre_template', `Before ${tplName}`);
        }
        const tplMeta = BOARD_TEMPLATES.find((t) => t.id === templateId);
        const nextItems = buildTemplateItems(templateId, 'guest-board', 'guest');
        undoStack.clear();
        set({
          items: sortByZIndex(nextItems),
          backgroundStyle: tplMeta?.defaultBackground ?? state.backgroundStyle,
          selectedId: null,
          selectedIds: [],
          editingId: null,
          templateModalOpen: false,
          canUndo: false,
          canRedo: false,
          versions: guestSnapshots.map((s) => s.summary),
          guestDirty: true,
        });
        get().showToast(`Applied ${tplMeta?.name ?? 'layout'}`, 'success');
        return;
      }
      try {
        const res = await api.applyTemplate(state.boardId, templateId);
        undoStack.clear();
        set({
          boardTitle: res.title,
          backgroundStyle: res.backgroundStyle,
          items: sortByZIndex(res.items),
          selectedId: null,
          selectedIds: [],
          editingId: null,
          templateModalOpen: false,
          previewVersion: null,
          canUndo: false,
          canRedo: false,
        });
        get().showToast('Starter layout applied (previous board saved in History)', 'success');
      } catch (err) {
        get().showToast(err instanceof Error ? err.message : 'Could not apply layout.', 'error');
      }
    },
    setAccountModalOpen: (accountModalOpen) => set({ accountModalOpen, openPopover: 'none' }),

    setSearchQuery: (searchQuery) => set({ searchQuery }),
    setFilterType: (filterType) => set({ filterType }),
    toggleFilterTag: (tag) =>
      set((state) => ({
        filterTags: state.filterTags.includes(tag)
          ? state.filterTags.filter((t) => t !== tag)
          : [...state.filterTags, tag],
      })),
    clearSearchFilters: () => set({ searchQuery: '', filterType: 'all', filterTags: [] }),
    focusItem: (itemId) => {
      const target = get().items.find((i) => i.id === itemId && !i.deletedAt);
      if (!target) return;
      if (target.props.hidden && get().myRole !== 'viewer') {
        get().setItemMeta(itemId, { hidden: false });
      }
      if (highlightTimer !== null) window.clearTimeout(highlightTimer);
      set({
        selectedId: itemId,
        selectedIds: [itemId],
        focusTarget: { itemId, seq: Date.now() },
        highlightedItemId: itemId,
      });
      highlightTimer = window.setTimeout(() => {
        if (get().highlightedItemId === itemId) set({ highlightedItemId: null });
      }, 1400);
    },
    setPresentationMode: (on) =>
      set({
        presentationMode: on,
        presentationStopIndex: 0,
        openPopover: 'none',
        activePanel: on ? 'none' : get().activePanel,
        editingId: null,
        previewVersion: null,
        followingClientId: null,
      }),
    setPresentationStopIndex: (presentationStopIndex) => set({ presentationStopIndex }),

    loadVersions: async () => {
      const state = get();
      if (state.isGuestPreview || !state.boardId) {
        set({ versions: guestSnapshots.map((s) => s.summary), versionsLoading: false });
        return;
      }
      set({ versionsLoading: true });
      try {
        const res = await api.listVersions(state.boardId);
        set({ versions: res.versions, versionsLoading: false });
      } catch {
        set({ versionsLoading: false });
        get().showToast('Could not load version history.', 'error');
      }
    },
    saveSnapshot: async (label) => {
      const state = get();
      if (state.myRole === 'viewer' && !state.isGuestPreview) return;
      if (state.isGuestPreview || !state.boardId) {
        buildGuestSnapshot(state.boardTitle, state.backgroundStyle, state.items, 'manual', label?.trim() || 'Saved snapshot');
        set({ versions: guestSnapshots.map((s) => s.summary) });
        get().showToast('Snapshot saved for this session', 'success');
        return;
      }
      try {
        const res = await api.createVersion(state.boardId, { label, reason: 'manual' });
        if (res.created && res.version) {
          await get().loadVersions();
          get().showToast('Snapshot saved', 'success');
        } else {
          get().showToast('Board matches the latest snapshot', 'info');
        }
      } catch (err) {
        get().showToast(err instanceof Error ? err.message : 'Could not save snapshot.', 'error');
      }
    },
    previewVersionById: async (versionId) => {
      const state = get();
      if (state.isGuestPreview || !state.boardId) {
        const found = guestSnapshots.find((s) => s.summary.id === versionId);
        if (!found) return;
        const diff = computeBoardDiff(
          { title: state.boardTitle, backgroundStyle: state.backgroundStyle, items: state.items },
          { title: found.summary.title, backgroundStyle: found.summary.backgroundStyle, items: found.items },
        );
        set({ previewVersion: { version: found.summary, items: found.items, diff }, selectedId: null, selectedIds: [], editingId: null });
        return;
      }
      try {
        const detail = await api.getVersionDetail(state.boardId, versionId);
        set({ previewVersion: detail, selectedId: null, selectedIds: [], editingId: null });
      } catch {
        get().showToast('Could not load that snapshot preview.', 'error');
      }
    },
    clearPreviewVersion: () => set({ previewVersion: null }),
    restoreVersionById: async (versionId) => {
      const state = get();
      if (state.myRole === 'viewer' && !state.isGuestPreview) return;
      if (state.isGuestPreview || !state.boardId) {
        const found = guestSnapshots.find((s) => s.summary.id === versionId);
        if (!found) return;
        buildGuestSnapshot(state.boardTitle, state.backgroundStyle, state.items, 'pre_restore', 'Before restore');
        const restored = structuredClone(found.items);
        const timeStr = new Date(found.summary.createdAt).toLocaleString(undefined, {
          month: 'short',
          day: 'numeric',
          hour: 'numeric',
          minute: '2-digit',
        });
        buildGuestSnapshot(found.summary.title, found.summary.backgroundStyle, restored, 'restore', `Restored to ${timeStr}`);
        set({
          boardTitle: found.summary.title,
          backgroundStyle: found.summary.backgroundStyle,
          items: sortByZIndex(restored),
          versions: guestSnapshots.map((s) => s.summary),
          previewVersion: null,
          selectedId: null,
          selectedIds: [],
          editingId: null,
        });
        get().showToast('Restored version (previous state saved)', 'success');
        return;
      }
      try {
        const res = await api.restoreVersion(state.boardId, versionId);
        undoStack.clear();
        set({
          boardTitle: res.title,
          backgroundStyle: res.backgroundStyle,
          items: sortByZIndex(res.items),
          versions: res.versions,
          previewVersion: null,
          selectedId: null,
          selectedIds: [],
          editingId: null,
          canUndo: false,
          canRedo: false,
        });
        get().showToast('Board restored — previous state saved in History', 'success');
      } catch (err) {
        get().showToast(err instanceof Error ? err.message : 'Could not restore version.', 'error');
      }
    },
    deleteVersionById: async (versionId) => {
      const state = get();
      if (state.myRole === 'viewer' && !state.isGuestPreview) return;
      if (state.isGuestPreview || !state.boardId) {
        guestSnapshots = guestSnapshots.filter((s) => s.summary.id !== versionId);
        set({
          versions: guestSnapshots.map((s) => s.summary),
          previewVersion: state.previewVersion?.version.id === versionId ? null : state.previewVersion,
        });
        return;
      }
      try {
        await api.deleteVersion(state.boardId, versionId);
        set((s) => ({
          versions: s.versions.filter((v) => v.id !== versionId),
          previewVersion: s.previewVersion?.version.id === versionId ? null : s.previewVersion,
        }));
        get().showToast('Snapshot removed', 'info');
      } catch {
        get().showToast('Could not remove snapshot.', 'error');
      }
    },
    toggleAutoSnapshots: () => {
      const next = !get().autoSnapshotsEnabled;
      try {
        window.localStorage.setItem('vb_auto_snapshots', next ? '1' : '0');
      } catch {
        // ignore
      }
      set({ autoSnapshotsEnabled: next });
      if (!next && autoSnapshotTimer !== null) {
        window.clearTimeout(autoSnapshotTimer);
        autoSnapshotTimer = null;
      }
    },

    setItemMeta: (itemId, patch) => {
      if (get().myRole === 'viewer' && !get().isGuestPreview) return;
      const target = get().items.find((i) => i.id === itemId);
      if (!target) return;
      const nextProps: Record<string, unknown> = {};
      const prevProps: Record<string, unknown> = {};
      if (patch.name !== undefined) {
        nextProps.name = patch.name.trim().slice(0, 80);
        prevProps.name = target.props.name ?? '';
      }
      if (patch.tags !== undefined) {
        nextProps.tags = normalizeTags(patch.tags);
        prevProps.tags = target.props.tags ?? [];
      }
      if (patch.hidden !== undefined) {
        nextProps.hidden = patch.hidden;
        prevProps.hidden = Boolean(target.props.hidden);
      }
      if (patch.locked !== undefined) {
        nextProps.locked = patch.locked;
        prevProps.locked = Boolean(target.props.locked);
      }
      get().commitItemUpdate(itemId, { props: prevProps }, { props: nextProps }, true);
      if (patch.locked && get().editingId === itemId) {
        set({ editingId: null });
      }
    },

    moveItemToVisualIndex: (itemId, visualIndex) => {
      if (get().myRole === 'viewer' && !get().isGuestPreview) return;
      // Visual list in Layers panel is FRONT-to-BACK (descending zIndex)
      const backToFront = sortByZIndex(get().items.filter((i) => !i.deletedAt));
      const frontToBack = [...backToFront].reverse();
      const fromIdx = frontToBack.findIndex((i) => i.id === itemId);
      if (fromIdx === -1 || fromIdx === visualIndex || frontToBack.length < 2) return;
      const clampedTo = Math.max(0, Math.min(frontToBack.length - 1, visualIndex));
      const moved = frontToBack[fromIdx];
      const without = frontToBack.filter((i) => i.id !== itemId);
      without.splice(clampedTo, 0, moved);

      // In frontToBack, index 0 has the HIGHEST zIndex.
      const above = without[clampedTo - 1] ?? null; // higher zIndex
      const below = without[clampedTo + 1] ?? null; // lower zIndex
      const nextZ = generateKeyBetween(below?.zIndex ?? null, above?.zIndex ?? null);
      if (nextZ !== moved.zIndex) {
        get().commitItemUpdate(itemId, { zIndex: moved.zIndex }, { zIndex: nextZ }, true);
      }
    },

    setSplashDone: (done) => {
      set({ splashDone: done });
      if (!done) return;
      const state = get();
      // Auto-open the friendly "How it works" popup once for first-time users right after splash fades
      const alreadyDone = state.isGuestPreview
        ? state.guestTutorialDone
        : Boolean(state.user?.tutorialCompletedAt);
      if (!alreadyDone && !state.authModalOpen && !state.revokedReason) {
        set({ welcomeModalOpen: true });
      }
    },

    closeWelcomeAndComplete: () => {
      set({ welcomeModalOpen: false });
      get().finishTutorial();
    },

    triggerHowToUse: () => {
      set({
        welcomeModalOpen: true,
        tutorialTipsOpen: false,
        tutorialOpen: false,
        openPopover: 'none',
        activePanel: 'none',
      });
    },

    setTutorialStep: (step) =>
      set({ tutorialStep: Math.max(0, Math.min(5, step)) }),

    replayTutorial: () =>
      set({
        welcomeModalOpen: false,
        tutorialTipsOpen: false,
        tutorialOpen: true,
        tutorialStep: 0,
        openPopover: 'none',
        activePanel: 'none',
        selectedId: null,
        selectedIds: [],
        editingId: null,
      }),

    finishTutorial: () => {
      const state = get();
      set({ tutorialOpen: false, tutorialStep: 0 });
      if (state.isGuestPreview || !state.user) {
        try {
          window.localStorage.setItem('vb_tutorial_completed', '1');
        } catch {
          // ignore
        }
        set({ guestTutorialDone: true });
        return;
      }
      if (!state.user.tutorialCompletedAt) {
        const now = Date.now();
        set({ user: { ...state.user, tutorialCompletedAt: now } });
        void api
          .updateProfile({ tutorialCompleted: true })
          .then((res) => {
            set({ user: res.user });
          })
          .catch(() => {});
      }
    },

    closeTutorialTips: () => set({ tutorialTipsOpen: false }),
    setMembers: (members) => set({ members }),
    setFollowingClientId: (followingClientId) => set({ followingClientId }),
    jumpToCollaborator: (clientId) => {
      const person = get().presence.find((p) => p.clientId === clientId);
      if (!person) return;
      if (person.cursor) {
        set({ jumpTarget: { x: person.cursor.x, y: person.cursor.y, seq: Date.now() }, followingClientId: clientId });
      } else if (person.activeItemId) {
        const target = get().items.find((i) => i.id === person.activeItemId);
        if (target) {
          set({
            jumpTarget: { x: target.x + target.width / 2, y: target.y + target.height / 2, seq: Date.now() },
            followingClientId: clientId,
          });
        }
      } else {
        get().showToast(`${person.displayName} is viewing this board`, 'info');
      }
    },

    showToast: (text, tone = 'info') => {
      if (toastTimer !== null) window.clearTimeout(toastTimer);
      const id = nanoid(6);
      set({ toast: { id, text, tone } });
      toastTimer = window.setTimeout(() => {
        if (get().toast?.id === id) set({ toast: null });
      }, 3800);
    },
    clearToast: () => set({ toast: null }),

    getNextZIndex: () => {
      const sorted = sortByZIndex(get().items);
      const last = sorted.length > 0 ? sorted[sorted.length - 1].zIndex : null;
      return generateKeyBetween(last, null);
    },

    getNextNoteColor: () => {
      const color = NOTE_COLOR_CYCLE[noteCycleIdx % NOTE_COLOR_CYCLE.length];
      noteCycleIdx++;
      return color;
    },

    addItem: (type, props, rect) => {
      const state = get();
      if (state.myRole === 'viewer' && !state.isGuestPreview) {
        return {
          id: 'noop',
          boardId: state.boardId ?? 'guest-board',
          type,
          x: rect.x,
          y: rect.y,
          width: rect.width,
          height: rect.height,
          rotation: rect.rotation ?? 0,
          zIndex: 'a0',
          version: 1,
          updatedBy: state.user?.id ?? 'guest',
          updatedAt: Date.now(),
          deletedAt: null,
          props,
        } as BoardItem;
      }
      const now = Date.now();
      const newItem: BoardItem = {
        id: nanoid(12),
        boardId: state.boardId ?? 'guest-board',
        type,
        x: Math.round(rect.x),
        y: Math.round(rect.y),
        width: Math.round(rect.width),
        height: Math.round(rect.height),
        rotation: rect.rotation ?? 0,
        zIndex: state.getNextZIndex(),
        version: 1,
        updatedBy: state.user?.id ?? 'guest',
        updatedAt: now,
        deletedAt: null,
        isSample: false,
        props,
      } as BoardItem;

      undoStack.push({ kind: 'create', item: newItem });
      set({
        items: sortByZIndex([...state.items, newItem]),
        selectedId: newItem.id,
        selectedIds: [newItem.id],
        canUndo: undoStack.canUndo(),
        canRedo: undoStack.canRedo(),
        guestDirty: state.isGuestPreview ? true : state.guestDirty,
      });

      if (!state.isGuestPreview && state.boardId) {
        const input: CreateItemInput = {
          id: newItem.id,
          type: newItem.type,
          x: newItem.x,
          y: newItem.y,
          width: newItem.width,
          height: newItem.height,
          rotation: newItem.rotation,
          zIndex: newItem.zIndex,
          props: newItem.props as unknown as Record<string, unknown>,
        };
        const reqId = nanoid(8);
        if (wsClient?.send({ type: 'op_create', reqId, item: input })) {
          pendingAcks.add(reqId);
          set({ saveStatus: 'saving' });
        } else {
          set({ saveStatus: 'saving' });
          void api
            .createItemRest(state.boardId, input)
            .then(() => set({ saveStatus: 'saved' }))
            .catch(() => {
              set({ saveStatus: 'error' });
              get().showToast('Could not save new piece.', 'error');
            });
        }
      }

      return newItem;
    },

    updateItemLocal: (itemId, patch) => {
      set((state) => ({
        items: applyLocalPatch(state.items, itemId, patch),
      }));
    },

    commitItemUpdate: (itemId, before, after, recordUndo = true) => {
      if (get().myRole === 'viewer' && !get().isGuestPreview) return;
      if (recordUndo) {
        undoStack.push({ kind: 'update', itemId, before, after });
        set({ canUndo: undoStack.canUndo(), canRedo: undoStack.canRedo() });
      }
      execPatchNoHistory(itemId, after);
    },

    deleteItem: (itemId) => {
      if (get().myRole === 'viewer' && !get().isGuestPreview) return;
      const target = get().items.find((i) => i.id === itemId);
      if (!target) return;
      undoStack.push({ kind: 'delete', item: target });
      set({
        canUndo: undoStack.canUndo(),
        canRedo: undoStack.canRedo(),
        selectedIds: get().selectedIds.filter((id) => id !== itemId),
      });
      execDeleteNoHistory(itemId);
    },

    deleteSelected: () => {
      const ids = [...get().selectedIds];
      if (ids.length === 0) return;
      for (const id of ids) get().deleteItem(id);
      set({ selectedId: null, selectedIds: [] });
    },

    duplicateItem: (itemId) => {
      if (get().myRole === 'viewer' && !get().isGuestPreview) return;
      const target = get().items.find((i) => i.id === itemId);
      if (!target) return;
      get().addItem(
        target.type,
        structuredClone(target.props),
        {
          x: target.x + 28,
          y: target.y + 28,
          width: target.width,
          height: target.height,
          rotation: target.rotation + 1.5,
        },
      );
    },

    duplicateSelected: () => {
      const ids = [...get().selectedIds];
      const created: string[] = [];
      for (const id of ids) {
        const target = get().items.find((i) => i.id === id);
        if (!target) continue;
        const copy = get().addItem(
          target.type,
          structuredClone(target.props),
          {
            x: target.x + 28,
            y: target.y + 28,
            width: target.width,
            height: target.height,
            rotation: target.rotation,
          },
        );
        created.push(copy.id);
      }
      if (created.length > 0) {
        set({ selectedIds: created, selectedId: created.length === 1 ? created[0] : null });
      }
    },

    alignSelected: (axis) => {
      const ids = get().selectedIds;
      const selected = get().items.filter((i) => ids.includes(i.id));
      if (selected.length < 2) return;
      const minX = Math.min(...selected.map((i) => i.x));
      const minY = Math.min(...selected.map((i) => i.y));
      const maxX = Math.max(...selected.map((i) => i.x + i.width));
      const maxY = Math.max(...selected.map((i) => i.y + i.height));
      const midX = (minX + maxX) / 2;
      const midY = (minY + maxY) / 2;

      for (const item of selected) {
        if (axis === 'left') get().commitItemUpdate(item.id, { x: item.x }, { x: Math.round(minX) }, true);
        if (axis === 'centerX') {
          get().commitItemUpdate(item.id, { x: item.x }, { x: Math.round(midX - item.width / 2) }, true);
        }
        if (axis === 'top') get().commitItemUpdate(item.id, { y: item.y }, { y: Math.round(minY) }, true);
        if (axis === 'centerY') {
          get().commitItemUpdate(item.id, { y: item.y }, { y: Math.round(midY - item.height / 2) }, true);
        }
      }
    },

    reorderItem: (itemId, direction) => {
      const sorted = sortByZIndex(get().items);
      const idx = sorted.findIndex((i) => i.id === itemId);
      if (idx === -1 || sorted.length < 2) return;
      const target = sorted[idx];
      let nextZ = target.zIndex;

      if (direction === 'front') {
        if (idx === sorted.length - 1) return;
        nextZ = generateKeyBetween(sorted[sorted.length - 1].zIndex, null);
      } else if (direction === 'back') {
        if (idx === 0) return;
        nextZ = generateKeyBetween(null, sorted[0].zIndex);
      } else if (direction === 'forward') {
        if (idx === sorted.length - 1) return;
        const after = sorted[idx + 1].zIndex;
        const afterNext = sorted[idx + 2]?.zIndex ?? null;
        nextZ = generateKeyBetween(after, afterNext);
      } else if (direction === 'backward') {
        if (idx === 0) return;
        const before = sorted[idx - 1].zIndex;
        const beforePrev = sorted[idx - 2]?.zIndex ?? null;
        nextZ = generateKeyBetween(beforePrev, before);
      }

      if (nextZ !== target.zIndex) {
        get().commitItemUpdate(itemId, { zIndex: target.zIndex }, { zIndex: nextZ }, true);
      }
    },

    undo: () => {
      if (get().myRole === 'viewer' && !get().isGuestPreview) return;
      const entry = undoStack.popUndo();
      if (!entry) return;
      set({ canUndo: undoStack.canUndo(), canRedo: undoStack.canRedo() });
      if (entry.kind === 'create') {
        execDeleteNoHistory(entry.item.id);
      } else if (entry.kind === 'delete') {
        execRestoreNoHistory(entry.item);
      } else if (entry.kind === 'update') {
        execPatchNoHistory(entry.itemId, entry.before);
      }
    },

    redo: () => {
      if (get().myRole === 'viewer' && !get().isGuestPreview) return;
      const entry = undoStack.popRedo();
      if (!entry) return;
      set({ canUndo: undoStack.canUndo(), canRedo: undoStack.canRedo() });
      if (entry.kind === 'create') {
        execRestoreNoHistory(entry.item);
      } else if (entry.kind === 'delete') {
        execDeleteNoHistory(entry.item.id);
      } else if (entry.kind === 'update') {
        execPatchNoHistory(entry.itemId, entry.after);
      }
    },

    broadcastCursor: (x, y) => wsClient?.sendCursor(x, y),
    broadcastActivity: (itemId, mode) => wsClient?.send({ type: 'activity', itemId, mode }),
    broadcastEphemeralTransform: (itemId, t) => wsClient?.sendEphemeralTransform({ itemId, ...t }),

    addDoodlePreset: (kind, center, color = '#6A5488') => {
      const sizeMap: Record<DoodleKind, { w: number; h: number; fill?: string }> = {
        heart: { w: 68, h: 68, fill: '#F1D2D3' },
        star: { w: 68, h: 68, fill: '#F8EBB8' },
        sparkle: { w: 68, h: 68 },
        arrow: { w: 96, h: 58 },
        underline: { w: 140, h: 32 },
        freeform: { w: 120, h: 80 },
      };
      const spec = sizeMap[kind];
      return get().addItem(
        'doodle',
        {
          kind,
          strokeColor: color,
          strokeWidth: 2.5,
          fillColor: spec.fill,
          seed: Math.floor(Math.random() * 100000),
        },
        {
          x: center.x - spec.w / 2,
          y: center.y - spec.h / 2,
          width: spec.w,
          height: spec.h,
          rotation: Math.round((Math.random() - 0.5) * 14),
        },
      );
    },

    addStampPreset: (spec, center) => {
      const w = spec.shape === 'round' ? 92 : 126;
      const h = spec.shape === 'round' ? 92 : 40;
      return get().addItem(
        'stamp',
        {
          kind: spec.kind,
          text: spec.text,
          inkColor: spec.inkColor,
          shape: spec.shape,
          seed: Math.floor(Math.random() * 100000),
        },
        {
          x: center.x - w / 2,
          y: center.y - h / 2,
          width: w,
          height: h,
          rotation: Math.round((Math.random() - 0.5) * 14),
        },
      );
    },

    getClaimableItems: () =>
      get().items.map((item) => ({
        type: item.type,
        x: item.x,
        y: item.y,
        width: item.width,
        height: item.height,
        rotation: item.rotation,
        zIndex: item.zIndex,
        props: item.props as unknown as Record<string, unknown>,
        isSample: item.isSample,
      })),
  };
});
