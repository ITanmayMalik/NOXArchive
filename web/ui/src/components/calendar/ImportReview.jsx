import { useEffect } from "react";
import { createPortal } from "react-dom";
import { icon } from "../../../../dist/icons.js";
import { svgElement } from "../project/svg.jsx";

/** Legacy import dialog (dialog() markup) rendered into the shell's #modal element. */
export default function ImportReview({ open, review, error, onFile, onConfirm, onClose }) {
  const modal = document.getElementById("modal");

  useEffect(() => {
    if (!modal) return;
    if (open && !modal.open) modal.showModal();
    if (!open && modal.open) modal.close();
  }, [modal, open]);

  useEffect(() => {
    if (!modal) return undefined;
    const closed = () => onClose();
    modal.addEventListener("close", closed);
    return () => modal.removeEventListener("close", closed);
  }, [modal, onClose]);

  if (!modal || !open) return null;
  const counts = review?.counts;
  return createPortal(
    <>
      <div className="modal-heading">
        <h2 id="modal-title">Import calendar</h2>
        <button type="button" className="icon-button" data-action="close-modal" aria-label="Close dialog" onClick={() => modal.close()}>
          {svgElement(icon("close"))}
        </button>
      </div>
      <section className="calendar-transfer-dialog">
        <p>Export an .ics file from Google, Outlook, Apple Calendar or another calendar. Events and dated to-dos become unassigned tasks. Reimport updates linked items; local edits are protected. Recurring series and cancelled items are reported and skipped.</p>
        <label>
          Calendar file
          <input id="calendar-file" type="file" accept=".ics,text/calendar" onChange={onFile} />
        </label>
        <div id="calendar-import-review" role="status">
          {error && <p>{error}</p>}
          {review && (
            <>
              <p>{counts.added} new · {counts.updated} updates · {counts.unchanged} unchanged · {counts.conflicts} local edits protected</p>
              <div className="calendar-preview-list">
                {review.events.map((item) => (
                  <article key={item.uid}><strong>{item.title}</strong><small>{item.day}</small></article>
                ))}
                {review.warnings.map((warning) => <p key={warning}>{warning}</p>)}
              </div>
              <div className="modal-actions">
                <button type="button" className="button primary" id="calendar-import-confirm" disabled={!review.events.length} onClick={onConfirm}>
                  Import reviewed items
                </button>
              </div>
            </>
          )}
        </div>
      </section>
    </>,
    modal,
  );
}
