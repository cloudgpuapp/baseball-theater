## 2026-12-01 — backlog review (`amended`)

| | |
|---|---|
| Entry | backlog review pass |
| Captured (UTC) | `2026-12-01T01:16:41Z` |
| HEAD at review | `b3969432` (tree dirty) |
| Trigger | review tracker 7 of 7 (run R20261128T131047Z): S230 merged (#851) with ACs 3-6 and 8 rewritten after its pre-PR review; S237 and S234 amended against its drafted text |
| Stories `done` since last review | S230 |
| In flight | S268 |
| Turn-cap hits read | none |
| Verdict | `amended` |

**Findings / amendments**

**Focused mid-run review** (run R20261128T131047Z, sixteenth; `.claude/skills/run-backlog/SKILL.md` step 2, "Reviews inside a run"): the tracker's focus (S237 and S234 against S230's merged text and code, S268's files, bug #849) plus the next three items the run named (S237, S234, S235), not a full sweep. Worktree `review-20261201p` at `b3969432` (S230's merge, #851). S264, S273, S276, S281 to S285 were not edited (the unmerged owner-answers branch `work/backlog-answers-20261201`); findings on them go to the overseer.

query: seed backlog --since 6f0b9a95 → S230, S234, S237, S264, S258, S259, S104, S233, S231, S232, S235, S236, S253, S81, S202, S203, S204, S276, S268, S256, #726, B850, B849
query: issues --since 2026-11-30T21:41:18.000Z → #850, #849, #716, #713, #709 (as of 2026-12-01T01:02:22.000Z)
query: next 12 → S268, S264, S258, S259, S237, S234, S235, S231, S232, S236, S270, S271
query: item S201 → S201 (done); item S233 → S233 (done); item S104 → S104 (done); item S230 → S230 (done); item S236 → S236 (todo)

## 1. Coverage

- **The fifteenth review's hand-off** ("S230's merge, and whether its final text matches what S237 now assumes"): checked against S230's final record (`20261130T223853Z-S230-edit.md`, the 22:08 and 22:38 edits came after the 22:04 S237/S234 edits) and the code at `b3969432`. Each focus point:
  - `FACT_COLUMNS` and the change comparison: `functions/src/adapters/postgres/repos.ts:1354-1381` is the one list; `replaceGameFacts`' `changed` CTE (`:1589-1603`), its upsert's equal-row skip (`:1621`) and `updates` (`:1575`) are all built from it, and its comment (`:1347-1353`) names S237's barrels. The memory double compares whole rows as JSON (`functions/src/adapters/memory/repos.ts:1271-1287`), so a new field joins without a list. S237 AC 1a holds as written.
  - `max(season)`: S230 reads `(SELECT max(season) FROM player_game_pitch_type_facts)` (`repos.ts:1824`, `:2151`) and passes `[newest]` to `servedSeason` (`pitch-type-results.ts:119`, `:271`), which only asks whether today's year is present (`packages/domain/src/served-season.ts:6-10`), so a max is equivalent to the full list. S237 AC 3/6 (`max(season)` on `player_game_facts_season`, `schema.ts:211`, and on `player_percentiles`' primary key) match; S234's `seasonsWithRows()` skip-scan also answers whether the year before has rows (its AC 5 needs that), so it stays.
  - The today step held during the sweep: `sweepFinished` requires `passesFinished >= 1` at `PLAYER_FACTS_EXTRACTOR_VERSION` (`pitch-type-results.ts:85-88`), checked for the today step (`:161`) and an unfinished pass (`:132`); the gate does the same (`player-facts.ts:280`). S237 AC 5's "S230's daily pass and today step wait" holds.
  - The 30-date cap and `resume_date`: `repos.ts:1899` (`LEAST(from + PITCH_TYPE_PASS_MAX_DATES - 1, bound)`), `schema.ts:376`; an unfinished pass continues each run without the gate's day (`pitch-type-results.ts:132-133`). S237 AC 5 named "30-date runs" without their count: amended.
  - Retention at 50,000 a run: `repos.ts:1952` deletes only `player_game_pitch_type_facts` of seasons before the year before. S237 and S234 rely on no retention (S233's `player_game_facts` keeps none, `schema.ts:173`). No mismatch.
  - The cache ladder: `PITCH_TYPES_CACHE_LIFETIME_LADDER` (`packages/domain/src/cache-lifetime.ts:76`) is used only by the pitch-types route; S237 and S234 use `PLAYER_DAILY_FIGURES_CACHE_CONTROL` (`functions/src/handlers/cache-control.ts:145`), as written.
  - Migration numbering: `0014_pitch_type_results` is the journal's last entry (`functions/src/adapters/postgres/migrations/meta/_journal.json:107`). Both notes still spoke of S230 as in flight: amended.
  - The route path: `GET /api/v1/games/:gamePk/pitch-types` in `ApiRoutes` (`packages/domain/src/api-routes.ts:450`) and `functions/src/handlers/api.ts:767`. Neither S237 nor S234 names it; no mismatch.
- **Bug #849** (game routes answer a database error past Postgres's integer range): S237 and S234 take only `personIds`, which `parsePersonIds` bounds at `PERSON_ID_MAX` (`packages/domain/src/player-links.ts:136-141`) and their repositories bound again (both ACs test 2147483648). Neither takes a `gamePk`, so #849 doesn't reach them. S230's own route bounds it (`api.ts:779`, `CLIP_VIEW_GAME_PK_MAX`). **S264** (not edited here) adds `GET /api/v1/games/{gamePk}/pitches/{playId}/savant-video` and a table keyed by `gamePk`; neither its stage text nor its answers-branch text (`20261201T004703Z-S264-edit.md`, AC 7) bounds `gamePk`, so it would repeat #849's class. Passed to the overseer.
- **S268** (in flight): its code merged in #827 (`8e915101`); its worktree differs from `stage` only in `docs/v3/backlog/frame/01 Current baseline.md` (the Game row) and its own `docs/v3/audit/2026-12-01/` records, and its claim (`.run/claims/S268.json`) names only records, the baseline file and `docs/v3/design-checks/S268/`. None of S230's, S237's or S234's files. This review leaves frame note 01 alone (S230's row, line 42, already reflects S230).
- **The owner-answers branch** (S264, S273, S276, S281 edits; S282 to S285 creates): none names S230, S233, S234 or S237 or their tables; S281 (121.086) changes only `scripts/backlog-vault/` and the run-backlog skill; S264 adds a migration of its own (its AC 12), already the case on `stage`, so the migration notes now name it. Nothing changes what S237 or S234 build on.
- **Doc parity hand-off:** the newest parity entry (`docs/v3/audit/2026-11-30/20261130T165100Z-parity-review.md:45`) queued "none".

## 1b. Issue triage

triage: since 2026-11-30T21:52:27Z → #850, #849 (as of 2026-12-01T01:08:53Z)

No open `enhancement` issue changed since that time (the listing returned none), so no enhancement calls. Open bugs: #849 and #850 only (both filed by the owner's account, from S230's worker, milestone v3.4.0, no fields block yet).
- #849: not fixed at HEAD (`api.ts:744-750` and `:794-798` still pass `Number(params.gamePk)` unbounded). Accept with priority **121.094** (just before S237: small, a 500 on a hand-made URL, not seen in production). Its fix should reuse the bound S230 used (`CLIP_VIEW_GAME_PK_MAX`), see the duplication sweep.
- #850: not fixed at HEAD (`functions/src/test/pglite-server.ts` unchanged since `6f0b9a95`). Accept with priority **103.14** (straight after S268, ahead of S264: an intermittent workerd failure fails `ci-passed` on unrelated pull requests, S237's and S234's among them).
- No group: #849 is `functions/src/handlers/api.ts` (and the game repository), #850 is `functions/src/worker.workerd.test.ts` / `functions/src/test/pglite-server.ts`; no shared files, two different fixes.

Calls: done 0, moot 0, keep 0, story 0, ideas 0, group 0; groups decided 0, proposed 0.

## 2. Ground truth (the next three)

- **S237** (todo, p121.0955): depends on S233, S104, S230, all `done`. Paths: `functions/src/adapters/postgres/repos.ts` (`FACT_COLUMNS`), `functions/src/services/player-facts.ts` (`factsBatchDue` `:273`, `PLAYER_FACTS_GAMES_PER_RUN` `:34`, `FACTS_BATCH_GATE_MAX_ROWS_READ` `:72`), `packages/domain/src/player-links.ts` (`parsePersonIds`, `PERSON_ID_MAX`, `PLAYER_PROFILES_MAX_IDS`), `cache-control.ts:145`, `served-season.ts`, `play-predicates.ts:79` (`isHardHit`), `past-finished.ts:72` (`RECENT_GAME_RECHECK_DAYS`), `functions/src/adapters/repository-contract.ts`, `functions/src/services/baseball-copy.ts` (`COPY_RULES` `:165`, `NEVER_COPIED_WHY` `:158`), `data-classification.ts`, `seed.ts`, `docs/v3/SAVANT-DATA.md`: all exist. `player_facts_games` keeps `home_team_id`, `away_team_id`, `status_code`, `game_type` (`schema.ts:230-249`), which AC 1's team games need. `PLAYER_FACTS_EXTRACTOR_VERSION` is 2 (`packages/domain/src/player-facts.ts:23`), so S237 raises it to 3. Turn cap 15 still fits (S230 built the comparison it joins). Fence holds the ACs.
- **S234** (todo, p121.096): depends on S104, S233, `done`. `withBtUserAgent`, `overlayMlbClient` (`functions/src/adapters/overlay-mlb.ts`), `FakeMlbStatsClient` (`recorder.test.ts`), `CountingMlbClient` (`tick-ingest.test.ts`), `REQUEST_METHODS`/`NOT_REQUEST_METHODS` (`functions/src/test/mlb-request-table.ts`, read by `mlb.test.ts` and `user-agent-law.test.ts`), `functions/src/test/recorded-mlb.ts`, `replaceRegisterFile`/`dueRegisterFile`/`claimRegisterFile`/`syncPlayerRegister` (`player-ids.ts`), `REGISTER_RETRY_MS` (`player-ids.ts:17`), `REFUSAL_STATUSES` (`user-agent.ts:26`), `BUNDLED_TEXT_FIXTURES` (`bundled.ts`, test pins two `raw/savant-field-*` drawings), `fixtures/savant-fields.json`, `catcher-view.ts`: all exist. Turn cap 14 holds. Fence holds.
- **S235** (todo, p121.105): depends on S104 (`done`) and S234 (`todo`, ordered before it). Prefer-after S201 is `done`, so AC 4's "S201's amendment if it has been ratified" takes its first branch. `CatcherCamera` (`catcher-view.ts:31`), `catcherViewPoint/Path/Zone/Ground/Batter`, `batterHeightFt` (`:155`), `fitArt` (`:222`), `PitchTrajectoryView.tsx`, `batter.webp`, `packages/mlb-api/src/common.ts:165` (`height`), `@playwright/test` 1.64.1 (root `package.json:65`) exist; `docs/**` is ignored by ESLint (`eslint.config.js:19`), `.prettierignore` (`docs`) and outside jscpd's paths (`.jscpd.json`), as AC 1 says. Turn cap 14 holds.

## 2b. Adversarial pass

- **S237** (scope: next three, and its ACs rewritten by the fifteenth review). Items 1 (interrupted work), 2 (state across restarts), 4 (source of truth), 11 (contradictions), 12 (boundaries), 18 (work already done), 21 (values across stores), 25 (limits in the counted unit), and the `db-reviewer` list:
  - Item 4 / race: AC 2 said "a game written after the gate's reading carries an `extracted_at` newer than the watermark the run stores". The breaking sequence: extraction run P starts at T5 (its `at`, `player-facts.ts:157`) and stalls before its claim; run Q (at T6) claims and writes game B (`extracted_at` T6); the ranking's gate reads newest = T6, no claim; P then claims and writes game A with `extracted_at` T5 < T6; the ranking stores watermark T6, and A's facts wait for the next extraction to make a ranking due. The ranking re-reads the whole season, so it heals at the next due ranking. Amended: the reason is stated truly and the comment must say so. (The same `at` rule affects S230's pass, which recomputes only from the earliest changed date, so a missed date there doesn't heal; it is merged code and is reported to the overseer, not amended.)
  - Item 25 / 18: AC 5's one-time cost said the pass runs "over its 30-date runs" without the count or the year before's totals; amended (6 to 7 runs a minute apart once the gate lets the first through, `pitch-type-results.ts:132`; the year before's totals about 8,000 rows once).
  - Item 21: S237's compare-and-set matches watermark and ranked-at, while S230's matches `written_at` and `resume_date` (`repos.ts:1913`). Checked: a due ranking always moves its watermark (the gate's `newest > watermark`, `player-facts.ts:283`), so the second of two runs from one reading fails its `WHERE`; no amendment.
  - Item 12: the migration's `NOT NULL DEFAULT 0` makes every stored row equal 0, so the first re-extraction of a game with a barrel moves `extracted_at` and one with none leaves it (`changed`, `repos.ts:1592-1593`). AC 1a's contract test covers both. Holds.
  - db list: the ranking reads `player_game_facts` through `player_game_facts_season` (`schema.ts:211`) and `player_facts_games` through `(season, extracted_at)` (`:244`), each one season; no new index needed; the version raise's one-time cost is stated; no design makes S231/S232 or a later percentile view expensive.
- **S234**. Items 2, 3 (partly present data), 4, 7 (upstream budget), 12, 14 (matching too broadly: the bundled-name set), 21, db list:
  - Item 4: AC 5's off-season test reads `player_facts_games` from `synced_at` through `(season, extracted_at)`. Since S230, `extracted_at` moves only when a game's stored facts change (`repos.ts:1600-1612`, `COALESCE`). A first extraction of a final regular-season game always changes them, so the test still finds it; the note said every re-extraction widens the range, which is now only a re-extraction that changes facts. Amended.
  - Item 7: one request a season a run, claimed in one statement; refusal cadence matches law L19. Holds.
  - db list: two tables, both keyed; `seasonsWithRows()` by skip-scan, bounded by a test; no retention needed at about 700 rows a season.
- **S235**. Items 9 (generated files inside the fence), 11, 16 (what a tool sees), 24: prototypes under `docs/` are outside every unit, ESLint, Prettier and jscpd (checked above), so `pnpm verify` doesn't run them; captures use the root Playwright; nothing to amend.

## 3. Order

S237 (121.0955), S234 (121.096), S235 (121.105) stay in that order: S237's version raise comes before S234's off-season detector reads the widened range (S234 AC 5 already accounts for that), and S235 needs S234's recording. S230 landing makes neither cheaper nor pointless. S231/S232 follow S230 unchanged (S231 is a design story the owner ratifies). New arrivals: #849 at 121.094 and #850 at 103.14 (above), for the coordinator to accept. Current baseline: S230 is reflected (frame note 01, line 42), and its `**Baseline:**` line exists in its record; no other `done` story since `6f0b9a95`. No arguable order, so no question.

## Duplication sweep (ADR-025)

`pnpm dup:check` (jscpd over `packages`, `functions/src`, `web/src`): "Found 0 clones". Read the S230 additions (`packages/domain/src/pitch-type-facts.ts`, `cache-lifetime.ts`, `functions/src/services/pitch-type-results.ts`, `functions/src/handlers/cache-control.ts`, `api.ts:767-792`). Same meaning, different code:
- **Postgres's integer top, twice:** `PERSON_ID_MAX` (`packages/domain/src/player-links.ts:114`) and `CLIP_VIEW_GAME_PK_MAX` (`packages/domain/src/clip-views.ts:76`) are both 2147483647 for the same reason; S230 reuses the clip-view name for a game route (`api.ts:775-779`, its comment saying it is "not anything of clip views'"), and #849's fix will too. Recommendation: #849's fix reuses `CLIP_VIEW_GAME_PK_MAX` (smallest fix); renaming it a game-id bound shared with `PERSON_ID_MAX` is an enhancement for the coordinator to file from #849 (the bug's suggestions rule), not this review's to write.
- **"A day", twice:** `PITCH_TYPES_CACHE_LIFETIME_LADDER` caps at `24 * HOUR` (`cache-lifetime.ts:76`) so a row that can change never outlives `PLAYER_DAILY_FIGURES_CACHE_CONTROL`'s `86400` (`cache-control.ts:138`, `:145`); the two are written separately, so changing one breaks the comment's promise silently. Same recommendation: an enhancement, since it is S230's merged code and no story in scope touches it.
No derived BT value is computed outside `packages/domain`: the route's rates come from `pitchTypeRates` (`pitch-type-results.ts:204`).

## Personal-data sweep (ADR-028)

S237, S234, S235 and S230's additions: every new table holds MLB-derived data (player facts, pitch-type totals, percentiles, stances) keyed by MLB person or game id, labelled `none` in `functions/src/services/data-classification.ts` (S230's at `:80`, `:149`, `:231-243`; S237 AC 7 and S234 AC 5 add theirs). No browser key, no outside service with user data. S234's log lines carry a batter's MLB id and a field name; `pitch-type-results.ts` logs nothing. None found.

## Verdict

**amended**: S237 (AC 2's reason, AC 5's cost, migration note) and S234 (AC 5's off-season note, migration note), recorded as text records. Nothing blocks S237, S234 or S235.

**For the overseer:** S264 (unmerged branch) should bound `gamePk` in its route and repository as S230's route does (#849's class); S230's daily pass can miss a date whose game was written by a stalled extraction run with an older `at` than the stored watermark (theoretical; heals only when an earlier date changes), worth an enhancement issue if the coordinator agrees; #849 and #850 to accept at the priorities above.
