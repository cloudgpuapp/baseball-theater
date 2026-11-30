## 2026-11-30 — backlog review (`amended`)

| | |
|---|---|
| Entry | backlog review pass |
| Captured (UTC) | `2026-11-30T00:55:39Z` |
| HEAD at review | `464adfd8` (tree dirty) |
| Trigger | review tracker score 8/7: S267 (#802) merged the shared card layer and stubLiveGame with extraPitches, which S204 and S268 build on (focused, mid-run, eighth) |
| Stories `done` since last review | S202, S267 |
| In flight | S223, S203 |
| Turn-cap hits read | none |
| Verdict | `amended` |

**Findings / amendments**

**Focused mid-run review** (run R20261128T131047Z; `.claude/skills/run-backlog/SKILL.md` step 2): the tracker's focus (S204 and S268 against S267's merged code and stub, and the owner's "Live newpitch medium looks far off"; S269's AC 1 reword; S203's answer; S225 against the Live layout; S224's barrier parking) plus the next three eligible items (S204, S268, S225; S264 waits on S263's design). Not a full sweep. In flight, text untouched: S223, S203. Parked, text untouched: S224, S263, S256, S269.

query: seed backlog --since e35f240a → S267, S269, S204, S268, S264, S81, S263, S203, S223, S224, S232, S236, S258, S253, S202, S259, S271, B794, S256
query: issues --since 2026-11-29T21:43:45.000Z → #794, #791, #783, #782, #781, #704, #686, #685, #463, #461, #459 (as of 2026-11-30T00:42:23.000Z)
query: item S204 → S204
query: item S268 → S268
query: item S225 → S225
query: item S201 → S201
query: text topbar → S33, S40, S157, S170
query: text room tabs → S56, S60

## 1. Coverage

- **The A9 Live layout at medium and desktop.** Compared `docs/v3/visual/game-rooms/amendments/live-newpitch-{medium,desktop}.png` with S267's captures (`docs/v3/design-checks/S267/live-newpitch-{medium,desktop}.png`, today's build). What differs, and who builds it: the pitch list in the right column under `PITCHES · newest first`, the 326px left column, one side-and-top link, the ratified pitch row, the dimming (S204 ACs 2–7); the chart atop the left column and the status card atop the right, one height (S268 ACs 1–5). Not owned by a story: the **top bar**. The frames draw `NYY @ BOS · LIVE` left and the date right on one line with the tabs on their own line under it (the Figma header, also in game-shell A7's `status-marker-game-live-desktop.png`); the build is one row, back · date · tabs · matchup, which the owner chose after those frames (`web/src/components/game/GameTopBar.tsx:44-51`: B530, owner 2026-11-24 *"The team @ team label and the date label in the top bar should swap…"*; B528, *"I'd prefer that to be all one row"*; both "design waived 2026-11-25"). So it is no build gap: the Figma header lags the owner's later calls, and every game frame will keep showing it. Amended S204 AC 9 and S268 AC 7 to name it a known difference, not judged (with S253's footer credit and, at desktop, the 960px room's wider right column). Question for the owner below (whether to redraw the Figma header). The owner's "far off" was said of S267's capture, which shows today's layout (list under everything, chart and status in a 320px right column): S204 and S268 replace exactly that; no clash.
- **S204's interim at medium and desktop** (its note "keeps placing them itself … outside the pitch view"): breaking input: if kept as today's right column (`LiveRoom.tsx:113-119`, two `w={320}` cards) beside S204's split (326px left + list), at 768px the list gets 736 − 326 − 320 − 32 ≈ 58px. S268 depends on S204 being `done`, so the interim reaches `stage` and maybe a release. Amended: status and chart above the pitch view, never a third column.
- **S267's stub and card in S204/S268:** `e2e/design/__tests__/live-stub.ts:41-94` read: five-pitch at-bat, pitch 5 newest (S204 AC 9's captures), `playMetrics` filtered to the plays served (S268 AC 2), `extraPitches` adds copies to the pitcher's first at-bat only (the current at-bat keeps five), default 0, so S204/S268 captures are unaffected. `e2e/flows/matchup-cards.spec.ts:24,128-145` runs Live at 768 and 1200 with `extraPitches: 300`; after S204 the cards sit in the 326px column (≈158px each; detail beside the 40px headshot ≈78px vs 94px at 390). The fit check (`scrollWidth <= clientWidth`, end inside the card) still passes because `card-detail` has `overflowWrap: "anywhere"` (`MatchupCards.tsx:88-92`); a realistic count breaks only before "(" via the NBSPs (`MatchupCards.tsx:163`). Amended S204's note: the flow must pass unchanged. Headshot slot is a fixed 40px box (`MatchupCards.tsx:39-43`), so the height checks hold.
- **S203's in-progress title answer** (`.run/reports/owner-answers-1130-S203.md`: *"Batter name batting against pitcher name"*): applied by S203's worker in its own tree (`inProgressTitle` in `PlaysPanel.tsx`, red then green per `.run/reports/S203-fix-2.md`, recorded as a story note `20261130T002845Z-S203-edit.md` there). It fills a row AC 3 never specified (an at-bat with no `result.event`); no AC is reopened. Nothing for S204/S268: Live has no play rows.
- **S269's AC 1 reword** (`20261129T233737Z-S269-edit.md`, from `20261129T231420Z`): a word diff of the two bodies shows only the added location clause "or, as S108's design spec does, a day served on the schedule's GET and built from fixture files;"; the widths (390, 768, 1200), equal within 1px, 126px within 1px, Hide Scores off and on, and the two test titles are unchanged. Same check.
- **S224's parking:** `S224 doing`, no claim in `.run/claims/` (only S203, S223), checkpoint `3f51574b` (grader only) on `story/S224`, not on `stage` (`git merge-base --is-ancestor` false). Its grader runs `claims.test.ts`, `runs.test.ts`, `plan-review.test.ts` through `scripts/backlog-vault/vitest.config.ts` (`git show 3f51574b:scripts/verify-S224.sh` lines 46, 125), which S225 splits; S225 (121.09) is also a barrier. Amended S225: prefer after S224. **Fence/text problem in S224 (parked, text untouched; to the overseer):** AC 1 lists `turbo.json` among root configs that "stay as it is" as barriers, but `is_reviewer_path("turbo.json")` is False at HEAD (`scripts/claude-review/plan-review.py:30-35`, run in this review), so it is no barrier today; the coordinator's run note decided "make it one" (`BARRIER_FILES`, `claims.ts:141`), which contradicts "stays as it is". The AC should say which before S224 resumes.
- **B794** (the last review's "for the next review"): fixed and merged (#799, `7e148371`, `637f6191`), `plays.ts` comment and the generated client updated (`git diff --stat e35f240a HEAD`); issue closed.
- Doc parity's newest entry (`20261129T195308Z-parity-review.md` ## For the next backlog review): "None new". Nothing to answer.
- No open bug issue; none needs a fields block.

## 2. Ground truth (next three)

- **S204** (`todo`, 103.13): depends S81 `done`, S267 `done` (#802, `440d857d`); design S201 `done`; prefer after S203 `doing` (in flight, same room, different files: S203's claim names `PlaysPanel.tsx`, `plays-room.ts` and tests). Paths at HEAD: `AtBatViewer.tsx` (`open ?? newest` :37, `maw={420}` :63), `drawFlights` (`StrikeZoneChart.tsx:121`, not exported yet: AC 2 exports it), `PitchTrajectoryView.tsx`, `usePitchReplay.ts`, `web/src/test/renderCount.tsx`, `MatchupCards.tsx` (`headshots` prop :150), `e2e/design/helpers.ts:151` re-exports `stubLiveGame`; `PitchView` and `e2e/design/S204.spec.ts` are the story's to create. Grid tests at HEAD: `pitch.test.tsx:162` and `LiveRoom.test.tsx:188` (AC 5 named one; amended). Turn cap 10 still fits (S267 built the cards). Fence covers every AC (`web/src/`, `e2e/design/`, `e2e/flows/`).
- **S268** (`todo`, 103.135): depends S204 `todo` (not startable yet), S81 `done`. Paths: `WinProbabilityCard.tsx` (`W=300`, `H=150` :11-12, `w={320}` :46), `LiveStatus.tsx` (`w={320}` :73; inning alone since A5, :15-17, so AC 6 already holds: noted), `WinProbabilityLine`, `HiddenValue`; stub serves `playMetrics` (`live-stub.ts:60-62`). Tests pinning today's layout: `LiveRoom.test.tsx:183-194` and `WinProbabilityCard.test.tsx:132-137` (`live-top`); noted in both stories. Turn cap 7 fits.
- **S225** (`todo`, 121.09, a barrier): no dependencies; owner ruling present. Paths at HEAD: `turbo.json` `@bt/scripts#test` (:150, inputs incl. every unit's `package.json`), `scripts/backlog-vault/review-debt.test.ts`, `scripts/pre-commit-tests.ts`, `scripts/verify-plan.ts`, `scripts/verify-stamp.ts`, `scripts/backlog-vault/verify-stamp.test.ts`, `scripts/backlog-vault/build-graph.test.ts` (S168's L14–L17 tests), `.github/workflows/ci.yml:119` (`pnpm --filter @bt/scripts test`). LAWS rows naming `@bt/scripts#test`: L12–L18, P8, P11 (nine, counted with awk), as the Gap says. It touches no `web/` or `e2e/` file, so no conflict with the Live layout (focus 3).

## 2b. Adversarial pass

- **S204** (review-class checklist, LOOP.md §7: inputs that break a claim, stale names/paths, tests named that don't exist or are incomplete, interim states that ship): AC 5 "S64's grid test" (singular) while two tests assert `pitch-detail-grid` (amended); the interim Live placement (above, breaking input at 768px; amended); AC 6's grep holds against `LiveRoom.tsx:8-10` imports (it must drop all three); AC 7's Closed-across-batters rule differs from today's `picked` keyed by `atBatIndex` (`LiveRoom.tsx:43-46`), which the AC already rewrites; AC 9's captures and stub match (above); AC 9 judged parts vs the top bar (amended).
- **S268:** AC 2's widths "each card equals its column" with both cards `w={320}` today (the note now names dropping it); AC 5's helper for Hide Scores stays out of `helpers.ts` (note present; coverage floor); AC 6 green at HEAD (noted, a guard); AC 7's known differences (amended).
- **S225:** AC 2's set comparison could hide a lost test among duplicate names: checked, no duplicate top-level `it`/`test` title among 826 in `scripts/**/*.test.ts` (grep, uniq -d empty); AC 3/4 with tool tests that read product files: `test-load.test.ts:64` reads `functions/src/` (a law test by AC 2's definition; noted), the other hits (`areas`, `search`, `ci-changes`, `worktree-ports`, `claims`) only name those paths in strings, read no file there. Order against S224 (amended).
- DB checks: none of the three adds a table, column, index or query.

## 3. Order

S203 103.12 (in flight), S204 103.13, S268 103.135, S269 103.17 (parked), S264 103.2 (waits on S263, parked), S223 121.07 (in flight), S224 121.08 (parked barrier), S225 121.09 (barrier): unchanged. Argued: S225 before S224 would let the next barrier slot start on an unparked item, but S224's grader is committed and runs the config S225 splits, so S224 first (prefer_after added). Nothing arrived since the last review beyond S269/S267 edits (already placed). Current baseline: `01 Current baseline.md` rows 9-10 and the **As of** line name S267 and S202, each with its **Baseline:** line.

## Duplication sweep

Code added since `e35f240a` (S202, S267, B794, S203/S269 checkpoints): headshot URL built once (`player-links.ts:92`, grep `mlbstatic` in `web/src`, `packages/domain/src`, `functions/src`); the count via `pitcherLine` (`packages/domain`); surname helpers: `LiveRoom.tsx:19` (pre-existing, `d4d0c04e`) and `format.ts:13` `shortPlayerName` do different jobs. None found.

## Personal-data sweep

S267's headshots load in the fan's browser from MLB's image server, as clips already do; BT stores nothing. `git diff e35f240a HEAD -- web/src packages functions/src` adds no `console.`, logger, `localStorage`, `sessionStorage` or `indexedDB`. S204, S268, S225 add no table, stored field, outside service, browser key or log line. None found.

## Issue triage

triage: since 2026-11-29T21:51:51Z → none (as of 2026-11-30T00:52:35Z)

No open `enhancement` issue changed since; no open `bug` issue at all, so no group. Calls: 0.

## Findings for the overseer (in-flight and parked items)

- **S224 (parked):** AC 1 says `turbo.json` "stays" a barrier, but it is none at HEAD (`is_reviewer_path` False); the run's note "make it one" adds a barrier the AC says already exists. Settle the AC's wording (or the plan) before S224 resumes, as a rule-7 update.
- **S203 (in flight):** none; its answer fills an unspecified row.

## Owner question (not blocking)

- Should the Figma game header (`game-topbar`) be redrawn to the shipped one-row bar (date beside back, tabs in the row, matchup on the right; B528/B530, design waived 2026-11-25)? Every game frame, A9's Live frames included, still draws the old two-row header, so each design match shows it as a difference.

## Verdict

`amended`: S204 (AC 5, AC 9, notes), S268 (AC 7, notes), S225 (prefer_after S224, notes).
