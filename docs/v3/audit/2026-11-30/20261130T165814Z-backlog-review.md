## 2026-11-30 — backlog review (`amended`)

| | |
|---|---|
| Entry | backlog review pass |
| Captured (UTC) | `2026-11-30T16:58:14Z` |
| HEAD at review | `75e9c17a` (tree dirty) |
| Trigger | run R20261128T131047Z hard ceiling: S226 (#844) changed .claude/skills/run-backlog/SKILL.md and .claude/skills/verify/SKILL.md, and pnpm verify itself (scripts/verify.sh runs the precise gate in shadow beside every --all gate; the commit hook's selection moved to scripts/backlog-vault/test-selection.ts, units from readUnits); ceiling 1 of 10 stories merged; tracker 2/10 against 7 |
| Stories `done` since last review | S226 |
| In flight | none |
| Turn-cap hits read | none |
| Verdict | `amended` |

**Findings / amendments**

**Focused mid-run review** (run R20261128T131047Z, the fourteenth of 2026-11-30): the tracker's focus (S226's merged skill text against S228's `depends_on` and scope; S233's fence after the finishing-gate change) plus the next 3 eligible items (S264, S228, S233; S268 is `doing`, parked for its design match, and S258 and S259 wait on S256, `blocked` on the payment provider). Not a full sweep. In flight: none.

query: seed backlog --since a0f1085e → S264, S258, S259, S253, S81, S202, S203, S204, S276, S268, S256, S228, S233, S226, S225, S186
query: issues --since 2026-11-30T15:00:01.000Z → #762, #712, #690, #688, #687, #375 (as of 2026-11-30T16:43:32.000Z)
query: next 6 → S268, S264, S258, S259, S228, S233
query: next 10 → S268, S264, S258, S259, S228, S233, S230, S237, S234, S235
query: next 40 → S268, S264, S258, S259, S228, S233, S230, S237, S234, S235, S231, S232, S236, S270, S271, S272, S273, S274, S275, S276, S277, S278, S279, S176, S177, S178, S179, S180, S181, S182, S183, S185, S90, S186, S187, S188, S189, S190, S92, S91
query: item S228 → S228
query: dependents S226 → S228
query: text precise gate → S226
query: text shadow → S226
query: item S104 → S104
query: item S263 → S263
query: text 121.57 → none

Debt report (`scripts/review-debt.sh --json`): base `a0f1085e`, done since S226, in flight none, one event `verify-changed scripts/backlog-vault/verify-plan.ts`; no turn-cap hits.

## What S226 merged (read at `75e9c17a`)

