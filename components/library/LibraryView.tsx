"use client";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { useAgent } from "@/components/agent/AgentProvider";
import { IconCheck, IconPlus, IconSearch, IconSparkles, IconX } from "@/components/ui/icons";
import { HYBRID_PAIRS } from "@/lib/computer/acceptance";
import type { Category } from "@/lib/computer/ideas";
import { LIBRARY_CATEGORIES, MAX_PICK, allTags, filterLibrary, libraryEntries, libraryMessage, pickLabel, type LibraryEntry } from "@/lib/computer/library";
import type { BuiltRow } from "@/lib/library-built";
import type { Winner } from "@/lib/computer/winners";
import { PrebuiltShelf } from "./PrebuiltShelf";

const CHIP = "press rounded-full border px-3 py-1 text-[12.5px] transition-colors";
const on = (yes: boolean) => (yes ? "border-[#7a2430] bg-[#7a2430] text-fg" : "border-line text-fg-dim hover:text-fg");
const SIZES = [1, 2, 3, 4, 5, 6] as const;

function WinnerCard({ w, built, picked, full, busy, onBuild, onToggle }: { w: LibraryEntry; built?: BuiltRow; picked: boolean; full: boolean; busy: boolean; onBuild: () => void; onToggle: () => void }) {
  const pass = built?.status === "pass";
  return (
    <li className={`flex flex-col overflow-hidden rounded-card border bg-surface transition-colors ${picked ? "border-[#7a2430]" : "border-line"}`} data-testid="library-card" data-winner={w.id}>
      {pass && built?.picture && <img src={`/api/library/shot/${built.picture}`} alt={`${w.name}, rebuilt`} className="aspect-[16/10] w-full border-b border-line object-cover" />}
      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-baseline gap-2">
          <h3 className="font-serif text-[18px] leading-tight text-fg">{w.name}</h3>
          {w.category && <span className="text-[11.5px] uppercase tracking-wide text-fg-dim">{w.category}</span>}
        </div>
        <p className="mt-1.5 line-clamp-3 text-[13px] leading-snug text-fg-muted">{w.mechanic}</p>
        {w.tags.length > 0 && <ul className="mt-2 flex flex-wrap gap-1">{w.tags.map((t) => <li key={t} className="rounded-full bg-surface-2 px-2 py-0.5 text-[11px] text-fg-dim">{t}</li>)}</ul>}
        <span className="flex-1" />
        {built && (
          <p className={`mt-2 text-[12px] ${pass ? "text-ok" : "text-fg-dim"}`} data-testid="library-built">
            {pass ? `Rebuilt and passed the browser check (${built.score})` : "Tried once; it did not pass the check yet"}
          </p>
        )}
        <div className="mt-3 flex items-center gap-2">
          <button type="button" disabled={busy} onClick={onBuild} data-testid="library-rebuild" title={busy ? "Kira is busy with a chat: stop it or wait" : "Draws its blueprint, then builds it in the chat"}
            className="press h-8 rounded-full bg-fg px-3.5 text-[12.5px] font-medium text-canvas hover:bg-fg-strong disabled:opacity-40">Rebuild</button>
          <button type="button" disabled={!picked && full} onClick={onToggle} aria-pressed={picked} data-testid="library-pick" title={!picked && full ? `A hybrid joins at most ${MAX_PICK}` : "Add it to a hybrid"}
            className={`press inline-flex h-8 items-center gap-1 rounded-full border px-3 text-[12.5px] disabled:opacity-40 ${picked ? "border-[#7a2430] text-fg" : "border-line text-fg-muted hover:border-dock-line hover:text-fg"}`}>
            {picked ? <IconCheck className="size-3.5" /> : <IconPlus className="size-3.5" />}{picked ? "In the hybrid" : "Hybrid"}
          </button>
        </div>
      </div>
    </li>
  );
}

