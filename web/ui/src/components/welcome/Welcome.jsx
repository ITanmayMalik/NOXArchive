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

/** Splash screen, the guest "saved only here" notice and the one-time plan choice. */
export default function Welcome() {
  const navigate = useNavigate();
  const [splash, setSplash] = useState(false), [popup, setPopup] = useState(null);
  const afterSplash = useRef(null);

  useEffect(() => {
    const open = (next) => { afterSplash.current = next; setSplash(true); };
    const signedIn = () => {
      const isNew = flag.get(NEW, localStorage) && !flag.get(PLAN_ASKED, localStorage);
      if (flag.get("nox.splashed") && !isNew) return;
      flag.set("nox.splashed");
      open(isNew ? "plan" : null);
    };
    // Remember that this visit is creating an account (survives the email verification step).
    const creating = (e) => {
      if (e.target.closest?.('[data-auth-mode="signup"]') && (e.type === "submit" || e.target.closest('[data-cloud-action="google"]'))) flag.set(NEW, "1", localStorage);
    };
    addEventListener("nox-signed-in", signedIn);
    document.addEventListener("submit", creating, true);
    document.addEventListener("click", creating, true);
    // Preview without a server: add ?preview=welcome to the address.
    if (location.href.includes("preview=welcome")) open("plan");

    let before = count(), timer;
    const stop = subscribe(() => {
      const now = count(), grew = now > before; before = now;
      if (!grew || audience() !== "guest" || flag.get("nox.guestWarned")) return;
      flag.set("nox.guestWarned");
      timer = setTimeout(() => setPopup("guest"), 500);
    });
    return () => { removeEventListener("nox-signed-in", signedIn); document.removeEventListener("submit", creating, true); document.removeEventListener("click", creating, true); stop(); clearTimeout(timer); };
  }, []);

  useEffect(() => {
    if (!splash) return;
    const t = setTimeout(endSplash, matchMedia("(prefers-reduced-motion: reduce)").matches ? 300 : 2200);
    return () => clearTimeout(t);
  }, [splash]); // eslint-disable-line react-hooks/exhaustive-deps
  function endSplash() { setSplash(false); if (afterSplash.current) setPopup(afterSplash.current); afterSplash.current = null; }

  const closePlan = () => { flag.set(PLAN_ASKED, "1", localStorage); flag.drop(NEW); setPopup(null); };
  const go = (path, close) => { close(); navigate(path); };

  return (
    <>
      {splash && createPortal(
        <div className="nox-splash" onClick={endSplash} role="status" aria-label="Opening NOX Archive">
          <img src="./brand/nox-archive-lockup-sage.svg" alt="" />
          <p>A clear place for the work ahead.</p>
          <span aria-hidden="true"><i /></span>
        </div>, document.body)}
      {popup === "guest" && (
        <Popup title="You're not signed in" onClose={() => setPopup(null)}>
          <p>This is saved <strong>only in this browser</strong>. If you clear your browser or switch devices, it's gone.</p>
          <p>A free account keeps it backed up, syncs it with the Android app and gives you 3 projects instead of 1.</p>
          <button type="button" className="button primary" onClick={() => go("/signup", () => setPopup(null))}>Create a free account</button>
          <button type="button" className="button secondary" onClick={() => setPopup(null)}>Keep working locally</button>
        </Popup>)}
      {popup === "plan" && (
        <Popup title="Pick how you want to start" onClose={closePlan}>
          <div className="nox-plans">
            <section><h3>Free</h3><strong>$0</strong><ul><li>3 projects</li><li>10 people</li><li>Sync with Android</li></ul>
              <button type="button" className="button secondary" onClick={closePlan}>Continue on Free</button></section>
            <section className="best"><h3>Premium</h3><strong>$9.99<small> / month</small></strong><ul><li>10 projects, 25 people</li><li>Encrypted vault</li><li>Chats, messages and invitations</li><li>4× bigger documents</li></ul>
              <button type="button" className="button primary" onClick={() => go("/plans", closePlan)}>See Premium</button></section>
          </div>
          <p className="nox-fine">Nothing is charged here. You can change your plan any time.</p>
        </Popup>)}
    </>
  );
}
