const DB_NAME = "nox-profile-photo-sources";
const STORE = "sources";

function openDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") { reject(Error("IndexedDB unavailable")); return; }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || Error("Failed to open photo store"));
  });
}

/** Saves the uncropped original photo file and last crop coordinates per workspace key. */
export async function saveOriginalPhoto(key, file, crop) {
  try {
    if (!key || !file) return;
    const db = await openDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).put({ blob: file, name: file.name || "Profile photo", type: file.type || "image/jpeg", crop: crop || null, updatedAt: Date.now() }, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch { /* Private browsing / test env fallback */ }
}

/** Loads the uncropped original photo file and previous crop coordinates for `key`. */
export async function loadOriginalPhoto(key) {
  try {
    if (!key) return null;
    const db = await openDb();
    const record = await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, "readonly");
      const req = tx.objectStore(STORE).get(key);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return record?.blob ? record : null;
  } catch {
    return null;
  }
}

/** Deletes the cached original photo when the user removes their profile photo. */
export async function deleteOriginalPhoto(key) {
  try {
    if (!key) return;
    const db = await openDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch { /* ignore */ }
}
