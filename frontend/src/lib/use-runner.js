import { useState, useCallback } from 'react';

// Runs an async action and keeps a log of steps plus any error.
export function useRunner(onDone) {
  const [busy, setBusy] = useState(false);
  const [lines, setLines] = useState([]);
  const [error, setError] = useState(null);

  const run = useCallback(async (fn) => {
    setBusy(true); setError(null); setLines([]);
    const log = (text) => setLines((l) => [...l, { text }]);
    try {
      await fn(log);
      onDone?.();
    } catch (e) {
      setError(e.message || String(e));
    } finally {
      setBusy(false);
    }
  }, [onDone]);

  return { busy, lines, error, run };
}
