/**
 * How the code shared by both web apps reads and changes the page address.
 * The defaults suit the older hash-addressed app; the React app swaps in plain paths.
 */
export const address = {
  /** @param {string} path A page path such as "/project/p1". @returns {string} The link for it. */
  href: (path) => `#${path.slice(1)}`,
  /** Opens a page. */
  go: (path) => { location.hash = path.slice(1); },
  /** @returns {string} The open page, starting with "/". */
  current: () => `/${location.hash.replace(/^#\/?/, "")}`,
};
