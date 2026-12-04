import type { Run } from "@/lib/computer/run";

/**
 * The realms the work happens in. The backdrop behind the main panel follows what the team is doing: the Shinigami Realm (the bone
 * wasteland) by default, the King's Court for a Battle, and for a Loop one realm per round, the way one story moves through the world until
 * it ends in Mu, the nothing. Plates are made from public/bg/*.png by scripts/prepare-characters.py.
 */
export const REALMS = {
  wasteland: { name: "Shinigami Realm", src: "/bg/main-wasteland.webp", note: "the cloud computer and the terminal" },
  human: { name: "Human Realm", src: "/bg/realms/human.webp", note: "the live web" },
  investigation: { name: "The Investigation Room", src: "/bg/realms/investigation.webp", note: "research" },
  note: { name: "The Note", src: "/bg/realms/note.webp", note: "the rules and the gate" },
  archive: { name: "The Archive", src: "/bg/realms/archive.webp", note: "memory" },
  court: { name: "The King's Court", src: "/bg/realms/court.webp", note: "the judge and the Battle" },
  mu: { name: "Mu", src: "/bg/realms/mu.webp", note: "where a finished story goes" },
} as const;
export type RealmId = keyof typeof REALMS;

/** A Loop's story, round by round; past the last realm it stays in the Court until it is done. */
export const LOOP_REALMS: readonly RealmId[] = ["human", "investigation", "note", "archive", "wasteland", "court"];

/**
 * Pure. The realm for the latest run. With no contest running, the mode the person picked decides: Battle opens on the King's Court and Loop on
 * the Human Realm, where its story begins, so the backdrop changes as soon as the mode does.
 */
export function realmFor(run: Run | undefined, mode: "chat" | "battle" | "loop" = "chat"): RealmId {
  const a = run?.arena;
  if (!a || (run?.status !== "running" && mode !== a.mode)) return mode === "battle" ? "court" : mode === "loop" ? LOOP_REALMS[0] : "wasteland";
  if (a.mode === "battle") return "court";
  if (a.phase === "done") return "mu";
  const started = a.contenders.filter((c) => c.state !== "pending").length;
  return LOOP_REALMS[Math.min(Math.max(started - 1, 0), LOOP_REALMS.length - 1)];
}

/** Pure. The CSS value for --realm. */
export const realmImage = (id: RealmId): string => `url("${REALMS[id].src}")`;
