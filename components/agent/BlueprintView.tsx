"use client";
import { useEffect, useRef, useState } from "react";
import { MAX_REDRAWS, pictureUrl, type BlueprintCard } from "@/lib/computer/blueprint";
import type { ModelChoice } from "@/lib/computer/models";

type Target = number | "plan";

/**
 * One screen's picture. While it is being redrawn the old drawing stays, under a breathing veil; the new one is loaded out of sight and then
 * comes up out of the ink in the same frame, so a change reads as an edit of the same picture rather than a new one appearing elsewhere.
 */
function Picture({ src, alt, redrawing, failed, stale, onRetry }: { src: string; alt: string; redrawing: boolean; failed: boolean; stale: boolean; onRetry?: () => void }) {
  const [shown, setShown] = useState<string | null>(failed ? null : src);
  const [fresh, setFresh] = useState(false);
  const [gone, setGone] = useState(false);
  const current = useRef(shown);
  useEffect(() => {
    if (failed || src === current.current) return;
    const img = new Image();
    img.onload = () => { current.current = src; setShown(src); setFresh(true); setGone(false); };
    img.onerror = () => setGone(true);
    img.src = src;
    return () => { img.onload = null; img.onerror = null; };
  }, [src, failed]);
  return (
    <div className="relative aspect-[16/10] overflow-hidden rounded-xl border border-line bg-canvas">
      {shown && !gone ? (
        <img key={shown} src={shown} alt={alt} className={`size-full object-cover ${fresh ? "ink-reveal" : ""}`} onError={() => setGone(true)} />
      ) : (
        <div className="grid size-full place-content-center gap-2 px-4 text-center text-[12.5px] text-fg-dim">
          <span>{gone ? "This picture has expired (pictures last two hours)." : "This picture could not be drawn."}</span>
          {!gone && onRetry && !redrawing && <button type="button" onClick={onRetry} className="press mx-auto rounded-full border border-line px-3 py-1 text-[12px] text-fg-muted hover:border-dock-line hover:text-fg" data-testid="blueprint-retry">Draw it again (free)</button>}
        </div>
      )}
      {redrawing && (
        <div className="ink-veil absolute inset-0 grid place-items-center" aria-live="polite">
          <span className="shimmer rounded-full bg-black/50 px-3 py-1 text-[12px] text-fg">Redrawing…</span>
        </div>
      )}
      {stale && !redrawing && <span className="absolute left-2 top-2 rounded-full bg-black/65 px-2 py-0.5 text-[11px] text-fg-muted">Drawn before the last change</span>}
    </div>
  );
}

function EditBox({ placeholder, note, action, value, onChange, onSubmit, onCancel }: { placeholder: string; note: string; action: string; value: string; onChange: (v: string) => void; onSubmit: () => void; onCancel: () => void }) {
  return (
    <form className="mt-2 space-y-2" onSubmit={(e) => { e.preventDefault(); onSubmit(); }}>
      <textarea autoFocus rows={2} maxLength={600} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder}
        onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); onSubmit(); } if (e.key === "Escape") { e.stopPropagation(); onCancel(); } }}
        className="w-full resize-none rounded-lg border border-line bg-canvas px-3 py-2 text-[13.5px] text-fg placeholder:text-fg-dim focus:border-accent focus:outline-none" />
      <div className="flex items-center gap-2">
        <span className="flex-1 text-[12px] text-fg-dim">{note}</span>
        <button type="button" onClick={onCancel} className="press h-8 rounded-full px-3 text-[12.5px] text-fg-muted hover:text-fg">Cancel</button>
        <button type="submit" disabled={value.trim().length < 2} className="press h-8 rounded-full bg-fg px-3.5 text-[12.5px] font-medium text-canvas hover:bg-fg-strong disabled:opacity-40">{action}</button>
      </div>
    </form>
  );
}

const ADDED = /^(?:Feature|Task) added: /;

