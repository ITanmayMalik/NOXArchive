let active;

/** Uses native same-document snapshots for route changes with a synchronous fallback. @param {Function} update Mounts the target screen. @returns {void} Starts the browser-owned transition. */
export function routeTransition(update){active?.skipTransition();update();}

/** Expands a real issue card into its native dialog using one shared visual identity. @param {Element|null} source Existing issue control. @param {HTMLDialogElement} dialog Target modal. @param {Function} open Opens the issue synchronously. */
export function issueTransition(source,dialog,open){if(!source||!document.startViewTransition||matchMedia("(prefers-reduced-motion: reduce)").matches){open();return;}active?.skipTransition();source.style.viewTransitionName="active-issue";try{const transition=document.startViewTransition(()=>{source.style.viewTransitionName="";dialog.style.viewTransitionName="active-issue";open();});active=transition;transition.finished.catch(()=>{}).finally(()=>{source.style.viewTransitionName="";dialog.style.viewTransitionName="";});}catch{source.style.viewTransitionName="";dialog.style.viewTransitionName="";open();}}
