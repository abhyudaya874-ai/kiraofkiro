"use client";
import { useEffect, useRef, useState } from "react";
import { progressBars, type Bar } from "@/lib/computer/progress";
import type { Run } from "@/lib/computer/run";

// the context meter's own ring (ContextRings.tsx Dial): same box, radius, stroke, track and colour, so the two read as one family
const R = 9;
const C = 2 * Math.PI * R;
const TICK_MS = 300;

/** A small ring after a line of text: how far along it is, with the context meter's turning edge while it works, and the number beside it. */
export function ProgressRing({ bar, value }: { bar: Bar; value?: string }) {
  const shown = Math.max(4, Math.min(100, bar.pct));
  return (
    <span className="inline-flex shrink-0 items-center gap-1 align-middle" data-testid="progress-ring" data-kind={bar.kind} data-pct={bar.pct}
      role="progressbar" aria-label={bar.label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={bar.pct} aria-valuetext={bar.detail ? `${bar.pct}%, ${bar.detail}` : `${bar.pct}%`} title={bar.detail ? `${bar.label} · ${bar.detail}` : bar.label}>
      <span className="relative grid size-5 place-items-center">
        <svg viewBox="0 0 24 24" className="size-[18px] -rotate-90" aria-hidden="true">
          <circle cx="12" cy="12" r={R} fill="none" stroke="rgba(217,206,186,0.16)" strokeWidth="2.6" />
          <circle cx="12" cy="12" r={R} fill="none" stroke="var(--color-fg-muted)" strokeWidth="2.6" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - shown / 100)} style={{ transition: "stroke-dashoffset 600ms ease-out" }} />
        </svg>
        <span aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-full border-2 border-transparent border-t-fg-muted/80 motion-safe:animate-spin" />
      </span>
      <span className="min-w-[2.2rem] text-[11px] tabular-nums text-fg-dim">{value ?? `${bar.pct}%`}</span>
    </span>
  );
}

/**
 * The progress of a running message, ticking a few times a second so time-based rings move. It remembers when each one first appeared, so a
 * ring never jumps back when the message re-renders. Empty when the message is over.
 */
export function useRunProgress(run: Run): Bar[] {
  const running = run.status === "running";
  const seen = useRef(new Map<string, number>());
  // the furthest the whole-message ring has shown, so a new shinigami joining never moves it back
  const high = useRef(new Map<string, number>());
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => clearInterval(t);
  }, [running]);
  const bars = progressBars(run, now, seen.current, high.current);
  for (const b of bars) {
    if (!seen.current.has(b.id)) seen.current.set(b.id, now);
    if (!b.agent) high.current.set(b.kind, Math.max(b.pct, high.current.get(b.kind) ?? 0));
  }
  return bars;
}

export { currentBar, overallBar, ringFor } from "@/lib/computer/progress";

/** Pure. The short value beside a step's ring: the size so far for a reply, the seconds for a command or a step, else the percent. */
export const ringValue = (b: Bar): string => (b.kind === "writing" ? (b.detail ?? "").replace(/ so far$/, "") : b.kind === "command" || b.kind === "step" ? b.detail ?? `${b.pct}%` : `${b.pct}%`);
