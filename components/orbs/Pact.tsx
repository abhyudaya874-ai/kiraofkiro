"use client";
import { useEffect, useRef, useState } from "react";
import { useAgent } from "@/components/agent/AgentProvider";
import { LEVEL_INFO } from "@/lib/computer/models";
import { SHINIGAMI_INFO } from "@/lib/computer/shinigami";
import { CharacterOrb } from "./CharacterOrb";
import { CHARACTERS, HELPER_CHARACTER, LEVEL_CHARACTER, PACT, PERCH_SCALE, pactPhase, type EyeMode } from "./characters";
import { UltraOrb } from "./Orbs";
import { ultraState } from "./mood";

/**
 * Where the pact for the latest message is, or null when none is playing (it has ended, the conversation was opened from history, it is a
 * Battle or Loop, or motion is reduced). The scene and the thread's header both follow it, so the header never shows red eyes or the
 * shinigami before the scene has reached them.
 */
function usePact(): ReturnType<typeof pactPhase> | null {
  const { runs, mode } = useAgent();
  const last = runs.at(-1);
  const seen = useRef<string | null>(null);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [, tick] = useState(0);
  useEffect(() => {
    if (!last || last.status !== "running" || seen.current === last.id) return;
    seen.current = last.id;
    if (mode.kind !== "chat" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    setStartedAt(performance.now());
  }, [last, mode.kind]);
  // re-render at each beat of the scene, nothing in between
  useEffect(() => {
    if (startedAt === null) return;
    const timers = Object.values(PACT).map((ms) => setTimeout(() => tick((n) => n + 1), ms + 10));
    const end = setTimeout(() => setStartedAt(null), PACT.end + 20);
    return () => { timers.forEach(clearTimeout); clearTimeout(end); };
  }, [startedAt]);
  if (startedAt === null) return null;
  const p = pactPhase(performance.now() - startedAt);
  return p.done ? null : p;
}

/**
 * The pact, played once each time a chat message is sent, in this order: the lead (the human the effort level is named after) with their own
 * eyes; the shinigami of the second bar arrives on its right; then the human's eyes flash red and stay lit. Then the scene fades and the work
 * goes on with the pair in the thread's header. Under reduced motion it does not play; the pair is shown as it ends.
 */
export function PactScene() {
  const { model, helper } = useAgent();
  const p = usePact();
  if (!p) return null;
  const human = LEVEL_CHARACTER[model.level];
  const god = HELPER_CHARACTER[helper];
  return (
    <div aria-hidden className={`pointer-events-none absolute inset-0 z-40 grid place-items-center bg-[#0c0d0f]/70 backdrop-blur-[2px] ${p.fading ? "pact-fade" : "fade-in"}`} data-testid="pact" data-eyes={p.eyes} data-shinigami={p.shinigami}>
      <div className="flex flex-col items-center gap-6">
        <div className="flex items-end gap-6">
          <CharacterOrb character={human} size={200} eyeMode={p.eyes} mood="thinking" interactive={false} />
          {p.shinigami !== "hidden" && (
            <span className="pact-arrive -ml-6 mb-10 inline-block">
              <CharacterOrb character={god} size={150} mood="idle" glow interactive={false} />
            </span>
          )}
        </div>
        <p className="font-serif text-[22px] text-fg" style={{ textShadow: "0 0 18px rgba(255,31,61,0.35)" }}>
          {p.shinigami === "hidden" ? `${CHARACTERS[human].name} begins to write…` : p.eyes === "normal" ? `${CHARACTERS[god].name} appears.` : `${CHARACTERS[human].name} sees with the eyes of ${CHARACTERS[god].name}.`}
        </p>
      </div>
    </div>
  );
}

/**
 * The lead on the home screen, with the shinigami of the second bar perched on its upper right. The shinigami changes with the bar and grows
 * with it: Rem is small, Ryuk a little bigger, Armonia bigger, the King biggest.
 */
export function PerchedLead({ size = 120, state, className }: { size?: number; state: Parameters<typeof UltraOrb>[0]["state"]; className?: string }) {
  const { helper } = useAgent();
  const god = HELPER_CHARACTER[helper];
  const s = Math.round(size * PERCH_SCALE[helper]);
  return (
    <span className={`relative inline-block shrink-0 ${className ?? ""}`} style={{ width: size, height: size }} data-testid="perched-lead" data-shinigami={god}>
      <UltraOrb size={size} state={state} />
      <span key={god} className="pact-arrive absolute" style={{ width: s, height: s, right: -s * 0.28, top: -s * 0.32, transition: "width 200ms, height 200ms" }} title={`${SHINIGAMI_INFO[helper].label} backs the shinigami`}>
        <CharacterOrb character={god} size={s} mood="idle" />
      </span>
    </span>
  );
}

/** The lead and its shinigami side by side, as the thread's header shows them once the work has begun. */
export function PactPair({ size = 36 }: { size?: number }) {
  const { runs, busy, model, helper } = useAgent();
  const state = ultraState(runs.at(-1), busy);
  const made = runs.length > 0;
  // while the pact plays, the header is where the scene is: own eyes, then the shinigami, then red; after it (or with no pact), the lit eyes
  const p = usePact();
  const eyes: EyeMode = !made ? "normal" : p ? p.eyes : "deal";
  const god = HELPER_CHARACTER[helper];
  const godHere = made && (!p || p.shinigami !== "hidden");
  return (
    <span className="relative inline-flex items-end" title={made ? `${LEVEL_INFO[model.level].label} with ${SHINIGAMI_INFO[helper].label}` : undefined} data-testid="pact-pair" data-eyes={eyes}>
      <UltraOrb size={size} state={state} eyeMode={eyes} />
      {godHere && <span className={`-ml-2 inline-block ${p ? "pact-arrive" : ""}`}><CharacterOrb character={god} size={Math.round(size * 0.78)} mood={busy ? "busy" : "idle"} bob={busy} /></span>}
    </span>
  );
}
