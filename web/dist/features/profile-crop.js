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
export async function cropProfilePhotoWithState(file, { title = "Adjust your profile photo", initialCrop = null, note = "" } = {}) {
  const bitmap = await cropBitmap(file);
  try {
    return await new Promise((resolve, reject) => {
      const dialog = document.createElement("dialog");
      dialog.className = "profile-crop-dialog";
      dialog.setAttribute("aria-labelledby", "profile-crop-title");
      dialog.setAttribute("aria-describedby", "profile-crop-instructions");
      dialog.tabIndex = -1;
      const seedZoom = Number.isFinite(initialCrop?.zoom) ? cropClamp(initialCrop.zoom, 1, 4) : 1;
      const seedH = Number.isFinite(initialCrop?.horizontal) ? cropClamp(initialCrop.horizontal, -100, 100) : 0;
      const seedV = Number.isFinite(initialCrop?.vertical) ? cropClamp(initialCrop.vertical, -100, 100) : 0;
      dialog.innerHTML = `<div class="profile-crop-heading"><div><h2 id="profile-crop-title">${esc(title)}</h2><p>${esc(note || file.name)}</p></div><button type="button" class="profile-crop-close" data-crop-action="cancel" aria-label="Cancel photo crop">${icon("close")}</button></div>
        <div class="profile-crop-content"><div class="profile-crop-stage"><canvas tabindex="0" role="img" aria-label="Full photo preview with circular crop overlay"></canvas></div>
        <p id="profile-crop-instructions">Drag the circle directly on the photo to frame it. Use the slider or scroll to zoom, or arrow keys to nudge.</p>
        <label class="profile-crop-control" for="profile-crop-zoom"><span>Zoom <output id="profile-crop-zoom-value">${Math.round(seedZoom * 100)}%</output></span><input id="profile-crop-zoom" type="range" min="1" max="4" step="0.05" value="${seedZoom}"></label>
        <p class="profile-crop-error" role="status" aria-live="polite"></p></div>
        <div class="profile-crop-actions"><button type="button" class="profile-crop-reset" data-crop-action="reset">Reset</button><button type="button" class="button secondary" data-crop-action="cancel">Cancel</button><button type="button" class="button primary" data-crop-action="save">Save photo</button></div>`;
      const controller = new AbortController(), signal = controller.signal;
      const canvas = dialog.querySelector("canvas"), context = canvas.getContext("2d");
      let settled = false, drag = null;
      const state = { zoom: seedZoom, horizontal: seedH, vertical: seedV };

      /** Completes the dialog exactly once and restores the underlying Settings modal. @param {string|null} result Saved photo or cancellation. */
      function finish(result) {
        if (settled) return;
        settled = true; controller.abort();
        if (dialog.open) dialog.close();
        dialog.remove(); resolve(result);
      }

      /** Computes fitted full-image bounds and circular overlay geometry inside the preview canvas. */
      function stageLayout(crop) {
        const rect = canvas.getBoundingClientRect();
        const width = rect.width || 480, height = rect.height || 296, pad = 10;
        const scale = Math.min((width - pad * 2) / bitmap.width, (height - pad * 2) / bitmap.height);
        const imgW = bitmap.width * scale, imgH = bitmap.height * scale;
        const imgX = (width - imgW) / 2, imgY = (height - imgH) / 2;
        const diameter = crop.width * scale;
        const cx = imgX + (crop.x + crop.width / 2) * scale;
        const cy = imgY + (crop.y + crop.height / 2) * scale;
        return { width, height, scale, imgX, imgY, imgW, imgH, cx, cy, r: diameter / 2 };
      }

      /** Draws the full photo with a dimmed circular crop overlay and synchronizes every accessible control. */
      function draw() {
        const crop = cropRectangle(bitmap.width, bitmap.height, state.zoom, state.horizontal, state.vertical);
        const layout = stageLayout(crop), dpr = Math.min(window.devicePixelRatio || 1, 2);
        const pixelW = Math.max(1, Math.round(layout.width * dpr)), pixelH = Math.max(1, Math.round(layout.height * dpr));
        if (canvas.width !== pixelW || canvas.height !== pixelH) { canvas.width = pixelW; canvas.height = pixelH; }
        context.setTransform(dpr, 0, 0, dpr, 0, 0);
        context.clearRect(0, 0, layout.width, layout.height);
        context.fillStyle = "#ffffff";
        context.fillRect(layout.imgX, layout.imgY, layout.imgW, layout.imgH);
        context.drawImage(bitmap, layout.imgX, layout.imgY, layout.imgW, layout.imgH);
        context.save();
        context.beginPath();
        context.rect(layout.imgX, layout.imgY, layout.imgW, layout.imgH);
        context.arc(layout.cx, layout.cy, layout.r, 0, Math.PI * 2, true);
        context.fillStyle = "rgba(9, 20, 14, 0.56)";
        context.fill("evenodd");
        context.restore();
        context.beginPath();
        context.arc(layout.cx, layout.cy, layout.r, 0, Math.PI * 2);
        context.strokeStyle = "rgba(9, 20, 14, 0.42)";
        context.lineWidth = 3.5;
        context.stroke();
        context.strokeStyle = "#ffffff";
        context.lineWidth = 2;
        context.stroke();
        const zoomText = `${Math.round(state.zoom * 100)}%`;
        const zoomInput = dialog.querySelector("#profile-crop-zoom");
        zoomInput.value = String(state.zoom);
        zoomInput.setAttribute("aria-valuetext", zoomText);
        dialog.querySelector("#profile-crop-zoom-value").textContent = zoomText;
      }

      /** Renders the cropped square to a clean 256×256 output canvas without the preview overlay. */
      function saveCrop() {
        const output = document.createElement("canvas");
        output.width = 256; output.height = 256;
        const outCtx = output.getContext("2d", { alpha: false });
        if (!outCtx) throw Error("Photo export is unavailable in this browser.");
        const crop = cropRectangle(bitmap.width, bitmap.height, state.zoom, state.horizontal, state.vertical);
        outCtx.fillStyle = "#ffffff";
        outCtx.fillRect(0, 0, 256, 256);
        outCtx.drawImage(bitmap, crop.x, crop.y, crop.width, crop.height, 0, 0, 256, 256);
        return encodeCrop(output);
      }

      /** Runs explicit crop actions without submitting or changing the parent Settings form. @param {MouseEvent} event Button click. */
      function click(event) {
        const action = event.target.closest("[data-crop-action]")?.dataset.cropAction;
        if (!action) return;
        event.preventDefault();
        if (action === "cancel") finish(null);
        if (action === "reset") { state.zoom = 1; state.horizontal = state.vertical = 0; draw(); }
        if (action === "save") {
          try { finish({ dataUrl: saveCrop(), crop: { zoom: state.zoom, horizontal: state.horizontal, vertical: state.vertical } }); }
          catch (error) { dialog.querySelector(".profile-crop-error").textContent = error.message; }
        }
      }

      /** Updates zoom while keeping the selected center stable. @param {Event} event Slider input. */
      function input(event) {
        if (event.target.id !== "profile-crop-zoom") return;
        const value = Number(event.target.value);
        Object.assign(state, cropZoomPosition(bitmap.width, bitmap.height, state.zoom, value, state.horizontal, state.vertical));
        state.zoom = cropClamp(value, 1, 4); draw();
      }
      /** Nudges the crop circle with arrow keys when the canvas is focused. @param {KeyboardEvent} event Key press. */
      function keyDown(event) {
        const delta = { ArrowLeft: [-5, 0], ArrowRight: [5, 0], ArrowUp: [0, -5], ArrowDown: [0, 5] }[event.key];
        if (!delta) return;
        event.preventDefault();
        state.horizontal = cropClamp(state.horizontal + delta[0], -100, 100);
        state.vertical = cropClamp(state.vertical + delta[1], -100, 100);
        draw();
      }

      /** Starts dragging the circle overlay over the full photo; clicking outside recenters the circle. @param {PointerEvent} event Pointer press. */
      function pointerDown(event) {
        if (event.button !== 0) return;
        event.preventDefault();
        const rect = canvas.getBoundingClientRect();
        const px = event.clientX - rect.left, py = event.clientY - rect.top;
        let crop = cropRectangle(bitmap.width, bitmap.height, state.zoom, state.horizontal, state.vertical);
        const layout = stageLayout(crop);
        if (Math.hypot(px - layout.cx, py - layout.cy) > layout.r) {
          const targetX = (px - layout.imgX) / layout.scale - crop.width / 2;
          const targetY = (py - layout.imgY) / layout.scale - crop.height / 2;
          Object.assign(state, cropPosition(bitmap.width, bitmap.height, crop.width, targetX, targetY));
          draw();
          crop = cropRectangle(bitmap.width, bitmap.height, state.zoom, state.horizontal, state.vertical);
        }
        drag = { id: event.pointerId, x: event.clientX, y: event.clientY, crop, scale: layout.scale };
        canvas.setPointerCapture(event.pointerId); canvas.classList.add("dragging");
      }

      /** Moves the circular crop overlay 1:1 with the pointer within the image bounds. @param {PointerEvent} event Pointer movement. */
      function pointerMove(event) {
        if (!drag || drag.id !== event.pointerId) return;
        event.preventDefault();
        const nextX = drag.crop.x + (event.clientX - drag.x) / drag.scale;
        const nextY = drag.crop.y + (event.clientY - drag.y) / drag.scale;
        Object.assign(state, cropPosition(bitmap.width, bitmap.height, drag.crop.width, nextX, nextY)); draw();
      }

      /** Adjusts zoom via mouse wheel over the preview stage while keeping the crop centered. @param {WheelEvent} event Wheel scroll. */
      function wheel(event) {
        event.preventDefault();
        const nextZoom = cropClamp(state.zoom + (event.deltaY < 0 ? 0.15 : -0.15), 1, 4);
        if (nextZoom === state.zoom) return;
        Object.assign(state, cropZoomPosition(bitmap.width, bitmap.height, state.zoom, nextZoom, state.horizontal, state.vertical));
        state.zoom = nextZoom;
        draw();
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
      window.addEventListener("resize", draw, { signal });
      canvas.addEventListener("wheel", wheel, { passive: false, signal });
      canvas.addEventListener("keydown", keyDown, { signal });
      canvas.addEventListener("pointerdown", pointerDown, { signal }); canvas.addEventListener("pointermove", pointerMove, { signal }); canvas.addEventListener("pointerup", pointerUp, { signal }); canvas.addEventListener("pointercancel", pointerUp, { signal }); canvas.addEventListener("lostpointercapture", pointerUp, { signal });
      try { document.body.append(dialog); dialog.showModal(); draw(); dialog.focus({ preventScroll: true }); }
      catch (error) { controller.abort(); dialog.remove(); reject(error); }
    });
  } finally { bitmap.close(); }
}

/**
 * Backward-compatible wrapper returning only the cropped JPEG data URL.
 * @param {File} file User-selected local JPEG, PNG or WebP.
 * @param {object} options Optional crop presentation labels.
 * @returns {Promise<string|null>} Normalized cropped JPEG, or null when cancelled.
 */
export async function cropProfilePhoto(file, options = {}) {
  const result = await cropProfilePhotoWithState(file, options);
  return result ? result.dataUrl : null;
}
