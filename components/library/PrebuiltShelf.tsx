"use client";
import { useState } from "react";
import { useAgent } from "@/components/agent/AgentProvider";
import { PREBUILT, prebuiltPage, prebuiltWinners, type Prebuilt } from "@/lib/computer/prebuilt";
import type { Winner } from "@/lib/computer/winners";

const CHIP = "press rounded-full border px-3 py-1 text-[12.5px] transition-colors";
const on = (yes: boolean) => (yes ? "border-[#7a2430] bg-[#7a2430] text-fg" : "border-line text-fg-dim hover:text-fg");
const SIZES = [2, 4, 6] as const;
type Reply = { ok?: boolean; sessionId?: string; liveViewUrl?: string; error?: string } | null;

/**
 * Hybrids that are already built (React apps in public/prebuilt/). One click opens one in the live cloud browser, ready to use; "Open here"
 * opens the same app in a new tab of this browser, and "Remix" asks the team to build a new hybrid of the same winners in the chat.
 */
export function PrebuiltShelf({ onRemix }: { onRemix: (winners: Winner[]) => void }) {
  const { busy, sessionId, adoptSession } = useAgent();
  const [size, setSize] = useState<number | null>(null);
  const [opening, setOpening] = useState<string | null>(null);
  const [note, setNote] = useState<{ id: string; text: string } | null>(null);
  const shown = PREBUILT.filter((p) => size === null || p.winners.length === size);

  const openLive = async (p: Prebuilt) => {
    if (opening) return;
    setOpening(p.id);
    setNote(null);
    try {
      const r = await fetch("/api/library/prebuilt", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: p.id, ...(sessionId ? { sessionId } : {}) }) });
      const j = (await r.json().catch(() => null)) as Reply;
      if (j?.sessionId && j.liveViewUrl) adoptSession(j.sessionId, j.liveViewUrl);
      if (!r.ok || !j?.ok) setNote({ id: p.id, text: `${j?.error ?? `Could not open it (${r.status}).`} "Open here" still works.` });
    } catch {
      setNote({ id: p.id, text: 'Could not reach the server. "Open here" still works.' });
    } finally {
      setOpening(null);
    }
  };

  return (
    <section className="mb-10" aria-label="Ready-made hybrids" data-testid="prebuilt">
      <div className="mb-3 flex flex-wrap items-end gap-3">
        <div className="mr-auto">
          <h2 className="font-serif text-[26px] leading-tight text-fg">Ready-made hybrids</h2>
          <p className="text-[13.5px] text-fg-muted">{PREBUILT.length} hybrids of 2, 4 or 6 winners, already built as React apps. One click opens one in the live cloud browser.</p>
        </div>
        <div className="flex gap-1.5" role="group" aria-label="How many winners">
          <button type="button" aria-pressed={size === null} onClick={() => setSize(null)} className={`${CHIP} ${on(size === null)}`}>All</button>
          {SIZES.map((n) => <button key={n} type="button" aria-pressed={size === n} onClick={() => setSize(size === n ? null : n)} className={`${CHIP} ${on(size === n)}`}>{n} winners</button>)}
        </div>
      </div>
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" data-testid="prebuilt-grid">
        {shown.map((p) => {
          const ws = prebuiltWinners(p);
          const here = `/${prebuiltPage(p.id)}`;
          return (
            <li key={p.id} className="flex flex-col overflow-hidden rounded-card border border-line bg-surface" data-testid="prebuilt-card" data-hybrid={p.id}>
              <button type="button" onClick={() => void openLive(p)} disabled={busy || !!opening} title="Open it in the live cloud browser" className="group relative block aspect-[1280/657] w-full overflow-hidden border-b border-line bg-black disabled:cursor-wait">
                <img src={`/prebuilt/${p.id}/shot.jpg`} alt={`${p.title}, as built`} loading="lazy" className="size-full object-cover object-top transition-transform duration-300 group-hover:scale-[1.03]" />
                <span className="absolute left-2 top-2 rounded-full bg-black/70 px-2 py-0.5 text-[11.5px] text-fg">Hybrid of {ws.length}</span>
                {opening === p.id && <span className="absolute inset-0 grid place-items-center bg-black/60 text-[13px] text-fg">Opening in the live browser…</span>}
              </button>
              <div className="flex flex-1 flex-col p-4">
                <h3 className="font-serif text-[19px] leading-tight text-fg">{p.title}</h3>
                <p className="mt-1 text-[11.5px] text-fg-dim">{ws.map((w) => w.name).join(" + ")}</p>
                <p className="mt-1.5 line-clamp-3 text-[13px] leading-snug text-fg-muted">{p.pitch}</p>
                <span className="flex-1" />
                {note?.id === p.id && <p className="mt-2 text-[12px] text-warn" role="status">{note.text}</p>}
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button type="button" onClick={() => void openLive(p)} disabled={busy || !!opening} data-testid="prebuilt-open" title={busy ? "Kira is busy with a chat: stop it or wait" : "Opens it in the live cloud browser"}
                    className="press h-8 rounded-full bg-fg px-3.5 text-[12.5px] font-medium text-canvas hover:bg-fg-strong disabled:opacity-40">{opening === p.id ? "Opening…" : "Open live"}</button>
                  <a href={here} target="_blank" rel="noopener" data-testid="prebuilt-here" className="press inline-flex h-8 items-center rounded-full border border-line px-3 text-[12.5px] text-fg-muted hover:border-dock-line hover:text-fg">Open here</a>
                  <button type="button" onClick={() => onRemix(ws)} disabled={busy} title="Draws a blueprint for a new hybrid of the same winners, then builds it in the chat" className="press h-8 rounded-full px-2.5 text-[12.5px] text-fg-dim hover:text-fg disabled:opacity-40">Remix</button>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
