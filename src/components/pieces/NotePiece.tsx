import { useEffect, useMemo, useRef, useState } from 'react';
import { generateTornClipPath } from '@shared/prng';
import type { NoteColor, NoteItemProps } from '@shared/types';
import { continueBulletOnNewline } from '@/lib/textFormat';
import { WashiTape } from './WashiTape';

const NOTE_FILL: Record<NoteColor, string> = {
  blush: 'var(--color-pastel-blush)',
  lavender: 'var(--color-pastel-lavender)',
  butter: 'var(--color-pastel-butter)',
  sage: 'var(--color-pastel-sage)',
  cream: 'var(--color-pastel-cream)',
  mist: 'var(--color-pastel-mist)',
};

interface NotePieceProps {
  props: NoteItemProps;
  isDragging: boolean;
  isEditing: boolean;
  onStartEdit: () => void;
  onCommitText: (text: string) => void;
}

export function NotePiece({
  props,
  isDragging,
  isEditing,
  onStartEdit,
  onCommitText,
}: NotePieceProps) {
  const [draft, setDraft] = useState(props.text);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const committedRef = useRef(false);

  useEffect(() => {
    setDraft(props.text);
  }, [props.text]);

  useEffect(() => {
    if (!isEditing) return;
    committedRef.current = false;
    const focusNow = () => {
      const el = textareaRef.current;
      if (!el) return;
      el.focus({ preventScroll: true });
      if (el.value === 'A new thought…') {
        el.select();
      } else {
        const len = el.value.length;
        el.setSelectionRange(len, len);
      }
    };
    focusNow();
    const raf = window.requestAnimationFrame(focusNow);
    return () => window.cancelAnimationFrame(raf);
  }, [isEditing]);

  const commitOnce = (value: string) => {
    if (committedRef.current) return;
    committedRef.current = true;
    onCommitText(value);
  };

  const clipPath = useMemo(
    () => generateTornClipPath(props.tearSeed, props.tearStyle),
    [props.tearSeed, props.tearStyle],
  );

  // Drop shadow sits on parent wrapper so the shadow hugs the torn polygon contour
  return (
    <div
      className="relative h-full w-full"
      style={{
        filter: isDragging
          ? 'drop-shadow(0 10px 18px rgba(46,42,38,0.16)) drop-shadow(0 20px 34px rgba(46,42,38,0.10))'
          : 'var(--shadow-torn)',
        transition: isDragging ? 'none' : 'filter var(--dur-settle) var(--ease-out)',
      }}
      onDoubleClick={(e) => {
        e.stopPropagation();
        onStartEdit();
      }}
    >
      <div
        className="paper-grain relative flex h-full w-full flex-col justify-center overflow-hidden px-5 py-4"
        style={{
          backgroundColor: NOTE_FILL[props.color],
          clipPath,
          WebkitClipPath: clipPath,
        }}
      >
        {isEditing ? (
          <textarea
            ref={textareaRef}
            autoFocus
            aria-label="Edit torn-paper note (Enter to save, Shift+Enter for new line)"
            value={draft}
            onPointerDown={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
            onDoubleClick={(e) => e.stopPropagation()}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={(e) => commitOnce(e.currentTarget.value)}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) return;
              if (e.key === 'Escape') {
                e.preventDefault();
                commitOnce(e.currentTarget.value);
              } else if (e.key === 'Enter' && e.shiftKey) {
                const el = e.currentTarget;
                const next = continueBulletOnNewline(
                  el.value,
                  el.selectionStart ?? el.value.length,
                  el.selectionEnd ?? el.value.length,
                );
                if (next) {
                  e.preventDefault();
                  setDraft(next.value);
                  window.requestAnimationFrame(() => {
                    textareaRef.current?.setSelectionRange(next.cursor, next.cursor);
                  });
                }
              } else if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                commitOnce(e.currentTarget.value);
              }
            }}
            placeholder="Write a thought…"
            className="h-full w-full resize-none rounded-md bg-white/45 px-1.5 py-0.5 select-text outline-none"
            style={{
              fontFamily: props.font === 'hand' ? 'var(--font-hand)' : 'var(--font-ui)',
              fontSize: `${props.fontSize}px`,
              lineHeight: props.font === 'hand' ? 1.18 : 1.45,
              textAlign: props.align,
              color: props.inkColor ?? 'var(--color-ink)',
              border: '1px solid rgba(140, 98, 104, 0.55)',
            }}
          />
        ) : (
          <p
            className="m-0 whitespace-pre-wrap break-words select-none"
            style={{
              fontFamily: props.font === 'hand' ? 'var(--font-hand)' : 'var(--font-ui)',
              fontSize: `${props.fontSize}px`,
              fontWeight: props.font === 'hand' ? 500 : 400,
              lineHeight: props.font === 'hand' ? 1.18 : 1.45,
              textAlign: props.align,
              color: props.text ? (props.inkColor ?? 'var(--color-ink)') : 'var(--color-ink-subtle)',
            }}
          >
            {props.text || 'Write a thought…'}
          </p>
        )}
      </div>

      {/* Washi tape / pin / clip rendered outside clipped layer so it physically bridges the torn edge */}
      <WashiTape
        style={props.tape}
        color={props.tapeColor}
        seed={props.tearSeed}
        fastener={props.fastener ?? 'tape'}
      />
    </div>
  );
}
