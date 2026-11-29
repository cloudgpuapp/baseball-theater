## 2026-11-29 — backlog review (`amended`)

| | |
|---|---|
| Entry | backlog review pass |
| Captured (UTC) | `2026-11-29T21:54:02Z` |
| HEAD at review | `c7333e76` (tree dirty) |
| Trigger | review tracker score 8/7: S266 (#792) merged AtBat.actions, which S203 builds on; B794 (#794) a bug in that contract (focused, mid-run, seventh) |
| Stories `done` since last review | S266 |
| In flight | S202, S267 |
| Turn-cap hits read | none |
| Verdict | `amended` |

**Findings / amendments**

**Focused mid-run review** (run R20261128T131047Z; `.claude/skills/run-backlog/SKILL.md` step 2): the tracker's focus (S203 against S266's served `AtBat.actions`; B794's place; S203's e2e note against S267's stub; S204 and S268 a glance) plus the next three `todo` (S203, S204, S268). Not a full sweep. In flight, text untouched: S202, S267. Parked, text untouched: S263, S256.

query: seed backlog --since 3ef18174 → S203, S204, S268, S81, S266, S264, S202, S267, S232, S236, S269, S263, S270, B794, S271
query: issues --since 2026-11-29T21:21:38.000Z → #794, #791, #782, #780, #463, #461 (as of 2026-11-29T21:43:45.000Z)
query: item S203 → S203
query: item B794 → B794

## 1. Coverage

- **S266's served shape** read at HEAD `c7333e76`: `AtBatAction` (`packages/domain/src/plays.ts:98-119`: `index`, `actionPlayId`, `event`, `eventType`, `description`, `awayScore: number`, `homeScore: number`, `outs: number | null`), `AtBat.actions?` absent, never `[]` (`plays.ts:153-157`), `mapActions` (`functions/src/mappers/live.ts:148-176`), the generated client (`web/src/api/generated/bt-api.v1.ts:376,413-430`), the contract's `CONTRACT_WILD_PITCH` (`functions/src/adapters/repository-contract.ts:1307`). Each action is one MLB play event; one event can carry several runs (S203 AC 1 already tests `2`).
- **A gap S203 didn't cover:** S266 keeps an event MLB marks `isScoringPlay` *at the score before it* (`functions/src/mappers/live.test.ts:565-584`: BEFORE at 2–1, the steal of home at 2–1). S203's `runsOnRow` gives that row 0, but AC 4 showed every action row "in Runs" with "the runs and score", so a worker could render `0 runs` or list it in Runs against AC 1. Amended (below).
- **B794** (#794, the coordinator's issue, read as data): confirmed at HEAD: `mapActions` drops a result-named scoring event only when `event === last` (`live.ts:152,159`). Correction to its text: in S203 the winning run would **not** count twice (`runsOnRow` measures the at-bat row from the action row, so it reads 0); the inning view would show `Wild Pitch` twice. Its fix direction ("compare against the last scoring event") also flips S266's own table case *"a scoring action named like the result but not the at-bat's last event is kept"* (`live.test.ts:613-631`: a WP at 2–2, then a pitch, result `Wild Pitch`) and changes the rule `AtBatAction`'s comment states (copied into `openapi/` and the generated client). S266's grader is frozen at its shipping commit, so the test may change; recorded in B794's fields block.
- Recorded feeds: a scan of `fixtures/raw/live-{12048,189236,209865,823823,823823-base}.json` with S266's keep rule (run in this review) finds no kept action, so S203 AC 5's constructed game stays the only source of an action row.
- No open bug besides B794; no enhancement changed since the last triage. No doc parity entry queued items since the last review.

## 2. Ground truth (next 3)

- **S203** (`todo`, 103.12): depends on S81 `done`, S266 `done` (#792, `55fd2e9b`); prefer after S202 `doing` (#795 merging). Paths at HEAD: `packages/domain/src/plays-room.ts` (`scoringPlays` :31, `scoreAfterLabel` :41, `inningHalves` :20), `packages/domain/src/inning.ts`, `web/src/components/pitch/PlaysPanel.tsx` (accordion `open` state :509, row value `String(atBat.about.atBatIndex)` :616), `web/src/test/` exists (`scoring-action.ts` is AC 5's to create), `e2e/design/` exists (`S203.spec.ts` AC 9's to create). The fence covers every AC (B794's files are outside it and S203 needn't touch them). Turn cap 9 holds: this amendment adds two unit cases and one open-value rule. `pnpm --filter @bt/e2e typecheck` is still the e2e unit's name.
- **S204** (glance; `todo`, 103.13): depends on S81 `done`, S267 `doing`; its `stubLiveGame` note matches S267's staged tree (`e2e/design/__tests__/live-stub.ts`, re-exported by `e2e/design/helpers.ts`, 8 added lines). No change.
- **S268** (glance; `todo`, 103.135): depends on S204 `todo`, S81 `done`; same stub note, consistent. No change.

## 2b. Adversarial pass (S203, rewritten in scope)

Checklist items applied (`docs/v3/LOOP.md` §7 review-class checklist): exact-input breaks, shared state and identity collisions, null or absent inputs, contract drift against served shapes, a test's name against its claim, fence against files touched.
- **AC 1** (null/absent; contract drift): breaks on the steal-of-home action S266 keeps at the score before it (a kept action whose `runsOnRow` is 0) and on B794's walk-off action at the at-bat's own result score: neither was a named test. Amended: both added (the first `0`, not listed; the second the action `1`, the at-bat `0`).
- **AC 4** (exact input; identity collision): input "open the `Wild Pitch` row of AC 5's game in the inning view": with today's accordion value `String(atBatIndex)` reused for the action row, Mantine's `Accordion` holds two items with one value and opens both: two pitch views of one at-bat. Amended: each row has its own open value, a play link opens the at-bat's own row, RTL asserts one pitch view with the at-bat's row closed. The 0-run action: AC 4 now shows runs and lists the row in Runs only when `runsOnRow` > 0, as AC 3 does.
- **AC 3, 6, 7** (Hide Scores masks an action row's runs and score; play links keyed by `atBatIndex` still open the at-bat row): hold with AC 4's open value; no change.
- **AC 5, 9** and the e2e floor note (fence; coverage): `web/src/test/scoring-action.ts` sits outside e2e's coverage root (`e2e/vitest.config.ts`, root `e2e/`); the spec's route goes in the spec or `e2e/design/__tests__/`; S267's staged `live-stub.ts` is where the note says. Holds.
- DB checks: S203 adds no table, column, index or query. Not applicable.

## 3. Prioritization

- **B794 at 103.118, just ahead of S203 (103.12)**, after S202 (103.11): agreed with the coordinator's plan. It is small (one mapper rule, a comment, a regenerated spec), shares no file with S203 (B794 edits only `plays.ts`'s comment in `packages/domain/`; S203 edits `plays-room.ts`), and landing first keeps S203's inning view and captures free of the duplicate row. **Not a precondition and no `depends_on`**: S203's `runsOnRow` counts the run once either way (its new AC 1 case), the sequence is in no recorded feed, and the run can build both side by side. Accepted in this commit (`scripts/audit.sh create B794 --issue 794 --review`) as the coordinator's brief asked (the skill leaves a bug's `create` to the coordinator; the brief directed it here). It is already labelled `bug`.
- S203, S204, S268 order unchanged: S204 depends on S267 (in flight), S268 on S204.

## Duplication sweep (ADR-025)

S266's added code: `functions/src/mappers/live.ts`, `packages/domain/src/plays.ts`, `functions/src/adapters/repository-contract.ts`, `openapi/bt-api.v1.json`, `web/src/api/generated/bt-api.v1.ts`. Searched `awayScore >|homeScore >|awayScore -|homeScore -` in non-test `functions/src`, `web/src`, `packages/domain/src`: `live.ts:157` (the mapper's keep test, at ingest) and `plays-room.ts:46` (the leading team for the label). Different jobs; S203 AC 1 is the one runs count. None found.

## Personal-data sweep (ADR-028)

S266 adds a field on stored game snapshots (MLB data; `functions/src/services/data-classification.ts:54,115,189`: "no user data"); no `console.*` or logger call in `live.ts`. S203, S204, S268 add no table, stored field, outside service, browser key or log line (S204's Live choice is UI state, its note). None found.

## Current baseline

`docs/v3/backlog/frame/01 Current baseline.md:21` reflects S266 (the live mapper keeps runs scored during an at-bat); S266's `**Baseline:**` line is present. No drift.

## Issue triage

triage: since 2026-11-29T21:29:40Z → #794 (as of 2026-11-29T21:51:51Z)
- No `enhancement` issue changed since then: no calls (done 0, moot 0, keep 0, story 0, ideas 0, group 0).
- Open bugs (every title): #794 only. No group: a group needs two or more members, and no changed enhancement could join one.
- #794 accepted as B794 at 103.118 (above), in no group.

## In-flight findings (for the overseer)

- **S267:** none new; its staged tree matches the stub notes in S203, S204 and S268.
- **S202:** none.

## Verdict

`amended`: S203 (AC 1, AC 4, a note, the reuse check) and B794's fields block (accepted at 103.118).
