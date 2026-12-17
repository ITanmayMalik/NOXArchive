import { useLayoutEffect, useRef, useState } from "react";
import { LETTER, PITCH, paginate, pageSetup, printCss } from "../../pages/docs/pagination.js";
import "./pages.css";

/** The blocks a break can fall between: each paragraph, and each item of a list. */
function breakable(editor) {
  const out = [];
  [...editor.children].forEach((el, i) => {
    const path = `#note-body > :nth-child(${i + 1})`;
    if (el.tagName === "UL" || el.tagName === "OL") [...el.children].forEach((li, j) => out.push({ el: li, path: `${path} > :nth-child(${j + 1})` }));
    else out.push({ el, path });
  });
  return out;
}

/**
 * Draws Letter pages behind the text and pushes blocks past each page's bottom margin. The breaks live in a style rule,
 * so nothing about pages is ever saved into the document.
 */
export default function Pages({ editorRef, paged, setup, onLayout, onEdit }) {
  const style = useRef(null), report = useRef(onLayout), [pages, setPages] = useState(1);
  const { header, footer, numbers, skipFirst } = pageSetup(setup);
  report.current = onLayout;

  useLayoutEffect(() => {
    const editor = editorRef.current, rules = style.current;
    if (!editor || !paged) { if (rules) rules.textContent = ""; setPages(1); return; }
    let frame = 0, last = "";
    const lay = () => {
      frame = 0;
      rules.textContent = "";
      const blocks = breakable(editor);
      const measured = blocks.map(({ el }) => {
        // A diagram sits in the space under its code block, so that space belongs to the block.
        const extra = el.tagName === "PRE" ? Math.max(0, parseFloat(getComputedStyle(el).marginBottom) - 24) : 0;
        return { top: el.offsetTop - (el.offsetParent === editor ? 0 : editor.offsetTop), height: el.offsetHeight + extra };
      });
      const result = paginate(measured);
      const css = result.pushes.map(({ index, margin }) => `${blocks[index].path} { margin-top: ${margin}px !important; }`).join("\n");
      rules.textContent = css ? `@media screen { ${css} }` : "";
      setPages(result.pages);
      const next = `${css}|${result.pages}`;
      if (next !== last) { last = next; report.current?.(next); }
    };
    const soon = () => { frame ||= requestAnimationFrame(lay); };
    lay();
    const resized = new ResizeObserver(soon); resized.observe(editor);
    const edited = new MutationObserver(soon); edited.observe(editor, { childList: true, subtree: true, characterData: true, attributes: true });
    document.fonts?.addEventListener("loadingdone", soon);
    return () => { cancelAnimationFrame(frame); resized.disconnect(); edited.disconnect(); document.fonts?.removeEventListener("loadingdone", soon); };
  }, [editorRef, paged]);

  useLayoutEffect(() => {
    const paper = editorRef.current?.parentElement;
    paper?.style.setProperty("--paper-height", `${pages * PITCH - LETTER.gap}px`);
  }, [editorRef, pages]);

  const margin = (page, where) => {
    const show = !(skipFirst && page === 0), top = where === "header";
    const text = show ? (top ? header : footer) : "";
    const at = show && numbers.startsWith(top ? "top" : "bottom") ? numbers.slice(numbers.indexOf("-") + 1) : "";
    return (
      <div className={`doc-margin is-${where}`} style={{ top: page * PITCH + (top ? 0 : LETTER.height - LETTER.margin) }} onDoubleClick={onEdit} title="Double-click to edit the header and footer">
        <span>{text}</span>{at && <b className={`is-${at}`}>{page + 1}</b>}
      </div>
    );
  };
  return (
    <>
      <style ref={style} />
      <style>{printCss(setup)}</style>
      {paged && Array.from({ length: pages }, (_, i) => (
        <div key={i} contentEditable={false}>
          <div className="doc-page" style={{ top: i * PITCH }} aria-hidden="true" />
          {margin(i, "header")}
          {margin(i, "footer")}
        </div>
      ))}
    </>
  );
}
