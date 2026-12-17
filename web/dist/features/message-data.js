import {esc} from "../store.js";

/** Returns searchable, non-hidden messages in a conversation. @param {object} state Workspace. @param {string} channel Conversation ID. @param {string} query Search text. @param {string} filter all, starred or pinned. @returns {Array<object>} Matching messages. */
export function conversationMessages(state,channel,query="",filter="all"){
  const search=String(query).slice(0,120).toLocaleLowerCase();
  return state.messages.filter(message=>message.channel===channel&&!message.hiddenForYou&&(!search||!message.unsentAt&&String(message.body).toLocaleLowerCase().includes(search))&&(filter!=="starred"||message.starredByYou&&!message.unsentAt)&&(filter!=="pinned"||message.pinnedByYou&&!message.unsentAt));
}

/** Highlights literal search matches without allowing message markup. @param {string} text Plain text. @param {string} query Literal search. @returns {string} Escaped text with safe marks. */
export function highlightMessage(text,query=""){
  if(!query)return esc(text);
  const pattern=String(query).slice(0,120).replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
  return String(text).split(new RegExp(`(${pattern})`,"giu")).map((part,index)=>index%2?`<mark>${esc(part)}</mark>`:esc(part)).join("");
}

/** Describes only receipt evidence available to this local client. @param {object} message Message record. @param {boolean} pending Whether persistence is in flight. @returns {object} Accessible receipt state and symbol. */
export function messageReceipt(message,pending=false){
  if(message.cloud){if(message.unsentAt)return {symbol:"",label:"Unsent for everyone"};if(pending||message.pending||!message.serverSaved)return {symbol:"◷",label:"Waiting for server confirmation"};if(message.readBy?.length)return {symbol:"✓✓",label:`Read by ${message.readBy.join(", ")}`};return {symbol:"✓",label:"Saved to the chat server · no peer read receipt yet"};}
  if(message.unsentAt)return {symbol:"",label:"Unsent on this browser"};
  if(pending)return {symbol:"◷",label:"Saving on this browser"};
  return {symbol:"✓",label:"Saved on this browser · delivery and read receipts are not connected"};
}

/** Constructs tombstones without retaining secret content in replies or reactions. @param {object} message Own message. @param {string} timestamp ISO deletion timestamp. @returns {object} Tombstone retaining stable identity. */
export function unsendMessage(message,timestamp=new Date().toISOString()){
  if(message.sender!=="You")throw Error("You can only unsend your own messages.");
  const copy={...message,body:"",unsentAt:timestamp};
  for(const field of ["image","replyTo","reactions","editedAt","starredByYou","pinnedByYou","forwardedFrom"])delete copy[field];
  return copy;
}

/** Prepares a fresh forwarded record without copying receipts or another person's reactions. @param {object} message Source message. @param {string} channel Destination. @param {string} operation Idempotency key. @param {string} timestamp ISO timestamp. @returns {object} New own message. */
export function forwardedMessage(message,channel,operation,timestamp=new Date().toISOString()){
  if(message.unsentAt||message.hiddenForYou)throw Error("This message is no longer available to forward.");
  return {id:crypto.randomUUID(),channel,sender:"You",body:message.body,...(message.image?{image:message.image}:{}),createdAt:timestamp,time:new Date(timestamp).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"}),clientMutationId:operation,forwardedFrom:{id:message.id,channel:message.channel,sender:message.sender}};
}

/** Creates an external translation link without making a network request. @param {string} text Plain message. @param {string} source Source language. @param {string} target Target language. @returns {string} Google Translate URL opened only by explicit user action. */
export function translationLink(text,source,target){const url=new URL("https://translate.google.com/");url.search=new URLSearchParams({sl:source,tl:target,text,op:"translate"}).toString();return url.href;}
