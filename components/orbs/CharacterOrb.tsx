"use client";
import { memo, useEffect, useId, useMemo, useRef } from "react";
import { cn } from "@/lib/utils";
import { CHARACTERS, aim, blinkGap, eyeOffset, eyesFor, orbSrc, type CharacterId, type EyeMode, type EyeSpec, type Look } from "./characters";
import { blinkAmount, lookAt } from "./gaze";
import { glanceEvery, moodLook, squint, type Mood } from "./mood";
import { POINTER_IDLE_MS, pointer, subscribePointer } from "./pointer";

const V = 1000; // the SVG is drawn on a 1000 x 1000 box laid exactly over the picture

/** One eye, drawn at its anchor. `move` is the part that follows the look; `lid` closes for a blink. */
function Eye({ e, i, ids, moveRef, lidRef }: { e: EyeSpec; i: number; ids: { blur: string; glow: string }; moveRef: (el: SVGGElement | null) => void; lidRef: (el: SVGGElement | null) => void }) {
  const s = e.scale ?? 1;
  const w = e.w * V * s;
  const h = e.h * V * s;
  const sw = Math.max(4, w * 0.08);
  const pr = ((e.pupilSize ?? 0.35) * Math.min(w, h)) / 2;
  return (
    <g transform={`translate(${e.x * V} ${e.y * V}) rotate(${e.tilt ?? 0})`}>
      {e.under && !e.shine && <ellipse cx={0} cy={h * 0.1} rx={w * 0.95} ry={h * 0.66} fill={e.under} opacity={0.6} filter={`url(#${ids.blur})`} />}
      {e.glow && e.kind === "capsule" && !e.shine && <ellipse cx={0} cy={h * 0.2} rx={w * 0.85} ry={h * 0.55} fill={e.glow} opacity={0.4} filter={`url(#${ids.blur})`} />}
      {e.shine && e.glow && (
        // lit from inside: a wide soft light on the face, and a tight halo hugging the eye
        <>
          <ellipse rx={w * 1.9} ry={h * 1.15} fill={e.glow} opacity={0.42} filter={`url(#${ids.blur})`} className="eye-lit" />
          <ellipse rx={w * 0.95} ry={h * 0.72} fill={e.glow} opacity={0.8} filter={`url(#${ids.blur})`} />
        </>
      )}
      {e.kind === "socket" && <ellipse rx={w * 0.62} ry={h * 0.62} fill={e.glow} opacity={0.28} filter={`url(#${ids.blur})`} className="char-pulse" />}
      <g ref={lidRef}>
        {e.kind === "capsule" && (
          <g ref={moveRef}>
            <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={w / 2} fill={e.shine ? `url(#${ids.glow}-${i})` : e.fill} />
            {e.shine && <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={w / 2} fill="none" stroke={e.shine} strokeOpacity={0.55} strokeWidth={Math.max(2, w * 0.06)} />}
            {e.glint && <circle cx={w * 0.14} cy={-h * 0.24} r={w * (e.shine ? 0.2 : 0.17)} fill={e.glint} opacity={0.92} />}
            {e.shine && e.glint && <circle cx={-w * 0.16} cy={h * 0.22} r={w * 0.08} fill={e.glint} opacity={0.55} />}
          </g>
        )}
        {e.kind === "round" && e.shine && (
          <g ref={moveRef}>
            <ellipse rx={w / 2} ry={h / 2} fill={`url(#${ids.glow}-${i})`} />
            {e.glint && <circle cx={w * 0.16} cy={-h * 0.18} r={Math.min(w, h) * 0.16} fill={e.glint} opacity={0.92} />}
            {e.glint && <circle cx={-w * 0.14} cy={h * 0.16} r={Math.min(w, h) * 0.07} fill={e.glint} opacity={0.55} />}
          </g>
        )}
        {e.kind === "round" && !e.shine && (
          <>
            <ellipse rx={w / 2} ry={h / 2} fill={e.fill} stroke={e.ring} strokeWidth={e.ring ? sw : 0} />
            <g ref={moveRef}>
              <circle r={pr} fill={e.pupil ?? "#0b0c0e"} />
              <circle cx={pr * 0.38} cy={-pr * 0.38} r={Math.max(3, pr * 0.3)} fill="#ffffff" opacity={0.75} />
            </g>
          </>
        )}
        {e.kind === "socket" && (
          <>
            <ellipse rx={w / 2} ry={h / 2} fill={e.fill} />
            <g ref={moveRef}>
              <circle r={Math.min(w, h) * 0.3} fill={`url(#${ids.glow}-${i})`} className="char-pulse" />
              <circle r={Math.min(w, h) * 0.08} fill="#ffd2c4" />
            </g>
          </>
        )}
        {e.kind === "gem" && (
          <>
            <polygon points={gem(w, h)} fill={e.fill} stroke={e.ring} strokeWidth={e.ring ? sw : 0} strokeLinejoin="round" />
            <path d={`M${-w * 0.5} 0 L${w * 0.5} 0 M0 ${-h * 0.5} L0 ${h * 0.5} M${-w * 0.3} ${-h * 0.32} L${w * 0.3} ${h * 0.32} M${w * 0.3} ${-h * 0.32} L${-w * 0.3} ${h * 0.32}`} stroke="#9fb4bf" strokeWidth={sw * 0.35} opacity={0.6} />
            <g ref={moveRef}>
              <circle r={Math.min(w, h) * 0.14} fill="#ffffff" />
              <circle r={Math.min(w, h) * 0.3} fill="#ffffff" opacity={0.25} />
            </g>
          </>
        )}
        {e.kind === "hole" && (
          <g ref={moveRef}>
            <ellipse rx={w / 2} ry={h / 2} fill={e.fill} />
            <ellipse rx={w * 0.62} ry={h * 0.62} fill="none" stroke={e.ring ?? "#151519"} strokeWidth={sw * 0.9} strokeDasharray={`${w * 0.16} ${w * 0.12}`} />
          </g>
        )}
      </g>
      {e.kind === "socket" && (
        <defs>
          <radialGradient id={`${ids.glow}-${i}`}>
            <stop offset="0%" stopColor="#ffb39c" />
            <stop offset="45%" stopColor={e.glow} />
            <stop offset="100%" stopColor={e.glow} stopOpacity={0} />
          </radialGradient>
        </defs>
      )}
      {e.shine && e.kind !== "socket" && (
        <defs>
          {/* the light sits a little above centre, the way a lit eye catches it */}
          <radialGradient id={`${ids.glow}-${i}`} cx="50%" cy="42%" r="62%">
            <stop offset="0%" stopColor={e.shine} />
            <stop offset="55%" stopColor={e.fill} />
            <stop offset="100%" stopColor={e.ring ?? e.fill} />
          </radialGradient>
        </defs>
      )}
    </g>
  );
}

