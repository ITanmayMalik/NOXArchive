import { statusOf } from "./workflow.js";
import { projectFields, formatValue } from "./custom-fields.js";
import {boundedStream} from "./imports-docx.js";
const scope="https://www.googleapis.com/auth/drive.file",api="https://www.googleapis.com";
const scripts=new Map();

/** Loads one fixed Google SDK only after the user opens its integration. @param {string} url Google-owned library URL. @returns {Promise<void>} Library readiness. */
function loadScript(url) {
  if(scripts.has(url))return scripts.get(url);
  const task=new Promise((resolve,reject)=>{
    const script=document.createElement("script");script.src=url;script.async=true;script.nonce=document.querySelector("script[nonce]")?.nonce || "";
    const timer=setTimeout(()=>{script.remove();scripts.delete(url);reject(Error("Google could not load. Check your connection and try again."));},20000);
    script.onload=()=>{clearTimeout(timer);resolve();};script.onerror=()=>{clearTimeout(timer);script.remove();scripts.delete(url);reject(Error("Google could not load. Check your connection and try again."));};document.head.append(script);
  });scripts.set(url,task);return task;
}

/** Validates a Drive identifier before including it in a trusted API URL. @param {string} id Selected file ID. @returns {string} Encoded identifier. */
export function driveFileId(id) {if(typeof id!=="string"||!/^[A-Za-z0-9_-]{1,200}$/.test(id))throw Error("Google returned an invalid file identifier.");return encodeURIComponent(id);}

