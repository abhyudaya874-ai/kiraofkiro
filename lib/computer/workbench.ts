import type { CameraClip } from "@/lib/integrations/kbrowser";
import { putBuild } from "./preview";

/**
 * What outlives a conversation's 8-minute idle limit: the files the shinigami built (served at /preview), the token that lets those apps call our
 * AI proxy, the person's camera clip, and keys the person gave. A judge opens a preview link long after the cloud computer has closed, so these
 * cannot live on the session. Memory only, never on disk or in a log; each workbench expires WORKBENCH_TTL_MS after its last use.
 */
export interface UserKey {
  value: string;
  /** The only origin the relay sends this key to. */
  base: string;
  auth: "bearer" | `header:${string}`;
  service: string;
  at: number;
}
export interface Workbench {
  id: string;
  /** Secret the built apps send to /api/ai/<id>/... It is not the session id, which the chat client already knows. */
  token: string;
  build: Record<string, string>;
  camera: (CameraClip & { at: number }) | null;
  keys: Record<string, UserKey>;
  lastUsed: number;
}

export const WORKBENCH_TTL_MS = 6 * 60 * 60_000;
const MAX_WORKBENCHES = 60;

const g = globalThis as unknown as { __spWorkbench?: Map<string, Workbench> };
const benches = (g.__spWorkbench ??= new Map<string, Workbench>());

/** Pure. Drops the expired benches and, past the cap, the least recently used. */
export function sweep(map: Map<string, Workbench>, now: number, max = MAX_WORKBENCHES): void {
  for (const [id, w] of map) if (now - w.lastUsed > WORKBENCH_TTL_MS) map.delete(id);
  const byAge = [...map.values()].sort((a, b) => a.lastUsed - b.lastUsed);
  while (byAge.length > max) map.delete(byAge.shift()!.id);
}

/** The workbench of a conversation, created on first use. */
export function workbench(id: string, now = Date.now()): Workbench {
  sweep(benches, now);
  const w = benches.get(id) ?? { id, token: crypto.randomUUID().replace(/-/g, ""), build: {}, camera: null, keys: {}, lastUsed: now };
  w.lastUsed = now;
  benches.set(id, w);
  return w;
}
/** The workbench if it exists and has not expired; never creates one (the public routes use this). */
export function findWorkbench(id: string, now = Date.now()): Workbench | undefined {
  sweep(benches, now);
  const w = benches.get(id);
  if (w) w.lastUsed = now;
  return w;
}

/** Records a file a shinigami wrote under /workspace so the preview can serve it. */
export function recordBuild(id: string, key: string, content: string): void {
  const w = workbench(id);
  w.build = putBuild(w.build, key, content);
}

/** Pure. Constant-time comparison of a presented token with the bench's, so the proxy does not leak it by timing. */
export function tokenMatches(w: Pick<Workbench, "token">, presented: string | null | undefined): boolean {
  const a = w.token;
  const b = (presented ?? "").replace(/^Bearer\s+/i, "").trim();
  if (b.length !== a.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export const resetWorkbenches = (): void => benches.clear();
