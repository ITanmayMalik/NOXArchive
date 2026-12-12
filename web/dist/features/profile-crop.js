import { allowedPhotoFile, profilePhoto } from "./profile.js";
import { cropClamp, cropRectangle, cropPosition, cropZoomPosition } from "./profile-crop-math.js";
import { profileImageBounds, PROFILE_SOURCE_DIMENSION_LIMIT, PROFILE_SOURCE_PIXEL_LIMIT } from "./profile-image-bounds.js";
import { esc } from "../store.js";
import { icon } from "../icons.js";

/**
 * Decodes a selected local file only after checking its bounded file size and pixel dimensions.
 * Orientation is resolved before reducing the working bitmap, preserving portrait phone photos.
 * @param {File} file Selected image.
 * @returns {Promise<ImageBitmap>} Oriented bitmap with a longest edge of at most 2048 pixels.
 */
async function cropBitmap(file) {
  if (!allowedPhotoFile(file)) throw Error("Choose a JPEG, PNG or WebP photo up to 8 MB.");
  profileImageBounds(new Uint8Array(await file.arrayBuffer()));
  let original;
  try {
    original = await createImageBitmap(file, { imageOrientation: "from-image" });
    if (!original.width || !original.height || original.width > PROFILE_SOURCE_DIMENSION_LIMIT || original.height > PROFILE_SOURCE_DIMENSION_LIMIT || original.width * original.height > PROFILE_SOURCE_PIXEL_LIMIT) throw Error("This photo is too large to crop safely.");
    const ratio = Math.min(1, 2048 / Math.max(original.width, original.height));
    if (ratio === 1) { const result = original; original = null; return result; }
    return await createImageBitmap(original, { resizeWidth: Math.max(1, Math.round(original.width * ratio)), resizeHeight: Math.max(1, Math.round(original.height * ratio)), resizeQuality: "high" });
  } catch (error) {
    throw Error(error instanceof DOMException ? "The photo could not be decoded. Choose another image." : error.message);
  } finally { original?.close(); }
}

/**
 * Reencodes the selected visible crop as a metadata-free, bounded JPEG.
 * @param {HTMLCanvasElement} canvas The 256-pixel output canvas.
 * @returns {string} Safe JPEG data URL accepted by the existing profile renderer.
 */
function encodeCrop(canvas) {
  for (const quality of [0.86, 0.75, 0.6, 0.45, 0.3]) {
    const encoded = canvas.toDataURL("image/jpeg", quality);
    if (profilePhoto(encoded)) return encoded;
  }
  throw Error("This crop is too detailed to save. Try zooming in or choose another image.");
}

/**
 * Opens an isolated native dialog above Settings, with draggable positioning and keyboard-accessible sliders.
 * @param {File} file User-selected local JPEG, PNG or WebP.
 * @param {object} options Optional crop presentation labels.
 * @param {string} options.title Visible dialog heading.
 * @returns {Promise<string|null>} Normalized cropped JPEG, or null when Cancel or Escape is used.
 */
