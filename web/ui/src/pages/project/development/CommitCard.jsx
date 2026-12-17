import { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ago } from "./repository.js";

/** Quick summary beside a commit dot. It lives on the body so the scrolling graph cannot clip it. */
export default function CommitCard({ commit, box }) {
  const card = useRef(null), [at, setAt] = useState({ left: 0, top: 0, visibility: "hidden" });
  useLayoutEffect(() => {
    const { offsetWidth: w, offsetHeight: h } = card.current;
    const left = Math.max(8, Math.min(box.left + box.width / 2 - w / 2, window.innerWidth - w - 8));
    const above = box.top - h - 10;
    setAt({ left, top: above >= 8 ? above : box.bottom + 10 });
  }, [commit, box]);
  if (!commit) return null;
  return createPortal(
    <div ref={card} className="gh-hover-card" role="tooltip" style={at}>
      <strong>{commit.message.split("\n")[0]}</strong>
      <span>{commit.author.name} · {commit.branch}</span>
      <span><code>{commit.sha.slice(0, 7)}</code> · {ago(commit.date)}</span>
      {commit.stats ? <span><b className="gh-add">+{commit.stats.additions}</b> <b className="gh-del">-{commit.stats.deletions}</b> lines · {commit.files.length} {commit.files.length === 1 ? "file" : "files"}</span> : null}
      <em>Click for the full commit</em>
    </div>, document.body);
}
