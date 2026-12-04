import { describe, expect, it } from "vitest";
import { CHARACTERS, ROLE_CHARACTER } from "@/components/orbs/characters";
import type { AgentRole } from "./events";
import { APP_NAME, PAL_NAMES, palName } from "./pals";

describe("palName", () => {
  it("names the app Kira of Kiro and its lead Kira", () => {
    expect(APP_NAME).toBe("Kira of Kiro");
    expect(PAL_NAMES.main).toBe("Kira");
  });
  it("names every role after the Death Note character whose face it wears, so a row and its orb agree", () => {
    for (const [role, character] of Object.entries(ROLE_CHARACTER)) expect(PAL_NAMES[role as AgentRole], role).toBe(CHARACTERS[character].name);
  });
  it("never says Pal in a name a person sees", () => {
    for (const n of [APP_NAME, ...Object.values(PAL_NAMES), palName("superpal-stripe"), palName("superpal-x402"), palName("superpal-paypal")]) expect(n).not.toMatch(/(?<!Pay)Pals?\b/);
  });
  it.each([
    ["main", "Kira"],
    ["rival-2", "Ryuk"],
    ["research-1", "Watari"],
    ["browser-12", "Mello"],
    ["terminal-2", "Mikami"],
    ["promise-4", "Soichiro"],
    ["sandbox-stripe", "Gelus"],
    ["superpal-stripe", "Rem of Stripe"],
    ["superpal-x402", "Rem of x402"],
    ["custom-GLBShinigami-4", "GLBShinigami"],
    ["mystery-1", "Mystery"],
  ])("%s -> %s", (id, want) => expect(palName(id)).toBe(want));
});
