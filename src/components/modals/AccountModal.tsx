import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useBoardStore } from '@/store/useBoardStore';
import { AccessibleDialog } from '../ui/AccessibleDialog';
import { ErrorSummary, type FormErrorItem } from '../ui/ErrorSummary';

const AVATAR_SWATCHES = ['#9E5861', '#4D6B52', '#6A5488', '#8B7020', '#506D80', '#7D5C4B'];

export function AccountModal() {
  const open = useBoardStore((s) => s.accountModalOpen);
  const setOpen = useBoardStore((s) => s.setAccountModalOpen);
  const user = useBoardStore((s) => s.user);
  const updateUserLocal = useBoardStore((s) => s.updateUserLocal);
  const signOut = useBoardStore((s) => s.signOut);
  const showToast = useBoardStore((s) => s.showToast);

  const [displayName, setDisplayName] = useState(user?.displayName ?? '');
  const [avatarColor, setAvatarColor] = useState(user?.avatarColor ?? AVATAR_SWATCHES[0]);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [deletePassword, setDeletePassword] = useState('');
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<FormErrorItem[]>([]);

  useEffect(() => {
    if (!open) return;
    setDisplayName(user?.displayName ?? '');
    setAvatarColor(user?.avatarColor ?? AVATAR_SWATCHES[0]);
    setCurrentPassword('');
    setNewPassword('');
    setDeletePassword('');
    setConfirmDeleteOpen(false);
    setErrors([]);
  }, [open, user]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) {
      setErrors([{ fieldId: 'acct-name', message: 'Display name cannot be empty.' }]);
      return;
    }
    setErrors([]);
    setSaving(true);
    try {
      const res = await api.updateProfile({ displayName: displayName.trim(), avatarColor });
      updateUserLocal(res.user);
      showToast('Profile updated', 'success');
    } catch (err) {
      setErrors([{ message: err instanceof Error ? err.message : 'Could not update profile.' }]);
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPassword || newPassword.length < 8) {
      setErrors([
        { message: 'Enter your current password and a new password (8+ characters).' },
      ]);
      return;
    }
    setErrors([]);
    setSaving(true);
    try {
      await api.changePassword({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      showToast('Password updated (other sessions signed out)', 'success');
    } catch (err) {
      setErrors([{ message: err instanceof Error ? err.message : 'Password change failed.' }]);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (!deletePassword) {
      setErrors([{ message: 'Enter your password to permanently delete your account.' }]);
      return;
    }
    setErrors([]);
    setSaving(true);
    try {
      await api.deleteAccount(deletePassword);
      setOpen(false);
      await signOut();
      showToast('Account deleted', 'info');
    } catch (err) {
      setErrors([{ message: err instanceof Error ? err.message : 'Could not delete account.' }]);
    } finally {
      setSaving(false);
    }
  };

  return (
    <AccessibleDialog
      open={open}
      onClose={() => setOpen(false)}
      title="Account settings"
      description={user?.email}
    >
      <ErrorSummary errors={errors} />

      <form onSubmit={(e) => void handleSaveProfile(e)} className="mb-5 space-y-3">
        <div>
          <label
            htmlFor="acct-name"
            className="mb-1 block text-xs font-semibold uppercase tracking-wider"
            style={{ color: 'var(--color-ink-subtle)' }}
          >
            Display name
          </label>
          <input
            id="acct-name"
            type="text"
            value={displayName}
            maxLength={60}
            onChange={(e) => setDisplayName(e.target.value)}
            className="w-full rounded-xl px-3 py-2 text-sm outline-none"
            style={{
              backgroundColor: 'var(--color-canvas)',
              border: '1px solid var(--color-border-strong)',
              color: 'var(--color-ink)',
            }}
          />
        </div>
        <div>
          <span
            className="mb-1.5 block text-xs font-semibold uppercase tracking-wider"
            style={{ color: 'var(--color-ink-subtle)' }}
          >
            Avatar &amp; cursor color
          </span>
          <div className="flex items-center gap-2">
            {AVATAR_SWATCHES.map((hex) => (
              <button
                key={hex}
                type="button"
                aria-label={`Select color ${hex}`}
                aria-pressed={avatarColor === hex}
                onClick={() => setAvatarColor(hex)}
                className="h-7 w-7 rounded-full"
                style={{
                  backgroundColor: hex,
                  outline: avatarColor === hex ? '2px solid var(--color-ink)' : 'none',
                  outlineOffset: '2px',
                }}
              />
            ))}
          </div>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="min-h-[40px] rounded-xl px-4 text-sm font-semibold text-white"
          style={{ backgroundColor: 'var(--color-ink)' }}
        >
          Save profile
        </button>
      </form>

      <div className="my-4 border-t" style={{ borderColor: 'var(--color-border)' }} />

      <form onSubmit={(e) => void handleChangePassword(e)} className="mb-5 space-y-2.5">
        <span
          className="block text-xs font-semibold uppercase tracking-wider"
          style={{ color: 'var(--color-ink-subtle)' }}
        >
          Change password
        </span>
        <input
          type="password"
          autoComplete="current-password"
          value={currentPassword}
          onChange={(e) => setCurrentPassword(e.target.value)}
          placeholder="Current password"
          aria-label="Current password"
          className="w-full rounded-xl px-3 py-2 text-sm outline-none"
          style={{
            backgroundColor: 'var(--color-canvas)',
            border: '1px solid var(--color-border-strong)',
          }}
        />
        <input
          type="password"
          autoComplete="new-password"
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          placeholder="New password (8+ chars)"
          aria-label="New password"
          className="w-full rounded-xl px-3 py-2 text-sm outline-none"
          style={{
            backgroundColor: 'var(--color-canvas)',
            border: '1px solid var(--color-border-strong)',
          }}
        />
        <button
          type="submit"
          disabled={saving}
          className="min-h-[38px] rounded-xl px-4 text-xs font-semibold"
          style={{
            border: '1px solid var(--color-border-strong)',
            color: 'var(--color-ink)',
          }}
        >
          Update password
        </button>
      </form>

      <div className="my-4 border-t" style={{ borderColor: 'var(--color-border)' }} />

      {!confirmDeleteOpen ? (
        <button
          type="button"
          onClick={() => setConfirmDeleteOpen(true)}
          className="text-xs font-semibold underline"
          style={{ color: 'var(--color-error)' }}
        >
          Delete account &amp; all owned boards
        </button>
      ) : (
        <div
          className="space-y-2.5 rounded-xl p-3"
          style={{ backgroundColor: 'rgba(180,62,62,0.08)' }}
        >
          <p className="m-0 text-xs font-semibold" style={{ color: 'var(--color-error)' }}>
            This permanently deletes your account, boards, and uploaded images.
          </p>
          <input
            type="password"
            value={deletePassword}
            onChange={(e) => setDeletePassword(e.target.value)}
            placeholder="Confirm with your password"
            aria-label="Password to confirm account deletion"
            className="w-full rounded-lg bg-white px-3 py-2 text-sm outline-none"
            style={{ border: '1px solid var(--color-error)' }}
          />
          <div className="flex gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleDeleteAccount()}
              className="min-h-[36px] rounded-lg px-3 text-xs font-semibold text-white"
              style={{ backgroundColor: 'var(--color-error)' }}
            >
              Permanently delete
            </button>
            <button
              type="button"
              onClick={() => setConfirmDeleteOpen(false)}
              className="min-h-[36px] rounded-lg px-3 text-xs font-semibold"
              style={{ color: 'var(--color-ink)' }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </AccessibleDialog>
  );
}
