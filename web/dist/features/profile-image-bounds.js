export const PROFILE_SOURCE_PIXEL_LIMIT = 32_000_000;
export const PROFILE_SOURCE_DIMENSION_LIMIT = 20_000;

/**
 * Reads bounded image-header dimensions before allocating a decoded bitmap.
 * This is a preflight only; the browser decoder still verifies the complete image.
 * @param {Uint8Array} bytes At most eight MiB of JPEG, PNG or WebP data.
 * @returns {{width:number,height:number}} Checked source dimensions.
 */
export function profileImageBounds(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let width = 0, height = 0;
  if (bytes.length >= 24 && [137,80,78,71,13,10,26,10].every((value, index) => bytes[index] === value) && String.fromCharCode(...bytes.subarray(12,16)) === "IHDR") {
    width = view.getUint32(16); height = view.getUint32(20);
  } else if (bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    let position = 2;
    while (position + 3 < bytes.length) {
      if (bytes[position++] !== 0xff) break;
      while (bytes[position] === 0xff) position++;
      const marker = bytes[position++];
      if (marker === 0xd9 || marker === 0xda) break;
      if (marker === 1 || marker >= 0xd0 && marker <= 0xd7) continue;
      if (position + 2 > bytes.length) break;
      const length = view.getUint16(position);
      if (length < 2 || position + length > bytes.length) break;
      if ([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf].includes(marker) && length >= 8) {
        height = view.getUint16(position + 3); width = view.getUint16(position + 5); break;
      }
      position += length;
    }
  } else if (bytes.length >= 20 && String.fromCharCode(...bytes.subarray(0,4)) === "RIFF" && String.fromCharCode(...bytes.subarray(8,12)) === "WEBP") {
    let position = 12;
    while (position + 8 <= bytes.length) {
      const chunk = String.fromCharCode(...bytes.subarray(position, position + 4)), size = view.getUint32(position + 4, true), start = position + 8;
      if (start + size > bytes.length) break;
      if (chunk === "VP8X" && size >= 10) {
        width = 1 + bytes[start + 4] + (bytes[start + 5] << 8) + (bytes[start + 6] << 16);
        height = 1 + bytes[start + 7] + (bytes[start + 8] << 8) + (bytes[start + 9] << 16); break;
      }
      if (chunk === "VP8L" && size >= 5 && bytes[start] === 0x2f) {
        const bits = view.getUint32(start + 1, true); width = 1 + (bits & 0x3fff); height = 1 + (bits >>> 14 & 0x3fff); break;
      }
      if (chunk === "VP8 " && size >= 10 && bytes[start + 3] === 0x9d && bytes[start + 4] === 1 && bytes[start + 5] === 0x2a) {
        width = view.getUint16(start + 6, true) & 0x3fff; height = view.getUint16(start + 8, true) & 0x3fff; break;
      }
      position = start + size + (size & 1);
    }
  }
  if (!width || !height) throw Error("This file is not a readable JPEG, PNG or WebP image. Choose another photo.");
  if (width > PROFILE_SOURCE_DIMENSION_LIMIT || height > PROFILE_SOURCE_DIMENSION_LIMIT || width * height > PROFILE_SOURCE_PIXEL_LIMIT) throw Error("This photo is too large to crop safely. Choose an image under 32 megapixels and 20,000 pixels per side.");
  return { width, height };
}
