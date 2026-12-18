import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createWebVault } from "../../../../dist/features/vault/vault-controller.js";
import { renderWebVault } from "../../../../dist/features/vault/vault-view.js";
import { vaultState } from "../../../../dist/features/vault/vault-state.js";
import { webVaultAccess } from "../../../../dist/features/vault/vault-access.js";
import { rememberedAccount, rememberedSignIn, signedInAccount } from "../../../../dist/features/cloud/account-session.js";
import { getWorkspace, touch, useWorkspace } from "../../core/workspace.js";
import { openDialog, toast } from "../../core/legacy-host.js";
import { Icon } from "../../components/project/legacy.jsx";
import { useProjectContext } from "./context.js";

/** The project's encrypted vault, or exactly which requirement is still missing. */
export default function Vault() {
  const { project } = useProjectContext();
  const vaultEnvelope = useWorkspace((s) => s.projects.find((p) => p.id === project.id)?.vault || "");
  const [, setTick] = useState(0), vault = useRef(null);
  const repaint = () => setTick((n) => n + 1);
  const access = webVaultAccess(), account = signedInAccount(), cachedAccount = !account ? rememberedAccount() : null;

  useEffect(() => {
    vault.current = createWebVault({ getState: getWorkspace, save: () => touch(), onChange: repaint, openDialog, onNotice: toast });
    // Sign-in, the plan and two-factor state all change outside React.
    const timer = setInterval(repaint, 1000);
    return () => { clearInterval(timer); vault.current.cleanup(); vault.current = null; };
  }, []);
  useEffect(() => { vault.current?.prepareRoute("project", project.id, "vault"); });
  useEffect(() => { void vault.current?.syncRemote?.(); }, [vaultEnvelope, project.id]);

  const open = access.allowed || (access.entitled && vaultState(project.id).unlocked);
  const html = open ? renderWebVault(getWorkspace(), project.id) : "";
  // A new object every second would redraw the vault and wipe the search, the Dev/Prod choice and any open menu.
  const markup = useMemo(() => ({ __html: html }), [html]);
  useLayoutEffect(() => { if (html) vault.current?.paint(); }, [html]);

  if (open) return <div dangerouslySetInnerHTML={markup} />;
  if (cachedAccount) {
    return (
      <section className="vault-gate">
        <div className="vault-gate-heading"><span className="vault-hero-symbol"><Icon name="lock" /></span><div><span className="vault-gate-eyebrow">PRIVATE BY DESIGN</span><h2>Project vault</h2></div></div>
        <p>Connecting to your account vault…</p>
      </section>
    );
  }

  const paid = access.plan !== "free" && access.plan !== "guest";
  const need = [[!!account, "Signed in"], [paid, "Premium, Business or Unlimited Solo"], [access.accountMfa, "Two-factor authentication enabled"]];
  return (
    <section className="vault-gate"><div className="vault-gate-heading"><span className="vault-hero-symbol"><Icon name="lock" /></span><div><span className="vault-gate-eyebrow">PRIVATE BY DESIGN</span><h2>Project vault</h2></div></div>
      <p>Encrypted keys, shared securely with your team.</p>
      <div className="vault-gate-requirements">{need.map(([done, label]) => <span key={label}><Icon name={done ? "check" : "lock"} /> {label}{done ? "" : " (needed)"}</span>)}</div>
      <div className="vault-gate-actions">
        {!account ? <button type="button" className="button primary" data-cloud-action="login">{rememberedSignIn() ? "Signing in..." : "Sign in"}</button>
          : !paid ? <button type="button" className="button primary" data-action="view-plans">View plans</button>
          : <button type="button" className="button primary" data-cloud-action="two-factor">Set up two-factor</button>}
      </div>
      <details className="vault-gate-help"><summary>How do I turn on two-factor?</summary><p>Press the two-factor button, scan the code with any authenticator app and type the 6 digits it shows. The Android app uses the same authenticator.</p></details></section>
  );
}
