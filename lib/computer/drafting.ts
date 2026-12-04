import { PAL_NAMES } from "./pals";

/**
 * What an agent is writing right now, read from the part of its JSON reply that has arrived. A reply that holds a whole file (a write action)
 * can take a minute to stream; without this the screen shows nothing between the thinking and the finished action. Pure, client-safe.
 */
export interface Draft {
  label: string;
  /** Characters of the reply so far (of the file's content, for a write). */
  chars: number;
}

const field = (text: string, name: string): string | null => {
  const m = new RegExp(`"${name}"\\s*:\\s*"((?:[^"\\\\]|\\\\.){0,240})`).exec(text);
  return m ? m[1].replace(/\\n/g, " ").replace(/\\(.)/g, "$1").trim() : null;
};
/** Chars of a string field that is still being written (escapes count once). */
const openLength = (text: string, name: string): number => {
  const m = new RegExp(`"${name}"\\s*:\\s*"`).exec(text);
  if (!m) return 0;
  const rest = text.slice(m.index + m[0].length);
  let n = 0;
  for (let i = 0; i < rest.length; i++) {
    if (rest[i] === "\\") { i++; n++; continue; }
    if (rest[i] === '"') break;
    n++;
  }
  return n;
};
const short = (s: string, n = 60) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const TEAM: Record<string, string> = { research: PAL_NAMES.research, browser: PAL_NAMES.browser, terminal: PAL_NAMES.terminal, promise: PAL_NAMES.promise, rival: PAL_NAMES.rival, situation: PAL_NAMES.situation };

/** Pure. A label and a size for a partial reply. Never throws; an unreadable start is "Deciding the next step". */
export function peekDraft(text: string): Draft {
  const action = field(text, "action");
  const all = text.length;
  switch (action) {
    case "write": {
      const path = field(text, "path");
      return { label: path ? `Writing ${short(path, 48)}` : "Writing a file", chars: openLength(text, "content") || all };
    }
    case "run": {
      const cmd = field(text, "command");
      return { label: cmd ? `Typing a command: ${short(cmd, 48)}` : "Typing a command", chars: all };
    }
    case "serve": return { label: "Starting a server", chars: all };
    case "file": case "read": return { label: "Opening a file", chars: all };
    case "spawn": {
      const name = field(text, "name");
      return { label: name ? `Creating ${short(name, 30)}` : "Creating a shinigami", chars: openLength(text, "task") || all };
    }
    case "consult": return { label: "Asking another shinigami", chars: all };
    case "delegate": {
      const who = TEAM[field(text, "agent") ?? ""];
      return { label: who ? `Writing a task for ${who}` : "Writing a task", chars: openLength(text, "task") || all };
    }
    case "answer": return { label: "Writing the answer", chars: openLength(text, "text") || all };
    case "finish": return { label: "Writing what it did", chars: openLength(text, "summary") || all };
    case "blueprint": return { label: "Sketching what to build", chars: all };
    case "look": return { label: "Getting ready to look at the page", chars: all };
    case "camera": return { label: "Getting ready to test the camera", chars: all };
    case "search": return { label: "Choosing what to search", chars: all };
    case "click": case "type": case "goto": case "scroll": case "key": return { label: "Choosing the next move in the browser", chars: all };
    default: return { label: "Deciding the next step", chars: all };
  }
}
