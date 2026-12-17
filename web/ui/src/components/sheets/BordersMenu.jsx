import { useState } from "react";

/* Which lines each choice draws, on a 16 by 16 picture of a block of four cells. */
const EDGE = { t: "M2 2h12", b: "M2 14h12", l: "M2 2v12", r: "M14 2v12", h: "M2 8h12", v: "M8 2v12" };
const KINDS = [
  ["all", "All borders", "tblrhv"], ["inner", "Inner borders", "hv"], ["horizontal", "Horizontal borders", "h"], ["vertical", "Vertical borders", "v"], ["outer", "Outer borders", "tblr"],
  ["left", "Left border", "l"], ["top", "Top border", "t"], ["right", "Right border", "r"], ["bottom", "Bottom border", "b"], ["none", "No borders", ""],
];
const COLOURS = [null, "#e53935", "#43a047", "#1e88e5", "#fdd835", "#8e24aa", "#808080"];

const Icon = ({ on }) => (
  <svg viewBox="0 0 16 16" width="18" height="18" fill="none" stroke="currentColor" strokeLinecap="square" aria-hidden="true">
    <path d="M2 2h12v12H2zM8 2v12M2 8h12" strokeWidth="1" strokeDasharray="1.5 2" opacity=".55" />
    <path d={[...on].map((e) => EDGE[e]).join("")} strokeWidth="2" />
  </svg>
);

/** The borders button and its menu, laid out like a spreadsheet's: the sides first, then thickness and colour. */
export default function BordersMenu({ onPick }) {
  const [thick, setThick] = useState(false), [colour, setColour] = useState(null);
  return (
    <details className="sx-menu sx-borders">
      <summary title="Borders" aria-label="Borders"><Icon on="tblrhv" /></summary>
      <div className="sx-menu-panel">
        <div className="sx-border-kinds">
          {KINDS.map(([kind, label, on]) => <button key={kind} type="button" title={label} aria-label={label} onClick={(e) => { e.currentTarget.closest("details").open = false; onPick(kind, { thick, colour }); }}><Icon on={on} /></button>)}
        </div>
        <hr />
        <div className="sx-border-style" role="group" aria-label="Line thickness">
          <button type="button" aria-pressed={!thick} onClick={() => setThick(false)}>Thin</button>
          <button type="button" aria-pressed={thick} onClick={() => setThick(true)}>Thick</button>
        </div>
        <div className="sx-border-colours" role="group" aria-label="Line colour">
          {COLOURS.map((c) => <button key={c ?? "default"} type="button" title={c ?? "Default colour"} aria-label={c ?? "Default colour"} aria-pressed={colour === c} style={{ background: c ?? "var(--ink)" }} onClick={() => setColour(c)} />)}
        </div>
      </div>
    </details>
  );
}