/**
 * The Library: every 2025 Kiroween winner, searchable, with the ones already rebuilt marked. Rebuild opens one in a fresh chat; picking 2 to 6
 * builds one hybrid of them. Ready-made pairs and a random pick of any size fill the picker in one click.
 */
export function LibraryView({ built }: { built: Record<string, BuiltRow> }) {
  const { startChat, busy } = useAgent();
  const router = useRouter();
  const entries = useMemo(() => libraryEntries(), []);
  const tags = useMemo(() => allTags(entries), [entries]);
  const [query, setQuery] = useState("");
  const [chosen, setChosen] = useState<string[]>([]);
  const [category, setCategory] = useState<Category | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [size, setSize] = useState<number>(3);
  const [pairsOpen, setPairsOpen] = useState(false);
  const shown = filterLibrary(entries, query, chosen, category);
  const byId = useMemo(() => new Map(entries.map((e) => [e.id, e])), [entries]);
  const pick = picked.map((id) => byId.get(id)!).filter(Boolean);
  const passed = entries.filter((e) => built[e.id]?.status === "pass").length;

  const go = (list: readonly Winner[]) => {
    const m = libraryMessage(list);
    if (!m || busy) return;
    startChat(m);
    router.push("/");
  };
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length >= MAX_PICK ? p : [...p, id]));
  const surprise = () => {
    const pool = [...(shown.length >= size ? shown : entries)];
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    setPicked(pool.slice(0, size).map((e) => e.id));
  };

  return (
    <main className="h-full overflow-y-auto" data-testid="library">
      <div className="mx-auto w-full max-w-[1240px] px-6 pb-36 pt-10">
        <header className="mb-6">
          <h1 className="font-serif text-[40px] leading-tight text-fg">Library</h1>
          <p className="mt-1 text-[15px] text-fg-muted">All {entries.length} winners of Kiroween 2025. Open a ready-made hybrid at once, rebuild one winner, or pick 2 to {MAX_PICK} and the team builds a new hybrid of them (its blueprint comes first, in the chat).</p>
          <p className="mt-1 text-[12.5px] text-fg-dim" data-testid="library-passed">{passed ? `${passed} already rebuilt and passed the browser check; the rest are built when you open them.` : "None is pre-built yet: each one is built when you open it."}</p>
        </header>

        <PrebuiltShelf onRemix={go} />

        <h2 className="mb-3 font-serif text-[26px] leading-tight text-fg">Every winner</h2>
        <section className="mb-6 space-y-3" aria-label="Filters">
          <label className="flex h-10 max-w-md items-center gap-2 rounded-full border border-line bg-surface px-4 focus-within:border-dock-line">
            <IconSearch className="size-4 text-fg-dim" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search winners, or what they do…" aria-label="Search winners" className="flex-1 bg-transparent text-[14px] text-fg outline-none placeholder:text-fg-dim" data-testid="library-search" />
          </label>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Category">
            <button type="button" aria-pressed={category === null} onClick={() => setCategory(null)} className={`${CHIP} ${on(category === null)}`}>Every category</button>
            {LIBRARY_CATEGORIES.map((c) => <button key={c} type="button" aria-pressed={category === c} onClick={() => setCategory(category === c ? null : c)} className={`${CHIP} ${on(category === c)}`}>{c}</button>)}
          </div>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Needs">
            {tags.map((t) => <button key={t} type="button" aria-pressed={chosen.includes(t)} onClick={() => setChosen((c) => (c.includes(t) ? c.filter((x) => x !== t) : [...c, t]))} className={`${CHIP} ${on(chosen.includes(t))}`}>{t}</button>)}
          </div>
        </section>

        <section className="mb-8 rounded-card border border-dashed border-bone-line bg-card p-4" aria-label="Hybrids">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="mr-1 font-serif text-[18px] text-fg">A hybrid of</h2>
            <div className="flex gap-1" role="group" aria-label="How many apps">
              {SIZES.map((n) => <button key={n} type="button" aria-pressed={size === n} onClick={() => setSize(n)} className={`${CHIP} min-w-9 tabular-nums ${on(size === n)}`}>{n}</button>)}
            </div>
            <button type="button" onClick={surprise} data-testid="library-surprise" className="press inline-flex h-8 items-center gap-1.5 rounded-full border border-line px-3 text-[12.5px] text-fg-muted hover:border-dock-line hover:text-fg"><IconSparkles className="size-3.5" />Surprise me with {size}</button>
            <button type="button" onClick={() => setPairsOpen((o) => !o)} aria-expanded={pairsOpen} className="press ml-auto h-8 rounded-full px-3 text-[12.5px] text-fg-muted hover:text-fg">{pairsOpen ? "Hide" : "Show"} {HYBRID_PAIRS.length} ready-made pairs</button>
          </div>
          <p className="mt-1.5 text-[12.5px] text-fg-dim">Surprise me picks from the winners shown below (or from all of them). You can still change the pick before you build it.</p>
          {pairsOpen && (
            <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3" data-testid="library-pairs">
              {HYBRID_PAIRS.map(([a, b]) => (
                <li key={`${a}+${b}`}>
                  <button type="button" onClick={() => setPicked([a, b])} className="press w-full rounded-lg border border-line bg-surface px-3 py-2 text-left text-[13px] text-fg-muted hover:border-dock-line hover:text-fg">
                    {byId.get(a)?.name} <span className="text-fg-dim">+</span> {byId.get(b)?.name}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <p className="mb-3 text-[12.5px] text-fg-dim">{shown.length} of {entries.length} winners</p>
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" data-testid="library-grid">
          {shown.map((w) => <WinnerCard key={w.id} w={w} built={built[w.id]} picked={picked.includes(w.id)} full={picked.length >= MAX_PICK} busy={busy} onBuild={() => go([w])} onToggle={() => toggle(w.id)} />)}
        </ul>
        {shown.length === 0 && <p className="rounded-card border border-dashed border-line p-6 text-center text-[13px] text-fg-dim">No winner matches. Clear a filter or the search.</p>}
      </div>

      {pick.length > 0 && (
        // sticky inside the page's own scroll area (not fixed to the window), so it never slides under the sidebar
        <div className="pointer-events-none sticky bottom-4 z-30 -mt-24 flex justify-center px-6" data-testid="library-tray">
          <div className="rise pointer-events-auto flex w-full max-w-[960px] flex-wrap items-center gap-2 rounded-2xl border border-dock-line bg-surface/95 px-4 py-3 shadow-2xl backdrop-blur">
            <ul className="flex flex-1 flex-wrap gap-1.5">
              {pick.map((w) => (
                <li key={w.id} className="chip-in inline-flex items-center gap-1 rounded-full border border-[#7a2430] py-0.5 pl-2.5 pr-1 text-[12.5px] text-fg">
                  {w.name}
                  <button type="button" onClick={() => toggle(w.id)} aria-label={`Remove ${w.name}`} className="press grid size-5 place-items-center rounded-full hover:bg-surface-2"><IconX className="size-3" /></button>
                </li>
              ))}
            </ul>
            <span className="text-[12px] text-fg-dim">{pick.length} of {MAX_PICK}</span>
            <button type="button" onClick={() => setPicked([])} className="press h-9 rounded-full px-3 text-[13px] text-fg-muted hover:text-fg">Clear</button>
            <button type="button" disabled={busy} onClick={() => go(pick)} data-testid="library-build" title={busy ? "Kira is busy with a chat: stop it or wait" : undefined}
              aria-label={pickLabel(pick)} className="press h-9 shrink-0 rounded-full bg-fg px-4 text-[13px] font-medium text-canvas hover:bg-fg-strong disabled:opacity-40">{pick.length === 1 ? `Rebuild ${pick[0].name}` : `Build the hybrid of ${pick.length}`}</button>
          </div>
        </div>
      )}
    </main>
  );
}
