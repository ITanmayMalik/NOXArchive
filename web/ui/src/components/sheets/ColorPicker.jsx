import { useRef, useState } from "react";
import { isHex, hsvToHex, hexToHsv } from "../../pages/sheets/model.js";
import "./sheets.css";

// Swatches for the colour names a sheet already stores; anything else comes from the wheel as #rrggbb.
export const NAMED = { fg: { red: "#c62828", green: "#1b7f3b", blue: "#1565c0", yellow: "#8a6100", purple: "#6a3fb5", gray: "#666a70" }, bg: { red: "#f8cecc", green: "#d5e8d4", blue: "#dae8fc", yellow: "#fff2cc", purple: "#e1d5e7", gray: "#d6d6d6" } };
const MORE = ["#000000", "#ffffff", "#ef4444", "#22c55e", "#3b82f6", "#ec4899"];

/** Hue round the wheel, saturation out from its centre, brightness on the slider below, or a typed hex code. */
function Wheel({ label, start, onPick }) {
  const [hsv, setHsv] = useState(() => hexToHsv(start)), [typed, setTyped] = useState(null);
  const latest = useRef(hsv), dragging = useRef(false);
  const [h, s, v] = hsv, hex = hsvToHex(h, s, v);
  const move = (next) => { latest.current = next; setHsv(next); setTyped(null); };
  // Applied on release, so a drag is one undo step.
  const commit = () => onPick(hsvToHex(...latest.current));
  const point = (e) => {
    const box = e.currentTarget.getBoundingClientRect(), x = e.clientX - box.left - box.width / 2, y = e.clientY - box.top - box.height / 2;
    const bright = latest.current[2] || 1; // a black start would otherwise ignore the wheel
    move([(Math.atan2(x, -y) * 180 / Math.PI + 360) % 360, Math.min(1, Math.hypot(x, y) / (box.width / 2)), bright]);
  };
  const angle = h * Math.PI / 180;
  const type = (text) => {
    setTyped(text);
    const code = `#${text.trim().replace(/^#/, "")}`.toLowerCase();
    if (isHex(code)) { latest.current = hexToHsv(code); setHsv(latest.current); }
  };
  return (
    <div className="sx-wheel-box">
      <div className="sx-wheel" role="img" aria-label={`${label} colour wheel`} style={{ filter: `brightness(${Math.max(v, 0.25)})` }}
        onPointerDown={(e) => { e.preventDefault(); dragging.current = true; e.currentTarget.setPointerCapture(e.pointerId); point(e); }}
        onPointerMove={(e) => { if (dragging.current) point(e); }}
        onPointerUp={() => { if (dragging.current) { dragging.current = false; commit(); } }}>
        <span style={{ left: `${50 + 50 * s * Math.sin(angle)}%`, top: `${50 - 50 * s * Math.cos(angle)}%`, background: hsvToHex(h, s, 1) }} />
      </div>
      <input className="sx-bright" type="range" min="0" max="100" value={Math.round(v * 100)} aria-label="Brightness" style={{ "--full": hsvToHex(h, s, 1) }}
        onChange={(e) => move([h, s, e.target.value / 100])} onPointerUp={commit} onKeyUp={commit} />
      <div className="sx-hex">
        <i style={{ background: hex }} />
        <input type="text" aria-label="Hex colour" spellCheck={false} maxLength={7} value={typed ?? hex}
          onChange={(e) => type(e.target.value)} onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter") { e.preventDefault(); commit(); } }} />
        <button type="button" onClick={commit}>Apply</button>
      </div>
    </div>
  );
}

/** A toolbar colour picker for text ("Text") or cell fill ("Fill"). `onPick` gets a colour name, #rrggbb or null. */
export default function ColorPicker({ label, value, onPick, none }) {
  const named = NAMED[label === "Text" ? "fg" : "bg"], shown = isHex(value) ? value : named[value];
  const [open, setOpen] = useState(false);
  const menu = useRef(null);
  const choose = (colour) => { menu.current.open = false; onPick(colour, true); };
  const swatch = (colour, key, title) => <button key={key} type="button" title={title} aria-label={`${label} colour ${title}`} aria-pressed={value === key} style={{ background: colour }} onClick={() => choose(key)} />;
  return (
    <details ref={menu} className="sx-menu sx-paint" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary title={`${label} colour`}>{label}<i style={{ background: shown ?? "transparent" }} /></summary>
      <div className="sx-menu-panel sx-swatches">
        {Object.entries(named).map(([name, colour]) => swatch(colour, name, name))}
        {MORE.map((colour) => swatch(colour, colour, colour))}
        {open && <Wheel label={label} start={shown ?? "#1e88e5"} onPick={onPick} />}
        <button type="button" className="sx-none" onClick={() => choose(null)}>{none ?? (label === "Text" ? "Default colour" : "No fill")}</button>
      </div>
    </details>
  );
}
