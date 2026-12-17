import { useState } from "react";

/** Font size as in Google Docs: a minus button, a box to type in, a plus button. */
export default function SizeStepper({ value, min, max, onChange, id }) {
  const [typed, setTyped] = useState(null);
  const set = (next) => { const n = Math.round(Number(next)); setTyped(null); if (Number.isFinite(n) && next !== "") onChange(String(Math.max(min, Math.min(max, n)))); };
  return (
    <span className="nox-size">
      <button type="button" aria-label="Smaller text" title="Smaller text" disabled={Number(value) <= min} onClick={() => set(Number(value) - 1)}>−</button>
      <input id={id} inputMode="numeric" aria-label="Font size" title={`Font size (${min} to ${max})`} maxLength={2} value={typed ?? value}
        onChange={(e) => setTyped(e.target.value.replace(/\D/g, ""))} onBlur={() => typed !== null && set(typed)}
        onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter") { e.preventDefault(); set(typed ?? value); } if (e.key === "Escape") setTyped(null); }} />
      <button type="button" aria-label="Larger text" title="Larger text" disabled={Number(value) >= max} onClick={() => set(Number(value) + 1)}>+</button>
    </span>
  );
}
