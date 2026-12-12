/** Preserves per-history-entry page and pane positions without storing text or account tokens. @returns {object} Capture, enter and restore methods. */
export function createNavigationMemory(){
  const positions=new Map(),drafts=new Map();let current=history.state?.bulletinEntry || crypto.randomUUID(),currentHash=location.hash||"#home",frame;
  history.replaceState({...history.state,bulletinEntry:current},"",location.href);history.scrollRestoration="manual";
  /** Captures visible native scroll containers before replacing a screen. */
  function capture(){const panes={};for(const node of document.querySelectorAll("#message-scroll,.conversation-list,.jira-board,.jira-table-wrap,.sidebar")){const key=(node.id||node.classList[0])+(node.id==="message-scroll"?":"+document.querySelector('#message-form input[name="channel"]').value:"");panes[key]={top:node.scrollTop,left:node.scrollLeft,bottom:node.scrollHeight-node.clientHeight-node.scrollTop<24};}positions.set(current,{x:scrollX,y:scrollY,panes});const field=document.querySelector("#message-body");if(field)drafts.set(field.form.elements.channel.value,{text:field.value,start:field.selectionStart,end:field.selectionEnd});}
  /** Accepts the actual URL only after a route's unsaved-document guard succeeds. */
  function enter(){const incoming=history.state?.bulletinEntry;if(!incoming||incoming===current&&currentHash!==(location.hash||"#home")){const next=crypto.randomUUID();history.replaceState({...history.state,bulletinEntry:next,bulletinPreviousHash:currentHash},"",location.href);current=next;}else current=incoming;currentHash=location.hash||"#home";}
  /** Restores known positions after route content is mounted, retaining a new conversation's bottom position. @param {boolean} reset Whether an unseen destination should begin at the top. */
  function restore(reset=false){const saved=positions.get(current);if(saved){window.scrollTo(saved.x,saved.y);for(const node of document.querySelectorAll("#message-scroll,.conversation-list,.jira-board,.jira-table-wrap,.sidebar")){const key=(node.id||node.classList[0])+(node.id==="message-scroll"?":"+document.querySelector('#message-form input[name="channel"]').value:"");const pane=saved.panes[key];if(pane){node.scrollTop=node.id==="message-scroll"&&pane.bottom?node.scrollHeight:pane.top;node.scrollLeft=pane.left;}}}else if(reset)window.scrollTo(0,0);}
  /** Returns the previous draft cursor without replacing the application's source of draft text. @param {string} channel Conversation ID. @returns {object|undefined} Saved draft and cursor. */
  function draft(channel){return drafts.get(channel);}
  /** Records manual scrolls, including nested pane scrolls that do not bubble. */
  function scrolled(){capture();}
  document.addEventListener("scroll",scrolled,true);
  return {capture,enter,restore,draft,reset(){positions.clear();drafts.clear();},cleanup:()=>{cancelAnimationFrame(frame);document.removeEventListener("scroll",scrolled,true);}};
}
