import { useEffect, useRef, useState } from 'react';
import { useBoardStore } from '@/store/useBoardStore';
import { CutoutTitle } from '../pieces/CutoutTitle';

export function SplashScreen() {
  const authLoading = useBoardStore((s) => s.authLoading);
  const setSplashDone = useBoardStore((s) => s.setSplashDone);

  const [minElapsed, setMinElapsed] = useState(false);
  const [fading, setFading] = useState(false);
  const [unmounted, setUnmounted] = useState(false);
  const startedFadeRef = useRef(false);
  const fadeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const minMs = reduced ? 250 : 1450;
    const timer = window.setTimeout(() => setMinElapsed(true), minMs);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    return () => {
      if (fadeTimerRef.current !== null) {
        window.clearTimeout(fadeTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (authLoading || !minElapsed || startedFadeRef.current) return;
    startedFadeRef.current = true;
    setFading(true);
    fadeTimerRef.current = window.setTimeout(() => {
      fadeTimerRef.current = null;
      setUnmounted(true);
      setSplashDone(true);
    }, 340);
  }, [authLoading, minElapsed, setSplashDone]);

  if (unmounted) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading Vision board 2027"
      className="fixed inset-0 flex flex-col items-center justify-center px-4"
      style={{
        zIndex: 900,
        backgroundColor: 'var(--color-canvas)',
        backgroundImage: 'radial-gradient(var(--color-dot-grid) 1.35px, transparent 1.35px)',
        backgroundSize: '24px 24px',
        opacity: fading ? 0 : 1,
        transition: 'opacity 320ms var(--ease-out)',
        pointerEvents: fading ? 'none' : 'auto',
      }}
    >
      {/* Responsive scale wrapper ensures single-line cutout lettering fits even on 360px phones */}
      <div className="scale-[0.58] sm:scale-[0.82] md:scale-100">
        <CutoutTitle text="Vision board 2027" seed={2027} size="lg" animateEntrance />
      </div>

      <p
        className="mt-6 mb-5 text-center text-sm font-medium tracking-wide"
        style={{ color: 'var(--color-ink-muted)' }}
      >
        Arrange your year like a physical collage
      </p>

      <div
        aria-hidden="true"
        className="h-1.5 w-44 overflow-hidden rounded-full"
        style={{ backgroundColor: 'var(--color-border)' }}
      >
        <div
          className="splash-progress-fill h-full w-full rounded-full"
          style={{
            background:
              'linear-gradient(90deg, var(--color-pastel-blush), var(--color-pastel-butter), var(--color-pastel-sage), var(--color-accent-blush))',
          }}
        />
      </div>
    </div>
  );
}
