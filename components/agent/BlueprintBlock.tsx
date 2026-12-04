"use client";
import type { BlueprintCard } from "@/lib/computer/blueprint";
import { useAgent } from "./AgentProvider";
import { BlueprintView } from "./BlueprintView";

/**
 * In the thread: the blueprint the team drew before building. On the latest message it can be changed in place and then summoned (built)
 * or scrapped; on an older message, or a Battle's, it is the record of what was approved.
 */
export function BlueprintBlock({ card, latest, contest }: { card: BlueprintCard; latest: boolean; contest: boolean }) {
  const { send, busy, model, updateBlueprint } = useAgent();
  const live = latest && !contest;
  return (
    <section className="rise rounded-card border border-line border-l-2 border-l-accent bg-surface p-4" data-testid="blueprint-card">
      <BlueprintView card={card} editable={live && !busy} onCard={updateBlueprint} model={model} />
      {live && (
        <div className="mt-4 flex items-center gap-2">
          <span className="flex-1 text-[12.5px] text-fg-muted">{busy ? "The shinigami are at work…" : "Nothing is built until you summon it."}</span>
          <button type="button" disabled={busy} onClick={() => void send("Scrap it", { chat: true })} className="press h-9 rounded-full px-3.5 text-[13px] text-fg-muted hover:text-bad disabled:opacity-40" data-testid="blueprint-scrap">Scrap it</button>
          <button type="button" disabled={busy} onClick={() => void send("Summon it", { chat: true })} className="press h-9 rounded-full bg-fg px-4 text-[13px] font-medium text-canvas hover:bg-fg-strong disabled:opacity-40" data-testid="blueprint-summon">Summon it</button>
        </div>
      )}
    </section>
  );
}
