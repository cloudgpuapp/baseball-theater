## 2026-11-29 — backlog review (`amended`)

| | |
|---|---|
| Entry | backlog review pass |
| Captured (UTC) | `2026-11-29T21:32:28Z` |
| HEAD at review | `12f6729d` (tree dirty) |
| Trigger | review tracker 8/7 (focused, mid-run): S267's fence widened for its shared Live stub stubLiveGame, AC 6 reworded; S204 and S268 reuse it |
| Stories `done` since last review | none |
| In flight | S266, S267 |
| Turn-cap hits read | none |
| Verdict | `amended` |

**Findings / amendments**

**Focused mid-run review** (run R20261128T131047Z, sixth): the review tracker's focus (S267's shared Live stub moved, AC 6 reworded; S204 and S268 reuse it; S203; e2e's coverage floor) plus the next 3 eligible items (S203, S204, S268). This is not a full sweep. S270 and S271 were inserted outside a review (owner-directed, PR #789) and were glanced at here; the end-of-run full review covers them.

query: seed backlog --since 2b21c23c → S270, S271, S203, S204, S268, S232, S236, S176, S81, S202, S177, S266, S264, S267, S269, S263, S253
query: issues --since 2026-11-29T19:27:46.000Z → #791, #790, #781, #780, #762, #761, #702, #461, #459 (as of 2026-11-29T21:21:38.000Z)
query: item S204 → S204

### Focus

