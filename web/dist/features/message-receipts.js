/** Marks incoming messages as read locally only after they are visible; never fabricates remote receipts. @param {object} options Host state and persistence. @param {Function} options.getState Latest workspace. @param {Function} options.save Atomic local write. @returns {Function} Disconnects this rendered viewport. */
export function observeMessageReceipts({getState,save}){
  const root=document.querySelector("#message-scroll");if(!root)return ()=>{};
  const visible=new Set();let timer;
  /** Saves one batch, restoring only receipt metadata on storage failure. */
  function flush(){
    if(document.hidden)return;
    const changed=getState().messages.filter(message=>visible.has(message.id)&&message.sender!=="You"&&!message.localReadAt&&!message.hiddenForYou&&!message.unsentAt);
    if(!changed.length)return;
    const timestamp=new Date().toISOString();changed.forEach(message=>message.localReadAt=timestamp);
    try{if(save()===false)throw Error("Receipt save failed");for(const id of new Set(changed.map(message=>message.channel))){const badge=document.querySelector(`[data-action="open-chat"][data-id="${CSS.escape(id)}"] .conversation-unread`),count=getState().messages.filter(message=>message.channel===id&&message.sender!=="You"&&!message.localReadAt&&!message.hiddenForYou&&!message.unsentAt).length;if(badge){if(count){badge.textContent=count;badge.setAttribute("aria-label",`${count} unread messages on this device`);}else badge.remove();}}}catch{changed.forEach(message=>{if(message.localReadAt===timestamp)delete message.localReadAt;});}
  }
  const observer=new IntersectionObserver(entries=>{for(const entry of entries){const id=entry.target.dataset.messageId;if(entry.isIntersecting&&entry.intersectionRatio>=.5)visible.add(id);else visible.delete(id);}clearTimeout(timer);timer=setTimeout(flush,250);},{root,threshold:.5});
  root.querySelectorAll("article[data-message-id]").forEach(node=>observer.observe(node));
  document.addEventListener("visibilitychange",flush);
  return ()=>{clearTimeout(timer);observer.disconnect();document.removeEventListener("visibilitychange",flush);};
}
