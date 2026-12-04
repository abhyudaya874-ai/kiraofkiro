"use client";
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type RefObject } from "react";
import { activeMention, applyMention, mentionedWinners, searchWinners } from "@/lib/computer/mentions";
import type { Winner } from "@/lib/computer/winners";

/**
 * @mentions of past Kiroween winners in any textarea: typing "@" opens a popover of winners that narrows as you type (or search in the
 * popover's own box); picking one writes "@spookbnb" into the text, and that project's notes go to the team with the message (the server reads
 * the token). Arrow keys move, Enter or Tab picks, Escape closes.
 */
export function useMentions(ref: RefObject<HTMLTextAreaElement | null>, text: string, setText: (t: string) => void) {
  const [at, setAt] = useState<{ start: number; query: string } | null>(null);
  const [search, setSearch] = useState<string | null>(null);
  const [hi, setHi] = useState(0);
  const results = at ? searchWinners(search ?? at.query, 8) : [];

  /** Reads the caret: is it inside an @token? Call it after every change and caret move. */
  const sync = () => {
    const el = ref.current;
    if (!el) return;
    const m = activeMention(el.value, el.selectionStart ?? el.value.length);
    setAt(m);
    setSearch(null);
    setHi(0);
  };
  const close = () => { setAt(null); setSearch(null); };
  const pick = (w: Winner) => {
    if (!at) return;
    const r = applyMention(text, at.start, at.start + 1 + at.query.length, w);
    setText(r.text);
    close();
    requestAnimationFrame(() => {
      const el = ref.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(r.caret, r.caret);
    });
  };
  /** Handles the popover's keys; true when the key was its (the caller then does nothing else with it). */
  const onKeyDown = (e: KeyboardEvent): boolean => {
    if (!at) return false;
    if (e.key === "Escape") { e.preventDefault(); close(); return true; }
    if (!results.length) return false;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      setHi((h) => (h + (e.key === "ArrowDown" ? 1 : results.length - 1)) % results.length);
      return true;
    }
    if ((e.key === "Enter" && !e.shiftKey) || e.key === "Tab") {
      e.preventDefault();
      pick(results[Math.min(hi, results.length - 1)]);
      return true;
    }
    return false;
  };
  /** The "@" button: writes an "@" at the caret (with a space before it when needed) and opens the popover there. */
  const openHere = () => {
    const el = ref.current;
    const c = el?.selectionStart ?? text.length;
    const pad = c > 0 && !/\s$/.test(text.slice(0, c)) ? " " : "";
    const next = `${text.slice(0, c)}${pad}@${text.slice(c)}`;
    setText(next);
    const start = c + pad.length;
    setAt({ start, query: "" });
    setSearch(null);
    setHi(0);
    requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(start + 1, start + 1); });
  };
  return { at, results, search, setSearch, hi, setHi, pick, onKeyDown, sync, close, openHere };
}

export type Mentions = ReturnType<typeof useMentions>;

/** The popover: a search box and the winners that match, each with its category and what it does. */
/** The list's own height when there is room for all of it (the search box above it is about 44 px). */
const MENU_WANT = 340;
const MENU_W = 416; // 26rem

/**
 * The popover: a search box and the winners that match, each with its category and what it does. It opens on the side of its box that has room
 * (the box's preference first), is never taller than that room, and opens leftwards when rightwards would leave the window, so it is never cut off.
 */
