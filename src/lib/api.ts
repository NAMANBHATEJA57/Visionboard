import type {
  BoardBackground,
  BoardInvite,
  BoardItem,
  BoardMember,
  BoardRole,
  BoardSummary,
  BoardTemplateId,
  BoardVersionDetail,
  BoardVersionSummary,
  CreateItemInput,
  ItemPatch,
  LinkPreviewResult,
  UserSummary,
} from '@shared/types';

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly fieldErrors?: Record<string, string>,
  ) {
    super(message);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const headers: Record<string, string> = {};
  if (init?.body && !(init.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }
  const res = await fetch(path, {
    credentials: 'include',
    ...init,
    headers: { ...headers, ...(init?.headers as Record<string, string> | undefined) },
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(
      res.status,
      data.code ?? 'REQUEST_FAILED',
      data.message ?? `Request failed (${res.status})`,
      data.fieldErrors,
    );
  }
  return data as T;
}

export const api = {
  me: () => request<{ user: UserSummary | null }>('/api/auth/me'),

  register: (payload: {
    email: string;
    password: string;
    displayName: string;
    claimItems?: CreateItemInput[];
    claimTitle?: string;
  }) =>
    request<{ user: UserSummary; initialBoardId: string; boards: BoardSummary[] }>(
      '/api/auth/register',
      { method: 'POST', body: JSON.stringify(payload) },
    ),

  login: (payload: { email: string; password: string }) =>
    request<{ user: UserSummary; boards: BoardSummary[] }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  logout: () => request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),

  updateProfile: (payload: {
    displayName?: string;
    avatarColor?: string;
    tutorialCompleted?: boolean;
  }) =>
    request<{ user: UserSummary }>('/api/auth/me', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  changePassword: (payload: { currentPassword: string; newPassword: string }) =>
    request<{ ok: boolean }>('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  deleteAccount: (password: string) =>
    request<{ ok: boolean }>('/api/auth/account', {
      method: 'DELETE',
      body: JSON.stringify({ password }),
    }),

  listBoards: () => request<{ boards: BoardSummary[] }>('/api/boards'),

  createBoard: (payload?: {
    title?: string;
    withSample?: boolean;
    templateId?: BoardTemplateId;
    initialItems?: CreateItemInput[];
  }) =>
    request<{ board: BoardSummary; items: BoardItem[] }>('/api/boards', {
      method: 'POST',
      body: JSON.stringify(payload ?? {}),
    }),

  getBoard: (boardId: string) =>
    request<{ board: BoardSummary; items: BoardItem[]; members: BoardMember[] }>(
      `/api/boards/${encodeURIComponent(boardId)}`,
    ),

  updateBoard: (
    boardId: string,
    patch: { title?: string; backgroundStyle?: BoardBackground },
  ) =>
    request<{ seq: number; title: string; backgroundStyle: BoardBackground }>(
      `/api/boards/${encodeURIComponent(boardId)}`,
      { method: 'PATCH', body: JSON.stringify(patch) },
    ),

  duplicateBoard: (boardId: string) =>
    request<{ board: BoardSummary; items: BoardItem[] }>(
      `/api/boards/${encodeURIComponent(boardId)}/duplicate`,
      { method: 'POST' },
    ),

  deleteBoard: (boardId: string) =>
    request<{ ok: boolean }>(`/api/boards/${encodeURIComponent(boardId)}`, {
      method: 'DELETE',
    }),

  clearSampleItems: (boardId: string) =>
    request<{ seq: number; deletedIds: string[] }>(
      `/api/boards/${encodeURIComponent(boardId)}/clear-samples`,
      { method: 'POST' },
    ),

  applyTemplate: (boardId: string, templateId: BoardTemplateId) =>
    request<{ seq: number; title: string; backgroundStyle: BoardBackground; items: BoardItem[] }>(
      `/api/boards/${encodeURIComponent(boardId)}/apply-template`,
      { method: 'POST', body: JSON.stringify({ templateId }) },
    ),

  listVersions: (boardId: string) =>
    request<{ versions: BoardVersionSummary[] }>(
      `/api/boards/${encodeURIComponent(boardId)}/versions`,
    ),

  createVersion: (boardId: string, payload?: { label?: string; reason?: 'manual' | 'auto' }) =>
    request<{ created: boolean; version?: BoardVersionSummary; skipped?: string }>(
      `/api/boards/${encodeURIComponent(boardId)}/versions`,
      { method: 'POST', body: JSON.stringify(payload ?? {}) },
    ),

  getVersionDetail: (boardId: string, versionId: string) =>
    request<BoardVersionDetail>(
      `/api/boards/${encodeURIComponent(boardId)}/versions/${encodeURIComponent(versionId)}`,
    ),

  restoreVersion: (boardId: string, versionId: string) =>
    request<{
      seq: number;
      title: string;
      backgroundStyle: BoardBackground;
      items: BoardItem[];
      versions: BoardVersionSummary[];
    }>(
      `/api/boards/${encodeURIComponent(boardId)}/versions/${encodeURIComponent(versionId)}/restore`,
      { method: 'POST' },
    ),

  deleteVersion: (boardId: string, versionId: string) =>
    request<{ ok: boolean }>(
      `/api/boards/${encodeURIComponent(boardId)}/versions/${encodeURIComponent(versionId)}`,
      { method: 'DELETE' },
    ),

  createItemRest: (boardId: string, item: CreateItemInput) =>
    request<{ seq: number; item: BoardItem }>(
      `/api/boards/${encodeURIComponent(boardId)}/items`,
      { method: 'POST', body: JSON.stringify(item) },
    ),

  patchItemRest: (boardId: string, itemId: string, patch: ItemPatch) =>
    request<{ seq: number; item: BoardItem }>(
      `/api/boards/${encodeURIComponent(boardId)}/items/${encodeURIComponent(itemId)}`,
      { method: 'PATCH', body: JSON.stringify(patch) },
    ),

  deleteItemRest: (boardId: string, itemId: string) =>
    request<{ seq: number; deletedAt: number }>(
      `/api/boards/${encodeURIComponent(boardId)}/items/${encodeURIComponent(itemId)}`,
      { method: 'DELETE' },
    ),

  listMembers: (boardId: string) =>
    request<{ members: BoardMember[]; pendingInvites: BoardInvite[]; myRole: BoardRole }>(
      `/api/boards/${encodeURIComponent(boardId)}/members`,
    ),

  createInviteLink: (boardId: string, role: 'editor' | 'viewer' = 'editor') =>
    request<{ status: 'link'; invite: BoardInvite; invitePath: string }>(
      `/api/boards/${encodeURIComponent(boardId)}/invites`,
      {
        method: 'POST',
        body: JSON.stringify({ mode: 'link', role }),
      },
    ),

  createJoinCode: (boardId: string, role: 'editor' | 'viewer' = 'editor') =>
    request<{ status: 'code'; invite: BoardInvite; code: string }>(
      `/api/boards/${encodeURIComponent(boardId)}/invites`,
      {
        method: 'POST',
        body: JSON.stringify({ mode: 'code', role }),
      },
    ),

  joinWithCode: (code: string) =>
    request<{ boardId: string; title: string }>('/api/invites/join-code', {
      method: 'POST',
      body: JSON.stringify({ code }),
    }),

  updateMemberRole: (boardId: string, memberUserId: string, role: 'editor' | 'viewer') =>
    request<{ ok: boolean; members: BoardMember[] }>(
      `/api/boards/${encodeURIComponent(boardId)}/members/${encodeURIComponent(memberUserId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ role }),
      },
    ),

  inviteByEmail: (boardId: string, email: string) =>
    request<
      | { status: 'added'; member: BoardMember; members: BoardMember[] }
      | { status: 'pending'; invite: BoardInvite; invitePath: string }
    >(`/api/boards/${encodeURIComponent(boardId)}/invites`, {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),

  acceptInvite: (token: string) =>
    request<{ boardId: string; title: string }>('/api/invites/accept', {
      method: 'POST',
      body: JSON.stringify({ token }),
    }),

  cancelInvite: (boardId: string, inviteId: string) =>
    request<{ ok: boolean }>(
      `/api/boards/${encodeURIComponent(boardId)}/invites/${encodeURIComponent(inviteId)}`,
      { method: 'DELETE' },
    ),

  removeMember: (boardId: string, memberUserId: string) =>
    request<{ ok: boolean; members: BoardMember[] }>(
      `/api/boards/${encodeURIComponent(boardId)}/members/${encodeURIComponent(memberUserId)}`,
      { method: 'DELETE' },
    ),

  uploadAsset: (boardId: string, file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    return request<{
      id: string;
      url: string;
      mimeType: string;
      byteSize: number;
      width: number;
      height: number;
    }>(`/api/boards/${encodeURIComponent(boardId)}/assets`, {
      method: 'POST',
      body: formData,
    });
  },

  cacheLinkedImage: (boardId: string, url: string) =>
    request<{
      id: string;
      url: string;
      mimeType: string;
      byteSize: number;
      width: number;
      height: number;
    }>(`/api/boards/${encodeURIComponent(boardId)}/assets/from-url`, {
      method: 'POST',
      body: JSON.stringify({ url }),
    }),

  previewLink: async (url: string): Promise<LinkPreviewResult> => {
    const res = await fetch('/api/link-preview', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url }),
    });
    const data = await res.json().catch(() => null);
    if (!data) {
      return {
        ok: false,
        code: 'UNREACHABLE',
        message: 'Could not reach the preview server. Please try again.',
      };
    }
    return data as LinkPreviewResult;
  },
};
