// Opens the shared Connect GitHub dialog from anywhere (Development tab, Account settings). Mounts its own React root.
import { createElement } from "react";
import { createRoot } from "react-dom/client";
import ConnectGithubDialog from "./ConnectGithubDialog.jsx";

let root = null, host = null;
/** Opens the dialog; `projectId` preselects (but does not lock) the project. @param {{projectId?:string}} opts Options. */
export function openConnectGithub({ projectId = "" } = {}) {
  const modal = document.getElementById("modal"); if (!modal) return;
  close();
  if (modal.open) modal.close();
  modal.replaceChildren();
  host = document.createElement("div"); document.body.appendChild(host);
  root = createRoot(host);
  root.render(createElement(ConnectGithubDialog, { projectId: String(projectId || ""), onClose: close }));
}
function close() {
  const r = root, h = host; root = host = null;
  if (r) queueMicrotask(() => { r.unmount(); h?.remove(); });
}
