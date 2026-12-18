import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { getWorkspace, subscribe } from "../../core/workspace.js";
import { audience } from "./plan.js";

const flag = {
  get: (k, s = sessionStorage) => { try { return s.getItem(k); } catch { return null; } },
  set: (k, v = "1", s = sessionStorage) => { try { s.setItem(k, v); } catch {} },
  drop: (k, s = localStorage) => { try { s.removeItem(k); } catch {} },
};
const NEW = "nox.newAccount", PLAN_ASKED = "nox.planAsked";
const count = () => { const w = getWorkspace(); return w.projects.length + w.tasks.length + w.notes.length; };

/** A small dialog of its own, so it never clashes with the shared #modal. */
function Popup({ title, onClose, children }) {
  const ref = useRef(null);
  useEffect(() => { const d = ref.current; if (!d.open) d.showModal(); return () => d.close(); }, []);
  return createPortal(
    <dialog ref={ref} className="nox-popup" aria-label={title} onClose={onClose}>
      <h2>{title}</h2>{children}
    </dialog>, document.body);
}

/** Post-splash new-account plan prompt and guest "saved only here" notice (opening splash runs in index.html before first paint). */
export default function Welcome() {
  const navigate = useNavigate();
  const [popup, setPopup] = useState(null);
  const afterSplash = useRef(null);

  useEffect(() => {
    const show = (next) => {
      if (document.documentElement.dataset.splash === "on") {
        afterSplash.current = next;
      } else if (next) {
        setPopup(next);
      }
    };
    const splashDone = () => {
      const next = afterSplash.current;
      afterSplash.current = null;
      if (next) setPopup(next);
    };
    const signedIn = () => {
      const isNew = flag.get(NEW, localStorage) && !flag.get(PLAN_ASKED, localStorage);
      if (isNew) show("plan");
    };
    // Remember that this visit is creating an account (survives the email verification step).
    const creating = (e) => {
      if (e.target.closest?.('[data-auth-mode="signup"]') && (e.type === "submit" || e.target.closest('[data-cloud-action="google"]'))) flag.set(NEW, "1", localStorage);
    };
    addEventListener("nox-splash-done", splashDone);
    addEventListener("nox-signed-in", signedIn);
    document.addEventListener("submit", creating, true);
    document.addEventListener("click", creating, true);
    if (location.href.includes("preview=welcome")) show("plan");

    let before = count(), timer;
    const stop = subscribe(() => {
      const now = count(), grew = now > before; before = now;
      if (!grew || audience() !== "guest" || flag.get("nox.guestWarned")) return;
      flag.set("nox.guestWarned");
      timer = setTimeout(() => setPopup("guest"), 500);
    });
    return () => { removeEventListener("nox-splash-done", splashDone); removeEventListener("nox-signed-in", signedIn); document.removeEventListener("submit", creating, true); document.removeEventListener("click", creating, true); stop(); clearTimeout(timer); };
  }, []);

  const closePlan = () => { flag.set(PLAN_ASKED, "1", localStorage); flag.drop(NEW); setPopup(null); };
  const go = (path, close) => { close(); navigate(path); };

  return (
    <>
      {popup === "guest" && (
        <Popup title="You're not signed in" onClose={() => setPopup(null)}>
          <p>This is saved <strong>only in this browser</strong>. If you clear your browser or switch devices, it's gone.</p>
          <p>A free account backs up up to 5 projects with 200 MB pooled storage, syncs with Android, and adds project chats and invitations.</p>
          <button type="button" className="button primary" onClick={() => go("/signup", () => setPopup(null))}>Create a free account</button>
          <button type="button" className="button secondary" onClick={() => setPopup(null)}>Keep working locally</button>
        </Popup>)}
      {popup === "plan" && (
        <Popup title="Pick how you want to start" onClose={closePlan}>
          <div className="nox-plans">
            <section><h3>Free</h3><strong>CA$0</strong><ul><li>5 projects (owned &amp; joined)</li><li>Up to 5 people per project</li><li>Project chats &amp; sync with Android</li></ul>
              <button type="button" className="button secondary" onClick={closePlan}>Continue on Free</button></section>
            <section className="best"><h3>Premium</h3><strong>CA$9.99<small> / month</small></strong><ul><li>Unlimited projects, 15 people each</li><li>Encrypted vault (10 keys/project)</li><li>DMs, group chats &amp; 2 GB pooled storage</li><li>4× bigger documents (4 MB)</li></ul>
              <button type="button" className="button primary" onClick={() => go("/plans", closePlan)}>See Premium</button></section>
          </div>
          <p className="nox-fine">Nothing is charged here. You can review or change your plan any time.</p>
        </Popup>)}
    </>
  );
}
