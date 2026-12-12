import test from "node:test";
import assert from "node:assert/strict";
import { cropRectangle, cropPosition, cropZoomPosition } from "../dist/features/profile-crop-math.js";
import { profileImageBounds } from "../dist/features/profile-image-bounds.js";

test("crop rectangle centers a square and remains inside portrait and landscape images", () => {
  assert.deepEqual(cropRectangle(600, 400), { x: 100, y: 0, width: 400, height: 400 });
  assert.deepEqual(cropRectangle(400, 600), { x: 0, y: 100, width: 400, height: 400 });
  for (const [width, height] of [[2000, 200], [200, 2000], [500, 500]]) for (const zoom of [1, 2, 4, 999]) for (const x of [-999, -100, 0, 100, 999]) for (const y of [-100, 0, 100]) {
    const crop = cropRectangle(width, height, zoom, x, y);
    assert.ok(crop.x >= 0 && crop.y >= 0 && crop.x + crop.width <= width + 1e-8 && crop.y + crop.height <= height + 1e-8);
  }
});
test("drag positions and zoom preserve the selected center when it fits", () => {
  assert.deepEqual(cropPosition(600, 400, 200, 0, 200), { horizontal: -100, vertical: 100 });
  const previous = cropRectangle(600, 400, 1, 0, 0);
  const position = cropZoomPosition(600, 400, 1, 3, 0, 0);
  const next = cropRectangle(600, 400, 3, position.horizontal, position.vertical);
  assert.ok(Math.abs(previous.x + previous.width / 2 - next.x - next.width / 2) < 1e-8);
  assert.ok(Math.abs(previous.y + previous.height / 2 - next.y - next.height / 2) < 1e-8);
  assert.throws(() => cropRectangle(0, 300), /invalid/);
});
test("image preflight accepts bounded PNG dimensions and rejects pixel bombs before bitmap decode", () => {
  const png = new Uint8Array(24); png.set([137,80,78,71,13,10,26,10], 0); png.set([73,72,68,82], 12);
  const view = new DataView(png.buffer); view.setUint32(16, 600); view.setUint32(20, 400);
  assert.deepEqual(profileImageBounds(png), { width: 600, height: 400 });
  view.setUint32(16, 100_000); assert.throws(() => profileImageBounds(png), /too large/);
  assert.throws(() => profileImageBounds(new Uint8Array([1,2,3])), /not a readable/);
});
test("JPEG preflight locates baseline dimensions without decoding metadata", () => {
  const jpeg = new Uint8Array([0xff,0xd8,0xff,0xe0,0,4,0,0,0xff,0xc0,0,8,8,1,0,2,0,0,0xff,0xd9]);
  assert.deepEqual(profileImageBounds(jpeg), { width: 512, height: 256 });
});
test("WebP preflight reads extended canvas dimensions and rejects oversized advertised canvases", () => {
  const bytes = new Uint8Array(30), view = new DataView(bytes.buffer);
  bytes.set([82,73,70,70], 0); view.setUint32(4, 22, true); bytes.set([87,69,66,80,86,80,56,88], 8); view.setUint32(16, 10, true);
  bytes[24] = 87; bytes[25] = 2; bytes[27] = 143; bytes[28] = 1;
  assert.deepEqual(profileImageBounds(bytes), { width: 600, height: 400 });
  bytes[26] = 1; assert.throws(() => profileImageBounds(bytes), /too large/);
});
