import {icon} from "../icons.js";
import {currentPlan} from "./plans.js";
let cleanup=()=>{};

/** Opens a source chooser before reading or saving any files. @param {object} options Host callbacks. @param {Function} options.openDialog Shared modal. @param {Function} options.onFiles Reviewed selection callback. @param {Function} options.onDrive Connected Drive picker. @param {Function} options.connected Drive status. @param {Function} options.onConnections Account connection settings. @returns {void} Dialog is shown. */
export function openImportEntry({openDialog,onFiles,onDrive,connected,onConnections}){
 cleanup();const plan=currentPlan(),drive=connected();
 openDialog("Import",`<section id="import-entry" class="import-entry"><div class="import-drop-zone" tabindex="0" role="button" aria-label="Choose files or drop them here">${icon("download")}<strong>Drop files here</strong><span>or choose files from your computer</span></div><input id="import-entry-files" type="file" accept=".txt,.md,.markdown,.html,.htm,.docx,.csv" multiple hidden><div class="import-source-grid"><button type="button" class="button secondary" data-import-source="computer">${icon("note")}<span>Computer</span></button><button type="button" class="button secondary" data-import-source="drive">${icon("projects")}<span>Google Drive<small>${drive?"Connected":"Connect account"}</small></span></button><button type="button" class="button secondary" data-import-source="onedrive">${icon("projects")}<span>OneDrive<small>Synced folder</small></span></button></div><p class="import-entry-help">TXT, Markdown, HTML, Word (.docx) or task CSV · ${plan.importBytes/1_000_000} MB per file · Up to 20 files</p><p id="import-entry-status" role="status"></p></section>`);
 const modal=document.querySelector("#modal"),root=modal.querySelector("#import-entry"),file=root.querySelector('input'),abort=new AbortController();
 cleanup=()=>abort.abort();modal.addEventListener("close",cleanup,{once:true});
 /** Passes an immutable selection to the existing reviewed importer. @param {Iterable<File>} files Chosen files. */
 function select(files){const selection=[...files];if(!selection.length)return;modal.close();onFiles(selection);}
 file.addEventListener("change",()=>select(file.files),{signal:abort.signal});
 root.addEventListener("click",async event=>{
  const button=event.target.closest("[data-import-source]"),source=button?.dataset.importSource;
  if(source==="drive"){
   if(!drive){modal.close();onConnections();return;}
   modal.close();try{const result=await onDrive();if(result?.files.length||result?.failures.length)onFiles(result.files,result.failures);else openImportEntry({openDialog,onFiles,onDrive,connected,onConnections});}catch(error){openImportEntry({openDialog,onFiles,onDrive,connected,onConnections});document.querySelector("#import-entry-status").textContent=error.message;}return;
  }
  if(source||event.target.closest(".import-drop-zone")){
   if(source==="onedrive")root.querySelector("#import-entry-status").textContent="Choose a file from your synced OneDrive folder in the file picker. Other synced cloud folders work too.";
   file.click();
  }
 },{signal:abort.signal});
 root.querySelector(".import-drop-zone").addEventListener("keydown",event=>{if(event.key==="Enter"||event.key===" "){event.preventDefault();file.click();}},{signal:abort.signal});
 for(const type of ["dragenter","dragover"])root.addEventListener(type,event=>{if(event.dataTransfer?.types.includes("Files")){event.preventDefault();event.stopPropagation();root.classList.add("import-dragging");}},{signal:abort.signal});
 root.addEventListener("dragleave",()=>root.classList.remove("import-dragging"),{signal:abort.signal});
 root.addEventListener("drop",event=>{event.preventDefault();event.stopPropagation();root.classList.remove("import-dragging");select(event.dataTransfer?.files||[]);},{signal:abort.signal});
}
