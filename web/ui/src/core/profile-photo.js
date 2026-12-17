import { profilePhoto, profilePhotoEditor } from "../../../dist/features/profile.js";
import { cropProfilePhoto } from "../../../dist/features/profile-crop.js";
import { getWorkspace, update } from "./workspace.js";

/**
 * Wires the Settings photo controls: add, adjust crop and remove. Guests keep the photo in this browser; a signed-in
 * account uploads it after the save.
 * @param {(message:string)=>void} notice Shows a toast.
 * @returns {()=>void} Stops listening.
 */
export function bindProfilePhoto(notice) {
  let request = 0;
  const initials = () => String(getWorkspace().profile?.displayName || "You").split(" ").filter(Boolean).map((p) => p[0]).slice(0, 2).join("").toUpperCase();
  const show = (modal) => { const el = modal?.querySelector(".profile-photo-settings"); if (el) el.outerHTML = profilePhotoEditor(getWorkspace().profilePhoto, initials()); };
  const keep = (value) => update((draft) => { draft.profilePhoto = value; });
  const choose = async (file, field) => {
    const mine = ++request, modal = field?.closest("dialog") || document.getElementById("modal");
    const status = () => modal?.querySelector("#profile-photo-status");
    if (status()) status().textContent = "Preparing your photo…";
    try {
      const photo = await cropProfilePhoto(file);
      if (mine !== request) return;
      if (!photo) { if (status()) status().textContent = "Photo unchanged."; return; }
      keep(photo); show(modal); notice("Profile photo saved.");
    } catch (error) { if (status()) status().textContent = error.message; }
    finally { if (field?.isConnected) field.value = ""; }
  };
  const change = (e) => { if (e.target.id === "profile-photo-file" && e.target.files?.[0]) void choose(e.target.files[0], e.target); };
  const click = (e) => {
    const action = e.target.closest?.("[data-action]")?.dataset.action;
    if (action === "remove-profile-photo") { request++; keep(null); show(e.target.closest("dialog")); notice("Profile photo removed."); }
    else if (action === "recrop-profile-photo") {
      const photo = profilePhoto(getWorkspace().profilePhoto); if (!photo) return;
      const bytes = Uint8Array.from(atob(photo.split(",")[1]), (c) => c.charCodeAt(0));
      void choose(new File([bytes], "Current profile photo.jpg", { type: "image/jpeg" }), e.target.closest("dialog")?.querySelector("#profile-photo-file"));
    }
  };
  document.addEventListener("change", change); document.addEventListener("click", click);
  return () => { document.removeEventListener("change", change); document.removeEventListener("click", click); };
}
