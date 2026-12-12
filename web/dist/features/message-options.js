import {esc} from "../store.js";
import {messageReceipt} from "./message-data.js";

/** Draws a compact, labeled menu rather than displaying every action beside every message. @param {object} message Message record. @returns {string} Escaped menu markup. */
export function messageOptions(message){
  const id=esc(message.id),own=message.sender==="You";
  const items=message.unsentAt?[["info","Message info"],["delete","Delete for me"]]:[["reply","Reply"],["forward","Forward"],...(own?[["edit","Edit message"]]:[]),["info","Message info"],["delete","Delete for me"]];
  return `<div class="message-options" id="message-options-${id}" role="menu" aria-label="Message options">${items.map(([action,label],index)=>`<button type="button" role="menuitem" tabindex="${index? -1:0}" ${["reply","react","copy","edit"].includes(action)?'data-chat-action':'data-message-action'}="${action}" data-message-id="${id}" class="${["delete","unsend"].includes(action)?"message-option-danger":""}">${label}</button>`).join("")}</div>`;
}

/** Renders a receipt button that opens its actual evidence rather than simulating remote reads. @param {object} message Message record. @param {boolean} pending Saving state. @returns {string} Receipt markup. */
export function receiptMarkup(message,pending){if(message.sender!=="You")return "";const receipt=messageReceipt(message,pending),visible=message.cloud?(message.unsentAt?"Unsent":pending||message.pending||!message.serverSaved?"Sending…":message.readBy?.length?"Read":"Sent"):pending?"Saving…":message.unsentAt?"Unsent locally":"Saved locally";return `<button type="button" class="message-receipt" data-message-action="info" data-message-id="${esc(message.id)}" aria-label="${esc(`${visible} · ${receipt.label}`)}" title="${esc(receipt.label)}"><span aria-hidden="true">${receipt.symbol}</span><span>${visible}</span></button>`;}

/** Presents saved timestamps and explicit delivery limitations for a message. @param {object} message Message record. @returns {string} Info dialog content. */
export function messageInfo(message){
  if(message.cloud)return `<section class="message-info"><p class="message-info-preview">${esc(message.unsentAt?"This message was unsent.":message.body.slice(0,240))}</p><dl><div><dt>From</dt><dd>${esc(message.sender)}</dd></div><div><dt>Sent</dt><dd>${esc(message.createdAt?formatTime(message.createdAt):"Awaiting server confirmation")}</dd></div><div><dt>Status</dt><dd>${esc(messageReceipt(message,message.pending).label)}</dd></div><div><dt>Read by</dt><dd>${esc(message.readBy?.join(", ")||"No peer read receipt received")}</dd></div></dl><p class="muted">Read markers come from signed-in participants. Server confirmation does not prove delivery to every device.</p></section>`;
  const values=[["From",message.sender],["Created",message.createdAt?formatTime(message.createdAt):`Time: ${message.time} · date not recorded`],["Saved",message.unsentAt?"Tombstone saved on this browser":"On this browser"],["Delivered to others","Unavailable · live messaging is not connected"],["Read by others","Unavailable · no remote receipt received"],...(message.localReadAt?[["Read on this device",formatTime(message.localReadAt)]]:[]),...(message.editedAt?[["Edited",formatTime(message.editedAt)]]:[]),...(message.unsentAt?[["Unsent locally",formatTime(message.unsentAt)]]:[]),...(message.forwardedFrom?[["Forwarded","Yes"]]:[])];
  return `<section class="message-info"><p class="message-info-preview">${esc(message.unsentAt?"You unsent this message.":message.body.slice(0,240))}</p><dl>${values.map(([label,value])=>`<div><dt>${label}</dt><dd>${esc(value)}</dd></div>`).join("")}</dl><p class="muted">This website is a local preview. Saved locally does not mean delivered or read on someone else's device.</p></section>`;
}

/** Formats a valid stored timestamp without assuming dates for legacy sample messages. @param {string} value Stored ISO time. @returns {string} Local date and time or explicit unknown state. */
function formatTime(value){const date=new Date(value);return Number.isNaN(date.getTime())?"Not recorded":date.toLocaleString();}