export async function cropProfilePhoto(file,{title="Adjust your profile photo"}={}) {
  const bitmap = await cropBitmap(file);
  try {
    return await new Promise((resolve, reject) => {
      const dialog = document.createElement("dialog");
      dialog.className = "profile-crop-dialog";
      dialog.setAttribute("aria-labelledby", "profile-crop-title");
      dialog.setAttribute("aria-describedby", "profile-crop-instructions");
      dialog.innerHTML = `<div class="profile-crop-heading"><div><h2 id="profile-crop-title">${esc(title)}</h2><p>${esc(file.name)}</p></div><button type="button" class="profile-crop-close" data-crop-action="cancel" aria-label="Cancel photo crop">${icon("close")}</button></div>
        <div class="profile-crop-content"><div class="profile-crop-stage"><canvas width="256" height="256" role="img" aria-label="Circular profile photo crop preview"></canvas></div>
        <p id="profile-crop-instructions">Drag the photo to position it. Use the sliders to zoom or fine-tune the crop.</p>
        <label class="profile-crop-control" for="profile-crop-zoom"><span>Zoom <output id="profile-crop-zoom-value">100%</output></span><input id="profile-crop-zoom" type="range" min="1" max="4" step="0.05" value="1"></label>
        <div class="profile-crop-position"><label class="profile-crop-control" for="profile-crop-horizontal"><span>Horizontal position <output id="profile-crop-horizontal-value">Center</output></span><input id="profile-crop-horizontal" type="range" min="-100" max="100" step="0.1" value="0"></label>
        <label class="profile-crop-control" for="profile-crop-vertical"><span>Vertical position <output id="profile-crop-vertical-value">Center</output></span><input id="profile-crop-vertical" type="range" min="-100" max="100" step="0.1" value="0"></label></div>
        <p class="profile-crop-error" role="status" aria-live="polite"></p></div>
        <div class="profile-crop-actions"><button type="button" class="profile-crop-reset" data-crop-action="reset">Reset</button><button type="button" class="button secondary" data-crop-action="cancel">Cancel</button><button type="button" class="button primary" data-crop-action="save">Save photo</button></div>`;
      const controller = new AbortController(), signal = controller.signal;
      const canvas = dialog.querySelector("canvas"), context = canvas.getContext("2d", { alpha: false });
      let settled = false, drag = null;
      const state = { zoom: 1, horizontal: 0, vertical: 0 };

      /** Completes the dialog exactly once and restores the underlying Settings modal. @param {string|null} result Saved photo or cancellation. */
      function finish(result) {
        if (settled) return;
        settled = true; controller.abort();
        if (dialog.open) dialog.close();
        dialog.remove(); resolve(result);
      }

      /** Describes a normalized position for keyboard and screen-reader users. @param {number} value Position from -100 to 100. @param {string} low Lower-edge label. @param {string} high Upper-edge label. @returns {string} Readable position. */
      function positionLabel(value, low, high) { return Math.abs(value) < 0.5 ? "Center" : `${Math.round(Math.abs(value))}% ${value < 0 ? low : high}`; }

      /** Draws the current safe source rectangle and synchronizes every accessible control. */
      function draw() {
        const crop = cropRectangle(bitmap.width, bitmap.height, state.zoom, state.horizontal, state.vertical);
        context.fillStyle = "#ffffff"; context.fillRect(0, 0, 256, 256);
        context.drawImage(bitmap, crop.x, crop.y, crop.width, crop.height, 0, 0, 256, 256);
        for (const name of ["zoom", "horizontal", "vertical"]) dialog.querySelector(`#profile-crop-${name}`).value = String(state[name]);
        dialog.querySelector("#profile-crop-horizontal").disabled = crop.width >= bitmap.width - 0.1;
        dialog.querySelector("#profile-crop-vertical").disabled = crop.height >= bitmap.height - 0.1;
        const labels = { zoom: `${Math.round(state.zoom * 100)}%`, horizontal: positionLabel(state.horizontal, "left", "right"), vertical: positionLabel(state.vertical, "up", "down") };
        for (const [name, text] of Object.entries(labels)) { dialog.querySelector(`#profile-crop-${name}-value`).textContent = text; dialog.querySelector(`#profile-crop-${name}`).setAttribute("aria-valuetext", text); }
      }

      /** Runs explicit crop actions without submitting or changing the parent Settings form. @param {MouseEvent} event Button click. */
      function click(event) {
        const action = event.target.closest("[data-crop-action]")?.dataset.cropAction;
        if (!action) return;
        event.preventDefault();
        if (action === "cancel") finish(null);
        if (action === "reset") { state.zoom = 1; state.horizontal = state.vertical = 0; draw(); }
        if (action === "save") {
          try { finish(encodeCrop(canvas)); }
          catch (error) { dialog.querySelector(".profile-crop-error").textContent = error.message; }
        }
      }

      /** Updates preview positioning or keeps the selected center stable while zooming. @param {Event} event Slider input. */
      function input(event) {
        const name = event.target.id.replace("profile-crop-", "");
        if (!["zoom", "horizontal", "vertical"].includes(name)) return;
        const value = Number(event.target.value);
        if (name === "zoom") Object.assign(state, cropZoomPosition(bitmap.width, bitmap.height, state.zoom, value, state.horizontal, state.vertical));
        state[name] = cropClamp(value, name === "zoom" ? 1 : -100, name === "zoom" ? 4 : 100); draw();
      }

      /** Starts dragging the image beneath the fixed round preview. @param {PointerEvent} event Pointer press. */
      function pointerDown(event) {
        if (event.button !== 0) return;
        event.preventDefault();
        const crop = cropRectangle(bitmap.width, bitmap.height, state.zoom, state.horizontal, state.vertical);
        drag = { id: event.pointerId, x: event.clientX, y: event.clientY, crop, size: canvas.getBoundingClientRect().width };
        canvas.setPointerCapture(event.pointerId); canvas.classList.add("dragging");
      }

      /** Moves the image without exposing empty space outside its actual bounds. @param {PointerEvent} event Pointer movement. */
      function pointerMove(event) {
        if (!drag || drag.id !== event.pointerId) return;
        event.preventDefault();
        const ratio = drag.crop.width / drag.size;
        Object.assign(state, cropPosition(bitmap.width, bitmap.height, drag.crop.width, drag.crop.x - (event.clientX - drag.x) * ratio, drag.crop.y - (event.clientY - drag.y) * ratio)); draw();
      }

      /** Releases a completed or cancelled pointer gesture. @param {PointerEvent} event Pointer release. */
      function pointerUp(event) {
        if (!drag || drag.id !== event.pointerId) return;
        if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
        drag = null; canvas.classList.remove("dragging");
      }

      if (!context) { dialog.remove(); reject(Error("Photo preview is unavailable in this browser.")); return; }
      dialog.addEventListener("click", click, { signal }); dialog.addEventListener("input", input, { signal });
      dialog.addEventListener("cancel", (event) => { event.preventDefault(); finish(null); }, { signal });
      dialog.addEventListener("close", () => finish(null), { signal });
      canvas.addEventListener("pointerdown", pointerDown, { signal }); canvas.addEventListener("pointermove", pointerMove, { signal }); canvas.addEventListener("pointerup", pointerUp, { signal }); canvas.addEventListener("pointercancel", pointerUp, { signal }); canvas.addEventListener("lostpointercapture", pointerUp, { signal });
      try { document.body.append(dialog); draw(); dialog.showModal(); dialog.querySelector("#profile-crop-zoom").focus(); }
      catch (error) { controller.abort(); dialog.remove(); reject(error); }
    });
  } finally { bitmap.close(); }
}
