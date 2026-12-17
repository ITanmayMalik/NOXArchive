import { useEffect, useState } from "react";
import "./editor-head.css";

/** The name in an editor's top bar, typed straight into it. Saved on Enter or on leaving the field. */
export default function TitleInput({ value, placeholder, maxLength, onChange, label, id }) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  const commit = () => { const next = text.trim(); if (next && next !== value) onChange(next); else setText(value); };
  return <input id={id} className="doc-title-input" aria-label={label} placeholder={placeholder} maxLength={maxLength} value={text} size={Math.max(12, Math.min(34, text.length + 1))}
    onChange={(e) => setText(e.target.value)} onBlur={commit}
    onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter") e.currentTarget.blur(); }} />;
}
