## 2026-11-30 — backlog review (`amended`)

| | |
|---|---|
| Entry | backlog review pass |
| Captured (UTC) | `2026-11-30T09:42:21Z` |
| HEAD at review | `ae9f7264` (tree dirty) |
| Trigger | the run's hard ceiling: S262 (#828) changed docs/v3/LAWS.md (law L19), run R20261128T131047Z, focused |
| Stories `done` since last review | S262 |
| In flight | none |
| Turn-cap hits read | none |
| Verdict | `amended` |

**Findings / amendments**

Focused mid-run review (run R20261128T131047Z, `.claude/skills/run-backlog/SKILL.md` step 2, "Reviews inside a run"): the hard ceiling (S262, #828, changed `docs/v3/LAWS.md`: law L19). It covers the brief's focus plus the next 3 items, not a full sweep. In flight: none (S268 parked for its design match; S256 blocked on the owner's payment research; `.run/claims/` empty, `claims.ts review-edits` exit 0).

query: seed backlog --since 376f4d72 → S264, S258, S259, S253, S81, S202, S203, S204, S276, S268, S256, S280, S281, S279, S278, S277, S274, S273, S272, S262, S231
query: issues --since 2026-11-30T07:27:42.000Z → #824, #823, #822, #821, #820, #810, #808, #807, #806, #782, #762, #757, #710, #461 (as of 2026-11-30T09:26:18.000Z)
query: text withBtUserAgent → S254, S262, S264
query: text PoliteFetch → S254, S262, S264
query: text upstream-refused → S254, S264
query: text L19 → S139, S140, S144, S147, S262
query: path functions/src/adapters/http → S139, S216, S254, S262
query: path functions/src/services/recorder → S155, S234
query: path functions/src/services/backfill → S149, S150, S167, S264
query: item S264 → S264

## Focus 1: law L19 against every sender of MLB or Savant requests

L19 (`docs/v3/LAWS.md:35`) and its test's header (`functions/src/adapters/http/user-agent-law.test.ts:22-23`: "a job such as S264's Savant check … is added to the refusal drive below when it is built, as its own `it.each(refusals)` row"). The open senders found: **S264** (AC 12's check, `HEAD` on `sporty-clips.mlb.com`), **S234** (a new `HttpMlbStatsClient` method, weekly). **S276** sends nothing from the server (fence `packages/domain/src/`, `web/src/`; AC 5 fails on any browser request to an MLB host): satisfies L19 with nothing to join. No other open story touches `functions/src/adapters/http`, the recorder or `PoliteFetch`.

- **S264 AC 12 did not join the drive** (the parity review's note 1 too). Amended: its own `it.each(refusals)` row, driven as composed with the global `fetch` stubbed beneath `withBtUserAgent`.
- **S264 AC 12 is unbuildable on `PoliteFetch` as written.** `polite-fetch.ts:234-240` retries a 429 with no limit ("Throttling (429) is retried for as long as it takes", line 8) and sleeps up to `BACKOFF_MAX_MS` = 10 min inside one call. Input that breaks it: a tick at the cap where `sporty-clips.mlb.com` answers 429 → `PoliteFetch` loops and sleeps past the next per-minute tick, and AC 12's bound "`SAVANT_CHECKS_PER_TICK` times the most attempts `PoliteFetch` makes" is unbounded, so its own test ("every answer a 429 … no more fetch calls than that share") hangs. Also the AC said `PoliteFetch` retries "on a later tick", but it retries inside the call. In the Worker, `HttpMlbStatsClient` doesn't use `PoliteFetch` at all (`worker-app.ts:140,195` build it with the runtime fetch; only `scripts/backfill.ts:60` builds a `PoliteFetch`). Amended: nothing retried inside a tick; `PoliteFetch` only with a new option that turns in-call retries off.
- **L19's static half has a blind spot S264 could fall into:** `services/polite-fetch.ts` is on `NOT_MLB` (`user-agent-law.test.ts:59-62`) with its default global `fetch` (`polite-fetch.ts:119`), so `new PoliteFetch({ today })` used unwrapped by the job would send to MLB with no `BT_USER_AGENT`, and the static scan wouldn't see it. Amended: the job wraps it in its own code, the drive row runs the real chain, and `NOT_MLB`'s entry names the job.
- **The refusal line and the path:** AC 12 wanted the refusal line pathless (the path is a key-derived file name, AC 6), but `withBtUserAgent` logs `path: url.pathname` (`user-agent.ts:70-76`, `UpstreamRefusedLine.path`), and `SAVANT-DATA.md:23` says the line carries the path and that wrappers are made "in two places". Amended: the wrapper gets a way to leave the path out for this caller; AC 11 updates SAVANT-DATA's Terms-of-use paragraph and `user-agent.ts`'s header; `docs/v3/SAVANT-DATA.md` joins the fence.
- **The pause is the owner's call.** AC 12 had S264 stop until the next UTC day after a 401/403/451, but `SAVANT-DATA.md:23` keeps "normal cadence after one, with no back-off (whether to pause a refused host is the owner's to decide)", and `user-agent.ts:24` says the same. Amended: AC 1(i) asks the owner (recommended: stop until the next UTC day), stored so a later invocation honours it.
- **S234** AC 5 lumped a 403 with 5xx/timeouts under `REGISTER_RETRY_MS`'s one-hour retry; test "a 403 then a run inside the retry window, no second request, and one after it" asks again an hour after a refusal, which is retrying a refusal for a weekly job (L19; SAVANT-DATA's normal cadence). AC 4 said "Once S254 has landed" (it has) and "through `polite-fetch.ts` like the other Savant calls" (false at HEAD: `fetchSavantGameFeed`, `mlb.ts:636`, uses the client's `withBtUserAgent`-wrapped fetch, `mlb.ts:357`). Amended: a refusal waits for the weekly cadence; the method's row goes in `REQUEST_METHODS` (`functions/src/test/mlb-request-table.ts:37`), which L19's drive reads, so it is covered without a row of its own.

## Focus 2: S264 against S263's A10 and A8

Read A8 (`docs/v3/visual/game-shell/amendments/A8.md:29,35`) and A10 (`docs/v3/visual/game-rooms/amendments/A10.md:42-43`). S264's per-pitch-only rule, the expanded-row entry, no Live, Home first with a switch, dialog only, no S253 actions, Hide Scores unchanged, and AC 7's state order (A10 **Order** cites AC 7 by number, and AC 12 still sits after AC 11 so AC 7 holds) all match. The intake's title change (per pitch) is pending apply; this review's edit carries the same title. Findings:
- **AC 1(f)** offered two choices; the `/pending` question shows the owner three (the third: a design amendment drawing loading and error states). Amended to match, and AC 1 now says that an answer changing a ratified frame or rule ((f)'s amendment; (g)'s "Available on either broadcast", against A8's *"a clip opens on Home"*; (h)'s new names) needs that amendment ratified first: the coordinator writes a design story, S264 names it on `**Design:**`, and parks (rule 18).
- **AC 2** (ADR-031) didn't say which deployed Workers run the check. `wrangler.jsonc:20-21` puts the per-minute cron at the top level; staging (`wrangler.jsonc:105`) inherits it, and previews set `crons: []` (line 83). So a staging build with the package doubles the ~580 requests a game to MLB. Also the check's new tables need law L3's manifest label and a `COPY_RULES` entry (`baseball-copy.test.ts:682`, "every table the manifest labels none has a copy rule"), and that choice decides whether a copied branch asks MLB again for every copied game. Amended: the ADR picks both and says why; AC 12 names the labels.

## Focus 3: S280, S281, S225, S226, S228

Order 121.085 → 121.086 → 121.09 → 121.091 → 121.093. All five are barriers (fences reach `scripts/` and/or `.claude/`) and run one at a time, so they never overlap in time. S224 is `done` (#813) and S262 `done` (#828); S262 touched only `functions/` and `docs/v3/LAWS.md`, so none of the five changes. L19 names `@bt/functions#test`, not `@bt/scripts#test`, so S225's AC 5 rows (L12–L18, P8, P11; `LAWS.md:28-44`) are unchanged by L19. S225 carries its **Owner ruling:** line, so it can start in order. S226's `shadow` journal event and S281's new journal record both change `claims.ts`'s event kinds and `runs.ts`'s run entry, in sequence (S281 first), with no conflict. S228 depends on S226. The order holds.
- **S281 AC 4, broken by timing:** the run's last merge lands at T, `check-end` runs at T+2s, and GitHub hasn't created that push's CI run yet. The listing then shows nothing in progress, and the run reads green even if that run later fails. Amended: wait (within the same limit) for a run of `origin/stage`'s head commit, looked up by `head_sha` whatever its creation time, so a run with no merges doesn't wait forever.
- **S280:** ground truth holds (`rootScriptChange` `claims.ts:687`, `ROOT_PACKAGE_JSON` :151, `isBarrierPath` :669, `touched` :1701; root `preinstall` and `prepare` at `package.json:11,53`). Boundary found, not amended (owner question): a workspace package's own `package.json` is excepted from barriers (`PACKAGE_OWN_CONFIG`, `claims.ts:671`), so a `postinstall` added to `functions/package.json` (which S264's fence reaches) runs beside other items, though it changes what every item installs just as a root hook does. The owner's question was about root scripts only.

## Focus 4: the four parked questions

`.pending/needs-input.md` "Savant load", "Savant feeds" and "Savant names" (Blocks: S264) and "Every pitch" (Blocks: S273, S276). S264 AC 1 (f), (g) and (h) each park `blocked` and build nothing that depends on them; S273 AC 1 parks and draws nothing until answered; S276 depends on S273 (design gate) and AC 2 stops when S273 leaves it open. Two mismatches:
- **"Savant feeds"**'s recommended option ("Play whichever feed has it") is the opposite of S264 AC 1(g)'s recommendation, and it doesn't say that the answer amends A8's ratified *"a clip opens on Home"*. S264 now says that answer needs a ratified amendment first. **For the coordinator:** add that consequence to the pending entry (and to "Savant load"'s design-amendment option: a design story first, already there).
- **"Every pitch"**'s second option ("Inside the pitch list — a row in the pitch list, so A10's rule stands") is wrong: a row of its own in the pitch list sits outside the pitch rows, which A10's ## Interpretation forbids. S273 AC 1 amended so any placement outside a pitch's own expanded row carries the **Overrides:** line. **For the coordinator:** correct the pending option's "so A10's rule stands".

## Focus 5: the slow height tests

PR #828's run 46388745600, attempt 1, `flows` job 141745729520: `[mobile] S267 AC 4 cards one height in Plays` ✘ 30.0s twice, `S269 AC 1 cards one height with Hide Scores` ✘ 30.0s ("Test timeout of 30000ms exceeded"); the `Live` sibling passed at 28.4s and 28.7s. Attempt 2 (job 141749539305) passed them at 23.7–28.9s. Stage's latest (run 46390730066 at `ae9f7264`): 17.0–19.8s. Each test loads a fresh page six times in one test (`e2e/flows/matchup-cards.spec.ts:150-170`: 3 `WIDTHS` × real and long name; `scoreboard-card-height.spec.ts:68-82` the same way), so on a healthy stage runner it already uses 57–66% of the 30s timeout, and on a loaded pull-request runner 79–100%. A real defect, not a one-off: a red `ci-passed` on any PR that runs flows (and, under S281, a red stage marks a run not clean). **Recommendation:** a bug (precedent: #559, #730), one issue covering both specs (one pass: split each width into its own test, or `test.slow()` with why), priority **103.19**, just ahead of S264 (103.2), whose PR will run these flows. The coordinator files and accepts it (a review never records a bug's create).

## Check 1: coverage

- The parity review's (20261130T064106Z) items for the next backlog review: **S272 AC 7's target text**: already answered by the 065032Z review (AC 7 now names "design pending, S272" as the end of the last parenthetical). **S258's Gap predates "One membership"**: S258 depends on S256 (`blocked`), whose answer settles the former-backer benefit; S256 AC 5 now names S258 among the stories its answer changes, so S258 follows S256 rather than being rewritten now.
- The parity review's note via the coordinator: **S256's reach.** FEATURES `:74` (**Patreon login + tier gates**), `:243`/`:249` (**Modern membership (G3)**'s bullets) and INTENT `:52` (**Free vs patron entitlements**, "whether supporters get anything for their support is open") still read the model as open, though S256 records **Owner answer (support model):** *"One membership"* (2026-11-29). AC 4 named only FEATURES' Free vs paid and Modern membership rows and Tiers, and its fence left out INTENT. Amended: AC 4 names each place by heading, and `docs/v3/INTENT.md` (that row only) joins the fence. This review edits neither doc (its write scope).
- No ADR accepted since the last review. L19 is a law, not an ADR. Its work is S264's and S234's (above).

## Check 1b: Issue triage

triage: since 2026-11-30T07:31:32.000Z → none (as of 2026-11-30T09:36:01Z)

No open `enhancement` or `bug` issue was updated since. There are no open `bug` issues at all (`issues?state=open&labels=bug` empty), so there is no group to form. Calls: 0 done, 0 moot, 0 keep, 0 story, 0 ideas, 0 group. The slow-test bug above is recommended to the coordinator for filing; it is not yet an issue.

## Check 2: ground truth (the next 3 by priority, and the next startable)

- **S264** (103.2): depends S253, S81, S202, S203, S204, all `done`; design S263 `done`. Paths at HEAD: `functions/src/handlers/cache-control.ts` (`CACHE_LIFETIME_FLOOR_MS`, `STALE_WHILE_REVALIDATE_S`), `web/src/pwa/options.ts` (`RUNTIME_CACHED`, `isRuntimeCached`), `web/src/pwa/sw.ts`, `functions/src/test/counting-repos.ts`, `functions/src/services/backfill.ts`, `functions/src/deploy/build-inputs.ts`, `packages/domain/src/plays-room.ts` `runsOnRow`, `pitch-outcome.ts` `pitchCallLabel`, `types.ts` `lastName`, `LiveRoom.tsx` `matchupTitle`, `PlayerActions.tsx`, `player-links.ts` (`mlbVideoPageUrl`, `playerProfileUrl`), `video-quality.ts`, `entitlements.ts` `savantLinks` (true for every tier, `:42`), `video-play-links.ts`, `plays.ts` (`playId`, `actionPlayId`), `scripts/verify-S127.sh`, `functions/src/services/extras-repair.ts` (cron job `worker.ts:96`). All exist. The five workflows each hold `--frozen-lockfile` and no other workflow does, so AC 1(b)'s list is complete. ADR-031 is free (the newest is ADR-030, `ARCHITECTURE.md:1422`). `scripts/verify-S264.sh` is absent (work item 0 creates it). Turn cap 16 → 17 for the L19 row, the pathless line and the no-retry fetch.
- **S258** (121.032) and **S259** (121.033): both depend on S256 `blocked`, so neither can start. Their text didn't change since the last review. S258's Gap is handled through S256 AC 5 (check 1).
- **S280** (121.085) and **S281** (121.086), the next startable after S264: no dependencies (S224 `done`). Paths: `claims.ts` symbols above; `runs.ts` `check-end` :1057, `evidence` :1117, `summarizeRun` :346, `runEvidence` :580, `renderRunEntry` :666, `startedAt` :198; `TRIPWIRE_KINDS` `claims.ts:256`; `github.ts` `request` :165, `nextPage` :111, `github-fake.ts`, `runs.test.ts`, `claims.test.ts` exist. `.github/workflows/ci.yml` runs on `push` to `stage` with `cancel-in-progress` (`:9-14`), so a cancelled run is not red (S281 AC 1 holds). Fences can hold the ACs: S280 needs only `scripts/backlog-vault/` and the SKILL; S281 adds `run-judge.md`.

## Check 2b: the review-class checklist (`docs/v3/LOOP.md` §7)

- **S264** (rewritten in #819 and #826; next): checked against the code each AC names. Applied: *an assumption about a dependency's behaviour* (`PoliteFetch`'s retries, the wrapper's logged path; both broken, amended), *a law the change must join* (L19's drive, amended; L3's manifest and copy rule, amended), *an owner decision taken by the agent* (the refusal pause, moved to AC 1(i)), *a doc made untrue* (SAVANT-DATA's "two places" and path, amended with the fence), *cost and volume per environment* (staging's inherited cron, amended in AC 2), *resource bounds* (the subrequest arithmetic now one attempt a request), *a stale cross-reference* (AC numbers A10 cites: AC 7 unchanged). Database checks (`.claude/agents/db-reviewer.md`): AC 12 already requires an index for the next-due game and constant round trips at 1 and 50 games; the copy rule was the one gap (amended). Caching (AC 7) and the service worker store were checked against `cache-control.ts` and `options.ts`: hold.
- **S276** (inserted 2026-11-30): its fan-out is `useQueries` sharing S264's key; no server sender; a stale `readyAt` in Notes (amended to `savantCheckDueAt`). Applied: *a name that doesn't exist* (amended), *a second implementation* (none: title, link and reel rule reused).
- **S273** (rewritten): the owner question parks it; the pending option's mismatch (amended, Focus 4).
- **S280** (inserted): applied *input the rule misses* (a hook in a workspace package's own `package.json`, an owner question), *names checked against the spec* (pnpm 9's install lifecycle list matches its scripts page as quoted).
- **S281** (inserted): applied *ordering and timing* (the push-to-run gap, amended), *offline and auth failure* (AC 4 covers `gh` failure, 401, 404), *duplicates* (AC 3 compares refs by run id).
- **S234** (L19's other sender): applied *a law the change must join* (the `REQUEST_METHODS` row), *retry of a refusal* (amended), *a stale statement about HEAD* (the `PoliteFetch` claim, amended).
- **S256** (blocked; the parity note): applied *a doc made untrue left out of the fence* (INTENT, amended).

## Check 3: the order

No priority changes. S264 stays at the top: it's startable now and parks at once for its owner questions, whose answers come from `/pending`. S258 and S259 can't start. S280 and S281 come next, then S225, S226, S228. That is right: each is a barrier, and S225 sorts every test file at its base, S280's and S281's new tests among them. The one new item to place is the recommended slow-test bug at 103.19, before S264, because S264's own pull request will run those flows. Nothing is arguable enough for a `/pending` question. Current baseline (`docs/v3/backlog/frame/01 Current baseline.md`): S262's row was updated in its own commit (INDEX's **As of** at `ae9f7264` names it), and S262's `**Baseline:**` line exists. This review inserts and removes no story.

## Duplication sweep (ADR-025)

Code added since `376f4d72` (`git diff --stat`): S262's `user-agent-law.test.ts`, `mlb-request-table.ts` and `mlb.test.ts`, plus S268's checkpoint (`WinProbabilityCard.tsx`, `WinProbabilityLine.tsx`, `LiveStatus.tsx`, `LiveRoom.tsx`, `PitchView.tsx`, `PlaysPanel.tsx`). Searched: `MLB_HOST`'s host pattern against other host lists (`grep -rn mlbstatic`): only the law test has one. S268's added lines with `Math.`, `/ 100`, `percent`: only presentational positioning (`labelShift`, a y scale), and the values come from `series.currentPercent` and `winProbabilityX` in domain. None found. jscpd runs in `pnpm verify`'s `dup:check` (not run in this docs-only review).

## Personal-data sweep (ADR-028)

S264: new tables keyed by `gamePk`, `playId`, feed (no person). Its log lines are the adapter choice (never key or address) and the `upstream-refused` line (host and status). No browser key: the service worker store is settled under AC 1(f). Outside service: MLB's file host, no personal data sent. S234: stance rows by MLB person id (public players, `none` per its AC 5). S280 and S281: `.run/` journal refs are CI run URLs; S281 reads no actor fields into the journal. S276: none. S262's added code logs nothing new. None found.

## Owner questions (for the coordinator to put in `/pending`, `Blocks: none` unless said)

1. **S264 AC 1(i): after MLB refuses BT's clip check (401/403/451), should the check stop until the next UTC day?** Blocks: S264, and it's asked with (f)–(h). SAVANT-DATA leaves pausing a refused host to the owner. Options: stop until the next UTC day (recommended), stop until you say, or keep cadence apart from the refused clip.
2. **S280: should an install hook added to a workspace package's own `package.json` (e.g. `functions/package.json`'s `postinstall`) also make its story run alone?** Blocks: none. Today only the root's is covered (S280); a package's own `package.json` isn't a barrier (`claims.ts:671`). Options: S280 covers only the root, as you asked (recommended: no item has added one, and widening is a new barrier class), or a follow-up story that covers each unit's own `package.json` too.

Verdict: **amended**. Text records: S264, S234, S281, S273, S276, S256 (two). Frame note 00's Backlog reviews section was updated.
