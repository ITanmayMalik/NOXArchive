import {PANEL_STORAGE_KEY,DEFAULT_PANEL_SIZES,readPanelSizes,panelBounds,clampPanelSize} from "./panel-sizes.js";

/**
 * Binds pointer and keyboard resizing once, independently of routed screen renders.
 * @returns {object} Refresh and cleanup methods for the application shell.
 */
export function bindResizablePanels() {
  let raw=null;try{raw=localStorage.getItem(PANEL_STORAGE_KEY);}catch{}
  const preferred=readPanelSizes(raw),effective={...preferred};let drag=null;
  const root=document.documentElement,status=document.querySelector("#panel-resize-status");

  /** Recomputes current limits for a specific panel. @param {string} name Panel name. @returns {object} Available width bounds. */
  function bounds(name) {return panelBounds(name,innerWidth,root.classList.contains("sidebar-collapsed")?64:effective.workspace);}

  /** Applies trusted numeric CSS variables and accessible separator values without rerendering the app. */
  function refresh() {
    effective.workspace=clampPanelSize(preferred.workspace,bounds("workspace"));
    const effectiveWorkspace=root.classList.contains("sidebar-collapsed")?64:effective.workspace;
    effective.conversations=clampPanelSize(preferred.conversations,panelBounds("conversations",innerWidth,effectiveWorkspace));
    root.style.setProperty("--workspace-sidebar-size",`${effective.workspace}px`);
    root.style.setProperty("--conversation-sidebar-size",`${effective.conversations}px`);
    for(const handle of document.querySelectorAll("[data-resize-panel]")) {
      const name=handle.dataset.resizePanel,limit=bounds(name);
      handle.setAttribute("aria-valuemin",String(limit.min));handle.setAttribute("aria-valuemax",String(limit.max));handle.setAttribute("aria-valuenow",String(effective[name]));handle.setAttribute("aria-valuetext",`${effective[name]} pixels`);
    }
  }

  /** Saves UI preferences separately from the workspace and reports an unavailable storage area. @param {string} name Last changed panel. */
  function persist(name) {
    let saved=true;try{localStorage.setItem(PANEL_STORAGE_KEY,JSON.stringify(preferred));}catch{saved=false;}
    status.textContent=`${name==="workspace"?"Workspace":"Conversation"} sidebar: ${effective[name]} pixels.${saved?"":" Width could not be remembered in this browser."}`;
  }

  /** Captures a resize pointer without making sidebar content draggable. @param {PointerEvent} event Pointer press on a separator. */
  function down(event) {
    const handle=event.target.closest?.("[data-resize-panel]");
    if(!handle||event.button!==0||innerWidth<=760||document.querySelector("#modal")?.open||(handle.dataset.resizePanel==="workspace"&&root.classList.contains("sidebar-collapsed")))return;
    event.preventDefault();const name=handle.dataset.resizePanel;
    drag={handle,name,pointer:event.pointerId,x:event.clientX,origin:effective[name],previous:preferred[name]};
    handle.setPointerCapture(event.pointerId);handle.focus({preventScroll:true});root.classList.add("resizing-panels");handle.classList.add("is-resizing");
  }

  /** Updates one width while retaining enough room for the message pane. @param {PointerEvent} event Captured pointer movement. */
  function move(event) {
    if(!drag||event.pointerId!==drag.pointer)return;
    preferred[drag.name]=clampPanelSize(drag.origin+event.clientX-drag.x,bounds(drag.name));refresh();
  }

  /** Finishes a resize, restoring the original width if canceled. @param {boolean} cancel Whether to roll back the drag. */
  function finish(cancel=false) {
    if(!drag)return;const {name,handle,pointer,previous}=drag;
    if(cancel)preferred[name]=previous;
    drag=null;handle.classList.remove("is-resizing");root.classList.remove("resizing-panels");
    if(handle.hasPointerCapture(pointer))handle.releasePointerCapture(pointer);
    refresh();if(!cancel)persist(name);
  }

  /** Saves only the captured pointer's completed operation. @param {PointerEvent} event Pointer release. */
  function up(event) {if(drag?.pointer===event.pointerId)finish();}
  /** Rolls back an interrupted system gesture without leaving global selection disabled. @param {PointerEvent} event Canceled pointer. */
  function cancel(event) {if(drag?.pointer===event.pointerId)finish(true);}

  /** Offers equivalent arrow, boundary, reset and Escape controls to keyboard users. @param {KeyboardEvent} event Focused separator key. */
  function keyed(event) {
    if(drag&&event.key==="Escape"){event.preventDefault();finish(true);return;}
    const handle=event.target.closest?.("[data-resize-panel]");
    if(!handle||innerWidth<=760)return;
    const name=handle.dataset.resizePanel,limit=bounds(name),step=event.shiftKey?32:8;
    const next=({ArrowLeft:effective[name]-step,ArrowRight:effective[name]+step,Home:limit.min,End:limit.max,Enter:DEFAULT_PANEL_SIZES[name]})[event.key];
    if(next===undefined)return;event.preventDefault();preferred[name]=clampPanelSize(next,limit);refresh();persist(name);
  }

  /** Resets a separator's preference using a deliberate double-click. @param {MouseEvent} event Separator double-click. */
  function reset(event) {
    const handle=event.target.closest?.("[data-resize-panel]");if(!handle||innerWidth<=760)return;
    const name=handle.dataset.resizePanel;preferred[name]=clampPanelSize(DEFAULT_PANEL_SIZES[name],bounds(name));refresh();persist(name);
  }
  /** Cancels an active drag if the viewport changes or the pointer capture is lost. */
  function interrupted() {finish(true);refresh();}
  const listeners={pointerdown:down,pointermove:move,pointerup:up,pointercancel:cancel,lostpointercapture:cancel,keydown:keyed,dblclick:reset};
  for(const [type,listener]of Object.entries(listeners))document.addEventListener(type,listener);
  window.addEventListener("resize",interrupted);window.addEventListener("blur",interrupted);refresh();
  return {refresh,cleanup:()=>{finish(true);for(const [type,listener]of Object.entries(listeners))document.removeEventListener(type,listener);window.removeEventListener("resize",interrupted);window.removeEventListener("blur",interrupted);}};
}
