import { useEffect, useRef } from 'react';

/** Animations live in public/animations; sources and licences are listed in docs/CREDITS.md. */
export type AnimationName = 'empty-bag' | 'empty-wishlist' | 'not-found' | 'order-paid' | 'payment-pending';

const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/**
 * A decorative Lottie animation. The player (~45 KB gzipped) and the animation file are only
 * downloaded on pages that show one. With reduced motion turned on, it shows the last frame as a
 * still picture. The text next to it always carries the meaning, so it is hidden from screen readers.
 */
export function Animation({ name, loop = false, className = 'h-40 w-40' }: { name: AnimationName; loop?: boolean; className?: string }) {
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    let destroy: (() => void) | undefined;
    (async () => {
      try {
        const [{ default: lottie }, res] = await Promise.all([
          import('lottie-web/build/player/lottie_light'),
          fetch(`/animations/${name}.json`),
        ]);
        if (!res.ok || cancelled || !box.current) return;
        const data = await res.json();
        if (cancelled || !box.current) return;
        const still = prefersReducedMotion();
        const anim = lottie.loadAnimation({ container: box.current, renderer: 'svg', loop: loop && !still, autoplay: !still, animationData: data });
        if (still) anim.goToAndStop(anim.totalFrames - 1, true);
        destroy = () => anim.destroy();
      } catch {
        // Decorative only: if it fails to load, the page simply shows no animation.
      }
    })();
    return () => { cancelled = true; destroy?.(); };
  }, [name, loop]);

  return <div ref={box} aria-hidden className={`mx-auto ${className}`} />;
}
