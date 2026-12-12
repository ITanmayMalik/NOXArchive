/** Shares one creation promise so a pending local link cannot authorize a premature first send. @returns {Function} Awaitable keyed initialization. */
export function createSpaceBarrier() {
  const pending = new Map();
  return async (key, initialize) => {
    if (pending.has(key)) return pending.get(key);
    const operation = Promise.resolve().then(initialize);
    pending.set(key, operation);
    try {
      return await operation;
    } finally {
      if (pending.get(key) === operation) pending.delete(key);
    }
  };
}