`git diff --stat a0f1085e..HEAD`: 29 files. `scripts/backlog-vault/test-selection.ts` (new, 174 lines): `readWorkspace`, `WHOLE_SUITE_UNITS`, `FIXTURE_READER`, `RUN_EVERYTHING`, `withDependents`, `selectTests(changed, units, turbo)` (pure, one `TestRun` per unit, `full` or `related` with the changed paths) and `testCommand` (`vitest related --run --passWithNoTests …`, never coverage). `scripts/backlog-vault/pre-commit-tests.ts` now calls `selectTests(staged, units, turbo).map(testCommand)` (line 75) and `stampSkip` (S222). `scripts/backlog-vault/verify-shadow.ts` (653 lines): `precisePlan`, `selectionOf`, `countTestFiles` (sums Vitest's `Test Files … (<n>)`), `ioWith`, `PRECISE_TIMEOUT_S` 900, `gitDir`, `report` (`TRIAL_SIZE` 20). `verify-plan.ts`'s `readUnits` now sorts and carries each unit's `workspace:` deps. `scripts/verify.sh`: `shadow_begin`/`shadow_end` only around a `--all` gate, never under GitHub Actions, `BT_VERIFY_SHADOW=0` off; `--summarize` added to the full run. Skills: run-backlog step 6 prints the trial's line and puts the result to the owner at 20; verify's SKILL describes the shadow run. `node scripts/backlog-vault/verify-shadow.ts report` at this review: "Shadow trial: 1 of 20 pull requests observed, 0 misses, 0 disagreements", median full gate 189 s, precise 207 s over 2 gates.

## Check 1: coverage

- **What S226 leaves.** The trial's decision (adopt the precise gate, an ADR-030 rule 8 change) is the owner's at 20 observed; run-backlog step 6 carries it, so no story is missing. Nothing S226 added is unowned.
- **The thirteenth review's hand-offs.** "S226's precise gate once it ships (does it select `e2e/` and every unit)": yes. `selectTests` takes its units from `readUnits` (`pnpm-workspace.yaml` lists `packages/*`, `functions`, `web`, `scripts/backlog-vault`, `scripts/laws`, `tools`, `e2e`), so a unit added later and `e2e/` are selected; `withDependents` follows each unit's `workspace:` deps. "Whether S264's grader and ADR-031 kept the copy rule and the Workers that run the check": S264 isn't built; its AC 2 still names `COPY_RULES` and the Workers. The `.pending/needs-input.md` questions it listed are still open (10 sections, read by header).
- **Doc parity hand-off:** the newest parity entry (`20261130T150653Z-parity-review.md`) queues "**For the next backlog review:** none".
- **Bugs and issues:** no open `bug` issue; issues changed since the window (#762 S264, #712 S233, #690 S228, #688 S226 closed, #687 S225 closed, #375 S186) are all story issues read here or closed by their merges.

## Check 2: ground truth (S264, S228, S233)

- **S264** (p103.2, `todo`): depends on S253, S81, S202, S203, S204, all `done`; design S263 `done` (#761). Paths at HEAD, all present: `functions/src/services/polite-fetch.ts` (`BACKOFF_MAX_MS`), `functions/src/adapters/http/user-agent.ts` (`UpstreamRefusedLine`, `REFUSAL_STATUSES`), `functions/src/adapters/http/user-agent-law.test.ts` (`NOT_MLB`), `functions/src/services/extras-repair.ts`, `functions/src/services/backfill.ts`, `functions/src/deploy/build-inputs.ts`, `functions/src/handlers/cache-control.ts` (`CACHE_LIFETIME_FLOOR_MS`, `STALE_WHILE_REVALIDATE_S`), `web/src/pwa/options.ts` (`RUNTIME_CACHED`, `isRuntimeCached`), `web/src/pwa/sw.ts`, `web/src/components/videos/PlayerActions.tsx`, `web/src/components/game/LiveRoom.tsx` (`matchupTitle`), `packages/domain/src/plays-room.ts` (`runsOnRow`), `packages/domain/src/pitch-outcome.ts` (`pitchCallLabel`), `packages/domain/src/player-links.ts` (`mlbVideoPageUrl`), `packages/domain/src/entitlements.ts` (`savantLinks: true`), `packages/domain/src/types.ts` (`lastName`), `docs/v3/visual/game-rooms/amendments/A10.md`, `docs/v3/visual/game-shell/amendments/A8.md`; all five workflows run `--frozen-lockfile` (ci 6, deploy 6, the other three 1 each). Commands: `pnpm api:breaking`, `pnpm design:capture`, `pnpm comments:stale`, `pnpm size` in the root `package.json`. Turn cap 17: S226 added no turn to it (the shadow run is the gate's own time). Fence: S226 changed nothing S264 names.
- **S228** (p121.093 → 121.57, `todo`): depends on S226, `done` (#688 closed). Paths: `packages/domain/package.json` still exports only `"."`; `HOT_FILES` (`claims.ts:158`) and run-backlog step 3.2 (`SKILL.md:62`) still name `packages/domain/src/index.ts`, so AC 5 is not partly done; `e2e/select-specs.test.ts` present; `eslint.config.js` has no `no-restricted-imports` block yet and lints with `projectService`; `functions/tsconfig.json` includes `src`. Bare `@bt/domain` importers at HEAD: 133 `functions/src`, 113 `web/src`, 4 `packages/ports`, none in the tooling (only strings and test data) and none in `web/src/api/generated/`, so AC 4's rewrite stays inside the fence. Vitest 3.2.7 (`vitest list` has `--filesOnly` but no related mode, so AC 1 counts by running the related tests). Turn cap 14 unchanged: the counting reuses S226's pieces.
- **S233** (p121.095, `todo`): depends on S104, `done`. Paths and names at HEAD: `packages/domain/src/live.ts` (`HITS` 114, `NOT_AT_BATS` 117, `RUNNER_EVENT` 123, `batterLine` 132), `pitch-outcome.ts` (`isSwingingStrike` 33), `savant.ts` (`readSavantField` 84, `mergeSavantPitches` 107, `savantPullDue` 192, `batSpeed`), `window.ts` (`STATUS_KINDS` 75, `isFinalStatus` 129), `scoreboard-date.ts` (`mlbToday` 56), `schedule-month.ts` (`dayRegularSeason` 110, `storedGameType` 122), `past-finished.ts` (`GAME_RECHECK_CLAIM_LEASE_MS` 78), `player-links.ts` (`PERSON_ID_MAX`, `PERSON_IDS_PATTERN`), `types.ts` (`codedGameState` 364), `functions/src/services/player-ids.ts` (`dueRegisterFile`), `claimRegisterFile` in the repos and contract, `functions/src/adapters/postgres/connect.ts` (`inDatabaseScope`), `functions/src/worker.ts` (`ctx.waitUntil`), `cache-control.ts` (`PLAYER_PROFILES_CACHE_CONTROL` 137), `baseball-copy.ts` (`COPY_RULES`, `NEVER_COPIED_WHY`, `neverCopied`), `functions/src/test/counting-repos.ts`, `seed.ts`/`seed.test.ts`, `data-classification.ts`, `fixtures/raw/savant-gf-823823.json`, `docs/v3/SAVANT-DATA.md`, `docs/v3/SAVANT-CATALOGUE.md`; tables `games_official_date` (0000), `game_states` (0001), `schedule_days` (0000), `player_register_files` (0008), `venue_fields` (0009); migrations live under `functions/src/adapters/postgres/migrations/`, inside the fence; `parseSavantGameFeedResponse` in `packages/mlb-api/src/parse.ts:1914` (functions depends on mlb-api).
- **S233's fence after the finishing-gate change (the tracker's focus):** holds. The shadow run writes `bt-verify-shadow.log` and `.jsonl` in the worktree's git directory, its full run's `--summarize` writes `.turbo/runs/` (git-ignored, `.gitignore:8`), the run journal sits in the main checkout's `.run/`, and the completion fragment's `Shadow gate` rows go to `docs/v3/audit/`, inside every fence (rule 13). So `story_own_changed_files` sees nothing new. S233's own `functions/vitest.config.ts` change runs `functions`' whole suite in the precise gate (`ownSetup`), and its `packages/domain` changes reach `functions` and `web` through the barrel (about 170 test files, under the 15-minute shadow limit); neither changes the verdict, which the full gate alone decides. No amendment.

## Check 2b: adversarial pass

- **S228** (rewritten here): items 14, 16, 17, 18, 24, 25, 9, 11.
  - **14 (matching too broadly).** AC 1 sampled "every domain module changed by the last 30 commits … that touched `packages/domain/src/`". Most such commits also add an export line to `index.ts`, so `index.ts` would be sampled; in the copy nothing imports it, its reach is 0, and the copy's median falls without any narrowing, so AC 2's bar could pass on that alone. Amended: the barrel and test files are left out, and a commit that touched only them adds no module.
  - **17 (a value says what its label says).** "the median reach falls by at least half" didn't say which median or what a module's reach is. Amended: a module's reach is its `functions` plus `web` counts; the bar is the copy's median at most half the original tree's.
  - **16 (what a tool actually sees).** AC 4's grader lints "a fixture file in a temporary directory". A file outside the repository is outside the flat config's base path, so ESLint ignores it with a warning and reports nothing, and with `projectService` a file no `tsconfig.json` includes fails to parse. Either way the check can't show the rule. Amended: the fixture is a temporary file inside a linted, type-checked folder (`functions/src/`), removed by the grader's trap.
  - **18 (work already done isn't still queued or contradicted).** The Reuse check named the selection "in `scripts/backlog-vault/pre-commit-tests.ts` … or wherever S226 put it". S226 put it in `test-selection.ts` and added `countTestFiles`. Amended: both named. AC 5 isn't partly done (`HOT_FILES` still names the barrel). Nothing in S228 is redundant with S226.
  - **24 (a list that claims a class).** "about 240 files across … and the tooling": the tooling has no import of the package. Amended to the counts at `75e9c17a`.
  - **Gap and Impact against what S226 merged (18).** The Gap cited "a domain change's local gate took 428 s", and the Impact promised "a change re-runs only the tests that use that piece". But only the commit hook (`selectTests`, which skips its rerun on a stamped tree, S222) and the shadow's precise gate follow Vitest's import graph. `pnpm verify`, the finishing gate and CI run whole unit `test` tasks through Turborepo, which subpaths don't narrow. Amended: both say the finishing gate gains only if the owner adopts S226's precise gate.
  - **25 (a limit in the unit the tool counts).** Turn cap 14 is turns. Running Vitest per sampled module in two trees costs wall time, not turns. No change.
  - **9 (generated files inside the fence).** No generated file imports `@bt/domain` (`web/src/api/generated/`, `openapi/`); none regenerates. **11 (contradictions):** the reordering note and the barrel-exporting stories' note now agree: those stories come first and S228 converts their modules.
- **S264**: items 16, 20, 9, checked only against S226's change, since earlier 2026-11-30 reviews ran the full checklist on it. **16/20:** AC 6's key search reads `git ls-files -co --exclude-standard`, the story's diff and its commit messages. The shadow's outputs (git dir, `.turbo/runs/`) are outside that set and hold no address (tests use stand-ins, AC 5), and the committed `Shadow gate` rows are in the story's diff, which the search reads. **9:** S264's changes to `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml` and `turbo.json` are `RUN_EVERYTHING` or turbo inputs for the precise gate, which decides nothing. No break.
- **S233**: items 20, 16, 9, 2, 21, 12, 7, against S226's change and at HEAD. **20/16:** fence as above. **9:** the migration and its `meta/` snapshot are under `functions/src/`, and no law under `scripts/laws/` or `tools/` reads migrations or `COPY_RULES` (grep: none). **2:** the sweep cursor and per-game state are rows, which survive a restart. **21:** `extracted_version` is compared with the same database's `games` version. **12:** seasons are by `mlbToday`'s New York date, with boundary tests named in AC 8. **7:** S233 makes no MLB request. No break.

## Check 3: order

- **S228 moved after S226's trial** (121.093 → 121.57, between S279 at 121.56 and S176 at 122). It is a barrier rewriting about 250 files, and its finishing-gate payoff waits on the owner's precise-gate decision, which the trial puts to them at 20 observed (1 now). The roughly 19 items now ahead of it (S264, S233, S230, S237, S234, S235, S231, S232, S236, S270–S279) give the trial its pull requests first. With S228 after them, S271, S274, S275 and S276 add their index lines as written and S228 converts them, so no rewording follows. This is arguable (the measurement alone is cheap and could run now), so the call is recorded and asked in `.pending/needs-input.md` (`S228 order`, `Blocks: none`).
- **Unchanged:** S264 stays first among eligible items (the owner's top placement). S233 becomes the next eligible after S264, its dependency `done`. S258 and S259 still wait on S256. S226's landing made nothing above obsolete.
- **Current baseline:** the "Pull-request checks (CI speed)" row carries S226's selection, shadow gate, report and back-out; the As of line is built from S226's snapshot. Nothing this review changed reaches a baseline row (S228 is unbuilt).

## Duplication sweep (ADR-025)

Read S226's new code: `test-selection.ts`, `verify-shadow.ts`, `shadow-result.ts`, the `pre-commit-tests.ts` rewrite, `verify-plan.ts`. Searched `scripts/`, `tools/`, `functions/src/`, `packages/`, `web/src/` for a second `Test Files` parser (only `countTestFiles`), a second `median` (only `verify-shadow.ts:525`), a second test selection (the hook now calls `selectTests`; its old lists are gone, `-256` lines), and the git-directory reader. The only repeat is one line: `git rev-parse --absolute-git-dir` in `verify-stamp.ts:134` and `verify-shadow.ts:298` (`gitDir`). That is a git call, not a value derived from BT data, so no amendment. No other duplication found.

## Personal-data sweep (ADR-028)

S226 (the one `done` story since) adds no table, stored field, outside service, browser key or log line holding personal data: its shadow log, run-journal event and ledger rows hold task names, file paths, exit codes and times. Of the next three: S228 adds no data. S233's `player_game_facts`, `player_facts_games` and `player_facts_sweep` hold MLB players' public game figures, labelled `none` with `postgresTables` entries (its AC 9) like `player_ids`. S264's clip-check table holds `gamePk`, `playId` and feed answers, labelled `none` (AC 12), and its refusal line drops the path. None found.

## Issue triage

triage: since 2026-11-30T15:09:15Z → none (as of 2026-11-30T16:52:13Z)

No open `enhancement` or `bug` issue was updated since; there is no open `bug` issue at all (the open-bug listing without `since` returned none), so no group exists or is proposed. Calls: done 0, moot 0, keep 0, story 0, ideas 0, group 0.

## Amendments

1. **S228** (`docs/v3/audit/2026-11-30/20261130T165557Z-S228-edit.md`): the Reuse check and AC 1 name S226's `selectTests`, `readWorkspace`, `testCommand` (`test-selection.ts`) and `countTestFiles` (`verify-shadow.ts`); AC 1 leaves `index.ts` out of the sample and gives the copy its own installed workspace; AC 2's bar compares the two trees' medians; AC 4's ESLint fixture is linted where the flat config and typed linting reach; Gap's importer counts are corrected, and Gap and Impact say the finishing gate gains only if the owner adopts S226's precise gate; an **Order** note, the barrel-exporting stories' note reworded for the new order, and priority 121.093 → 121.57.
2. Frame note 00's **Backlog reviews**: this review is the last one, and the thirteenth becomes an earlier review.

`claims.ts review-edits` over the changed files: exit 0. `pnpm backlog:check`: "the frame notes and the story text records are consistent". No open pull request carries an S228 text record (each open PR's files listed through REST).

## Questions for the owner

- `.pending/needs-input.md`, `S228 order`: should S228 wait until the owner has decided S226's precise-gate trial (recommended, as recorded), or be built next (priority 121.093)? `Blocks: none`; the verdict doesn't wait on it.

## Verdict

`amended`: S228 rewritten and re-ordered. S264 and S233 hold at HEAD and against S226's change.
