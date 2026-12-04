import { z } from "zod";
import type { ChatMessage } from "@/lib/integrations/chat";
import type { InImage } from "@/lib/integrations/vision";
import type { UserKey } from "./workbench";

/**
 * The apps the shinigami build can use AI without a key of their own: an OpenAI-compatible endpoint answered by OUR free model roster, called with
 * the conversation's workbench token. A key the person gave is used the same way through the relay, so no key is ever in a built app's code.
 * These are the pure parts; app/api/ai/[sid]/[...rest]/route.ts does the I/O.
 */
const Part = z.union([
  z.object({ type: z.literal("text"), text: z.string().max(20_000) }),
  z.object({ type: z.literal("image_url"), image_url: z.object({ url: z.string().max(2_000_000) }) }),
]);
const Msg = z.object({ role: z.enum(["system", "user", "assistant", "developer", "tool"]), content: z.union([z.string().max(40_000), z.array(Part).max(8)]).nullable().optional() });
export const ChatBody = z.object({
  model: z.string().max(120).optional(),
  messages: z.array(Msg).min(1).max(60),
  stream: z.boolean().optional(),
  max_tokens: z.number().int().min(1).max(8000).optional(),
  max_completion_tokens: z.number().int().min(1).max(8000).optional(),
});
export type ChatBody = z.infer<typeof ChatBody>;

export const PROXY_MAX_TOKENS = 1500;
const DATA_URL = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/;

/** Pure. OpenAI messages as our text messages (developer and tool turns become system and user text), the pictures pulled out, the token cap. */
export function toOurs(b: ChatBody): { messages: ChatMessage[]; images: InImage[]; maxTokens: number } {
  const images: InImage[] = [];
  const messages = b.messages.map((m): ChatMessage => {
    const role = m.role === "assistant" ? "assistant" : m.role === "system" || m.role === "developer" ? "system" : "user";
    if (typeof m.content === "string" || m.content == null) return { role, content: m.content ?? "" };
    const text = m.content.map((p) => {
      if (p.type === "text") return p.text;
      const d = DATA_URL.exec(p.image_url.url);
      if (d && images.length < 3) images.push({ name: `image-${images.length + 1}`, mime: d[1] as InImage["mime"], data: d[2] });
      return d ? "[image]" : `[image at ${p.image_url.url.slice(0, 200)} was not loaded: send it as a data URL]`;
    }).join("\n");
    return { role, content: text };
  });
  const asked = b.max_completion_tokens ?? b.max_tokens ?? 800;
  return { messages, images, maxTokens: Math.min(asked, PROXY_MAX_TOKENS) };
}

/** Pure. The OpenAI chat.completion object for one answer. */
export function completion(o: { id: string; created: number; model: string; text: string; prompt: number; completion: number }) {
  return {
    id: o.id, object: "chat.completion", created: o.created, model: o.model,
    choices: [{ index: 0, message: { role: "assistant", content: o.text }, finish_reason: "stop" }],
    usage: { prompt_tokens: o.prompt, completion_tokens: o.completion, total_tokens: o.prompt + o.completion },
  };
}

/** Pure. The same answer as an OpenAI stream: a role chunk, the text, a stop chunk, [DONE]. SDKs that ask for a stream read it as one. */
export function completionStream(o: { id: string; created: number; model: string; text: string }): string {
  const chunk = (delta: object, finish: string | null) => `data: ${JSON.stringify({ id: o.id, object: "chat.completion.chunk", created: o.created, model: o.model, choices: [{ index: 0, delta, finish_reason: finish }] })}\n\n`;
  return chunk({ role: "assistant" }, null) + chunk({ content: o.text }, null) + chunk({}, "stop") + "data: [DONE]\n\n";
}

/** Pure. Where a relayed call goes: the key's own origin and the given path, or null when the path would leave that origin. */
export function relayTarget(key: Pick<UserKey, "base">, path: readonly string[], search: string): URL | null {
  try {
    const base = new URL(key.base);
    const rest = path.map((p) => encodeURIComponent(decodeURIComponent(p))).join("/");
    const prefix = base.pathname.replace(/\/+$/, "");
    const u = new URL(`${base.origin}${prefix}/${rest}${search}`);
    return u.origin === base.origin && u.protocol === "https:" ? u : null;
  } catch {
    return null;
  }
}

/** Pure. The header that carries the person's key, in the form the catalog says the service wants. */
export function authHeader(key: Pick<UserKey, "auth" | "value">): [string, string] {
  return key.auth === "bearer" ? ["authorization", `Bearer ${key.value}`] : [key.auth.slice(7).toLowerCase(), key.value];
}

const PASS = new Set(["content-type", "accept", "accept-language", "openai-beta", "anthropic-version", "anthropic-beta", "x-goog-api-client"]);
/** Pure. The request headers worth forwarding: content negotiation and API versions; never the caller's own auth, cookies or our token. */
export function forwardHeaders(h: Headers): Headers {
  const out = new Headers();
  h.forEach((v, k) => { if (PASS.has(k.toLowerCase())) out.set(k, v); });
  return out;
}

export const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "authorization, content-type, x-up-token, openai-beta, anthropic-version, x-stainless-arch, x-stainless-lang, x-stainless-os, x-stainless-package-version, x-stainless-runtime, x-stainless-runtime-version, x-stainless-retry-count, x-stainless-timeout",
  "access-control-allow-methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
  "access-control-max-age": "600",
} as const;
