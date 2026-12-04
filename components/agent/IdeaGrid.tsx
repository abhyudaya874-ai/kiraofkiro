"use client";
import { useEffect, useRef, useState } from "react";
import { IconArrowUp, IconPlus, IconStop, IconX } from "@/components/ui/icons";
import { ModelPill } from "./ModelPill";
import { shotName, type SideId } from "@/lib/computer/hybrid";
import { useAgent } from "./AgentProvider";
import { prepareImage, refuseFile, type PendingImage } from "./image-prep";
import { MentionChips, MentionMenu, useMentions } from "./Mentions";
import { PromptBox, type GridLink } from "./PromptBox";
import { addCell, compose, keyOf, letterOf, plusSpots, reading, removeCell, roomFor, span, type Cell, type Dir } from "./idea-grid";

const ACCEPT = "image/png,image/jpeg,image/webp,image/gif";
interface Box { text: string; images: PendingImage[]; busy: number }
const EMPTY: Box = { text: "", images: [], busy: 0 };
const ORIGIN: Cell = { r: 0, c: 0 };

/** One more app: its words or link, an @winner, and up to two screenshots. Enter sends the whole grid. */
function ExtraBox({ letter, box, room, born, onText, onFiles, onRemoveImage, onClose, onEnter, disabled, menuAlign }: {
  letter: SideId; box: Box; room: number; born: Dir | null; disabled: boolean; menuAlign: "left" | "right";
  onText: (t: string) => void; onFiles: (f: File[]) => void; onRemoveImage: (id: string) => void; onClose: () => void; onEnter: () => void;
}) {
  const file = useRef<HTMLInputElement>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const mention = useMentions(area, box.text, onText);
  const take = (list: FileList | null | undefined) => {
    const files = [...(list ?? [])].filter((f) => f.type.startsWith("image/"));
    if (files.length) onFiles(files);
  };
  return (
    <div
      className={`bone-frame flex h-full min-h-[11rem] flex-col px-4 py-1 ${born === "right" ? "idea-in-right" : born === "down" ? "idea-in-down" : ""}`}
      data-testid={`idea-box-${letter}`}
      onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) e.preventDefault(); }}
      onDrop={(e) => { if (e.dataTransfer.files.length) { e.preventDefault(); take(e.dataTransfer.files); } }}
    >
      <div className="flex items-center px-1.5 pt-1">
        <p className="flex-1 text-[12px] font-medium uppercase tracking-wide text-fg-dim">App {letter}</p>
        <button type="button" onClick={onClose} aria-label={`Close App ${letter}`} title="Close this box" className="press grid size-6 place-items-center rounded-full text-fg-dim hover:bg-surface-2 hover:text-fg"><IconX className="size-3.5" /></button>
      </div>
      <div className="relative flex flex-1 flex-col">
        <MentionMenu m={mention} below align={menuAlign} />
        <textarea
          ref={area}
          autoFocus
          value={box.text}
          onChange={(e) => { onText(e.target.value); mention.sync(); }}
          onSelect={mention.sync}
          onKeyDown={(e) => { if (mention.onKeyDown(e)) return; if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); onEnter(); } }}
          onPaste={(e) => { if (e.clipboardData.files.length) { e.preventDefault(); take(e.clipboardData.files); } }}
          rows={3}
          maxLength={760}
          disabled={disabled}
          aria-label={`App ${letter}: what it does, or its link`}
          placeholder="Another app: what it does, its link, or @ a Kiroween winner. Drop or paste screenshots…"
          className="block min-h-[4.5rem] w-full flex-1 resize-none bg-transparent px-1.5 py-1 text-[16px] text-fg outline-none placeholder:text-fg-muted"
        />
      </div>
      <MentionChips text={box.text} />
      <div className="mt-1 flex items-center gap-1.5 pb-1">
        <input ref={file} type="file" accept={ACCEPT} multiple hidden onChange={(e) => { take(e.target.files); e.target.value = ""; }} />
        <button type="button" onClick={() => file.current?.click()} disabled={disabled || room <= 0} aria-label={`Add a screenshot of App ${letter}`} title={room <= 0 ? "At most 2 screenshots per app and 4 in all" : "Add a screenshot"} className="press grid size-9 place-items-center rounded-full text-fg-muted hover:bg-surface-2 hover:text-fg disabled:opacity-40"><IconPlus className="size-[18px]" /></button>
        <button type="button" onClick={mention.openHere} disabled={disabled} aria-label={`Mention a Kiroween winner for App ${letter}`} title="Use a past Kiroween winner as this app" className="press grid size-9 place-items-center rounded-full text-[17px] text-fg-muted hover:bg-surface-2 hover:text-fg disabled:opacity-40">@</button>
        <ul className="flex gap-1.5">
          {box.images.map((s, i) => (
            <li key={s.id} className="chip-in relative size-12 overflow-hidden rounded-lg border border-line" title={shotName(letter, i)}>
              <img src={s.url} alt={shotName(letter, i)} className="size-full object-cover" />
              <button type="button" onClick={() => onRemoveImage(s.id)} aria-label={`Remove screenshot ${i + 1} of App ${letter}`} className="absolute right-0.5 top-0.5 grid size-4 place-items-center rounded-full bg-black/70 text-fg"><IconX className="size-2.5" /></button>
            </li>
          ))}
          {Array.from({ length: box.busy }, (_, i) => <li key={`b${i}`} className="shimmer size-12 rounded-lg border border-line" aria-busy="true" />)}
        </ul>
      </div>
    </div>
  );
}

