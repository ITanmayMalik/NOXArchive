import test from "node:test";
import assert from "node:assert/strict";
import {
  allowedPhotoFile,
  profilePhoto,
  prepareProfilePhoto,
  profilePhotoEditor,
  PROFILE_INPUT_LIMIT,
  PROFILE_ENCODED_LIMIT,
} from "../dist/features/profile.js";
import { initial, load, save } from "../dist/store.js";

test("profile photos accept only bounded embedded JPEG signatures", () => {
  const photo = "data:image/jpeg;base64,/9j/2Q==";
  assert.equal(profilePhoto(photo), photo);
  for (const invalid of [
    "https://example.com/photo.jpg",
    "javascript:alert(1)",
    "data:image/svg+xml;base64,PHN2Zz4=",
    "data:image/jpeg;base64,not-jpeg",
    photo + '" onerror="bad',
    "data:image/jpeg;base64," + "A".repeat(PROFILE_ENCODED_LIMIT),
  ])
    assert.equal(profilePhoto(invalid), null);
});

test("profile uploads reject unsupported types and over-limit files before decoding", async () => {
  assert(allowedPhotoFile({ type: "image/png", size: PROFILE_INPUT_LIMIT }));
  assert(
    !allowedPhotoFile({ type: "image/png", size: PROFILE_INPUT_LIMIT + 1 }),
  );
  assert(!allowedPhotoFile({ type: "image/svg+xml", size: 20 }));
  assert(!allowedPhotoFile({ type: "image/jpeg", size: 0 }));
  await assert.rejects(
    prepareProfilePhoto({ type: "text/plain", size: 10 }),
    /Choose a JPEG/,
  );
});

test("profile state persists locally and discards remote photo references on reload", () => {
  const values = new Map();
  globalThis.localStorage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
  const state = structuredClone(initial);
  state.profilePhoto = "data:image/jpeg;base64,/9j/2Q==";
  assert(save(state));
  assert.equal(load().profilePhoto, state.profilePhoto);
  state.profilePhoto = "https://example.com/track.jpg";
  save(state);
  assert.equal(load().profilePhoto, null);
  state.profilePhoto = null;
  save(state);
  assert.equal(load().profilePhoto, null);
});

test("settings render accessible photo controls without untrusted image URLs", () => {
  const unsafe = profilePhotoEditor('" onerror="bad');
  assert(!unsafe.includes("onerror"));
  assert(unsafe.includes('type="file"'));
  assert(unsafe.includes('aria-live="polite"'));
  assert(
    profilePhotoEditor("data:image/jpeg;base64,/9j/2Q==").includes(
      "remove-profile-photo",
    ),
  );
});

test("photo conversion crops centrally to 256 pixels, reencodes JPEG and releases its bitmap", async () => {
  const previousDocument = globalThis.document,
    previousBitmap = globalThis.createImageBitmap;
  let closed = false,
    drawArgs,
    filled = false;
  const bitmap = {
    width: 600,
    height: 400,
    close() {
      closed = true;
    },
  };
  const canvas = {
    width: 0,
    height: 0,
    getContext() {
      return {
        fillStyle: null,
        fillRect() {
          filled = true;
        },
        drawImage(...args) {
          drawArgs = args;
        },
      };
    },
    toDataURL(type) {
      assert.equal(type, "image/jpeg");
      return "data:image/jpeg;base64,/9j/2Q==";
    },
  };
  globalThis.createImageBitmap = async () => bitmap;
  globalThis.document = {
    createElement(tag) {
      assert.equal(tag, "canvas");
      return canvas;
    },
  };
  try {
    const result = await prepareProfilePhoto({ type: "image/png", size: 40 });
    assert.equal(result, "data:image/jpeg;base64,/9j/2Q==");
    assert.equal(canvas.width, 256);
    assert.equal(canvas.height, 256);
    assert.deepEqual(drawArgs.slice(1), [100, 0, 400, 400, 0, 0, 256, 256]);
    assert(filled);
    assert(closed);
  } finally {
    globalThis.document = previousDocument;
    globalThis.createImageBitmap = previousBitmap;
  }
});
