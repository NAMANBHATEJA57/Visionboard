import { useEffect, useRef, useState } from 'react';
import type { ImageFilter, ImageItemProps, PolaroidTint } from '@shared/types';
import { StickerImage } from './StickerImage';
import { WashiTape } from './WashiTape';

const FILTER_CSS: Record<ImageFilter, string> = {
  none: 'none',
  warm35: 'sepia(0.16) saturate(1.08) contrast(1.04) brightness(1.02)',
  matte: 'contrast(0.91) saturate(0.86) brightness(1.05)',
  bw: 'grayscale(1) contrast(1.08) brightness(1.03)',
  fade: 'contrast(0.85) brightness(1.08) saturate(0.76)',
};

const POLAROID_BG: Record<PolaroidTint, string> = {
  white: 'var(--color-polaroid-frame)',
  cream: '#F6EFE2',
  blush: '#F6E7E8',
};

interface ImagePieceProps {
  props: ImageItemProps;
  width: number;
  height: number;
  itemId: string;
  isDragging: boolean;
  isEditing: boolean;
  onStartEdit: () => void;
  onCommitCaption: (caption: string) => void;
}

export function ImagePiece({
  props,
  width,
  height,
  isDragging,
  isEditing,
  onStartEdit,
  onCommitCaption,
}: ImagePieceProps) {
  const [draftCaption, setDraftCaption] = useState(props.caption);
  const [broken, setBroken] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setDraftCaption(props.caption);
  }, [props.caption]);

  useEffect(() => {
    setBroken(false);
  }, [props.src]);

  useEffect(() => {
    if (isEditing && props.frameStyle === 'polaroid') {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [isEditing, props.frameStyle]);

  const seed = props.src.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 17);
  const shadowClass = isDragging ? 'piece-shadow-drag' : 'piece-shadow-rest';
  const cssFilter = FILTER_CSS[props.filter ?? 'none'];

  const imgEl = broken ? (
    <div
      className="flex h-full w-full flex-col items-center justify-center gap-1 p-3 text-center text-xs"
      style={{ backgroundColor: 'var(--color-pastel-cream)', color: 'var(--color-ink-muted)' }}
    >
      <span className="font-semibold">Image unavailable</span>
      <span>Link failed to load</span>
    </div>
  ) : (
    <img
      src={props.src}
      alt={props.alt || props.caption || 'Vision board image'}
      draggable={false}
      onError={() => setBroken(true)}
      className="block h-full w-full select-none object-cover"
      style={{ filter: cssFilter === 'none' ? undefined : cssFilter }}
      loading="eager"
      decoding="async"
    />
  );

  if (props.frameStyle === 'polaroid') {
    return (
      <div
        className={`paper-grain relative flex h-full w-full flex-col ${shadowClass}`}
        style={{
          backgroundColor: POLAROID_BG[props.polaroidTint ?? 'white'],
          padding: '10px 10px 44px 10px',
          borderRadius: '3px',
          border: '1px solid rgba(46,42,38,0.06)',
        }}
      >
        <WashiTape
          style={props.tape}
          color={props.tapeColor}
          seed={seed}
          fastener={props.fastener ?? 'tape'}
        />
        <div
          className="relative flex-1 overflow-hidden"
          style={{
            backgroundColor: 'var(--color-pastel-cream)',
            boxShadow: 'inset 0 1px 2px rgba(46,42,38,0.10)',
          }}
        >
          {imgEl}
        </div>
        <div
          className="absolute right-2.5 bottom-0 left-2.5 flex h-[44px] items-center justify-center"
          onDoubleClick={(e) => {
            e.stopPropagation();
            onStartEdit();
          }}
        >
          {isEditing ? (
            <input
              ref={inputRef}
              autoFocus
              type="text"
              aria-label="Edit Polaroid caption"
              value={draftCaption}
              maxLength={120}
              onPointerDown={(e) => e.stopPropagation()}
              onMouseDown={(e) => e.stopPropagation()}
              onClick={(e) => e.stopPropagation()}
              onDoubleClick={(e) => e.stopPropagation()}
              onChange={(e) => setDraftCaption(e.target.value)}
              onBlur={(e) => onCommitCaption(e.currentTarget.value)}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing) return;
                if (e.key === 'Enter' || e.key === 'Escape') {
                  e.preventDefault();
                  onCommitCaption(e.key === 'Escape' ? props.caption : e.currentTarget.value);
                }
              }}
              placeholder="Write a caption…"
              className="w-full rounded bg-white/85 px-1.5 py-0.5 text-center select-text outline-none"
              style={{
                fontFamily: props.captionFont === 'hand' ? 'var(--font-hand)' : 'var(--font-ui)',
                fontSize: props.captionFont === 'hand' ? '22px' : '13px',
                color: 'var(--color-polaroid-ink)',
                border: '1px solid var(--color-selection)',
              }}
            />
          ) : (
            <span
              className="block max-w-full truncate px-1 text-center"
              style={{
                fontFamily: props.captionFont === 'hand' ? 'var(--font-hand)' : 'var(--font-ui)',
                fontSize: props.captionFont === 'hand' ? '22px' : '13px',
                fontWeight: 500,
                color: props.caption ? 'var(--color-polaroid-ink)' : 'var(--color-ink-subtle)',
              }}
            >
              {props.caption || 'Double-click to caption'}
            </span>
          )}
        </div>
      </div>
    );
  }

  if (props.frameStyle === 'sticker' && !broken) {
    return (
      <StickerImage
        props={props}
        width={width}
        height={height}
        cssFilter={cssFilter}
        seed={seed}
        isDragging={isDragging}
        onBroken={() => setBroken(true)}
      />
    );
  }

  if (props.frameStyle === 'print') {
    return (
      <div
        className={`paper-grain relative h-full w-full ${shadowClass}`}
        style={{
          backgroundColor: 'var(--color-paper)',
          padding: '8px',
          borderRadius: '2px',
          border: '1px solid rgba(46,42,38,0.08)',
        }}
      >
        <WashiTape
          style={props.tape}
          color={props.tapeColor}
          seed={seed}
          fastener={props.fastener ?? 'tape'}
        />
        <div className="relative h-full w-full overflow-hidden">{imgEl}</div>
      </div>
    );
  }

  return (
    <div
      className={`relative h-full w-full ${shadowClass}`}
      style={{
        backgroundColor: 'var(--color-paper)',
        borderRadius: '2px',
      }}
    >
      <WashiTape
        style={props.tape}
        color={props.tapeColor}
        seed={seed}
        fastener={props.fastener ?? 'tape'}
      />
      <div className="relative h-full w-full overflow-hidden rounded-[2px]">{imgEl}</div>
    </div>
  );
}
