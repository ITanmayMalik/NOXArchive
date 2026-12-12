const EASE = "cubic-bezier(.22,1,.36,1)";
const screenAnimations = new WeakMap();

/** Reads the current system motion preference. @returns {boolean} Whether spatial motion is reduced. */
function reducedMotion() { return matchMedia("(prefers-reduced-motion: reduce)").matches; }

/** Gives upward movement bounded resistance while preserving downward travel. @param {number} distance Pointer travel in pixels. @returns {number} Rendered offset. */
export function sheetOffset(distance) { return distance >= 0 ? distance : -34 * (1 - Math.exp(distance / 90)); }

/** Applies both distance and intentional flick thresholds. @param {number} distance Downward travel. @param {number} velocity Recent downward pixels per millisecond. @param {number} height Sheet height. @returns {boolean} Whether to request dismissal. */
export function shouldDismissSheet(distance, velocity, height) { return distance > Math.min(180, height * .28) || (distance > 32 && velocity > .75); }

/** Animates freshly rendered content without turning its fixed descendants into positioned children. @param {Element} root Rendered screen. @returns {Function} Cancels this screen's animations. */
export function animateScreen(root) {
  if (!root) return () => {};
  screenAnimations.get(root)?.();
  if(reducedMotion())return ()=>{};
  const reduced = reducedMotion(), animations = [];
  animations.push(root.animate([{ opacity: .5 }, { opacity: 1 }], { duration: reduced ? 120 : 180, easing: EASE }));
  if (!reduced) {
    const rows = [...root.querySelectorAll(".conversation,.jira-card-wrapper,.project-document-entry,.task-row,.project-list-row")].slice(0, 8);
    rows.forEach((row, index) => animations.push(row.animate([{ opacity: .2, transform: "translateY(5px)" }, { opacity: 1, transform: "translateY(0)" }], { duration: 180, delay: Math.min(150, index * 22), easing: EASE, fill: "backwards" })));
  }
  /** Cancels animations when another render replaces the screen. */
  const cancel = () => animations.forEach(animation => animation.cancel());
  screenAnimations.set(root, cancel);
  return cancel;
}

/** Preserves a synchronous navigation guard's exact return value; native view capture remains caller-owned. @param {Function} update Synchronous render or guarded update. @param {object} options Optional animation target. @param {Element} [options.root] Rendered root. @returns {*} The update's original result. */
export function transitionView(update, { root } = {}) { const result = update(); if (result !== false) animateScreen(root || document.querySelector("#main")); return result; }

