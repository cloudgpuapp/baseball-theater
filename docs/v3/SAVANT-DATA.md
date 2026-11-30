# Baseball Savant data

Baseball Savant (`baseballsavant.mlb.com`) feeds the owner found, what each holds, and where BT stands on it. Three kinds:

- **Game data** BT ingests through stories under FEATURES' _More MLB game data_: the per-pitch game feed (**S103**) and ballpark field drawings (**S105**). Pitcher season averages, once **S104**'s, are now one row of S104's [player data catalogue](./SAVANT-CATALOGUE.md); the owner's answer (2026-11-28) chose that row's results by pitch type (`pitch-arsenal-stats`); these averages are not among the sets it names.
- **Player-season data**, recorded here for future ideas only (owner, 2026-10-30: _"Just record the example URLS for the seasonal data and describe what they contain in a document we can use for future ideas."_). No feature uses it and no story ingests it. A feature that wants it starts in FEATURES, in the owner's words.
- **BT's own figures** (**S233**), computed from the games BT stores rather than fetched from Savant: per-player facts each final game adds, from which S237 will rank players and S230 will keep results by pitch type (below).

None of these are documented APIs. They are the endpoints Savant's own pages call; they can change or vanish without notice. Every sample below was fetched on 2026-10-30, after the 2026 season.

## Terms of use

The terms of use (Savant's and MLB's) must be checked before any live call to Savant ships (owner, 2026-10-30, _"Sure"_). Covered: the data, the field drawings and query-engine use. **S103** AC 7 does the check and records the result here, quoting the terms with links and the date read.

