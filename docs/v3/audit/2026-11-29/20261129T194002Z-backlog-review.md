## 2026-11-29 — backlog review (`amended`)

| | |
|---|---|
| Entry | backlog review pass |
| Captured (UTC) | `2026-11-29T19:40:02Z` |
| HEAD at review | `b2b62c69` (tree dirty) |
| Trigger | review tracker 7/7 after S253 (#784) merged into S266's fence (run R20261128T131047Z, focused) |
| Stories `done` since last review | S253 |
| In flight | S202, S263 |
| Turn-cap hits read | none |
| Verdict | `amended` |

**Findings / amendments**

**Focused mid-run review** (run R20261128T131047Z, not a full sweep): the review tracker's score 7/7 after S253 (#784) merged. Focus: S266's ACs against S253's merged contract; S203 (depends on S266) and S267's fence for the same overlap; S264 against the player's actions row S253 changed; then check 2/2b on the next three eligible `todo` items, S266, S203 and S267 (S202 and S263 are in flight). The end-of-run review stays full.

query: seed backlog --since b65bcbdb → S202, S203, S204, S263, S266, S267, S268, S269, S81, S264, S232, S236, S201, S258, S259, S265, S253, S108
query: issues --since 2026-11-29T17:06:32.000Z → #783, #782, #781, #780, #772, #762, #761, #702, #463, #461, #459, #457, #240 (as of 2026-11-29T19:27:46.000Z)
query: item S266 → S266
query: text fixtures/transforms → S203
query: text scoring-action → S203

## S253's merged contract (git diff b2b62c69^1 b2b62c69)

S253 added `MediaHighlight.mlbPageUrl` (`packages/domain/src/types.ts`, `openapi/bt-api.v1.json` `MediaHighlight`, `web/src/api/generated/bt-api.v1.ts`), `mlbVideoPageUrl` (`packages/domain/src/player-links.ts:71`), its use in `functions/src/mappers/content.ts` (`mapHighlightItem`) and `null` in `search.ts`, and in `PlayerActions.tsx` renamed Direct link to Direct and added MLB.com (only from `mlbPageUrl`, `https://` checked, line 117); `fixtures/game-823823.json` gained `mlbPageUrl` on its highlights. It changed no `AtBat` field, `live.ts`, `plays.ts`, `plays-room.ts`, `PlaysPanel.tsx`, `MatchupCards.tsx` or `live.ts` (domain).

- **S266: no re-scope, no AC change for S253, no dependency.** The overlap is file-level only (`openapi/`, `web/src/api/generated/`, `packages/domain/`), in a different schema. `pnpm api:spec --check` at `b2b62c69`: "committed spec is up to date", so AC 4 starts from a clean spec. Recorded as a note. One AC 2 finding (2b below).
- **S203:** no overlap with S253 (`PlaysPanel.tsx`, `plays-room.ts`, `inning.ts`, B422's `VideoPlayLinks` untouched by #784). One AC 5 finding (2b below).
- **S267:** S253 added `mlbVideoPageUrl` to `player-links.ts`, where AC 5 puts `playerHeadshotUrl`, and its header comment (lines 2-7) now says every `https://www.mlb.com/…` page BT links is built there; a headshot is an image address, so that comment must name it. Amended (reuse check names `mlbVideoPageUrl`; a note asks for the header comment).
- **S264:** already depends on S253 and its reuse check names `PlayerActions` as S253 left it and `mlbVideoPageUrl`. But AC 8 says "no download" without naming the row: `PlayerActions` draws Copy link, Direct and Share on every clip (no prop hides them), and Direct opens the file "where the browser's own save works" (`PlayerActions.tsx:83`; S251 dropped Download because of it). On a Savant clip, as written, the row would hand out the built `sporty-clips` address and a save path. Amended AC 8: the row shows on a Savant clip exactly what S263's amendment draws, parking to ask where it doesn't say, and the Savant link is never passed as `mlbPageUrl` (labelled MLB.com). RTL pins it.

## Check 1: coverage

- No gap left by S253: its one done-since code (`mlbVideoPageUrl`, content/search mappers, `PlayerActions`, footer, Legal pages) is owned and shipped; the Current baseline rows it reaches were updated in #784 (`01 Current baseline.md`: App shell, Videos room + player, PWA, deep links), and its snapshot `20261129T191009Z-S253-snapshot.md` has its `**Baseline:**` line (1 match).
- Newest parity review (`20261129T081239Z-parity-review.md`, line 39): "**For the next backlog review:** none."
- Bugs: no open `bug` issue (listing below). No Later theme promoted.

## Check 2: ground truth at HEAD `b2b62c69`

- **S266** (p103.115, `depends_on: []`): exist: `functions/src/mappers/live.ts` (`mapAtBat` :137, caller `liveData.plays.allPlays.map(mapAtBat)` :357), `packages/domain/src/plays.ts`, `packages/mlb-api/src/parse.ts` (`playId` :478, `actionPlayId` :479; scores optional :508-509, :594-595), `openapi/bt-api.v1.json`, `functions/src/adapters/postgres/repos.contract.test.ts`, `functions/src/services/fixture-823823.test.ts` (regenerates `game-823823.json` and `plays-823823.json` byte-equal), `fixtures/raw/live-12048.json`, `docs/v3/visual/game-rooms/amendments/A9.md`. Commands: `pnpm api:spec`, `api:breaking`, `api:types` exist (`package.json` :37-39). AC 3 holds: I re-ran the keep rule over every `fixtures/raw/live-*.json` (12048, 189236, 209865, 823823-base, 823823): 0 kept in each, so no served fixture changes. Turn cap 6 holds (S253 left nothing to redo).
- **S203** (p103.12): `depends_on` S81 `done`, S266 `todo` (so S203 waits on S266), `prefer_after` S202 `doing`; design S201 `done`. Exist: `plays-room.ts` (`inningHalves` :20, `scoringPlays` :31, `scoreAfterLabel` :41), `inning.ts` (`halfInningLabel` :71), `PlaysPanel.tsx` (`OpenHeader` :34, `ClosedRow` :79, `scoringPlays(` :239), `shortPlayerName` (`web/src/components/game/format.ts:13`), `HiddenValue.tsx`, `VideoPlayLinks.test.tsx`, `design:capture` (`package.json` :55). `scoringPlays(` in non-test files under `packages/domain/` and `web/src/`: only `plays-room.ts` and `PlaysPanel.tsx`, both AC 1 deletes. `fixtures/transforms/` absent (created by the story; now moved, below).
- **S267** (p103.125): `depends_on` S81 `done`; design S201 `done`. Exist: `MatchupCards.tsx`, `pitcherLine` (`packages/domain/src/live.ts:90`, returns `pitches`, `strikes` only), `pitchOutcome` (`pitch-outcome.ts:13`: inPlay / strike / ball, so `balls` = pitches less strikes, a hit-by-pitch a ball), `e2e/design/helpers.ts`, `e2e/design/S106.spec.ts`, `e2e/flows/`, `web/src/test/renderCount.tsx`, `LiveRoom.test.tsx`, `GamePage.live.test.tsx`. No headshot builder at HEAD (`grep -rni "mlbstatic|headshot"` over `web/src functions/src packages/*/src e2e`, non-test: comments only), so AC 5's grep starts clean. No site-wide CSP limits `img-src` (only the field SVG route's, `functions/src/handlers/api.ts:126`).

## Check 2b: adversarial pass (LOOP.md §7 checklist)

- **S266** — items 3, 5, 9, 11, 12, 26, 33 applied. 9: `openapi/`, `web/src/api/generated/` inside the fence; the fidelity test `web/src/api/generated.types.test.ts` checks routes' payloads both ways and needed no change for S253's added field, so none for this one. 3/5: stored games without `actions` read as none (AC 5); a live in-progress at-bat is mapped from each snapshot. 33: AC 2 names `live-12048.json`. **12 (found):** the running score is "else the previous at-bat's `result` score, else 0–0", and the parser allows `result.awayScore`/`homeScore` absent (`mapAtBat` writes `null`). Input: at-bat N with no result scores, then at-bat N+1 with a non-scoring passed ball carrying the real 3–4 score: measured against N's null (or 0–0), 3–4 is "above the running score", so the passed ball is kept as a scoring action. **Amended** AC 2: skip an earlier at-bat whose result has no scores (as S203's `runsOnRow` skips a scoreless row), plus that table test. DB checks (`db-reviewer`): no table, column, index or query; `actions` rides the stored game's JSON document, round-trip in AC 5.
- **S203** — items 9, 11, 14, 17, 20, 24 applied. 11: B422's tests "pass unchanged": `VideoPlayLinks.test.tsx:182` reads the opened item's first button as its toggle and `:253` the play button outside it, which binds the new row to keep the toggle first; satisfiable, no change. **20/24 (found):** AC 5 puts a `.ts` module at `fixtures/transforms/scoring-action.ts`; no workspace unit lints `fixtures/`, and the pre-commit lint-staged `eslint --fix` (`package.json` :90-92) runs the root config, whose project service refuses a file in no tsconfig. Reproduced: a probe `fixtures/transforms/probe.ts` gave "Parsing error: … was not found by the project service", exit 1 (probe deleted). So the story's commit is refused, and fixing it needs `eslint.config.js` or a tsconfig, outside the fence. **Amended:** the module moves to `web/src/test/scoring-action.ts` (web's lint covers it; `src/test/**` is outside web's coverage floor, `web/vitest.config.ts:23`), its test beside it, e2e imports it by relative path as `e2e/` already imports `../scripts/backlog-vault/design-reference.ts`; `fixtures/transforms/` leaves Scope files, the Goal condition, `/goal` and the fields block. **17 (found):** AC 5 said "the design captures (AC 8)"; they are AC 9. Fixed.
- **S267** — items 6, 11, 12, 14, 17 applied. 6 (ADR-025, ADR-028): one builder in the domain; a headshot is a browser fetch of MLB's public image, nothing stored (its note). 14: AC 5's host grep finds nothing at HEAD outside tests. **12 (found):** `playerHeadshotUrl(personId)` has no rule for an unusable id, and `mapAtBat` writes `id: 0` when MLB omits the pitcher or batter (`live.ts`, `?? 0`), so a card would request a headshot for person 0. **Amended** AC 5: `null` for 0, negative or non-integer ids, no `<img>` (RTL). **17 (found):** `player-links.ts`'s header comment (S253) would no longer list everything the file builds. Amended (note).
- **S264** (re-scoped since the last review via S253's landing) — items 11, 15, 30 applied: **11 (found)** as above (AC 8's "no download" against S253's Direct/Copy link/Share on every clip). Amended.

## Check 3: order

S202 (103.11, doing) → S266 (103.115) → S203 (103.12) → S267 (103.125) → S204 (103.13) → S268 (103.135) → S269 (103.17) → S264 (103.2); S263 (103.1, doing). S253 landing makes nothing above it blocked and nothing pointless: S264's other waits (S202–S204, S263) remain. S266 is backend-only and independent of S202's files, so it runs beside S202; S267 touches neither S202's nor S203's files. Order holds; no priority changed. Current baseline: S253's rows are reflected; this review's amendments add no row.

## Duplication sweep (ADR-025)

Read S253's added code. `grep -rn "mlb.com/video|www.mlb.com"` over `web/src functions/src packages/*/src` (non-test): the clip page is built only by `mlbVideoPageUrl`; `functions/src/adapters/http/mlb.ts:190` is the player-of-the-game data feed, not a page. `PlayerActions`' `https://` check guards a value, it builds none. None found.

## Personal-data sweep (ADR-028)

S253's added code: `mlbPageUrl` is MLB's data; no table, stored personal field, browser key or outside service; no new `console.*` (the only one in the changed non-test files, `functions/src/mappers/search.ts:117`, predates S253 and logs an MLB play id). S266: play events only. S203: no storage. S267: headshots are fetched by the browser from MLB, nothing kept (its note). None found.

## Findings on in-flight items (for the overseer)

- **S263:** its AC 3 draws the Savant link "beside S253's *Direct* and *MLB.com* actions … with no download", but S253's merged row (`PlayerActions.tsx`) also draws Copy link and Share on every clip, and Direct opens the file where the browser's own save works (`PlayerActions.tsx:83`; S251 removed Download because of it). The amendment should say which of Copy link, Direct and Share a Savant clip shows, and if any, put it to the owner under the legal reading's no-download condition; its note "S253 builds after this story" is now stale (S253 merged in #784), so it can draw from HEAD's row. S264 AC 8 now waits on that answer.
- **S202:** no finding: S253 touched none of its files.

## Issue triage

triage: since 2026-11-29T17:34:35Z → none (as of 2026-11-29T19:37:28Z)

No open `enhancement` issue changed since; there are no open `bug` issues, so no group. Calls: done 0, moot 0, keep 0, story 0, ideas 0, group 0.

## Verdict

`amended`: S266, S203, S267, S264 (text records). No question for the owner.
