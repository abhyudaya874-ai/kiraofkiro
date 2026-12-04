import type { CameraClip } from "@/lib/integrations/kbrowser";

/**
 * The person's recorded hand clip for the test camera. 4 to 6 seconds at 480p from MediaRecorder is 300 to 700 KB; the cap keeps the Playwright
 * call that carries it to Kernel small. Base64 grows the bytes by a third, so this is about 750 KB of video.
 */
export const MAX_CLIP_B64 = 1_000_000;
const B64 = /^[A-Za-z0-9+/]+={0,2}$/;

/** Pure. The clip's real type from its first bytes (WebM starts with the EBML magic 1A 45 DF A3; MP4 has "ftyp" at byte 4), or null. */
export function sniffClip(data: string): CameraClip["mime"] | null {
  if (data.length < 64 || data.length > MAX_CLIP_B64 || data.length % 4 !== 0 || !B64.test(data)) return null;
  const head = Buffer.from(data.slice(0, 24), "base64");
  if (head[0] === 0x1a && head[1] === 0x45 && head[2] === 0xdf && head[3] === 0xa3) return "video/webm";
  if (head.subarray(4, 8).toString("latin1") === "ftyp") return "video/mp4";
  return null;
}

/** Pure. A clip that is what it says it is, or why not. The declared type must match the bytes. */
export function checkClip(mime: string, data: string): { ok: true; clip: CameraClip } | { ok: false; why: string } {
  if (data.length > MAX_CLIP_B64) return { ok: false, why: `the clip is too large: record 4 to 6 seconds at 480p or less (limit ${Math.round((MAX_CLIP_B64 * 3) / 4 / 1000)} KB)` };
  const real = sniffClip(data);
  if (!real) return { ok: false, why: "that is not a WebM or MP4 video" };
  if (mime.split(";")[0].trim() !== real) return { ok: false, why: `the file says ${mime} but it is ${real}` };
  return { ok: true, clip: { mime: real, data } };
}
