// The React app's addresses are plain paths, changed without reloading the page.
import { address } from "../../../dist/features/address.js";

const canonical = (path) => path.replace(/^\/home\/?(?=[?#]|$)/, "/");
export function go(path) {
  path = canonical(path);
  history.pushState(null, "", path);
  dispatchEvent(new PopStateEvent("popstate"));
}
address.href = canonical;
address.go = go;
address.current = () => location.pathname;

// Ordinary <a href="/page"> links, including ones built as HTML text, open in place.
// Listening on window lets a component's own click handler go first and cancel.
const FILES = /^\/(overview|for-developers|for-small-teams|for-growing-businesses|for-individuals|features\/api-key-vault|features\/google-drive)(?:\/|$)|\/(api|assets|brand|downloads|fonts|legal)\/|\.[a-z0-9]+$/i;
addEventListener("click", (e) => {
  const link = e.target.closest?.("a[href^='/']");
  if (!link || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  if (link.target || link.hasAttribute("download")) return;
  const url = new URL(link.href);
  if (url.origin !== location.origin || FILES.test(url.pathname)) return;
  e.preventDefault();
  go(url.pathname + url.search);
});
