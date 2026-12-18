import {esc} from "../../store.js";
import {workspaceStorageKey} from "../cloud/account-session.js";
import {createVaultSession} from "./vault-session.js";
import {lockoutLeft,recordWrongPassword,clearWrongPasswords,clock} from "./vault-lockout.js";
import {parseDotEnv,formatDotEnv} from "./vault-dotenv.js";
import {savedVaultEnvelope} from "./vault-storage.js";
import {publishVaultState} from "./vault-state.js";
import {webVaultAccess,vaultPermitted} from "./vault-access.js";
import {currentPlan} from "../plans.js";
import {addKeyForm,vaultActionForm,editKeyForm,secretInput} from "./vault-view.js";

/** Binds encrypted vault operations separately from rendering and workspace business logic. @param {object} options State, encrypted persistence, dialog, rendering and notices. @returns {object} Route, lock and dialog lifecycle hooks. */
export function createWebVault({getState,save,onChange,openDialog,onNotice}){
  const controller=new AbortController(),{signal}=controller,urls=new Set();let active="",environment="Development",query="",owner="",revealed=new Set(),holding=null,holdTimer=0,waitTimer=0,picker=false,ownDialog=false,pendingDrafts=[],pendingTransfer="",working=false,operationId=0;
  /** Reads only a project's encrypted envelope. @param {string} id Project identity. @returns {string} Ciphertext. */
  function envelope(id){const project=getState().projects.find(project=>project.id===id);if(!project)return "";const saved=savedVaultEnvelope(id);if((project.vault||"")!==saved)project.vault=saved;return saved;}
  /** Saves ciphertext once and restores the original revision on failure. @param {string} id Project identity. @param {string} expected Existing revision. @param {string} encrypted New envelope. @returns {boolean} Successful write. */
  function commit(id,expected,encrypted){const project=getState().projects.find(item=>item.id===id);if(!project||envelope(id)!==expected||savedVaultEnvelope(id)!==expected)return false;const before=project.vault;project.vault=encrypted;if(!save()){if(before===undefined)delete project.vault;else project.vault=before;return false;}return true;}
  const session=createVaultSession({getEnvelope:envelope,commit,maxKeys:()=>webVaultAccess().testing?1000:currentPlan().vaultKeys??0});
  /** The open vault stays usable; opening one still needs a recent two-factor code. */
  function permitted(){return vaultPermitted(webVaultAccess(),session.snapshot().unlocked,owner);}
  /** While wrong passwords have closed the door, count the wait down and keep the button off. */
  function showLockout(){clearTimeout(waitTimer);const form=document.querySelector('#vault-unlock-form[data-mode="unlock"]');if(!form||!active)return;const left=lockoutLeft(active),button=form.querySelector('button[type="submit"]'),line=form.querySelector("#vault-error"),field=form.querySelector("#vault-password");if(left){form.dataset.locked="true";button.disabled=true;field.disabled=true;line.textContent="Too many wrong passwords. Try again in "+clock(left)+".";waitTimer=setTimeout(showLockout,500);}else if(form.dataset.locked){delete form.dataset.locked;button.disabled=false;field.disabled=false;line.textContent="";}}
  /** Publishes safe metadata before the host rerenders its project screen. */
  function refresh(){publishVaultState(session.snapshot());onChange();filter();}
  /** Removes vault form fields and short-lived reveal text from the modal. */
  function clearModal(){const modal=document.querySelector("#modal");if(!modal?.querySelector('[id^="vault-"]'))return;modal.querySelectorAll("input,textarea").forEach(field=>{field.value="";field.defaultValue="";if(field.tagName==="TEXTAREA")field.textContent="";});if(modal.open)modal.close();modal.replaceChildren();}
  /** Locks immediately without serializing a key, password or plaintext secret. @param {boolean} repaint Whether to rerender the active screen. */
  function lock(repaint=true){operationId++;release();clearTimeout(waitTimer);revealed.clear();owner="";document.querySelectorAll(".vault-value").forEach(node=>{node.textContent="••••••••";});session.lock();publishVaultState(session.snapshot());pendingDrafts.length=0;pendingTransfer="";picker=false;working=false;clearModal();for(const url of urls)URL.revokeObjectURL(url);urls.clear();if(repaint&&active)onChange();}
  /** Restricts every action to the visible, permitted project vault. */
  function allowed(){if(!active||!permitted()||document.hidden)throw Error("Open an authorized project vault first.");}
  /** Guards asynchronous results after route changes or background locking. @param {string} id Original active project. */
  function stillActive(id){allowed();if(active!==id||!session.snapshot().unlocked)throw Error("Vault locked. Unlock it and try again.");}
  /** Opens a vault-owned native dialog without triggering another screen's lock hook. @param {string} title Dialog title. @param {string} body Safe form markup. */
  function dialog(title,body){ownDialog=true;try{openDialog(title,body);}finally{ownDialog=false;}}
  /** Shows a form-associated error without exposing secret values in notifications. @param {Element|null} form Submitted form. @param {Error} error Failure. */
  function report(form,error){const target=form?.isConnected?form.querySelector('.vault-dialog-error,#vault-error'):document.querySelector('#vault-error,#vault-status');if(target)target.textContent=error.message;const password=form?.querySelector('input[data-vault-sensitive]');if(password?.isConnected){password.focus();document.dispatchEvent(new CustomEvent("bulletin:invalid-action",{detail:{element:password}}));}}
  /** Runs one UI operation, clears sensitive fields and restores controls on failure. @param {HTMLFormElement} form Source form. @param {Function} operation Async vault operation. @returns {Promise<void>} Settled UI operation. */
  async function perform(form,operation){if(working)return;const original=active,token=++operationId;working=true;form.setAttribute("aria-busy","true");form.querySelectorAll('button[type="submit"]').forEach(button=>button.disabled=true);try{allowed();await operation(original);}catch(error){if(active===original&&token===operationId){if(!session.snapshot().unlocked&&form.id!=="vault-unlock-form"){clearModal();refresh();onNotice(error.message);}else report(form,error);}}finally{if(token===operationId)working=false;if(form.isConnected){form.removeAttribute("aria-busy");form.querySelectorAll('button[type="submit"]').forEach(button=>button.disabled=false);showLockout();}form.querySelectorAll('input[data-vault-sensitive]').forEach(field=>field.value="");}}
  /** Downloads a user-requested encrypted transfer without navigating away from the vault. @param {string} text Ciphertext. */
  function download(text,name="NOX Archive-encrypted-secret.txt"){const url=URL.createObjectURL(new Blob([text],{type:"text/plain;charset=utf-8"}));urls.add(url);const link=document.createElement("a");link.href=url;link.download=name;link.click();setTimeout(()=>{URL.revokeObjectURL(url);urls.delete(url);},1000);}
  /** Filters redacted labels without replacing the focused search field. */
  function filter(){showLockout();const search=document.querySelector("#vault-search");if(search&&search.value!==query)search.value=query;let shown=0;document.querySelectorAll('[data-vault-entry]').forEach(row=>{const match=row.dataset.environment===environment&&row.querySelector("h3").textContent.toLocaleLowerCase().includes(query.toLocaleLowerCase());row.hidden=!match;if(match)shown++;});document.querySelectorAll('[data-vault-environment]').forEach(button=>button.setAttribute("aria-pressed",String(button.dataset.vaultEnvironment===environment)));
    document.querySelectorAll('[data-vault-entry]').forEach(row=>{const id=row.dataset.vaultEntry,shown=revealed.has(id)&&session.snapshot().unlocked,node=row.querySelector(".vault-value"),button=row.querySelector('[data-vault-action="reveal"]');if(!node||!button)return;let value="••••••••";if(shown){try{value=session.reveal(id);}catch{revealed.delete(id);}}if(node.textContent!==value)node.textContent=value;node.classList.toggle("shown",shown);button.setAttribute("aria-pressed",String(shown));button.title=shown?"Hide":"Reveal";});
    const none=document.querySelector("#vault-no-matches");if(none)none.hidden=shown>0||!session.snapshot().entries.length;}
  /** Says something on the vault page itself, without a popup. @param {string} message Text. */
  function status(message){const node=document.querySelector("#vault-status");if(node)node.textContent=message;}
  /** Deleting is held for two seconds, like every other delete. The bar drains if it is let go early. @param {Event} event Press. */
  function hold(event){const button=event.target.closest?.('[data-vault-action="delete"]');if(!button||working||(event.type==="keydown"?![" ","Enter"].includes(event.key)||event.repeat:event.button!==0))return;
    try{allowed();}catch{return;}event.preventDefault();release();holding=button;button.classList.add("holding");holdTimer=setTimeout(()=>{release();void remove(button.dataset.id);},2000);}
  /** Cancels a hold. */
  function release(){clearTimeout(holdTimer);holding?.classList.remove("holding");holding=null;}
  /** Copies one value. @param {string} id Secret identity. */
  async function copy(id){try{if(!navigator.clipboard?.writeText)throw Error("Clipboard access is unavailable. Reveal the value and copy it manually.");await navigator.clipboard.writeText(session.reveal(id));status("Copied.");}catch(error){status(error.message);}}
  /** Deletes one key after its second click. @param {string} id Secret identity. */
  async function remove(id){try{await session.remove(id);revealed.delete(id);refresh();onNotice("Encrypted key deleted.");}catch(error){status(error.message);}}
  /** Downloads the selected environment as a .env file. */
  function exportEnv(){try{const label=environment==="Production"?"prod":"dev";download(formatDotEnv(session.plaintext(environment)),label+".env");status("Downloaded "+label+".env. It is not encrypted, so keep it private.");}catch(error){status(error.message);}}
  /** Handles the vault's own buttons. @param {MouseEvent} event Activation. */
  function click(event){
    const peek=event.target.closest?.("[data-vault-peek]");if(peek){const field=document.getElementById(peek.dataset.vaultPeek);if(field){const show=peek.getAttribute("aria-pressed")!=="true";if(field.classList.contains("vault-secret")||field.dataset.masked){field.classList.toggle("vault-secret",!show);field.dataset.masked="true";}else field.type=show?"text":"password";peek.setAttribute("aria-pressed",String(show));}return;}
    const button=event.target.closest?.("[data-vault-action],[data-vault-environment]");if(!button)return;
    try{allowed();}catch{return;}
    if(button.dataset.vaultEnvironment){environment=button.dataset.vaultEnvironment;filter();return;}
    const action=button.dataset.vaultAction;
    if(action==="lock"){lock();document.querySelector("#vault-password")?.focus();return;}
    if(working)return;
    if(action==="add"){dialog("Add encrypted key",addKeyForm(environment));return;}
    if(action==="edit"){const entry=session.snapshot().entries.find(item=>item.id===button.dataset.id);if(entry)dialog("Edit encrypted key",editKeyForm(entry));return;}
    if(action==="import-env"||action==="import-transfer"){picker=true;document.querySelector(action==="import-env"?"#vault-env-file":"#vault-transfer-file")?.click();return;}
    const id=button.dataset.id;
    if(action==="reveal"){revealed.has(id)?revealed.delete(id):revealed.add(id);filter();return;}
    if(action==="copy"){void copy(id);return;}
    if(action==="delete")return;
    if(action==="transfer"){dialog("Encrypted secret transfer",vaultActionForm(id));return;}
    if(action==="export-env"){exportEnv();}
  }
  /** Applies forms without involving generic workspace form handlers. @param {SubmitEvent} event Submission. */
  function submit(event){const form=event.target;if(!["vault-unlock-form","vault-add-form","vault-edit-form","vault-action-form","vault-import-env-form","vault-import-transfer-form"].includes(form.id))return;event.preventDefault();event.stopImmediatePropagation();if(!form.reportValidity()||working)return;
    const data=new FormData(form);form.querySelectorAll('input[data-vault-sensitive]').forEach(field=>field.value="");
    perform(form,async original=>{
      if(form.id==="vault-unlock-form"){
        const password=String(data.get("password"));if(form.dataset.mode==="create"){if(password!==data.get("confirmation"))throw Error("The passwords do not match.");await session.create(original,password);}else{
          if(lockoutLeft(original))throw Error("Too many wrong passwords.");
          try{await session.unlock(original,password);clearWrongPasswords(original);}catch(error){
            if(!/password is incorrect/.test(error.message))throw error;
            const {wait,left}=recordWrongPassword(original);if(wait){showLockout();throw Error("Too many wrong passwords. Try again in "+clock(wait)+".");}
            throw Error(`Wrong password. ${left} ${left===1?"try":"tries"} left before a wait.`);
          }
        }
        owner=webVaultAccess().uid;stillActive(original);refresh();return;
      }
      if(form.id==="vault-add-form"){await session.add([{name:data.get("name"),value:data.get("value"),environment:data.get("environment")}]);stillActive(original);document.querySelector("#modal").close();refresh();onNotice("Encrypted key saved.");return;}
      if(form.id==="vault-edit-form"){await session.edit(form.dataset.id,{name:data.get("name"),environment:data.get("environment"),...(data.has("replaceValue")?{value:String(data.get("value")||"")}:{})});stillActive(original);document.querySelector("#modal").close();refresh();onNotice("Encrypted key updated.");return;}
      if(form.id==="vault-import-env-form"){const drafts=pendingDrafts;await session.add(drafts);stillActive(original);pendingDrafts=[];document.querySelector("#modal").close();refresh();onNotice(`${drafts.length} keys imported and encrypted.`);drafts.length=0;return;}
      if(form.id==="vault-import-transfer-form"){const text=pendingTransfer;await session.importTransfer(text,String(data.get("password")),environment);stillActive(original);pendingTransfer="";document.querySelector("#modal").close();refresh();onNotice("Encrypted secret imported.");return;}
      if(data.get("transferPassword")!==data.get("confirmation"))throw Error("The transfer passwords do not match.");const encrypted=await session.transfer(form.dataset.id,String(data.get("transferPassword")));stillActive(original);download(encrypted);document.querySelector("#modal").close();onNotice("Encrypted transfer downloaded. Share its password separately.");
    });
  }
  /** Reads only bounded selected files; plaintext .env drafts never enter workspace storage. @param {Event} event File selection. @returns {Promise<void>} Import review. */
  async function file(event){const input=event.target;if(input.id==="vault-replace-value"){const field=document.querySelector('#vault-edit-form [name="value"]');if(field)field.disabled=!input.checked;return;}if(!["vault-env-file","vault-transfer-file"].includes(input.id))return;picker=false;const selected=input.files?.[0];input.value="";if(!selected)return;const original=active;
    try{allowed();stillActive(original);if(selected.size>65_536)throw Error("Choose a file under 64 KiB.");const bytes=new Uint8Array(await selected.arrayBuffer());let text;try{text=new TextDecoder("utf-8",{fatal:true}).decode(bytes);}finally{bytes.fill(0);}stillActive(original);
      if(input.id==="vault-env-file"){pendingDrafts=parseDotEnv(text,environment);dialog("Import .env",`<form id="vault-import-env-form"><p>Import ${pendingDrafts.length} keys into <strong>${environment==="Production"?"Prod":"Dev"}</strong>. Existing names will not be overwritten.</p><ul class="vault-import-preview">${pendingDrafts.slice(0,100).map(draft=>`<li>${esc(draft.name)}</li>`).join("")}</ul>${pendingDrafts.length>100?`<p>And ${pendingDrafts.length-100} more keys.</p>`:""}<p class="vault-dialog-error" role="alert"></p><div class="modal-actions"><button type="button" class="button secondary" data-action="close-modal">Cancel</button><button type="submit" class="button primary">Import encrypted keys</button></div></form>`);}
      else{pendingTransfer=text;dialog("Import encrypted secret",`<form id="vault-import-transfer-form" autocomplete="off"><p>Enter the transfer password from the sender. The key will be added to ${environment==="Production"?"Prod":"Dev"}.</p><label>Transfer password<input name="password" ${secretInput} required maxlength="1024"></label><p class="vault-dialog-error" role="alert"></p><div class="modal-actions"><button type="button" class="button secondary" data-action="close-modal">Cancel</button><button type="submit" class="button primary">Import secret</button></div></form>`);}
    }catch(error){onNotice(error instanceof TypeError?"This file must contain valid UTF-8 text.":error.message);}
  }
  /** Clears modal-only drafts when a vault dialog closes. @param {Event} event Native close. */
  function closed(event){if(event.target.id!=="modal"||event.target.open)return;if(event.target.querySelector('[id^="vault-"]'))clearModal();pendingDrafts.length=0;pendingTransfer="";}
  /** Clears sensitive DOM before native cancellation or a close-button default can hide it. @param {Event} event Native cancel or close activation. */
  function cancel(event){if(event.target.matches?.('#vault-env-file,#vault-transfer-file')){picker=false;return;}const modal=document.querySelector("#modal"),close=event.type==="cancel"&&event.target===modal||event.target.closest?.('[data-action="close-modal"]');if(!close||!modal?.querySelector('[id^="vault-"]'))return;if(event.type==="cancel")event.preventDefault();if(working)lock();else clearModal();}
  /** Redacts textarea default content before programmatic native closes. @param {ToggleEvent} event Dialog toggle. */
  function beforeToggle(event){if(event.newState!=="closed"||event.target.id!=="modal")return;event.target.querySelectorAll('[data-vault-sensitive]').forEach(field=>{field.value="";field.defaultValue="";if(field.tagName==="TEXTAREA")field.textContent="";});}
  /** Closes key menus when clicking elsewhere. @param {PointerEvent} event Pointer activation. */
  function outside(event){document.querySelectorAll('.vault-row-menu[open]').forEach(menu=>{if(!menu.contains(event.target))menu.open=false;});}
  /** Locks on a different project or screen before it is rendered. @param {string} page Route kind. @param {string} id Project ID. @param {string} view Project section. */
  function prepareRoute(page,id,view){const next=page==="project"&&view==="vault"&&(webVaultAccess().allowed||id===active&&permitted())?id:"";if(next!==active){lock(false);active=next;environment="Development";query="";}showLockout();}
  /** Reconciles live remote or sibling-tab vault updates without locking when keys can refresh in place. */
  async function syncRemote(){if(!active)return;try{const project=getState().projects.find(item=>item.id===active),saved=savedVaultEnvelope(active);if(project&&(project.vault||"")!==saved)project.vault=saved;if(session.snapshot().unlocked){const outcome=await session.syncEnvelope(active);if(outcome==="updated"||outcome==="locked"){if(outcome==="locked")owner="";refresh();}}else onChange();}catch{lock();onNotice("The saved vault is unavailable. Reload before continuing.");}}
  /** Drops the session when another feature opens a modal over the vault. */
  function beforeDialog(){if(!ownDialog&&active&&(session.snapshot().unlocked||working))lock();}
  document.addEventListener("click",click,{signal});document.addEventListener("click",cancel,{capture:true,signal});document.addEventListener("submit",submit,{capture:true,signal});document.addEventListener("change",file,{signal});document.addEventListener("cancel",cancel,{capture:true,signal});document.addEventListener("beforetoggle",beforeToggle,{capture:true,signal});
  document.addEventListener("input",event=>{if(event.target.id==="vault-search"){query=event.target.value;filter();}},{signal});document.addEventListener("pointerdown",outside,{signal});document.addEventListener("pointerdown",hold,{signal});document.addEventListener("keydown",hold,{signal});for(const type of ["pointerup","pointercancel","keyup","focusout"])document.addEventListener(type,release,{signal});document.addEventListener("pointerout",event=>{if(holding&&!holding.contains(event.relatedTarget))release();},{signal});document.addEventListener("close",closed,{capture:true,signal});
  document.addEventListener("visibilitychange",()=>{if(document.hidden)lock();},{signal});window.addEventListener("pagehide",()=>lock(false),{signal});window.addEventListener("storage",event=>{if(event.key!==workspaceStorageKey()||!active)return;void syncRemote();},{signal});
  return {prepareRoute,beforeDialog,lock,syncRemote,paint:filter,cleanup:()=>{lock(false);controller.abort();}};
}
