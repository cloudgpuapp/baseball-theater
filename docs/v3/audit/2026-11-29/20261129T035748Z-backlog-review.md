## 2026-11-29 — backlog review (`amended`)

| | |
|---|---|
| Entry | backlog review pass |
| Captured (UTC) | `2026-11-29T03:57:48Z` |
| HEAD at review | `575c0806` (tree dirty) |
| Trigger | review tracker (mid-run, focused): S108's design-match answers (AC 3 rewritten, AC 7 added), S201–S204 and S253 re-prioritized, S263 and S264 inserted |
| Stories `done` since last review | none |
| In flight | S108, S201, B752 |
| Turn-cap hits read | none |
| Verdict | `amended` |

**Findings / amendments**

**Focused mid-run review** (run R20261128T131047Z, run-backlog step 2 "Reviews inside a run"): the tracker's focus (S108's rewritten AC 3, new AC 7 and grader against the owner's design-match answers; S201–S204 and S253 re-prioritized; S263 and S264 inserted; issue triage including #767) plus the next items the brief named (S253, S263, S258). Not a full sweep. In flight: S108 (fix round uncommitted in its worktree), S201, B752 (PR #768 merged as `575c0806` during this review). This branch was fast-forwarded from `0bc5ee77` to `575c0806` before recording.

query: seed backlog --since f1cbcf5b → S201, S202, S203, S204, S253, S262, S263, S264, S208, S231, S235, B752, S81, S232, S236, S108, S250, S251, S259, S258, S254, S223, S224, #767, #766, #764
query: issues --since 2026-11-28T20:07:58.000Z → #767, #766, #764, #762, #761, #757, #752, #702, #463, #461, #459, #457, #240 (as of 2026-11-29T03:45:37.000Z)
query: item S253 → S253
query: item S256 → S256
query: text 200 KB → S54, S84, S106, S108, S125, S251, S253, S236, S261

## Findings on in-flight items (for the overseer; no text edited)

**S108** (read from `/home/user/baseball-theater/.claude/worktrees/S108`: text record `docs/v3/audit/2026-11-29/20261129T034601Z-S108-edit.md`, `git diff` of `scripts/verify-S108.sh`, `ScoreboardPage.tsx`, `ScoreboardPage.test.tsx`, `ViewState.tsx`).

1. **1130px vs the owner's "~1400px, every name fits (Recommended)".** The desktop grid is the window less `RAIL_WIDTH` 240 (`web/src/layout/nav.ts:39`) and `main`'s `px="md"` 2 × 16 (`web/src/layout/AppShellLayout.tsx:216`), no max width: 1200 − 272 = 928, the test's own 1200px figure. So 1130px is reached at a **1402px** window; at exactly 1400px (grid 1128) the scoreboard still draws two. That is within the owner's "~", but AC 7's "(the grid's width at a ~1400px window …)" and the Baseline's "about a 1400px window" are 2px off. Either use 1128px (test boundaries 1127/1128), so a 1400px window draws three, or keep 1130 and say "a 1402px window". Checklist 12, 17. Not blocking.
2. **AC 3's allowance is the only loosening, but its end marker is a sibling's name (checklist 10).** Check 3's `outside_columns` awk starts skipping at `describe("ScoreboardPage layout (S66)"` and stops only at `\tit("date control: previous and next`. Input that breaks it: one S108 commit renames or removes that date-control test and also edits `describe("ScoreboardPage render count (S66, ADR-026)"` (`ScoreboardPage.test.tsx:460`). `skip` then stays 1 to end of file, the render-count block drops out of both sides of the `cmp`, and check 3 passes. Fix: also end the skip at any other top-level describe (`/^describe\(/ && !/layout \(S66\)/ { skip = 0 }`), then run it red first on a planted edit (rule 7). Otherwise check 3's only change is that allowance. Checks 1, 2, 4–7 and the fence regex are unchanged, and check 8 is new and only tightens. The diff edits the `columns: %s` row (desktop "3"→"2"), the "#429" counts-and-skeleton test (now measured at 1130px) and adds two helpers plus the AC 7 test, all inside the layout describe (lines 196–~269). The render-count describe is untouched. That matches AC 3's "layout columns tests" (plural) and the owner's "Yes, just that test (Recommended)" read as the columns tests. The owner's question said "one columns expectation", so the overseer's design-match report should say that two existing tests changed.
3. **AC 7 maps to a command and a test:** RTL `S108 AC 7` (grid at 928/958/1129/1130/1400, skeleton at 1129/1130), grader check 8 (`passed … "S108 AC 7\b"`, both grids `SimpleGrid type="container"`, `"1130px"` in `ScoreboardPage.tsx`), and medium two and mobile one in the `columns: %s` table. The helper reads Mantine's emitted `@container simple-grid` CSS (jsdom applies no container queries). If Mantine's CSS form changes, it returns the base "2" for every width and the test fails rather than passing. Check 8 needs its red run on the checkpoint before the fix (rule 7). AC 5's 1200px capture must be retaken (now two across) for the owner's verdict.
4. `ViewState`'s `games` skeleton (`web/src/components/ViewState.tsx:106`) is used only by the scoreboard (`ScoreboardPage.tsx:92,181`), so its switch to a container grid reaches no other page.

