const removed = new Set(["projects", "notes", "tasks", "sprints"]);
/** Compares JSON values independently of object key order. @param {unknown} a First value. @param {unknown} b Second value. @returns {boolean} Equality. */
export function sameData(a, b) {
  if (a === b) return true;
  if (
    !a ||
    !b ||
    typeof a !== "object" ||
    typeof b !== "object" ||
    Array.isArray(a) !== Array.isArray(b)
  )
    return false;
  const keys = Object.keys(a);
  return (
    keys.length === Object.keys(b).length &&
    keys.every((key) => Object.hasOwn(b, key) && sameData(a[key], b[key]))
  );
}
/** Indexes only well-formed stable-ID arrays. @param {Array} values Records. @returns {Map|null} Index. */
function identified(values) {
  const map = new Map();
  for (const value of values) {
    if (
      !value ||
      typeof value !== "object" ||
      typeof value.id !== "string" ||
      !value.id ||
      map.has(value.id)
    )
      return null;
    map.set(value.id, value);
  }
  return map;
}
/** Matches Android's field-wise three-way merge and deletion precedence. @param {object|null} base Last server document. @param {object} local Saved local edits. @param {object} remote Current server. @returns {object} Merged document and conflict count. */
export function mergeWorkspace(base, local, remote) {
  let conflicts = 0;
  /** Merges one value, treating vault ciphertext as opaque. @param {unknown} old Ancestor. @param {unknown} own Local. @param {unknown} other Remote. @param {boolean} keepDeletion Removal wins. @returns {unknown} Merged value. */
  function merge(old, own, other, keepDeletion = false) {
    if (sameData(own, other) || sameData(old, other))
      return structuredClone(own);
    if (sameData(old, own)) return structuredClone(other);
    if (
      keepDeletion &&
      old !== undefined &&
      (own === undefined || other === undefined)
    ) {
      conflicts++;
      return undefined;
    }
    if (
      own &&
      other &&
      typeof own === "object" &&
      typeof other === "object" &&
      !Array.isArray(own) &&
      !Array.isArray(other) &&
      (old === undefined ||
        old === null ||
        (!Array.isArray(old) && typeof old === "object"))
    ) {
      const result = {};
      for (const key of new Set([...Object.keys(other), ...Object.keys(own)])) {
        const value = merge(old?.[key], own[key], other[key], removed.has(key));
        if (value !== undefined)
          Object.defineProperty(result, key, {
            value,
            enumerable: true,
            writable: true,
            configurable: true,
          });
      }
      return result;
    }
    if (
      Array.isArray(own) &&
      Array.isArray(other) &&
      (old === undefined || old === null || Array.isArray(old))
    ) {
      const prior = old == null ? new Map() : identified(old),
        left = identified(own),
        right = identified(other);
      if (prior && left && right) {
        const result = [];
        for (const key of new Set([...right.keys(), ...left.keys()])) {
          const value = merge(
            prior.get(key),
            left.get(key),
            right.get(key),
            keepDeletion,
          );
          if (value !== undefined) result.push(value);
        }
        return result;
      }
    }
    conflicts++;
    return structuredClone(own);
  }
  const document = merge(
    base || { projects: [], displayName: "" },
    local,
    remote,
  );
  for (const project of document.projects) {
    const sprints = new Set((project.sprints || []).map((item) => item.id)),
      used = new Set();
    let next = Math.max(
      0,
      ...(project.tasks || []).map(
        (task, index) => Number(task.issueNumber) || index + 1,
      ),
    );
    for (const [index, task] of (project.tasks || []).entries()) {
      const number = Number(task.issueNumber) || index + 1;
      if (used.has(number)) task.issueNumber = ++next;
      used.add(task.issueNumber || number);
      if (task.sprint && !sprints.has(task.sprint)) task.sprint = "";
    }
    for (const note of project.notes || [])
      for (const comment of note.comments || []) {
        const quote = comment.quote,
          start = comment.start;
        if (!quote || start < 0 || note.body?.startsWith(quote, start))
          continue;
        const match = String(note.body || "").indexOf(quote);
        comment.start =
          match >= 0 && note.body.indexOf(quote, match + 1) < 0 ? match : -1;
      }
  }
  return { document, conflicts };
}
