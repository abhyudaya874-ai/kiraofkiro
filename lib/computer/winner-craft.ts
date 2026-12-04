import type { RecipeId } from "./craft";

/**
 * For each 2025 Kiroween winner (lib/computer/winners.ts): the moment a rebuild must get right to feel like the winner, as a person would see
 * it on screen, and the recipes from lib/computer/craft.ts that build it. The moments come from each winner's mechanic in its write-up; they
 * describe the target for the rebuild, not a claim about the original's exact pixels. A test checks every winner has one and every recipe exists.
 */
export interface WinnerCraft {
  moment: string;
  recipes: RecipeId[];
}

const c = (moment: string, ...recipes: RecipeId[]): WinnerCraft => ({ moment, recipes });

export const WINNER_CRAFT: Readonly<Record<string, WinnerCraft>> = {
  interactionkit: c("the webcam fills the stage with the hand skeleton drawn live on top; a pinch slices a pumpkin with a burst and the sum and score change at once", "camera", "game", "audio"),
  unitset: c("a three-pane studio: a sketch canvas on the left, the live generated screen in the middle, a style panel on the right that restyles it instantly", "ai", "save", "motion"),
  spookbnb: c("a clean, bright rental grid (photo cards, price, rating) that a dark-mode switch turns into a haunted cabin: the page goes black and a cursor flashlight reveals four hidden puzzle fragments", "flashlight", "audio", "save"),
  faxi: c("a fax machine on screen: draw or upload a handwritten sheet, watch it feed through with a scan line and a modem sound, then a printed fax with the answer slides out", "device", "ai", "audio"),
  rumornet: c("a feed of posts beside a live network graph where bot clusters pulse red; each post opens a forensic card with a verdict, its reasons and a confidence bar", "ai", "chart", "motion"),
  impulsekit: c("one big stimulus in the centre on a steady beat: Space for GO, hold back for NO-GO, instant colour feedback, a reaction-time chart, and three themes switched on the same engine", "game", "chart", "save"),
  seance: c("a dark world map of glowing countries; a click opens a leather book whose pages flip, one folklore question each, and a wrong answer flips you back a page", "map", "book", "audio"),
  worldnotes: c("walk a 3D scene, click to drop a glowing treat with a note, and share a viewer link that shows the same treats read-only", "three", "save"),
  bluekai: c("a 240x320 flip-phone screen inside a drawn phone body: a feed you move through with the D-pad (arrows, Enter, soft keys) and a highlighted focus row", "device", "save"),
  donutamagotchi: c("a pixel donut pet in a small device frame whose mood, colour and animation follow an auction price ticking down on a chart beside it", "device", "chart", "save"),
  typetodeath: c("a dark 3D corridor with a monster at the end: typing the words on screen pushes it back, and every blink seen by the webcam lets it lunge closer with a sound", "camera", "three", "audio"),
  splice: c("paste an OpenAPI spec on the left; an endpoint explorer with try-it buttons against a mock in the middle; the generated TypeScript client on the right", "save", "terminal"),
  zombieblaster: c("an 8-bit arcade: pixel zombies shuffle in, each labelled as an unused cloud identity, and shooting one pops a 'quarantined' toast and the score", "game", "audio", "celebrate"),
  frankenbook: c("fill in mad-lib blanks, then a storybook opens with an illustrated page per scene, read aloud with each word lit as it is spoken", "book", "speech", "ai"),
  prankix: c("a party lobby with a big seed code, player avatars and six bright game tiles; generating a new game deals a card with its rules", "ai", "celebrate", "motion"),
  lowkeygenius: c("type a topic and get a syllabus sidebar, a lesson pane, flashcards that flip and a quiz marked at once; an audiobook button reads the lesson aloud", "ai", "speech", "save"),
  hinters: c("a tutor chat that only gives hints: a hint ladder (nudge, clue, almost) and a 'show the answer' button that stays locked", "ai", "save"),
  darkledger: c("a green-on-black mainframe terminal running the COBOL payroll, then a modern payout panel where each payslip becomes a USDC transfer with its status", "terminal", "chart"),
  chimera: c("a monster face that listens (a mic button with a glowing ring), digs through a sample inbox and photo pile, and answers aloud with the memory it found", "listen", "speech", "ai"),
  sentinel: c("drop a capture file and packets drift across a dark field as ghosts, wraiths and revenants sized by their anomaly score, beside a gothic insight panel", "motion", "chart", "ai"),
  hauntedhouse: c("a 3D front door: knock three times (three clicks, a knock sound each) and it swings open into a random mini-game room", "three", "audio", "game"),
  eliza: c("a 1966 green terminal where ELIZA answers by her rules; a 'spectral' switch adds glitch and fog while an AI may speak only through her patterns", "terminal", "ai", "motion"),
  hauntedportfolio: c("a graveyard where each project is a tombstone you open, a seance about page, and an Ouija contact form whose planchette glides to spell the reply", "motion", "audio", "game"),
  exorcist: c("files appear as ghosts, demons and zombies on a dark grid; picking one starts a turn-based encounter with HP bars and a spell log", "game", "audio", "celebrate"),
  champa: c("one inbox column merged from mail, chat and calendar with priority tags, action items on the right, and a smart reply you approve before it sends", "ai", "save"),
  strangler: c("a legacy PHP file tree on the left, an analysis map in the middle, the generated FastAPI routes on the right with a gateway switch per route", "ai", "board"),
  grimrepo: c("a moonlit graveyard where every file is a tombstone that cracks with age and every open issue rises from the ground as an undead you can click", "motion", "audio"),
  poltergeist: c("point it at a page and watch the poltergeist click, type and flood forms in a framed preview while a stability score and an error log fill in", "chart", "motion"),
  geospirits: c("build a GeoCities-style page (marquee, tiled background, hit counter), then pin it to a real place on a map of glowing pins", "map", "retro", "save"),
  ghostpipes: c("a node canvas: drag source, filter and output nodes, wire them with curved cables, and watch items flow through as glowing dots", "board", "save", "motion"),
  specterflow: c("a spec folder as a haunted board: tasks are cards in graveyard columns, requirements read like a grimoire, and finishing a task releases a ghost", "board", "celebrate", "save"),
  chimeramatrix: c("drop a video and get title ideas, thumbnail picks from its frames, tags, and a predicted-views chart against past uploads", "ai", "chart"),
  zintro: c("answer three questions about a small business and a finished microsite builds itself in a live preview, with themes to switch", "ai", "save", "motion"),
  fixit: c("a friendly ghost asks what is broken, you pick beginner, handy or pro, and it walks a step-by-step fix with checkboxes", "ai", "save"),
  protege: c("you teach on a canvas; the AI student raises its hand with questions and flags any claim your source does not back up", "ai", "save"),
  necromaniac: c("a 3D model on a dark stage that glitches, with red particles, film grain, flicker and a timed jump scare", "three", "audio", "motion"),
  caps: c("an extension popup and the test page it changes, side by side, with an end-to-end test list that turns green as each check passes", "save", "celebrate"),
  prm: c("a YAML protocol on the left, generated parsers in four language tabs, and a live packet simulator that shows each field decoded", "terminal", "chart"),
  timejournal: c("a journal whose new entries arrive from the future with a typewriter effect, rewrite earlier pages before your eyes, and branch into a timeline tree", "book", "save", "motion"),
  mspaint: c("pixel-perfect Windows 95 Paint: tool palette, colour box, canvas, and a Clippy with a speech bubble who critiques what you draw", "retro", "ai", "save"),
  eerieweather: c("a haunted house floating in a sky that follows the real weather where you are: rain, fog, lightning flashes with thunder, day or night", "weather", "three", "audio"),
  agileplanning: c("a planning-poker table: the issue card in the middle, face-down vote cards that flip together, and the team's average", "board", "save", "celebrate"),
  necroos: c("a Windows 95 desktop with icons, a Start menu and windows that slowly become possessed: glitching, moving by themselves, typing messages", "retro", "audio", "motion"),
  mairucli: c("a terminal where a dangerous command is stopped by an ASCII-art Halloween lesson that explains why, while safe commands run", "terminal"),
  legacystudio: c("three chambers in tabs: legacy code analysis, SOAP to REST with OpenAPI, jQuery to React, each with a before and after", "ai"),
  zombieie: c("Internet Explorer 6 in a Windows 95 window, with toolbars, a haunted home page, an AI bug-exorcist pane and a blue-screen easter egg", "retro", "ai"),
  horrormovies: c("a poster wall of horror films with stacked filter chips (decade, subgenre, mood) and a 'merge two films' recommendation", "images", "save"),
  debatemaster: c("a debate stage: your mic, a round timer, the opponent's rebuttal spoken aloud, and a ten-metric score card after each round", "listen", "speech", "chart"),
  soulful: c("a focus timer; on each break lost souls drift onto the screen and you guide each to a light with the cursor", "game", "motion", "save"),
  spookystylist: c("a fortune-teller chat with a crystal ball; after a few questions the ball reveals your costume as a card with a picture", "ai", "images", "motion"),
  deathdealer: c("register a soul on an infernal form, then a hell ticket prints with the name and a 6:66 countdown", "motion", "audio"),
  codecanvas: c("a repository as a canvas of function bubbles with animated call lines, and an AI explanation when you click one", "ai", "motion"),
  spamrescue: c("a spam folder with a rescue score per mail: real leads glow and move to the inbox in one click", "ai", "save"),
  agentskeleton: c("one agent core with two faces, a compliance reviewer and a travel planner, switched by tabs on the same chat layout", "ai"),
  ghostinthecode: c("a kid-friendly code editor with a talking ghost that points at the bug line, speaks a hint, and awards a badge when the code runs", "speech", "celebrate", "ai"),
  studybuddy: c("paste notes and get them back as a short spooky story and a quiz, with XP, a level and badges", "ai", "celebrate", "save"),
  promptbrain: c("a raw prompt on the left, the remembered project context as chips, and the enriched prompt on the right with what was added highlighted", "ai", "save"),
  symphony: c("paste code and hear it: each function a note, quality as harmony, a bug a sour chord, with a waveform that pulses", "audio", "chart"),
  kiromotivate: c("a daily motivation card that flips in with a spooky line, and an idea-name generator with copy buttons", "ai", "motion", "save"),
  agapai: c("a builder for branded AI assistants: name, colours and documents, a live preview of the chat widget, and usage charts", "ai", "chart", "save"),
};
