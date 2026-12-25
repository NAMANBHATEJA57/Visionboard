import { useEffect, useState } from 'react';
import { Check, Copy, Hash, Link as LinkIcon, LockSimple, Trash } from '@phosphor-icons/react';
import { api } from '@/lib/api';
import type { BoardInvite, BoardMember } from '@shared/types';
import { useBoardStore } from '@/store/useBoardStore';
import { AccessibleDialog } from '../ui/AccessibleDialog';
import { ErrorSummary, type FormErrorItem } from '../ui/ErrorSummary';

export function ShareModal() {
  const open = useBoardStore((s) => s.shareOpen);
  const setShareOpen = useBoardStore((s) => s.setShareOpen);
  const boardId = useBoardStore((s) => s.boardId);
  const boardTitle = useBoardStore((s) => s.boardTitle);
  const myRole = useBoardStore((s) => s.myRole);
  const user = useBoardStore((s) => s.user);
  const presence = useBoardStore((s) => s.presence);
  const setMembersStore = useBoardStore((s) => s.setMembers);
  const showToast = useBoardStore((s) => s.showToast);

  const [members, setMembers] = useState<BoardMember[]>([]);
  const [pendingInvites, setPendingInvites] = useState<BoardInvite[]>([]);
  const [inviteMode, setInviteMode] = useState<'link' | 'code'>('link');
  const [inviteRole, setInviteRole] = useState<'editor' | 'viewer'>('editor');
  const [creating, setCreating] = useState(false);
  const [errors, setErrors] = useState<FormErrorItem[]>([]);
  const [lastInviteUrl, setLastInviteUrl] = useState<string | null>(null);
  const [lastInviteId, setLastInviteId] = useState<string | null>(null);
  const [lastInviteRole, setLastInviteRole] = useState<'editor' | 'viewer'>('editor');
  const [lastJoinCode, setLastJoinCode] = useState<string | null>(null);
  const [lastCodeId, setLastCodeId] = useState<string | null>(null);
  const [lastCodeRole, setLastCodeRole] = useState<'editor' | 'viewer'>('editor');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !boardId) return;
    setErrors([]);
    setLastInviteUrl(null);
    setLastInviteId(null);
    setLastJoinCode(null);
    setLastCodeId(null);
    setCopiedKey(null);
    void api
      .listMembers(boardId)
      .then((res) => {
        setMembers(res.members);
        setMembersStore(res.members);
        setPendingInvites(res.pendingInvites);
      })
      .catch(() => {
        setErrors([{ message: 'Could not load collaborators right now.' }]);
      });
  }, [open, boardId, setMembersStore]);

  const onlineUserIds = new Set(presence.map((p) => p.userId));

  const copyText = async (value: string, key: string, toastText?: string) => {
    await navigator.clipboard.writeText(value).catch(() => {});
    setCopiedKey(key);
    if (toastText) showToast(toastText, 'success');
    window.setTimeout(() => {
      setCopiedKey((cur) => (cur === key ? null : cur));
    }, 2000);
  };

  const handleCreateLink = async () => {
    if (!boardId) return;
    setErrors([]);
    setCreating(true);
    try {
      const res = await api.createInviteLink(boardId, inviteRole);
      setPendingInvites((prev) => [res.invite, ...prev]);
      const fullUrl = `${window.location.origin}${res.invitePath}`;
      setLastInviteUrl(fullUrl);
      setLastInviteId(res.invite.id);
      setLastInviteRole(inviteRole);
      await copyText(fullUrl, 'link', 'Invite link created & copied');
    } catch (err) {
      setErrors([
        { message: err instanceof Error ? err.message : 'Could not create invite link.' },
      ]);
    } finally {
      setCreating(false);
    }
  };

  const handleCreateCode = async () => {
    if (!boardId) return;
    setErrors([]);
    setCreating(true);
    try {
      const res = await api.createJoinCode(boardId, inviteRole);
      setPendingInvites((prev) => [res.invite, ...prev]);
      setLastJoinCode(res.code);
      setLastCodeId(res.invite.id);
      setLastCodeRole(inviteRole);
      await copyText(res.code, 'code', `Join code ${res.code} copied`);
    } catch (err) {
      setErrors([
        { message: err instanceof Error ? err.message : 'Could not generate join code.' },
      ]);
    } finally {
      setCreating(false);
    }
  };

  const handleRoleChange = async (member: BoardMember, nextRole: 'editor' | 'viewer') => {
    if (!boardId || member.role === nextRole) return;
    try {
      const res = await api.updateMemberRole(boardId, member.userId, nextRole);
      setMembers(res.members);
      setMembersStore(res.members);
      showToast(
        `${member.displayName} is now ${nextRole === 'viewer' ? 'view-only' : 'an editor'}`,
        'success',
      );
    } catch (err) {
      setErrors([{ message: err instanceof Error ? err.message : 'Could not update role.' }]);
    }
  };

  const handleRemoveMember = async (member: BoardMember) => {
    if (!boardId) return;
    try {
      const res = await api.removeMember(boardId, member.userId);
      setMembers(res.members);
      setMembersStore(res.members);
      showToast(`Removed ${member.displayName} from this board`, 'info');
    } catch (err) {
      setErrors([{ message: err instanceof Error ? err.message : 'Could not remove member.' }]);
    }
  };

  const handleRevokeInvite = async (inv: BoardInvite) => {
    if (!boardId) return;
    try {
      await api.cancelInvite(boardId, inv.id);
      setPendingInvites((prev) => prev.filter((i) => i.id !== inv.id));
      if (lastInviteId === inv.id) {
        setLastInviteUrl(null);
        setLastInviteId(null);
      }
      if (lastCodeId === inv.id) {
        setLastJoinCode(null);
        setLastCodeId(null);
      }
      showToast(inv.invitedEmail === '*code' ? 'Join code revoked' : 'Invite link revoked', 'info');
    } catch {
      showToast('Could not revoke invite.', 'error');
    }
  };

  const formatExpiry = (ts: number) =>
    new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

  return (
    <AccessibleDialog
      open={open}
      onClose={() => setShareOpen(false)}
      title={`Share “${boardTitle}”`}
      description="Boards are private by default. Invite collaborators with a link or a short join code."
    >
      <ErrorSummary errors={errors} />

      {myRole === 'owner' ? (
        <div className="mb-5">
          {/* Invite method & access role row */}
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <div
              role="tablist"
              aria-label="Invite method"
              className="flex rounded-full p-0.5"
              style={{ backgroundColor: 'var(--color-canvas)', border: '1px solid var(--color-border)' }}
            >
              {(
                [
                  { id: 'link', label: 'Link', icon: <LinkIcon size={13} aria-hidden="true" /> },
                  { id: 'code', label: 'Code', icon: <Hash size={13} aria-hidden="true" /> },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  role="tab"
                  aria-selected={inviteMode === m.id}
                  onClick={() => setInviteMode(m.id)}
                  className="inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-semibold transition-colors"
                  style={{
                    backgroundColor: inviteMode === m.id ? 'var(--color-paper)' : 'transparent',
                    color: inviteMode === m.id ? 'var(--color-ink)' : 'var(--color-ink-muted)',
                    boxShadow: inviteMode === m.id ? '0 1px 2px rgba(46,42,38,0.08)' : 'none',
                  }}
                >
                  {m.icon}
                  {m.label}
                </button>
              ))}
            </div>

            <div
              role="group"
              aria-label="Invite access level"
              className="flex rounded-full p-0.5"
              style={{ backgroundColor: 'var(--color-canvas)', border: '1px solid var(--color-border)' }}
            >
              {(['editor', 'viewer'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  aria-pressed={inviteRole === r}
                  onClick={() => setInviteRole(r)}
                  className="rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors"
                  style={{
                    backgroundColor: inviteRole === r ? 'var(--color-ink)' : 'transparent',
                    color: inviteRole === r ? 'var(--color-on-ink)' : 'var(--color-ink-muted)',
                  }}
                >
                  {r === 'editor' ? 'Can edit' : 'Can view'}
                </button>
              ))}
            </div>
          </div>

          {inviteMode === 'link' ? (
            lastInviteUrl ? (
              <div
                className="rounded-xl p-3"
                style={{ backgroundColor: 'var(--color-pastel-sage)', color: 'var(--color-ink)' }}
              >
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={lastInviteUrl}
                    aria-label="Shareable invite link"
                    onFocus={(e) => e.currentTarget.select()}
                    className="min-w-0 flex-1 rounded-lg bg-white/90 px-2.5 py-2 text-xs outline-none"
                    style={{ color: 'var(--color-ink)' }}
                  />
                  <button
                    type="button"
                    onClick={() => void copyText(lastInviteUrl, 'link')}
                    className="flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold text-white"
                    style={{ backgroundColor: 'var(--color-accent-sage)' }}
                  >
                    {copiedKey === 'link' ? (
                      <Check size={14} aria-hidden="true" />
                    ) : (
                      <Copy size={14} aria-hidden="true" />
                    )}
                    {copiedKey === 'link' ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <div
                  className="mt-2 flex items-center justify-between gap-2 text-[11px]"
                  style={{ color: 'var(--color-ink-muted)' }}
                >
                  <span>
                    {lastInviteRole === 'viewer' ? 'View-only link' : 'Editor link'} · Expires in 7 days
                  </span>
                  <button
                    type="button"
                    disabled={creating}
                    onClick={() => void handleCreateLink()}
                    className="shrink-0 font-semibold underline"
                    style={{ color: 'var(--color-ink)' }}
                  >
                    New link
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                disabled={creating}
                onClick={() => void handleCreateLink()}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition-opacity hover:opacity-90 disabled:opacity-60"
                style={{ backgroundColor: 'var(--color-ink)', color: 'var(--color-on-ink)' }}
              >
                <LinkIcon size={17} weight="bold" aria-hidden="true" />
                {creating
                  ? 'Creating invite link…'
                  : inviteRole === 'viewer'
                    ? 'Create view-only link'
                    : 'Create editor invite link'}
              </button>
            )
          ) : lastJoinCode ? (
            <div
              className="rounded-xl p-3"
              style={{ backgroundColor: 'var(--color-pastel-lavender)', color: 'var(--color-ink)' }}
            >
              <div className="flex items-center justify-between gap-3">
                <span
                  aria-label={`Join code ${lastJoinCode}`}
                  className="select-all font-mono text-xl font-bold tracking-[0.16em]"
                  style={{ color: 'var(--color-ink)' }}
                >
                  {lastJoinCode}
                </span>
                <button
                  type="button"
                  onClick={() => void copyText(lastJoinCode, 'code')}
                  className="flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold text-white"
                  style={{ backgroundColor: 'var(--color-accent-lavender)' }}
                >
                  {copiedKey === 'code' ? (
                    <Check size={14} aria-hidden="true" />
                  ) : (
                    <Copy size={14} aria-hidden="true" />
                  )}
                  {copiedKey === 'code' ? 'Copied' : 'Copy'}
                </button>
              </div>
              <div
                className="mt-2 flex items-center justify-between gap-2 text-[11px]"
                style={{ color: 'var(--color-ink-muted)' }}
              >
                <span>
                  {lastCodeRole === 'viewer' ? 'View-only code' : 'Editor code'} · Enter in board menu → Join
                </span>
                <button
                  type="button"
                  disabled={creating}
                  onClick={() => void handleCreateCode()}
                  className="shrink-0 font-semibold underline"
                  style={{ color: 'var(--color-ink)' }}
                >
                  New code
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              disabled={creating}
              onClick={() => void handleCreateCode()}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition-opacity hover:opacity-90 disabled:opacity-60"
              style={{ backgroundColor: 'var(--color-ink)', color: 'var(--color-on-ink)' }}
            >
              <Hash size={17} weight="bold" aria-hidden="true" />
              {creating
                ? 'Generating code…'
                : inviteRole === 'viewer'
                  ? 'Generate view-only code'
                  : 'Generate editor join code'}
            </button>
          )}
        </div>
      ) : (
        <div
          className="mb-4 flex items-center gap-2 rounded-xl p-3 text-xs"
          style={{ backgroundColor: 'var(--color-canvas)', color: 'var(--color-ink-muted)' }}
        >
          <LockSimple size={16} aria-hidden="true" className="shrink-0" />
          Only the board owner can create invite links, join codes, or remove collaborators.
        </div>
      )}

      {/* Active Members */}
      <div>
        <h3
          className="mb-2 text-xs font-semibold uppercase tracking-wider"
          style={{ color: 'var(--color-ink-subtle)' }}
        >
          People with access ({members.length})
        </h3>
        <ul className="m-0 list-none space-y-2 p-0">
          {members.map((m) => {
            const isOnline = onlineUserIds.has(m.userId);
            const isSelf = m.userId === user?.id;
            return (
              <li
                key={m.userId}
                className="flex items-center justify-between gap-3 rounded-xl p-2.5"
                style={{
                  backgroundColor: 'var(--color-canvas)',
                  border: '1px solid var(--color-border)',
                }}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <div className="relative shrink-0">
                    <span
                      className="flex h-9 w-9 items-center justify-center rounded-full text-xs font-bold text-white"
                      style={{ backgroundColor: m.avatarColor }}
                    >
                      {m.displayName.slice(0, 2).toUpperCase()}
                    </span>
                    {isOnline && (
                      <span
                        title="Viewing now"
                        className="absolute right-0 bottom-0 h-2.5 w-2.5 rounded-full ring-2 ring-[#FBF8F3]"
                        style={{ backgroundColor: 'var(--color-saved)' }}
                      />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="m-0 truncate text-sm font-semibold" style={{ color: 'var(--color-ink)' }}>
                      {m.displayName} {isSelf ? '(you)' : ''}
                    </p>
                    <p className="m-0 truncate text-xs" style={{ color: 'var(--color-ink-subtle)' }}>
                      {m.email}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  {myRole === 'owner' && m.role !== 'owner' ? (
                    <select
                      aria-label={`Access level for ${m.displayName}`}
                      value={m.role}
                      onChange={(e) =>
                        void handleRoleChange(m, e.target.value as 'editor' | 'viewer')
                      }
                      className="rounded-full px-2.5 py-1 text-[11px] font-semibold outline-none"
                      style={{
                        backgroundColor:
                          m.role === 'viewer'
                            ? 'var(--color-pastel-mist)'
                            : 'var(--color-pastel-lavender)',
                        color: 'var(--color-ink)',
                        border: '1px solid var(--color-border)',
                      }}
                    >
                      <option value="editor">Editor</option>
                      <option value="viewer">Viewer</option>
                    </select>
                  ) : (
                    <span
                      className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize"
                      style={{
                        backgroundColor:
                          m.role === 'owner'
                            ? 'var(--color-pastel-butter)'
                            : m.role === 'viewer'
                              ? 'var(--color-pastel-mist)'
                              : 'var(--color-pastel-lavender)',
                        color: 'var(--color-ink)',
                      }}
                    >
                      {m.role}
                    </span>
                  )}
                  {myRole === 'owner' && m.role !== 'owner' && (
                    <button
                      type="button"
                      onClick={() => void handleRemoveMember(m)}
                      aria-label={`Remove ${m.displayName}'s access`}
                      className="flex h-8 w-8 items-center justify-center rounded-lg transition-colors hover:bg-red-50"
                      style={{ color: 'var(--color-error)' }}
                    >
                      <Trash size={16} aria-hidden="true" />
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      {/* Active invite links & join codes */}
      {myRole === 'owner' && pendingInvites.length > 0 && (
        <div className="mt-4">
          <h3
            className="mb-2 text-xs font-semibold uppercase tracking-wider"
            style={{ color: 'var(--color-ink-subtle)' }}
          >
            Active invites ({pendingInvites.length})
          </h3>
          <ul className="m-0 list-none space-y-1.5 p-0">
            {pendingInvites.map((inv) => {
              const isCode = inv.invitedEmail === '*code';
              return (
                <li
                  key={inv.id}
                  className="flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs"
                  style={{
                    backgroundColor: 'var(--color-pastel-cream)',
                    color: 'var(--color-ink)',
                  }}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold capitalize"
                      style={{
                        backgroundColor:
                          inv.role === 'viewer'
                            ? 'var(--color-pastel-mist)'
                            : 'var(--color-pastel-lavender)',
                        color: 'var(--color-ink)',
                      }}
                    >
                      {inv.role}
                    </span>
                    {isCode && inv.joinCode ? (
                      <span className="truncate font-mono font-bold tracking-wider">
                        {inv.joinCode}
                      </span>
                    ) : (
                      <span className="truncate font-medium">
                        {inv.invitedEmail === '*'
                          ? `Link · expires ${formatExpiry(inv.expiresAt)}`
                          : inv.invitedEmail}
                      </span>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {isCode && inv.joinCode && (
                      <button
                        type="button"
                        onClick={() => void copyText(inv.joinCode!, inv.id, `Copied ${inv.joinCode}`)}
                        className="font-semibold underline"
                        style={{ color: 'var(--color-ink)' }}
                      >
                        {copiedKey === inv.id ? 'Copied' : 'Copy'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleRevokeInvite(inv)}
                      className="font-semibold underline"
                      style={{ color: 'var(--color-error)' }}
                    >
                      Revoke
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </AccessibleDialog>
  );
}
