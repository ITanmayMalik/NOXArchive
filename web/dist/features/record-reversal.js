/** Builds a targeted reversal that preserves unrelated records and later field edits. @param {object} before Original named record collections. @param {object} after Successfully saved collections. @returns {Function} Applies the reversal to the current workspace. */
export function recordReversal(before, after) {
  const changes = Object.keys(before).flatMap(collection => {
    const oldRecords = new Map(before[collection].map(record => [record.id, record]));
    const newRecords = new Map(after[collection].map(record => [record.id, record]));
    return [...new Set([...oldRecords.keys(), ...newRecords.keys()])].flatMap(id => {
      const old = oldRecords.get(id), next = newRecords.get(id);
      if (JSON.stringify(old) === JSON.stringify(next)) return [];
      return [{ collection, id, old: structuredClone(old), next: structuredClone(next), index: before[collection].findIndex(record => record.id === id) }];
    });
  });
  return state => {
    for (const { collection, id, old, next, index } of changes) {
      const records = state[collection] ||= [], current = records.find(record => record.id === id);
      if (!old) { if (JSON.stringify(current) === JSON.stringify(next)) state[collection] = records.filter(record => record.id !== id); }
      else if (!next) { if (!current) records.splice(Math.min(index, records.length), 0, structuredClone(old)); }
      else if (current) for (const field of new Set([...Object.keys(old), ...Object.keys(next)])) {
        if (JSON.stringify(old[field]) === JSON.stringify(next[field]) || JSON.stringify(current[field]) !== JSON.stringify(next[field])) continue;
        if (Object.hasOwn(old, field)) current[field] = structuredClone(old[field]); else delete current[field];
      }
    }
  };
}
