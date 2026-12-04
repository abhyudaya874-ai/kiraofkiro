# The cast: Kira, the team and the Rems

Kira of Kiro is one lead agent and a team of specialists. Every shinigami has one domain, a hard list of tools it can touch, and no authority over money.
The only code that can move sandbox money is a pure function (`lib/verdict.ts`) called from one route. No shinigami can call it.

```mermaid
flowchart TB
  U["Kira<br/>the lead. Plans, delegates, answers.<br/>Only voice the user hears"]

  subgraph N["The team: each master of one domain"]
    R["Watari<br/>Tavily + Exa in parallel,<br/>cited answer"]
    B["Mello<br/>live cloud Chromium,<br/>asks a human at a CAPTCHA"]
    T["Mikami<br/>shell in the same cloud VM,<br/>jailed to /workspace"]
    P["Soichiro<br/>creates and settles a<br/>sandbox promise"]
  end

  subgraph S["Specialists"]
    RV["Ryuk<br/>Deal exam: attacks the real verdict<br/>with ten hostile worlds"]
    SIT["Matsuda<br/>Case Desk: compares payment rails<br/>cite-or-die, blind second opinion"]
    PR["Proctor<br/>scheduled sandbox canary"]
  end

  subgraph SP["Rems: PayPal's rivals as examiners"]
    S1["Rem of Stripe"]
    S2["Rem of Shopify"]
    S3["Rem of Apple"]
    S4["Rem of Adyen"]
    S5["Rem of Wise"]
    S6["Rem of Klarna"]
    S7["Rem of x402"]
    S8["Rem of Square"]
  end

  U --> R & B & T & P
  U --> RV & SIT
  RV --> S1 & S2 & S3 & S4 & S5 & S6 & S7 & S8
  S1 -. "one script-mode Watari each" .-> R
  P --> V{{"computeVerdict (pure)<br/>CAPTURE / RELEASE / WAIT"}}
  V --> PP[("PayPal sandbox")]
```

## The team (workers)

| Shinigami | Domain | What it really does | What it cannot do |
|---|---|---|---|
| **Watari** | the open web | Runs Tavily and Exa in parallel, merges and ranks sources, writes an answer with `[n]` citations that render as hover cards. Writes `*-sources.csv` and `*-notes.md` into the workspace. | Browse logged-in pages, run code, touch money |
| **Mello** | a live browser | Drives a real cloud Chromium (KERNEL): look, act, look again. Knows when it is stuck at a CAPTCHA or login and hands the browser to the person, then resumes from the same page. Never types credentials. | Pass a wall by itself; it asks for you |
| **Mikami** | a shell | Runs commands, writes and edits files, serves a page, in the same VM as the browser. Paths are jailed to `/workspace`. File changes stream as green/red line diffs. | Leave the workspace, reach the database |
| **Soichiro** | sandbox money | Matches a premium Newsroom article, creates a promise, approves the order on the live browser, calls settle, returns the unlock URL. | Decide. It asks the route; the route asks the pure verdict |

## Specialists

| Shinigami | Job | The rule that keeps it honest |
|---|---|---|
| **Ryuk** | Examines a deal *before* it ships: researches how deals like it fail, spawns rivals, attacks the real `computeVerdict` with ten hostile worlds, prints a ladder and a seal. | **Cite or die.** A rival survives only if every source was fetched, every quote is a substring of the fetched page, and the counter points at developer.paypal.com. Pass lines live in a table; no model writes one. |
| **Matsuda** | Case Desk: takes an idea, picks its payment needs from a *closed* list, researches every rail in rounds until each (rail, need) pair has a cited answer or the budget ends. Runs real Stripe test-mode and Square sandbox probes. | Unknown is a band, never a zero. Missing evidence is HOLD. A blind reader from a *different model family* sees only the typed grid. The receipt is hashed and a person confirms it. |
| **Proctor** | Scheduled canary. Diff-first: an equal fingerprint stops with no further work. | Opens a case only on a *confirmed* change. A check that cannot run is `missed`, never "no change". Zero model calls. |

## Rems (rivals as examiners)

A **frozen** roster, so scores stay comparable run to run. Each row is one analyst-set bar on structure only (never milliseconds, fees or approval rates), with a provenance label.

| Rem | Rival | What it is measurably better at (the bar) | Needs a key? |
|---|---|---|---|
| Rem of Stripe | Stripe | typed errors, test clocks, no dashboard detours | `STRIPE_SANDBOX_KEY` |
| Rem of Shopify | Shopify | the offer is machine-readable where agents shop | `SHOPIFY_SANDBOX_KEY` |
| Rem of Apple | Apple Pay | one tap, biometric, no forms | `APPLE_SANDBOX_KEY` |
| Rem of Adyen | Adyen | routes across rails | `ADYEN_SANDBOX_KEY` |
| Rem of Wise | Wise | a quoted FX truth before the commit | `WISE_SANDBOX_KEY` |
| Rem of Klarna | Klarna | defer and soften the price | `KLARNA_SANDBOX_KEY` |
| Rem of x402 | Coinbase x402 | machine-native capture with no human in the loop | none: measured from the run log |
| Rem of Square | Square | sellers reachable inside ChatGPT and Claude | `SQUARE_SANDBOX_KEY` |

**A Rem row never gates the seal.** It is the competitive delta on the receipt: information for the next build, not a refusal.
A missing key reports `NOT_MEASURABLE` with the env name, never a pass.

The chain is `Kira -> Ryuk -> Rem -> Watari`. `admitSpawn` (`lib/swarm/tree/policy.ts`) is the only place a spawn is allowed. It enforces reason, privilege, dedupe, repeat, depth, fan-out, node count, loop caps, budget share and deadline.
A child's tools, spawn kinds and budget are the **intersection** of its parent's (`attenuate`). The tool enum has no PayPal, database or money member, so no shinigami at any depth can be handed one.

## Effort: how strong a shinigami is

The pill in the prompt box changes which allowlisted models lead, how many race on each call, and how many planning rounds Kira gets. It never reaches a model that is not on the server roster.

| Level | Colour | Leads with | Models raced | Planning rounds |
|---|---|---|---|---|
| Light | green | GPT-OSS 20B | 2 | 4 |
| Standard | blue | free-model rotation across every provider | 2 | 6 |
| High | red | GPT-OSS 120B | 2 | 6 |
| Ultra | purple | Nemotron 3 Ultra 550B | 3 | 8 |
| Custom | | one pinned model, the rest as fallback | 1 | by level |

Effort has a colour and a size: the slider fill, the pill dots, Kira's gradient and halo, and every orb on screen follow it, and each step draws the orbs a little bigger.
Context rings show real token counts per call (exact from Groq, Bluesminds and OpenRouter; estimated, and labelled "about", where a provider sends none).

## Model and search providers

Free tiers only, rotated with a 429 cool-down so one rate limit never stops a run.

| Provider | Role |
|---|---|
| Groq | primary fast model (GPT-OSS 20B and 120B) |
| NVIDIA NIM | Nemotron family, flash models |
| Bluesminds | Nemotron Ultra 550B, Kimi |
| OpenRouter | `:free` models only. The suffix is enforced in code, so a paid model cannot be requested |
| TokenRouter | optional routed gateway models |
| Tavily + Exa | web search, run in parallel, merged and deduplicated |
| KERNEL | the cloud Chromium and shell VM |
