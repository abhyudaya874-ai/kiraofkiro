import type { BlueprintCard } from "@/lib/computer/blueprint";
import type { Variant } from "../variants";

/**
 * What an app contest (every Battle and Loop kind but "research") shows while it runs: one board of entries (a team, a section a team wrote,
 * a round), groups the entries compete in (a section's duel), and a final result. The server sends them as CEvents; lib/computer/run.ts folds
 * them into the run, and components/arena/AppContestView.tsx draws the board. Client-safe, data only.
 */
export type EntryState = "waiting" | "building" | "checking" | "done" | "failed" | "stopped";

export interface CheckChip { id: string; must: boolean; ok: boolean | null }

/** A system design (System Design Battle). */
export interface DesignDoc {
  summary: string;
  dataModel: { entity: string; fields: string }[];
  apis: { route: string; does: string }[];
  components: string[];
  hosting: string;
  cost: string;
  failures: { what: string; mitigation: string }[];
  diagram: string;
  tasks: string[];
  defenses?: { attack: string; answer: string }[];
  scores?: { clarity: number; cost: number; scale: number; risk: number };
}

export interface AppEntry {
  id: string;
  title: string;
  /** "Team 2 · gpt-oss-120b": who made it. */
  team?: string;
  /** The duel or round it belongs to. */
  group?: string;
  state: EntryState;
  checks?: CheckChip[];
  /** 0 to 100. */
  score?: number;
  /** Same-origin URL of its screenshot. */
  shot?: string;
  /** Same-origin URL where the person opens it. */
  preview?: string;
  /** The judge's line, a persona's report, the change a round made, the latest step... */
  note?: string;
  /** Evolution: the variant it grew from, and whether it was kept or rolled back. */
  parent?: string;
  kept?: boolean;
  won?: boolean;
  /** Build vs Break: what this team does, and its points. */
  role?: "builder" | "attacker";
  points?: number;
  ms?: number;
  /** Load time and page weight (Stack Battle). */
  perf?: { loadMs: number; kb: number };
  blueprint?: BlueprintCard;
  design?: DesignDoc;
  /** The contender's conversation, for "Continue in chat". */
  session?: string;
  /** The folder of its build under /workspace (Continue in chat copies it). */
  entry?: string;
}

export interface AppGroup { id: string; title: string; winner?: string; why?: string; overruled?: boolean }

export interface AppFinal {
  text: string;
  winner?: string;
  preview?: string;
  shot?: string;
  /** For "Build this one" after a Blueprint or System Design Battle: the blueprint to build, or the message to send. */
  build?: { blueprint?: string; message?: string };
}

export interface AppContestInfo {
  /** Server-side id of this contest (screenshots and, for Section Duels, the fragments to re-merge). */
  id: string;
  variant: Variant;
  mode: "battle" | "loop";
  title: string;
  /** How the board is drawn. */
  layout: "columns" | "duels" | "timeline" | "scoreboard";
  /** What the person asked for (the blueprint's title when there is one). */
  about: string;
}

export interface AppContestState extends AppContestInfo {
  phase: string;
  entries: AppEntry[];
  groups: AppGroup[];
  final?: AppFinal;
}