/** Installs cancel-aware sheet gestures, reversible notifications and input feedback. @param {object} options Optional notice callback. @param {Function} [options.onNotice] Announces explicit feedback messages. @returns {object} Dialog preparation, toast lifetime, feedback and cleanup methods. */
export function bindInteractionCraft({ onNotice } = {}) {
  const controller = new AbortController(), signal = controller.signal, dialogs = new Map(), feedbackItems = new Map();
  let toastCleanup = () => {}, viewportFrame = 0, lastHaptic = -1000;
  const previousInset = document.documentElement.style.getPropertyValue("--keyboard-inset");

  /** Gives bounded input feedback while retaining native validation semantics. @param {Element} element Invalid control or blocked action. @param {string} [message] Optional notice text. */
  function feedback(element, message) {
    if (!element?.animate) return;
    const old = feedbackItems.get(element); old?.animation.cancel(); clearTimeout(old?.timer);
    element.classList.add("craft-invalid");
    const reduced = reducedMotion();
    const frames = reduced ? [{ outlineOffset: "3px" }, { outlineOffset: "3px" }] : [0, -7, 6, -4, 2, 0].map(x => ({ transform: `translateX(${x}px)` }));
    const animation = element.animate(frames, { duration: reduced ? 120 : 240, easing: "ease-out" });
    const timer = setTimeout(() => { element.classList.remove("craft-invalid"); feedbackItems.delete(element); }, 950);
    feedbackItems.set(element, { animation, timer });
    if (performance.now() - lastHaptic > 700) { lastHaptic = performance.now(); try { navigator.vibrate?.(12); } catch { /* Haptics are optional on this device. */ } }
    if (message) onNotice?.(message);
  }

  /** Detects actual processing rather than unrelated unavailable actions. @param {HTMLDialogElement} dialog Candidate dialog. @returns {boolean} Whether dismissal would interrupt processing. */
  function busy(dialog) {
    return !!dialog.querySelector('[aria-busy="true"],[data-processing="true"],.modal-heading [data-action="close-modal"]:disabled,.profile-crop-close:disabled,.doc-save-warning,.docsavewarning');
  }

  /** Creates the mobile handle and wires pointer gestures on that handle alone. @param {HTMLDialogElement} dialog Existing native dialog. */
  function prepareDialog(dialog) {
    if (!(dialog instanceof HTMLDialogElement)) return;
    let record = dialogs.get(dialog);
    if (!record) {
      record = { controller: new AbortController(), handleController: null, animation: null, frame: 0, drag: null, wasOpen: false, generation: 0 };
      dialogs.set(dialog, record); dialog.classList.add("craft-sheet");
      dialog.addEventListener("close", () => { record.animation?.cancel(); record.wasOpen = false; record.drag = null; }, { signal: record.controller.signal });
      let outsidePress = false;
      /** Distinguishes the native backdrop from dialog padding and descendants. @param {MouseEvent} event Pointer location. @returns {boolean} Whether this event is outside the dialog surface. */
      function outside(event) {
        const bounds = dialog.getBoundingClientRect();
        return event.target === dialog && (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom);
      }
      dialog.addEventListener("pointerdown", event => { outsidePress = event.isPrimary && event.button === 0 && outside(event); }, { signal: record.controller.signal });
      dialog.addEventListener("pointercancel", () => { outsidePress = false; }, { signal: record.controller.signal });
      dialog.addEventListener("close", () => { outsidePress = false; }, { signal: record.controller.signal });
      /** Dismisses only deliberate backdrop clicks through the existing cancellation guards. @param {MouseEvent} event Completed click. */
      function backdropClick(event) {
        const dismiss = outsidePress && outside(event); outsidePress = false;
        if (!dismiss || !dialog.open || busy(dialog)) return;
        if (dialog.dispatchEvent(new Event("cancel", { cancelable: true })) && dialog.open) dialog.close();
      }
      dialog.addEventListener("click", backdropClick, { signal: record.controller.signal });
    }
    if (!dialog.querySelector(":scope > .craft-sheet-handle")) {
      record.generation++; record.animation?.cancel(); record.handleController?.abort();
      const handle = document.createElement("button"); handle.type = "button"; handle.className = "craft-sheet-handle"; handle.setAttribute("aria-label", "Dismiss sheet"); handle.innerHTML = '<span aria-hidden="true"></span>'; dialog.prepend(handle);
      record.handleController = new AbortController(); const handleSignal = record.handleController.signal;
      let suppressedUntil = 0;

      /** Paints a drag using compositor properties only. */
      function paintDrag() {
        record.frame = 0; if (!record.drag) return;
        const offset = sheetOffset(record.drag.distance);
        const frame = reducedMotion() ? { opacity: Math.max(.65, 1 - Math.max(0, offset) / 1000) } : { transform: `translateY(${offset}px)` };
        if (!record.animation) { record.animation = dialog.animate([frame, frame], { duration: 1, fill: "both" }); record.animation.pause(); record.animation.currentTime = 0; }
        else record.animation.effect.setKeyframes([frame, frame]);
      }

      /** Returns a cancelled or insufficient drag to rest. */
      function rebound() {
        const distance = record.drag?.distance || 0; record.drag = null; record.animation?.cancel();
        record.animation = dialog.animate(reducedMotion() ? [{ opacity: .75 }, { opacity: 1 }] : [{ transform: `translateY(${sheetOffset(distance)}px)` }, { transform: "translateY(0)" }], { duration: reducedMotion() ? 120 : 200, easing: EASE });
      }

      /** Requests native cancellation before animating a safe dismissal. */
      function dismiss() {
        if (!dialog.open) return;
        if (busy(dialog)) { feedback(handle); rebound(); return; }
        const cancel = new Event("cancel", { cancelable: true });
        if (!dialog.dispatchEvent(cancel)) { if (dialog.open && dialog.isConnected) rebound(); return; }
        if (!dialog.open || !dialog.isConnected) return;
        const generation = record.generation, distance = record.drag?.distance || 0; record.drag = null; record.animation?.cancel();
        record.animation = dialog.animate(reducedMotion() ? [{ opacity: 1 }, { opacity: 0 }] : [{ transform: `translateY(${sheetOffset(distance)}px)`, opacity: 1 }, { transform: `translateY(${dialog.getBoundingClientRect().height + 24}px)`, opacity: 0 }], { duration: reducedMotion() ? 120 : 180, easing: EASE, fill: "forwards" });
        record.animation.finished.then(() => { if (dialog.open && generation === record.generation) dialog.close(); }).catch(() => {});
      }

      handle.addEventListener("pointerdown", event => {
        if (!matchMedia("(max-width: 760px)").matches || event.button !== 0 || !event.isPrimary) return;
        if (busy(dialog)) { feedback(handle); return; }
        record.animation?.cancel(); record.animation = null;
        record.drag = { id: event.pointerId, start: event.clientY, distance: 0, height: dialog.getBoundingClientRect().height, samples: [{ y: event.clientY, t: performance.now() }] };
        handle.setPointerCapture(event.pointerId);
      }, { signal: handleSignal });
      handle.addEventListener("pointermove", event => {
        const drag = record.drag; if (!drag || drag.id !== event.pointerId) return;
        drag.distance = event.clientY - drag.start; const now = performance.now(); drag.samples.push({ y: event.clientY, t: now });
        while (drag.samples.length > 2 && drag.samples[0].t < now - 90) drag.samples.shift();
        if (!record.frame) record.frame = requestAnimationFrame(paintDrag);
      }, { signal: handleSignal });
      handle.addEventListener("pointerup", event => {
        const drag = record.drag; if (!drag || drag.id !== event.pointerId) return;
        drag.distance = event.clientY - drag.start;
        const first = drag.samples[0], velocity = (event.clientY - first.y) / Math.max(1, performance.now() - first.t);
        if (Math.abs(drag.distance) > 4) suppressedUntil = performance.now() + 450;
        if (shouldDismissSheet(drag.distance, velocity, drag.height)) dismiss(); else rebound();
        if (handle.hasPointerCapture(event.pointerId)) handle.releasePointerCapture(event.pointerId);
      }, { signal: handleSignal });
      handle.addEventListener("pointercancel", rebound, { signal: handleSignal });
      handle.addEventListener("click", event => { if (!event.detail || performance.now() > suppressedUntil) dismiss(); }, { signal: handleSignal });
    }
    if (dialog.open && !record.wasOpen) {
      record.wasOpen = true;
      const mobile = matchMedia("(max-width: 760px)").matches;
      record.animation?.cancel();
      if(!reducedMotion())record.animation = dialog.animate(!mobile ? [{ opacity: .4 }, { opacity: 1 }] : [{ opacity: .4, transform: "translateY(24px)" }, { opacity: 1, transform: "translateY(0)" }], { duration: 180, easing: EASE });
    }
  }

  /** Owns notification expiry, pausing for hover, focus or hidden tabs. @param {number} duration Visible lifetime. @param {Function} onExpire Invalidates an expired action. @returns {Function} Cancels this countdown. */
  function announceToast(duration = 3000, onExpire = () => {}) {
    toastCleanup(); const toast = document.querySelector("#toast"); if (!toast) return () => {};
    const toastController = new AbortController(), toastSignal = toastController.signal;
    toast.classList.add("craft-toast"); toast.querySelector(".craft-toast-countdown")?.remove();
    const bar = document.createElement("span"); bar.className = "craft-toast-countdown"; bar.setAttribute("aria-hidden", "true"); toast.append(bar);
    if(duration===Infinity){bar.remove();toastCleanup=()=>{};return toastCleanup;}
    const lifetime = Number.isFinite(duration) ? Math.max(1000, duration) : 3000;
    const countdown = bar.animate(reducedMotion()?[{opacity:.45},{opacity:0}]:[{ transform: "scaleX(1)" }, { transform: "scaleX(0)" }], { duration: lifetime, easing: "linear", fill: "forwards" });
    toast.animate([{ opacity: .4 }, { opacity: 1 }], { duration: reducedMotion() ? 120 : 180 });
    let remaining = lifetime, started = performance.now(), timer = 0, paused = false, hovering = toast.matches(":hover"), disposed = false, exitAnimation = null;
    /** Keeps the timeout synchronized with the visual countdown. */
    function sync() {
      if (disposed) return;
      const shouldPause = hovering || toast.contains(document.activeElement) || document.hidden;
      if (shouldPause && !paused) { remaining = Math.max(0, remaining - (performance.now() - started)); clearTimeout(timer); countdown.pause(); paused = true; }
      else if (!shouldPause && (paused || !timer)) { started = performance.now(); paused = false; countdown.play(); clearTimeout(timer); timer = setTimeout(() => {
        const exit = exitAnimation = toast.animate([{ opacity: 1 }, { opacity: 0 }], { duration: reducedMotion() ? 0 : 180, fill: "forwards" });
        exit.finished.then(() => { if (disposed) return; toast.classList.remove("visible"); exit.cancel(); dispose(); onExpire(); }).catch(() => {});
      }, remaining); }
    }
    /** Releases this notification's listeners and compositor animation. */
    function dispose() { disposed = true; clearTimeout(timer); toastController.abort(); countdown.cancel(); exitAnimation?.cancel(); bar.remove(); }
    toast.addEventListener("pointerenter", () => { hovering = true; sync(); }, { signal: toastSignal });
    toast.addEventListener("pointerleave", () => { hovering = false; sync(); }, { signal: toastSignal });
    toast.addEventListener("focusin", sync, { signal: toastSignal });
    toast.addEventListener("focusout", () => queueMicrotask(sync), { signal: toastSignal });
    document.addEventListener("visibilitychange", sync, { signal: toastSignal });
    sync(); toastCleanup = dispose; return dispose;
  }

  /** Publishes the visual keyboard inset without treating pinch zoom as a keyboard. */
  function updateViewport() {
    viewportFrame = 0; const viewport = window.visualViewport, active = document.activeElement;
    const editable = active?.matches?.("input,textarea,[contenteditable='true']");
    const inset = viewport && editable && Math.abs(viewport.scale - 1) < .05 ? Math.max(0, innerHeight - viewport.height - viewport.offsetTop) : 0;
    document.documentElement.style.setProperty("--keyboard-inset", `${Math.round(Math.min(inset, innerHeight * .7))}px`);
  }
  /** Coalesces viewport changes into one measurement per animation frame. */
  function scheduleViewport() { if (!viewportFrame) viewportFrame = requestAnimationFrame(updateViewport); }
  /** Prepares current native dialogs and disposes records whose screens were removed. */
  function scanDialogs() {
    document.querySelectorAll("#modal,#doc-dialog,.profile-crop-dialog").forEach(prepareDialog);
    for (const [dialog, record] of dialogs) if (!dialog.isConnected) { record.controller.abort(); record.handleController?.abort(); record.animation?.cancel(); cancelAnimationFrame(record.frame); dialogs.delete(dialog); }
  }
  const observer = new MutationObserver(scanDialogs);
  observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["open"] }); scanDialogs();
  document.addEventListener("invalid", event => feedback(event.target), { capture: true, signal });
  document.addEventListener("bulletin:invalid-action",event=>feedback(event.detail?.element,event.detail?.message),{signal});
  document.addEventListener("beforeinput", event => {
    const field = event.target;
    if (!(field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) || field.maxLength < 0 || !event.inputType?.startsWith("insert")) return;
    const incoming = event.data?.length || event.dataTransfer?.getData("text/plain")?.length || 1;
    if (field.value.length - Math.abs((field.selectionEnd || 0) - (field.selectionStart || 0)) + incoming > field.maxLength) feedback(field, "Character limit reached.");
  }, { signal });
  document.addEventListener("focusin", scheduleViewport, { signal }); document.addEventListener("focusout", scheduleViewport, { signal });
  window.addEventListener("resize", scheduleViewport, { signal }); window.visualViewport?.addEventListener("resize", scheduleViewport, { signal }); window.visualViewport?.addEventListener("scroll", scheduleViewport, { signal });
  updateViewport();

  /** Removes all observers, listeners, timers and animations installed by this binding. */
  function cleanup() {
    controller.abort(); observer.disconnect(); toastCleanup(); cancelAnimationFrame(viewportFrame);
    for (const [dialog, record] of dialogs) { record.controller.abort(); record.handleController?.abort(); record.animation?.cancel(); cancelAnimationFrame(record.frame); dialog.querySelector(":scope > .craft-sheet-handle")?.remove(); dialog.classList.remove("craft-sheet"); }
    dialogs.clear(); for (const [element, item] of feedbackItems) { clearTimeout(item.timer); item.animation.cancel(); element.classList.remove("craft-invalid"); } feedbackItems.clear();
    if (previousInset) document.documentElement.style.setProperty("--keyboard-inset", previousInset); else document.documentElement.style.removeProperty("--keyboard-inset");
  }
  /** Dismisses a notification and releases its timer without changing workspace data. */
  function dismissToast(){toastCleanup();document.querySelector("#toast")?.classList.remove("visible");}
  return { prepareDialog, announceToast, dismissToast, feedback, cleanup };
}