Checked 2026-11-27 by S103 (AC 7). No Savant terms of its own were found: its pages' footer links MLB's [Terms of Use](https://www.mlb.com/official-information/terms-of-use) ("LAST UPDATED: MARCH 11, 2025"), which cover every "MLB Digital Property", defined as including "all materials contained in this Website and/or otherwise accessible via other MLB-controlled products or services or MLB-operated interactive media locations"; `baseballsavant.mlb.com` appears to be one. Read on 2026-11-27:

- **Reading these feeds.** The Terms say "You must not use the MLB Digital Properties … to: … (xi) use automated scripts to collect information from or otherwise interact with the MLB Digital Properties" ([Terms of Use](https://www.mlb.com/official-information/terms-of-use), §1). Ingest polling `gf?game_pk=` during a game, and a recording run, appear to be automated scripts collecting information. Savant's [robots.txt](https://baseballsavant.mlb.com/robots.txt) (`User-agent: *`, an empty `Disallow:`) asks crawlers to avoid nothing, but robots.txt grants no licence.
- **Serving their data.** "Except for downloading one copy of the MLB Digital Properties on any single device for your personal, non-commercial home use, you must not reproduce, prepare derivative works based upon, distribute, perform or display the MLB Digital Properties without first obtaining the written permission of MLB or otherwise as expressly set forth in the terms and conditions of the MLB Digital Properties" ([Terms of Use](https://www.mlb.com/official-information/terms-of-use), §1). The sentence allows an exception "expressly set forth" in other terms; which terms those are, and whether any covers BT's uses, is unknown. MLB's Stats API answers carry the same rule in their `copyright` field, pointing at [copyright.txt](http://gdx.mlb.com/components/copyright.txt): "Only individual, non-commercial, non-bulk use of the Materials is permitted and any other use of the Materials is prohibited without prior written authorization from MLBAM." Serving Savant's per-pitch fields to fans (S103), and any player data set the owner chooses from S104's [catalogue](./SAVANT-CATALOGUE.md), appears to be distributing and displaying them.
- **Serving the field drawings.** The same §1 sentence appears to cover them: the SVGs under `site-core/images/fields/` appear to be MLB-made artwork on an MLB Digital Property, so S105's plan to serve them appears to be reproducing and displaying it, which would need MLB's written permission (or an exception, as above).
- **Query-engine use.** `statcast_search/csv` would be reached by the same automated scripts (xi), and its answers appear to be covered by the same §1 sentence. No story calls it.

**Result:** read as written, the Terms forbid what S103–S105 planned when this was read (automated reads of Savant, and serving its data and drawings) without MLB's written permission or an exception expressly set forth in the terms of the MLB Digital Properties (none identified). BT already reads MLB's Stats API and mlb.com feeds under the same Terms. Whether BT goes ahead was the owner's decision (S103 AC 7, rule 10). S103 parked on it, and the owner answered on 2026-11-27, asked whether BT should still ingest Savant's game feed, pitcher averages and field drawings: _"go ahead with the MLB Savant stories"_ (the option "Go ahead, as BT does with MLB's own feeds"). So S103 and S105 go ahead under the same exposure BT already carries for MLB's own feeds, and a live Savant call may ship. S104 was re-scoped the same day from ingesting pitcher season averages to research: its [catalogue](./SAVANT-CATALOGUE.md) of Savant's player data, which fetches nothing by code; a set it lists is ingested only by a later story the owner chooses there, resting on this answer or a new one.

**How BT asks, and what it does when refused** (2026-11-28, **S254**). A legal research note the owner read on 2026-11-28 (research, not legal advice) advised, for reading pages and APIs open to anyone as these are, that BT keep its cadence, identify itself honestly and never evade a block; the owner: _"I want to do all your suggestions except redrawing the fields (which I'll do but not yet)."_ So every request BT's server and scripts make to MLB's hosts (the Stats API, mlb.com, MLB's search and GraphQL hosts, the play-metrics host) and to Baseball Savant says `User-Agent: BaseballTheater (+https://baseball.theater/about)` (`BT_USER_AGENT`, set only by `withBtUserAgent` in `functions/src/adapters/http/user-agent.ts`), and BT keeps ADR-002's cadence, one reader per game, not one per fan. On a block or a letter from MLB, BT changes nothing to get around it: not its identity, not its address, not its route (another host, path or relay). A 401, 403 or 451 is answered as it is, never retried or rerouted (`PoliteFetch` retries only a 429, a 5xx or a dropped connection), and logged as one structured line, `event: "upstream-refused"` with the host, the status and the path; BT keeps its normal cadence after one, with no back-off (whether to pause a refused host is the owner's to decide). The agent who sees an `upstream-refused` line or the letter stops and asks the owner what to do. The line is logged at most once per host for each `withBtUserAgent` instance, and instances are made in two places: each `HttpMlbStatsClient`, in its constructor (the Worker builds one for each isolate's app, `workerApp` in `functions/src/worker-app.ts`, which that isolate's requests, cron runs and objects share; the backfill, `seed-refresh`, `capture-replay` and `record-fixtures` scripts one per run), and each recorder call (`recordEndpoints`, so each `recordRaw` and `recordStandingsDay`, and each `recordSearch`). So a refused host is logged once per Worker isolate, script run or recording call, not once per request. Hosts that are not MLB's (the Chadwick register on GitHub, Cloudflare's purge API, the identity provider) are not covered. A fan's browser fetching a clip from MLB's CDN sends the browser's own User-Agent.

## Game data (ingested by stories)

| Feed | Example | What it holds | Story |
| ---- | ------- | ------------- | ----- |
| Game feed | `https://baseballsavant.mlb.com/gf?game_pk=823823` | Every pitch of a game keyed by the live feed's `playId`. Most of it repeats MLB's live feed; BT keeps only what MLB's feeds lack (xBA, barrels, spray position, home-run ballpark count, bat speed, swords, Savant's in-zone call, times through the order, the challenged pitch, the front-of-plate location) | S103 |
| Pitcher yearly averages | `https://baseballsavant.mlb.com/gamefeed/pitcher-yearly-averages?pitchers=[668909,681870,…]` | Each listed pitcher's season averages per pitch type: usage, average and range of speed, spin, horizontal / vertical / induced break, spin axis and release point (397 fields a pitcher). Any number of pitchers in one call. Savant's game page uses it to set each pitch beside the pitcher's norm. The owner's sample listed 19 pitchers and returned 3 rows. | Not ingested: a row of [SAVANT-CATALOGUE](./SAVANT-CATALOGUE.md) (S104); the owner's answer (2026-11-28) chose that row's results by pitch type (`pitch-arsenal-stats`); these averages are not among the sets it names |
| Field drawing | `https://baseballsavant.mlb.com/site-core/images/fields/3313.svg` | A 250×250 SVG outline of a ballpark. The number is MLB's venue id: 3313 is Yankee Stadium, 4169 (loanDepot park, `gameData.venue.id` of 823823) returns that park. MLB-made artwork | S105 |
| Date schedule | `https://baseballsavant.mlb.com/schedule?date=2026-10-15` | Every game on a date with its win probability after each at-bat (`wpa[].wpaValues`). The values match MLB's play metrics (S93) at-bat for at-bat (85 of 85 on 823823) | Not ingested: S93's play metrics already give the same values |
| Date scoreboard | `https://baseballsavant.mlb.com/scoreboard-data?date=2026-10-15` | The same win probabilities per game (`stats.wpa.gameWpa`), the top players by win probability added, and for the current play a **leverage index** and a **drama index**, which no MLB feed BT reads carries | Not ingested; a future idea (below) |

## BT's own figures (S233)

BT will compute its player rankings (S237) from facts it stores, and won't fetch Savant's. The owner was asked on 2026-11-28, _"The legal report says to compute percentile rankings ourselves (a sort over facts BT stores), but you chose S233 as 'fetched, not computed' from Savant. Which should stand?"_, and answered _"Compute our own (Recommended)"_, the option reading _"Rewrite S233 so BT ranks qualified players itself from stored facts and labels the values as BT's. Numbers can differ slightly from Savant's."_ On cost the owner added: _"For the computation ones though, I want to focus on performance of the computation. I don't want to end up spending a ton on compute"_.

**What S233 extracts.** Once a game is final, the cron's `player-facts` job extracts it once into `player_game_facts` (`playerGameFacts` in `packages/domain/src/player-facts.ts`): a row per player and role (batter, pitcher) holding counts and sums only, never a model's output: plate appearances, strikeouts, walks, batted balls with their launch-speed sum and maximum, hard-hit balls (95 mph and up, `HARD_HIT_MIN_MPH`), pitches, swings, whiffs, pitches with a zone, pitches out of the zone (MLB's zones 11–14) and chases, tracked swings with their bat-speed sum, four-seam fastballs with their speed and spin sums, curveballs (`CURVEBALL_CODES`: `CU`, `KC`, `CS`) with their spin sum, and pitches with an extension and their extension sum. Every plate-appearance, swing and batted-ball count goes through the shared play predicates (`play-predicates.ts`, `isSwing`), which the live batter line uses too. Savant's modelled values (xwOBA, xBA and the rest) are not extracted, nor are barrels (the stored `isBarrel` is Savant's own classification). A game is extracted again only when its stored version changes or `PLAYER_FACTS_EXTRACTOR_VERSION` rises. A suspended game finished on a later date keeps its official date, so once that date is past the recent dates the sweep's next pass extracts it, within about a week.

**Bat speed covers only live-ingested games.** It is Savant's `batSpeed` (S103), which reaches a game only through the live ingest's pulls; S122's backfill never pulls Savant. A game without Savant's figures adds no tracked swings, never a swing at zero.

**Counted cost** (`functions/src/services/player-facts.test.ts`, on PGlite):

- An idle run is 1 statement and reads 0 documents.
- A run with _k_ due games reads _k_ ≤ `PLAYER_FACTS_GAMES_PER_RUN` (5) documents in at most `PLAYER_FACTS_STATEMENTS_PER_RUN` = 11 statements: the due-and-claim statement, then one read and one replace a game (a failed read's failure record takes the replace's place). A replace the database refuses is logged and its game rested by one more statement only while that fits in the 11; a game that no longer fits stays claimed: a recent game is taken again after its lease, and one from the sweep's date, like a failed one, on the sweep's next pass (five refused recent writes: three rested in 10 statements, the other two by the next run after their lease). Five fixture games parsed about 1.2 MB.
- The due statement with nothing due reads 161 rows at both 2,430 games over 180 dates and 4,860 over 360 (through `games_official_date`), under `PLAYER_FACTS_DUE_MAX_ROWS_READ` = 3 × 20 × (`PLAYER_FACTS_LOOKBACK_DAYS` + 2) + 1 = 241.
- The batch gate (`factsBatchDue`, which S230's daily pass and S237's ranking share) reads 3 rows at both sizes, through `player_facts_games (season, extracted_at)` and the partial `claimed_at` index, under `FACTS_BATCH_GATE_MAX_ROWS_READ` = 3 + 5 × 5 = 28. A game's `extracted_at` moves only when a write stores its facts rows or removes stored ones, so a record written without facts (a spring game, an unknown type's daily retry) never makes a batch due.

**Worker CPU.** A run's Worker CPU is the parse and extraction of its _k_ documents plus its round trips' small results: one stored game of about 476 KB (823823 with its Savant figures) took 3.2 ms to parse and 0.3 ms to extract on a development machine, so a full run of 5 games is about 18 ms there, and a few times that on a Worker at most. Cloudflare's documented CPU limit for a Cron Trigger on Workers Paid is "5 min (default: 30 seconds) for intervals under 1 hour" (read 2026-11-30, `developers.cloudflare.com/workers/platform/limits/`). Every cron job shares one `scheduled` invocation's budget (each in its own `ctx.waitUntil` in `functions/src/worker.ts`), so this step takes well under 1% of the default 30 seconds. The database's own work is apart from it: one statement over keyed rows of four dates when idle, and up to five keyed reads and five one-statement replaces of about 30–35 rows each (823823 holds 32; 80,000 rows a season over 2,430 games is about 33) when games are due. The step runs in its own `inDatabaseScope`, one more database socket a tick beside the other cron jobs'. A Worker holds at most six connections open at once, sockets and outgoing requests alike, and queues the rest (`functions/src/services/ingest.ts`, B577), so the step may wait its turn behind them but doesn't fail.

## Player-season data (future ideas)

All about a player over a season, not a game. BT has no place that shows a player yet (no player card, no comparison view). Ideas raised on 2026-10-30, none chosen: a player card opened from Live, Plays or Box; matchup context in Live (the batter's zones against the pitcher's locations); season context on a play ("his hardest-hit ball this year", "a top-5% sprint"). It changes at most once a day.

S104 catalogues these seven with every other player data set Savant publishes, batters and pitchers alike, in [SAVANT-CATALOGUE](./SAVANT-CATALOGUE.md), and asks the owner which to ingest; the owner's answer (2026-11-28) is recorded at the end of its Owner question section.

### Leverage and drama index

`https://baseballsavant.mlb.com/scoreboard-data?date=2026-10-15`

Game data rather than player data, kept here as a future idea (owner, 2026-10-30, asked whether to ingest Savant's date feeds: _"Skip but note it in the future ideas document"_). For each game's current play, `games[].currentPlay` carries `leverageIndex` (how much the play's outcome can swing the game; 3.91 at one point in the sample) and `dramaIndex` (Savant's own measure; 164 in the sample). `stats.wpa.topWpaPlayers` lists the game's players by win probability added. One call covers every game on a date. Their win probabilities repeat S93's play metrics, so only these fields are new.

### Comparison tool

`https://baseballsavant.mlb.com/comparison-tool/services/661388-2026-batter,691718-2026-batter`

Returns `{ playerData: [...] }`, one row for each `<playerId>-<season>-<batter|pitcher>` in the comma-separated path, 347 fields a row. Mostly percentile ranks against the league: run value by pitch type, velocity, usage, spin, whiff rate, break and extension per pitch type; swing / take, fielding and baserunning run values. One player works. So do any number of players, batters and pitchers mixed, although Savant's own page won't let a batter and a pitcher be chosen together (owner, 2026-10-30).

### Histogram

`https://baseballsavant.mlb.com/player-services/histogram?playerId=682987&pos=8&fieldType=api_h_launch_speed&hand=&size=5&season=&event=pitch_percent&pitchType=`
`https://baseballsavant.mlb.com/player-services/histogram?playerId=682987&pos=8&fieldType=api_h_launch_angle&hand=L&size=2&season=2026&event=swings&pitchType=FF`

A player's distribution of one measure (`fieldType`: exit velocity, launch angle, …) in buckets of `size`. Filters: position, pitcher / batter hand, season, event (`pitch_percent`, `swings`, …) and pitch type. Each bucket carries the pitch count and about 30 stats: exit velocity, launch angle, BA, xBA, wOBA, xwOBA, hard-hit %, run expectancy and more. The owner: _"returns histogram groupings for the requested filters, of which there are many"_. The sample returned 16 buckets.

### Rolling average

`https://baseballsavant.mlb.com/player-services/roll?playerId=682987&playerType=8&count=50&type=xba_roll&year=`

A player's rolling average over a `count`-event window (`type`: `xba_roll` here), one point per event with its game date. The sample returned 259 points, a season trend line. The owner: _"a rolling average with its own filters"_.

### Hot and cold zones

`https://baseballsavant.mlb.com/player-services/zones?playerIds=682987&playerType=batting&season=2026&hand=R`

The 13 zones of MLB's strike-zone grid, each with pitches seen, swing and whiff rates, hard-hit %, barrels, run value and hits, for a batter or pitcher, filtered by the other side's hand and the season. The owner: _"hot and cold zones"_.

### Running splits

`https://baseballsavant.mlb.com/player-services/running-splits?playerId=682987`

Seconds from contact to each distance up the line (`seconds_since_hit_000` … `_090`) with percentile ranks. It returned all 546 qualified runners whatever `playerId` was asked for, so it's a league-wide table. The owner: _"running splits as compared to other players"_.

### Statcast search (CSV)

`https://baseballsavant.mlb.com/statcast_search/csv?all=true&hfGT=R%7C&hfSea=2026%7C&player_type=pitcher&group_by=name&sort_col=pitches&sort_order=desc&minors=false&wbc=false`
`https://baseballsavant.mlb.com/statcast_search/csv?all=true&csv=all&hfGT=R|&hfNewZones=1|&hfC=12|30|&hfSea=2026|&player_type=pitcher&hfOuts=1|&group_by=name&sort_col=pitches&sort_order=desc&minors=false&wbc=false`

Savant's query engine as CSV. The first sample returned 868 pitchers, one row each (grouped by name), with about 60 columns: pitches, BA, ISO, wOBA, xwOBA, xBA, exit velocity, launch angle, spin rate, velocity, bat speed, swing length, fielders' starting distances and more. It answers questions, so it's a call to make when a view asks one, not a feed to copy. The owner listed 26 filters (each a `|`-separated list): `hfPT` pitch type, `hfAB` at-bat result, `hfGT` game type, `hfPR` pitch result, `hfZ` zone, `hfStadium`, `hfBBL` batted-ball location, `hfNewZones`, `hfPull`, `hfC` count, `hfSea` season, `hfSit` situation, `hfOuts`, `hfSA`, `hfEventOuts`, `hfEventRuns`, `hfABSFlag` ABS challenge, `hfMo` month, `hfTeam`, `hfOpponent`, `hfRO` runners on, `hfInfield` / `hfOutfield` alignment, `hfInn` inning, `hfBBT` batted-ball type, `hfFlag`.
