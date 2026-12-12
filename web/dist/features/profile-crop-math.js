/**
 * Keeps a finite value inside a range, using a safe midpoint for non-numeric input.
 * @param {number} value Requested value.
 * @param {number} minimum Lower bound.
 * @param {number} maximum Upper bound.
 * @returns {number} Bounded value.
 */
export function cropClamp(value, minimum, maximum) {
  return Math.min(maximum, Math.max(minimum, Number.isFinite(Number(value)) ? Number(value) : (minimum + maximum) / 2));
}

/**
 * Computes a square source rectangle that always remains inside the decoded image.
 * @param {number} width Oriented bitmap width.
 * @param {number} height Oriented bitmap height.
 * @param {number} zoom Magnification from one to four.
 * @param {number} horizontal Position from -100 (left) to 100 (right).
 * @param {number} vertical Position from -100 (top) to 100 (bottom).
 * @returns {{x:number,y:number,width:number,height:number}} Safe source rectangle.
 */
export function cropRectangle(width, height, zoom = 1, horizontal = 0, vertical = 0) {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) throw Error("The image dimensions are invalid.");
  const side = Math.min(width, height) / cropClamp(zoom, 1, 4);
  return {
    x: Math.max(0, width - side) * (cropClamp(horizontal, -100, 100) + 100) / 200,
    y: Math.max(0, height - side) * (cropClamp(vertical, -100, 100) + 100) / 200,
    width: side,
    height: side,
  };
}

/**
 * Converts a dragged source origin into accessible position-slider values.
 * @param {number} width Bitmap width.
 * @param {number} height Bitmap height.
 * @param {number} side Square source size.
 * @param {number} x Requested left origin.
 * @param {number} y Requested top origin.
 * @returns {{horizontal:number,vertical:number}} Bounded slider values.
 */
export function cropPosition(width, height, side, x, y) {
  return {
    horizontal: width > side ? cropClamp(x / (width - side) * 200 - 100, -100, 100) : 0,
    vertical: height > side ? cropClamp(y / (height - side) * 200 - 100, -100, 100) : 0,
  };
}

/**
 * Keeps the existing crop center stable while changing zoom, within image boundaries.
 * @param {number} width Bitmap width.
 * @param {number} height Bitmap height.
 * @param {number} previousZoom Current magnification.
 * @param {number} nextZoom New magnification.
 * @param {number} horizontal Current horizontal slider position.
 * @param {number} vertical Current vertical slider position.
 * @returns {{horizontal:number,vertical:number}} Position for the new crop size.
 */
export function cropZoomPosition(width, height, previousZoom, nextZoom, horizontal, vertical) {
  const previous = cropRectangle(width, height, previousZoom, horizontal, vertical);
  const next = cropRectangle(width, height, nextZoom);
  return cropPosition(width, height, next.width, previous.x + previous.width / 2 - next.width / 2, previous.y + previous.height / 2 - next.height / 2);
}