/** The + on a box's right edge or bottom edge: opens another box there. */
function Plus({ dir, onClick, disabled }: { dir: Dir; onClick: () => void; disabled: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} data-testid={`idea-plus-${dir}`}
      aria-label={dir === "right" ? "Add another app to the right" : "Add another app below"} title="Add another app: they are built as one hybrid"
      className={`idea-plus chip-in absolute z-10 grid size-9 place-items-center rounded-full border border-bone-line bg-[#14110f] text-fg-muted shadow-[0_0_0_4px_#0c0d0f] hover:border-[#7a2430] hover:text-fg disabled:opacity-40 ${dir === "right" ? "-right-[34px] top-1/2 -translate-y-1/2" : "-bottom-[34px] left-1/2 -translate-x-1/2"}`}>
      <IconPlus className="size-4" />
    </button>
  );
}

/**
 * The home screen's prompt box, and the idea grid around it: a + on its right edge and one on its bottom edge each open another box there,
 * every new box offers its own + in turn, up to 2 rows by 3 columns. Every box is one app; two or more are built as one hybrid of them all.
 * Battle and Loop show the prompt box alone (the other boxes keep what they hold for when chat comes back).
 */
export function IdeaGrid({ placeholder, onCols }: { placeholder?: string; onCols?: (cols: number) => void }) {
  const { mode, busy, images, model, setModel, helper, setHelper, stop } = useAgent();
  const chat = mode.kind === "chat";
  const [cells, setCells] = useState<Cell[]>([ORIGIN]);
  const [boxes, setBoxes] = useState<Record<string, Box>>({});
  const [born, setBorn] = useState<Record<string, Dir>>({});
  const [why, setWhy] = useState<string | null>(null);
  const submit = useRef<(() => void) | null>(null);
  const shown = chat ? cells : [ORIGIN];
  const others = shown.filter((x) => keyOf(x) !== keyOf(ORIGIN));
  const { cols, rows } = span(shown);
  const spots = chat ? plusSpots(shown) : [];
  const total = images.length + others.reduce((n, x) => n + (boxes[keyOf(x)]?.images.length ?? 0) + (boxes[keyOf(x)]?.busy ?? 0), 0);
  // the home screen widens with the columns, so three boxes side by side are each still a usable size
  useEffect(() => { onCols?.(cols); }, [cols, onCols]);

  const set = (k: string, f: (b: Box) => Box) => setBoxes((all) => ({ ...all, [k]: f(all[k] ?? EMPTY) }));
  const open = (from: Cell, dir: Dir) => {
    const next = addCell(cells, from, dir);
    const added = next.find((x) => !cells.some((y) => keyOf(y) === keyOf(x)));
    if (!added) return;
    setBorn((b) => ({ ...b, [keyOf(added)]: dir }));
    setCells(next);
  };
  const close = (x: Cell) => {
    setCells((c) => removeCell(c, x));
    setBoxes((all) => Object.fromEntries(Object.entries(all).filter(([k]) => k !== keyOf(x))));
  };
  const addFiles = async (k: string, files: File[]) => {
    const room = roomFor({ images: boxes[k]?.images ?? [], busy: boxes[k]?.busy ?? 0 }, total);
    const take = files.slice(0, room);
    for (const f of take) { const no = refuseFile(f, 0); if (no) { setWhy(no); return; } }
    if (!take.length) { setWhy("At most 2 screenshots per app, and 4 in all."); return; }
    setWhy(null);
    set(k, (b) => ({ ...b, busy: b.busy + take.length }));
    for (const f of take) {
      try {
        const img = await prepareImage(f);
        set(k, (b) => ({ ...b, images: [...b.images, img], busy: b.busy - 1 }));
      } catch (e) {
        setWhy(e instanceof Error ? e.message : "That screenshot could not be added.");
        set(k, (b) => ({ ...b, busy: b.busy - 1 }));
      }
    }
  };

  const link: GridLink | undefined = !chat || others.length === 0 ? undefined : {
    compose: (text, mainImages) => compose([{ cell: ORIGIN, content: { text, images: mainImages } }, ...others.map((x) => ({ cell: x, content: boxes[keyOf(x)] ?? EMPTY }))]),
    ready: others.some((x) => { const b = boxes[keyOf(x)]; return !!b && b.busy === 0 && (b.text.trim().length >= 2 || b.images.length > 0); }) && others.every((x) => (boxes[keyOf(x)]?.busy ?? 0) === 0),
    clear: () => { setBoxes({}); setCells([ORIGIN]); setBorn({}); setWhy(null); },
    label: `App ${letterOf(shown, ORIGIN)}`,
    room: roomFor({ images }, total),
    submit,
    shared: true,
  };

  const plusFor = (x: Cell) => spots.filter((s) => keyOf(s.from) === keyOf(x));
  const edge = { right: spots.some((s) => s.dir === "right" && s.from.c === cols - 1), down: spots.some((s) => s.dir === "down" && s.from.r === rows - 1) };
  return (
    <div className={`w-full ${edge.right ? "pr-10" : ""} ${edge.down ? "pb-10" : ""}`} data-testid="idea-grid" data-boxes={shown.length}>
      {link && (
        // one bar for every box, at the top centre, so the model menu always has room on both sides and is never under a box
        <div className="relative z-40 mb-4 flex items-center justify-center gap-2" data-testid="idea-grid-bar">
          <span className="text-[12.5px] text-fg-dim">{shown.length} apps, one hybrid</span>
          <ModelPill value={model} onChange={setModel} helper={helper} onHelper={setHelper} disabled={busy} />
          {busy ? (
            <button type="button" onClick={stop} aria-label="Stop" className="press grid size-9 place-items-center rounded-full bg-surface-2 text-fg hover:bg-line"><IconStop className="size-4" /></button>
          ) : (
            <button type="button" onClick={() => submit.current?.()} aria-label="Send all the boxes" title="Build one hybrid of every box that says something" data-testid="idea-grid-send"
              className="press grid size-9 place-items-center rounded-full bg-fg text-canvas hover:bg-fg-strong disabled:cursor-not-allowed disabled:bg-send-idle disabled:text-fg-muted"><IconArrowUp className="size-[18px]" /></button>
          )}
        </div>
      )}
      <div className="grid gap-8" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
        {reading(shown).map((x) => {
          const k = keyOf(x);
          const main = k === keyOf(ORIGIN);
          return (
            // the box being typed in sits above its neighbours, so its winners list is never covered by the box below or beside it
            <div key={k} className="relative focus-within:z-30" style={{ gridRow: x.r + 1, gridColumn: x.c + 1 }}>
              {main ? (
                <PromptBox variant="hero" placeholder={placeholder} grid={link} />
              ) : (
                <ExtraBox letter={letterOf(shown, x)} box={boxes[k] ?? EMPTY} born={born[k] ?? null} disabled={busy} menuAlign={cols > 1 && x.c === cols - 1 ? "right" : "left"}
                  room={roomFor({ images: boxes[k]?.images ?? [], busy: boxes[k]?.busy ?? 0 }, total)}
                  onText={(t) => set(k, (b) => ({ ...b, text: t }))} onFiles={(f) => void addFiles(k, f)}
                  onRemoveImage={(id) => set(k, (b) => ({ ...b, images: b.images.filter((i) => i.id !== id) }))}
                  onClose={() => close(x)} onEnter={() => submit.current?.()} />
              )}
              {plusFor(x).map((s) => <Plus key={s.dir} dir={s.dir} disabled={busy} onClick={() => open(x, s.dir)} />)}
            </div>
          );
        })}
      </div>
      {why && <p role="alert" className="mt-2 px-2 text-[12.5px] text-bad">{why}</p>}
      {chat && others.length > 0 && <p className="mt-2 px-2 text-[12.5px] text-fg-dim" data-testid="idea-grid-note">{shown.length} boxes: every one with words or a screenshot becomes part of one hybrid app.</p>}
    </div>
  );
}
