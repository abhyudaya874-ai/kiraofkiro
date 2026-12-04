import { NEEDS, type Need } from "./capabilities";
import type { RecipeId } from "./craft";
import type { Category } from "./ideas";
import { WINNER_CRAFT } from "./winner-craft";

/**
 * The 2025 Kiroween winners the owner collected (their Devpost write-ups), as data the team can plan from: what each one does, which needs
 * from the capability catalog it has, and the part that is hardest to build HERE with the free stand-in to try first. A category is set only
 * where the write-up states it; null means it was not stated, and nothing here guesses it.
 * Shinigami are never named here: when a need is a blocker, the planner creates a shinigami and names it after the problem.
 */
export interface Winner {
  id: string;
  name: string;
  category: Category | null;
  needs: string[];
  mechanic: string;
  /** The hardest part to rebuild in this cloud computer, and the stand-in to try first. */
  blocker: string;
}

const w = (id: string, name: string, category: Category | null, needs: string[], mechanic: string, blocker: string): Winner => ({ id, name, category, needs, mechanic, blocker });

export const WINNERS: readonly Winner[] = [
  w("interactionkit", "InteractionKit", null, ["camera", "runtime"], "a starter template of 17 hand, face and head gestures plus two apps on it (pinch to slice pumpkins and solve sums; draw in mid-air)", "Python, OpenCV and Pygame on a desktop webcam: rebuild with MediaPipe Tasks Vision in the browser and test with the camera tool"),
  w("unitset", "UnitSet", "Frankenstein", ["llm", "vision", "runtime", "data"], "design-to-code canvas: sketch, screenshot or capture any site's element, get live per-screen sandboxes and a visual Tailwind editor", "E2B sandboxes, Convex, Clerk and four paid model families: dev servers in the VM, our models through AI PROXY, local storage"),
  w("spookbnb", "SpookBnB", "Costume Contest", ["audio"], "a polished rental site whose dark mode turns into a haunted cabin with a cursor flashlight and an escape-room of four puzzle fragments", "nothing paid: CSS mask-image flashlight, CSS or GSAP motion where the original used Framer Motion, audio unlocked on first interaction"),
  w("faxi", "Faxi", null, ["hardware", "vision", "mail", "llm", "payments"], "seniors fax handwritten requests; a vision model reads them, agents send email, shop and answer, and a fax comes back", "a fax line (Telnyx), SES, Stripe: a fax emulator page (draw or upload the sheet, a printable fax returns), a local mail inbox, a mock checkout"),
  w("rumornet", "RumorNet", "Frankenstein", ["llm", "data"], "multilingual misinformation detection: a network-level agent for echo chambers and bot timing plus a per-post forensic agent", "AWS Lambda and Claude Haiku: our models through AI PROXY, a bundled post dataset, a Node server in the VM"),
  w("impulsekit", "Impulse Kit", null, [], "a Go/No-Go reflex engine with three themes (sugary drinks, grammatical gender, trading patterns) on one skeleton", "nothing paid: a static web game"),
  w("seance", "Seance", null, ["3d", "audio"], "a world map of folklore; each country opens a page-flipping book of quiz questions where a wrong answer flips you back", "react-three-fiber smoke, page flips and ambient sound: all free libraries"),
  w("worldnotes", "Splat-n-Treat / WorldNotes", "Skeleton Crew", ["3d", "data"], "walk through a Gaussian-splat world, place GLB 'treats' with notes, share a viewer link; editor and viewer are two apps on one core", "S3, Cognito and CloudFront: files under /workspace and the preview link; a sample .spz or GLB scene"),
  w("bluekai", "BlueKai", null, ["hardware", "auth"], "a full BlueSky client for $20 KaiOS flip phones: D-pad navigation, 73 KB bundle, offline cache, 8 languages", "a KaiOS phone and a BlueSky login: a 240x320 emulator page with D-pad keys, fixture timeline data unless the person gives an app password"),
  w("donutamagotchi", "Donutamagotchi", null, ["chain"], "a tamagotchi whose health and mood follow a live Dutch-auction token protocol on Base", "a wallet and Base mainnet: a local hardhat chain with test accounts, or a mock provider"),
  w("typetodeath", "Type To Death", null, ["camera", "3d", "audio", "llm", "data"], "a horror typing game where every blink lets the monster come closer; daily AI-written cases and a leaderboard", "Unity WebGL, FMOD, Convex and Claude: a three.js scene, Web Audio, our models, local storage; blink detection with MediaPipe face landmarks"),
  w("splice", "Splice", null, ["runtime"], "upload an OpenAPI spec and get an explorer, a live mock server and a generated TypeScript SDK in one flow", "Prism and the Java OpenAPI generator: install both in the VM (a JDK through apt) and serve the mock"),
  w("zombieblaster", "Sonrai Zombie Blaster", "Resurrection", ["runtime", "auth"], "an 8-bit arcade game where shooting zombies quarantines real unused cloud identities through an API", "Pygame and a Sonrai account: pygbag for the browser, a mock identity API with the same calls"),
  w("frankenbook", "Frankenbook", "Frankenstein", ["llm", "image", "tts", "audio", "3d"], "mad-lib inputs become a narrated, illustrated 3D storybook with word-by-word highlighting", "Claude, Stability and ElevenLabs: our models, procedural or Openverse images, speechSynthesis with boundary events for highlighting"),
  w("prankix", "PRANKIX", null, ["llm", "vision", "realtime", "data", "runtime"], "an AI party-games engine: six games and endless generated ones with shareable seed codes", "Flutter, Firebase and Gemini Pro: a web build, a WebSocket server in the VM, our models"),
  w("lowkeygenius", "Lowkeygenius", null, ["llm", "tts"], "any topic becomes a syllabus, lessons, an audiobook mode, flashcards and quizzes", "TTS voices: speechSynthesis"),
  w("hinters", "LogicHinter / StudyHinter", null, ["llm", "image"], "hint-only tutors that never give the answer, two apps from one FastAPI and React skeleton", "Gemini with image enrichment: our models, Openverse images"),
  w("darkledger", "DarkLedger", null, ["runtime", "chain"], "COBOL computes payroll with fixed-point precision, a Python bridge pays it out in USDC on Base", "GnuCOBOL and Coinbase CDP: install GnuCOBOL in the VM, a local chain for the payout"),
  w("chimera", "Chimera", null, ["llm", "tts", "stt", "auth", "search"], "a voice-asked monster that digs memories out of your Gmail, browser history, photos and recordings", "Gmail OAuth, Raindrop and ElevenLabs: fixture data that looks like an inbox, our search and models, Web Speech in and out"),
  w("sentinel", "SENTINEL", null, ["llm", "data"], "upload a PCAP and watch packets drift as ghosts, wraiths and revenants scored by Isolation Forest, with gothic AI insight", "Scapy and scikit-learn: Python in the VM has no pip, so parse with a Node library or ship a sample capture"),
  w("hauntedhouse", "Haunted House Party", null, ["3d"], "knock three times on a 3D door to enter a random mini-game room", "lightweight GLB assets: built-in or sample glTF models"),
  w("eliza", "ELIZA Exhumed", "Resurrection", ["llm", "3d"], "the 1966 rule-based ELIZA, and a 'spectral' mode where an LLM must speak only through her rules", "Amazon Nova: our models, with the same output checks"),
  w("hauntedportfolio", "Haunted Portfolio", null, ["audio"], "a developer portfolio as a horror game: graveyard projects, a seance about page, an Ouija contact form", "nothing paid"),
  w("exorcist", "The Digital Exorcist", null, ["runtime"], "files become ghosts, demons and zombies to clean up in turn-based encounters", "Electron and the real file system: a web build on simulated files"),
  w("champa", "Champa", null, ["llm", "auth", "mail", "data"], "one AI inbox over Gmail, Slack and Calendar with priority, action items and approved smart replies", "Gmail, Slack and Google OAuth: fixture mailboxes, our models"),
  w("strangler", "Strangler Studio", null, ["runtime", "llm"], "analyzes a legacy PHP repo and generates a FastAPI port behind a strangler-fig gateway", "PHP and nginx: install them in the VM, or show the analysis on a sample repo"),
  w("grimrepo", "Grim Repo", null, ["auth"], "a GitHub repo as a graveyard: aging files are crumbling tombstones and open issues rise as undead", "a GitHub token for private repos: the public API works for public repos without one"),
  w("poltergeist", "Poltergeist QA", "Frankenstein", ["runtime"], "summon chaos that clicks everything and floods forms on a staging site, then a stability score", "Playwright: drive the cloud browser against a page the team serves"),
  w("geospirits", "GeoSpirits", null, ["maps", "data", "llm"], "GeoCities reborn: build a page and pin it to a real place on a 3D globe", "a Mapbox token and Supabase: MapLibre with free tiles, local storage"),
  w("ghostpipes", "GhostPipes", "Resurrection", ["runtime", "data", "realtime"], "Yahoo Pipes reborn as a visual pipeline editor with 35 nodes, recommendations and webhooks", "a Chrome extension and AWS: the editor as a web page, a Node server in the VM"),
  w("specterflow", "SpecterFlow", null, ["runtime"], "a haunted viewer for spec folders: graveyard kanban, grimoire requirements, ghosts on task completion", "a VS Code extension: its webview served as a page"),
  w("chimeramatrix", "ChimeraMatrix", null, ["llm", "vision", "data"], "upload a video and get titles, thumbnails, tags and a backtested performance prediction", "Gemini multimodal: our vision models on extracted frames"),
  w("zintro", "Zintro", null, ["llm", "data"], "an AI microsite builder for small businesses", "MongoDB and Redis: local storage"),
  w("fixit", "FixIt AI", null, ["llm"], "a ghost assistant that diagnoses device problems at three skill levels", "nothing paid beyond a model: ours"),
  w("protege", "AI Protégé", null, ["llm", "vision", "data", "auth"], "teach an AI student on a canvas; it asks questions and fact-checks you against your source with RAG", "Convex, Clerk and OpenAI: local storage, our models and search"),
  w("necromaniac", "Necromaniac", "Costume Contest", ["3d", "audio"], "a 3D horror model viewer with glitches, blood particles, film grain and jump scares", "GLB models: sample glTF models"),
  w("caps", "CAPS", "Skeleton Crew", ["runtime"], "a Chrome MV3 extension skeleton with Playwright end-to-end tests so an AI can verify what it built", "loading an extension: Playwright with the unpacked extension in the VM"),
  w("prm", "Protocol Resurrection Machine", null, ["runtime", "llm"], "a YAML protocol spec compiles to Rust, Go, Python and TypeScript parsers, simulated live", "four toolchains: Node and Python in the VM, Go and Rust only if they install in time"),
  w("timejournal", "Time-Bending Horror Journal", "Costume Contest", [], "a journal whose entries arrive from the future, rewrite their past and branch the timeline", "nothing paid"),
  w("mspaint", "Classic MS Paint with AI", "Resurrection", ["llm", "vision", "image", "stt", "tts", "realtime", "data"], "pixel-perfect Windows 95 Paint with Clippy personalities, text-to-image on the canvas, art critique and live collaboration", "Stable Diffusion: procedural art or a key; our models for Clippy and the critique; Web Speech; a WebSocket server"),
  w("eerieweather", "Eerie Weather App", null, ["3d", "audio"], "a floating haunted house whose sky, lightning and sound follow real weather anywhere", "nothing paid: Open-Meteo needs no key"),
  w("agileplanning", "Agile Planning Tool", null, ["auth", "realtime", "data", "mail"], "real-time planning poker on GitHub issues with whiteboards and embedded tools", "GitHub OAuth and email: public issues, local mail, a WebSocket server"),
  w("necroos", "NecroOS", null, ["audio"], "a Windows 95 desktop in the browser that slowly becomes possessed", "nothing paid"),
  w("mairucli", "MairuCLI", "Costume Contest", ["runtime"], "a CLI safety wrapper that blocks dangerous commands with ASCII-art Halloween lessons", "a terminal: run it in the VM and show it in xterm.js"),
  w("legacystudio", "Legacy Resurrection Studio", null, ["llm"], "three chambers: legacy code analysis, SOAP to REST with OpenAPI, Bootstrap and jQuery to React", "nothing paid beyond a model: ours"),
  w("zombieie", "Zombie Explorer", "Resurrection", ["llm"], "Internet Explorer 6 resurrected as a haunted browser with an AI bug exorcist and a BSOD easter egg", "nothing paid beyond a model: ours"),
  w("horrormovies", "Horror Movie Frankenstein", null, ["search", "data"], "horror film discovery with stacked filters and merged recommendations", "a TMDb key: Wikidata's public query service needs none, or ask for TMDB_API_KEY"),
  w("debatemaster", "DebateMaster AI", null, ["llm", "stt", "tts", "3d"], "real-time voice debates against an AI coach or a fierce opponent, scored on ten metrics", "the Gemini Live API: Web Speech in and out with our models"),
  w("soulful", "Soulful Sessions", null, ["runtime"], "a focus-session Chrome extension where you guide stubborn souls to peace during breaks", "a Chrome extension: its pages served as a web app"),
  w("spookystylist", "The Spooky Stylist", null, ["llm", "image"], "a mysterious chatbot reads your personality and reveals your Halloween costume", "images: Openverse or procedural art"),
  w("deathdealer", "Death Dealer", null, ["audio"], "register a fictional soul with the devil and get a hell ticket with a 6:66 countdown", "nothing paid"),
  w("codecanvas", "Code Canvas", null, ["llm", "realtime", "stt", "auth"], "any repository as a live canvas of functions with animated call flows and AI explanations", "GitHub and Gemini: public repos, our models, a WebSocket server"),
  w("spamrescue", "SpamRescue AI", "Frankenstein", ["mail", "llm"], "scans the IMAP spam folder and rescues real business leads with a hybrid score", "a real mailbox: a local IMAP and SMTP server with seeded spam"),
  w("agentskeleton", "Agent Skeleton", null, ["llm"], "one configuration-driven agent core powering a compliance reviewer and a travel planner", "nothing paid beyond a model: ours"),
  w("ghostinthecode", "Ghost in The Code", null, ["tts"], "kids debug code with a talking ghost and earn badges", "AWS Polly: speechSynthesis"),
  w("studybuddy", "Spooky Study Buddy", null, ["llm"], "study material becomes Halloween stories and quizzes with XP and badges", "nothing paid beyond a model: ours"),
  w("promptbrain", "PromptBrain", null, ["llm", "data"], "a raw prompt becomes a context-rich one from remembered project context", "Supabase and Gemini: local storage, our models"),
  w("symphony", "Symphony.js", "Frankenstein", ["llm", "audio"], "your code's quality plays as live generative music; a bug sounds wrong", "nothing paid: Tone.js"),
  w("kiromotivate", "KiroMotivate", null, ["llm"], "spooky daily motivation and idea-name generators", "nothing paid beyond a model: ours"),
  w("agapai", "AGAPAI", null, ["llm", "data", "auth"], "a platform to create branded AI assistants with documents and analytics", "Supabase and OpenAI: local storage, our models"),
];

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** Pure. The winners a message names ("rebuild SpookBnB", "a hybrid of faxi and bluekai"), by name or by the first part of a two-part name. */
export function winnersIn(text: string): Winner[] {
  const t = ` ${norm(text)} `;
  return WINNERS.filter((x) => [x.name, x.id, ...x.name.split("/")].map(norm).some((n) => n.length >= 4 && t.includes(` ${n} `)));
}

/**
 * Pure. A winner as planning notes: what it is, its needs from the catalog, the blocker to solve first, and the moment the rebuild must get
 * right (lib/computer/winner-craft.ts). Data for the planner.
 */
export function winnerNotes(list: readonly Winner[]): string {
  const byId = new Map<string, Need>(NEEDS.map((n) => [n.id, n]));
  return list.map((x) => {
    const shine = WINNER_CRAFT[x.id]?.moment;
    return `- ${x.name}${x.category ? ` (entered ${x.category})` : ""}: ${x.mechanic}. Needs: ${x.needs.length ? x.needs.map((n) => byId.get(n)?.id ?? n).join(", ") : "nothing special"}. Hardest here: ${x.blocker}.${shine ? ` Must shine: ${shine}.` : ""}`;
  }).join("\n");
}

/** Pure. The recipes (lib/computer/craft.ts) the named winners are built with, each once. */
export const winnerRecipes = (list: readonly Pick<Winner, "id">[]): RecipeId[] => [...new Set(list.flatMap((x) => WINNER_CRAFT[x.id]?.recipes ?? []))];
