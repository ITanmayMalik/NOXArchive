import { useEffect, useRef, useState } from "react";
import "./hold-button.css";

/**
 * A button that must be held down. A bar fills while it is held and drains again as soon as it is let go; the action
 * runs only once the bar is full.
 */
export default function HoldButton({ onConfirm, disabled, seconds = 2, children }) {
  const [fill, setFill] = useState(0), holding = useRef(false), value = useRef(0), frame = useRef(0), done = useRef(onConfirm);
  done.current = onConfirm;
  const run = () => {
    if (frame.current) return;
    let last = performance.now();
    const step = (now) => {
      const spent = now - last; last = now;
      // Draining is quicker than filling.
      value.current = Math.max(0, Math.min(1, value.current + (holding.current ? spent / (seconds * 1000) : -spent / 700)));
      setFill(value.current);
      if (value.current >= 1) { holding.current = false; value.current = 0; frame.current = 0; setFill(0); done.current(); return; }
      frame.current = holding.current || value.current > 0 ? requestAnimationFrame(step) : 0;
    };
    frame.current = requestAnimationFrame(step);
  };
  const press = () => { if (disabled) return; holding.current = true; run(); };
  const release = () => { holding.current = false; };
  useEffect(() => () => cancelAnimationFrame(frame.current), []);
  useEffect(() => { if (disabled) release(); }, [disabled]);
  return (
    <button type="button" className="hold-button" disabled={disabled}
      onPointerDown={(e) => { if (e.button === 0) press(); }} onPointerUp={release} onPointerLeave={release} onPointerCancel={release}
      onKeyDown={(e) => { if ((e.key === " " || e.key === "Enter") && !e.repeat) { e.preventDefault(); press(); } }} onKeyUp={release} onBlur={release}
      onContextMenu={(e) => e.preventDefault()}>
      <span className="hold-fill" style={{ transform: `scaleX(${fill})` }} aria-hidden="true" />
      <span className="hold-label">{children}</span>
    </button>
  );
}
