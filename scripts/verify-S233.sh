#!/usr/bin/env bash
# Grader for story S233 — BT's own per-player game facts: the shared play predicates, one extraction function, the
# facts stored once per game at one extractor version behind one port, the cron step that picks which games and when
# (final first, the sweep, the claims), its counted cost, the shared batch gate, the route pieces S230, S234 and S237
# share, the laws, copy and seed, and SAVANT-DATA's section. A commit-time proof of this story (S84). Contract: frame
# note 00, "Verify-script contract" (docs/v3/backlog/frame/). No network. No writes outside /tmp. Does its own checking
# (never `pnpm verify`); runs only the story-scoped Vitest tests named below (tagged "S233 AC <n>").

set -uo pipefail
cd "$(dirname "$0")/.."

# shellcheck source=lib/checks.sh
source "$(dirname "$0")/lib/checks.sh"

check 1 "AC 1: packages/domain exports isPlateAppearance, isAtBat, isStrikeout, isWalk, isHit, totalBases, isBattedBall, isHardHit (HARD_HIT_MIN_MPH = 95) and isSwing (in pitch-outcome.ts); batterLine calls them and its private HITS, NOT_AT_BATS and RUNNER_EVENT are gone; tests 'S233 AC 1' pass and batterLine's tests still pass"
check 2 "AC 2: playerGameFacts(snapshot) in packages/domain, reading bat speed with readSavantField, with a named CURVEBALL_CODES; the fixture test (823823 with S103's Savant figures merged) in functions/src and the edge-case tests in packages/domain, 'S233 AC 2', pass"
check 3 "AC 3: a game without Savant's figures adds no tracked swings (test 'S233 AC 3'); playerGameFacts' comment says bat speed covers only live-ingested games"
check 4 "AC 4: one PlayerFactsRepository port; Postgres adapter, one migration (player_game_facts, player_facts_games with its columns, player_facts_sweep), an in-memory double, and one contract test against both; PLAYER_FACTS_EXTRACTOR_VERSION named; tests 'S233 AC 4' pass"
check 5 "AC 5: a cron step in its own scope (kind cron, job player-facts) in worker.ts; FINAL_STATUS_CODES exported from window.ts built from STATUS_KINDS; the named constants (PLAYER_FACTS_LOOKBACK_DAYS = 2, PLAYER_FACTS_GAMES_PER_RUN = 5, PLAYER_FACTS_CLAIM_LEASE_MS, PLAYER_FACTS_RETRY_MS, PLAYER_FACTS_SWEEP_INTERVAL_MS, PLAYER_FACTS_UNKNOWN_TYPE_RETRY_MS); tests 'S233 AC 5' pass"
check 6 "AC 6: PLAYER_FACTS_STATEMENTS_PER_RUN and PLAYER_FACTS_DUE_MAX_ROWS_READ named; the counted-cost tests (idle, k due games, the due statement's plan and rows read at 2,430 and 4,860 games) 'S233 AC 6' pass"
check 7 "AC 7: factsBatchDue in functions/src with FACTS_BATCH_INTERVAL_MS and FACTS_BATCH_GATE_MAX_ROWS_READ; the migration indexes player_facts_games (season, extracted_at) and claimed_at partially; tests 'S233 AC 7' pass"
check 8 "AC 8: servedSeason in packages/domain, parsePersonIds in player-links.ts (called by the profiles route), PLAYER_DAILY_FIGURES_CACHE_CONTROL in cache-control.ts; tests 'S233 AC 8' pass"
check 9 "AC 9: the classification manifest labels both adapters and the three tables; COPY_RULES gives the three tables neverCopied and NEVER_COPIED_WHY names them; seed extracts every seeded game; tests 'S233 AC 9' pass"
check 10 "AC 10: docs/v3/SAVANT-DATA.md has a section on BT's own figures quoting the owner's question and answer, bat speed's coverage, the counts and the Worker CPU statement"
check 11 "AC 11: each named function and constant has exactly one definition in non-test files under packages/ and functions/src/"
check 12 "AC 12: S233's Status is done: its snapshot records done"
check 13 "S233 changed no file outside its fence (plus creating scripts/verify-S233.sh and its own records)"

# The commit S233's own changes start from: `git merge-base origin/stage HEAD` when this grader was written.
BASE=22a5d699651fdb0fcd59a8781aa2f66f4fc6146d

