import { Icon as Glyph } from "../components/shell/ShellParts.jsx";
import { useEffect } from "react";
import { createPortal } from "react-dom";
import { useNavigate, useLocation } from "react-router-dom";
import { authScreen } from "../../../dist/features/auth/auth-markup.js";
import "../../../dist/features/auth/auth-enhance.js";

/** Sign in and create account as pages of their own (#/login, #/signup). The account connection
 *  handles the form and buttons through its document listeners; this only places the screen. */
export default function Auth() {
  const navigate = useNavigate();
  const mode = useLocation().pathname === "/signup" ? "signup" : "login";
  useEffect(() => { document.title = `${mode === "signup" ? "Create account" : "Sign in"} · NOX Archive`; return () => { document.title = "NOX Archive"; }; }, [mode]);
  useEffect(() => {
    const done = () => navigate("/", { replace: true });
    addEventListener("nox-signed-in", done);
    return () => removeEventListener("nox-signed-in", done);
  }, [navigate]);
  const click = (e) => { if (e.target.closest("[data-auth-close]")) navigate("/"); };
  return createPortal(
    <main className="auth-page" onClick={click}>
      <button type="button" className="auth-page-close" data-auth-close aria-label="Back to the workspace"><Glyph name="close" /></button>
      {/* Static, trusted markup: nothing typed by anyone is interpolated into it. */}
      <div key={mode} dangerouslySetInnerHTML={{ __html: authScreen(mode) }} />
    </main>,
    document.body,
  );
}
