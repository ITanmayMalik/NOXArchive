import {esc} from "../store.js";

/** Renders an actual breadcrumb trail with only ancestor links and a labeled current location. @param {Array<object>} items Label and optional hash route. @param {string} className Existing feature style hook. @returns {string} Accessible navigation markup. */
export function breadcrumbs(items,className="page-breadcrumbs"){return `<nav class="${esc(className)} functional-breadcrumbs" aria-label="Breadcrumb"><ol>${items.map((item,index)=>`<li>${index?'<span aria-hidden="true">/</span>':""}${item.href?.startsWith("#")?`<a href="${esc(item.href)}">${esc(item.label)}</a>`:`<span aria-current="page">${esc(item.label)}</span>`}</li>`).join("")}</ol></nav>`;}