TMP="$(mktemp -d /tmp/verify-S233.XXXXXX)"
trap 'rm -rf "$TMP"' EXIT
MIG=functions/src/adapters/postgres/migrations
DOMAIN=packages/domain/src
PORTS=packages/ports/src

# Each unit's S233 tests run once (every test file under <unit>/src naming "S233 AC", no workerd files, filtered to the
# tests carrying it); run_tagged then reads that run's results.
run_unit() {
	local dir="$1" files out
	out="$TMP/$(tr '/' '_' <<<"$dir")"
	files="$(cd "$dir" && grep -rlF --include='*.test.ts' -- "S233 AC" src 2>/dev/null | grep -v '\.workerd\.test\.ts$')"
	[ -z "$files" ] && return
	# shellcheck disable=SC2086
	(cd "$dir" && pnpm exec vitest run $files -t "S233 AC" --coverage.enabled=false --reporter=json --outputFile="$out.json" >"$out.log" 2>&1) || true
}

# run_tagged <check> <unit dir> <tag> — fails unless that unit's run holds a test named <tag> and every such test passed.
run_tagged() {
	local id="$1" dir="$2" tag="$3" out
	out="$TMP/$(tr '/' '_' <<<"$dir")"
	if [ ! -f "$out.json" ]; then
		bad "$id" "$dir ran no S233 test:"; tail -10 "$out.log" 2>/dev/null | sed 's/^/        /'
		return
	fi
	node -e '
		const r = require(process.argv[1]);
		const tag = process.argv[2];
		const tests = r.testResults.flatMap((f) => f.assertionResults).filter((t) => (t.ancestorTitles.join(" ") + " " + t.title).includes(tag));
		const failed = tests.filter((t) => t.status !== "passed");
		if (tests.length === 0) { console.log("no test names \"" + tag + "\""); process.exit(1); }
		if (failed.length) { console.log(failed.map((t) => t.title + ": " + t.status).join("; ")); process.exit(1); }
	' "$out.json" "$tag" >"$TMP/tag.log" 2>&1 || bad "$id" "$dir '$tag': $(cat "$TMP/tag.log")"
}

run_unit packages/domain &
run_unit functions &
wait

# defs <name> — the non-test definitions of <name> under packages/ and functions/src/.
defs() {
	grep -rnE "(const|function) $1\b" packages functions/src --include='*.ts' --include='*.tsx' 2>/dev/null \
		| grep -vE '\.test\.tsx?:|/node_modules/|/dist/|/coverage/'
}

# --- Check 1: AC 1: one reading of each play ---
for f in isPlateAppearance isAtBat isStrikeout isWalk isHit totalBases isBattedBall isHardHit; do
	grep -rqE "export function $f\(" "$DOMAIN" || bad 1 "packages/domain exports no $f"
done
grep -qE 'export function isSwing\(' "$DOMAIN/pitch-outcome.ts" || bad 1 "isSwing is not in pitch-outcome.ts"
grep -rqE 'export const HARD_HIT_MIN_MPH = 95;' "$DOMAIN" || bad 1 "no HARD_HIT_MIN_MPH = 95"
grep -qE '\b(HITS|NOT_AT_BATS|RUNNER_EVENT)\b' "$DOMAIN/live.ts" && bad 1 "live.ts still holds HITS, NOT_AT_BATS or RUNNER_EVENT"
bl="$(awk '/export function batterLine\(/,/^}/' "$DOMAIN/live.ts")"
for f in isPlateAppearance isAtBat isHit; do grep -qE "\b$f\b" <<<"$bl" || bad 1 "batterLine does not call $f"; done
(cd packages/domain && pnpm exec vitest run src/live.test.ts --coverage.enabled=false >"$TMP/live.log" 2>&1) || { bad 1 "live.test.ts (batterLine) fails:"; tail -8 "$TMP/live.log" | sed 's/^/        /'; }
run_tagged 1 packages/domain "S233 AC 1"

# --- Check 2: AC 2: one function per game ---
FACTS="$(grep -rlE 'export function playerGameFacts\(' "$DOMAIN" 2>/dev/null | head -1)"
if [ -z "$FACTS" ]; then
	bad 2 "packages/domain exports no playerGameFacts"
else
	grep -qE 'readSavantField\(' "$FACTS" || bad 2 "$FACTS does not read bat speed with readSavantField"
	grep -qE 'export const CURVEBALL_CODES\b' "$FACTS" || bad 2 "$FACTS names no CURVEBALL_CODES"
	for f in isPlateAppearance isStrikeout isWalk isBattedBall isHardHit isSwing isSwingingStrike; do
		grep -qE "\b$f\(" "$FACTS" || bad 2 "$FACTS does not count through $f"
	done
