## 2026-11-30 — backlog review (`amended`)

| | |
|---|---|
| Entry | backlog review pass |
| Captured (UTC) | `2026-11-30T21:58:00Z` |
| HEAD at review | `f51b0db2` (tree dirty) |
| Trigger | review tracker 8 of 7 (run R20261128T131047Z, focused mid-run): S230's acceptance criteria rewritten after its pre-PR review |
| Stories `done` since last review | S233 |
| In flight | S230 |
| Turn-cap hits read | none |
| Verdict | `amended` |

**Findings / amendments**

**Focused** mid-run review (run R20261128T131047Z, run-backlog step 2, "Reviews inside a run"): the review tracker scored the backlog 8 against its threshold of 7 while S230 (in flight, #709) rewrote its ACs after its pre-PR review. It covers the tracker's focus plus the next three eligible items, not a full sweep. Read S230's newest drafted text as the agent's reading, not ratified: `.claude/worktrees/S230/docs/v3/audit/2026-11-30/20261130T214548Z-S230-edit.md` (HEAD `6e1a1cf7` there), with its reviews `.run/reports/S230-review-db.md` and `S230-fix-plan-review.md`.

query: seed backlog --since 2f3da4b0 → S264, S258, S259, S253, S81, S202, S203, S204, S276, S268, S230, S256, S237, S234, S233, S228, S226
query: issues --since 2026-11-30T16:43:32.000Z → #712, #709, #690, #688 (as of 2026-11-30T21:41:18.000Z)
query: item S237 → S237
query: next 12 → S268, S230, S264, S258, S259, S237, S234, S235, S231, S232, S236, S270

**Next three eligible:** S264, S258 and S259 wait on the owner (left alone per the brief). S237 (p121.0955) and S234 (p121.096) follow; S235 depends on S234, and S231 on S230 (in flight), so the third is **S270** (p121.47, no dependencies). After this review S237 also depends on S230, so S234 is the first eligible until S230 merges.

## Check 1: coverage
- S233 (done since, #712): its `**Baseline:**` line is present and frame note 01's row "BT's own player figures" (line 42) reflects it; `INDEX.md`'s **As of** names it.
- S228 (#690, updated): its two applied edits are the fourteenth review's own (`20261130T151145Z`, `20261130T165557Z`); nothing new to weigh.
- S226 (#688, closed): its trial is the fourteenth review's hand-off, unchanged.
- Parity hand-off: the newest parity entry (`20261130T165100Z-parity-review.md`) queues "**For the next backlog review:** none".
- **SAVANT-CATALOGUE.md:136–137** still said results by pitch type come from `pitch-arsenal-stats` and percentiles are "fetched from Savant's CSV rather than computed". Both were superseded on 2026-11-28 (S230's Gap: *"If we can compute it without exorbitant cost, do that"*; S237's Gap: *"Compute our own (Recommended)"*). **Amended:** each line gains an indented note quoting the later answer and pointing to SAVANT-DATA § BT's own figures; the lines themselves stay, since they record the owner's earlier answer (S104's frozen grader reads them only at its shipping commit).

## Check 1b: Issue triage
triage: since 2026-11-30T16:52:13Z → none (as of 2026-11-30T21:52:27Z)
- No open `enhancement` or `bug` issue changed since; no open bug at all (the open-bug listing without `since` returned none), so no group is possible.
- Calls: done 0, moot 0, keep 0, story 0, ideas 0, group 0. Groups decided: none; proposed: none.

## Check 2: ground truth (next three)
- **S237** (todo, 121.0955). Depends on S233 (done, #712, closed), S104 (done); now S230 (doing). Paths at HEAD: `packages/domain/src/served-season.ts:6` (`servedSeason`), `functions/src/services/player-facts.ts:268` (`factsBatchDue`, null state = due), `:72` (`FACTS_BATCH_GATE_MAX_ROWS_READ`), `:34` (`PLAYER_FACTS_GAMES_PER_RUN` = 5), `packages/domain/src/player-links.ts:136` (`parsePersonIds`), `:114` (`PERSON_ID_MAX`), `:117` (`PLAYER_PROFILES_MAX_IDS`), `functions/src/handlers/cache-control.ts:144` (`PLAYER_DAILY_FIGURES_CACHE_CONTROL`), `packages/domain/src/play-predicates.ts:79` (`isHardHit`), `packages/domain/src/player-facts.ts:22` (`PLAYER_FACTS_EXTRACTOR_VERSION` = 1; S230 raises it to 2), `packages/domain/src/past-finished.ts:72` (`RECENT_GAME_RECHECK_DAYS` = 7), `functions/src/adapters/postgres/schema.ts:173-211` (`player_game_facts`, about 80,000 rows a season, `player_game_facts_season` index), `:243` (`player_facts_games_season_extracted`), `functions/src/services/baseball-copy.ts:152,157` (`NEVER_COPIED_WHY`, `COPY_RULES`), `seed.ts`, `seed.test.ts`, `fixtures/raw/live-823823.json`; `pnpm api:breaking` and `pnpm db:seed` in `package.json`. `servedSeason` has no caller yet in `functions/` (S230/S234/S237 are its first). AC 8 named "S233's section on BT's own percentile rankings"; the section is `## BT's own figures (S233)` (SAVANT-DATA.md:36): **amended**. Turn cap 14: the additions below are one more turn: **amended to 15**.
- **S234** (todo, 121.096). Depends on S233 and S104, done. Paths at HEAD: `catcher-view.ts`, `StrikeZoneChart.tsx`, `bundled.ts:124` (`BUNDLED_TEXT_FIXTURES`), `bundled.test.ts`, `fixtures/savant-fields.json`, `overlay-mlb.ts`, `functions/src/test/recorded-mlb.ts`, `mlb-request-table.ts:37,65` (`REQUEST_METHODS`, `NOT_REQUEST_METHODS`), `user-agent-law.test.ts`, `user-agent.ts:26` (`REFUSAL_STATUSES`), `player-ids.ts:17,47,91,121` (`REGISTER_RETRY_MS`, `dueRegisterFile`, `claimRegisterFile`, `replaceRegisterFile`), `mlb.ts:357` (`withBtUserAgent`), `recorder.test.ts:59` (`FakeMlbStatsClient`), `scoreboard-date.ts:56` (`mlbToday`). Fence (focus 5): every file S230 and S233 change that S234 also touches (`functions/src/adapters/postgres/{schema,repos}.ts`, migrations, `baseball-copy.ts` and its test, the classification manifest, `seed.ts`, `worker.ts`, `docs/v3/SAVANT-DATA.md`) is inside S234's scope files; the hazard is integration, not the fence: S230 adds `0014_pitch_type_results` (its worktree's `migrations/`), and an S234 started now would generate a migration on the same parent: **amended** (a migration-order note). Turn cap 14 holds.
- **S270** (todo, 121.47, design). No dependencies. `shell-scoreboard/amendments/` ends at A19 (A20 is next free); `web/src/components/scoreboard/DayDigest.tsx` exists; every sealed PNG AC 5 lists exists (`scoreboard-mobile.png`, A3's, A4's, A13's, A14's two, A19's, and 6 `digest-playing-pills-*.png`); FEATURES.md:172 holds "(design pending, S270)" for AC 7; A17's `## Ratification` form exists. Figma node 762:22777 was not opened (no Figma session here). Turn cap 7 holds. No amendment.

## Check 2b: adversarial pass
Scope: S237, S234, S270 (the next three) and S230 (rewritten since; findings to the overseer, not edited).

**S237.** Checklist items applied: 2 (state across runs), 3 (partly present data), 6 (ADR-021, ADR-022, ADR-025), 10 (Depends line), 11 (contradictions), 12 (boundaries: the season's turn), 18; the db-reviewer list (queries, indexes, migration safety, version guards, Hyperdrive, growth).
- **Breaks: a barrel-only change never makes a ranking due.** S230 rewrites S233's per-game statement so `extracted_at` moves only when a stored value changes (S230 worktree `repos.ts:1587-1601`, the `changed` CTE built from `FACT_COLUMNS`). S237 AC 1a adds a barrel column but named only "the Postgres adapter": a column added to the table and the upsert but not to `FACT_COLUMNS` leaves it out of the comparison, so after S237's version raise every re-extraction compares equal, `extracted_at` stays, `factsBatchDue` never fires, and barrel % ranks every batter at 0 until some other fact changes. Amended: the column goes through `FACT_COLUMNS` (one list feeds both), with a both-adapter test that a barrel-only change moves `extracted_at`; S237 now depends on S230 (both rewrite that statement and raise the extractor version, and both add a migration).
- **Breaks: which season is ranked was unstated.** AC 3 said "ranks a season". On 2027-04-01, after 2027's first final game is extracted, a cron that kept ranking 2026 never ranks 2027; one that ranked both would read two seasons. Amended: it ranks `servedSeason` over `player_game_facts`' newest season (`max(season)`); the turn is tested (one 2027 ranking at once, with no state row the gate is due, `player-facts.ts:277`; 2026's rows kept).
- **Race:** two runs from one gate reading (a run longer than the cron's minute) both rank, the second possibly from an older snapshot, writing an older watermark. Amended: a compare-and-set first CTE (S230 AC 4's pattern), tested.
- **Partly present data / S230's capped passes (focus 2):** S237 reads `player_game_facts` and S233's state records only, never S230's tables, so a pass left mid-span (`resume_date` set) changes nothing it reads; checked. What S237 does to S230 is the cost: its extractor raise re-extracts about 4,860 games (5 a minute, about 16 h), holding S230's daily pass and today step (S230 AC 2 and AC 4), then moves nearly every `extracted_at`, so S230's pass rewrites the season over its 30-date runs. Amended into AC 5's cost statement.
- **Equal re-extractions (focus 1, the 7-day window):** under S230's contract a re-check inside S212's `RECENT_GAME_RECHECK_DAYS` that stores the same facts leaves `extracted_at`, so the ranking stays idle; added as a test in AC 3.
- **Hyperdrive's 60 s:** AC 5 generated "a full season" with no shape, one season only. S230's database review found the generator's 24 rows a game over 56 players hid a quadratic plan, and that a `WHERE season = …` read let the planner scan both seasons. With only one season generated, a scan of both reads the same rows and passes the 1.5× bound. Amended: a realistic shape (2,430 games of at least 30 rows over about 1,500 players), the year before stored at the same size, CTEs read once (Actual Loops ≤ 1), the time recorded beside Hyperdrive's 60 s limit, and a stop (rule 10) above 20 s on PGlite. The statement is not split over runs: a percentile needs every player's season sums, and it reads S233's about 80,000 rows a season, about a fifth of the 362,250 S230's review measured at 6–27 s.
- **"Which seasons" (focus 3):** AC 6's `seasonsWithRows()` invited `SELECT DISTINCT season`. Amended: the newest season by `SELECT max(season)` on the primary key `(season, person_id, metric)`, never `EXISTS … WHERE season = …` or `DISTINCT` (S230's `repos.ts:1779-1796` reads it so); the route moves to a new season only once its first ranking is written.
- **ADR-021 caching:** a day's `PLAYER_DAILY_FIGURES_CACHE_CONTROL` for rankings that change at most daily: up to a day stale after a ranking, accepted (checked against S230's C1, which faulted a day's cache on rows that change during a game; percentiles don't).
- **Migration safety:** the barrel column `NOT NULL DEFAULT 0` (a constant default, no rewrite of about 160,000 rows); amended into AC 1a.
- Personal data: both new tables `none` (AC 7); no personal field.

**S234.** Checklist items applied: 2, 6, 12 (the off-season, the New York day), 14, 18; the db-reviewer list.
- **Breaks: the off-season test every minute.** `wrangler.jsonc:21` runs the cron every minute; once seven days pass after the last pull in October, every `player-ids` run through to March evaluates "a final regular-season game with an official date after its last pull", which `player_facts_games` has no index for (`schema.ts:243-244`: `(season, extracted_at)` and the partial `claimed_at` only), so each run reads the season's 2,430 records: about 3.5 million rows a day for four months. Amended: the test reads the `(season, extracted_at)` index range from the last pull (a game final after it is extracted after it) and records its check in `tried_at`, so it runs at most hourly; a PGlite test bounds its rows read.
- **"Which seasons" (focus 3):** AC 4's `seasonsWithRows()` now a recursive `max(season)` skip-scan on a primary key leading with `season`, rows read bounded by a test (the read AC 5's "holds no rows for the year before" can use).
- **Fence vs S230/S233 (focus 5):** inside, as check 2 says; the migration-order note covers the shared lists.
- Personal data: the stance tables are `none`; the skip log names an MLB person id and a field, no user data.

**S270.** Checklist items applied: 9 (fence: amendments, VISUAL-DESIGN, FEATURES), 11, 14 (AC 5's list matched by path, not glob), 18 (FEATURES row edited by AC 7 only), 33 (the frames AC 5 names exist). Nothing breaks; no amendment.

**S230 (in flight, not edited: findings for the overseer).** Items applied: 11, 17, 18; the db-reviewer list.
- **Docs made untrue:** S230's worktree leaves `docs/v3/SAVANT-DATA.md:49` saying "A game's `extracted_at` moves only when a write stores its facts rows or removes stored ones", which its change makes untrue (it now moves only when a stored value, row set, season or date changes; an equal re-store leaves it). Ask its worker to rewrite that sentence in the same commit (ADR-025, comments are code).
- **Wording vs the "which seasons" guidance:** AC 3 says "`servedSeason` over `player_game_pitch_type_facts`' seasons" and AC 4's statement 1 "which seasons hold pitch-type facts"; the code reads `max(season)` (`repos.ts:1796`), as the guidance says. Optional: name `max(season)` in AC 4 so the grader and a later reader don't take "which seasons" as `DISTINCT`.
- **Observation, no change asked:** any later extractor version raise (S237's is the next) holds S230's today step for the sweep's length (about 16 h for two seasons), so in season a game day's `before-game` rows are missing until it ends; SAVANT-DATA could say so beside the version raise.

## Check 3: order
- S237 now depends on S230, so S234 becomes the first eligible while S230 is in flight; no priority changed (S237 stays at 121.0955, before S234 at 121.096, once S230 merges). S231 (121.15) waits on S230 and S235 (121.105) on S234, as before.
- Nothing arrived since the last review (no new story, no issue to place).
- Current baseline (rule 17): S233's row (frame note 01, line 42) and its `**Baseline:**` line checked; no other story done since.

## Duplication sweep (ADR-025)
Read the code S233 added since `2f3da4b0` (35 files under `packages/` and `functions/src/`). Searched `HARD_HIT|isHardHit|isPlateAppearance|isStrikeout|isWalk|isHit|totalBases|launchSpeed >= 95` across `packages/domain/src`, `functions/src`, `web/src`: each predicate has one definition (`play-predicates.ts:31-81`), `live.ts:8,129` calls it, and `functions/src/mappers/play-metrics.ts:23` maps MLB's own `isHardHit` flag (upstream data, not a second computation). `pnpm dup:check`: 0 clones over 354 files. None found.

## Personal-data sweep (ADR-028)
Stories S237, S234, S270 and S233's added code: new `console.*` lines in S233's code (`player-facts.ts` warnings, test `console.info`) carry game ids, dates and counts only; S237's and S234's tables are labelled `none` in their ACs (law L3); no outside service holding personal data. None found.

## Verdict: amended
S237 and S234 amended (text records `20261130T215615Z-S237-edit.md`, `20261130T215616Z-S234-edit.md`); `SAVANT-CATALOGUE.md` notes; frame note 00's **Last review**. S230's findings go to the overseer. No owner question.