export function MentionMenu({ m, below = false, align = "left" }: { m: Mentions; below?: boolean; /** "right" for a box near the right edge of the screen, so the list opens leftwards and stays on screen. */ align?: "left" | "right" }) {
  const box = useRef<HTMLDivElement>(null);
  const { at, close } = m;
  const [fit, setFit] = useState<{ side: "above" | "below"; list: number; align: "left" | "right" } | null>(null);
  useLayoutEffect(() => {
    if (!at) { setFit(null); return; }
    const place = () => {
      const anchor = box.current?.parentElement?.getBoundingClientRect();
      if (!anchor) return;
      const want = MENU_WANT + 52;
      const room = { above: anchor.top - 20, below: window.innerHeight - anchor.bottom - 20 };
      const first = below ? "below" : "above";
      const other = below ? "above" : "below";
      const side = room[first] >= want ? first : room[other] >= want ? other : room.above > room.below ? "above" : "below";
      const width = Math.min(MENU_W, window.innerWidth - 32);
      const fitsLeft = anchor.left + width <= window.innerWidth - 12;
      const fitsRight = anchor.right - width >= 12;
      setFit({ side, list: Math.max(120, Math.min(MENU_WANT, room[side] - 52)), align: align === "right" ? (fitsRight ? "right" : "left") : fitsLeft || !fitsRight ? "left" : "right" });
    };
    place();
    addEventListener("resize", place);
    return () => removeEventListener("resize", place);
  }, [at, below, align]);
  useEffect(() => {
    if (!at) return;
    // closes on a click anywhere but the menu and its own text box (another box of the idea grid counts as outside), and when the focus leaves
    const own = () => box.current?.parentElement ?? null;
    const on = (e: PointerEvent) => { if (box.current && !box.current.contains(e.target as Node) && !own()?.contains(e.target as Node)) close(); };
    const moved = (e: FocusEvent) => { const t = e.target as Node | null; if (t && !own()?.contains(t)) close(); };
    document.addEventListener("pointerdown", on);
    document.addEventListener("focusin", moved);
    return () => { document.removeEventListener("pointerdown", on); document.removeEventListener("focusin", moved); };
  }, [at, close]);
  if (!at) return null;
  const down = (fit?.side ?? (below ? "below" : "above")) === "below";
  return (
    <div ref={box} role="dialog" aria-label="Mention a Kiroween winner" data-testid="mention-menu" data-side={down ? "below" : "above"}
      className={`${down ? "pop-in-down top-full mt-2" : "pop-in bottom-full mb-2"} absolute ${(fit?.align ?? align) === "right" ? "right-0" : "left-0"} z-40 w-[min(26rem,calc(100vw-2rem))] rounded-2xl border border-dock-line bg-surface p-2 shadow-2xl`}>
      <input
        value={m.search ?? at.query}
        onChange={(e) => { m.setSearch(e.target.value); m.setHi(0); }}
        onKeyDown={(e) => { m.onKeyDown(e); }}
        placeholder="Search Kiroween winners…"
        aria-label="Search Kiroween winners"
        className="mb-1.5 h-8 w-full rounded-lg border border-line bg-canvas/70 px-2.5 text-[13px] text-fg outline-none placeholder:text-fg-dim focus:border-dock-line"
      />
      {m.results.length ? (
        <ul role="listbox" aria-label="Winners" className="overflow-y-auto overscroll-contain" style={{ maxHeight: fit?.list ?? MENU_WANT }}>
          {m.results.map((w, i) => (
            <li key={w.id} role="option" aria-selected={i === m.hi}>
              <button type="button" onMouseDown={(e) => e.preventDefault()} onMouseEnter={() => m.setHi(i)} onClick={() => m.pick(w)} data-testid="mention-option"
                className={`w-full rounded-lg px-2.5 py-2 text-left ${i === m.hi ? "bg-surface-2" : ""}`}>
                <span className="flex items-baseline gap-2">
                  <span className="text-[13.5px] font-medium text-fg">{w.name}</span>
                  <span className="text-[11.5px] text-fg-dim">@{w.id}{w.category ? ` · ${w.category}` : ""}</span>
                </span>
                <span className="mt-0.5 line-clamp-2 block text-[12px] leading-snug text-fg-muted">{w.mechanic}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="px-2.5 py-2 text-[12.5px] text-fg-dim">No winner matches. Press Escape to keep typing.</p>
      )}
    </div>
  );
}

/** Which winners the text @-mentions, as chips under the box, so the person sees that their context goes along. */
export function MentionChips({ text }: { text: string }) {
  const named = mentionedWinners(text);
  if (!named.length) return null;
  return (
    <ul className="flex flex-wrap gap-1.5 px-1.5 pb-1" aria-label="Kiroween winners in this message" data-testid="mention-chips">
      {named.map((w) => (
        <li key={w.id} title={w.mechanic} className="chip-in rounded-full border border-[#7a2430]/60 bg-[#7a2430]/25 px-2 py-0.5 text-[11.5px] text-fg">@{w.name}</li>
      ))}
    </ul>
  );
}
