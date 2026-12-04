import type { InImage } from "@/lib/integrations/vision";
import { usedSources } from "@/lib/research/citations";
import { freshHandoff, handoffMessage, parseResume, pendingNote, resumeTask, type Handoff } from "@/lib/browse/handoff";
import { runBrowserAgent } from "./browser-agent";
import type { Deps, SubCtx } from "./ctx";
import type { AgentRole, Attachment, CEvent } from "./events";
import { MAIN_SYSTEM, buildsAnApp, isFinding, mainPrompt, parseMainAction } from "./main-actions";
import { Spec, asksForSchedule, describeSchedule, parseSchedule } from "@/lib/automations/core";
import { KIND_INFO, type Kind } from "@/lib/automations/kinds";
import { runChart } from "./chart-action";
import { openAppArtifact } from "./app-open";
import { IMAGE_INSTRUCTION } from "./images";
import { answerTextSoFar } from "./json-text";
import { workspaceDigest, writeArtifact } from "./artifacts";
import { callModel, callModelHedged, orderModels, type ModelResult } from "./model";
import { PAL_NAMES } from "./pals";
import { runPromiseAgent } from "./promise-agent";
import { runResearchAgent } from "./research-agent";
import { runRivalAgent } from "./rival-agent";
import { runSituationAgent } from "./situation-agent";
import { pushHistory, type Session } from "./session";
import { runTerminalAgent } from "./terminal-agent";
import { approvalMessage, approvalNote, approvedTask, freshApproval, parseApproval, redactSecrets } from "./approval";
import { MAX_CREATED_PALS, approvalEvent, boardLines, spawnPal, teamLines, type PalBudget } from "./custom-pal";
import { draftIdeas, ideaRadar, ideaTable, keepsPercent, reimaginedTask, type Idea, type IdeaSet } from "./ideas";
import type { PalSpec } from "./pal-spec";
import { findWorkbench, workbench } from "./workbench";
import { previewBase } from "./preview";
import { winnerNotes, winnerRecipes, winnersIn } from "./winners";
import { mentionedWinners } from "./mentions";
import { checksFor, doneMeans } from "./acceptance";
import { blueprintBrief, blueprintIntro, blueprintMessage, cardOf, freshBlueprint, isBuildRequest, parseBlueprintReply, waitingNote, type Blueprint } from "./blueprint";
import { draftBlueprint, prefetchDesign, readPictures, reviseBlueprint } from "./blueprint-run";
import { getBlueprint } from "./blueprint-store";
import { craftFor, pickRecipes } from "./craft";
import { DESIGN_GOOD, builderBrief, fixTask } from "./design";
import { compareBuild, scoresLine } from "./design-check";
import { LIVE_BASE } from "./live-view";
import { buildReport, buildScreens, builtAnswer, writeProject, type ScreenResult } from "./project-run";
import { palIdFor } from "./pal-spec";
import { changesApp, folderIn, projectBrief, projectCraft, projectDir, projectNote, starterBlueprint } from "./scaffold";

const MAX_ROUNDS = 6;
const MAX_ROUNDS_CAP = 10;

/** The `model` a run reports when the planner used every round without writing an answer. What the team found is shown, but the run did not conclude. */
export const NO_FINAL_ANSWER = "no final answer";
/** The `model` a run reports when it stopped for the person to act in the live browser. */
export const WAITING_FOR_YOU = "waiting for you";

export interface MainInput {
  prompt: string;
  attachments: Attachment[];
  path: string;
  pageContext: string | null;
  /** Pictures the user attached (already resized by the browser). A vision model reads them; the planner only ever sees the text. */
  images?: InImage[];
  /** Planning rounds before Kira must answer (the model level sets it). Default 6. */
  maxRounds?: number;
  /** Delegates this run may not use (an unattended automation never gets Soichiro: nobody is there to approve money). */
  deny?: readonly string[];
  /** Minutes east of UTC where the user is, so "daily 09:00" means their 09:00. */
  tzOffsetMin?: number;
  /** True once the run is short of time: the next planning round must be the answer, whatever budget of rounds is left. */
  hurry?: () => boolean;
  /** When this aborts, the subagent at work stops and no new work is handed out, so the planner still has time to write the answer (a Battle team). */
  stopWork?: AbortSignal;
  /** Run this delegation before the first planning round (the person typed an instruction into the live browser: skip deciding who should do it). */
  firstDelegate?: { agent: Exclude<keyof typeof RUNNERS, "promise">; task: string; /** The pause this continues, when the person has just helped. */ resumed?: Handoff };
  /** Steps the browser agent may take in this run. */
  browserSteps?: number;
  /** A person is watching: the browser agent may stop and ask them to act in the live browser (a CAPTCHA, a sign-in). Off for contenders and automations. */
  interactive?: boolean;
  /** A blueprint already approved elsewhere: build exactly it, with no blueprint step first. */
  blueprint?: Blueprint;
  /** Draw a blueprint before building an app. Default: whenever a person is watching (`interactive`). False when what to build is already agreed. */
  blueprintFirst?: boolean;
  /** A Loop round after the first: what the best build so far still lacks, for the screens to do better on. */
  improve?: string;
}

const RUNNERS = { research: runResearchAgent, browser: runBrowserAgent, terminal: runTerminalAgent, promise: runPromiseAgent, rival: runRivalAgent, situation: runSituationAgent } as const;
const TITLES: Record<Exclude<AgentRole, "main" | "superpal" | "sandbox" | "custom">, string> = { research: PAL_NAMES.research, browser: PAL_NAMES.browser, terminal: PAL_NAMES.terminal, promise: PAL_NAMES.promise, rival: PAL_NAMES.rival, situation: PAL_NAMES.situation };

/**
 * The main agent: decides, delegates to subagents one at a time (they message it back), and writes the final answer.
 * Subagents only gather and act; the main agent is the only voice the user hears.
 */
