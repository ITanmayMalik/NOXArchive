/** Treats the sign-in screen as its own page: it gets a #signin address, Back closes it, and opening that address shows it. */
export function bindAuthPage() {
  const modal = document.querySelector("#modal"); if (!modal) return;
  let pushed = false;
  const isAuth = () => !!modal.querySelector("[data-auth-screen]");
  new MutationObserver(() => {
    if (modal.open && isAuth()) { if (!/^#(signin|signup)$/.test(location.hash)) { try { history.pushState({ auth: true }, "", "#signin"); pushed = true; } catch { /* history unavailable */ } } }
    else if (!modal.open && pushed) { pushed = false; if (location.hash === "#signin" || location.hash === "#signup") history.back(); }
  }).observe(modal, { attributes: true, attributeFilter: ["open"] });
  addEventListener("popstate", () => { if (modal.open && isAuth() && !/^#(signin|signup)$/.test(location.hash)) { pushed = false; modal.close(); } });
  if (/^#(signin|signup)$/.test(location.hash)) setTimeout(() => document.querySelector("#account-sync-status[data-phase='guest']")?.click(), 400);
}
