## 2026-11-30 — backlog review (`amended`)

| | |
|---|---|
| Entry | backlog review pass |
| Captured (UTC) | `2026-11-30T06:50:32Z` |
| HEAD at review | `adda4754` (tree dirty) |
| Trigger | run hard ceiling: S224 (#813) changed .claude/skills/run-backlog/SKILL.md and added .claude/agents/run-judge.md (focused, mid-run, ninth) |
| Stories `done` since last review | S223, S224 |
| In flight | none |
| Turn-cap hits read | none |
| Verdict | `amended` |

**Findings / amendments**

**Focused mid-run review** (run R20261128T131047Z; `.claude/skills/run-backlog/SKILL.md` step 2, "Reviews inside a run"). It was due at the run's hard ceiling: S224 (#813) changed a rule file. The coordinator's focus: (1) S224's rule edits against `docs/v3/LOOP.md`, `CLAUDE.md` and the other skills and agents; (2) S225, S226 and S228 against the merged S224 and S223; (3) the next 3 eligible items and the order around them; (4) the two "S224 follow-ups" parked in `.pending/needs-input.md`. Also covered: S272 to S276, inserted since the last review (owner-directed, PR #805, no skip logged), for check 2b and check 3. This was not a full sweep. Nothing is in flight. Parked, not claimed: S204, S203, S263, S269, S256 (`claims.ts list` is empty).

query: seed backlog --since 566d81c6 → S272, S273, S274, S275, S276, S268, S264, S258, S270, S271, S263, S81, S176, S177, S204, S269, S253, S202, S203, S259, S256, S262, S227, S225, S267, S224, S223
query: issues --since 2026-11-30T00:42:23.000Z → #810, #809, #808, #807, #806, #783, #782, #781, #704, #687, #686, #685, #463, #461 (as of 2026-11-30T06:33:18.000Z)
query: item S225 → S225
query: item S254 → S254
query: text package's index → S271, S274, S275, S276
query: text domain/src/index.ts → S90, S156, S187, S228
query: text exported from → S17, S46, S48, S90, S159, S170, S177, S190, S204, S228, S267, S268, S271, S274, S275, S276

## 1. Coverage

- **S224's rule edits against the other rule files.** `git diff 566d81c6..adda4754 -- .claude/` shows two changes. The first is run-backlog step 3.1/3.2: a package's root `*.config.*` and `tsconfig*.json` are no longer barriers and are keyed hot files, the root `package.json` passes when the change is one added script, and a `turbo.json` at any depth is a barrier. The second is step 3's **Concurrency** and step 6: a counted run is clean only on the `run-judge` agent's verdict plus no tripwire, and the agent is added in `.claude/agents/run-judge.md`. I searched `CLAUDE.md`, `docs/v3/LOOP.md`, every `.claude/agents/*.md` and `.claude/skills/*/SKILL.md`, rules 1 to 23 in frame note 00 (lines before 181) and `docs/v3/ARCHITECTURE.md` for `barrier`, `clean`, `concurren`, `hot file`, `tripwire`, `vitest.config.ts`, `tsconfig.base.json` and `turbo.json`. LOOP §7 step 5 (`LOOP.md:124`) and §9 (`:184`) still say "each rules pull request is a barrier", which holds because `.claude/` is still in `BARRIER_DIRS` (`claims.ts:161`). No other file describes the old findings bar or the old barrier list, so I found no contradiction. The commands the rules name exist: `runs.ts evidence` and `check-end` (`runs.ts:32,46`), `claims.ts run event tripwire|clean-verdict` (`claims.ts:61-62`, `RUN_KINDS` `:250`). The Current baseline describes S224 (`01 Current baseline.md:45`) and S223 (`:42`).
- **Stale text found (rule file, frozen while the run is open; passed to the coordinator).** Step 3.1 says "`e2e/` (not a workspace package; its `vitest.config.ts` runs the selector tests inside `pnpm verify`)", and the comment on `PACKAGE_OWN_CONFIG` (`claims.ts:178`) says the same. That has been false since S168: `pnpm-workspace.yaml` lists `scripts`, `tools` and `e2e`, and `e2e/package.json` exists. The behaviour is deliberate: only `packages/<name>/`, `functions/` and `web/` get the exception (`claims.ts:181`). Step 3.1's parenthetical "(`pnpm-workspace.yaml`'s `packages/<name>/`, `functions/` and `web/` …)" is accurate. Only the reason given for e2e is wrong. Checklist 24 applies: the list claims a class ("a workspace package") but covers only some of its members. The SKILL line goes into the wave boundary's rules pull request. The `claims.ts` comment is now S225 AC 10's (amended), since S225 adds a unit.
- **The last review's queue.** "S224's AC 1 lists `turbo.json` as a barrier that stays, though `is_reviewer_path` says it is none" is resolved at HEAD: S224 added `turbo.json` to `BARRIER_FILES` and `TURBO_JSON` (`claims.ts:160,163`). "S204 and S268 … top bar" is still with the owner (`.pending/needs-input.md`, "Game header").
- **The parity review's queue** (`docs/v3/audit/2026-11-30/20261130T022808Z-parity-review.md`, "For the next backlog review"):
  - S264 predates S263's answers. S264 can't start: it depends on S263 (`doing`, waiting for ratification, `.pending` "Ratify S263") and on S203/S204. It is re-scoped when S263 is ratified, and the item is carried forward.
  - The Attributions photo line is still unanswered (`.pending` "Photo credit"), carried forward.
  - The membership rows wait on S256 (`blocked`), carried forward.
