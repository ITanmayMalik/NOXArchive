import { useState } from "react";
import { useWorkspace, update } from "../../core/workspace.js";
import { sanitizeDocumentHtml, plainDocumentHtml } from "../../../../dist/features/documents-sanitize.js";
import { compressImage } from "../../pages/docs/image-compress.js";
import { chartImage } from "../../pages/sheets/chart-image.js";
import { libraryTitle } from "../../pages/docs/library.js";

/** Saves a chart as a picture, or adds it to the end of one of your documents. */
export default function ChartExport() {
  const [note, setNote] = useState("");
  const documents = useWorkspace((s) => s.notes).filter((n) => n.kind !== "sheet");
  const run = async (event, work) => {
    const card = event.target.closest(".sx-chart");
    try { setNote(await work(await chartImage(card))); } catch (error) { setNote(error.message || "The chart could not be exported."); }
    setTimeout(() => setNote(""), 3000);
  };
  const download = (e) => run(e, async (file) => {
    const a = document.createElement("a"); a.href = URL.createObjectURL(file); a.download = file.name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    return "Downloaded.";
  });
  const insert = (e) => {
    const id = e.target.value;
    if (!id) return;
    void run(e, async (file) => {
      const src = await compressImage(file);
      let title = "";
      update((d) => {
        const target = d.notes.find((n) => n.id === id);
        const before = target.html || (target.body ? plainDocumentHtml(target.body) : "");
        target.html = sanitizeDocumentHtml(`${before}<p><img src="${src}" alt="Chart"></p>`);
        target.updatedAt = Date.now();
        title = libraryTitle(target);
      });
      return `Added to ${title.slice(0, 40)}.`;
    });
  };
  return (
    <div className="sx-chart-export">
      <button type="button" onClick={download}>Download image</button>
      <select aria-label="Add this chart to a document" value="" onChange={insert}>
        <option value="">Add to a document…</option>
        {documents.map((n) => <option key={n.id} value={n.id}>{libraryTitle(n).slice(0, 60)}</option>)}
      </select>
      {note ? <span role="status">{note}</span> : null}
    </div>
  );
}