/** Pure. An eight-sided cut stone. */
function gem(w: number, h: number): string {
  const a = w / 2;
  const b = h / 2;
  return [[-a * 0.45, -b], [a * 0.45, -b], [a, -b * 0.4], [a, b * 0.4], [a * 0.45, b], [-a * 0.45, b], [-a, b * 0.4], [-a, -b * 0.4]].map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
}

/** Soichiro's glasses: thin frames over both eyes and a bridge. They stay still while the eyes move behind them. */
function Glasses({ eyes }: { eyes: EyeSpec[] }) {
  if (eyes.length < 2) return null;
  const [a, b] = eyes;
  const fw = a.w * V * 2.9;
  const fh = a.h * V * 1.6;
  const y = a.y * V;
  return (
    <g fill="#f4efea" fillOpacity={0.07} stroke="#8b6a3c" strokeWidth={9}>
      <rect x={a.x * V - fw / 2} y={y - fh / 2} width={fw} height={fh} rx={fh * 0.32} />
      <rect x={b.x * V - fw / 2} y={y - fh / 2} width={fw} height={fh} rx={fh * 0.32} />
      <path d={`M${a.x * V + fw / 2} ${y - fh * 0.12} Q${V / 2} ${y - fh * 0.34} ${b.x * V - fw / 2} ${y - fh * 0.12}`} fill="none" />
    </g>
  );
}

/**
 * A Death Note character as an orb: its picture, and eyes drawn over the blank face plate that follow the pointer (or look around by themselves
 * when nothing steers them, where depends on the mood), each with the character's own colours and way of moving. Frames run only while visible
 * and stop under reduced motion.
 */