export async function* runMain(session: Session, input: MainInput, deps: Deps, signal?: AbortSignal): AsyncGenerator<CEvent> {
  const t0 = Date.now();
  const results: { agent: string; task: string; result: string }[] = [];
  yield { kind: "agent", id: "main", role: "main", title: PAL_NAMES.main, state: "running" };

  // A created shinigami asked the person last time (a choice, or a key). Their message is the answer. A key is taken out of the message here,
  // before any model, history or log can see it, and kept only on the workbench for the relay.
  let firstSpawn: { spec: PalSpec; task: string } | undefined;
  /** The person chose a reimagined idea: once it is built, a radar shows how it differs from the original. */
  let reborn: { set: IdeaSet; idea: Idea } | undefined;
  let approvalPending = "";
  const asked = freshApproval(session.approval, deps.model.now());
  session.approval = undefined;
  if (asked) {
    const reply = parseApproval(input.prompt, asked);
    if (reply.kind === "key" && asked.key) {
      workbench(session.id).keys[asked.key.env] = { value: reply.value, base: asked.key.base, auth: asked.key.auth, service: asked.key.service, at: deps.model.now() };
      input = { ...input, prompt: `[I gave ${asked.spec.name} the ${asked.key.service} key it asked for. The key is stored outside this chat.]` };
      firstSpawn = { spec: asked.spec, task: approvedTask(asked, { key: true }) };
    } else if (reply.kind === "pick") firstSpawn = { spec: asked.spec, task: approvedTask(asked, reply) };
    else if (reply.kind === "idea" && asked.ideas) {
      const idea = asked.ideas.ideas[reply.index - 1];
      reborn = { set: asked.ideas, idea };
      firstSpawn = { spec: { ...asked.spec, blocker: `Build the reimagined idea "${idea.title}" with no key and no hardware.` }, task: reimaginedTask(asked.ideas, idea, asked.spec.task, reply.extra) };
    } else if (reply.kind === "regenerate" && asked.ideas && asked.draft) {
      // a new round of drafts, avoiding every title shown so far; the question stays open
      yield { kind: "step", agent: "main", id: "main-ideas", label: "Drafting new reimagined ideas", state: "running" };
      const next = yield* draftIdeas("main", deps, { ...asked.draft, prior: asked.ideas, signal });
      yield { kind: "step", agent: "main", id: "main-ideas", label: next ? `Drafted ${next.ideas.length} new ideas` : "Drafting new reimagined ideas", state: next ? "ok" : "error", ...(next ? {} : { detail: "no model gave new usable ideas" }) };
      session.approval = { ...asked, at: deps.model.now(), ideas: next ?? asked.ideas };
      yield approvalEvent(session.approval);
      yield* waitForApproval(next ? "" : "The new drafts did not come back usable, so these are the ideas from before.\n\n");
      return;
    } else if (reply.kind === "reject" || reply.kind === "other") approvalPending = approvalNote(asked, reply);
  }
  // a key pasted at any other moment is masked before it reaches a model or the history
  input = { ...input, prompt: redactSecrets(input.prompt) };

  // A blueprint waited for the person last time: their message approves it, changes a picture or the plan, scraps it, or asks something first.
  let approvedBp: Blueprint | null = input.blueprint ?? null;
  let blueprintNote = "";
  let redrawn: { blueprint: Blueprint; edited: boolean; problem?: string } | null = null;
  const drawnUp = !asked && session.blueprint ? freshBlueprint(getBlueprint(session.blueprint) ?? undefined, deps.model.now()) : null;
  if (drawnUp) {
    const reply = parseBlueprintReply(input.prompt, drawnUp);
    if (reply.kind === "approve") {
      session.blueprint = undefined;
      approvedBp = drawnUp;
      // the build starts from what they first asked for; "summon it" alone says nothing about the app
      if (reply.extra) blueprintNote = `When the person approved the blueprint they added: "${reply.extra}"`;
      input = { ...input, prompt: drawnUp.request };
    } else if (reply.kind === "picture" || reply.kind === "plan") {
      const target = reply.kind === "picture" ? { kind: "picture" as const, n: reply.n } : { kind: "plan" as const };
      const r = yield* reviseBlueprint({ agent: "main", deps, signal }, drawnUp, target, reply.wish);
      redrawn = r.ok ? { blueprint: r.blueprint, edited: true } : { blueprint: drawnUp, edited: false, problem: r.why };
    } else if (reply.kind === "reject") {
      session.blueprint = undefined;
      blueprintNote = `The person scrapped the blueprint "${drawnUp.title}". Build nothing; say in a line that it is torn up and ask what they would rather have.`;
    } else if (reply.kind === "new") session.blueprint = undefined;
    else blueprintNote = waitingNote(drawnUp);
  }
  const budget: PalBudget = { left: MAX_CREATED_PALS };
  // the shinigami bar: everyone the planner hands work to runs on these models; the planner itself stays on deps.model
  const helperDeps: Deps = deps.helperModel ? { ...deps, model: deps.helperModel } : deps;
  // winners the person @-mentioned come first (they picked them), then any the message names in words
  const named = [...mentionedWinners(input.prompt), ...winnersIn(input.prompt)].filter((w, i, all) => all.indexOf(w) === i).slice(0, 6);
  // the bar the build is checked against goes with the notes, so the team builds to it (a hybrid is checked on both winners' needs)
  const winnerText = named.length ? `${winnerNotes(named)}\n${doneMeans(checksFor(named))}` : "";
  let invalid = 0;
  /** A blueprint was drawn up (or tried) in this run already: the planner gate does not try twice. */
  let blueprintTried = false;
  const opened = new Set<string>();
  const rounds = Math.max(2, Math.min(input.maxRounds ?? MAX_ROUNDS, MAX_ROUNDS_CAP));

  // Pictures: the planner is text-only, so a vision model reads them first and its description becomes data in the prompt.
  let imageNotes: string[] = [];
  // an approved blueprint already carries what its screenshots showed (they were read when it was drawn up)
  if (approvedBp?.imageNotes.length) imageNotes = approvedBp.imageNotes;
  else if (input.images?.length && !redrawn) {
    const n = input.images.length;
    const label = `Reading ${n} image${n === 1 ? "" : "s"}`;
    yield { kind: "step", agent: "main", id: "main-img", label, state: "running" };
    const t = Date.now();
    // the names say which picture is which (App A or App B of a hybrid), so the description keeps them apart
    const r = await deps.vision(input.images, `${IMAGE_INSTRUCTION} The images, in this order, are named: ${input.images.map((i) => i.name).join("; ")}. Start each description with its name.`, { signal });
    if (r.ok) {
      imageNotes = [`${input.images.map((i) => i.name).join(", ")}: ${r.data.text.slice(0, 3000)}`];
      yield { kind: "step", agent: "main", id: "main-img", label: `Read ${n} image${n === 1 ? "" : "s"}`, state: "ok", detail: r.data.model, ms: Date.now() - t };
    } else {
      imageNotes = [`(the user attached ${n} image${n === 1 ? "" : "s"} but they could not be read: ${r.reason}. Say so; do not guess what they show.)`];
      yield { kind: "step", agent: "main", id: "main-img", label, state: "error", detail: r.reason, ms: Date.now() - t };
    }
  }

  /** Hands one task to a subagent, shows its row, and records what it found for the next planning round. Returns true when the subagent stopped for the person. */
  async function* delegate(agent: keyof typeof RUNNERS, task: string, resumed?: Handoff): AsyncGenerator<CEvent, boolean> {
    const before = session.handoff;
    const id = `${agent}-${++session.seq}`;
    const ts = Date.now();
    yield { kind: "message", id: `to-${id}`, from: "main", to: id, text: task };
    yield { kind: "agent", id, role: agent, title: TITLES[agent], state: "running" };
    const work = input.stopWork ? AbortSignal.any(signal ? [signal, input.stopWork] : [input.stopWork]) : signal;
    const ctx: SubCtx = { agent: id, session, deps: helperDeps, signal: work, interactive: input.interactive, ...(resumed ? { resumed } : {}), ...(agent === "browser" && input.browserSteps ? { maxSteps: input.browserSteps } : {}) };
    let result: string;
    let failed = false;
    try {
      result = yield* RUNNERS[agent](ctx, task);
    } catch (e) {
      failed = true;
      result = `The ${agent} agent crashed: ${e instanceof Error ? e.message : "unknown error"}`;
    }
    yield { kind: "agent", id, role: agent, title: TITLES[agent], state: failed ? "error" : "ok", ms: Date.now() - ts };
    yield { kind: "message", id: `from-${id}`, from: id, to: "main", text: result.slice(0, 1200) };
    results.push({ agent, task, result });
    return !!session.handoff && session.handoff !== before;
  }

  /** Creates a shinigami the planner named (or re-runs one with the same name) and records what it found. Returns true when it stopped for the person. */
  async function* spawn(spec: PalSpec, task = spec.task): AsyncGenerator<CEvent, boolean> {
    const before = session.approval;
    let result: string;
    try {
      result = yield* spawnPal({ session, deps: helperDeps, signal: input.stopWork ? AbortSignal.any(signal ? [signal, input.stopWork] : [input.stopWork]) : signal, interactive: input.interactive }, { ...spec, task }, { parent: "main", depth: 1, budget });
    } catch (e) {
      result = `${spec.name} crashed: ${e instanceof Error ? e.message : "unknown error"}`;
    }
    results.push({ agent: spec.name, task, result });
    return !!session.approval && session.approval !== before;
  }

  /** A created shinigami needs a decision or a key. Like a handoff, the reply is fixed text: what is asked, the options, and how to answer. */
  async function* waitForApproval(prefix = ""): AsyncGenerator<CEvent> {
    const text = prefix + approvalMessage(session.approval!);
    session.history = pushHistory(pushHistory(session.history, { role: "user", content: input.prompt }), { role: "assistant", content: text });
    yield { kind: "answer", delta: text };
    yield { kind: "agent", id: "main", role: "main", title: PAL_NAMES.main, state: "ok", ms: Date.now() - t0 };
    yield { kind: "done", used: [], model: WAITING_FOR_YOU, ms: Date.now() - t0 };
  }

  /** The app is built and no model wrote the answer: fixed words with its link and its screens (lib/computer/project-run.ts builtAnswer). */
  async function* finishBuilt(bp: Blueprint, p: NonNullable<typeof project>): AsyncGenerator<CEvent> {
    const text = builtAnswer(bp, buildRows, `${previewBase(deps.appUrl(), session.id)}/${p.dir}/index.html`, designScores || undefined);
    session.history = pushHistory(pushHistory(session.history, { role: "user", content: input.prompt }), { role: "assistant", content: text });
    yield { kind: "answer", delta: text };
    yield { kind: "agent", id: "main", role: "main", title: PAL_NAMES.main, state: "ok", ms: Date.now() - t0 };
    yield { kind: "done", used: [], model: "built", ms: Date.now() - t0 };
  }

  /** A blueprint waits for the person. The words under its card are fixed text; the history keeps the plan itself, so a later message can refer to it. */
  async function* waitForBlueprint(bp: Blueprint, edited: boolean, problem?: string): AsyncGenerator<CEvent> {
    // its pictures are read into a design spec while the person looks at them, so "summon it" starts building at once
    prefetchDesign(deps, bp);
    const text = `${problem ? `${problem}\n\n` : ""}${blueprintIntro(bp, edited)}`;
    session.history = pushHistory(pushHistory(session.history, { role: "user", content: input.prompt }), { role: "assistant", content: `${blueprintMessage(bp)}\n\n${text}` });
    yield { kind: "answer", delta: text };
    yield { kind: "agent", id: "main", role: "main", title: PAL_NAMES.main, state: "ok", ms: Date.now() - t0 };
    yield { kind: "done", used: [], model: WAITING_FOR_YOU, ms: Date.now() - t0 };
  }

  /**
   * A reimagined idea was built: a radar of the original against it, from the scores both were given when the ideas were drafted, and the
   * same comparison as a CSV and a table so the answer can quote it. How much it keeps is computed in code, not by the model.
   */
  async function* showReborn(set: IdeaSet, idea: Idea): AsyncGenerator<CEvent> {
    const spec = ideaRadar(set.original, idea);
    yield { kind: "chart", agent: "main", id: `reborn-${++session.seq}`, spec, note: spec.why, source: "artifacts/reimagined.csv" };
    const csv = ["axis,original,built", ...spec.data.map((r) => `"${String(r.axis)}",${r[spec.y[0]]},${r[spec.y[1]]}`)].join("\n");
    yield* writeArtifact({ agent: "main", session, deps, signal }, "reimagined.csv", csv);
    results.push({ agent: "system", task: "compare with the original", result: `The person chose the reimagined idea "${idea.title}" (${idea.category}) instead of a key. A radar chart comparing it with the original "${set.original.title}" is already shown to the person. It keeps ${keepsPercent(set.original.scores, idea.scores)}% of the original. Put this table in your answer and say plainly what is different:\n${ideaTable(set.original, idea)}` });
  }

  /** The browser agent needs the person. The reply is fixed text, so it says the same thing every time: what to do, and that any message continues. */
  async function* waitForPerson(): AsyncGenerator<CEvent> {
    const text = handoffMessage(session.handoff!);
    session.history = pushHistory(pushHistory(session.history, { role: "user", content: input.prompt }), { role: "assistant", content: text });
    yield { kind: "answer", delta: text };
    yield { kind: "agent", id: "main", role: "main", title: PAL_NAMES.main, state: "ok", ms: Date.now() - t0 };
    yield { kind: "done", used: [], model: WAITING_FOR_YOU, ms: Date.now() - t0 };
  }

  // If the browser agent stopped for the person last time, this message is their reply. "Continue" in any of its forms resumes the same task from
  // the page that is open now; anything else goes to the planner together with what was pending, so it can still choose to resume.
  let firstDelegate = input.firstDelegate;
  let pending = [approvalPending, blueprintNote].filter(Boolean).join("\n");
  const waiting = freshHandoff(session.handoff, deps.model.now());
  session.handoff = undefined;
  if (waiting && !firstSpawn) {
    const reply = parseResume(input.prompt);
    if (reply.resume && !input.deny?.includes("browser")) firstDelegate = { agent: "browser", task: resumeTask(waiting, reply.extra), resumed: waiting };
    else if (!reply.resume) pending = [pending, pendingNote(waiting)].filter(Boolean).join("\n");
  }
  // the person changed a waiting blueprint: show it again, changed, and wait for them
  if (redrawn) {
    yield { kind: "blueprint", card: cardOf(redrawn.blueprint) };
    yield* waitForBlueprint(redrawn.blueprint, redrawn.edited, redrawn.problem);
    return;
  }
  // A build with a person watching: the blueprint comes first, so they see what will be made (and can change it) before anything is built.
  if (!approvedBp && !firstSpawn && !firstDelegate && input.interactive && input.blueprintFirst !== false && !session.blueprint && isBuildRequest(input.prompt)) {
    const bp = yield* draftBlueprint({ agent: "main", deps, signal }, { request: input.prompt, imageNotes, winners: named.length ? winnerNotes(named) : "", kind: "chat" });
    if (bp) {
      session.blueprint = bp.id;
      yield { kind: "blueprint", card: cardOf(bp) };
      yield* waitForBlueprint(bp, false);
      return;
    }
    blueprintTried = true;
    results.push({ agent: "system", task: "blueprint", result: "No model could draw up a blueprint just now, so the team builds straight from the request. Say so in one line of the answer." });
  }
  // a conversation that already built an app is changing it now: a follow-up ("add a leaderboard") needs no new blueprint
  const builtAlready = Object.keys(findWorkbench(session.id)?.build ?? {}).some((k) => k.endsWith(".html"));
  if (approvedBp) {
    yield { kind: "step", agent: "main", id: "main-summon", label: `Summoning "${approvedBp.title}" as drawn`, state: "ok" };
    // kept after approval, so the build can be compared with the pictures (the compare action, the design check below)
    if (getBlueprint(approvedBp.id)) session.building = approvedBp.id;
    // the builders read text only: the approved pictures are read into a design spec they build to (usually read already, while the person looked)
    approvedBp = yield* readPictures({ agent: "main", deps, signal }, approvedBp);
  }
  const canCompare = !!approvedBp && session.building === approvedBp.id && approvedBp.screens.some((s) => s.drawn === "ok");
  const recipes = winnerRecipes(named);
  const ai = { appUrl: deps.appUrl(), sessionId: session.id, token: workbench(session.id).token };
  // what the whole approved app is about, so its recipes (and the stylesheets they need) are picked from the plan, not one task's words
  const about = approvedBp ? [...approvedBp.features, ...approvedBp.tasks, ...approvedBp.screens.map((s) => s.shows), approvedBp.style].join(" ") : "";
  // Code writes the project before any model writes a line (lib/computer/scaffold.ts): THE KIT, the palette and fonts from the pictures, a
  // file per screen, and the recipes this app needs as parts/ (the named winners' own first). The builders then fill the screens in, on a
  // page that already looks like the app, importing parts that were each run in a real browser.
  let project = approvedBp ? yield* writeProject({ agent: "main", session, deps, signal, interactive: input.interactive }, approvedBp, { recipes: pickRecipes(about, ["screens", ...recipes]), ai }) : null;
  const briefOf = (p: NonNullable<typeof project>) => projectBrief(p, { preview: previewBase(deps.appUrl(), session.id), live: LIVE_BASE });
  let projectText = project ? briefOf(project) : session.project ? projectNote(session.project.dir) : "";
  /**
   * A build nobody approved a blueprint for (a Battle with none, an automation, the acceptance check) starts in THE KIT too: the first time
   * a build is handed out, code sets up a one-screen project in the folder the task names (or one named after the app). Never in a folder
   * that already has files, and never in a conversation that built an app already: a follow-up changes that app where it is.
   */
  async function* projectFor(task: string): AsyncGenerator<CEvent> {
    if (project || session.project || approvedBp || builtAlready || signal?.aborted) return;
    const title = named.length ? named.map((w) => w.name).join(" × ") : folderIn(task) ?? "App";
    const dir = folderIn(task) ?? undefined;
    const built = Object.keys(findWorkbench(session.id)?.build ?? {});
    const sketch = starterBlueprint({ id: crypto.randomUUID(), title, request: input.prompt, at: deps.model.now() });
    if (built.some((k) => k.startsWith(`${dir ?? projectDir(sketch)}/`))) return;
    project = yield* writeProject({ agent: "main", session, deps, signal, interactive: input.interactive }, sketch, { recipes: pickRecipes(`${input.prompt} ${task}`, ["screens", ...recipes]), ai, ...(dir ? { dir } : {}) });
    if (project) projectText = briefOf(project);
  }
  // The planner retells tasks in its own words and drops details (seen live: a picture edit's apple and notebook went missing from the build
  // task). So whoever builds gets the approved blueprint itself, word for word, under the planner's task, with the design spec read from its
  // pictures, the project, how to match and check them, and the craft (lib/computer/craft.ts). A build with no blueprint gets its project
  // and the craft.
  const forBuilder = (task: string, compare: boolean): string => {
    if (task.includes("THE APPROVED BLUEPRINT") || task.includes("CRAFT (what makes")) return task;
    const craft = project ? projectCraft(project) : craftFor(`${task} ${about}`, { recipes: ["screens", ...recipes], ai });
    if (!approvedBp) return [task, projectText, craft].filter(Boolean).join("\n\n");
    return `${task}\n\n${builderBrief(approvedBp, { compare: compare && canCompare, project: projectText, craft })}`;
  };
  /** The web files built so far and their sizes: a build step changed the app when this changes. */
  const buildPrint = (): string => Object.entries(findWorkbench(session.id)?.build ?? {}).filter(([k]) => /\.(?:html?|css|m?js)$/i.test(k)).map(([k, v]) => `${k}:${v.length}`).join("|");
  if (firstSpawn) {
    // the person answered a created shinigami: it carries on at once, and the planner then decides what is next with its result
    if (yield* spawn(firstSpawn.spec, firstSpawn.task)) {
      yield* waitForApproval();
      return;
    }
    if (reborn) yield* showReborn(reborn.set, reborn.idea);
  } else if (firstDelegate && !input.deny?.includes(firstDelegate.agent) && (yield* delegate(firstDelegate.agent, firstDelegate.task, firstDelegate.resumed))) {
    yield* waitForPerson();
    return;
  }

  /** A run with a deadline (a Battle team) that is past its soft limit: it starts no new work and writes its answer now. */
  const late = (): boolean => !!input.stopWork && (input.stopWork.aborted || (input.hurry?.() ?? false));

  /**
   * A builder row the person sees, and the screens it writes (lib/computer/project-run.ts): a model call per screen, checked by code,
   * with a placeholder kept for any screen no model could write well. `fixes` makes it a fix pass for those screens.
   */
  let buildRows: ScreenResult[] = [];
  let designScores = "";
  let designWorst: number | null = null;
  /** DEMO_MODE: the quick path for a live demo (no fix pass, no comparison in contests, screens three at a time). */
  const demo = deps.demo?.() ?? false;
  async function* craft(bp: Blueprint, p: NonNullable<typeof project>, fixes?: Record<number, readonly string[]>): AsyncGenerator<CEvent, ScreenResult[]> {
    const builder = palIdFor("ScribeShinigami", ++session.seq);
    const ts = Date.now();
    const what = fixes ? `Fix screen ${Object.keys(fixes).join(", ")} of "${bp.title}" with the design check's fixes.` : `Build "${bp.title}" in /workspace/${p.dir}, screen by screen, to the approved blueprint and its pictures.`;
    yield { kind: "message", id: `to-${builder}`, from: "main", to: builder, text: what };
    yield { kind: "agent", id: builder, role: "custom", title: "ScribeShinigami", state: "running", parent: "main" };
    const work = input.stopWork ? AbortSignal.any(signal ? [signal, input.stopWork] : [input.stopWork]) : signal;
    const rows = yield* buildScreens({ agent: builder, session, deps: helperDeps, signal: work, interactive: input.interactive }, helperDeps, bp, p, { builder, ...(fixes ? { fixes } : {}), ...(input.improve ? { improve: input.improve } : {}), ...(demo ? { parallel: 3 } : {}) });
    // a fix pass reports only the screens it rewrote; the build's rows keep the rest
    buildRows = fixes ? buildRows.map((r) => rows.find((x) => x.n === r.n && x.ok) ?? r) : rows;
    const link = `${previewBase(deps.appUrl(), session.id)}/${p.dir}/index.html`;
    const report = buildReport(bp, p, rows, link);
    yield { kind: "agent", id: builder, role: "custom", title: "ScribeShinigami", state: rows.some((r) => r.ok) || !rows.length ? "ok" : "error", ms: Date.now() - ts, parent: "main" };
    yield { kind: "message", id: `from-${builder}`, from: builder, to: "main", text: report.slice(0, 1200) };
    results.push({ agent: "ScribeShinigami", task: fixes ? "fix the screens" : "build the screens", result: report });
    return rows;
  }

  /**
   * Once a build of the approved blueprint exists, code compares it with the pictures (whatever the builder did), so the bar is always
   * checked. A build whose weakest screen is under DESIGN_GOOD gets one fix pass with the fixes (the screens under the bar rewritten by the
   * pipeline when code set up the project, else Mikami), and is compared again.
   */
  let designChecks = 0;
  async function* checkDesign(): AsyncGenerator<CEvent> {
    if (!approvedBp || !canCompare || designChecks >= 2 || late() || signal?.aborted) return;
    const pages = Object.keys(findWorkbench(session.id)?.build ?? {}).filter((k) => /\.html?$/i.test(k));
    // the project's own page when code set one up; else the page built last
    const own = project ? `${project.dir}/index.html` : null;
    const entry = (own && pages.includes(own) ? own : null) ?? pages.filter((k) => /(^|\/)index\.html?$/i.test(k)).at(-1) ?? pages.at(-1);
    if (!entry) return;
    designChecks++;
    const link = `${previewBase(deps.appUrl(), session.id)}/${entry}`;
    const id = `main-design-${designChecks}`;
    const label = designChecks === 1 ? "Comparing the build with the blueprint pictures" : "Comparing the fixed build with the pictures";
    yield { kind: "step", agent: "main", id, label, state: "running" };
    const t = Date.now();
    // a contest's comparison stops with the team's work, so its report is always written in time
    const checking = input.stopWork ? AbortSignal.any(signal ? [signal, input.stopWork] : [input.stopWork]) : signal;
    const r = yield* compareBuild({ agent: "main", session, deps: helperDeps, signal: checking, interactive: input.interactive }, link);
    if (!r.ok) {
      yield { kind: "step", agent: "main", id, label, state: "error", detail: r.why.slice(0, 160), ms: Date.now() - t };
      results.push({ agent: "system", task: "design check", result: `The build could not be compared with the blueprint pictures: ${r.why}. Say so in one line of the answer.` });
      return;
    }
    yield { kind: "step", agent: "main", id, label: `Design check: ${r.worst}/10 on the weakest screen`, state: "ok", detail: `${scoresLine(r.rows)} · ${r.model}`, ms: Date.now() - t };
    designScores = scoresLine(r.rows);
    designWorst = r.worst;
    // a contest's team is scored on its build as it stands: the comparison is its evidence, not the start of a fix pass; DEMO_MODE skips it too
    const fix = r.worst < DESIGN_GOOD && designChecks === 1 && !late() && !input.stopWork && !demo && !input.deny?.includes("terminal");
    const fixes = Object.fromEntries(r.rows.filter((x) => x.score < DESIGN_GOOD && x.fix.length).map((x) => [x.n, x.fix]));
    const byPipeline = !!project && project.pictured && Object.keys(fixes).length > 0;
    results.push({ agent: "system", task: "design check", result: `${r.report}\n${fix ? `${byPipeline ? "ScribeShinigami" : "Mikami"} makes a fix pass with these fixes now.` : "Give these scores in the answer, one short line per screen."}` });
    if (!fix) return;
    const before = buildPrint();
    // a screen the pipeline rewrote is compared again even when its file came out the same size
    const rewrote = byPipeline ? (yield* craft(approvedBp, project!, fixes)).some((x) => x.ok) : (yield* delegate("terminal", forBuilder(fixTask(r.report, link), true)), false);
    if (rewrote || buildPrint() !== before) yield* checkDesign();
  }

  // A blueprint build is driven by code: the screens are written by the pipeline, the build is compared with the pictures (with one fix
  // pass), and the planner then writes the answer. Seen 2026-12-03: shinigami left to build it themselves spent their 14 steps reading files and
  // wrote 2 of 4 screens, and the planner kept sending more shinigami for 26 minutes.
  let built = false;
  if (approvedBp && project && !firstSpawn && !firstDelegate && !signal?.aborted) {
    yield* craft(approvedBp, project);
    // DEMO_MODE: a contest's teams report as soon as their screens are written
    if (!(demo && input.stopWork)) yield* checkDesign();
    built = true;
    session.lastBuild = { title: approvedBp.title, link: `${previewBase(deps.appUrl(), session.id)}/${project.dir}/index.html`, written: buildRows.filter((r) => r.ok).length, total: approvedBp.screens.length, scores: designScores, worst: designWorst };
    // A contest's team reports its build in fixed words (the link, every screen, the design check), so the judge compares builds, not
    // persona essays. Seen 2026-12-03: a "skeptic" team won a Battle by predicting the build would fail.
    if (input.stopWork) return yield* finishBuilt(approvedBp, project);
  }
  for (let round = 1; round <= rounds; round++) {
    if (signal?.aborted) return;
    const messages = [
      { role: "system" as const, content: MAIN_SYSTEM },
      {
        role: "user" as const,
        content: mainPrompt({ prompt: input.prompt, path: input.path, appUrl: deps.appUrl(), pageContext: input.pageContext, selections: input.attachments.map((a) => a.text), history: session.history, results, sources: session.sources, mustAnswer: round === rounds || (input.hurry?.() ?? false) || !!input.stopWork?.aborted || (!!firstDelegate && !firstSpawn && round === 1) || built, files: workspaceDigest(session.files), images: imageNotes, ...(pending ? { pending } : {}), team: teamLines(session), board: boardLines(session), winners: winnerText, built: builtLinks(session.id, deps.appUrl()), ...(approvedBp && !input.prompt.includes("THE APPROVED BLUEPRINT") ? { blueprint: [blueprintBrief(approvedBp), project ? `THE PROJECT is set up at /workspace/${project.dir} (THE KIT, one file per screen in screens/): the shinigami that builds it works there and writes the screens.` : ""].filter(Boolean).join("\n") } : {}) }),
      },
    ];
    // The final answer is streamed word by word as the model writes it (not dumped at the end); `streamed` is what the user already saw.
    let streamed = "";
    let res: ModelResult;
    // A reply that is not one usable action goes to the next model at once (a team's pinned model too), instead of costing a planning round.
    // once the pipeline has built the app, the planner's one job is the answer: a reply that hands out more work goes to the next model
    const opts = { signal, round, maxTokens: 1400, streamAnswer: answerTextSoFar, accept: (t: string) => { const p = parseMainAction(t); return p.ok && (!built || p.action.action === "answer"); } };
    // A late team races two models for its answer, so one busy model cannot cost it the report. Seen live 2026-11-12: a stalled Nemotron Ultra
    // held a team's last call for 40 s, and the next model's answer was cut off by the team's time limit half way through.
    // The race starts on models that are not resting, so its two racers never both open on the one that is free.
    const racers = { ...deps.model, models: orderModels(deps.model.models, 0, deps.model.now()), hedge: 2, rotate: false };
    const g = late() ? callModelHedged("main", messages, racers, opts) : callModel("main", messages, deps.model, opts);
    for (;;) {
      const n = await g.next();
      if (n.done) { res = n.value; break; }
      if (n.value.kind === "answer") streamed += n.value.delta;
      yield n.value;
    }
    if (!res.ok && res.rejected === undefined) {
      // the app is built whatever the models do now: the person gets it with fixed words rather than an error
      if (built && approvedBp && project && !signal?.aborted) return yield* finishBuilt(approvedBp, project);
      yield { kind: "agent", id: "main", role: "main", title: PAL_NAMES.main, state: "error", ms: Date.now() - t0 };
      yield { kind: "error", message: res.error };
      return;
    }
    const parsed = parseMainAction(res.ok ? res.text : (res.rejected ?? ""));
    if (!res.ok || !parsed.ok) {
      // every model answered, but none in the format: say why to the next round, three times at most
      results.push({ agent: "system", task: "format check", result: `Your last reply was rejected: ${parsed.ok ? "it was not one action" : parsed.error}. Reply with one JSON object.` });
      if (++invalid >= 3) {
        yield { kind: "error", message: "The model kept giving unusable replies." };
        return;
      }
      continue;
    }
    invalid = 0;
    const a = parsed.action;
    if (built && a.action !== "answer") {
      results.push({ agent: "system", task: "answer", result: "The app is built (THE BUILD above): reply now with {\"action\":\"answer\",...}: the preview link, what each screen does, and the design check's scores." });
      continue;
    }

    // Blueprint first, whatever the words of the request were: the planner asked for one, or it is about to hand out the building of an app in a
    // chat the person is watching with nothing approved yet. Tried once per run; a blueprint no model could draw up lets the build go ahead.
    const wantsBlueprint = a.action === "blueprint" || buildsAnApp(a);
    if (wantsBlueprint && !blueprintTried && !approvedBp && !firstSpawn && !builtAlready && input.interactive && input.blueprintFirst !== false && !session.blueprint) {
      blueprintTried = true;
      const plan = a.action === "blueprint" ? a.plan ?? "" : a.action === "spawn" || a.action === "delegate" ? a.task : "";
      const found = results.filter((r) => r.agent !== "system" && isFinding(r.result)).map((r) => `${r.agent}: ${r.result.slice(0, 600)}`).join("\n");
      const bp = yield* draftBlueprint({ agent: "main", deps, signal }, { request: input.prompt, imageNotes, winners: [named.length ? winnerNotes(named) : "", plan ? `THE TEAM'S PLAN SO FAR: ${plan.slice(0, 1200)}` : "", found ? `WHAT THE TEAM FOUND:\n${found.slice(0, 1800)}` : ""].filter(Boolean).join("\n\n"), kind: "chat" });
      if (bp) {
        session.blueprint = bp.id;
        yield { kind: "blueprint", card: cardOf(bp) };
        yield* waitForBlueprint(bp, false);
        return;
      }
      results.push({ agent: "system", task: "blueprint", result: "No model could draw up a blueprint just now, so build straight from the request. Say so in one line of the answer." });
      if (a.action === "blueprint") continue;
    } else if (a.action === "blueprint") {
      results.push({ agent: "system", task: "blueprint", result: approvedBp ? "The blueprint is already approved (it is in your prompt): build it now." : "No blueprint in this run (nobody is watching to approve it, or one is already waiting): build straight from the request." });
      continue;
    }

    if (a.action === "answer") {
      const used = usedSources(a.text, session.sources.length);
      session.history = pushHistory(pushHistory(session.history, { role: "user", content: input.prompt }), { role: "assistant", content: a.text });
      yield { kind: "agent", id: "main", role: "main", title: PAL_NAMES.main, state: "ok", ms: Date.now() - t0 };
      if (a.text.startsWith(streamed)) {
        if (a.text.length > streamed.length) yield { kind: "answer", delta: a.text.slice(streamed.length) };
      } else if (streamed === "") yield { kind: "answer", delta: a.text };
      // else: the streamed prefix differs from the parsed text (an exotic escape); the user keeps what they saw rather than a duplicate
      yield { kind: "done", used, model: `${res.model} · ${res.provider}`, ms: Date.now() - t0 };
      return;
    }

    if (a.action === "open") {
      if (opened.has(a.artifact)) {
        results.push({ agent: "system", task: `open ${a.artifact}`, result: `The ${a.artifact} artifact is already open; its files are in the workspace.` });
        continue;
      }
      opened.add(a.artifact);
      const result = yield* openAppArtifact({ agent: "main", session, deps, signal }, a.artifact);
      results.push({ agent: "app", task: `open ${a.artifact}`, result });
      continue;
    }
    if (a.action === "chart") {
      const result = yield* runChart({ agent: "main", session, deps, signal }, a.file, a.question);
      results.push({ agent: "chart", task: `chart ${a.file}`, result });
      continue;
    }
    if (a.action === "automate") {
      const sid = `automate-${++session.seq}`;
      const result = yield* createAutomation(sid, a, input, deps);
      results.push({ agent: "system", task: `automate "${a.name}"`, result });
      continue;
    }
    if (a.action === "spawn") {
      if (input.deny?.includes("spawn")) {
        results.push({ agent: "system", task: `create ${a.name}`, result: "New shinigami cannot be created in this run. Use the team you have or answer with what you have." });
        continue;
      }
      if (late()) {
        results.push({ agent: "system", task: `create ${a.name}`, result: "There is no time left for more work. Answer now with what your team has found." });
        continue;
      }
      // a shinigami that builds the approved blueprint can always look at what it built, so it can compare it with the pictures
      const tools = canCompare && a.tools.includes("terminal") && !a.tools.includes("look") ? [...a.tools, "look" as const] : a.tools;
      const builds = !!approvedBp || buildsAnApp(a) || (!!session.project && a.tools.includes("terminal") && changesApp(a.task, session.project.dir));
      if (builds) yield* projectFor(a.task);
      const before = buildPrint();
      if (yield* spawn({ name: a.name, focus: a.focus, blocker: a.blocker, task: builds ? forBuilder(a.task, tools.includes("look")) : a.task, tools })) {
        yield* waitForApproval();
        return;
      }
      if (buildPrint() !== before) yield* checkDesign();
      continue;
    }
    if (input.deny?.includes(a.agent)) {
      results.push({ agent: "system", task: `delegate to ${a.agent}`, result: `${a.agent} is not available in this run. Use another agent or answer with what you have.` });
      continue;
    }
    if (late()) {
      results.push({ agent: "system", task: `delegate to ${a.agent}`, result: "There is no time left for more work. Answer now with what your team has found." });
      continue;
    }
    // a change to the app this conversation built (in its project) gets the project and the craft too, whatever verb the task uses
    const building = a.agent === "terminal" && (!!approvedBp || buildsAnApp(a) || (!!session.project && changesApp(a.task, session.project.dir)));
    if (building) yield* projectFor(a.task);
    const before = buildPrint();
    if (yield* delegate(a.agent, building ? forBuilder(a.task, true) : a.task)) {
      yield* waitForPerson();
      return;
    }
    if (a.agent === "terminal" && buildPrint() !== before) yield* checkDesign();
  }

  // a built app always ends with its link, even when no model would write the answer
  if (built && approvedBp && project && !signal?.aborted) return yield* finishBuilt(approvedBp, project);
  // The rounds ran out and the planner still asked for more work instead of answering: end with what the team did find, not in silence.
  // the latest result that holds a finding, so a shinigami stopped at the end ("Cancelled.") does not hide what an earlier one found
  const latest = [...results].reverse().filter((r) => r.agent !== "system");
  const found = latest.find((r) => isFinding(r.result)) ?? latest[0];
  const text = found ? `I ran out of planning steps before writing a full answer. This is what my team found:\n\n${found.result.slice(0, 1500)}` : "I could not produce an answer. Please try again.";
  session.history = pushHistory(pushHistory(session.history, { role: "user", content: input.prompt }), { role: "assistant", content: text });
  yield { kind: "answer", delta: text };
  yield { kind: "agent", id: "main", role: "main", title: PAL_NAMES.main, state: "ok", ms: Date.now() - t0 };
  yield { kind: "done", used: usedSources(text, session.sources.length), model: NO_FINAL_ANSWER, ms: Date.now() - t0 };
}

