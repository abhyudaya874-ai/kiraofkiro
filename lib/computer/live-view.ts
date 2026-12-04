import type { SubCtx } from "./ctx";
import type { CEvent } from "./events";
import { buildKey } from "./preview";
import type { Session } from "./session";
import { findWorkbench } from "./workbench";

/**
 * The live browser shows the app while it is being built. A static server inside the cloud computer serves all of /workspace on one port, so
 * every page the team writes can be opened there at once; after each write of a web file, the live browser opens (or reloads) the page it
 * belongs to, so the person watches the app change. The cloud computer cannot reach this server's /preview (the person's localhost, or a
 * tunnel that may be gone), so a /preview link of this conversation is always opened from that inner server instead.
 */
export const LIVE_PORT = 8799;
export const LIVE_BASE = `http://localhost:${LIVE_PORT}`;
const LIVE_CMD = `python3 -m http.server ${LIVE_PORT} --directory /workspace --bind 127.0.0.1`;
const WEB = /\.(?:html?|css|m?js|json|svg|png|jpe?g|gif|webp|glb|gltf|wasm|txt)$/i;

/** Pure. The path under /workspace that a /preview link of conversation `sid` points at (on any host), or null when it is not one. */
export function previewPathOf(url: string, sid: string): string | null {
  const m = /^(?:https?:\/\/[^/]+)?\/preview\/([0-9a-f-]{36})(?:\/([^?#]*))?/i.exec(url.trim());
  if (!m || m[1].toLowerCase() !== sid.toLowerCase()) return null;
  const path = decodeURIComponent(m[2] ?? "").replace(/^\/+/, "");
  if (!path) return "";
  return buildKey(path) ?? null;
}

/** Pure. The page to show after `written` was saved: the page itself, else its folder's index.html or another page in that folder, else none. */
export function liveTarget(written: string, built: readonly string[], current: string | null): string | null {
  const key = buildKey(written);
  if (!key || !WEB.test(key)) return null;
  if (/\.html?$/i.test(key)) return key;
  const dir = key.includes("/") ? key.slice(0, key.lastIndexOf("/") + 1) : "";
  const pages = built.filter((k) => /\.html?$/i.test(k) && k.startsWith(dir) && !k.slice(dir.length).includes("/"));
  if (current && pages.includes(current)) return current;
  return pages.find((k) => /(^|\/)index\.html?$/i.test(k)) ?? pages[0] ?? null;
}

/** Starts the inner static server once per cloud computer. True when it answers (or already did). Never throws. */
export async function liveServer(session: Session, deps: SubCtx["deps"], vmId: string): Promise<boolean> {
  if (session.liveServer === vmId) return true;
  const r = await deps.term.serve(vmId, LIVE_CMD, LIVE_PORT).catch(() => null);
  const up = !!r?.ok && (r.data.exit === 0 || (r.data.exit === 3 && /ALREADY serving this same command/.test(r.data.out)));
  if (up) session.liveServer = vmId;
  return up;
}

/**
 * The address the cloud browser should open for `url`: a /preview link of this conversation becomes the same file on the inner server
 * (which is started if it is not running); anything else is returned as it is.
 */
export async function vmAddress(session: Session, deps: SubCtx["deps"], vmId: string, url: string): Promise<string> {
  const path = previewPathOf(url, session.id);
  if (path === null) return url;
  // the query and the place in the page go along (#s2 opens a blueprint's second screen)
  const rest = /[?#].*$/.exec(url.trim())?.[0] ?? "";
  return (await liveServer(session, deps, vmId)) ? `${LIVE_BASE}/${path}${rest}` : url;
}

/**
 * After a file was written: the inner server is made sure of (builders are told every file is served there, watched or not), and while a
 * person is watching, the live browser shows the file's page. Best effort and silent.
 */
export async function* showLive(ctx: SubCtx, vm: NonNullable<Session["vm"]>, written: string): AsyncGenerator<CEvent> {
  const { session, deps } = ctx;
  const built = Object.keys(findWorkbench(session.id)?.build ?? {});
  const page = liveTarget(written, built, session.livePath ?? null);
  if (!page) return;
  if (!(await liveServer(session, deps, vm.id))) return;
  if (!ctx.interactive) return;
  const url = `${LIVE_BASE}/${page}`;
  const went = await deps.vm.goto(vm, url).catch(() => null);
  if (!went?.ok) return;
  session.livePath = page;
  yield { kind: "page", url, title: page };
}
