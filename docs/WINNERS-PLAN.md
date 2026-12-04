# Rebuilding every Kiroween 2025 winner

The goal is a README line that says "an AI agent that rebuilt every single 2025 Kiroween winner" and is true. No test can guarantee that a
model succeeds. What this plan guarantees instead:

1. Nothing is impossible by design. Every need of every winner has a free stand-in.
2. The team knows the bar before it builds.
3. Every build is graded the same way, from outside, like a stranger opening the link.
4. A failed build gets the grader's findings back and tries again.
5. The README can only claim what the evidence shows. A test fails otherwise.

## What "rebuilt" means

`lib/computer/acceptance.ts` turns each winner into checks a browser can observe. A build passes when every **must** passes. The other
checks are **expected**: they count toward the score but do not fail the build.

| Check | Must? | Passes when |
|---|---|---|
| loads | must | the preview link answers HTTP 200 and every script and stylesheet loads |
| clean | must | no uncaught script error while the page is used |
| shows | must | text and controls, or a drawn canvas, are on screen; nothing stuck on "loading" |
| responds | must | the page listens to input, and the screen changes when the check clicks the `data-demo` controls, types, presses keys and moves the mouse |
| looks | must | a vision model says the screenshot WORKS and MATCHES the winner's idea |
| answer | must | the final answer links the preview and does not paste source code |
| camera | must for webcam winners | `getUserMedia({video})` is called at load and at least 10 frames are read from the test camera |
| webgl | must for 3D winners | a WebGL context is created |
| map | must for map winners | a MapLibre or Leaflet map, or a WebGL globe, is on the page |
| sound, speech, listen, ai, saves, socket | expected | Web Audio or audio played, `speechSynthesis.speak`, SpeechRecognition or a text box, a call to AI PROXY, browser storage, a WebSocket or BroadcastChannel |

Needs a browser cannot see (mail, chain, payments, hardware, auth) are judged by `looks`, which checks the emulator or mock against the idea.

## The build loop

1. **Ask once.** Each case is the message a person would type (`rebuildPrompt`, or the two-box `hybridPrompt`). The `@id` mention gives the
   planner the winner's notes, its blocker, and the DONE MEANS list (`main-agent.ts`). The planner passes the list to the shinigami that builds.
2. **The data-demo contract.** The builder marks the 1 to 3 controls that show the main feature with `data-demo`, and the check clicks those
   first. This works like a test id: the grader exercises the feature the builder meant, not a random button.
3. **Check from outside.** `probeApp` (`lib/integrations/kbrowser.ts`) opens the link in a fresh cloud browser with the test camera and spies
   installed before any page script runs. It uses the page like a person and returns counts, errors and a screenshot. `grade` turns those into
   a verdict.
4. **Repair, don't restart.** A failed check becomes a follow-up message in the same conversation (`repairMessage`). It lists what failed in
   the check's own words, musts first, and says to fix only that. There are up to `BUILD_TRIES` rounds (default 3), and the last one runs at
   the top model level.
5. **Nobody at the keyboard.** When a shinigami stops to ask the person, the check answers with the recommended option (`autoReply`).

## Test layers

| Layer | Command | What it proves |
|---|---|---|
| Offline, in `npm test` | `npx vitest run lib/computer/acceptance.test.ts` | all 60 winners have a prompt that fits and @-mentions them; every need has a stand-in; all 1770 possible pairs make a valid hybrid message; the 30 chosen pairs use each winner exactly once; grading fails on each must; the repair message always fits |
| Offline, planner | same file | for each of the 60 winners, a scripted planner run receives the winner's notes and every line of its DONE MEANS |
| Offline, spies | `npx vitest run lib/integrations/kbrowser-probe.test.ts` | the probe script parses; the spies count what they should and leave the page's own objects working |
| Real browser, spies | `npx tsx scripts/probe-shim-check.mts` | with three.js, Tone.js, a WebSocket and storage in local Chromium, the spies count correctly and cause no page error |
| Claim | `npx vitest run lib/computer/winners-claim.test.ts` | the README says "every single" only with a current scoreboard where all 60 passed, each with a committed screenshot |
| Live | `npm run live:build` | the real team, models and cloud computer build each case, and the check grades it |

## Running all of it

```bash
# the app must be running (npx next dev -p 3123); with a public tunnel in PUBLIC_URL the check uses the real preview link and AI PROXY
env BUILD_CASES=all BUILD_TRIES=3 BUILD_PARALLEL=2 npm run live:build   # 90 cases; cases that already passed are skipped
npx tsx scripts/winners-scoreboard.mts --readme                         # docs/WINNERS-SCOREBOARD.md, docs/winners/*, the README line
```

`BUILD_VIA=http` drives `POST /api/agent` on the running app and checks the public preview link, so AI PROXY works. `BUILD_VIA=local`
runs the planner in the test process and checks the page inside its own cloud computer. Local mode cannot see AI PROXY calls, so `ai`
is neither passed nor failed there. `auto`, the default, picks http when `PUBLIC_URL` answers.

Measured on free models (2026-11-24, local mode): Impulse Kit passed on the first try in 11.5 minutes. InteractionKit took 24.5 minutes for
try 1 and 11 minutes for try 2. Plan on 10 to 25 minutes per try. With 2 cases at a time and an average of 1.5 tries, all 90 cases take
roughly 12 to 30 hours, so run them in batches (`BUILD_CASES=winners` first). A rerun only builds the cases that have not passed under
the current `CHECKS_VERSION`.

## What the first live runs showed

- **Impulse Kit: PASS, 100, 1 try.** Every must passed, with 4 `data-demo` controls marked.
- **InteractionKit: FAIL after 2 tries.** On try 1, the page never asked for the webcam and nothing changed when used. The repair message
  fixed the webcam (858 frames read on try 2). Try 2 still loaded MediaPipe from a URL that does not exist (`tasks-vision@0.10.3/vision.js`,
  HTTP 404), and the judge said it did not look like 17 gestures. The planner gave the repair to a Mikami, which does not get the
  capability catalog, so the verified recipe never reached the builder.

The check caught exactly what a person would have caught, and the repair loop fixed the first problem it was told about.

## Next levers, in order of expected effect

1. **Send the recipes with every build task.** The verified URLs reach only created shinigami today. Give the Mikami the catalog lines for
   the needs in its task, and when a failed file belongs to a library in the catalog, quote the catalog's URL in the repair message.
2. **Give the shinigami the grader.** Add `probeApp` as a tool the building shinigami calls before it answers, so it sees exactly what the check will see.
   This should turn most second tries into first-try passes.
3. **Recipe cards for the hardest winners.** The capability catalog already has a verified MediaPipe recipe. Do the same for Gaussian splats,
   pygbag, GnuCOBOL, a local IMAP server and a hardhat chain, each with URLs checked for HTTP 200.
4. **A CDN liveness check.** One offline-skippable test that fetches every CDN URL in the catalog, because a moved file fails `loads` for
   every winner that uses it.
5. **Choose the escalation by failure.** A `looks` failure needs a stronger model. A `loads` failure needs a different CDN URL.

## Known limits

- The judge is a vision model. It can be wrong in both directions, which is why it is one must among several observable ones.
- Hardware and paid-API winners are rebuilt on emulators and mocks (a fax page, a KaiOS screen, a local chain). The scoreboard says
  "rebuilt", not "identical".
- Model quotas and cloud-computer limits are real. A full run can stall on rate limits; the harness waits and retries on 429.