**S201, B752:** no findings (S201 is the head of the owner's chain; B752's fix is on `stage` at `af43953b`).

## Check 1: coverage

- Drift since `f1cbcf5b`: ADR-026's budget 200 → 210 KB (S108's checkpoint #765, owner-answered); S201–S204 and S253 re-prioritized and S263 and S264 inserted (owner's chain answers); S253, S262, S263 and S264 ACs rewritten. No story is done since the last review (`review-debt.sh`: 0 of 6).
- ADR-026 change against the stories citing it (S204, S232, S236, S253, S108; `text-records.ts newest`, grep "200 KB"): **S236 AC 5** still said "with the entry chunk's 200 KB entry unchanged" and quoted the test's `toEqual(["200 KB", "120 KB"])`. On `stage` they are `.size-limit.json` "210 KB" and `tools/size-limit/size-limit.test.js:53` `["210 KB", "120 KB"]`. Amended. Frame note 00 rule 21 (:133) and frame note 01's S54 row (:17) already say 210 KB, which closes the last review's queued item.
- Parity review `20261128T201546Z` "For the next backlog review": S253's title overclaimed ("every … clip credits MLB, and each clip links to its MLB page") against the owner's answers (credit in the footer and Attributions page, corner player clip-only, MLB.com only where MLB gives one). **Amended**: retitled. Its second item (nothing unserved) needs nothing.
- Bugs: no open `bug` issue on `stage` (`gh api …issues?state=open&labels=bug` → 0). B752 (#752) closed `status:done` by #768.

## Check 2: ground truth (S253, S263, S258, and S262, the actual next eligible after S253)

- **S253** (todo, p103.15, depends none, eligible). Paths at `575c0806`: `web/src/layout/SiteFooter.tsx` (copyright `:106`), `web/src/pages/legal/legalText.ts` (about/privacy/terms imports `:1-3`), `web/src/routes.tsx` legal routes `:112-114`, `web/src/components/videos/PlayerActions.tsx` ("Direct link" `:144`, comments `:77,82,86`), `packages/domain/src/video-quality.ts:153` ("Direct link", AC 8), `packages/domain/src/player-links.ts:37` (`playerProfileUrl`), `functions/src/mappers/content.ts:80` (`item.id ?? item.slug`), `packages/mlb-api/src/content.ts:52,118` (`slug?`). Prefer after S250 and S251 are both done. **Prefer-after S108 was stale (checklist 18)**: its reason, the 210 KB entry budget, is on `stage` since #765 (`.size-limit.json` "210 KB", LAWS L5 `:21`, ARCHITECTURE `:1331`). Its Note said S253 "still builds after S108 lands, whatever their priorities", which would hold the owner's top chain (S253 → S264) behind S108's design match. **Amended**: S108 dropped from `prefer_after` and the Prefer after line, and the Notes now say why. Overlap with S108's remaining fix: none. S108's fix round changes `ScoreboardPage.tsx`, `ViewState.tsx`, `ScoreboardPage.test.tsx` and frame note 01. S253 changes footer, legal, routes, player, mapper, types, `openapi/` and generated files, which S108's checkpoint already regenerated and merged. Order against S264: S264 depends on S253 (actions row), so S253 first holds.
- **S263** (todo, p103.1): depends S201 (`doing`, in flight), so not eligible yet. `docs/v3/visual/game-rooms/amendments/` (A1–A8) and `game-shell/amendments/` (A1–A7) exist. game-shell draws the player at mobile and medium only (`DESIGN.md:27-28`), which matches AC 3's two widths. FEATURES' "Savant play/pitch video links (+ delay)" row exists (`FEATURES.md:308`, under Tiers `:300`). AC 2's "not yet" defers to S264 AC 7's order, which covers suspended and other non-final games (S264 `:43`).
- **S258** (todo, p121.032): **not eligible**. It depends on S256, which is `blocked` (INDEX `:706`). A3 and the `amendments/` folder (A1–A10) exist, and the "Patreon connection" row exists (`FEATURES.md:296`). Nothing to amend. The next eligible items after S253 are **S262** (depends S254, done) and then S223.
- **S262** (todo, p121.058, rewritten since the last review): L18 is the last law (`LAWS.md:34`). `functions/src/adapters/http/user-agent.ts`, `scripts/backlog-vault/laws.test.ts` and `functions/src/handlers/cookie-law.test.ts` exist. `git diff --name-only 2018ff3b origin/stage -- functions/src` is empty, so AC 2's file list at `2018ff3b` still holds. Turn cap 5 holds.

## Check 2b: adversarial pass

- **S108** (AC 3 and AC 7 rewritten): items 10 (awk end marker, finding 2), 12 (1129/1130 boundary; 1400 vs 1402 window, finding 1), 11 (AC 3 allows the columns tests while AC 7 adds its test to the same region, no contradiction), 17 (AC 7's "~1400px" label), 18 (the Baseline line states AC 7's result), 34 (quotes "It should not be 3 wide at that size.", "~1400px, every name fits (Recommended)" and "Yes, just that test (Recommended)" match the brief's verbatim answers; #766's body shows the first answer continued, and the record quotes only the sentence it applies), 9 (no generated file in the fix).
- **S253**: items 10 (the Prefer after line now names only S250 and S251, so no prose ID; `pnpm backlog:check` passes), 18 (stale wait on S108, amended), 11 (title vs ACs 3–5, amended), 34 (the owner's quotes are untouched).
- **S263**: items 5 (non-final games: AC 2 defers to S264 AC 7), 12 (widths match game-shell's player frames), 11 (AC 3's corner player vs S253's "Leave it out (Recommended)": AC 1(d) asks the owner, no contradiction). No amendment.
- **S258**: items 6 and 28 (AC 2(b)'s keyed hash is put to the owner as an ADR-028 amendment, not assumed). No amendment.
- **S262**: items 14 (scanner's patterns, already widened by the last review), 24. Nothing new at `575c0806`.
- **S264** (inserted): depends on S253, S81, S202, S203 and S204, with design S263 (INDEX `:671`), matching the owner's chain.

## Check 3: order

- The owner's chain "S201 → S263 → S202, S203, S204 → S253 → S264" holds at HEAD: S201 103.05 (`doing`), S263 103.1, S202 103.11, S203 103.12, S204 103.13, S253 103.15, S264 103.2 (INDEX `:664-671`). S253 is eligible ahead of S202–S204, which wait on S201's ratification. Building it early redesigns nothing, since S264 waits on all of them. No reprioritization.
- S108 (104, parked) behind the chain: unchanged. Current baseline: no story done since the As-of line (S222). Frame note 01's rows for S108 change in S108's own fix round.

## Duplication sweep

Code merged since `f1cbcf5b` (`git diff --name-only f1cbcf5b origin/stage -- web/src functions/src packages`): S108's checkpoint and B752. `slotWinProbability` lives once (`packages/domain/src/win-probability.ts`), and one `WinProbabilityLine` (`web/src/components/game/`) is used by `WinProbabilityCard` and `SlotWinProbability`. grep `100 - ` / `Math.round(.*prob` under `web/src` found no second percentage calculation. None found.

## Personal-data sweep

Same files plus S253, S263, S258 and S262: no table, stored field, browser key or outside service added. grep for `console.(log|info|warn|error)` in the changed non-test files found none. S253's `mlbPageUrl` is public clip data. S258 AC 2(b) puts the keyed Patreon-id hash to the owner as an ADR-028 amendment. None found.

## Issue triage

triage: since 2026-11-28T20:17:30Z → #767, #766, #764 (as of 2026-11-29T03:53:34Z)

#767 keep: comment-only (owner-filed "From bug #752 (B752), suggested by the pre-PR reviewer"). The stale "off the game fetch" comments are still on `stage` at `575c0806`: `packages/domain/src/player-of-the-game.ts:67`, `functions/src/services/player-of-the-game.ts:55`, `functions/src/services/ingest.uniforms.test.ts:3`, `ingest.rule-settings.test.ts:3`, and `functions/src/mappers/uniforms.test.ts` / `rule-settings.test.ts` (`:3-4`; the issue gives them under `services/mappers/`, which doesn't exist). There is no group for it to join: no open bug exists, and B752 merged in #768. Also, `withAskedExtras` (`functions/src/services/player-of-the-game.ts:172`) has no caller anywhere on `stage` (`git grep`), so the `:55` comment describes dead code. Whoever takes #767 also decides whether to delete that export, which is more than a comment fix. Group it with the next ingest-area bug.
#766 ideas: owner-directed idea (its body quotes the owner's 2026-11-29 design-match answer), already in the `Ideas` milestone, so nothing to move. S108 keeps the three-across width as one constant (`THREE_ACROSS_FROM`), which such a setting would read.
#764 ideas: owner-directed idea (the 3D replay proof of concept), already in the `Ideas` milestone, so nothing to move.

No bug group decided or proposed: no open bugs on `stage` (0 open `bug` issues).

## Verdict

`amended`: S253 retitled and its wait on S108 dropped, and S236 AC 5's stale 200 KB fixed. The S108 findings go to the overseer, and nothing needs the owner.
