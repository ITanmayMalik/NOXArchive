// The app's addresses are plain paths. Links and older code that still write "#/page" are rewritten here.
import { hashRoute } from "../../../dist/features/route-path.js";

function clean() {
  const path = hashRoute(location.hash);
  if (!path) return false;
  history.replaceState(history.state, "", path);
  return true;
}
clean();
addEventListener("hashchange", () => { if (clean()) dispatchEvent(new PopStateEvent("popstate", { state: history.state })); });
