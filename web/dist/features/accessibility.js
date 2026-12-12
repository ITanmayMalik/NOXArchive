/** Provides focus-safe skip navigation, persistent error associations and keyboard table access. @returns {Function} Removes shared accessibility listeners and observers. */
export function bindAccessibility(){
  const controller=new AbortController(),{signal}=controller;
  /** Focuses the workspace without replacing the router's current hash. @param {MouseEvent} event Skip-link activation. */
  function skip(event){if(!event.target.closest?.(".skip"))return;event.preventDefault();const main=document.querySelector("#main");main?.focus();main?.scrollIntoView({block:"start"});}
  /** Associates native validation errors with their controls for screen readers. @param {Event} event Invalid form control. */
  function invalid(event){const field=event.target;if(!field.id)field.id=`invalid-${crypto.randomUUID()}`;let error=document.getElementById(`${field.id}-error`);if(!error){error=document.createElement("span");error.id=`${field.id}-error`;error.className="field-error";field.insertAdjacentElement("afterend",error);}error.textContent=field.validationMessage;field.setAttribute("aria-invalid","true");const descriptions=new Set((field.getAttribute("aria-describedby")||"").split(/\s+/).filter(Boolean));descriptions.add(error.id);field.setAttribute("aria-describedby",[...descriptions].join(" "));}
  /** Clears the error only once the edited control is valid. @param {Event} event Edited control. */
  function edited(event){const field=event.target;if(field.getAttribute?.("aria-invalid")!=="true"||!field.validity?.valid)return;field.removeAttribute("aria-invalid");const error=document.getElementById(`${field.id}-error`);if(error)error.textContent="";}
  /** Names horizontally scrolling task tables and makes them keyboard-scrollable. */
  function tables(){document.querySelectorAll(".jira-table-wrap,.sprint-chart-table").forEach((wrapper,index)=>{wrapper.setAttribute("role","region");wrapper.setAttribute("aria-label",`Task or sprint data ${index+1}`);wrapper.tabIndex=0;});}
  /** Keeps focus in the workspace when a dialog opener disappeared during rerender. */
  function closed(){queueMicrotask(()=>{if(!document.querySelector("dialog[open]")&&document.activeElement===document.body)document.querySelector("#main")?.focus({preventScroll:true});});}
  /** Wraps Tab at the active dialog boundary, including browsers that otherwise focus their chrome. @param {KeyboardEvent} event Tab navigation. */
  function trap(event){if(event.key!=="Tab"||event.ctrlKey||event.altKey||event.metaKey)return;const dialog=[...document.querySelectorAll("dialog[open]")].at(-1);if(!dialog)return;const controls=[...dialog.querySelectorAll('a[href],button,input:not([type="hidden"]),select,textarea,[contenteditable="true"],[tabindex]')].filter(node=>!node.disabled&&node.tabIndex>=0&&node.getClientRects().length&&!node.closest('[hidden],[inert]'));if(!controls.length){event.preventDefault();dialog.focus();return;}const first=controls[0],last=controls.at(-1),active=document.activeElement;if(event.shiftKey&&(active===first||!dialog.contains(active))){event.preventDefault();last.focus();}else if(!event.shiftKey&&(active===last||!dialog.contains(active))){event.preventDefault();first.focus();}}
  /** Moves between enabled toolbar controls without requiring a long Tab sequence. @param {KeyboardEvent} event Toolbar navigation key. */
  function toolbar(event){const current=event.target,group=current.closest?.('[role="toolbar"]');if(!group||current.matches("input,select,textarea")||event.altKey||event.ctrlKey||event.metaKey||!["ArrowLeft","ArrowRight","Home","End"].includes(event.key))return;const controls=[...group.querySelectorAll('button:not(:disabled),select:not(:disabled),summary')].filter(node=>node.getClientRects().length),index=controls.indexOf(current);if(index<0)return;event.preventDefault();controls[event.key==="Home"?0:event.key==="End"?controls.length-1:(index+(event.key==="ArrowRight"?1:-1)+controls.length)%controls.length]?.focus();}
  const observer=new MutationObserver(tables);observer.observe(document.querySelector("#main"),{childList:true,subtree:true});tables();
  document.addEventListener("click",skip,{signal});document.addEventListener("invalid",invalid,{capture:true,signal});document.addEventListener("input",edited,{signal});document.addEventListener("change",edited,{signal});
  document.addEventListener("close",closed,{capture:true,signal});document.addEventListener("keydown",toolbar,{signal});
  document.addEventListener("keydown",trap,{signal});
  return ()=>{controller.abort();observer.disconnect();};
}
