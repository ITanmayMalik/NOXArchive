export const PROFILE_INPUT_LIMIT = 8 * 1024 * 1024;
export const PROFILE_ENCODED_LIMIT = 44_000;

/**
 * Accepts bounded embedded JPEGs only; remote URLs never enter identity rendering.
 * @param {unknown} value Previously stored profile image.
 * @returns {string|null} Safe JPEG data URL or null.
 */
export function profilePhoto(value) {
  if (
    typeof value !== "string" ||
    value.length > PROFILE_ENCODED_LIMIT ||
    !/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(value)
  )
    return null;
  try {
    const bytes = atob(value.slice(value.indexOf(",") + 1));
    return bytes.length >= 4 &&
      bytes.charCodeAt(0) === 255 &&
      bytes.charCodeAt(1) === 216 &&
      bytes.charCodeAt(bytes.length - 2) === 255 &&
      bytes.charCodeAt(bytes.length - 1) === 217
      ? value
      : null;
  } catch {
    return null;
  }
}

/**
 * Validates the selected upload before attempting image decoding.
 * @param {File} file Selected image file.
 * @returns {boolean} Whether the input may be decoded.
 */
export function allowedPhotoFile(file) {
  return (
    !!file &&
    file.size > 0 &&
    file.size <= PROFILE_INPUT_LIMIT &&
    ["image/jpeg", "image/png", "image/webp"].includes(file.type)
  );
}

/**
 * Center-crops and reencodes a photo, discarding source metadata and external references.
 * @param {File} file Selected JPEG, PNG, or WebP, no larger than 8 MiB.
 * @returns {Promise<string>} Bounded 256-pixel JPEG data URL.
 */
export async function prepareProfilePhoto(file) {
  if (!allowedPhotoFile(file))
    throw Error("Choose a JPEG, PNG, or WebP photo up to 8 MB.");
  let image;
  try {
    image = await createImageBitmap(file, { imageOrientation: "from-image" });
    if (
      !image.width ||
      !image.height ||
      image.width > 20_000 ||
      image.height > 20_000 ||
      image.width * image.height > 64_000_000
    )
      throw Error(
        "This image is too large to process. Choose a smaller photo.",
      );
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 256;
    const context = canvas.getContext("2d", { alpha: false });
    if (!context)
      throw Error("Photo processing is unavailable in this browser.");
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, 256, 256);
    const side = Math.min(image.width, image.height);
    context.drawImage(
      image,
      (image.width - side) / 2,
      (image.height - side) / 2,
      side,
      side,
      0,
      0,
      256,
      256,
    );
    for (const quality of [0.86, 0.75, 0.6, 0.45, 0.3]) {
      const result = canvas.toDataURL("image/jpeg", quality);
      if (profilePhoto(result)) return result;
    }
    throw Error(
      "This photo could not be compressed enough. Choose another image.",
    );
  } catch (error) {
    if (error instanceof DOMException)
      throw Error(
        "This file could not be read as a photo. Choose another image.",
      );
    throw error;
  } finally {
    image?.close();
  }
}

/**
 * Builds the account photo editor without exposing arbitrary user HTML.
 * @param {unknown} photo Stored JPEG photo.
 * @param {string} initialsLabel Initials used when no photo is saved.
 * @returns {string} Accessible account photo controls.
 */
export function profilePhotoEditor(photo,initialsLabel="YO") {
  const safe = profilePhoto(photo);
  const label=String(initialsLabel).slice(0,4).replace(/[&<>"']/g,character=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[character]);
  return `<section class="profile-photo-settings" aria-label="Profile photo"><span class="avatar mine profile-photo-preview">${safe ? `<img src="${safe}" alt="Your profile photo">` : label}</span><div><strong>Profile photo</strong><p>Shown in chats and on your profile.</p><div class="profile-photo-actions"><label class="button secondary photo-upload">${safe ? "Change photo" : "Add photo"}<input id="profile-photo-file" type="file" accept="image/jpeg,image/png,image/webp"></label>${safe ? '<button class="button secondary" data-action="recrop-profile-photo">Adjust crop</button><button class="text-link" data-action="remove-profile-photo">Remove</button>' : ""}</div><small>JPEG, PNG or WebP · Up to 8 MB</small><p id="profile-photo-status" role="status" aria-live="polite"></p></div></section>`;
}
