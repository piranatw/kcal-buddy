import { useEffect, useRef, type CSSProperties } from 'react';
import { poseFor, poseUrl } from './assets';
import type { MascotProps } from './types';

/**
 * <Mascot expression size pulse label />
 * Shows the owner's artwork pose that matches the expression (see assets.ts). Decorative (aria-hidden) unless `label` is given.
 * Animations are intentionally subtle and disabled under prefers-reduced-motion (see src/styles/mascot.css).
 */
export function Mascot({ expression = 'happy', size = 96, pulse, className, label }: MascotProps) {
  const pose = poseFor(expression);
  const rootRef = useRef<HTMLDivElement>(null);
  const lastPulse = useRef(pulse);

  // one-shot gentle hop whenever `pulse` changes (not on first mount)
  useEffect(() => {
    if (lastPulse.current === pulse) return;
    lastPulse.current = pulse;
    const el = rootRef.current;
    if (!el) return;
    el.classList.remove('is-pulsing');
    void el.offsetWidth; // restart the animation
    el.classList.add('is-pulsing');
    const id = window.setTimeout(() => el.classList.remove('is-pulsing'), 900);
    return () => window.clearTimeout(id);
  }, [pulse]);

  return (
    <div
      ref={rootRef}
      className={`mascot${className ? ` ${className}` : ''}`}
      data-expression={expression}
      data-pose={pose}
      style={{ ['--mascot-size' as string]: `${size}px` } as CSSProperties}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <div className="mascot-inner">
        <img className="mascot-img" src={poseUrl(pose)} alt="" draggable={false} decoding="async" />
      </div>
    </div>
  );
}
