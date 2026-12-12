const key="bulletin.appearance.v1";

/** Validates the independent material preference without changing workspace records. @param {unknown} value Stored preference. @returns {string} glass or solid. */
export function surfaceMaterial(value){return value?.material==="solid"?"solid":"glass";}

/** Renders one optional appearance control using native checkbox semantics. @returns {string} Material setting markup. */
export function surfaceSettings(){return `<section class="surface-setting"><label for="surface-glass"><span><strong>Liquid glass</strong><small>Layered navigation, cards, toolbars and controls</small></span><input id="surface-glass" type="checkbox" role="switch" ${document.documentElement.dataset.material!=="solid"?"checked":""}></label><p>Your system's reduced-transparency preference takes priority.</p><p id="surface-style-status" role="status"></p></section>`;}

/** Restores and binds appearance separately from feature data; failed writes retain the previous material. @param {Storage} storage Browser storage adapter. @returns {Function} Removes the delegated setting handler. */
export function bindSurfacePreferences(storage){
  let material="glass",adapter=storage;try{adapter ||= globalThis.localStorage;material=surfaceMaterial(JSON.parse(adapter.getItem(key)));}catch{}
  document.documentElement.dataset.material=material;
  /** Saves an explicit material choice before publishing it to the page. @param {Event} event Setting change. */
  function change(event){const field=event.target;if(field.id!=="surface-glass")return;const next=field.checked?"glass":"solid",status=document.querySelector("#surface-style-status");try{if(!adapter)throw Error("Storage unavailable");adapter.setItem(key,JSON.stringify({material:next}));material=next;document.documentElement.dataset.material=next;status.textContent=next==="glass"?"Liquid glass enabled. System accessibility preferences still apply.":"Solid surfaces enabled.";}catch{field.checked=material==="glass";status.textContent="Could not save appearance. Your previous choice was kept.";}}
  document.addEventListener("change",change);return ()=>document.removeEventListener("change",change);
}
