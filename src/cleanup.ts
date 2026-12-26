type Restore = () => void;
type Signal = 'SIGINT' | 'SIGTERM';

const SIGNALS: readonly Signal[] = ['SIGINT', 'SIGTERM'];
const active = new Set<Restore>();

function restoreAll(): void {
  for (const restore of [...active]) restore();
}

function onSignal(signal: NodeJS.Signals): void {
  // Count before restoring, because restoring removes our own listeners.
  const hostHandlesIt = process.listenerCount(signal) > 1;
  restoreAll();
  // With no other handler, re-raise so the process still dies from the signal.
  if (!hostHandlesIt) process.kill(process.pid, signal);
}

/** Runs `restore` on exit or signal. Returns a function that unregisters it. */
export function registerCleanup(restore: Restore): () => void {
  if (active.size === 0) {
    process.on('exit', restoreAll);
    for (const s of SIGNALS) process.prependListener(s, onSignal);
  }
  active.add(restore);

  return () => {
    if (!active.delete(restore) || active.size > 0) return;
    process.off('exit', restoreAll);
    for (const s of SIGNALS) process.off(s, onSignal);
  };
}
