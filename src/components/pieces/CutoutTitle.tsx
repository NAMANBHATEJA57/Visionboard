import { useEffect, useMemo, useRef, useState } from 'react';
import { generateCutoutSpecs } from '@shared/prng';

interface CutoutTitleProps {
  text: string;
  seed: number;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
  animateEntrance?: boolean;
  isEditing?: boolean;
  onStartEdit?: () => void;
  onCommitText?: (text: string) => void;
}

const SIZE_STYLES = {
  sm: { fontSize: '18px', gap: '2.5px', spaceWidth: '8px', padScale: 0.5 },
  md: { fontSize: '30px', gap: '4px', spaceWidth: '14px', padScale: 0.85 },
  lg: { fontSize: '38px', gap: '5px', spaceWidth: '18px', padScale: 1 },
} as const;

/**
 * Handmade magazine-cutout collage lettering: mismatched paper scraps,
 * varied font families, subtle rotations, and organic clipped corners.
 * Kept crisp, accessible, and reserved sparingly for titles/headings.
 */
export function CutoutTitle({
  text,
  seed,
  size = 'lg',
  className = '',
  animateEntrance = false,
  isEditing = false,
  onStartEdit,
  onCommitText,
}: CutoutTitleProps) {
  const [draft, setDraft] = useState(text);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setDraft(text);
  }, [text]);

  useEffect(() => {
    if (isEditing) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [isEditing]);

  const specs = useMemo(() => generateCutoutSpecs(text, seed), [text, seed]);
  const sizing = SIZE_STYLES[size];

  if (isEditing && onCommitText) {
    return (
      <div className={`flex h-full w-full items-center justify-center px-2 ${className}`}>
        <input
          ref={inputRef}
          autoFocus
          type="text"
          aria-label="Edit cutout heading"
          value={draft}
          maxLength={40}
          onPointerDown={(e) => e.stopPropagation()}
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          onDoubleClick={(e) => e.stopPropagation()}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={(e) => onCommitText(e.currentTarget.value.trim() || 'Vision board 2027')}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return;
            if (e.key === 'Enter' || e.key === 'Escape') {
              e.preventDefault();
              onCommitText(e.currentTarget.value.trim() || 'Vision board 2027');
            }
          }}
          className="w-full rounded-md bg-white/95 px-3 py-1.5 text-center font-bold select-text outline-none"
          style={{
            fontSize: '22px',
            color: 'var(--color-ink)',
            border: '2px solid var(--color-selection)',
          }}
        />
      </div>
    );
  }

  return (
    <span
      role="img"
      aria-label={text}
      className={`inline-flex flex-nowrap items-center justify-center whitespace-nowrap select-none ${className}`}
      style={{ gap: sizing.gap, lineHeight: 1 }}
      onDoubleClick={
        onStartEdit
          ? (e) => {
              e.stopPropagation();
              onStartEdit();
            }
          : undefined
      }
    >
      {specs.map((spec, idx) => {
        if (spec.isSpace) {
          return (
            <span
              key={idx}
              aria-hidden="true"
              style={{ display: 'inline-block', width: sizing.spaceWidth }}
            />
          );
        }
        return (
          <span
            key={idx}
            aria-hidden="true"
            className={animateEntrance ? 'cutout-letter-enter' : undefined}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: spec.bg,
              color: spec.fg,
              fontFamily: spec.fontFamily,
              fontWeight: spec.fontWeight,
              fontStyle: spec.fontStyle,
              fontSize: sizing.fontSize,
              padding: `${Math.round(spec.paddingY * sizing.padScale)}px ${Math.round(spec.paddingX * sizing.padScale)}px`,
              transform: `translateY(${spec.offsetY.toFixed(1)}px) rotate(${spec.rotation.toFixed(1)}deg) scale(${spec.scale.toFixed(2)})`,
              ['--cutout-y' as string]: `${spec.offsetY.toFixed(1)}px`,
              ['--cutout-rot' as string]: `${spec.rotation.toFixed(1)}deg`,
              ['--cutout-scale' as string]: `${spec.scale.toFixed(2)}`,
              animationDelay: animateEntrance ? `${idx * 42}ms` : undefined,
              clipPath: spec.clipPath,
              WebkitClipPath: spec.clipPath,
              boxShadow: '1px 2px 5px rgba(46, 42, 38, 0.16)',
              textTransform: spec.uppercase ? 'uppercase' : 'lowercase',
            }}
          >
            {spec.char}
          </span>
        );
      })}
    </span>
  );
}
