import type { AgentRole } from "./events";

export const APP_NAME = "Kira of Kiro";

/**
 * The one place a role gets its name. Roles and ids in data/events stay canonical; only display uses this. Each name is the Death Note character
 * whose face the agent wears (components/orbs/characters.ts ROLE_CHARACTER), so a row's name and its orb always agree.
 */
export const PAL_NAMES: Record<AgentRole, string> = {
  main: "Kira",
  research: "Watari",
  browser: "Mello",
  terminal: "Mikami",
  promise: "Soichiro",
  rival: "Ryuk",
  superpal: "Rem",
  situation: "Matsuda",
  sandbox: "Gelus",
  // never shown for a real created shinigami: its row's title and id carry the name the planner gave it (see palName)
  custom: "Shinigami",
};

/** Display names of the app screens Kira can open as artifacts. */
export const APP_TITLES = { newsroom: "Newsroom", dashboard: "Dashboard", timeline: "Timeline", proctor: "Proctor" } as const;

const RAIL_NAMES: Record<string, string> = { paypal: "Rem of PayPal", x402: "Rem of x402", apple: "Rem of Apple" };
const railName = (slug: string): string => RAIL_NAMES[slug] ?? `Rem of ${slug.replace(/^./, (c) => c.toUpperCase())}`;
const isRole = (s: string): s is AgentRole => s in PAL_NAMES;

/** Pure. "main" -> Kira, "research-3" -> Watari; an unknown id falls back to a capitalised id so nothing renders blank. */
export function palName(id: string): string {
  const made = /^custom-([A-Za-z0-9]+Shinigami)-\d+$/.exec(id); // custom-GLBShinigami-4 -> GLBShinigami, the name the planner chose
  if (made) return made[1];
  if (id.startsWith("superpal-")) return railName(id.slice(9)); // superpal-stripe -> Rem of Stripe
  if (id.startsWith("sandbox-")) return PAL_NAMES.sandbox;
  if (id.startsWith("research-")) return PAL_NAMES.research;
  const role = id.replace(/-\d+$/, "");
  return isRole(role) ? PAL_NAMES[role] : role.replace(/^./, (c) => c.toUpperCase());
}
