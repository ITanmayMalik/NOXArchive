import { useNavigate } from "react-router-dom";
import { webVaultAccess } from "../../../../dist/features/vault/vault-access.js";
import { Icon } from "../../components/project/legacy.jsx";

/** Legacy vault gate. The encrypted vault itself still runs in the legacy workspace; this view shows the same gate and requirements. */
export default function Vault() {
  const access = webVaultAccess(), navigate = useNavigate();
  return (
    <section className="vault-gate"><div className="vault-gate-heading"><span className="vault-hero-symbol"><Icon name="lock" /></span><div><span className="vault-gate-eyebrow">PRIVATE BY DESIGN</span><h2>Project vault</h2></div></div>
      <p>Encrypted keys, shared securely with your team.</p>
      <div className="vault-gate-requirements"><span><Icon name="check" /> Paid account</span><span><Icon name="lock" /> Authenticator 2FA</span></div>
      <div className="vault-gate-actions"><button className="button primary" onClick={() => navigate("/plans")}>{access.allowed ? "Open vault" : "Sign in / verify account"}</button><button className="button secondary" onClick={() => navigate("/plans")}>View plans</button></div>
      <details className="vault-gate-help"><summary>What do I need?</summary><p>Premium, Business or Unlimited Solo, plus account 2FA. Set up your authenticator in Android. Setup, sharing and new devices require verification.</p></details></section>
  );
}
