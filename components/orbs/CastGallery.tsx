"use client";
import { useState } from "react";
import { MODEL_LEVEL_NAMES } from "./cast-labels";
import { CharacterOrb } from "./CharacterOrb";
import { CHARACTERS, LEVEL_CHARACTER, PERSONA_SHINIGAMI, ROLE_CHARACTER, type CharacterId } from "./characters";
import type { Mood } from "./mood";
import { REALMS, type RealmId } from "./realms";

const MOODS: Mood[] = ["idle", "thinking", "busy", "error"];

/** Who each character is in the app, for the caption under it. */
function rolesOf(id: CharacterId): string[] {
  const out: string[] = [];
  for (const [level, c] of Object.entries(LEVEL_CHARACTER)) if (c === id) out.push(`${MODEL_LEVEL_NAMES[level as keyof typeof MODEL_LEVEL_NAMES]} effort lead`);
  for (const [role, c] of Object.entries(ROLE_CHARACTER)) if (c === id) out.push(role === "custom" ? "the shinigami Kira creates for a blocker" : role === "superpal" ? "rival-rail examiners" : `${role} agent`);
  for (const [persona, c] of Object.entries(PERSONA_SHINIGAMI)) if (c === id) out.push(`${persona} team`);
  return out;
}

/** Every character with live eyes, and every realm: the cast as it appears in the app. */
export function CastGallery() {
  const [mood, setMood] = useState<Mood>("idle");
  const groups: { title: string; ids: CharacterId[] }[] = [
    { title: "Humans", ids: (Object.keys(CHARACTERS) as CharacterId[]).filter((k) => CHARACTERS[k].kind === "human") },
    { title: "Shinigami", ids: (Object.keys(CHARACTERS) as CharacterId[]).filter((k) => CHARACTERS[k].kind === "shinigami") },
  ];
  return (
    <main className="h-full overflow-y-auto px-8 py-10" data-testid="cast">
      <div className="mx-auto max-w-6xl space-y-12">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-serif text-[34px] text-fg">The cast</h1>
            <p className="text-[14px] text-fg-dim">Move the pointer: every pair of eyes follows it. Choose a mood to see how they look around by themselves.</p>
          </div>
          <div className="flex gap-1.5" role="group" aria-label="Mood">
            {MOODS.map((m) => (
              <button key={m} type="button" aria-pressed={mood === m} onClick={() => setMood(m)} className={`rounded-full border px-3 py-1 text-[12.5px] ${mood === m ? "border-[#7a2430] bg-[#7a2430] text-fg" : "border-line text-fg-dim hover:text-fg"}`}>{m}</button>
            ))}
          </div>
        </header>
        {groups.map((g) => (
          <section key={g.title} className="space-y-5">
            <h2 className="font-serif text-[22px] text-fg">{g.title}</h2>
            <ul className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-4">
              {g.ids.map((id) => (
                <li key={id} className="flex flex-col items-center gap-2 rounded-card border border-line bg-surface/70 p-4 text-center" data-character-card={id}>
                  <CharacterOrb character={id} size={132} mood={mood} />
                  <p className="text-[15px] font-medium text-fg">{CHARACTERS[id].name}</p>
                  <p className="text-[12px] leading-snug text-fg-dim">{rolesOf(id).join(" · ") || "—"}</p>
                </li>
              ))}
            </ul>
          </section>
        ))}
        <section className="space-y-5">
          <h2 className="font-serif text-[22px] text-fg">Realms</h2>
          <ul className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {(Object.keys(REALMS) as RealmId[]).map((r) => (
              <li key={r} className="overflow-hidden rounded-card border border-line bg-surface/70" data-realm-card={r}>
                <div className="aspect-video bg-cover bg-center" style={{ backgroundImage: `url("${REALMS[r].src}")` }} role="img" aria-label={REALMS[r].name} />
                <div className="px-4 py-3">
                  <p className="text-[15px] font-medium text-fg">{REALMS[r].name}</p>
                  <p className="text-[12px] text-fg-dim">{REALMS[r].note}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </main>
  );
}