/** Constructs a new, non-overwriting export with a fixed MIME type. @param {object} state Workspace data. @param {string} kind Note or tasks export. @param {string} id Note/project ID. @returns {object} Filename and content for explicit upload. */
export function driveExport(state,kind,id) {
  if(kind==="note") {
    const note=state.notes.find(item=>item.id===id);if(!note)throw Error("Choose a note to export.");
    const name=String(note.body?.split("\n").find(line=>line.trim()) || note.author || "NOX Archive note").replace(/[\u0000-\u001f<>:"/\\|?*]/g," ").slice(0,90).trim();
    return {name:`${name || "NOX Archive note"}.txt`,mimeType:"text/plain",body:String(note.body || "")};
  }
  const project=state.projects.find(item=>item.id===id);if(kind!=="tasks"||!project)throw Error("Choose a project to export.");
  /** Quotes spreadsheet cells and neutralizes executable formula prefixes. @param {unknown} value Cell content. @returns {string} Safe CSV field. */
  const cell=value=>{const text=String(value??"");return `"${(/^-?\d+(\.\d+)?$/.test(text)?text:text.replace(/^[=+@\-\t\r]/,"'$&")).replace(/"/g,'""')}"`;};
  const fields=projectFields(project);
  const rows=state.tasks.filter(item=>item.project===id).map(task=>[task.title,statusOf(project,task).name,task.points,task.assignee,...fields.map(field=>formatValue(field,task.fields?.[field.id]))].map(cell).join(","));
  return {name:`${project.name.slice(0,80)} tasks.csv`,mimeType:"text/csv",body:[["Summary","Status","Story Points","Assignee",...fields.map(field=>/[",\r\n]/.test(field.name)?cell(field.name):field.name)].join(","),...rows].join("\r\n")};
}

/** Creates a least-privilege Drive session with tokens held exclusively in memory. @returns {object} Google authorization, picker, download and upload operations. */
export function createDriveClient() {
  let config=null,client=null,token=null,expires=0,user=null,ready=null;
  let pendingResolve=null,pendingReject=null,authTimer;
  /** Returns whether a live in-memory token remains valid. @returns {boolean} Connection state. */
  function connected() {return !!token&&Date.now()<expires;}
  /** Invalidates credentials after expiration or denial without storing them anywhere. */
  function clear() {token=null;expires=0;user=null;}
  /** Rejects only the active authorization request and clears its timeout. @param {Error} error Safe error. */
  function authFailed(error) {clearTimeout(authTimer);pendingReject?.(error);pendingResolve=pendingReject=null;}
  /** Prepares OAuth configuration and SDK ahead of the Connect button's user gesture. @returns {Promise<void>} Ready token client. */
  async function prepare() {
    if(ready)return ready;
    ready=(async()=>{
      const response=await fetch("/api/drive-config");if(!response.ok)throw Error("Drive configuration could not be loaded.");config=await response.json();
      if(!config.clientId||!config.apiKey||!config.appId)throw Error("Google Drive needs a web OAuth client, Picker API key and Cloud project number. See web/DRIVE_SETUP.md.");
      await loadScript("https://accounts.google.com/gsi/client");
      client=google.accounts.oauth2.initTokenClient({client_id:config.clientId,scope,include_granted_scopes:false,
        callback:response=>{
          if(!pendingResolve)return;
          if(response.error||!response.access_token||!google.accounts.oauth2.hasGrantedAllScopes(response,scope)){clear();authFailed(Error("Drive permission was not granted. Connect again and allow access to the files you select."));return;}
          token=response.access_token;expires=Date.now()+Math.max(0,Number(response.expires_in||3600)-60)*1000;clearTimeout(authTimer);const resolve=pendingResolve;pendingResolve=pendingReject=null;resolve();
        },error_callback:error=>authFailed(Error(error.type==="popup_closed"?"Connection canceled. No Google account was connected.":"Google could not open the account window. Allow pop-ups and check the authorized local origin in Google Cloud."))});
    })().catch(error=>{ready=null;throw error;});return ready;
  }
  /** Opens Google's consent window directly within a button gesture. @returns {Promise<void>} Granted Drive session. */
  function connect() {
    if(!client)return Promise.reject(Error("Wait for the Google connection to finish preparing."));
    if(pendingResolve)return Promise.reject(Error("A Google connection is already in progress."));
    return new Promise((resolve,reject)=>{pendingResolve=resolve;pendingReject=reject;authTimer=setTimeout(()=>authFailed(Error("Connection timed out. Try connecting again.")),120000);try{client.requestAccessToken({prompt:"consent"});}catch{authFailed(Error("Google could not open. Check pop-up settings and the OAuth client configuration."));}});
  }
  /** Performs a bounded API request without logging credentials or exposing raw Google error payloads. @param {string} path Trusted API path. @param {object} options Fetch settings. @returns {Promise<Response>} Successful response. */
  async function request(path,options={}) {
    if(!connected()){clear();throw Error("Your Google Drive session expired. Connect again to continue.");}
    let response;try{response=await fetch(api+path,{...options,headers:{...options.headers,Authorization:`Bearer ${token}`},signal:AbortSignal.timeout(30000)});}catch{throw Error("Google Drive could not be reached. Check your connection. An interrupted export may already exist in Drive; check before retrying.");}
    if(response.status===401){clear();throw Error("Your Google Drive session expired. Connect again to continue.");}
    if(!response.ok)throw Error(response.status===403?"Google Drive denied this request. Check file permissions and enable the Drive and Picker APIs for this OAuth project.":"Google Drive could not complete this request. No existing files were overwritten.");return response;
  }
  /** Reads the authorized Drive account for a truthful connection label. @returns {Promise<object>} Google account summary. */
  async function account() {const response=await request('/drive/v3/about?fields=user(displayName,emailAddress)');user=(await response.json()).user;return user;}
  /** Opens Google's file picker; only these selected files become available to NOX Archive. @returns {Promise<Array<object>>} Selected documents or an empty canceled selection. */
  async function pick() {
    if(!connected())throw Error("Connect Google Drive before choosing files.");
    await loadScript("https://apis.google.com/js/api.js");
    await new Promise((resolve,reject)=>{gapi.load("picker",{callback:resolve,onerror:()=>reject(Error("Google's file picker could not load.")),timeout:15000,ontimeout:()=>reject(Error("Google's file picker timed out."))});});
    return new Promise((resolve,reject)=>{
      let picker;
      const view=new google.picker.DocsView(google.picker.ViewId.DOCS).setIncludeFolders(false);
      picker=new google.picker.PickerBuilder().addView(view).setOAuthToken(token).setDeveloperKey(config.apiKey).setAppId(String(config.appId)).setOrigin(location.origin).setMaxItems(20).enableFeature(google.picker.Feature.MULTISELECT_ENABLED).setCallback(data=>{
        if(data.action===google.picker.Action.PICKED){picker.dispose();resolve(data.docs || []);}
        else if(data.action===google.picker.Action.CANCEL){picker.dispose();resolve([]);}
        else if(data.action==="error"){picker.dispose();reject(Error("Google Picker could not open. Check the API key, enabled APIs and authorized origin."));}
      }).build();picker.setVisible(true);
    });
  }
  /** Downloads supported selected files through the same size-limited import pipeline as local drops. @param {Array<object>} docs Picker selection. @returns {Promise<object>} Files and explicit per-file failures. */
  async function download(docs) {
    const files=[],failures=[];
    for(const doc of docs.slice(0,20))try{
      const id=driveFileId(doc.id),mime=doc.mimeType;let name=doc.name || "Drive document",path;
      if(mime==="application/vnd.google-apps.document"){path=`/drive/v3/files/${id}/export?mimeType=text%2Fplain`;name+=".txt";}
      else if(mime==="application/vnd.google-apps.spreadsheet"){path=`/drive/v3/files/${id}/export?mimeType=text%2Fcsv`;name+=".csv";}
      else {if(!/\.(txt|md|markdown|html|htm|docx|csv)$/i.test(name))throw Error("Unsupported file. Select Google Docs, a task spreadsheet, TXT, Markdown, HTML, DOCX or CSV.");path=`/drive/v3/files/${id}?alt=media`;}
      const response=await request(path);if(Number(response.headers.get("content-length"))>8*1024*1024)throw Error("File exceeds the 8 MB import limit.");
      const bytes=await boundedStream(response.body,8*1024*1024);files.push(new File([bytes],name,{type:response.headers.get("content-type") || "application/octet-stream"}));
    }catch(error){failures.push({name:doc.name || "Drive file",reason:error.message});}
    return {files,failures};
  }
  /** Creates one new export using a reserved Drive ID; existing documents are never updated and requests are not automatically retried. @param {object} file Explicit export content. @returns {Promise<object>} Created Drive file metadata. */
  async function upload(file) {
    const allocation=await(await request('/drive/v3/files/generateIds?count=1&space=drive&type=files')).json(),fileId=allocation.ids?.[0];driveFileId(fileId);
    const boundary=`bulletin_${crypto.randomUUID().replaceAll("-","")}`;
    const metadata={id:fileId,name:file.name,mimeType:file.mimeType};
    const body=new Blob([`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n--${boundary}\r\nContent-Type: ${file.mimeType}; charset=UTF-8\r\n\r\n`,file.body,`\r\n--${boundary}--`]);
    const response=await request('/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink',{method:"POST",headers:{"Content-Type":`multipart/related; boundary=${boundary}`},body});return response.json();
  }
  /** Revokes the grant explicitly and removes local credentials even when offline. @returns {Promise<boolean>} Whether Google confirmed revocation. */
  async function disconnect() {const previous=token;clear();if(!previous)return true;return new Promise(resolve=>{const timeout=setTimeout(()=>resolve(false),10000);google.accounts.oauth2.revoke(previous,response=>{clearTimeout(timeout);resolve(!response.error);});});}
  return {prepare,connect,connected,account,pick,download,upload,disconnect,user:()=>connected()?user:null};
}
