import { statuses } from "../../../../dist/store.js";

const symbols = { "Not started": "○", "In progress": "◔", "In review": "◈", Done: "✓" };

/** Legacy statusIcon(): symbol with an accessible name, styled by status index. */
export default function StatusSymbol({ status }) {
  return (
    <span className={`status-symbol status-${statuses.indexOf(status)}`} aria-label={status}>
      {symbols[status]}
    </span>
  );
}