- **Bugs and issues.** Every issue `issues --since` lists is a story issue (#685 to #810). There are no open `bug` issues (REST listing below), so no bug's priority needs placing and none is missing a fields block.
- **Owner follow-ups (focus 4; not decided here).**
  - **(1) Lifecycle-hook root scripts: should become a small story.** `rootScriptChange` (`claims.ts:676-746`) passes any one new key under `"scripts"`. A new `postinstall` runs in every worktree's `pnpm install` (`scripts/worktree-for.sh` installs). A `pre<name>`/`post<name>` hook runs around an existing script: pnpm 9.15.0 (`package.json:6`) runs them, and `preverify` or `pretest` would change the gate itself (drift event 7). `prepare` and `preinstall` already exist (`package.json:11,53`), so changing them is already a barrier. The story would make `rootScriptChange` report a script named `prepare`, `preinstall`, `install`, `postinstall`, `prepack`, `postpack`, `prepublishOnly`, or `pre`/`post` plus an existing script's name, with a `claims.test.ts` row for each. It would be a barrier (`scripts/backlog-vault/`) with a cap of about 3.
  - **(2) Red-stage detection at the run's end: worth a story, lower value.** Today the tripwire relies on the coordinator logging it. A missed one counts a run as clean and lets `C` rise to 3. `runs.ts check-end` could read `GET /repos/{owner}/{repo}/actions/runs?branch=stage&created=>=<run start>` and warn on a failed run that has no tripwire logged. It needs a stubbed client in tests, and it adds network to a script that is offline today.
  - Both harden S224 in the same files (`claims.ts`, `runs.ts`). If the owner says yes to either, one story sits at **121.085**: after S224's slot (121.08), before S225 (121.09), since it narrows S224's own exception. It would be after S262 (121.058).

## 1b. Issue triage

**Issue triage**

triage: since 2026-11-30T00:52:35Z → none (as of 2026-11-30T06:42:52Z)

- Enhancements changed since `<T>`: none (`gh api repos/{owner}/{repo}/issues?state=open&labels=enhancement&since=2026-11-30T00:52:35Z` returned nothing).
- Bugs changed since `<T>`: none. Open bugs, any age: none (`labels=bug`, no `since`, returned nothing), so no group is possible.
- Groups decided: none. Groups proposed: none. Calls: done 0, moot 0, keep 0, story 0, ideas 0, group 0.

## 2. Ground truth: the next 3 eligible, plus S228

The next 3 `todo` items by priority are S268 (103.135, waits on S204 `doing`), S264 (103.2, waits on S203, S204 and S263, all `doing`) and S258 (121.032, waits on S256 `blocked`), and none of them can start. The next 3 **eligible** items are **S262** (121.058, depends on S254 `done`), **S225** (121.09, no hard dependency; prefer-after S224 `done`) and **S226** (121.091, depends on S222 `done`). I also covered **S228** (121.093, depends on S226 `todo`) as the brief asked. S233 (121.095) depends on S104, and S270 and S272 (design stories, no dependencies) come later.

- **S262.** Paths: `functions/src/adapters/http/user-agent.ts` (`BT_USER_AGENT` :19, `REFUSAL_STATUSES` :26, `withBtUserAgent` :53), `functions/src/services/polite-fetch.ts`, `functions/src/adapters/http/mlb.test.ts`, `functions/src/handlers/cookie-law.test.ts` and `scripts/backlog-vault/laws.test.ts` all exist. `docs/v3/LAWS.md` ends its L-rows at L18 (`:34`), so L19 is free. Re-grepping `functions/src` for direct global-fetch use found no file beyond AC 2's list that calls the global `fetch` outright (`deploy/bootstrap.ts:144,185` call `api.fetch`, a member). AC 2 already says the story re-checks the list at its start. The step is `@bt/functions#test`, which exists. Turn cap 5 still holds: nothing it builds on changed since 2026-11-28. Fence: the work fits `functions/src/`, `functions/vitest.config.ts` and `docs/v3/LAWS.md`. **Barrier.** `is_reviewer_path('docs/v3/LAWS.md')` is False when evaluated, and `isBarrierPath` doesn't name LAWS.md either. The story is still a barrier, because its fence `functions/src/` reaches `functions/src/scripts/` and `functions/src/deploy/`. Its note gave LAWS.md as the reason, which was wrong. Amended.
- **S225.** Paths: `turbo.json`'s `@bt/scripts#test` (`turbo.json:151-178`, inputs include `$TURBO_ROOT$/docs/**`, `changelog.d/**`, `releases/**`), `scripts/backlog-vault/review-debt.test.ts`, `test-load.test.ts`, `laws.test.ts`, `ci-law.test.ts`, `verify-chain.test.ts`, `scripts/pre-commit-tests.ts`, `scripts/verify-plan.ts` and `scripts/backlog-vault/vitest.config.ts` all exist. `ci.yml:119` runs `pnpm --filter @bt/scripts test` (AC 9's "today" holds). LAWS.md has 9 rows naming `@bt/scripts#test`, matching the Gap. The owner's ruling is recorded. Dependency: prefer-after S224 is `done` (#813). Its note still said S224 was parked on `story/S224`, which is stale. Amended. **Fence vs AC 2** (rule 10): the ruling puts the law tests in "a workspace unit of their own", but the fence has no new top-level directory. `scripts` is one unit (`scripts/package.json`), and Turborepo doesn't support a package nested inside another, so the unit has to come from splitting `scripts/` into units (inside `scripts/` and `pnpm-workspace.yaml`), or the story stops and reports. All 52 `scripts/` test files are under `scripts/backlog-vault/`. Amended as a note. Turn cap 14 stands.
- **S226.** Paths: `scripts/pre-commit-tests.ts`, `scripts/verify.sh` (`stamp_begin` :41, `stamp_end` :46, called at :53, :56, :62, :77), `scripts/verify-stamp.ts` (`beginGate` removes the stamp :154-157, and `endGate` writes it only when the manifest matches :167-179, as AC 3 says), `scripts/with-verify-lock.sh` (`BT_VERIFY_LOCK_HELD` :24, :34, :104), `scripts/verify-plan.ts`, `scripts/verify-record.ts` and `scripts/backlog-vault/verify-stamp.test.ts` all exist. Nothing named `shadow` or `BT_VERIFY_SHADOW` exists yet, which is what the story creates. Dependency S222 is `done`. Overlap: S225's AC 7 rewrites the same hook's suite selection that AC 1 here extracts, and no ordering between them was recorded. Amended (prefer after S225, plus a note). Turn cap 10 stands.
- **S228.** `packages/domain/src/index.ts`, `HOT_FILES` (`claims.ts:148`) and `hotKeys` (`:636`) exist. Since S224, `packages/domain/package.json` (AC 3's exports) is no longer a barrier path (`PACKAGE_OWN_CONFIG`, `:181`), but S228 is still a barrier by its `scripts/`, `eslint.config.js`, `CLAUDE.md` and `.claude/` entries, as its note says. AC 5 ("`claims.test.ts` follows") holds. Dependency S226 is `todo`. Cross-story finding: S268, S271, S274, S275 and S276 (all later) require a new module "exported from the package's index", the file AC 3 may remove. Amended (S228 note; the review after S228 rewords them).

## 2b. Adversarial pass (review-class checklist, `docs/v3/LOOP.md` §7, read at HEAD)

- **S262**: 10 (no parsed line changed), 11 (the barrier note contradicted `isBarrierPath`: the input is `claims.ts claim S262 --file docs/v3/LAWS.md --file functions/vitest.config.ts --file functions/src/adapters/http/user-agent-law.test.ts`, which returns `barrier: false`, while the note says LAWS.md makes it a barrier; amended), 14 (AC 2's scanner patterns were checked by the 2026-11-28 review; no new name at HEAD matches them), 24 (the `NOT_MLB` list against `functions/src` at HEAD, above), 36 (no open pull request touches its records: `gh api …/pulls?state=open` is empty).
- **S225**: 9 (the generated `turbo.json`, `pnpm-lock.yaml` and `pnpm-workspace.yaml` are in the fence), 11 (AC 2's own unit vs the fence: the input is a worker creating `laws/package.json` at the root, which goes outside the fence and triggers rule 10; amended), 17 (AC 10 now covers the comment that calls e2e "not a workspace package"), 18 (the S224 note had a parked S224 that is now `done`; amended), 24 (AC 3's "the files outside its unit that its tests read": `test-load.test.ts` reads `functions/src/**`, as its note says).
- **S226**: 11 (AC 1's "the hook's behaviour is unchanged" vs S225 AC 7's change to the same selection: built in either order, the second story changes the shared function; now ordered and noted), 1 and 20 (AC 3's stamp rule matches `verify-stamp.ts:154-179`), 16 (the shadow run reads the working tree, as the gate does).
- **S228**: 11 and 18 (later stories' "exported from the package's index" vs AC 3 removing it: the input is S274 started after S228 converts, where AC 1 names an index file that doesn't exist; amended by note), 14 (AC 4's `git grep` skips `.sh` graders, as stated).
- **S272 to S276** (inserted since the last review, reviewed by two pre-PR reviewers before #805): 4 and 34 (S272 AC 7 quoted "(design pending, S272)", but FEATURES' Game → Videos row (`FEATURES.md:59`) holds "design pending, S272" inside a longer parenthetical, plus an agent's reading about two players that ratification settles; amended to name the real words. S273 AC 5's "(design pending, S273)" exists verbatim at `FEATURES.md:308`). 6 (one implementation: `highlightGroup`, `classifyHighlight`, `groupHighlights`, `groupHighlightsByTeam`, `highlightTitle`, `clipDuration`, `clipClock` (`highlights.ts`), `atBatOfPlay`, `atBatIndexByPitch`, `videosByAtBat` (`video-play-links.ts`), `rankHighlightsByImpact`, `rankHighlightGroupsByImpact` and the private `winProbabilitySwing` (`impact.ts:39`, which S275 AC 1 exports), `videoQualities`, `defaultVideoQuality`, `rememberedVideoQuality`, `gamePhase`, `shouldHideScores`, `clipCompleted`, `clipShownPosition`, `sendClipView` (`web/src/api/clipViews.ts`), `useOpenClip` and `CLIP_PARAM` (`openClip.ts`) and `useScoresHidden` all exist; so do the player components and `e2e/flows/mini-player.spec.ts` and `clip.webm`). 33 (each named fixture exists: `game-823823`, `-823823-live`, `776836`, `776854`, `776897`, `777861`, `744834`, `745001`, `plays-823823`). 4 (S275's "the game response carries all five": `bt-api.v1.ts:638,646,649,660,667`). 11 (S272 AC 2's "A9 is free": game-shell holds A1 to A8 and S263 takes A8 (`.pending` "Ratify S263"), so A9 is free; S273's "A10 is the last" holds for game-rooms). 11 and 18 (the barrel, under S228 above). 13 (S275 AC 3 keeps the unhide choice in memory, never a setting or browser key). Order: the owner placed them ("End of this run (Recommended)", 121.49 to 121.53, before S176), and their dependencies (S263 at 103.1, S264 at 103.2, S272 to S274 above them) agree. Kept.
- **S268** (seeded; one of the next 3 `todo`): 4 (AC 1's "`PitchView`'s two slots" vs S204's merged `PitchView.tsx:13-32`, whose props are only `plays`, `atBat`, `variant`, `chosen`, `onChoose`, `headshots`, `arrivals`, the replay pair and `scoresHidden`, so there are no slots; amended to say S268 adds them). 18 (the "Between S204 and S268" note holds at HEAD: `LiveRoom.tsx:121-128` renders `live-top`, status then chart, above the view; `w={320}` at `WinProbabilityCard.tsx:46` and `LiveStatus.tsx:73`). AC 2's `stubLiveGame` is exported at `e2e/design/helpers.ts:162`, and e2e's floor is 22 (`e2e/vitest.config.ts:11`).

## 3. Prioritization

- S262 (121.058), then S225 (121.09), then S226 (121.091), then S228 (121.093). All four are barriers and run alone, one at a time. I argued against S262 going first: it is the smallest (cap 5), its law holds S254's shipped code, and nothing below needs it. It keeps its place. S226 before S225 would make S225's AC 7 rework the shared function S226 extracts, so S226 now prefers after S225. S228 needs S226's selection (hard dependency) and stays after it.
- A follow-up story from the S224 questions, if the owner says yes, goes at 121.085 (above).
- S272 to S276 keep the owner's order. S270 and S271 (Best of) stay before them at 121.47 and 121.48, and S176 (122) stays after.
- Parked items above them (S263, S203, S204, S269 waiting on owner verdicts; S256 blocked; S268, S264, S258 and S259 behind them) are unchanged, since an owner answer, not the order, frees each. No reprioritization question was raised.
- Current baseline: the S223 row (`01 Current baseline.md:42`, the five slowest server test files) and the S224 row (`:45`, the run judge, the barrier exceptions) reflect HEAD. Both carry their `**Baseline:**` lines (snapshots `20261130T044449Z-S223-snapshot.md`, `20261130T062200Z-S224-snapshot.md`). This review inserts or removes no story, so no row changes.

## Duplication sweep (ADR-025)

The code S223 and S224 added (done since the last review):

- `functions/src/test/reused-pglite.ts` builds on `migratedPglite` and `use-pglite-snapshot.ts`, so it doesn't duplicate them. The other `new PGlite(` callers (`copy-baseball-run.test.ts`, `repos.contract.test.ts`, `win-probability-fill.test.ts`, `pglite-snapshot.test.ts`, `migrate.ts`) open their own databases on purpose. S223 sped up only the five slowest files.
- `claims.ts`'s `PACKAGE_OWN_CONFIG` and `PACKAGE_BUILD_CONFIG` repeat the config-name part of `REVIEWER_NAMES` in `scripts/claude-review/plan-review.py:35`. If the Python pattern widens, a package's new config name stays a barrier (the safe direction). If it narrows, the exception has no effect, since it only applies where `is_reviewer_path` is true. Tooling, not a BT value, so no amendment; noted for S225, which touches that comment.
- `runs.ts`'s `runEvidence` and `summarizeRun` share the journal reader.
- S204's code (merged, not `done`) is left for its own completion.

Searches: `grep -rlE "new PGlite\(|PGlite\.create\("` over `functions/src`, plus the regexes in `claims.ts:181,183` against `plan-review.py:30-37`. jscpd ran in CI's `dup:check` on #811 and #813 (merged green).

## Personal-data sweep (ADR-028)

Stories checked: S262, S225, S226, S228 and S272 to S276. Code checked: S223 and S224's.

- No new table, stored field, outside service, browser key or personal log line.
- S226's shadow log is in the git directory and holds gate results.
- S274 and S275 send clip views through the existing `clip_engagement` counts, which `data-classification.ts:211-213` classifies as anonymous (no user, session, address, device or browser).
- S275's unhide choice is held in memory for the visit, so it adds no `web/src/storage/` key.
- The new `console.*` lines in `runs.ts` (:1047, :1051, :1055, :1087) print run IDs and concurrency.

None found.

## Verdict

`amended`. Six text records: S225, S226, S228, S262, S268, S272. One rule-file finding goes to the coordinator for the wave boundary's rules pull request (run-backlog step 3.1's "e2e/ (not a workspace package …)"). No owner decision blocks the next items. The two S224 follow-ups stay with the owner (`.pending`), with a recommended place in the order if accepted.
