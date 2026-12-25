import { useEffect, useRef, useState } from 'react';
import type { StampItemProps } from '@shared/types';

interface StampPieceProps {
  props: StampItemProps;
  isEditing: boolean;
  onStartEdit: () => void;
  onCommitText: (text: string) => void;
}

export function StampPiece({
  props,
  isEditing,
  onStartEdit,
  onCommitText,
}: StampPieceProps) {
  const [draft, setDraft] = useState(props.text);
  const inputRef = useRef<HTMLInputElement>(null);
  const committedRef = useRef(false);

  useEffect(() => {
    setDraft(props.text);
  }, [props.text]);

  useEffect(() => {
    if (!isEditing) return;
    committedRef.current = false;
    const focusNow = () => {
      inputRef.current?.focus({ preventScroll: true });
      inputRef.current?.select();
    };
    focusNow();
    const raf = window.requestAnimationFrame(focusNow);
    return () => window.cancelAnimationFrame(raf);
  }, [isEditing]);

  const commitOnce = (val: string) => {
    if (committedRef.current) return;
    committedRef.current = true;
    onCommitText(val.trim() || props.text);
  };

  const radius =
    props.shape === 'round' ? '9999px' : props.shape === 'pill' ? '9999px' : '6px';

  return (
    <div
      className="flex h-full w-full items-center justify-center p-1"
      style={{
        mixBlendMode: 'multiply',
        opacity: 0.88,
      }}
      onDoubleClick={(e) => {
        e.stopPropagation();
        onStartEdit();
      }}
    >
      <div
        className="flex h-full w-full items-center justify-center px-3 py-1"
        style={{
          border: `2px ${props.kind === 'done' ? 'solid' : 'dashed'} ${props.inkColor}`,
          outline: `1px solid ${props.inkColor}`,
          outlineOffset: '-5px',
          borderRadius: radius,
          color: props.inkColor,
          backgroundColor: 'rgba(255, 253, 249, 0.22)',
        }}
      >
        {isEditing ? (
          <input
            ref={inputRef}
            autoFocus
            type="text"
            aria-label="Edit stamp label"
            value={draft}
            maxLength={32}
            onPointerDown={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
            onDoubleClick={(e) => e.stopPropagation()}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={(e) => commitOnce(e.currentTarget.value)}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) return;
              if (e.key === 'Enter' || e.key === 'Escape') {
                e.preventDefault();
                commitOnce(e.key === 'Escape' ? props.text : e.currentTarget.value);
              }
            }}
            className="w-full bg-transparent text-center text-xs font-extrabold tracking-[0.14em] uppercase select-text outline-none"
            style={{ color: props.inkColor }}
          />
        ) : (
          <span className="truncate text-center text-[11px] font-extrabold tracking-[0.14em] uppercase select-none">
            {props.text}
          </span>
        )}
      </div>
    </div>
  );
}