/**
 * The blueprint: its pictures, what it will do, and how the shinigami will build it. When `editable`, every picture and the plan can be changed in
 * place; a picture change rewrites the plan with it, and the lines it added are marked. The card itself never moves or reloads.
 */
export function BlueprintView({ card, editable, onCard, model }: { card: BlueprintCard; editable: boolean; onCard: (c: BlueprintCard) => void; model?: ModelChoice }) {
  const [open, setOpen] = useState<Target | null>(null);
  const [wish, setWish] = useState("");
  const [working, setWorking] = useState<Target | null>(null);
  const [error, setError] = useState<string | null>(null);
  const added = new Set(card.changes.filter((c) => ADDED.test(c)).map((c) => c.replace(ADDED, "").trim().toLowerCase()));
  const other = card.changes.filter((c) => !ADDED.test(c));
  const canEdit = editable && working === null;

  const submit = async (target: Target) => {
    const w = wish.trim();
    if (w.length < 2 || working !== null) return;
    setWorking(target);
    setError(null);
    setOpen(null);
    try {
      const res = await fetch("/api/blueprint", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "edit", id: card.id, target, wish: w, model }), signal: AbortSignal.timeout(150_000) });
      const j = (await res.json().catch(() => null)) as { blueprint?: BlueprintCard; error?: string } | null;
      if (res.ok && j?.blueprint) {
        onCard(j.blueprint);
        setWish("");
      } else {
        if (j?.blueprint) onCard(j.blueprint);
        setError(j?.error ?? `The change failed (${res.status}).`);
        setOpen(target);
      }
    } catch (e) {
      setError(e instanceof DOMException && e.name === "TimeoutError" ? "The change took too long. Try it again." : "The change failed. Try it again.");
      setOpen(target);
    } finally {
      setWorking(null);
    }
  };
  const begin = (t: Target) => { setOpen(t); setError(null); };
  /** The pictures that never came, drawn again. Not a change: it costs no redraw. */
  const retry = async (n: number) => {
    if (working !== null) return;
    setWorking(n);
    setError(null);
    try {
      const res = await fetch("/api/blueprint", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "missing", id: card.id }), signal: AbortSignal.timeout(150_000) });
      const j = (await res.json().catch(() => null)) as { blueprint?: BlueprintCard; error?: string } | null;
      if (j?.blueprint) onCard(j.blueprint);
      if (!res.ok) setError(j?.error ?? `The drawing failed (${res.status}).`);
    } catch {
      setError("The drawing failed. Try it again.");
    } finally {
      setWorking(null);
    }
  };

  return (
    <div className="space-y-4" data-testid="blueprint">
      <header>
        <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-fg-dim">Blueprint · what will be made</p>
        <h3 className="mt-1 font-serif text-[22px] leading-tight text-fg">{card.title}</h3>
        <p className="mt-1 text-[14px] italic leading-snug text-fg-muted">{card.pitch}</p>
        {card.twist && <p className="mt-1 text-[13px] leading-snug text-fg-dim">{card.twist}</p>}
        <p className="mt-1 line-clamp-2 text-[12px] leading-snug text-fg-dim" title={card.style}>The look: {card.style}</p>
        {card.takes.length > 0 && (
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {card.takes.map((t) => <li key={t.from} className="rounded-full border border-line px-2.5 py-0.5 text-[12px] text-fg-muted"><span className="text-fg">From {t.from}:</span> {t.what}</li>)}
          </ul>
        )}
      </header>

      <ol className={`grid gap-3 ${card.screens.length > 1 ? "sm:grid-cols-2" : ""}`} data-testid="blueprint-pictures">
        {card.screens.map((s, i) => (
          <li key={s.key} className={card.screens.length % 2 === 1 && i === 0 ? "sm:col-span-2" : ""}>
            <Picture src={pictureUrl(card.id, s)} alt={`Picture ${s.n}: ${s.title}`} redrawing={working === s.n} failed={s.drawn === "failed"} stale={s.stale} onRetry={editable && !s.stale && working === null ? () => void retry(s.n) : undefined} />
            <div className="mt-1.5 flex items-start gap-2">
              <p className="min-w-0 flex-1 text-[13px] leading-snug"><span className="font-medium text-fg">{s.n}. {s.title}</span> <span className="text-fg-muted">{s.shows}</span></p>
              {editable && open !== s.n && (
                <button type="button" disabled={!canEdit || card.redrawsLeft === 0} onClick={() => begin(s.n)} title={card.redrawsLeft === 0 ? "No redraws left" : "Change this picture (the plan changes with it)"}
                  className="press shrink-0 rounded-full border border-line px-2.5 py-0.5 text-[12px] text-fg-muted hover:border-dock-line hover:text-fg disabled:opacity-40">Change</button>
              )}
            </div>
            {open === s.n && (
              <EditBox value={wish} onChange={setWish} onCancel={() => setOpen(null)} onSubmit={() => void submit(s.n)} action="Redraw"
                placeholder="What should change in this picture? (a darker door, a figure behind it…)" note="The plan changes with the picture." />
            )}
          </li>
        ))}
      </ol>

      <div className="grid gap-4 sm:grid-cols-2">
        <section>
          <h4 className="text-[12px] font-medium uppercase tracking-[0.14em] text-fg-muted">What it will do</h4>
          <ul className="mt-1.5 space-y-1">
            {card.features.map((f) => <li key={f} className={`rounded-md px-1.5 py-0.5 text-[13.5px] leading-snug text-fg ${added.has(f.trim().toLowerCase()) ? "ink-new" : ""}`}>• {f}{added.has(f.trim().toLowerCase()) && <span className="ml-1.5 text-[11px] uppercase tracking-wider text-accent">new</span>}</li>)}
          </ul>
        </section>
        <section>
          <h4 className="text-[12px] font-medium uppercase tracking-[0.14em] text-fg-muted">How the shinigami build it</h4>
          <ol className="mt-1.5 space-y-1">
            {card.tasks.map((t, i) => <li key={t} className={`rounded-md px-1.5 py-0.5 text-[13.5px] leading-snug text-fg ${added.has(t.trim().toLowerCase()) ? "ink-new" : ""}`}>{i + 1}. {t}{added.has(t.trim().toLowerCase()) && <span className="ml-1.5 text-[11px] uppercase tracking-wider text-accent">new</span>}</li>)}
          </ol>
        </section>
      </div>

      {other.length > 0 && (
        <ul className="space-y-0.5 border-l-2 border-accent/50 pl-3 text-[12.5px] text-fg-muted" data-testid="blueprint-changes">
          {other.map((c) => <li key={c}>{c}</li>)}
        </ul>
      )}
      {working === "plan" && <p className="shimmer rounded-md px-2 py-1 text-[12.5px] text-fg-muted" aria-live="polite">Rewriting the plan; any picture it changes is redrawn…</p>}
      {error && <p role="alert" className="text-[13px] text-bad">{error}</p>}

      <footer className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
        <span className="text-[12px] text-fg-dim" data-testid="blueprint-left">{card.redrawsLeft} of {MAX_REDRAWS} redraws left</span>
        <span className="flex-1" />
        {editable && open !== "plan" && (
          <button type="button" disabled={!canEdit || card.planEditsLeft === 0} onClick={() => begin("plan")} className="press h-8 rounded-full border border-line px-3 text-[12.5px] text-fg-muted hover:border-dock-line hover:text-fg disabled:opacity-40">Change the plan</button>
        )}
      </footer>
      {open === "plan" && (
        <EditBox value={wish} onChange={setWish} onCancel={() => setOpen(null)} onSubmit={() => void submit("plan")} action="Rewrite"
          placeholder="What should the app do differently? (add a leaderboard, drop the sound, make it two-player…)" note="Pictures that no longer fit are redrawn while redraws last." />
      )}
    </div>
  );
}
