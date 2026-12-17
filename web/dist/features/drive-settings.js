import {esc} from "../store.js";
import {createDriveClient,driveExport} from "./drive-client.js";

/** Builds the Drive integration's user-facing controls around a session-only OAuth client. @param {object} options Host callbacks. @param {Function} options.getState Returns latest local workspace. @param {Function} options.onImport Opens the normal reviewed import flow. @param {Function} options.onReopen Restores Connections after the Google picker closes. @param {Function} options.onNotice Reports errors outside the settings dialog. @returns {object} Settings markup and preparation functions. */
export function createDriveSettings({getState,onImport,onReopen,onNotice}) {
  const client=createDriveClient();let prepared=false,busy=false;
  /** Renders current account status and explicit file-transfer options. @returns {string} Escaped settings section. */
  function markup() {
    const state=getState(),connected=client.connected(),user=client.user();
    return `<section class="drive-settings" aria-label="Google Drive"><div class="connection-heading"><span class="connection-logo" aria-hidden="true">△</span><div><h3>Google Drive</h3><p>${connected?`Connected${user?.emailAddress?` · ${esc(user.emailAddress)}`:" for this session"}`:"Bring documents into NOX Archive and send copies back to Drive."}</p></div><span class="connection-state">${connected?"Connected":"Not connected"}</span></div><p class="muted">You choose which files NOX Archive can access. Google Docs import as plain text; task spreadsheets import their first sheet as CSV. Formatting and document comments are not transferred.</p><div class="connection-actions">${connected?'<button type="button" class="button primary" data-drive-action="import">Import from Drive</button><button type="button" class="button secondary" data-drive-action="disconnect">Disconnect</button>':`<button type="button" class="button primary" data-drive-action="connect" ${prepared?"":"disabled"}>${prepared?"Connect Google Drive":"Preparing connection…"}</button>`}</div><p id="drive-status" role="status" aria-live="polite"></p>${connected?`<form id="drive-export-form"><label>Export a copy<select name="document" required><option value="" disabled selected>Choose a note or project task list</option><optgroup label="Notes">${state.notes.map(note=>`<option value="note:${esc(note.id)}">${esc((note.body?.split("\n")[0] || note.author || "Empty note").slice(0,70))}</option>`).join("")}</optgroup><optgroup label="Project tasks">${state.projects.map(project=>`<option value="tasks:${esc(project.id)}">${esc(project.name)} | task CSV</option>`).join("")}</optgroup></select></label><p class="muted" id="drive-export-summary">Notes export as .txt; task lists export as .csv. Each export creates a new file in My Drive.</p><button class="button secondary" type="submit">Export to Drive</button></form>`:""}<p class="connection-privacy">Your Google access token stays in memory and expires. Reloading requires reconnecting. Connecting Drive does not sign you into NOX Archive or synchronize your workspace automatically.</p><details class="drive-setup"><summary>Connection setup or troubleshooting</summary><p>Enable the Google Drive and Google Picker APIs in the same Cloud project. Add <code>${esc(location.origin)}</code> to the web OAuth client's authorized JavaScript origins, configure its consent audience, and allow this origin and <code>https://docs.google.com/*</code> on the Picker browser API key. Setup details: <a href="https://developers.google.com/workspace/drive/picker/guides/web-picker" target="_blank" rel="noopener noreferrer">Google's Picker setup guide</a>.</p></details></section>`;
  }
  /** Updates a still-visible status message without rebuilding settings or discarding form fields. @param {string} message User-facing result. */
  function status(message) {const node=document.querySelector("#drive-status");if(node)node.textContent=message;else onNotice(message);}
  /** Warms the SDK before a button gesture so the browser can open Google's consent window. @returns {Promise<void>} Preparation result surfaced in the panel. */
  async function prepare() {
    try{await client.prepare();prepared=true;const button=document.querySelector('[data-drive-action="connect"]');if(button){button.disabled=false;button.textContent="Connect Google Drive";}}
    catch(error){status(error.message);const button=document.querySelector('[data-drive-action="connect"]');if(button){button.disabled=false;button.textContent="Retry connection setup";button.dataset.driveAction="prepare";}}
  }
  /** Handles explicit connect, import and disconnect requests, never initiating consent automatically. @param {MouseEvent} event User click. @returns {Promise<void>} Completion of the requested operation. */
  async function click(event) {
    const button=event.target.closest?.("[data-drive-action]");if(!button||busy)return;event.preventDefault();const action=button.dataset.driveAction;
    if(action==="prepare"){button.disabled=true;await prepare();return;}
    busy=true;button.disabled=true;
    try{
      if(action==="connect") {status("Choose your Google account and the files permission in the Google window.");await client.connect();try{await client.account();}catch{}onReopen();}
      if(action==="disconnect") {const revoked=await client.disconnect();onReopen();status(revoked?"Google Drive disconnected.":"Disconnected in NOX Archive. Google could not confirm permission revocation; remove NOX Archive in your Google account's third-party connections if needed.");}
      if(action==="import") {
        document.querySelector("#modal").close();
        const selected=await client.pick();if(!selected.length){onReopen();return;}
        onNotice("Reading the selected Google Drive files…");const result=await client.download(selected);
        onImport(result.files,result.failures);
      }
    }catch(error){if(action==="import")onReopen();status(error.message);}
    finally{busy=false;if(button.isConnected)button.disabled=false;}
  }
  /** Previews the exact export filename before the user sends anything to Google. @param {Event} event Export selection change. */
  function change(event) {if(!event.target.matches('#drive-export-form select'))return;try{const [kind,id]=event.target.value.split(":"),file=driveExport(getState(),kind,id);document.querySelector("#drive-export-summary").textContent=`Creates “${file.name}” in My Drive. Existing files are not changed.`;}catch(error){status(error.message);}}
  /** Uploads only an explicitly selected new copy; no automatic retry can create duplicate exports. @param {SubmitEvent} event Export form submission. @returns {Promise<void>} Upload completion. */
  async function submit(event) {
    if(event.target.id!=="drive-export-form")return;event.preventDefault();if(busy||!event.target.reportValidity())return;
    const [kind,id]=event.target.elements.document.value.split(":"),button=event.target.querySelector('button[type="submit"]');busy=true;button.disabled=true;
    try{status("Exporting a new copy to Google Drive…");const file=driveExport(getState(),kind,id);await client.upload(file);status(`“${file.name}” was exported to My Drive. Existing files were not changed.`);}catch(error){if(!client.connected())onReopen();status(error.message);}finally{busy=false;if(button.isConnected)button.disabled=false;}
  }
  document.addEventListener("click",click);document.addEventListener("submit",submit);document.addEventListener("change",change);
  /** Reads only files explicitly selected in the connected Google picker. @returns {Promise<object>} Downloaded files and per-file failures. */
  async function pickImport(){if(!client.connected())throw Error("Connect Google Drive in Account settings first.");const selection=await client.pick();return selection.length?client.download(selection):{files:[],failures:[]};}
  return {markup,prepare,pickImport,connected:()=>client.connected()};
}
