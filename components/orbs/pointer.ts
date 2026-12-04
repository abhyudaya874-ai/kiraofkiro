/** One pointer listener for every pair of eyes on the page, however many there are. */
export const pointer = { x: 0, y: 0, at: -Infinity };
const subs = new Set<() => void>();

function onMove(e: PointerEvent) {
  pointer.x = e.clientX;
  pointer.y = e.clientY;
  pointer.at = performance.now();
  subs.forEach((f) => f());
}

/** Calls `f` on every pointer move until the returned function is called. */
export function subscribePointer(f: () => void): () => void {
  if (subs.size === 0) window.addEventListener("pointermove", onMove, { passive: true });
  subs.add(f);
  return () => {
    subs.delete(f);
    if (subs.size === 0) window.removeEventListener("pointermove", onMove);
  };
}

/** How long after the last move the pointer still steers the eyes; then they look around by themselves. */
export const POINTER_IDLE_MS = 3000;
