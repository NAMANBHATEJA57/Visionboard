import { useRef, useState } from 'react';
import {
  Link as LinkIcon,
  SpinnerGap,
  UploadSimple,
  WarningCircle,
  X,
} from '@phosphor-icons/react';
import { api } from '@/lib/api';
import type { ImageFrameStyle, LinkPreviewSuccess } from '@shared/types';
import { useBoardStore } from '@/store/useBoardStore';

interface PhotoPopoverProps {
  getViewportCenter: () => { x: number; y: number };
  onClose: () => void;
}

export function PhotoPopover({ getViewportCenter, onClose }: PhotoPopoverProps) {
  const boardId = useBoardStore((s) => s.boardId);
  const isGuestPreview = useBoardStore((s) => s.isGuestPreview);
  const addItem = useBoardStore((s) => s.addItem);
  const setActiveTool = useBoardStore((s) => s.setActiveTool);
  const showToast = useBoardStore((s) => s.showToast);

  const [tab, setTab] = useState<'upload' | 'link'>('upload');
  const [frameStyle, setFrameStyle] = useState<ImageFrameStyle>('print');
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [linkUrl, setLinkUrl] = useState('');
  const [previewLoading, setPreviewLoading] = useState(false);
  const [preview, setPreview] = useState<LinkPreviewSuccess | null>(null);
  const [linkError, setLinkError] = useState<string | null>(null);
  const [addingLink, setAddingLink] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const placeImage = (params: {
    src: string;
    assetId?: string;
    externalUrl?: string;
    naturalWidth: number;
    naturalHeight: number;
    alt: string;
  }) => {
    const center = getViewportCenter();
    const maxDim = frameStyle === 'poster' ? 280 : 230;
    const ratio = params.naturalHeight / Math.max(1, params.naturalWidth);
    const width = ratio > 1 ? Math.round(maxDim / ratio) : maxDim;
    const clampedW = Math.max(180, Math.min(300, width));
    const imageH = Math.round(clampedW * ratio);
    const height = frameStyle === 'polaroid' ? imageH + 44 : frameStyle === 'print' ? imageH + 16 : imageH;

    addItem(
      'image',
      {
        src: params.src,
        assetId: params.assetId,
        externalUrl: params.externalUrl,
        frameStyle,
        stickerShape: frameStyle === 'sticker' ? 'auto' : undefined,
        stickerBorder: frameStyle === 'sticker' ? 'medium' : undefined,
        caption: '',
        captionFont: 'hand',
        tape: frameStyle === 'poster' ? 'top' : frameStyle === 'print' ? 'corners' : 'none',
        tapeColor: frameStyle === 'polaroid' ? 'blush' : 'cream',
        alt: params.alt,
        naturalWidth: params.naturalWidth,
        naturalHeight: params.naturalHeight,
      },
      {
        x: center.x - clampedW / 2 + (Math.random() - 0.5) * 32,
        y: center.y - height / 2 + (Math.random() - 0.5) * 32,
        width: clampedW,
        height,
        rotation: Number(((Math.random() - 0.5) * 6).toFixed(1)),
      },
    );
    setActiveTool('select');
    onClose();
  };

  const handleFileChange = async (file: File | undefined) => {
    if (!file) return;
    setUploadError(null);
    if (!file.type.startsWith('image/') || file.type === 'image/svg+xml') {
      setUploadError('Choose a JPG, PNG, WebP, or GIF image (SVG files are blocked for security).');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setUploadError('That image is over 10 MB. Please choose a smaller file.');
      return;
    }

    setUploading(true);
    try {
      if (isGuestPreview || !boardId) {
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = () => reject(new Error('Could not read file.'));
          reader.readAsDataURL(file);
        });
        const dims = await new Promise<{ w: number; h: number }>((resolve) => {
          const img = new Image();
          img.onload = () => resolve({ w: img.naturalWidth || 900, h: img.naturalHeight || 900 });
          img.onerror = () => resolve({ w: 900, h: 900 });
          img.src = dataUrl;
        });
        placeImage({
          src: dataUrl,
          naturalWidth: dims.w,
          naturalHeight: dims.h,
          alt: file.name,
        });
        return;
      }

      const uploaded = await api.uploadAsset(boardId, file);
      placeImage({
        src: uploaded.url,
        assetId: uploaded.id,
        naturalWidth: uploaded.width,
        naturalHeight: uploaded.height,
        alt: file.name,
      });
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleLoadPreview = async () => {
    const trimmed = linkUrl.trim();
    if (!trimmed) {
      setLinkError('Paste an image URL starting with https://.');
      return;
    }
    setPreview(null);
    setLinkError(null);
    setPreviewLoading(true);
    try {
      const res = await api.previewLink(trimmed);
      if (!res.ok) {
        setLinkError(res.message);
        return;
      }
      setPreview(res);
    } catch {
      setLinkError('Could not preview that link right now. Please try again.');
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleConfirmLink = async () => {
    if (!preview) return;
    setAddingLink(true);
    setLinkError(null);
    try {
      if (isGuestPreview || !boardId) {
        placeImage({
          src: preview.dataUrl,
          externalUrl: preview.url,
          naturalWidth: preview.width ?? 900,
          naturalHeight: preview.height ?? 900,
          alt: 'Linked image',
        });
        return;
      }

      const cached = await api.cacheLinkedImage(boardId, preview.url);
      placeImage({
        src: cached.url,
        assetId: cached.id,
        externalUrl: preview.url,
        naturalWidth: cached.width,
        naturalHeight: cached.height,
        alt: 'Linked image',
      });
      showToast('Image saved to your board', 'success');
    } catch (err) {
      setLinkError(err instanceof Error ? err.message : 'Could not add that image.');
    } finally {
      setAddingLink(false);
    }
  };

  return (
    <div
      className="absolute bottom-[calc(100%+12px)] left-1/2 w-[min(340px,calc(100vw-24px))] -translate-x-1/2 lg:top-1/2 lg:bottom-auto lg:left-[calc(100%+12px)] lg:w-[320px] lg:translate-x-0 lg:-translate-y-1/2"
      style={{ zIndex: 'var(--z-popover)' }}
    >
      <div
        role="dialog"
        aria-label="Add photo"
        className="popover-enter modal-scroll max-h-[calc(100dvh-110px)] rounded-2xl p-4 lg:max-h-[calc(100dvh-32px)]"
        style={{
          backgroundColor: 'var(--color-paper)',
          border: '1px solid var(--color-border)',
          boxShadow: 'var(--shadow-modal)',
        }}
      >
      <div className="mb-3 flex items-center justify-between">
        <span className="text-sm font-bold" style={{ color: 'var(--color-ink)' }}>
          Add photo
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close photo picker"
          className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-black/5"
          style={{ color: 'var(--color-ink-muted)' }}
        >
          <X size={16} aria-hidden="true" />
        </button>
      </div>

      {/* Style selector */}
      <div className="mb-3">
        <span
          className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider"
          style={{ color: 'var(--color-ink-subtle)' }}
        >
          Frame style
        </span>
        <div className="grid grid-cols-4 gap-1.5">
          {(['poster', 'print', 'polaroid', 'sticker'] as ImageFrameStyle[]).map((style) => (
            <button
              key={style}
              type="button"
              aria-pressed={frameStyle === style}
              onClick={() => setFrameStyle(style)}
              className="min-h-[34px] rounded-lg px-1 text-xs font-semibold transition-colors"
              style={{
                backgroundColor: frameStyle === style ? 'var(--color-ink)' : 'var(--color-canvas)',
                color: frameStyle === style ? 'var(--color-on-ink)' : 'var(--color-ink)',
                border: '1px solid var(--color-border)',
              }}
            >
              {style === 'poster'
                ? 'Poster'
                : style === 'print'
                  ? 'Print'
                  : style === 'polaroid'
                    ? 'Polaroid'
                    : 'Sticker'}
            </button>
          ))}
        </div>
      </div>

      {/* Source tabs */}
      <div
        className="mb-3 grid grid-cols-2 rounded-xl p-1"
        style={{ backgroundColor: 'var(--color-canvas)' }}
      >
        <button
          type="button"
          aria-pressed={tab === 'upload'}
          onClick={() => setTab('upload')}
          className="flex min-h-[34px] items-center justify-center gap-1.5 rounded-lg text-xs font-semibold"
          style={{
            backgroundColor: tab === 'upload' ? 'var(--color-paper)' : 'transparent',
            color: 'var(--color-ink)',
            boxShadow: tab === 'upload' ? '0 1px 3px rgba(46,42,38,0.08)' : 'none',
          }}
        >
          <UploadSimple size={14} aria-hidden="true" />
          Upload
        </button>
        <button
          type="button"
          aria-pressed={tab === 'link'}
          onClick={() => setTab('link')}
          className="flex min-h-[34px] items-center justify-center gap-1.5 rounded-lg text-xs font-semibold"
          style={{
            backgroundColor: tab === 'link' ? 'var(--color-paper)' : 'transparent',
            color: 'var(--color-ink)',
            boxShadow: tab === 'link' ? '0 1px 3px rgba(46,42,38,0.08)' : 'none',
          }}
        >
          <LinkIcon size={14} aria-hidden="true" />
          Image link
        </button>
      </div>

      {tab === 'upload' ? (
        <div>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            className="sr-only"
            aria-label="Choose image file to upload"
            onChange={(e) => {
              void handleFileChange(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            className="flex min-h-[110px] w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed px-4 py-5 text-center transition-colors hover:bg-black/[0.02]"
            style={{
              borderColor: 'var(--color-border-strong)',
              color: 'var(--color-ink)',
            }}
          >
            {uploading ? (
              <SpinnerGap size={24} className="animate-spin" aria-hidden="true" />
            ) : (
              <UploadSimple size={24} aria-hidden="true" style={{ color: 'var(--color-ink-muted)' }} />
            )}
            <span className="text-sm font-semibold">
              {uploading ? 'Uploading image…' : 'Choose an image from device'}
            </span>
            <span className="text-[11px]" style={{ color: 'var(--color-ink-subtle)' }}>
              JPG, PNG, WebP, or GIF up to 10 MB
            </span>
          </button>
          {uploadError && (
            <div
              role="alert"
              className="mt-2.5 flex items-start gap-2 rounded-lg p-2.5 text-xs"
              style={{
                backgroundColor: 'rgba(180,62,62,0.08)',
                color: 'var(--color-error)',
              }}
            >
              <WarningCircle size={15} weight="fill" className="mt-0.5 shrink-0" aria-hidden="true" />
              <span>{uploadError}</span>
            </div>
          )}
        </div>
      ) : (
        <div>
          <label
            htmlFor="photo-link-input"
            className="mb-1 block text-xs font-semibold"
            style={{ color: 'var(--color-ink-muted)' }}
          >
            Direct image URL
          </label>
          <div className="flex gap-1.5">
            <input
              id="photo-link-input"
              type="url"
              value={linkUrl}
              onChange={(e) => {
                setLinkUrl(e.target.value);
                if (linkError) setLinkError(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void handleLoadPreview();
                }
              }}
              placeholder="https://example.com/photo.jpg"
              className="min-w-0 flex-1 rounded-xl px-3 py-2 text-sm outline-none"
              style={{
                backgroundColor: 'var(--color-canvas)',
                border: '1px solid var(--color-border-strong)',
                color: 'var(--color-ink)',
              }}
            />
            <button
              type="button"
              disabled={previewLoading}
              onClick={() => void handleLoadPreview()}
              className="min-h-[40px] shrink-0 rounded-xl px-3 text-xs font-semibold transition-opacity hover:opacity-90 disabled:opacity-60"
              style={{ backgroundColor: 'var(--color-ink)', color: 'var(--color-on-ink)' }}
            >
              {previewLoading ? 'Loading…' : 'Preview'}
            </button>
          </div>

          {linkError && (
            <div
              role="alert"
              className="mt-2.5 flex items-start gap-2 rounded-lg p-2.5 text-xs leading-relaxed"
              style={{
                backgroundColor: 'rgba(180,62,62,0.08)',
                color: 'var(--color-error)',
              }}
            >
              <WarningCircle size={15} weight="fill" className="mt-0.5 shrink-0" aria-hidden="true" />
              <span>{linkError}</span>
            </div>
          )}

          {preview && (
            <div className="mt-3">
              <div
                className="relative mb-2 flex h-[136px] w-full items-center justify-center overflow-hidden rounded-xl p-2"
                style={{
                  backgroundColor: 'var(--color-canvas)',
                  border: '1px solid var(--color-border)',
                }}
              >
                <img
                  src={preview.dataUrl}
                  alt="Preview of linked image"
                  className="max-h-full max-w-full rounded object-contain shadow-sm"
                />
              </div>
              <div className="mb-2 flex items-center justify-between text-[11px] tabular-nums" style={{ color: 'var(--color-ink-subtle)' }}>
                <span>
                  {preview.width && preview.height
                    ? `${preview.width} × ${preview.height}px`
                    : preview.mimeType}
                </span>
                <span>{Math.round(preview.byteSize / 1024)} KB</span>
              </div>
              <button
                type="button"
                disabled={addingLink}
                onClick={() => void handleConfirmLink()}
                className="flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl text-sm font-semibold transition-opacity hover:opacity-90 disabled:opacity-60"
                style={{ backgroundColor: 'var(--color-accent-sage)', color: '#FFFFFF' }}
              >
                {addingLink ? 'Adding to board…' : 'Add image to board'}
              </button>
            </div>
          )}
        </div>
      )}
      </div>
    </div>
  );
}
