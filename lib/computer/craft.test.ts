import { describe, expect, it } from "vitest";
import { DEMOS } from "@/scripts/kit-demos";
import { HYBRID_PAIRS } from "./acceptance";
import { fromDraft, readDraft } from "./blueprint";
import { CRAFT, CRAFT_MAX, IN_PROJECT, RECIPES, RECIPE_IDS, aiRecipe, craftFor, craftPlan, exportsOf, partLine, pickRecipes, recipeLibs } from "./craft";
import { LIBS, LIB_IDS, MEDIAPIPE_WASM, TAILWIND, importMap, resolves, withCore } from "./kit";
import { MAX_PARTS, projectCraft, scaffold } from "./scaffold";
import { importsOf, lintWeb } from "./web-lint";
import { WINNER_CRAFT } from "./winner-craft";
import { WINNERS, winnerNotes, winnerRecipes } from "./winners";

/**
 * Every URL a builder is handed, each checked by hand with curl -L (HTTP 200) on 2026-12-02 or 2026-12-03, and the libraries run in Chromium
 * (scripts/kit.live.ts). A new URL in a recipe or the kit fails this test until it is checked and added here: a builder copies these into
 * apps, and one dead link breaks the "loads" check of every app built with it.
 */
const CHECKED = [
  "https://esm.sh/react@19.3.1", "https://esm.sh/react-dom@19.3.1", "https://esm.sh/htm@3.1.1", "https://esm.sh/motion@14.14.0/react", "https://esm.sh/zustand@5.1.0",
  "https://esm.sh/three@0.187.0", "https://esm.sh/@react-three/fiber@9.8.2", "https://esm.sh/tone@15.1.22", "https://esm.sh/maplibre-gl@6.20.0", "https://esm.sh/recharts@3.11.3",
  "https://esm.sh/@dnd-kit/core@6.3.1", "https://esm.sh/@dnd-kit/sortable@10.0.0", "https://esm.sh/@dnd-kit/utilities@3.2.2", "https://esm.sh/@xterm/xterm@6.0.0",
  "https://esm.sh/canvas-confetti@1.9.4", "https://esm.sh/matter-js@0.20.0",
  "https://unpkg.com/maplibre-gl@6.20.0/dist/maplibre-gl.css", "https://cdn.jsdelivr.net/npm/@xterm/xterm@6.0.0/css/xterm.css", "https://unpkg.com/98.css@0.1.21/dist/98.css",
  "https://cdn.jsdelivr.net/npm/@tailwindcss/browser@4",
  "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs", "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm",
  "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
  "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task",
  "https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/Duck/glTF-Binary/Duck.glb",
  "https://tiles.openfreemap.org/styles/dark",
  "https://api.open-meteo.com/v1/forecast?latitude=",
  "https://api.openverse.org/v1/images/?q=",
];
const urlsIn = (s: string) => [...s.matchAll(/https?:\/\/[^\s'"`)<>]+/g)].map((m) => m[0].replace(/[.,;]+$/, ""));
const AI = { appUrl: "https://app.test/", sessionId: "s-1", token: "tok" };

const bp = () => {
  const screens = [1, 2, 3].map((i) => ({ title: `Screen ${i}`, shows: `What screen ${i} lets you do`, picture: `A candlelit cabin room ${i} with glowing cards` }));
  const d = readDraft(JSON.stringify({ title: "Hex & Breakfast", pitch: "A cabin that rents itself to the dead.", features: ["Listings of haunted cabins", "A flashlight follows the cursor"], tasks: ["Screen 1: the listings", "Screen 2: the flashlight"], style: "Candlelit purple and ember orange", screens }))!;
  return fromDraft(d, { id: "11111111-2222-4333-8444-555555555555", kind: "chat", request: "r", imageNotes: [], at: 0 });
};

describe("THE KIT", () => {
  it("pins every library on a checked https address, and keeps React one copy", () => {
    const all = [...LIB_IDS.flatMap((id) => [...Object.values(LIBS[id].imports), ...(LIBS[id].css ?? [])]), TAILWIND, MEDIAPIPE_WASM];
    for (const u of all) expect(CHECKED.some((c) => u.startsWith(c)), u).toBe(true);
    // every esm.sh library that uses React is told to take the import map's React
    for (const [spec, url] of Object.entries(importMap(LIB_IDS).imports)) {
      if (!/^https:\/\/esm\.sh\//.test(url) || /^react(?:\/|$)|^htm$|^three|^tone$|^maplibre|^@xterm|^canvas-confetti|^matter-js/.test(spec)) continue;
      expect(url, spec).toMatch(/[?&]external=react/);
    }
  });

  it("answers the names the recipes import, and its own project files under @app/", () => {
    const map = importMap(LIB_IDS);
    for (const s of ["react", "react/jsx-runtime", "react-dom/client", "htm", "motion/react", "zustand", "zustand/middleware", "@react-three/fiber", "three/addons/controls/OrbitControls.js", "@app/ui.js", "@app/parts/camera.js"]) expect(resolves(map, s), s).toBe(true);
    expect(resolves(map, "framer-motion")).toBe(false);
    expect(resolves(importMap([]), "tone")).toBe(false);
  });
});

describe("the recipes builders get", () => {
  it("hand out only checked https addresses", () => {
    const all = [CRAFT, ...RECIPES.map((r) => r.code)].flatMap(urlsIn);
    expect(all.length).toBeGreaterThan(5);
    for (const u of all) expect(CHECKED.some((c) => u === c || u.startsWith(c)), u).toBe(true);
  });

  it("import only what their own libraries put in the import map", () => {
    for (const r of RECIPES) {
      const map = importMap(withCore(r.libs));
      for (const s of importsOf(r.code).filter((x) => !x.startsWith("."))) expect(resolves(map, s), `${r.id} imports ${s}`).toBe(true);
    }
  });

  it("pass the checks every written file gets, as a part of a project", () => {
    const p = scaffold(bp(), { recipes: [...RECIPE_IDS], ai: AI });
    for (const id of RECIPE_IDS) {
      const code = id === "ai" ? aiRecipe(AI) : RECIPES.find((r) => r.id === id)!.code;
      expect(lintWeb(`${p.dir}/parts/${id}.js`, code, p.files), id).toEqual([]);
    }
  });

  it("each have a page that uses them in a real browser (scripts/kit.live.ts), or say why not", () => {
    for (const id of RECIPE_IDS) {
      const d = DEMOS[id];
      expect(d, id).toBeTruthy();
      if (d.skip) continue;
      expect(d.main, id).toContain('from "@app/recipe.js"');
      expect(d.check, id).toBeTruthy();
    }
  });

  it("are picked by the words of the task, the ones asked for first", () => {
    expect(RECIPES.map((r) => r.id)).toEqual([...RECIPE_IDS]);
    const ids = pickRecipes("Build a haunted rental site where dark mode turns into a flashlight hunt, with ambient sound", ["camera"]);
    expect(ids[0]).toBe("camera");
    expect(ids).toEqual(expect.arrayContaining(["flashlight", "audio"]));
    expect(ids).not.toContain("three");
    expect(craftFor("Fix the typo in the README")).toBe(CRAFT);
    expect(recipeLibs(["three", "chart", "flashlight"])).toEqual(["three", "recharts"]);
  });

  it("write the AI call for this conversation: same origin from the preview, the full address from anywhere else, model text never as HTML", () => {
    const t = aiRecipe(AI);
    expect(t).toContain('location.pathname.startsWith("/preview/") ? "" : "https://app.test"');
    expect(t).toContain("/api/ai/s-1/v1");
    expect(t).toContain("Bearer tok");
    expect(t).toContain("never as HTML");
    expect(craftPlan("an AI tutor that explains", { ai: AI }).text).toContain("Bearer tok");
  });

  it("say what they export, so a builder can import them without reading them", () => {
    expect(exportsOf(RECIPES.find((r) => r.id === "camera")!.code)).toEqual(["useHands(onHands)", "drawHands(canvas, all, color)", "pinched(h)"]);
    expect(partLine("flashlight")).toBe("- parts/flashlight.js: FLASHLIGHT: a dark layer with a hole that follows the pointer; whatever is under the hole shows through. Exports Flashlight({ radius, on }).");
    expect(exportsOf(RECIPES.find((r) => r.id === "save")!.code)).toEqual(["useApp"]);
  });
});

describe("every winner, and every hybrid pair, gets its own parts and stays inside the window", () => {
  const plan = (ids: string[]) => {
    const ws = WINNERS.filter((w) => ids.includes(w.id));
    const want = pickRecipes(ws.map((w) => `${w.mechanic} ${WINNER_CRAFT[w.id].moment}`).join(" "), ["screens", ...winnerRecipes(ws)]);
    const p = scaffold(bp(), { recipes: want, ai: AI });
    return { ws, want, p, craft: projectCraft(p) };
  };

  it("each winner's moment and recipes are in its notes and its project", () => {
    for (const w of WINNERS) {
      const c = WINNER_CRAFT[w.id];
      expect(c.moment.length, w.id).toBeGreaterThan(40);
      for (const r of c.recipes) expect(RECIPE_IDS, `${w.id}: ${r}`).toContain(r);
      const { p, craft } = plan([w.id]);
      // all of the winner's own recipes are in the project (the router and store are already its own files)
      for (const r of c.recipes.filter((x) => !IN_PROJECT.includes(x))) expect(p.parts, `${w.id} lost ${r}`).toContain(r);
      expect(craft.length, w.id).toBeLessThanOrEqual(CRAFT_MAX);
    }
    expect(Object.keys(WINNER_CRAFT).sort()).toEqual(WINNERS.map((w) => w.id).sort());
    expect(winnerNotes(WINNERS.filter((w) => w.id === "spookbnb"))).toContain("Must shine: a clean, bright rental grid");
  });

  it.each(HYBRID_PAIRS.map((p) => [p.join(" + "), p]))("%s keeps both winners' recipes", (_, pair) => {
    const { ws, p, craft } = plan([...pair]);
    expect(ws).toHaveLength(2);
    for (const w of ws) for (const r of WINNER_CRAFT[w.id].recipes.filter((x) => !IN_PROJECT.includes(x))) expect(p.parts, `${pair.join("+")} lost ${w.id}'s ${r}`).toContain(r);
    expect(p.parts.length).toBeLessThanOrEqual(MAX_PARTS);
    expect(craft.length).toBeLessThanOrEqual(CRAFT_MAX);
    // the libraries the parts import are linked (their stylesheets) and in the import map
    for (const lib of recipeLibs(p.parts)) expect(p.libs).toContain(lib);
  });
});