fi
grep -rqlE 'S233 AC 2' functions/src --include='*.test.ts' && grep -rlE 'S233 AC 2' functions/src --include='*.test.ts' | xargs grep -lE 'savant-gf-823823' | xargs grep -lqE 'mergeSavantPitches' \
	|| bad 2 "no functions/src test 'S233 AC 2' reads savant-gf-823823 and merges it with mergeSavantPitches"
run_tagged 2 packages/domain "S233 AC 2"
run_tagged 2 functions "S233 AC 2"

# --- Check 3: bat speed only where Savant was pulled ---
[ -n "$FACTS" ] && { grep -qiE 'live[- ]ingest' "$FACTS" || bad 3 "playerGameFacts' comment does not say bat speed covers only live-ingested games"; }
run_tagged 3 packages/domain "S233 AC 3"

# --- Check 4: stored once per game, at one extractor version ---
grep -qE 'export interface PlayerFactsRepository\b' "$PORTS"/*.ts 2>/dev/null || bad 4 "packages/ports has no PlayerFactsRepository"
grep -rqE 'class PostgresPlayerFactsRepository' functions/src/adapters/postgres/ || bad 4 "no PostgresPlayerFactsRepository"
grep -rqE 'class InMemoryPlayerFactsRepository' functions/src/adapters/memory/ || bad 4 "no InMemoryPlayerFactsRepository"
grep -rqE 'export const PLAYER_FACTS_EXTRACTOR_VERSION\b' "$DOMAIN" functions/src --include='*.ts' || bad 4 "no PLAYER_FACTS_EXTRACTOR_VERSION"
new_migs="$(story_own_diff S233 "$BASE" --name-only --diff-filter=A -- "$MIG"/*.sql; git ls-files --others --exclude-standard -- "$MIG"/*.sql)"
new_migs="$(sort -u <<<"$new_migs" | grep -v '^$')"
[ "$(grep -c . <<<"$new_migs")" = "1" ] || bad 4 "S233 adds $(grep -c . <<<"$new_migs") migrations (want one): $(tr '\n' ' ' <<<"$new_migs")"
m="$(cat $new_migs 2>/dev/null)"
for t in player_game_facts player_facts_games player_facts_sweep; do
	grep -qE "CREATE TABLE \"$t\"" <<<"$m" || bad 4 "the migration does not create $t"
done
pfg="$(awk '/CREATE TABLE "player_facts_games"/,/\);/' <<<"$m")"
for col in game_pk season official_date game_type home_team_id away_team_id status_code extracted_version extractor_version extracted_at claimed_at tried_at; do
	grep -qF "\"$col\"" <<<"$pfg" || bad 4 "player_facts_games lacks $col"
done
sw="$(awk '/CREATE TABLE "player_facts_sweep"/,/\);/' <<<"$m")"
for col in sweep_date pass_extractor_version passes_finished pass_started_at rest_until; do
	grep -qF "\"$col\"" <<<"$sw" || bad 4 "player_facts_sweep lacks $col"
done
grep -rqlE 'S233 AC 4' functions/src/adapters/repository-contract.ts 2>/dev/null || bad 4 "the shared repository contract has no 'S233 AC 4' case"
run_tagged 4 functions "S233 AC 4"

# --- Check 5: which games, and when ---
grep -qE 'job: "player-facts"' functions/src/worker.ts || bad 5 "worker.ts runs no cron scope with job \"player-facts\""
grep -qE 'export const FINAL_STATUS_CODES\b' "$DOMAIN/window.ts" || bad 5 "window.ts exports no FINAL_STATUS_CODES"
grep -qE 'FINAL_STATUS_CODES[^=]*=[^;]*STATUS_KINDS' "$DOMAIN/window.ts" || bad 5 "FINAL_STATUS_CODES is not built from STATUS_KINDS"
for c in PLAYER_FACTS_LOOKBACK_DAYS PLAYER_FACTS_GAMES_PER_RUN PLAYER_FACTS_CLAIM_LEASE_MS PLAYER_FACTS_RETRY_MS PLAYER_FACTS_SWEEP_INTERVAL_MS PLAYER_FACTS_UNKNOWN_TYPE_RETRY_MS; do
	defs "$c" | grep -qE "export const $c\b" || bad 5 "no named constant $c"
done
defs PLAYER_FACTS_LOOKBACK_DAYS | grep -qE '= 2;' || bad 5 "PLAYER_FACTS_LOOKBACK_DAYS is not 2"
defs PLAYER_FACTS_GAMES_PER_RUN | grep -qE '= 5;' || bad 5 "PLAYER_FACTS_GAMES_PER_RUN is not 5"
defs PLAYER_FACTS_CLAIM_LEASE_MS | grep -qE '= GAME_RECHECK_CLAIM_LEASE_MS;' || bad 5 "PLAYER_FACTS_CLAIM_LEASE_MS is not GAME_RECHECK_CLAIM_LEASE_MS"
# The rests AC 5 names (an hour, a week, a day), pinned with the units they are written in (S233 review, R-t4).
PF=functions/src/services/player-facts.ts
grep -qE '^const MINUTE_MS = 60 \* 1000;' "$PF" && grep -qE '^const HOUR_MS = 60 \* MINUTE_MS;' "$PF" && grep -qE '^const DAY_MS = 24 \* HOUR_MS;' "$PF" || bad 5 "$PF does not define MINUTE_MS, HOUR_MS and DAY_MS as a minute, an hour and a day"
defs PLAYER_FACTS_RETRY_MS | grep -qE '= HOUR_MS;' || bad 5 "PLAYER_FACTS_RETRY_MS is not an hour"
defs PLAYER_FACTS_SWEEP_INTERVAL_MS | grep -qE '= 7 \* DAY_MS;' || bad 5 "PLAYER_FACTS_SWEEP_INTERVAL_MS is not a week"
defs PLAYER_FACTS_UNKNOWN_TYPE_RETRY_MS | grep -qE '= DAY_MS;' || bad 5 "PLAYER_FACTS_UNKNOWN_TYPE_RETRY_MS is not a day"
run_tagged 5 functions "S233 AC 5"

# --- Check 6: cost, counted ---
for c in PLAYER_FACTS_STATEMENTS_PER_RUN PLAYER_FACTS_DUE_MAX_ROWS_READ; do
	defs "$c" | grep -qE "export const $c\b" || bad 6 "no named constant $c"
done
run_tagged 6 functions "S233 AC 6"

# --- Check 7: the batch gate, shared ---
grep -rqE 'export (async )?function factsBatchDue\(' functions/src --include='*.ts' || bad 7 "functions/src has no factsBatchDue"
for c in FACTS_BATCH_INTERVAL_MS FACTS_BATCH_GATE_MAX_ROWS_READ; do
	defs "$c" | grep -qE "export const $c\b" || bad 7 "no named constant $c"
done
defs FACTS_BATCH_INTERVAL_MS | grep -qE '= DAY_MS;' || bad 7 "FACTS_BATCH_INTERVAL_MS is not a day"
grep -qE 'CREATE INDEX "[a-z_]+" ON "player_facts_games" USING btree \("season"[^)]*"extracted_at"' <<<"$m" || bad 7 "the migration has no index on player_facts_games (season, extracted_at)"
grep -qE 'CREATE INDEX "[a-z_]+" ON "player_facts_games" USING btree \("claimed_at"[^)]*\) WHERE .*claimed_at.* IS NOT NULL' <<<"$m" || bad 7 "the migration has no partial index on player_facts_games (claimed_at) WHERE claimed_at IS NOT NULL"
run_tagged 7 functions "S233 AC 7"

# --- Check 8: shared by the routes after it ---
grep -rqE 'export function servedSeason\(' "$DOMAIN" || bad 8 "packages/domain has no servedSeason"
grep -qE 'export function parsePersonIds\(' "$DOMAIN/player-links.ts" || bad 8 "player-links.ts has no parsePersonIds"
route="$(awk '/route: "GET \/api\/v1\/players\/profiles"/,/^\t\},/' functions/src/handlers/api.ts)"
grep -qE 'parsePersonIds\(' <<<"$route" || bad 8 "the profiles route does not call parsePersonIds"
CC=functions/src/handlers/cache-control.ts
grep -qE 'export const PLAYER_DAILY_FIGURES_CACHE_CONTROL = PLAYER_PROFILES_CACHE_CONTROL;' "$CC" || bad 8 "$CC does not define PLAYER_DAILY_FIGURES_CACHE_CONTROL as PLAYER_PROFILES_CACHE_CONTROL"
run_tagged 8 packages/domain "S233 AC 8"
run_tagged 8 functions "S233 AC 8"

# --- Check 9: laws, copy and seed ---
CLS=functions/src/services/data-classification.ts
for k in InMemoryPlayerFactsRepository PostgresPlayerFactsRepository player_game_facts player_facts_games player_facts_sweep; do
	grep -qE "^\s*$k: \{" "$CLS" || bad 9 "$CLS does not label $k"
	awk -v k="$k" '$0 ~ "^[[:space:]]*" k ": [{]" {f=1} f && /kind:/ {print; exit}' "$CLS" | grep -qF 'kind: "none"' || bad 9 "$CLS does not label $k kind \"none\""
done
COPY=functions/src/services/baseball-copy.ts
for t in player_game_facts player_facts_games player_facts_sweep; do
	grep -qE "^\s*$t: \"neverCopied\"," "$COPY" || bad 9 "COPY_RULES does not give $t neverCopied"
	awk '/export const NEVER_COPIED_WHY/,/;$/' "$COPY" | grep -qF "$t" || bad 9 "NEVER_COPIED_WHY does not name $t"
	grep -qF "$t" functions/src/services/baseball-copy.test.ts || bad 9 "baseball-copy.test.ts does not list $t"
done
grep -qE 'playerFacts|extractPlayerFacts|PlayerFacts' functions/src/services/seed.ts || bad 9 "seed.ts does not extract the seeded games"
run_tagged 9 functions "S233 AC 9"

# --- Check 10: SAVANT-DATA ---
SD=docs/v3/SAVANT-DATA.md
sec="$(awk '/^## .*BT.s own figures/{f=1; print; next} /^## /{f=0} f' "$SD")"
if [ -z "$sec" ]; then
	bad 10 "$SD has no '## … BT's own figures' section"
else
	grep -qF 'Compute our own (Recommended)' <<<"$sec" || bad 10 "the section does not quote the owner's answer"
	grep -qF 'Which should stand?' <<<"$sec" || bad 10 "the section does not quote the owner's question"
	grep -qiE 'live[- ]ingest' <<<"$sec" || bad 10 "the section does not say bat speed covers only live-ingested games"
	grep -qE 'PLAYER_FACTS_DUE_MAX_ROWS_READ' <<<"$sec" && grep -qE 'FACTS_BATCH_GATE_MAX_ROWS_READ' <<<"$sec" || bad 10 "the section does not give AC 6's and AC 7's counts"
	grep -qiE 'CPU' <<<"$sec" && grep -qiE 'Cron Trigger' <<<"$sec" && grep -qE 'waitUntil' <<<"$sec" || bad 10 "the section has no Worker CPU statement against the Cron Trigger limit and the shared waitUntil budget"
	grep -qE 'read 20[0-9]{2}-[0-9]{2}-[0-9]{2}|20[0-9]{2}-[0-9]{2}-[0-9]{2}.{0,20}read' <<<"$sec" || bad 10 "the CPU limit is not cited with the date it was read"
fi

# --- Check 11: defined once ---
for n in playerGameFacts HARD_HIT_MIN_MPH PLAYER_FACTS_EXTRACTOR_VERSION CURVEBALL_CODES FINAL_STATUS_CODES isSwing isPlateAppearance isAtBat isStrikeout isWalk isHit totalBases isBattedBall isHardHit factsBatchDue servedSeason parsePersonIds PLAYER_DAILY_FIGURES_CACHE_CONTROL; do
	c="$(defs "$n" | grep -c .)"
	[ "$c" = "1" ] || bad 11 "$n has $c definitions (want 1)"
done

# --- Check 12: Status done ---
[ "$(story_snapshot_status S233)" = "done" ] || bad 12 "S233's snapshot does not record Status done"

# --- Check 13: fence ---
fence='^(packages/domain/|packages/ports/|functions/src/|functions/vitest\.config\.ts$|docs/v3/SAVANT-DATA\.md$|docs/v3/backlog/|docs/v3/audit/|changelog\.d/S233\.md$|scripts/verify-S233\.sh$)'
while IFS= read -r f; do
	[ -z "$f" ] && continue
	grep -qE "$fence" <<<"$f" || bad 13 "outside the fence: $f"
done < <(story_own_changed_files S233 "$BASE" .)
own_added="$(story_own_diff S233 "$BASE" --name-status --diff-filter=A -- scripts/verify-S233.sh)"
[ -n "$own_added" ] || [ -n "$(git ls-files --others --exclude-standard -- scripts/verify-S233.sh)" ] || bad 13 "scripts/verify-S233.sh was not created by S233"

report "verify-S233"
exit $?
