import type { ModeKind } from "@/lib/arena/mode";

/**
 * What the home screen offers to try, for each mode. A good suggestion is one the mode can really show off:
 * - Chat: building. A Kiroween winner rebuilt or two of them combined (an @name), an app from a sentence, and the research and live-browser jobs
 *   that feed one. Clicking one starts it at once, so each is a job the team finishes alone.
 * - Battle: a question where methods can disagree and the web can settle it, so the teams defend different answers and the judge has evidence to weigh.
 * - Loop: a draft that is never right the first time, so each round has a weak point to attack.
 */
export interface Suggestion {
  text: string;
}

export const SUGGESTIONS_BY_MODE: Record<ModeKind, Suggestion[]> = {
  chat: [
    { text: "@spookbnb a rental site whose dark mode becomes a haunted cabin, with a flashlight that follows the cursor" },
    { text: "Combine @impulsekit and @seance into one game: a folklore reflex quiz where a wrong answer flips the page back" },
    { text: "Build a to-do app where a finished task is written into a notebook page and crossed out in red" },
    { text: "Rebuild @lowkeygenius so that any topic becomes a syllabus, flashcards and a quiz, in the voice of a shinigami tutor" },
    { text: "Research how the Kiroween winners handled webcam and gesture input, save the comparison as a CSV and chart it" },
    { text: "Build a tiny landing page for a haunted bakery in the terminal, serve it, and check it in the live browser" },
  ],
  battle: [
    { text: "Should a Kiroween demo use a webcam hand tracker or plain buttons? Which is more likely to work on a judge's laptop, and what would prove it?" },
    { text: "Is a one-file HTML app or a React app with an import map the safer way to ship a hackathon demo? Give the evidence." },
    { text: "Will a hosted free-tier AI API or an in-browser model give a steadier live demo? Compare speed, limits and ways each one fails." },
    { text: "Which is the stronger opening for a 90-second demo video: the finished app first, or the problem first? What do hackathon judges say?" },
    { text: "Could Near have caught Kira without Mello's help? Argue from what the story shows, and say what would change your mind." },
    { text: "Does a horror game scare more with sound or with visuals? Cite studies or developer write-ups." },
  ],
  loop: [
    { text: "Write the Devpost pitch for a haunted rental site, then sharpen it against the toughest judge's objection each round." },
    { text: "Design the first minute of a hand-gesture game, then hunt for its weakest moment in each round and fix it." },
    { text: "Draft a 90-second demo script for an AI app builder, then cut the sentence a judge would skim, one in each round." },
    { text: "Plan the screens of a to-do app written as a notebook, then attack the plan every round: a confusing flow, an empty state, a slow load." },
    { text: "Write the rules of a one-minute reflex game, then break them each round: cheats, ties, a player who never moves." },
    { text: "Pick a name for a Kiroween app and test it each round: pronunciation, a search clash, a bad pun in another language." },
  ],
};

/** What to say above the cards, so a person knows what makes a good Battle or Loop. Chat needs no explanation. */
export const SUGGESTION_CAPTION: Record<ModeKind, string> = {
  chat: "",
  battle: "Teams bet on opposite answers and a blind judge weighs the evidence. Pick a question the web can settle",
  loop: "Questions that get sharper every round: each round attacks the weakest point of the best answer so far",
};

export const suggestionsFor = (kind: ModeKind): Suggestion[] => SUGGESTIONS_BY_MODE[kind];

/** Pure. Whether clicking a suggestion starts it at once (a chat) or only fills the box (a Battle or Loop opens several cloud computers, so the person presses Enter). */
export const startsAtOnce = (kind: ModeKind): boolean => kind === "chat";
