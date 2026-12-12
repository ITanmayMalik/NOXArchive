/** Watches stable document-ID pages within the deployed per-query limits, rebuilding downstream cursors on edits. @param {object} sdk Firestore operations. @param {object} source Query or collection. @param {number} size Allowed page size. @param {Function} next Complete records. @param {Function} error Failure. @returns {Function} Unsubscribe every page. */
export function watchPages(sdk, source, size, next, error) {
  let closed = false;
  const pages = [],
    offs = [];
  /** Replaces one downstream cursor and invalidates stale callbacks. @param {number} index Page offset. @param {object|null} after Last document. */
  function watch(index, after = null) {
    for (let offset = index; offset < offs.length; offset++) offs[offset]?.();
    offs.length = index;
    pages.length = index;
    let active = true;
    const query = after
        ? sdk.query(source, sdk.startAfter(after), sdk.limit(size))
        : sdk.query(source, sdk.limit(size)),
      off = sdk.onSnapshot(
        query,
        (snapshot) => {
          if (closed || !active) return;
          pages[index] = snapshot.docs;
          for (let offset = index + 1; offset < offs.length; offset++)
            offs[offset]?.();
          offs.length = index + 1;
          pages.length = index + 1;
          if (snapshot.docs.length === size)
            watch(index + 1, snapshot.docs.at(-1));
          else next(pages.flat());
        },
        (failure) => {
          if (!closed && active) error(failure);
        },
      );
    offs[index] = () => {
      active = false;
      off();
    };
  }
  watch(0);
  return () => {
    closed = true;
    offs.forEach((off) => off());
  };
}
