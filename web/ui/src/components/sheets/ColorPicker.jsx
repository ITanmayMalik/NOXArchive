import { useRef, useState } from "react";
import { isHex, hsvToHex, hexToHsv } from "../../pages/sheets/model.js";
import "./sheets.css";
import "../select.css";

// Swatches for the colour names a sheet already stores; anything else comes from the wheel as #rrggbb.
export const NAMED = { fg: { red: "#c62828", green: "#1b7f3b", blue: "#1565c0", yellow: "#8a6100", purple: "#6a3fb5", gray: "#666a70" }, bg: { red: "#f8cecc", green: "#d5e8d4", blue: "#dae8fc", yellow: "#fff2cc", purple: "#e1d5e7", gray: "#d6d6d6" } };
// The same rows as Google's picker: greys, strong colours, then tints and shades of them.
const GREYS = "000000 434343 666666 999999 b7b7b7 cccccc d9d9d9 efefef f3f3f3 ffffff";
const STRONG = "980000 ff0000 ff9900 ffff00 00ff00 00ffff 4a86e8 0000ff 9900ff ff00ff";
const SHADES = "e6b8af f4cccc fce5cd fff2cc d9ead3 d0e0e3 c9daf8 cfe2f3 d9d2e9 ead1dc dd7e6b ea9999 f9cb9c ffe599 b6d7a8 a2c4c9 a4c2f4 9fc5e8 b4a7d6 d5a6bd cc4125 e06666 f6b26b ffd966 93c47d 76a5af 6d9eeb 6fa8dc 8e7cc3 c27ba0 a61c00 cc0000 e69138 f1c232 6aa84f 45818e 3c78d8 3d85c6 674ea7 a64d79 5b0f00 660000 783f04 7f6000 274e13 0c343d 1c4587 073763 20124d 4c1130";
const hexes = (list) => list.split(" ").map((c) => `#${c}`);

/** What the toolbar button shows: an A for text, a highlighter or a paint bucket, with the colour in use underneath. */
function Face({ label, colour }) {
  const kind = label === "Text" ? "text" : label === "Highlight" ? "pen" : "bucket";
  return <span className="paint-face" aria-hidden="true">{kind === "text" ? <b>A</b> : <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{kind === "pen" ? <path d="m9 11-4 4v4h4l4-4M9 11l7-7 5 5-7 7M9 11l5 5M3 22h6" /> : <path d="m5 11 7-7 7 7-7 7zM8 5 5 2M5 11h14M20 14s2 2.500 2 4a2 2 0 0 1-4 0c0-1.500 2-4 2-4z" />}</svg>}<i style={{ background: colour ?? (kind === "text" ? "currentColor" : "var(--border-strong)") }} /></span>;
}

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
  const [open, setOpen] = useState(false), [custom, setCustom] = useState(false);
  const menu = useRef(null);
  const choose = (colour) => { menu.current.open = false; onPick(colour, true); };
  const swatch = (colour, key, title) => <button key={key} type="button" title={title} aria-label={`${label} colour ${title}`} aria-pressed={value === key} style={{ background: colour }} onClick={() => choose(key)} />;
  return (
    <details ref={menu} className="sx-menu sx-paint" onToggle={(e) => { setOpen(e.currentTarget.open); if (!e.currentTarget.open) setCustom(false); }}>
      <summary title={`${label} colour`} aria-label={`${label} colour`}><Face label={label} colour={shown} /></summary>
      <div className="sx-menu-panel sx-swatches sx-palette">
        <button type="button" className="sx-none" onClick={() => choose(null)}>{none ?? (label === "Text" ? "Default colour" : "No fill")}</button>
        <div className="paint-grid base">{[...hexes(GREYS), ...hexes(STRONG)].map((c) => swatch(c, c, c))}</div>
        <div className="paint-grid">{hexes(SHADES).map((c) => swatch(c, c, c))}</div>
        <button type="button" className="paint-custom" aria-expanded={custom} onClick={() => setCustom((v) => !v)}>Custom colour…</button>
        {open && custom && <Wheel label={label} start={shown ?? "#1e88e5"} onPick={onPick} />}
      </div>
    </details>
  );
}
