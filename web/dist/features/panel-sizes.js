export const PANEL_STORAGE_KEY = "bulletin.panel-widths.v1";
export const DEFAULT_PANEL_SIZES = Object.freeze({workspace:232,conversations:300});

/** Validates separately stored presentation preferences, ignoring malformed or unexpected data. @param {string|null} raw Stored JSON. @returns {object} Finite preferred widths. */
export function readPanelSizes(raw) {
  let stored; try { stored=JSON.parse(raw); } catch { stored=null; }
  const sizes={...DEFAULT_PANEL_SIZES};
  for(const name of Object.keys(sizes))if(typeof stored?.[name]==="number"&&Number.isFinite(stored[name]))sizes[name]=Math.round(Math.max(name==="workspace"?200:220,Math.min(name==="workspace"?320:420,stored[name])));
  return sizes;
}

/** Computes bounds that retain a usable conversation at narrower desktop widths. @param {string} panel Panel name. @param {number} viewport Current viewport width. @param {number} workspace Effective workspace sidebar width. @returns {object} Minimum, maximum and default width. */
export function panelBounds(panel,viewport,workspace=232) {
  if(panel==="workspace")return {min:200,max:Math.max(200,Math.min(320,viewport-522)),default:232};
  return {min:220,max:Math.max(220,Math.min(420,viewport-workspace-302)),default:300};
}

/** Clamps a preferred width without replacing the saved preference during responsive viewport changes. @param {number} value Preferred width. @param {object} bounds Available limits. @returns {number} Effective integer width. */
export function clampPanelSize(value,bounds) { return Math.round(Math.min(bounds.max,Math.max(bounds.min,value))); }
