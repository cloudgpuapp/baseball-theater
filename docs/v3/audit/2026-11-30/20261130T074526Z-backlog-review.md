## 2026-11-30 — backlog review (`amended`)

| | |
|---|---|
| Entry | backlog review pass |
| Captured (UTC) | `2026-11-30T07:45:26Z` |
| HEAD at review | `4b2551c4` (tree dirty) |
| Trigger | design intake: game-rooms A10, game-shell A8 (S263 ratified) |
| Stories `done` since last review | S204, S269, S263 |
| In flight | none |
| Turn-cap hits read | none |
| Verdict | `amended` |

**Findings / amendments**

Design intake of game-rooms A10 and game-shell A8 (S263, ratified 2026-11-30, owner: "Ratify"), two independent design-intake-reviewer reports merged (.run/reports/intake-20261130-reviewer1.md, -reviewer2.md; the main checkout's, git-ignored). Figma tools were not available to reviewer 1; both rest on the amendments' text and sealed PNGs, which are the evidence of what is ratified.

query: issues --since 2026-11-30T06:33:18.000Z → #824, #823, #822, #821, #820, #807, #806, #783, #782, #762, #761, #757, #690, #688, #687, #686, #463 (as of 2026-11-30T07:27:42.000Z)
query: seed intake --since 1a2a12fb → S2, S3, S5, S10, S19, S40, S41, S59, S60, S64, S66, S68, S69, S70, S71, S73, S74, S75, S83, S91, S97, S106, S109, S142, S153, S154, S202, S203, S204, S210, S211, S232, S236, S263, S264, S267, S268, S276, S145, S170, S172, S173, S195, S274, S275, S272, S273, S277, S278, S279, S280, S281, S258, S253, S81, S259, S270, S271, S176, S269, S177, S262, S225, S226, S256, S228, S224, docs/v3/visual/game-rooms/amendments/A10.md, docs/v3/visual/game-shell/amendments/A8.md
(The issues line keeps the earliest `as of` of the three seeds: reviewer 1 07:27:42, reviewer 2 07:27:54, the merger 07:31:32.)

## Inventory
- **A10 (game-rooms):** one Savant entry per pitch at the foot of its expanded row in the Plays room's opened at-bat (`savant-video-entry`, `Kind=Pitch` × Available | Not yet | Link out), 12 frames: three states and Hide Scores at mobile, medium, desktop; behind `pitch-accordion-row`'s `Savant video` property, off in Live. No play-level, closed-row, run-row or Live entry. Failed drawn in the player.
- **A8 (game-shell):** the player in Savant mode, dialog only, never the corner player: the pitch title, MLB's credit, a Home / Away switch, `Baseball Savant ↗` in place of S253's actions row, the MLBAM disclaimer; a failed state; 5 frames (dialog mobile and medium, away mobile, failed mobile and medium).
- **Data:** route `/api/v1/games/{gamePk}/pitches/{playId}/savant-video` (S264 AC 7), `savantCheckDueAt`, `savantVideoPageUrl` (S264 AC 3, 4); the pitch title had no domain function (now `savantClipTitle`, S264 AC 4).

## Ownership
About 20 inventory items, all owned by S264; none unowned. Re-scoped: S264, S276, S274, S273, S231, S272 (six). No story inserted, so this intake alone makes no parity review due; the FEATURES wording below is queued for it.

## Merged findings and the amendments
1. **S264's title said "a pitch's and a play's"** (both reviewers), against A10 ## Rules **Where**: "there is no play-level entry, in the at-bat or anywhere else". Retitled per pitch.
2. **The pitch clip's title was unowned work** (both): A8's `In play, 3 runs` is not MLB's `In play, run(s)`; `pitchCallLabel(…, true)` (packages/domain/src/pitch-outcome.ts:51) gives `IN PLAY`, while A8 keeps the title unchanged under Hide Scores; surnames are derived inline in `LiveRoom.tsx:14-18` (`matchupTitle`). S264 AC 4 adds `savantClipTitle`, counting runs through `runsOnRow` (plays-room.ts:74), surnames from `lastName` else one domain function that `matchupTitle` calls; table tests incl. Hide Scores. S276 AC 3 titles through it.
3. **Runs and Wild Pitch rows untested** (reviewer 1): A10 **Run rows** puts the entry on pitch rows "if Runs opens one"; `PlaysPanel.tsx:729` opens `AtBatViewer` there. S264 AC 8 tests an at-bat opened from Runs and a Wild Pitch run's pitch.
4. **Shared player pieces** (reviewer 1): S264 AC 8 exports `SavantClipMeta` and `PlayerFailed`; S274 AC 3 gains a per-clip slot (default `PlayerActions`) so S276 places `SavantClipMeta`; S274 AC 4's all-failed state is the one failed component, whichever of S264 and S274 ships first builds it (S274 does not depend on S264, which may park for the legal condition). S272 AC 4's failed frame uses `video-player`'s `Failed` property.
5. **S276 lagged the rewritten S264** (both): route `/plays/{playId}` → `/pitches/{playId}`; `savantVideoReadyAt`/`readyAt` → `savantCheckDueAt`/`checkDueAt`; the 48-hour note → 24; the play-to-`playId` function (S264 AC 3 forbids) removed from its reuse check.
6. **A Savant reel could open on the stage** (reviewer 2): A8 "Always the dialog" vs S274 AC 8's setting. S274 AC 8 lets a caller require the dialog and no corner player; S276 AC 3 uses it, RTL with the stage setting on.
7. **The check job, oldest first, with no bound** (reviewer 2): the backfill (`functions/src/services/backfill.ts`) stores past seasons, all final and due, so "oldest due game first" would queue yesterday's games behind them, and "none outside the season" was false. S264 AC 12: newest due game first, the per-tick cap above a day's average rate, the backfilled volume stated in the commit body and put to the owner at the pre-PR review; test with yesterday's and an earlier season's game both due. The coordinator's brief allowed newest-first or a date bound; newest-first was chosen because a bound would decide which games ever play, an owner call ("Any game").
8. **The service worker's store** (reviewer 2): `web/src/pwa/sw.ts:12` / `options.ts:12` `RUNTIME_CACHED` keeps every `/api/v1/*` GET, network first, served when offline, which AC 7's headers don't bound. S264 AC 7: the route left out of it or kept under AC 1(f)'s offline answer, proved through `isRuntimeCached`.
9. **Captures for states other than ready** (reviewer 2): S264 AC 10 sets each state up by stubbing the route, as S276 AC 5 does.
10. **Home / Away** (reviewer 2): S264 AC 8 tests the failed state keeping the credit, switch and link, the failed link opening the shown broadcast's page, and Away answering `link-out`/`not-yet` showing that side's failed state (A8 ## Rules **The broadcast**). Home missing with Away found is an owner question (AC 1(g)).
11. **S273 stale and against A10** (reviewer 1): its Gap said "the play's and each pitch's" and called S263's entry unratified; an at-bat entry contradicts A10's **Where** rule. S273 AC 1 now asks the owner first and, if the rule is amended, requires an **Overrides:** line quoting it; S276 AC 2 follows the answer and stops if it is open.
12. **S231** (reviewer 1): its frames place `pitch-accordion-row`/`pitch-view`, which A10's twelve frames place too; AC 3 draws on A9's and A10's ratified pieces and counts A10's frames in a reach proof. (No ID change: A11 is next free.)
13. **Merger's check 2b (database):** S264 AC 12's job had no stated way to find its next game; with backfilled seasons, a per-tick scan of every stored game's pitches against the answers grows without bound. S264 AC 12: per-game state on an index (or a cursor as `extras-repair` keeps), a test that a tick's round trips are the same with 1 and 50 due games.

## Disagreements
None of substance: the reports overlap on 1, 2 and 5, and each other finding is raised by one reviewer and not contested by the other. Reviewer 1 proposed reusing `runsOnRow` for the run count; reviewer 2 asked only for table tests: both applied. Reviewer 2's loading-state suggestion (Link out from `savantVideoPageUrl`) is put to the owner as the recommended option rather than built, since no frame draws it (rule 18).

## Checks 2, 2b, 3 on the amended backlog
- **Check 2 (next 3 todo: S264, S268, S258).** S264: depends S253, S81, S202, S203, S204 all `done`; design S263 `done`; paths exist at HEAD (`functions/src/handlers/cache-control.ts` with `CACHE_LIFETIME_FLOOR_MS`/`STALE_WHILE_REVALIDATE_S`, `functions/src/test/counting-repos.ts`, `functions/src/deploy/build-inputs.ts`, `functions/src/services/polite-fetch.ts`, `docs/v3/SAVANT-DATA.md`, `packages/domain/src/player-links.ts` `mlbVideoPageUrl`, `video-play-links.ts`, `video-quality.ts`, `entitlements.ts` `savantLinks: true`, `web/src/components/videos/PlayerActions.tsx`, `web/src/pwa/options.ts` `isRuntimeCached`); commands exist (`api:breaking`, `design:capture`, `comments:stale`, `size` in package.json); turn cap 16 holds (the three new questions go with AC 1's batch, the title with "the domain functions"). S268: depends S204, S81 `done`, design S201 `done`; fence `web/src/`, `e2e/` exist. S258: depends S256, `blocked`, so it cannot start; nothing amended.
- **Check 2b.** Applied to S264, S276, S274, S273, S231, S272: item 4 (source of truth: titles from `savantClipTitle`, state from S264's route), 5 (unsettled states: live and suspended games stay `not-yet`), 7 (upstream request budget: newest-first, the cap above a day's rate, backfilled volume stated), 11 (contradictions: S273 vs A10's Where; S274 AC 8 vs A8's dialog; S276 vs S264's route and names), 12 (boundaries: `checkDueAt − 1s`), 15 (shared state: one query key, S276 AC 2), 18 (work already done not still queued: S276's 48-hour note removed), 19 (splices read whole), 22 (a reload re-applies attributes: the switch sets `src`, failed state shown, no retry), 30 (removing the actions row checked against S274's slot default), 34 (quotations checked against A10/A8 text). The database checks (db-reviewer's list) on S264's check store: the next-game lookup (finding 13). Personal-data sweep: S264's store holds `gamePk`, `playId`, feed and an answer, no personal data; the `upstream-refused` line names no path; the service worker store is not personal. Item 36 (record-chain forks): no open pull request holds a text record of these six stories.
- **Check 3 (order).** S264 (103.2) stays at the top. S272 (121.49) → S273 (121.5) → S274 (121.51) → S275 → S276 (121.53) holds: S274 and S275 deliberately don't depend on S264, which may park for AC 1(e) (a lawyer or MLB); S276 needs both. S277 to S281 (inserted outside a review, from owner answers) sit at 121.54 to 121.56 and 121.085/121.086, unchanged here: the focused review that inserted them checked their order. No arguable order call, so no triage question.
- **Duplication sweep:** surnames read three ways (`LiveRoom.tsx:14-18` inline last word, `format.ts:13` `shortPlayerName`, `format.ts:114` `lastName ?? shortPlayerName`): S264 AC 4 consolidates the surname part for the title and `matchupTitle`; `shortPlayerName` (initial-plus-surname) is a different format and stays.

## Issue triage
triage: since 2026-11-30T06:33:18.000Z → none (as of 2026-11-30T07:31:32.000Z)
No open `enhancement` or `bug` issue changed in the window (the issues listed above are stories and their pull requests); no group.

## For the parity review
- `docs/v3/FEATURES.md` line 62 ("A pitch's or a play's Savant video plays inside BT sooner") and line 140 ("A pitch's and a play's Savant video comes earlier too") still read per play, against A10's "The savant link shouldn't be per play, it's per pitch". The row name "Savant play/pitch video links (+ delay)" that Source lines cite is the parity review's call too.

## For the overseer
S203 (in flight, #825): no finding.

## Questions for the owner
1. **What should a pitch's Savant entry show while BT is still asking, when the answer fails, and offline?** No frame draws these (rule 18). Recommended: the Link out entry, built in the web from `savantVideoPageUrl` with no answer needed; alternative: no entry until the answer arrives. S264 AC 1(f).
2. **When a pitch's Home clip is missing but its Away clip was found, should the entry say Link out or play the Away clip?** Recommended: Link out, as A8's "a clip opens on Home" reads (no amendment, one request per pitch); alternative: Available, opening on Away (amends A8). S264 AC 1(g).
3. **Should the Savant entries' screen-reader names start with the words they show?** A10 names Available "Play pitch 3's video from Baseball Savant" while it shows "Watch this pitch", and the links "Watch pitch 3 on Baseball Savant…" while they show "Watch this pitch on Baseball Savant ↗" (WCAG 2.5.3, label in name). Recommended: names starting with the visible words, as a ratified amendment; alternative: keep A10's names. S264 AC 1(h).
4. **May S273 put the "play every pitch" entry on the at-bat itself, amending A10's rule that no Savant entry sits outside a pitch row?** Recommended: yes, at the head of the at-bat's pitch list, with an Overrides line; alternative: inside each pitch's expanded row, keeping A10's rule. S273 AC 1.
