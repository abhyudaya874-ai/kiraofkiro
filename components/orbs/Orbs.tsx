"use client";
import { memo } from "react";
import type { Level } from "@/lib/computer/models";
import { cn } from "@/lib/utils";
import { CharacterOrb } from "./CharacterOrb";
import { CHARACTERS, LEVEL_CHARACTER, characterOf, tintOf, type CharacterId, type EyeMode } from "./characters";
import { growStyle } from "./effort";
import { useEffort, useEffortLevel } from "./EffortContext";
import { moodOf, type Mood, type UltraState } from "./mood";
import type { OrbLook } from "./palette";

/**
 * Every agent is a Death Note character (components/orbs/characters.ts): the lead takes the character the effort level is named after, the
 * Shinigami are the humans that fit their work, and Battle teams and Loop rounds are shinigami. The eyes follow the pointer and show the mood.
 */

/** A character orb for any agent id, the way the shared rows and stacks draw one. */
export const CastOrb = memo(function CastOrb({ id, role, size, mood = "idle", interactive = false, className, level, glow = false, bob = false }: { id: string; role?: string; size: number; mood?: Mood; interactive?: boolean; className?: string; level?: Level; glow?: boolean; bob?: boolean }) {
  const lvl = useEffortLevel(level);
  const effort = useEffort(level);
  const who: CharacterId = characterOf(id, role, lvl);
  return (
    <span className={cn("relative inline-block shrink-0 align-middle", className)} style={{ width: size, height: size, ...growStyle(effort.scale) }}>
      <CharacterOrb character={who} size={size} mood={mood} interactive={interactive} tint={tintOf(who, id)} glow={glow} bob={bob} label={`${CHARACTERS[who].name}: ${id}`} />
    </span>
  );
});

/**
 * Kept for the callers that hand a look instead of an id (the colour of a contender). `who` names the agent so it is drawn as its character;
 * without it the lead is drawn.
 */
export const FlatOrb = memo(function FlatOrb({ size, mood = "idle", interactive = true, className, level, who = "main", role }: { size: number; look?: OrbLook; mood?: Mood; interactive?: boolean; className?: string; level?: Level; who?: string; role?: string }) {
  return <CastOrb id={who} role={role} size={size} mood={mood} interactive={interactive} className={className} level={level} />;
});

/** An agent in a run: its character, bobbing while it works. */
export const AgentOrb = memo(function AgentOrb({ id, role, size = 22, live = false, mood = "idle", interactive = false, className, level }: { id: string; role?: string; size?: number; live?: boolean; mood?: Mood; interactive?: boolean; className?: string; level?: Level }) {
  return <CastOrb id={id} role={role} size={size} mood={mood} interactive={interactive} className={className} level={level} bob={live} />;
});

/** A Battle team or a Loop round: its persona's shinigami. The winner glows; a running team bobs; judging makes it think. */
export const BattleOrb = memo(function BattleOrb({ id, size = 56, state, judging = false, winner = false, className, level, paused = false }: { id: string; size?: number; state: "pending" | "running" | "ok" | "error"; tool?: "research" | "browser" | "terminal"; judging?: boolean; winner?: boolean; shape?: number; className?: string; level?: Level; paused?: boolean; light?: boolean }) {
  return <CastOrb id={id} role="battle" size={size} mood={judging ? "thinking" : moodOf(state)} interactive className={className} level={level} glow={winner} bob={state === "running" && !paused} />;
});

/* ───────────────────────── Kira ───────────────────────── */

/**
 * The lead: the character the effort level is named after (Misa, Near, L, Light), floating a little, larger with each level. Its state is in the
 * eyes (they look up while it thinks, squint while it works) and, only while it is busy, in a faint halo of its own colour that breathes.
 */
export const UltraOrb = memo(function UltraOrb({ size = 120, state = "idle", className, level, eyeMode = "normal" }: { size?: number; state?: UltraState; className?: string; level?: Level; eyeMode?: EyeMode }) {
  const core = Math.round(size * 0.84);
  const effort = useEffort(level);
  const lvl = useEffortLevel(level);
  const who = LEVEL_CHARACTER[lvl];
  const busy = state === "thinking" || state === "working";
  const glow = state === "error" ? "#f87171" : CHARACTERS[who].accent;
  return (
    <span className={cn("relative inline-block shrink-0", className)} style={{ width: size, height: size, ...growStyle(effort.scale) }} role="img" aria-label={`Kira (${CHARACTERS[who].name}) is ${state === "idle" ? "ready" : state}`} data-testid="ultra-orb" data-state={state} data-effort={effort.name} data-character={who}>
      {busy && <span aria-hidden className="ultra-halo absolute inset-0 rounded-full" style={{ background: `radial-gradient(circle, ${glow}40 0%, transparent 68%)` }} />}
      <span className="ultra-float absolute" style={{ left: (size - core) / 2, top: (size - core) / 2, width: core, height: core }}>
        <CharacterOrb character={who} size={core} mood={state === "error" ? "error" : busy ? "thinking" : "idle"} interactive eyeMode={eyeMode} label={`Kira as ${CHARACTERS[who].name}`} />
      </span>
    </span>
  );
});
