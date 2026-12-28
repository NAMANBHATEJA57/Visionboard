import { useEffect, useRef, useState } from 'react';
import type { NoteColor, TextItemProps } from '@shared/types';
import { continueBulletOnNewline } from '@/lib/textFormat';

const HIGHLIGHT_MAP: Record<NoteColor, string> = {
  blush: 'rgba(241, 210, 211, 0.72)',
  lavender: 'rgba(225, 215, 238, 0.72)',
  butter: 'rgba(248, 235, 184, 0.76)',
  sage: 'rgba(211, 225, 211, 0.72)',
  cream: 'rgba(247, 241, 229, 0.88)',
  mist: 'rgba(218, 229, 236, 0.72)',
};

const FONT_MAP = {
  sans: 'var(--font-ui)',
  hand: 'var(--font-hand)',
  serif: 'var(--font-serif)',
} as const;

const WEIGHT_MAP = {
  normal: 400,
  medium: 500,
  bold: 700,
} as const;

interface TextPieceProps {
  props: TextItemProps;
  isEditing: boolean;
  onStartEdit: () => void;
  onCommitText: (text: string) => void;
}

export function TextPiece({
  props,
  isEditing,
  onStartEdit,
  onCommitText,
}: TextPieceProps) {
  const [draft, setDraft] = useState(props.text);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const committedRef = useRef(false);

  useEffect(() => {
    setDraft(props.text);
  }, [props.text]);

  useEffect(() => {
    if (!isEditing) return;
    committedRef.current = false;
    const focusNow = () => {
      const el = inputRef.current;
      if (!el) return;
      el.focus({ preventScroll: true });
      if (el.value === 'New label') {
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

  const highlight =
    props.highlightBg && props.highlightBg !== 'none'
      ? HIGHLIGHT_MAP[props.highlightBg]
      : undefined;

  return (
    <div
      className="flex h-full w-full items-center px-2 py-1"
      style={{
        justifyContent:
          props.align === 'center' ? 'center' : props.align === 'right' ? 'flex-end' : 'flex-start',
      }}
      onDoubleClick={(e) => {
        e.stopPropagation();
        onStartEdit();
      }}
    >
      {isEditing ? (
        <textarea
          ref={inputRef}
          autoFocus
          aria-label="Edit text label"
          value={draft}
          onPointerDown={(e) => e.stopPropagation()}
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          onDoubleClick={(e) => e.stopPropagation()}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={(e) => commitOnce(e.currentTarget.value)}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return;
            if (e.key === 'Enter' && e.shiftKey) {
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
                  inputRef.current?.setSelectionRange(next.cursor, next.cursor);
                });
              }
            } else if (e.key === 'Escape' || (e.key === 'Enter' && !e.shiftKey)) {
              e.preventDefault();
              commitOnce(e.currentTarget.value);
            }
          }}
          placeholder="Write a label…"
          rows={1}
          className="h-full w-full resize-none rounded bg-white/85 px-1.5 py-0.5 select-text outline-none"
          style={{
            fontFamily: FONT_MAP[props.font],
            fontSize: `${props.fontSize}px`,
            fontWeight: WEIGHT_MAP[props.weight],
            textAlign: props.align,
            color: props.color,
            lineHeight: 1.25,
            border: '1px solid var(--color-selection)',
          }}
        />
      ) : (
        <span
          className="max-w-full whitespace-pre-wrap break-words px-2 py-0.5 select-none"
          style={{
            fontFamily: FONT_MAP[props.font],
            fontSize: `${props.fontSize}px`,
            fontWeight: WEIGHT_MAP[props.weight],
            textAlign: props.align,
            color: props.color,
            lineHeight: 1.25,
            backgroundColor: highlight,
            borderRadius: highlight ? '4px' : undefined,
            boxDecorationBreak: 'clone',
            WebkitBoxDecorationBreak: 'clone',
          }}
        >
          {props.text || 'Text label'}
        </span>
      )}
    </div>
  );
}
