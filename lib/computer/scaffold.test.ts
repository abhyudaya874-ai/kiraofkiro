import { beforeEach, describe, expect, it } from "vitest";
import { fromDraft, kitWords, readDraft, type Blueprint } from "./blueprint";
import { resetBlueprints } from "./blueprint-store";
import { collect, mkDeps, mkSession, ok, scripted } from "./fakes";
import { DEFAULT_PALETTE, displayFont, fontsHref, importMap, luminance, paletteOf } from "./kit";
import { runMain } from "./main-agent";
import { resetCooldowns } from "./model";
import { changesApp, comment, componentName, folderIn, projectBrief, projectCraft, projectDir, projectNote, scaffold, starterBlueprint } from "./scaffold";
import { serveRefusal } from "./term-actions";
import { importMapIn, lintWeb } from "./web-lint";
import { resetWorkbenches } from "./workbench";

const draft = (o: Record<string, unknown> = {}) => JSON.stringify({
  title: "Haunt & Gesture Hub", pitch: "Book spooky stays and slice pumpkins with your hands.",
  features: ["Bright rental cards", "A flashlight in dark mode"], tasks: ["Screen 1, Rental Gallery: the grid", "Screen 2, Gesture Arena: the webcam stage"],
  style: "Muted midnight blues, amber glow, tall condensed serif headings",
  screens: [{ title: "Rental Gallery", shows: "A bright grid of rentals", picture: "A grid of cards" }, { title: "Gesture Arena", shows: "Your webcam with a hand skeleton", picture: "A webcam stage" }],
  ...o,
});
const bp = (o: Record<string, unknown> = {}, design?: Blueprint["design"]): Blueprint => {
  const b = fromDraft(readDraft(draft(o))!, { id: "8a02decc-61b7-4ea7-b143-aca8bd64a631", kind: "chat", request: "@interactionkit, @spookbnb", imageNotes: [], at: 0 });
  return { ...b, screens: b.screens.map((s) => ({ ...s, drawn: "ok" as const })), ...(design ? { design } : {}) };
};
const LOOK = "palette: background #0a0a12, surface #1a1a2e, accent #ffb347, second accent #3fd4c4, text #e2e8f0, muted text #718096\ntype: tall condensed serif headings in caps; clean sans body";

describe("the look read from the pictures", () => {
  it("takes each colour by its name, and the kit's for any the spec does not give", () => {
    expect(paletteOf(LOOK)).toEqual({ bg: "#0a0a12", surface: "#1a1a2e", accent: "#ffb347", accent2: "#3fd4c4", text: "#e2e8f0", muted: "#718096" });
    expect(paletteOf("palette: background #FFF8EE, accent #c0392b")).toEqual({ ...DEFAULT_PALETTE, bg: "#fff8ee", accent: "#c0392b" });
    expect(paletteOf("no palette here #123456")).toEqual(DEFAULT_PALETTE);
    expect(luminance("#ffffff")).toBeCloseTo(1);
    expect(luminance("#000")).toBe(0);
  });

  it("picks a display face that fits the words, from fonts that load", () => {
    expect(displayFont(LOOK)).toBe("Bebas Neue");
    expect(displayFont("type: pixel art headings")).toBe("Press Start 2P");
    expect(displayFont("type: dripping horror letters")).toBe("Nosifer");
    expect(displayFont("an old storybook on parchment")).toBe("IM Fell English");
    expect(displayFont("nothing about type")).toBe("Cinzel");
    expect(fontsHref("Press Start 2P")).toBe("https://fonts.googleapis.com/css2?family=Press+Start+2P&family=Inter:wght@400;500;600;800&display=swap");
  });
});