1. **Where `stubLiveGame` lives, and whether S204's and S268's fences cover it.** The run's record (`.run/findings.md`, and the tracker's reason) says the stub moved to `e2e/test/live-stub.ts`. S267's worktree (`.claude/worktrees/S267`, uncommitted at 21:28Z, on checkpoint `94781d7c`) has it at `e2e/design/__tests__/live-stub.ts` instead, re-exported by `e2e/design/helpers.ts:148` (`export { stubLiveGame } from "./__tests__/live-stub.js";`), and the worker's uncommitted `scripts/verify-S267.sh` check 6 accepts it there (helpers.ts exports it, "defined there or re-exported from a module beside it"); no `e2e/test/` exists. `e2e/design/__tests__/` is inside S204's, S267's and S268's `e2e/design/` fences, so no fence widening is needed; `e2e/test/` would be outside all three, and S267's grader check 10 (anchored regex `^(…|e2e/design/|e2e/flows/|…)`) would fail on it. Vitest 3.2.7's `coverageConfigDefaults.exclude` (printed at this review) holds both `test?(s)/**` and `**/__tests__/**`, so both paths leave the stub out of e2e's coverage. S204's AC 9 and S268's AC 2 named `e2e/design/helpers.ts` as the stub's home: amended to import it from `helpers.ts`, which exports it (S267 AC 6), with a note naming the module the worker uses. Neither story needs to change the stub (S204's arrivals are RTL, AC 7; its `live-newpitch-kept-mobile` opens pitch 3 by click; S268's Hide Scores height turns the setting on in the spec); if one does, the stub is in its fence.
2. **S267's AC 6.** Its newest record (`20261129T205900Z-S267-edit.md`, in S267's tree, not yet on `stage`) still reads "`e2e/design/helpers.ts` gains one helper"; the reword the tracker names is not recorded yet. Finding to the overseer (S267 in flight): AC 6 should name the module kept (`e2e/design/__tests__/live-stub.ts`, re-exported by `helpers.ts`, where the specs import it) and why (e2e's coverage); its claim (`.run/claims/S267.json`) lists `e2e/design/helpers.ts` but not the new module; and the run's record should drop `e2e/test/live-stub.ts` (or, if the overseer keeps `e2e/test/`, the S267 fence regex, Goal condition and `/goal` must name it, and S204/S268 can't edit it). AC 6 maps to grader check 6 (exports, `routeWebSocket(`, `pitcherName`, a PNG under `e2e/design/`) and to `pnpm --filter @bt/e2e typecheck`/`lint`; the stub itself serves `playMetrics` filtered to `atBatIndex < plays.length` from `fixtures/game-823823.json` (which has `playMetrics`), so S268's AC 2 holds.
3. **S203.** It doesn't use the Live stub: its captures (AC 9) are all Plays frames, and its constructed game is `web/src/test/scoring-action.ts` (AC 5), outside e2e's coverage root. It is reached by the floor (below) like any story adding e2e code; note added.
4. **e2e's coverage floor.** Measured at this review in S267's tree (`pnpm exec vitest run --coverage` in `e2e/`): lines 22.39% against the 22% floor (`e2e/vitest.config.ts`), counted over `select-specs.ts` (77.47%), `design-review.ts`, `playwright.config.ts`, `design/helpers.ts` and `design/shell-frames.ts` (each 0%). That is about six uncovered lines of room (89 covered of about 398), so any story adding a shared helper to `helpers.ts` (S203, S204, S268, S271 all write e2e specs) fails `pnpm verify`. Recorded as notes on those four stories (put shared helpers under `e2e/design/__tests__/` or in the spec). Not a mid-run config change: the end-of-run rules note already carries it (`.run/rules-pending.md` line 10: `coverage.include: ["select-specs.ts"]` and re-measure, the owner's call under law L6); this review adds only that `__tests__/` is the interim convention S267 set.

### Check 2: ground truth (S203, S204, S268)

- **S203** (p103.12): depends on S81 (`done`) and S266 (`doing`, in flight: S203 can't start until it merges); prefer after S202 (`doing`, merged to `stage` at its design-match checkpoint, PR #788). Paths at HEAD `12f6729d`: `packages/domain/src/plays-room.ts`, `inning.ts` (`halfInningLabel`), `web/src/components/pitch/PlaysPanel.tsx` exist; `web/src/test/scoring-action.ts` absent (the story creates it, rule 9). Commands: `pnpm --filter @bt/e2e typecheck` (package `@bt/e2e` per `e2e/package.json`). Turn cap 9 still fits: nothing landed since the last review that changes its work. Fence covers `e2e/design/__tests__/`.
- **S204** (p103.13): depends on S81 (`done`) and S267 (`doing`, in flight); prefer after S203. At HEAD: `drawFlights` at `web/src/components/pitch/StrikeZoneChart.tsx:121` (not exported yet, AC 2 exports it), `.bt-pitch-dot` at `:368`, `AtBatViewer.tsx:37` `const selected = open ?? newest;`, `:63` `maw={420}`, `PitchTrajectoryView` takes one `pitch: PitchEvent | null` (`:20`), `LiveRoom.tsx` renders `PitchTheater`, `PitchSequence`, `MatchupCards` and the `Pitch sequence` heading directly (`:75-91`), `web/src/test/renderCount.tsx` exists. Turn cap 10 holds. Fence `e2e/design/` covers the stub.
- **S268** (p103.135): depends on S204 (`todo`) and S81 (`done`). At HEAD: `WinProbabilityCard.tsx` `W = 300`, `H = 150`, `w={320}` (`:11-12`, `:46`), "Hidden with scores" (`:64`); `LiveStatus.tsx` `w={320}` (`:73`), inning from `inningLabel` alone (`:32`, `:55`, `:83`), so AC 6 already holds at HEAD (a guard, red-first carried by the other ACs). Turn cap 7 holds.

### Check 2b: review-class checklist

- **S204** — 11 (contradictions): AC 9 named `helpers.ts` as the stub's home while S267's tree defines it elsewhere and re-exports it; amended. 17 (code moves, its docs move): same. 9/14 (fence and patterns): `e2e/design/__tests__/` is inside `e2e/design/`; `e2e/test/` would not be. 20 (a check that runs wherever its files change): e2e's `test` task fails on any helper growth in `helpers.ts` (about six lines), which AC 4's and AC 9's specs could add; note added. 12 (boundaries): AC 2's 0.55 alpha and AC 4's 326px within 1px unchanged. 36 (forked chains): no open pull request adds a text record for S203, S204, S268 or S271 (checked every open PR's files, only #792 open, none).
- **S268** — 11/17: AC 2's stub location amended. 18 (work already settled still queued): its note said the next review weighs the `split-visuals` status art; weighed here (no story: AC 7 names it a known difference, and a design story for art alone changes no built screen), note rewritten. 33 (expected value names its recording): AC 2's `playMetrics` come from `fixtures/game-823823.json`, named in the stub; held. 20: the floor note.
- **S203** — 20: the floor note. 8 (import side effects): AC 5's module has no imports; held. 11: S266's in-flight finding (below) could add a duplicate action row; no S203 AC contradicts it, left to S266.
- **S271** (glanced, edited) — 17/18: its **Depends on** aside said S202's `capture()` option was "parked unmerged as PR #788"; #788 merged (`8d246c20`, second parent `b0277c10` "S202 checkpoint (parked for the design match)") and `capture(…, { viewport })` is at `e2e/design/helpers.ts:116`; amended. 10 (parsed lines): the aside keeps no `;` with a negating word; `pnpm backlog:check` passes and `depends_on` is unchanged (S270, S81, S202). The hard dependency on S202 now only waits on its design match; kept, since S271 also waits on S270's ratification.

### Check 1: coverage

No new gap: the stub, its location and the floor are covered by S267 and the notes above. The run's open items for this review: S266's trailing non-pitch event (below, to the overseer) and the DB reviewer's consider-later `runnerId`/`pitcherId` on `AtBatAction` (S203 AC 4 shows the at-bat's pitcher on an action row, wrong only when a pitching change falls between the action and the at-bat's end; rare, no recording shows it; left for the end-of-run review). No doc parity entry queued items since the last review.

### Check 3: order

S203 (103.12) waits on S266, S204 (103.13) on S267, S268 (103.135) on S204: all wait on in-flight work, which is the intended chain (S201 → S263 → S202–S204 → S253 → S264). Nothing below blocks anything above; nothing became obsolete. S270/S271 at 121.47/121.48 (the owner's "End of this run's list") keep their place. No new bug or issue to place.

### Duplication sweep (ADR-025)

No story `done` since the last review (`review-debt.json`: `done: []`). Checked S267's new `stubLiveGame` against e2e: `routeWebSocket` appears inline in shipped specs (`e2e/design/S19`, `S20`, `S75`, `S106`, `S109`, `S142`, `S148`, `S149`, `e2e/flows/mini-player.spec.ts`); the helper is the first shared one, and folding shipped specs into it would be a drive-by on frozen captures, so none queued. None found in BT-derived values.

### Personal-data sweep (ADR-028)

S203, S204, S268 add no table, stored field, outside service, browser key or log line (S204's note keeps Live's choice in UI state, never the settings store). S267's headshots load from MLB's image server in the browser and store nothing. None found.

### Findings for in-flight items (to the overseer)

- **S267:** the run record names `e2e/test/live-stub.ts` but the worker's tree uses `e2e/design/__tests__/live-stub.ts` (inside the fence, excluded from coverage, accepted by the grader's check 6 and fence check 10); keep that one, record AC 6's reword naming it (the newest record still says `helpers.ts` gains the helper), and add it to the claim's files.
- **S266:** AC 2's "the at-bat's last play event": a walk-off wild pitch followed by a trailing non-pitch event (e.g. `no_pitch`) would keep the wild pitch as an action duplicating the result row, so S203 would show a run on both rows; no recording shows it (the run's own note); a table case in S266 would settle it.

### Issue triage

triage: since 2026-11-29T19:37:28Z → none (as of 2026-11-29T21:29:40Z)

No open `enhancement` or `bug` issue changed since the last triage, and there are no open `bug` issues, so no group is possible. Calls: 0 done, 0 moot, 0 keep, 0 story, 0 ideas, 0 group.

### Verdict

`amended`: S203, S204, S268, S271 (text records). No owner question.
