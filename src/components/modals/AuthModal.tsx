import { useEffect, useState } from 'react';
import { api, ApiError } from '@/lib/api';
import { useBoardStore } from '@/store/useBoardStore';
import { CutoutTitle } from '../pieces/CutoutTitle';
import { AccessibleDialog } from '../ui/AccessibleDialog';
import { ErrorSummary, type FormErrorItem } from '../ui/ErrorSummary';

export function AuthModal() {
  const open = useBoardStore((s) => s.authModalOpen);
  const initialMode = useBoardStore((s) => s.authModalMode);
  const guestDirty = useBoardStore((s) => s.guestDirty);
  const boardTitle = useBoardStore((s) => s.boardTitle);
  const closeAuthModal = useBoardStore((s) => s.closeAuthModal);
  const handleAuthSuccess = useBoardStore((s) => s.handleAuthSuccess);
  const getClaimableItems = useBoardStore((s) => s.getClaimableItems);
  const showToast = useBoardStore((s) => s.showToast);

  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [keepSampleEdits, setKeepSampleEdits] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<FormErrorItem[]>([]);

  useEffect(() => {
    setMode(initialMode);
    setErrors([]);
  }, [initialMode, open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: FormErrorItem[] = [];
    if (mode === 'register' && !displayName.trim()) {
      nextErrors.push({ fieldId: 'auth-name', message: 'Please enter your name.' });
    }
    if (!email.trim() || !email.includes('@')) {
      nextErrors.push({ fieldId: 'auth-email', message: 'Enter a valid email address.' });
    }
    if (password.length < (mode === 'register' ? 8 : 1)) {
      nextErrors.push({
        fieldId: 'auth-password',
        message:
          mode === 'register'
            ? 'Password must be at least 8 characters.'
            : 'Please enter your password.',
      });
    }
    if (nextErrors.length > 0) {
      setErrors(nextErrors);
      return;
    }

    setErrors([]);
    setSubmitting(true);
    try {
      if (mode === 'register') {
        const claim = guestDirty && keepSampleEdits ? getClaimableItems() : undefined;
        // Split inline data:image/* photos out so register JSON stays tiny and photos upload as real files
        const directItems = claim?.filter(
          (item) =>
            !(
              item.type === 'image' &&
              typeof item.props.src === 'string' &&
              item.props.src.startsWith('data:image/')
            ),
        );
        const dataImageItems =
          claim?.filter(
            (item) =>
              item.type === 'image' &&
              typeof item.props.src === 'string' &&
              item.props.src.startsWith('data:image/'),
          ) ?? [];

        const res = await api.register({
          email: email.trim(),
          password,
          displayName: displayName.trim(),
          claimItems: directItems,
          claimTitle: claim ? boardTitle : undefined,
        });

        let failedUploads = 0;
        for (const imgItem of dataImageItems) {
          try {
            const dataUrl = String(imgItem.props.src);
            const blob = await fetch(dataUrl).then((r) => r.blob());
            const ext = blob.type.split('/')[1]?.replace('jpeg', 'jpg') || 'png';
            const file = new File([blob], `guest-image.${ext}`, { type: blob.type || 'image/png' });
            const uploaded = await api.uploadAsset(res.initialBoardId, file);
            await api.createItemRest(res.initialBoardId, {
              ...imgItem,
              props: {
                ...imgItem.props,
                src: uploaded.url,
                assetId: uploaded.id,
                naturalWidth:
                  typeof imgItem.props.naturalWidth === 'number' && imgItem.props.naturalWidth > 0
                    ? imgItem.props.naturalWidth
                    : uploaded.width,
                naturalHeight:
                  typeof imgItem.props.naturalHeight === 'number' && imgItem.props.naturalHeight > 0
                    ? imgItem.props.naturalHeight
                    : uploaded.height,
              },
            });
          } catch {
            failedUploads++;
          }
        }

        await handleAuthSuccess(res.user, res.boards, res.initialBoardId);
        if (failedUploads > 0) {
          showToast(
            `${failedUploads} sample photo${failedUploads > 1 ? 's' : ''} could not be uploaded.`,
            'info',
          );
        }
      } else {
        const res = await api.login({ email: email.trim(), password });
        await handleAuthSuccess(res.user, res.boards);
      }
      setPassword('');
    } catch (err) {
      if (err instanceof ApiError) {
        const list: FormErrorItem[] = [];
        if (err.fieldErrors) {
          for (const [k, v] of Object.entries(err.fieldErrors)) {
            list.push({
              fieldId: k === 'email' ? 'auth-email' : k === 'password' ? 'auth-password' : undefined,
              message: v,
            });
          }
        }
        if (list.length === 0) list.push({ message: err.message });
        setErrors(list);
      } else {
        setErrors([{ message: 'Something went wrong. Please try again.' }]);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AccessibleDialog
      open={open}
      onClose={closeAuthModal}
      title={mode === 'register' ? 'Save your collage' : 'Welcome back'}
      description={
        mode === 'register'
          ? 'Create a private account to save multiple boards, keep uploads, and invite collaborators.'
          : 'Sign in to access your private and shared vision boards.'
      }
    >
      <div className="mb-4 flex max-w-full justify-center overflow-hidden py-1">
        <CutoutTitle text="Vision board 2027" seed={9102} size="sm" />
      </div>

      {/* Mode toggle */}
      <div
        className="mb-4 grid grid-cols-2 rounded-xl p-1"
        style={{ backgroundColor: 'var(--color-canvas)' }}
      >
        <button
          type="button"
          aria-pressed={mode === 'login'}
          onClick={() => {
            setMode('login');
            setErrors([]);
          }}
          className="min-h-[38px] rounded-lg text-sm font-semibold"
          style={{
            backgroundColor: mode === 'login' ? 'var(--color-paper)' : 'transparent',
            color: 'var(--color-ink)',
            boxShadow: mode === 'login' ? '0 1px 3px rgba(46,42,38,0.08)' : 'none',
          }}
        >
          Sign in
        </button>
        <button
          type="button"
          aria-pressed={mode === 'register'}
          onClick={() => {
            setMode('register');
            setErrors([]);
          }}
          className="min-h-[38px] rounded-lg text-sm font-semibold"
          style={{
            backgroundColor: mode === 'register' ? 'var(--color-paper)' : 'transparent',
            color: 'var(--color-ink)',
            boxShadow: mode === 'register' ? '0 1px 3px rgba(46,42,38,0.08)' : 'none',
          }}
        >
          Create account
        </button>
      </div>

      <ErrorSummary errors={errors} />

      <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-3.5">
        {mode === 'register' && (
          <div>
            <label
              htmlFor="auth-name"
              className="mb-1 block text-xs font-semibold"
              style={{ color: 'var(--color-ink-muted)' }}
            >
              Display name
            </label>
            <input
              id="auth-name"
              type="text"
              autoComplete="name"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="e.g. Maya Lin"
              className="w-full rounded-xl px-3.5 py-2.5 text-sm outline-none"
              style={{
                backgroundColor: 'var(--color-canvas)',
                border: '1px solid var(--color-border-strong)',
                color: 'var(--color-ink)',
              }}
            />
          </div>
        )}

        <div>
          <label
            htmlFor="auth-email"
            className="mb-1 block text-xs font-semibold"
            style={{ color: 'var(--color-ink-muted)' }}
          >
            Email
          </label>
          <input
            id="auth-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="w-full rounded-xl px-3.5 py-2.5 text-sm outline-none"
            style={{
              backgroundColor: 'var(--color-canvas)',
              border: '1px solid var(--color-border-strong)',
              color: 'var(--color-ink)',
            }}
          />
        </div>

        <div>
          <label
            htmlFor="auth-password"
            className="mb-1 block text-xs font-semibold"
            style={{ color: 'var(--color-ink-muted)' }}
          >
            Password
          </label>
          <input
            id="auth-password"
            type="password"
            autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={mode === 'register' ? 'At least 8 characters' : 'Your password'}
            className="w-full rounded-xl px-3.5 py-2.5 text-sm outline-none"
            style={{
              backgroundColor: 'var(--color-canvas)',
              border: '1px solid var(--color-border-strong)',
              color: 'var(--color-ink)',
            }}
          />
        </div>

        {mode === 'register' && guestDirty && (
          <label className="flex cursor-pointer items-center gap-2.5 pt-1 text-xs" style={{ color: 'var(--color-ink-muted)' }}>
            <input
              type="checkbox"
              checked={keepSampleEdits}
              onChange={(e) => setKeepSampleEdits(e.target.checked)}
              className="h-4 w-4 accent-[#2E2A26]"
            />
            Keep my edits from the sample board as my first saved board
          </label>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="mt-2 min-h-[44px] w-full rounded-xl text-sm font-semibold transition-opacity hover:opacity-90 disabled:opacity-60"
          style={{
            backgroundColor: 'var(--color-ink)',
            color: 'var(--color-on-ink)',
          }}
        >
          {submitting
            ? mode === 'register'
              ? 'Creating account…'
              : 'Signing in…'
            : mode === 'register'
              ? 'Create account & save'
              : 'Sign in'}
        </button>
      </form>
    </AccessibleDialog>
  );
}