/** Pure-ish. The pages built in this conversation as preview links, newest last, at most 8. */
function builtLinks(sessionId: string, appUrl: string): string {
  const pages = Object.keys(findWorkbench(sessionId)?.build ?? {}).filter((k) => k.endsWith(".html")).slice(-8);
  return pages.map((k) => `- ${previewBase(appUrl, sessionId)}/${k}`).join("\n");
}

/** Kira's `automate` action: validated in code, gated on the user's own words, then created through the same store as the Automations page. */
async function* createAutomation(id: string, a: { name: string; task: string; schedule: string; kind?: Kind; count?: number }, input: MainInput, deps: Deps): AsyncGenerator<CEvent, string> {
  const label = `Creating automation "${a.name}"`;
  const refuse = function* (why: string, detail = why): Generator<CEvent, string> {
    yield { kind: "step", agent: "main", id, label, state: "error", detail };
    return why;
  };
  if (input.deny?.includes("automate")) return yield* refuse("Automations cannot be created from inside an automation.");
  if (!asksForSchedule(input.prompt)) return yield* refuse("The user's message does not ask for anything to repeat, so no automation was created. Answer or delegate instead; do not try again.", "the message did not ask for a schedule");
  const schedule = parseSchedule(a.schedule);
  if (!schedule) return yield* refuse(`The schedule "${a.schedule}" could not be read. Use "every 6 hours", "every 90 minutes", "hourly", "daily 09:00" or "weekdays 08:30". The shortest interval is 30 minutes.`, "unreadable schedule");
  const spec = Spec.safeParse({ name: a.name, prompt: a.task, schedule, tzOffsetMin: input.tzOffsetMin ?? 0, level: "standard", kind: a.kind ?? "task", ...(a.count !== undefined ? { count: a.count } : {}) });
  if (!spec.success) return yield* refuse(`The automation was not valid: ${spec.error.issues.map((i) => `${i.path.join(".")} ${i.message}`).join("; ")}.`);
  yield { kind: "step", agent: "main", id, label, state: "running" };
  const r = await deps.automations.create(spec.data, deps.model.now());
  if (!r.ok) return yield* refuse(`The automation could not be created: ${r.reason}.`, r.reason);
  // A Team task is the plain case and reads as it always did; any other kind is named.
  const named = spec.data.kind === "task" ? "" : `${KIND_INFO[spec.data.kind].label.toLowerCase()} `;
  yield { kind: "step", agent: "main", id, label: `Created automation "${a.name}"`, state: "ok", detail: spec.data.kind === "task" ? describeSchedule(schedule) : `${KIND_INFO[spec.data.kind].label} · ${describeSchedule(schedule)}` };
  return `Created the ${named}automation "${a.name}" (${describeSchedule(schedule)}). It runs unattended and its results appear on the Automations page. Tell the user how often it runs and that they can pause or delete it there.`;
}
