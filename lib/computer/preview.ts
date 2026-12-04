/**
 * What the shinigami built, served to the person's OWN browser at /preview/<session>/<path>. The cloud browser has no webcam, but the person's
 * browser does, so a hand-tracking app a shinigami built can be tried for real there (getUserMedia needs a secure context: https on Render, or
 * localhost). Files are text a shinigami wrote through the terminal; they are kept on the session, capped, oldest dropped first.
 */
export const MAX_BUILD_FILES = 80;
export const MAX_BUILD_TOTAL = 2_000_000;

/** Pure. A path under /workspace as a preview key ("game/index.html"), or null for anything outside it or that climbs out. */
export function buildKey(path: string): string | null {
  const p = path.trim().replace(/^\/workspace\/+/, "").replace(/^\.\/+/, "").replace(/^\/+/, "");
  if (!p || p.startsWith("tmp/") || /(^|\/)\.\.(\/|$)/.test(p) || /[\0\\]/.test(p) || p.length > 300) return null;
  return p.replace(/\/{2,}/g, "/");
}

/** Pure. The build with one file added or replaced; the oldest files go first when the caps are passed (the new one always stays). */
export function putBuild(files: Readonly<Record<string, string>>, key: string, content: string): Record<string, string> {
  const next: Record<string, string> = { ...files };
  delete next[key];
  next[key] = content;
  let keys = Object.keys(next);
  while ((keys.length > MAX_BUILD_FILES || keys.reduce((n, k) => n + next[k].length, 0) > MAX_BUILD_TOTAL) && keys.length > 1) {
    delete next[keys[0]];
    keys = Object.keys(next);
  }
  return next;
}

const TYPES: Record<string, string> = {
  html: "text/html; charset=utf-8", htm: "text/html; charset=utf-8", js: "text/javascript; charset=utf-8", mjs: "text/javascript; charset=utf-8",
  css: "text/css; charset=utf-8", json: "application/json; charset=utf-8", svg: "image/svg+xml", txt: "text/plain; charset=utf-8", md: "text/plain; charset=utf-8",
  csv: "text/csv; charset=utf-8", map: "application/json; charset=utf-8", webmanifest: "application/manifest+json", gltf: "model/gltf+json", wasm: "application/wasm",
};
/** Pure. The content type for a path; unknown extensions are plain text, never sniffed into HTML. */
export const typeFor = (path: string): string => TYPES[/\.([a-z0-9]+)$/i.exec(path)?.[1]?.toLowerCase() ?? ""] ?? "text/plain; charset=utf-8";

/** Pure. Which file a request means: a folder (or nothing) is its index.html. */
export function resolvePreview(files: Readonly<Record<string, string>>, parts: readonly string[]): string | null {
  const raw = parts.map((p) => decodeURIComponent(p)).join("/");
  const key = raw === "" ? "index.html" : buildKey(raw);
  if (!key) return null;
  if (key in files) return key;
  const index = `${key.replace(/\/$/, "")}/index.html`;
  return index in files ? index : raw === "" ? (Object.keys(files).find((k) => /(^|\/)index\.html$/.test(k)) ?? null) : null;
}

/** Pure. The link a shinigami gives the person. */
export const previewBase = (appUrl: string, sessionId: string): string => `${appUrl.replace(/\/+$/, "")}/preview/${sessionId}`;
