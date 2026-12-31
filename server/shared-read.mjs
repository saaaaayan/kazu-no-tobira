// A heavy read asked again while it is still running gets the same answer, so that repeated
// openings of a page do not pile up on a small database. Nothing is kept after it ends.
export function sharedRead(run) {
  let running;
  return () => running ??= run().finally(() => { running = undefined; });
}