describe("the project code writes for an approved blueprint", () => {
  const b = bp({}, { model: "m", look: LOOK, screens: { s1: { v: 1, text: "layout: top bar 8%; a 3-column grid of rental cards" } } });
  const p = scaffold(b, { recipes: ["screens", "camera", "flashlight", "map", "save"] });

  it("is a folder named after the app, with THE KIT, one file per screen, and the winners' parts", () => {
    expect(projectDir(b)).toBe("haunt-and-gesture-hub");
    expect(projectDir({ title: "!!!", id: "abcdef123" })).toBe("app-abcdef");
    expect(Object.keys(p.files)).toEqual(["index.html", "style.css", "ui.js", "store.js", "app.js", "screens/s1.js", "screens/s2.js", "parts/camera.js", "parts/flashlight.js", "parts/map.js"].map((f) => `haunt-and-gesture-hub/${f}`));
    // the router and the store are the project's own files, so they are not parts
    expect(p.parts).toEqual(["camera", "flashlight", "map"]);
    expect(p.libs).toEqual(["core", "mediapipe", "maplibre"]);
  });

  it("has the palette, the fonts, every kit library in its import map, and only the stylesheets its parts need", () => {
    const html = p.files["haunt-and-gesture-hub/index.html"];
    expect(html).toContain("--color-bg: #0a0a12;");
    expect(html).toContain("--color-accent: #ffb347;");
    expect(html).toContain('--font-display: "Bebas Neue", sans-serif;');
    expect(html).toContain("family=Bebas+Neue");
    expect(importMapIn(html)).toEqual(importMap(["core", "three", "tone", "maplibre", "recharts", "dnd", "xterm", "confetti", "matter", "mediapipe", "retro"]));
    expect(html).toContain("maplibre-gl.css");
    expect(html).not.toContain("98.css");
    expect(html).toContain("<title>Haunt &amp; Gesture Hub</title>");
  });

  it("routes index.html#sN to screens/sN.js, each screen on its own, and gives each screen its picture's design", () => {
    const app = p.files["haunt-and-gesture-hub/app.js"];
    // each screen loads by itself behind its own error boundary, so one broken screen cannot blank the others
    expect(app).toContain('{ n: 1, title: "Rental Gallery", View: lazy(() => import("@app/screens/s1.js")) },');
    expect(app).toContain('{ n: 2, title: "Gesture Arena", View: lazy(() => import("@app/screens/s2.js")) },');
    expect(app).toContain("static getDerivedStateFromError(error)");
    expect(app).toContain("<${Guard} key=${n}");
    const s1 = p.files["haunt-and-gesture-hub/screens/s1.js"];
    expect(s1).toContain("// DESIGN (read from its picture): layout: top bar 8%; a 3-column grid of rental cards");
    expect(s1).toContain("export default function RentalGallery({ go })");
    expect(s1).toContain('const TITLE = "Rental Gallery";');
    expect(s1).toContain("data-demo");
  });

  it("passes the checks every written file gets, file by file", () => {
    for (const [path, content] of Object.entries(p.files)) expect(lintWeb(path, content, p.files), path).toEqual([]);
  });

  it("keeps what a model wrote as text: it can never end a string or a comment and become code", () => {
    const evil = bp({ title: "x`${alert(1)}`</title><script>", screens: [
      { title: "A\u2028alert(1)", shows: 'Ends "here"; alert(2) // and\u2028alert(3)', picture: "a picture of the screen" },
      { title: "B", shows: "`${alert(4)}`", picture: "a picture of the screen" },
    ] }, { model: "m", look: "", screens: { s1: { v: 1, text: "line one\u2029alert(5)\rnext" } } });
    const q = scaffold(evil);
    const s1 = q.files[`${q.dir}/screens/s1.js`];
    for (const line of s1.split("\n")) if (/alert\(\d\)/.test(line)) expect(line, line).toMatch(/^\/\/ |^const (?:TITLE|SHOWS) = "/);
    expect(s1).not.toMatch(/[\u2028\u2029\r]/);
    expect(q.files[`${q.dir}/index.html`]).toContain("<title>x`${alert(1)}`&lt;/title&gt;&lt;script&gt;</title>");
    expect(comment("a\u2028b\u2029c\rd")).toBe("// a\n// b\n// c\n// d");
    expect(componentName("A\u2028alert(1)", 1)).toBe("AAlert1");
    expect(componentName("123", 2)).toBe("Screen2");
    expect(componentName("App", 3)).toBe("Screen3");
  });

  it("tells the builders where it is, what each file is, its parts, and that it is served already", () => {
    const text = projectBrief(p, { preview: "https://app.test/preview/s1", live: "http://localhost:8799" });
    expect(text).toContain("THE PROJECT is set up in /workspace/haunt-and-gesture-hub");
    expect(text).toContain("Build there, whatever folder the task names");
    expect(text).toContain("screens/s1.js, screens/s2.js");
    expect(text).toContain("it opens at http://localhost:8799/haunt-and-gesture-hub/index.html");
    expect(text).toContain("Do not serve it and do not run npm");
    const craft = projectCraft(p);
    expect(craft).toContain("PARTS (working code already in the project");
    expect(craft).toContain("- parts/camera.js: CAMERA AND HAND TRACKING");
    expect(craft).toContain("Exports useHands(onHands), drawHands(canvas, all, color), pinched(h).");
    expect(craft).not.toContain("getUserMedia({ video");
    expect(projectNote("haunt-and-gesture-hub")).toContain("/workspace/haunt-and-gesture-hub");
  });
});

describe("the plan names what will really be used", () => {
  it.each([
    ["Set up a Next.js (or Vite) project with Tailwind CSS for the rental grid layout", "Set up the React app (no build step) with Tailwind CSS for the rental grid layout"],
    ["Integrate Howler.js to load and play ambient audio", "Integrate Tone.js to load and play ambient audio"],
    ["Build a persistent score panel with a simple Redux or Zustand store", "Build a persistent score panel with a simple Zustand store"],
    ["Add GSAP for smooth cabin fade-in", "Add Motion for smooth cabin fade-in"],
    ["Add MediaPipe Hands to capture webcam feed", "Add MediaPipe Hand Landmarker to capture webcam feed"],
    ["Screen 1, Rental Gallery: a grid of cards with Motion", "Screen 1, Rental Gallery: a grid of cards with Motion"],
  ])("%s", (line, want) => expect(kitWords(line)).toBe(want));

  it("in the draft itself, before the person sees it", () => {
    const d = readDraft(draft({ tasks: ["Set up a Vite project", "Use Framer Motion for the cards"] }))!;
    expect(d.tasks).toEqual(["Set up the React app (no build step)", "Use Motion for the cards"]);
  });
});

describe("the live view's server", () => {
  it("cannot be replaced by a builder's own server", () => {
    expect(serveRefusal(8799)).toContain("already serving every file under /workspace");
    expect(serveRefusal(3000)).toBeNull();
  });
});

describe("a build nobody approved a blueprint for", () => {
  it("finds the folder the task names, and not a file at the top", () => {
    expect(folderIn("Build it in /workspace/haunted-stay and serve it")).toBe("haunted-stay");
    expect(folderIn("Write /workspace/spookbnb/index.html")).toBe("spookbnb");
    expect(folderIn("Create the app in /workspace/spookbnb.")).toBe("spookbnb");
    expect(folderIn("Write /workspace/index.html")).toBeNull();
    expect(folderIn("Use /workspace/tmp/x")).toBeNull();
    expect(folderIn("no folder at all")).toBeNull();
  });

  it("gets a one-screen project in THE KIT, with no pictures to match", () => {
    const sketch = starterBlueprint({ id: "abcdef12-0000-4000-8000-000000000000", title: "SpookBnB", request: "Rebuild @spookbnb as a web app", at: 0 });
    const p = scaffold(sketch, { recipes: ["flashlight", "ai"], dir: "spook-bnb" });
    expect(p.dir).toBe("spook-bnb");
    expect(p.pictured).toBe(false);
    // the AI part needs this conversation's AI PROXY, so with none it is not written
    expect(p.parts).toEqual(["flashlight"]);
    expect(p.files["spook-bnb/screens/s1.js"]).toContain("to do what the task says");
    const brief = projectBrief(p, { preview: "https://app.test/preview/s", live: "http://localhost:8799" });
    expect(brief).toContain("a spooky palette");
    expect(brief).not.toContain("from the pictures");
    expect(brief).toContain("Another screen: write screens/s<N>.js");
    for (const [path, content] of Object.entries(p.files)) expect(lintWeb(path, content, p.files), path).toEqual([]);
  });

  it("knows a change to the app by its folder or its verb", () => {
    expect(changesApp("Add a leaderboard to the first screen", "spookbnb")).toBe(true);
    expect(changesApp("Read /workspace/spookbnb/app.js", "spookbnb")).toBe(true);
    expect(changesApp("Run the tests and report failures", "spookbnb")).toBe(false);
  });
});

describe("in a run nobody watches (scripted models, fake computer)", () => {
  beforeEach(() => {
    resetBlueprints();
    resetCooldowns();
    resetWorkbenches();
  });

  it("the first build starts the project in THE KIT, and a follow-up changes it where it is", async () => {
    const session = mkSession({ id: "33333333-4444-4555-8666-777777777777" });
    const written: string[] = [];
    const term = {
      write: async (_vm: string, path: string, content: string) => (written.push(path), ok({ path: `/workspace/${path}`, created: true, adds: content.split("\n").length, removes: 0, before: "" })),
      serve: async () => ok({ out: "serving", exit: 0, ms: 1 }),
    };
    const screen = 'import { html } from "@app/ui.js";\nexport default function Rentals({ go }) { return html`<section className="grid grid-cols-3 gap-6">Rentals</section>`; }\n';
    const input = (prompt: string) => ({ prompt, attachments: [], path: "/", pageContext: null, interactive: false });
    const first = scripted([
      JSON.stringify({ action: "delegate", agent: "terminal", task: "Build the SpookBnB rental site in /workspace/spookbnb." }),
      JSON.stringify({ action: "write", path: "spookbnb/screens/s1.js", content: screen }),
      JSON.stringify({ action: "finish", summary: "Built screen 1." }),
      JSON.stringify({ action: "answer", text: "Built." }),
    ]);
    await collect(runMain(session, input("Rebuild @spookbnb as a web app"), mkDeps(first.open, { term: term as never })));
    expect(written.slice(0, 6)).toEqual(["index.html", "style.css", "ui.js", "store.js", "app.js", "screens/s1.js"].map((f) => `spookbnb/${f}`));
    // SpookBnB's own recipes are parts of it
    expect(written).toEqual(expect.arrayContaining(["spookbnb/parts/flashlight.js", "spookbnb/parts/audio.js"]));
    expect(session.project).toEqual({ dir: "spookbnb", blueprint: expect.any(String) });
    expect(first.prompts[1]).toContain("THE PROJECT is set up in /workspace/spookbnb");
    expect(first.prompts[1]).toContain("a spooky palette");
    expect(first.prompts[1]).toContain("- parts/flashlight.js: FLASHLIGHT");
    expect(first.prompts[2]).not.toContain("CHECKS on that file");
    expect(written.at(-1)).toBe("spookbnb/screens/s1.js");

    const before = written.length;
    const next = scripted([
      JSON.stringify({ action: "delegate", agent: "terminal", task: "Add a leaderboard to screen 1." }),
      JSON.stringify({ action: "write", path: "spookbnb/screens/s1.js", content: screen }),
      JSON.stringify({ action: "finish", summary: "Added." }),
      JSON.stringify({ action: "answer", text: "Added." }),
    ]);
    await collect(runMain(session, input("add a leaderboard"), mkDeps(next.open, { term: term as never })));
    // nothing is set up again: the change is made in the project, and the builder is told where it is
    expect(written.slice(before)).toEqual(["spookbnb/screens/s1.js"]);
    expect(next.prompts[1]).toContain("THE PROJECT of this conversation's app is /workspace/spookbnb");
    expect(next.prompts[1]).toContain("CRAFT (what makes");
  });
});