export const CharacterOrb = memo(function CharacterOrb({ character, size, mood = "idle", interactive = true, className, tint = 0, glow = false, bob = false, label, eyeMode = "normal" }: {
  character: CharacterId;
  size: number;
  mood?: Mood;
  interactive?: boolean;
  className?: string;
  /** Hue turn in degrees for the picture (the nameless shinigami). */
  tint?: number;
  /** A soft halo in the character's accent (a winner, a champion). */
  glow?: boolean;
  /** Floats gently, for an agent that is working. */
  bob?: boolean;
  label?: string;
  /** Kira's red flash, or the red shinigami eyes after the eye deal (humans only). */
  eyeMode?: EyeMode;
}) {
  const c = CHARACTERS[character];
  const eyes = useMemo(() => eyesFor(c, eyeMode), [c, eyeMode]);
  const root = useRef<HTMLSpanElement>(null);
  const moves = useRef<(SVGGElement | null)[]>([]);
  const lids = useRef<(SVGGElement | null)[]>([]);
  const moodRef = useRef(mood);
  moodRef.current = mood;
  const interactiveRef = useRef(interactive);
  interactiveRef.current = interactive;
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const ids = { blur: `cb${uid}`, glow: `cg${uid}` };

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const m = c.motion;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const look: Look = { x: m.rest?.x ?? 0, y: m.rest?.y ?? 0 };
    const glance: Look = { x: 0, y: 0 };
    const jitter: Look = { x: 0, y: 0 };
    let clock = 0;
    let last = 0;
    let raf = 0;
    let visible = true;
    let nextGlance = 400 + Math.random() * 900;
    let nextJitter = 0;
    let nextBlink = blinkGap(m.blink, Math.random());
    let blinkAt = -10_000;

    const paint = (blink: number) => {
      const shut = Math.min(1, Math.max(blink, squint(moodRef.current) + (m.squint ?? 0)));
      eyes.forEach((e, i) => {
        const o = eyeOffset(e, m, look);
        moves.current[i]?.setAttribute("transform", `translate(${(o.dx * V).toFixed(1)} ${(o.dy * V).toFixed(1)})`);
        lids.current[i]?.setAttribute("transform", `scale(1 ${(1 - shut * 0.9).toFixed(3)})`);
      });
    };

    const tick = (now: number) => {
      raf = 0;
      const dt = Math.min(50, Math.max(0, now - last));
      last = now;
      const live = visible && !mq.matches && document.visibilityState !== "hidden";
      if (live) clock += dt;
      const steering = interactiveRef.current && now - pointer.at < POINTER_IDLE_MS;
      if (!steering && live && clock >= nextGlance) {
        const g = moodLook(moodRef.current, Math.random(), Math.random());
        glance.x = Math.random() < 0.3 ? 0 : g.x;
        glance.y = Math.random() < 0.3 ? 0 : g.y;
        const [lo, hi] = glanceEvery(moodRef.current);
        nextGlance = clock + lo + Math.random() * (hi - lo);
      }
      if (m.jitter && live && clock >= nextJitter) {
        jitter.x = Math.random() * 2 - 1;
        jitter.y = Math.random() * 2 - 1;
        nextJitter = clock + 90 + Math.random() * 160;
      }
      const goal = mq.matches ? { x: 0, y: 0 } : aim(m, steering ? lookAt(pointer, el.getBoundingClientRect()) : null, glance, jitter);
      const ease = live ? m.lag : 1;
      look.x += (goal.x - look.x) * ease;
      look.y += (goal.y - look.y) * ease;
      if (!mq.matches && nextBlink !== null && clock >= nextBlink) {
        blinkAt = clock;
        nextBlink = clock + (blinkGap(m.blink, Math.random()) ?? 0);
      }
      paint(mq.matches || nextBlink === null ? 0 : blinkAmount((clock - blinkAt) / 1000));
      if (live) raf = requestAnimationFrame(tick);
    };
    const wake = () => {
      if (raf) return;
      last = performance.now();
      raf = requestAnimationFrame(tick);
    };
    const io = new IntersectionObserver(([entry]) => {
      visible = entry?.isIntersecting ?? true;
      wake();
    });
    io.observe(el);
    const unsub = subscribePointer(wake);
    document.addEventListener("visibilitychange", wake);
    mq.addEventListener("change", wake);
    paint(0);
    wake();
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      unsub();
      document.removeEventListener("visibilitychange", wake);
      mq.removeEventListener("change", wake);
    };
  }, [c, eyes]);

  return (
    <span ref={root} className={cn("relative inline-block shrink-0 align-middle", bob && "char-bob", eyeMode === "kira" && "kira-flash", className)} data-eyes={eyeMode} style={{ width: size, height: size }} role="img" aria-label={label ?? c.name} data-character={character} data-mood={mood}>
      {eyeMode !== "normal" && c.kind === "human" && <span aria-hidden className="kira-glow pointer-events-none absolute inset-[18%] rounded-full" />}
      {glow && <span aria-hidden className="absolute inset-[-8%] rounded-full" style={{ background: `radial-gradient(circle, ${c.accent}40 0%, transparent 66%)` }} />}
      <span aria-hidden className="absolute inset-0 bg-contain bg-center bg-no-repeat" style={{ backgroundImage: `url(${orbSrc(character)})`, ...(tint ? { filter: `hue-rotate(${tint}deg) saturate(1.25)` } : {}) }} />
      <svg aria-hidden viewBox={`0 0 ${V} ${V}`} className="pointer-events-none absolute inset-0 size-full overflow-visible">
        <defs>
          <filter id={ids.blur} x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation={14} /></filter>
        </defs>
        {eyes.map((e, i) => (
          <Eye key={`${eyeMode}-${i}`} e={e} i={i} ids={ids} moveRef={(n) => { moves.current[i] = n; }} lidRef={(n) => { lids.current[i] = n; }} />
        ))}
        {c.overlay === "glasses" && <Glasses eyes={c.eyes} />}
      </svg>
    </span>
  );
});
