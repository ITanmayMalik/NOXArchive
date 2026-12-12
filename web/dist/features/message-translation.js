import {esc} from "../store.js";
import {translationLink} from "./message-data.js";
const languages=[["en","English"],["fr","French"],["es","Spanish"],["hi","Hindi"],["de","German"],["ar","Arabic"],["zh","Chinese"],["ja","Japanese"],["ko","Korean"],["pt","Portuguese"],["it","Italian"],["uk","Ukrainian"]];

/** Opens explicit on-device translation with an external fallback that never sends text automatically. @param {object} message Source record. @param {Function} openDialog Host dialog callback. */
export function openMessageTranslation(message,openDialog){
  openDialog("Translate message",`<form id="message-translate-form"><p class="message-info-preview">${esc(message.body)}</p><div class="form-two"><label>From<select name="source">${options("en")}</select></label><label>To<select name="target">${options("es")}</select></label></div><p class="muted">On-device translation may download a browser language pack. The external option shares this message with Google Translate only when you open it.</p><p id="message-translate-status" role="status"></p><p id="message-translation-result" class="message-info-preview" hidden></p><a id="message-translate-external" class="text-link" target="_blank" rel="noopener noreferrer">Open in Google Translate ↗</a><div class="modal-actions"><button type="button" class="button secondary" data-action="close-modal">Close</button><button type="submit" class="button primary">Translate on device</button></div></form>`);
  const modal=document.querySelector("#modal"),form=modal.querySelector("form"),status=form.querySelector('[role="status"]'),result=form.querySelector("#message-translation-result"),button=form.querySelector('[type="submit"]');
  const controller=new AbortController();let translator=null,busy=false;
  /** Refreshes the fallback link after language changes. */
  function update(){form.querySelector("a").href=translationLink(message.body,form.elements.source.value,form.elements.target.value);result.hidden=true;status.textContent="";}
  update();form.addEventListener("change",update,{signal:controller.signal});
  if(!globalThis.Translator){status.textContent="On-device translation is unavailable in this browser. Use the external option below.";button.disabled=true;}
  form.addEventListener("submit",async event=>{
    event.preventDefault();event.stopImmediatePropagation();if(busy)return;
    busy=true;button.disabled=true;for(const select of form.querySelectorAll("select"))select.disabled=true;
    const config={sourceLanguage:form.elements.source.value,targetLanguage:form.elements.target.value};
    try{
      if(config.sourceLanguage===config.targetLanguage){result.textContent=message.body;}
      else {if(await Translator.availability(config)==="unavailable")throw Error("This language pair is unavailable. Use the external option below.");if(controller.signal.aborted)return;status.textContent="Preparing translation… The browser may download a language pack.";translator=await Translator.create({...config,signal:controller.signal});const text=await translator.translate(message.body,{signal:controller.signal});if(controller.signal.aborted)return;result.textContent=text;}
      result.lang=config.targetLanguage;result.dir="auto";result.hidden=false;status.textContent="Translated on this device. Your original message is unchanged.";
    }catch(error){if(!controller.signal.aborted)status.textContent=error.message||"Could not translate on this device. Use the external option below.";}
    finally{translator?.destroy();translator=null;busy=false;if(!controller.signal.aborted){button.disabled=false;for(const select of form.querySelectorAll("select"))select.disabled=false;}}
  },{capture:true,signal:controller.signal});
  modal.addEventListener("close",()=>{controller.abort();translator?.destroy();},{once:true});
}

/** Renders a bounded language menu. @param {string} selected Current language. @returns {string} Safe options. */
function options(selected){return languages.map(([code,label])=>`<option value="${code}" ${code===selected?"selected":""}>${label}</option>`).join("");}
