/**
 * Shrinks a picture on the person's own device before it is stored or uploaded. Re-encoding also drops camera
 * metadata such as location. Videos and other files are refused.
 */
export const IMAGE_ACCEPT = "image/jpeg,image/png,image/webp,image/gif";
export const IMAGE_SOURCE_LIMIT = 30 * 1024 * 1024;
/** Longest data URL a document may hold for one picture: about 300 KB. */
export const IMAGE_DATA_LIMIT = 400_000;
const EDGES = [1600, 1280, 1024, 800, 640], QUALITIES = [0.82, 0.7, 0.55, 0.4];

/** Width and height scaled down so neither passes `edge`; small pictures are never enlarged. */
export function fitWithin(width, height, edge) {
  const ratio = Math.min(1, edge / Math.max(width, height));
  return [Math.max(1, Math.round(width * ratio)), Math.max(1, Math.round(height * ratio))];
}

/** Why a file cannot be added as a picture, or "" if it can. */
export function refusal(file) {
  if (!file) return "Choose an image.";
  if (file.type?.startsWith("video/")) return "Videos can't be added. Choose an image.";
  if (!IMAGE_ACCEPT.split(",").includes(file.type)) return "Choose a JPEG, PNG, WebP or GIF image.";
  return file.size > IMAGE_SOURCE_LIMIT ? "Choose an image smaller than 30 MB." : "";
}

/** @returns {Promise<string>} A WebP (or JPEG) data URL no longer than `limit`. */
export async function compressImage(file, limit = IMAGE_DATA_LIMIT) {
  const reason = refusal(file);
  if (reason) throw new Error(reason);
  const image = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => { throw new Error("This file could not be read as an image."); });
  try {
    const canvas = document.createElement("canvas"), context = canvas.getContext("2d");
    for (const edge of EDGES) {
      [canvas.width, canvas.height] = fitWithin(image.width, image.height, edge);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      for (const quality of QUALITIES) {
        let data = canvas.toDataURL("image/webp", quality);
        if (!data.startsWith("data:image/webp")) { // no WebP encoder here: JPEG, on white where the picture was clear
          context.globalCompositeOperation = "destination-over"; context.fillStyle = "#fff"; context.fillRect(0, 0, canvas.width, canvas.height); context.globalCompositeOperation = "source-over";
          data = canvas.toDataURL("image/jpeg", quality);
        }
        if (data.length <= limit) return data;
      }
    }
    throw new Error("This image could not be made small enough. Choose another one.");
  } finally { image.close(); }
}
