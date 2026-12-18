import { profilePhoto, profilePhotoEditor } from "../../../dist/features/profile.js";
import { cropProfilePhotoWithState } from "../../../dist/features/profile-crop.js";
import { workspaceStorageKey } from "../../../dist/features/cloud/account-session.js";
import { loadOriginalPhoto, saveOriginalPhoto, deleteOriginalPhoto } from "./profile-photo-source.js";
import { getWorkspace, update } from "./workspace.js";

/**
 * Wires the Settings photo controls: add, adjust crop and remove. Guests keep the photo in this browser; a signed-in
 * account uploads it after the save. Full uncropped originals are retained locally in IndexedDB for re-cropping.
 * @param {(message:string)=>void} notice Shows a toast.
 * @returns {()=>void} Stops listening.
 */
export function bindProfilePhoto(notice) {
  let request = 0;
  const initials = () => String(getWorkspace().profile?.displayName || "You").split(" ").filter(Boolean).map((p) => p[0]).slice(0, 2).join("").toUpperCase();
  const show = (modal) => { const el = modal?.querySelector(".profile-photo-settings"); if (el) el.outerHTML = profilePhotoEditor(getWorkspace().profilePhoto, initials()); };
  const keep = (value) => update((draft) => { draft.profilePhoto = value; });
  const choose = async (file, field, initialCrop = null, storeSource = true, note = "") => {
    const mine = ++request, modal = field?.closest("dialog") || document.getElementById("modal");
    const status = () => modal?.querySelector("#profile-photo-status");
    if (status()) status().textContent = "Preparing your photo…";
    try {
      const cropped = await cropProfilePhotoWithState(file, { initialCrop, note });
      if (mine !== request) return;
      if (!cropped) { if (status()) status().textContent = "Photo unchanged."; return; }
      if (storeSource) await saveOriginalPhoto(workspaceStorageKey(), file, cropped.crop);
      keep(cropped.dataUrl); show(modal); notice("Profile photo saved.");
    } catch (error) { if (status()) status().textContent = error.message; }
    finally { if (field?.isConnected) field.value = ""; }
  };
  const recrop = async (field) => {
    const key = workspaceStorageKey();
    const stored = await loadOriginalPhoto(key);
    if (stored?.blob) {
      const file = new File([stored.blob], stored.name || "Profile photo.jpg", { type: stored.type || stored.blob.type || "image/jpeg" });
      return choose(file, field, stored.crop, true);
    }
    const photo = profilePhoto(getWorkspace().profilePhoto);
    if (!photo) return;
    const bytes = Uint8Array.from(atob(photo.split(",")[1]), (c) => c.charCodeAt(0));
    return choose(new File([bytes], "Current profile photo.jpg", { type: "image/jpeg" }), field, null, false, "The original is not saved on this device. Use Change photo to pick it again.");
  };
  const change = (e) => { if (e.target.id === "profile-photo-file" && e.target.files?.[0]) void choose(e.target.files[0], e.target, null, true); };
  const click = (e) => {
    const action = e.target.closest?.("[data-action]")?.dataset.action;
    if (action === "remove-profile-photo") {
      request++; keep(null); void deleteOriginalPhoto(workspaceStorageKey());
      show(e.target.closest("dialog")); notice("Profile photo removed.");
    } else if (action === "recrop-profile-photo") {
      void recrop(e.target.closest("dialog")?.querySelector("#profile-photo-file"));
    }
  };
  document.addEventListener("change", change); document.addEventListener("click", click);
  return () => { document.removeEventListener("change", change); document.removeEventListener("click", click); };
}
