import { BLUEPRINT_TTL_MS, type Blueprint } from "./blueprint";

/**
 * Blueprints and their pictures, in this server's memory for two hours. The id is a random UUID and is the only way in (it is in the person's
 * chat and nowhere else); the pictures are drawings of an app that does not exist yet, nothing private. Kept on globalThis so a dev reload keeps them.
 */
interface Entry {
  blueprint: Blueprint;
  /** When it was last stored, by this server's clock (a blueprint's own `at` comes from the run's clock, which tests fake). */
  touched: number;
  /** screen key -> the JPEG of its newest drawing */
  pictures: Map<string, { version: number; jpeg: Buffer }>;
  /** An edit is being made: a second one is refused (409), so two redraws never race. */
  busy: boolean;
}
export const MAX_BLUEPRINTS = 200;
const g = globalThis as unknown as { __spBlueprints?: Map<string, Entry> };
const store = (g.__spBlueprints ??= new Map<string, Entry>());

function sweep(now: number): void {
  for (const [id, e] of store) if (now - e.touched > BLUEPRINT_TTL_MS && !e.busy) store.delete(id);
  while (store.size > MAX_BLUEPRINTS) {
    const oldest = [...store.entries()].sort((a, b) => a[1].touched - b[1].touched)[0];
    store.delete(oldest[0]);
  }
}

export function putBlueprint(b: Blueprint, now = Date.now()): void {
  const e = store.get(b.id);
  if (e) { e.blueprint = b; e.touched = now; }
  else store.set(b.id, { blueprint: b, touched: now, pictures: new Map(), busy: false });
  sweep(now);
}

export const getBlueprint = (id: string): Blueprint | null => store.get(id)?.blueprint ?? null;

export function putPicture(id: string, key: string, version: number, jpeg: Buffer): void {
  store.get(id)?.pictures.set(key, { version, jpeg });
}

/** The newest drawing of a screen, with its version. */
export const getPicture = (id: string, key: string): { version: number; jpeg: Buffer } | null => store.get(id)?.pictures.get(key) ?? null;

/** Takes the edit lock. False when the blueprint is gone or an edit is already running. */
export function lockBlueprint(id: string): boolean {
  const e = store.get(id);
  if (!e || e.busy) return false;
  e.busy = true;
  return true;
}
export function unlockBlueprint(id: string): void {
  const e = store.get(id);
  if (e) e.busy = false;
}

export const resetBlueprints = (): void => store.clear();
