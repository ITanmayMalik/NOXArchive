import { useEffect, useRef, useState } from "react";

/**
 * Tweens a number toward `target` over ~300ms with requestAnimationFrame.
 * A new target mid-animation restarts from the value currently on screen.
 * Reduced-motion users get the final value immediately.
 */
export function useCountUp(target, duration = 300) {
  const [value, setValue] = useState(target);
  const shown = useRef(target);

  useEffect(() => {
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduce || shown.current === target) {
      shown.current = target;
      setValue(target);
      return;
    }
    const from = shown.current;
    const start = performance.now();
    let frame = 0;
    const tick = (now) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - (1 - t) ** 3;
      const next = Math.round(from + (target - from) * eased);
      shown.current = next;
      setValue(next);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, duration]);

  return value;
}
