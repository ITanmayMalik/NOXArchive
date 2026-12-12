import {esc} from "../store.js";
import {createChatMutations} from "./chat-interactions.js";
import {forwardedMessage,unsendMessage} from "./message-data.js";
import {messageInfo} from "./message-options.js";
import {openMessageTranslation} from "./message-translation.js";
import {mutationKey,wasCommitted,markCommitted} from "./mutation-keys.js";

/** Binds message menus, local deletion, forwarding and search without mixing them into routing. @param {object} options Host integration. @param {Function} options.getState Current workspace. @param {object} options.ui Transient state. @param {Function} options.save Local persistence. @param {Function} options.onChange Render callback. @param {Function} options.onNotice Accessible notices and Undo. @param {Function} options.openDialog Host dialog. @returns {Function} Removes delegated listeners. */
export function bindMessageActions({getState,ui,save,onChange,onNotice,openDialog}){
  ui.chatMessageQueries ||= {};ui.chatMessageFilters ||= {};
  const controller=new AbortController(),{signal}=controller,run=createChatMutations({getState,save,onChange,onNotice});
  let pressTimer,press=null,suppressClickUntil=0;
  /** Returns the visible conversation identity. @returns {string} Channel ID. */
  function channel(){return document.querySelector('#message-form input[name="channel"]')?.value||"";}
  /** Returns a current usable message. @param {string} id Record ID. @returns {object|undefined} Message. */
  function find(id){return getState().messages.find(item=>item.id===id&&!item.hiddenForYou);}
  /** Closes message overlays before moving focus or opening a dialog. */
  function close(){ui.chatMenuId=null;ui.chatReactionId=null;onChange();}
  /** Clears only composer context that refers to a successfully removed message. @param {object} message Removed record. */
  function clearContext(message){const id=message.channel;if(ui.chatEditingByChannel[id]===message.id||ui.chatEditingId===message.id){ui.chatDrafts[id]=ui.chatBeforeEditDrafts[id]||"";delete ui.chatBeforeEditDrafts[id];delete ui.chatEditingByChannel[id];ui.chatEditingId=null;}if(ui.chatReplyByChannel[id]===message.id)delete ui.chatReplyByChannel[id];if(ui.chatReplyId===message.id)ui.chatReplyId=null;}
  /** Applies a targeted record change and preserves other records on failed writes. @param {object} message Current record. @param {Function} update Returns a replacement. @param {Function} success Optional success callback. */
  function mutate(message,update,success=()=>{}){
    if(ui.chatBusyChannels?.has(message.channel)||ui.chatPendingIds?.has(message.id))return;
    const previous=message;
    void run({key:`thread:${message.channel}`,apply(state,operation){ui.chatBusyChannels.add(message.channel);state.messages=state.messages.map(item=>item.id===message.id?{...update(item),lastMutationId:operation}:item);ui.chatMenuId=null;ui.chatReactionId=null;},rollback(state,operation){state.messages=state.messages.map(item=>item.id===message.id&&item.lastMutationId===operation?previous:item);},onSuccess:success,onSettled(){ui.chatBusyChannels.delete(message.channel);}});
  }
  /** Opens a searchable, explicit forwarding destination chooser. @param {object} message Source message. */
  function forward(message){
    close();const state=getState(),destinations=[...state.projects.map(item=>({...item,kind:"Project chat"})),...state.directs.map(item=>({...item,kind:"Direct message"}))].filter(item=>item.id!==message.channel);
    openDialog("Forward message",`<form id="message-forward-form" data-message-id="${esc(message.id)}"><p class="message-info-preview">${esc(message.body)}</p><label>Find a conversation<input id="forward-search" type="search" autocomplete="off" placeholder="Project or teammate"></label><fieldset class="forward-destinations"><legend>Choose up to 5 conversations</legend>${destinations.map(item=>`<label data-forward-name="${esc(item.name.toLocaleLowerCase())}"><input type="checkbox" name="destination" value="${esc(item.id)}"><span><strong>${esc(item.name)}</strong><small>${item.kind}</small></span></label>`).join("")||'<p>No other conversations yet.</p>'}</fieldset><p id="forward-empty" hidden>No matching conversations.</p><p class="muted">Copies are marked Forwarded and saved on this browser. They are not delivered to teammates.</p><p id="forward-error" role="alert"></p><div class="modal-actions"><button type="button" class="button secondary" data-action="close-modal">Cancel</button><button type="submit" class="button primary" ${destinations.length?"":"disabled"}>Forward</button></div></form>`);
  }
  /** Owns explicit confirmations for deletion and unsending. @param {object} message Target message. @param {boolean} everyone Whether to leave a tombstone. */
  function deletion(message,everyone){
    close();openDialog(everyone?"Unsend message?":"Delete message for you?",`<form id="message-delete-form" data-message-id="${esc(message.id)}" data-unsend="${everyone}"><p>${everyone?"This replaces your message with an unsent placeholder and removes its text and reactions from this browser's saved conversation. Live messaging is not connected, so it cannot remove copies on another person's device.":"This hides the message from your local chat. It does not delete it for anyone else."}</p><p class="message-info-preview">${esc(message.unsentAt?"You unsent this message.":message.body.slice(0,240))}</p><div class="modal-actions"><button type="button" class="button secondary" data-action="close-modal">Cancel</button><button type="submit" class="button primary">${everyone?"Unsend locally":"Delete for me"}</button></div></form>`);
  }
  /** Handles full-menu actions before the compact reply/reaction handler. @param {MouseEvent} event Click. */
  async function click(event){
    if(Date.now()<suppressClickUntil){event.preventDefault();event.stopImmediatePropagation();suppressClickUntil=0;return;}
    const button=event.target.closest?.("[data-message-action]");if(!button)return;
    event.preventDefault();event.stopImmediatePropagation();const action=button.dataset.messageAction,id=channel();
    if(["search","filter","clear-search"].includes(action)){ui.chatMenuId=null;ui.chatReactionId=null;}
    if(action==="search"){ui.chatSearchChannel=ui.chatSearchChannel===id?null:id;onChange();document.querySelector("#message-search")?.focus();return;}
    if(action==="filter"){ui.chatMessageFilters[id]=button.dataset.filter||"all";ui.chatSearchChannel=id;onChange();document.querySelector("#message-search")?.focus();return;}
    if(action==="clear-search"){ui.chatMessageQueries[id]="";ui.chatMessageFilters[id]="all";ui.chatSearchChannel=null;onChange();return;}
    const message=find(button.dataset.messageId);if(!message||message.channel!==id)return;
    if(action==="info"){close();openDialog("Message info",messageInfo(message));return;}
    if(action==="delete"){deletion(message,false);return;}
    if(message.unsentAt)return;
    if(action==="forward")forward(message);
    if(action==="translate"){close();openMessageTranslation(message,openDialog);}
    if(action==="copy-text"){try{await navigator.clipboard.writeText(message.body);close();onNotice("Message text copied.");}catch{onNotice("Could not access the clipboard. Select the message text and use Copy.");}}
    if(action==="star")mutate(message,item=>({...item,starredByYou:!item.starredByYou}));
    if(action==="pin"){
      if(!message.pinnedByYou&&getState().messages.filter(item=>item.channel===id&&item.pinnedByYou&&!item.hiddenForYou&&!item.unsentAt).length>=5){onNotice("You can pin up to 5 messages per chat. Unpin one first.");return;}
      mutate(message,item=>({...item,pinnedByYou:!item.pinnedByYou}));
    }
    if(action==="unsend"&&message.sender==="You")deletion(message,true);
  }
  /** Handles confirmed changes and idempotent forwarding submissions. @param {SubmitEvent} event Submitted form. */
  function submit(event){
    const form=event.target;if(!["message-forward-form","message-delete-form"].includes(form.id))return;
    event.preventDefault();event.stopImmediatePropagation();if(wasCommitted(form))return;
    const message=find(form.dataset.messageId);if(!message||ui.chatBusyChannels?.has(message.channel))return;
    if(form.id==="message-delete-form"){
      const everyone=form.dataset.unsend==="true";if(everyone&&(message.sender!=="You"||message.unsentAt))return;
      markCommitted(form);document.querySelector("#modal").close();
      const priorReplies=new Map(getState().messages.filter(item=>item.replyTo?.id===message.id).map(item=>[item.id,item]));
      if(everyone){
        void run({key:`thread:${message.channel}`,apply(state,operation){state.messages=state.messages.map(item=>item.id===message.id?{...unsendMessage(item),lastMutationId:operation}:priorReplies.has(item.id)?{...item,replyTo:{...item.replyTo,body:"Message was unsent"},lastMutationId:operation}:item);ui.chatMenuId=null;ui.chatReactionId=null;},rollback(state,operation){state.messages=state.messages.map(item=>item.lastMutationId===operation?(item.id===message.id?message:priorReplies.get(item.id)||item):item);},onSuccess(){clearContext(message);onNotice("Message unsent on this browser. Remote copies were not changed.");}});
      }else mutate(message,item=>({...item,hiddenForYou:true,pinnedByYou:false,starredByYou:false}),()=>{clearContext(message);onNotice(`Deleted ${message.sender==="You"?"your":message.sender+"'s"} message for you.`,()=>{const target=getState().messages.find(item=>item.id===message.id);if(target)Object.assign(target,{hiddenForYou:false,pinnedByYou:!!message.pinnedByYou,starredByYou:!!message.starredByYou});},{label:"Restore message",done:"Restored the message to your chat."});});
      return;
    }
    const selected=[...new Set(new FormData(form).getAll("destination"))],state=getState(),allowed=new Set([...state.projects,...state.directs].map(item=>item.id)),error=form.querySelector('[role="alert"]');
    if(!selected.length||selected.length>5||selected.some(id=>!allowed.has(id)||id===message.channel)){error.textContent="Choose between 1 and 5 available conversations.";return;}
    if(message.unsentAt)return;
    const operation=mutationKey(form,{id:message.id,selected}),button=form.querySelector('[type="submit"]');button.disabled=true;
    const copies=selected.map(id=>forwardedMessage(message,id,`${operation}:${id}`));
    void run({key:`forward:${message.id}`,mutationId:operation,apply(current){for(const copy of copies)if(!current.messages.some(item=>item.clientMutationId===copy.clientMutationId))current.messages.push(copy);},rollback(current){const ids=new Set(copies.map(item=>item.id));current.messages=current.messages.filter(item=>!ids.has(item.id));},onSuccess(){markCommitted(form);document.querySelector("#modal").close();onNotice(`Forwarded locally to ${selected.length} ${selected.length===1?"conversation":"conversations"}.`);},onFailure(){error.textContent="Forwarding could not be saved. Your destinations are still selected.";},onSettled(){button.disabled=false;}});
  }
  /** Filters locally without sending message contents to a search service. @param {InputEvent} event Input change. */
  function input(event){
    if(event.target.id==="forward-search"){const query=event.target.value.toLocaleLowerCase();let count=0;document.querySelectorAll("[data-forward-name]").forEach(row=>{row.hidden=!row.dataset.forwardName.includes(query);if(!row.hidden)count++;});document.querySelector("#forward-empty").hidden=!!count;}
    if(event.target.id==="message-search"){const value=event.target.value,start=event.target.selectionStart;ui.chatMessageQueries[channel()]=value;onChange();const field=document.querySelector("#message-search");field?.focus({preventScroll:true});field?.setSelectionRange(start,start);}
  }
  /** Opens the menu for context click or a touch hold without overriding selected-text copying. @param {Event} event Context action. */
  function context(event){const row=event.target.closest?.("article[data-message-id]");if(!row||getSelection()?.toString())return;event.preventDefault();ui.chatMenuId=row.dataset.messageId;ui.chatReactionId=null;onChange();document.querySelector(".message-options button")?.focus({preventScroll:true});}
  /** Cancels a pending hold when the gesture becomes a scroll or ends. */
  function cancelPress(){clearTimeout(pressTimer);press=null;}
  /** Opens in-chat search with the familiar find shortcut and closes it with Escape. @param {KeyboardEvent} event Keyboard shortcut. */
  function keydown(event){if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==="f"&&channel()&&!document.querySelector("#modal[open]")){event.preventDefault();event.stopImmediatePropagation();ui.chatSearchChannel=channel();ui.chatMenuId=null;onChange();document.querySelector("#message-search")?.focus();}else if(event.key==="Escape"&&event.target.id==="message-search"){event.preventDefault();ui.chatMessageQueries[channel()]="";ui.chatMessageFilters[channel()]="all";ui.chatSearchChannel=null;onChange();document.querySelector('[data-message-action="search"]')?.focus();}}
  document.addEventListener("click",click,{capture:true,signal});document.addEventListener("submit",submit,{capture:true,signal});document.addEventListener("input",input,{capture:true,signal});document.addEventListener("contextmenu",context,{signal});
  document.addEventListener("keydown",keydown,{capture:true,signal});
  document.addEventListener("scroll",event=>{if(ui.chatMenuId&&Date.now()>(ui.chatMenuIgnoreScrollUntil||0)&&event.target===document.querySelector("#message-scroll"))close();},{capture:true,passive:true,signal});
  window.addEventListener("resize",()=>{if(ui.chatMenuId)close();},{signal});
  document.addEventListener("pointerdown",event=>{cancelPress();if(event.pointerType!=="touch"||event.target.closest("button,a,input,textarea"))return;const row=event.target.closest("article[data-message-id]");if(!row)return;press={x:event.clientX,y:event.clientY};pressTimer=setTimeout(()=>{ui.chatMenuId=row.dataset.messageId;ui.chatReactionId=null;suppressClickUntil=Date.now()+1000;onChange();document.querySelector(".message-options button")?.focus({preventScroll:true});},500);},{passive:true,signal});
  document.addEventListener("pointermove",event=>{if(press&&Math.hypot(event.clientX-press.x,event.clientY-press.y)>8)cancelPress();},{passive:true,signal});
  for(const type of ["pointerup","pointercancel","scroll"])document.addEventListener(type,cancelPress,{capture:true,passive:true,signal});
  return ()=>{cancelPress();controller.abort();};
}

/** Positions the open message menu within the visible viewport and out of the clipped history pane. @returns {void} */
export function positionMessageMenu(){
  const menu=document.querySelector(".message-options");if(!menu)return;
  const anchor=menu.closest("article").querySelector(".message-more-button"),box=anchor.getBoundingClientRect(),width=Math.min(240,innerWidth-24),height=Math.min(menu.scrollHeight,innerHeight-100),top=Math.max(64,Math.min(box.bottom+4,innerHeight-height-12));
  menu.style.width=`${width}px`;menu.style.maxHeight=`${height}px`;menu.style.left=`${Math.max(12,Math.min(box.right-width,innerWidth-width-12))}px`;menu.style.top=`${top}px`;
}



