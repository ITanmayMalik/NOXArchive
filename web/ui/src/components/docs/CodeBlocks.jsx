import { useEffect, useLayoutEffect, useState } from "react";

export const ZOOMS = [...["50", "75", "90", "100", "110", "125", "150", "175", "200"].map((z) => ({ value: z, label: `${z}%` })), { value: "fit", label: "Fit page" }, { value: "fill", label: "Fill width" }];
import YouTube from "../YouTube.jsx";
import { youtubeId } from "../../core/youtube.js";

const MERMAID = /^\s*(?:```\s*mermaid\s*\n)?\s*(?:graph|flowchart|sequenceDiagram|classDiagram|stateDiagram(?:-v2)?|erDiagram|journey|gantt|pie|mindmap|timeline|gitGraph|quadrantChart)\b/;
const sourceOf = (text) => text.replace(/^\s*```\s*mermaid\s*\n/, "").replace(/\n\s*```\s*$/, "");

/** The page scale for a zoom choice. "fit" shows a whole page; "fill" makes the page as wide as the window area. */
/** The page width that Fit and Fill scale: a letter page at 96 dots to the inch. */
export const PAGE = 816;
export function useZoom(zoom, areaRef, paged) {
  const [scale, setScale] = useState(1);
  useLayoutEffect(() => {
    // At 100% a page wider than the window is shrunk to fit, rather than scrolling sideways.
    const shrink = paged && zoom === "100";
    if (zoom !== "fit" && zoom !== "fill" && !shrink) { setScale(Number(zoom) / 100); return; }
    const area = areaRef.current;
    const measure = () => {
      const width = PAGE, room = area.clientWidth - 24; if (room <= 0) return;
      const tall = innerHeight - Math.max(0, area.getBoundingClientRect().top) - 24;
      setScale(shrink ? Math.min(1, room / width) : Math.max(0.3, Math.min(3, zoom === "fill" ? room / width : Math.min(room / width, tall / (width * 1.294)))));
    };
    measure();
    const watch = new ResizeObserver(measure); watch.observe(area); addEventListener("resize", measure);
    return () => { watch.disconnect(); removeEventListener("resize", measure); };
  }, [zoom, areaRef, paged]);
  return scale;
}

let mermaidReady, drawing = 0;
/** Draws a diagram. The library is large, so it is only fetched once a document holds a diagram. */
async function draw(source, dark) {
  mermaidReady ||= import("mermaid").then((m) => m.default);
  const mermaid = await mermaidReady;
  mermaid.initialize({ startOnLoad: false, securityLevel: "strict", theme: dark ? "dark" : "neutral", suppressErrorRendering: true, flowchart: { useMaxWidth: false }, sequence: { useMaxWidth: false }, gantt: { useMaxWidth: false } });
  const { svg } = await mermaid.render(`nox-diagram-${++drawing}`, source);
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function Diagram({ source, onHeight }) {
  const [image, setImage] = useState(""), [problem, setProblem] = useState("");
  useEffect(() => {
    let live = true;
    const timer = setTimeout(() => draw(source, document.documentElement.dataset.theme === "dark")
      .then((url) => { if (live) { setImage(url); setProblem(""); } })
      .catch((error) => { if (live) { setImage(""); setProblem(String(error?.message || "This diagram could not be drawn.").split("\n")[0]); } }), 350);
    return () => { live = false; clearTimeout(timer); };
  }, [source]);
  return (
    <figure className="doc-diagram" ref={(el) => el && onHeight(el.offsetHeight)}>
      {image ? <img src={image} alt="Diagram drawn from the code above" onLoad={(e) => onHeight(e.currentTarget.parentElement.offsetHeight)} /> : <p>{problem || "Drawing diagram…"}</p>}
    </figure>
  );
}

/**
 * Sits over the page, outside the editable text, so nothing here is ever saved into the document: a Copy button on each
 * code block, and the drawing under each Mermaid block.
 */
export default function CodeBlocks({ editorRef, version, moved }) {
  const [videos, setVideos] = useState([]);
  const [blocks, setBlocks] = useState([]), [heights, setHeights] = useState({}), [copied, setCopied] = useState(-1);
  useLayoutEffect(() => {
    const editor = editorRef.current; if (!editor) return;
    const measure = () => {
      const next = [...editor.querySelectorAll("pre")].map((pre) => ({ index: [...pre.parentElement.children].indexOf(pre) + 1, direct: pre.parentElement === editor, text: pre.textContent, top: pre.offsetTop, left: pre.offsetLeft, width: pre.offsetWidth, height: pre.offsetHeight }));
      setBlocks((old) => (JSON.stringify(old) === JSON.stringify(next) ? old : next));
      const found = [...editor.children].flatMap((el, i) => {
        const id = el.tagName === "PRE" ? "" : youtubeId(el.querySelector("a[href*='youtu']")?.getAttribute("href")) || youtubeId(el.textContent);
        if (!id) return [];
        // The player sits in padding added under the block, so page breaks count it as part of the block.
        const width = Math.min(560, el.clientWidth), room = Math.round(width * 9 / 16) + 12;
        return [{ id, index: i + 1, room, width, left: el.offsetLeft, top: el.offsetTop + el.offsetHeight - room + 6 }];
      });
      setVideos((old) => (JSON.stringify(old) === JSON.stringify(found) ? old : found));
    };
    measure();
    const watch = new ResizeObserver(measure); watch.observe(editor);
    return () => watch.disconnect();
  }, [editorRef, version, heights, moved]);
  const copy = (text, i) => navigator.clipboard?.writeText(text).then(() => { setCopied(i); setTimeout(() => setCopied(-1), 1500); });
  return (
    <>
      {/* Room for each drawing is made by a style rule, leaving the document's own markup alone. */}
      <style>{blocks.map((b, i) => b.direct && MERMAID.test(b.text) && heights[i] ? `#note-body > pre:nth-child(${b.index}) { margin-bottom: ${heights[i] + 16}px !important; }` : "").join("\n")}</style>
      <style>{videos.map((v) => `#note-body > :nth-child(${v.index}) { padding-bottom: ${v.room}px !important; }`).join("\n")}</style>
      {videos.map((v) => <div key={`${v.index}-${v.id}`} contentEditable={false} className="doc-video-slot" style={{ top: v.top, left: v.left, width: v.width }}><YouTube id={v.id} /></div>)}
      {blocks.map((b, i) => (
        <div key={i} contentEditable={false}>
          <button type="button" className="doc-code-copy" style={{ top: b.top + 6, left: b.left + 8 }} onMouseDown={(e) => e.preventDefault()} onClick={() => copy(sourceOf(b.text), i)}>{copied === i ? "Copied" : "Copy"}</button>
          {MERMAID.test(b.text) && <div className="doc-diagram-slot" style={{ top: b.top + b.height + 8, left: b.left, width: b.width }}>
            <Diagram source={sourceOf(b.text)} onHeight={(h) => setHeights((old) => (old[i] === h ? old : { ...old, [i]: h }))} />
          </div>}
        </div>
      ))}
    </>
  );
}
