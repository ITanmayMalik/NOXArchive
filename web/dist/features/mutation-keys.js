const pending=new WeakMap();

/** Creates a stable UUID for retries of one unchanged form operation without persisting credentials or content. @param {object} owner Form/control identity. @param {unknown} payload Operation fields. @returns {string} UUIDv4 idempotency key. */
export function mutationKey(owner,payload){const signature=JSON.stringify(payload),existing=pending.get(owner);if(existing?.signature===signature)return existing.key;const key=crypto.randomUUID();pending.set(owner,{signature,key});return key;}

/** Marks a form's successful request so a rapid second submit cannot create another record. @param {HTMLFormElement} form Completed form. */
export function markCommitted(form){form.dataset.committed="true";}

/** Reads a successful local-form marker without preventing explicit retries after failures. @param {HTMLFormElement} form Form. @returns {boolean} Whether this exact form has already committed. */
export function wasCommitted(form){return form.dataset.committed==="true";}
