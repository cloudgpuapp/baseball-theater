#!/usr/bin/env bash
# Grader for story S230 — results by pitch type, computed by BT: one domain function per game and pitch type with its
# crediting and count rules, the sibling table written in S233's per-game statement (extractor version raised), the
# current season's totals stored with each game before its date, an earlier season's full totals, the cron step and its
# statements, their counted cost against the estimate, the route labelled as BT's, laws, copy and seed, and
# SAVANT-DATA's section. A commit-time proof of this story (S84). Contract: frame note 00, "Verify-script contract"
# (docs/v3/backlog/frame/). No network. No writes outside /tmp. Does its own checking (never `pnpm verify`); runs only the
# story-scoped Vitest tests named below (tagged "S230 AC <n>").

set -uo pipefail
cd "$(dirname "$0")/.."

# shellcheck source=lib/checks.sh
source "$(dirname "$0")/lib/checks.sh"

check 1 "AC 1: packages/domain exports playerGamePitchTypeFacts(snapshot) and PITCH_TYPE_NONE = \"none\", counting through S233's predicates; the fixture test (823823 hand-counted for three players, at-bat 2 credited to PITCH_TYPE_NONE) in functions/src, the edge-case tests in packages/domain and the consistency test against playerGameFacts, 'S230 AC 1', pass"
check 2 "AC 2: player_game_pitch_type_facts created by one migration and written inside replaceGameFacts' one statement on both adapters; PLAYER_FACTS_EXTRACTOR_VERSION raised to 2; tests 'S230 AC 2' (the contract run on InMemoryPlayerFactsRepository and PostgresPlayerFactsRepository, the re-extraction after the raise, the gate waiting) pass"
check 3 "AC 3: game_pitch_type_totals (season, game_pk, official_date, watermark, computed_at, totals jsonb); PITCH_TYPE_TOTALS_GAMES named once and called by the check and the writes; the running sum by window function; a run capped at PITCH_TYPE_PASS_MAX_DATES = 30 dates; tests 'S230 AC 3' pass"
check 4 "AC 4: player_pitch_type_results and player_pitch_type_aggregations (season, kind current|earlier, resume_date, written_at); a cron step in its own scope (kind cron, job pitch-type-results) in worker.ts; the compare-and-set, first-run insert and watermark-guarded upsert; retention batched by PITCH_TYPE_RETENTION_MAX_ROWS = 50_000; tests 'S230 AC 4' pass, the multi-run span among them"
check 5 "AC 5: PITCH_TYPE_CHECK_MAX_ROWS_READ = 4 + 2 + 1 + 2 + 1 + 2 * 2 * 20, PITCH_TYPE_PASS_MAX_ROWS_READ, PITCH_TYPE_EXTRACTED_ROW_MAX_ENTRIES and PITCH_TYPE_UNEXTRACTED_ROW_MAX_ENTRIES named; the counted-cost tests 'S230 AC 5' pass, the realistic-shape ones and the check after a bulk re-extraction among them"
check 6 "AC 6: GET /api/v1/games/:gamePk/pitch-types in ApiRoutes, api.ts and the committed spec (labelled BT's own, may differ from Savant's, full-season includes later games), web types regenerated, pnpm api:breaking 0; pitchTypeRates in packages/domain; a pending answer's Cache-Control named in cache-control.ts from CACHE_LIFETIME_FLOOR_MS; a graduated one through edgeCacheControl; RECENT_GAME_RECHECK_DAYS read; tests 'S230 AC 6' pass on both adapters"
check 7 "AC 7: the classification manifest labels both adapters and the four tables none; COPY_RULES gives the four tables neverCopied, NEVER_COPIED_WHY and baseball-copy.test.ts name them; seed.ts runs the daily pass; tests 'S230 AC 7' pass"
check 8 "AC 8: playerGamePitchTypeFacts, PITCH_TYPE_NONE, pitchTypeRates, PITCH_TYPE_TOTALS_GAMES, PITCH_TYPE_PASS_MAX_DATES and PITCH_TYPE_RETENTION_MAX_ROWS, and S233's predicates (with isSwingingStrike), servedSeason and PLAYER_DAILY_FIGURES_CACHE_CONTROL, each have exactly one definition in non-test files under packages/ and functions/src/"
check 9 "AC 9: docs/v3/SAVANT-DATA.md's section on BT's own figures says pitch-arsenal-stats is not downloaded (quoting the owner's question and answer), the crediting rule, before-the-game and earlier-season numbers (quoting the owner), the readings' limits (the accepted gap quoted) and AC 5's estimate beside the measured counts, the per-statement budget (PITCH_TYPE_PASS_MAX_DATES) against Hyperdrive's 60 s; line 5 no longer says the results are read from pitch-arsenal-stats"
check 10 "AC 10: S230's Status is done: its snapshot records done"
check 11 "S230 changed no file outside its fence (plus creating scripts/verify-S230.sh and its own records)"

# The commit S230's own changes start from: `git merge-base origin/stage HEAD` when this grader was written.
BASE=f51b0db288f70a9f7e235c6f3cd77c93d3b1f7b8

TMP="$(mktemp -d /tmp/verify-S230.XXXXXX)"
trap 'rm -rf "$TMP"' EXIT
MIG=functions/src/adapters/postgres/migrations
DOMAIN=packages/domain/src
PORTS=packages/ports/src
REPOS=functions/src/adapters/postgres/repos.ts
MEM=functions/src/adapters/memory/repos.ts

# Each unit's S230 tests run once (every test file under <unit>/src naming "S230 AC", no workerd files, plus any extra
# files given: the repository contract's runners, whose tests live in repository-contract.ts, filtered to the tests
# carrying it); run_tagged then reads that run's results.
run_unit() {
	local dir="$1" files out
	shift
	out="$TMP/$(tr '/' '_' <<<"$dir")"
	files="$(cd "$dir" && { grep -rlF --include='*.test.ts' -- "S230 AC" src 2>/dev/null | grep -v '\.workerd\.test\.ts$'; printf '%s\n' "$@"; } | sort -u | grep -v '^$')"
	[ -z "$files" ] && return
	# shellcheck disable=SC2086
	(cd "$dir" && pnpm exec vitest run $files -t "S230 AC" --coverage.enabled=false --reporter=json --outputFile="$out.json" >"$out.log" 2>&1) || true
}

# run_tagged <check> <unit dir> <tag> — fails unless that unit's run holds a test named <tag> and every such test passed.
run_tagged() {
	local id="$1" dir="$2" tag="$3" out
	out="$TMP/$(tr '/' '_' <<<"$dir")"
	if [ ! -f "$out.json" ]; then
		bad "$id" "$dir ran no S230 test:"; tail -10 "$out.log" 2>/dev/null | sed 's/^/        /'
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
run_unit functions src/adapters/memory/repos.contract.test.ts src/adapters/postgres/repos.contract.test.ts &
wait

# defs <name> — the non-test definitions of <name> under packages/ and functions/src/.
defs() {
	grep -rnE "(const|function) $1\b" packages functions/src --include='*.ts' --include='*.tsx' 2>/dev/null \
		| grep -vE '\.test\.tsx?:|/node_modules/|/dist/|/coverage/'
}

# The story's one new migration and its SQL.
new_migs="$(story_own_diff S230 "$BASE" --name-only --diff-filter=A -- "$MIG"/*.sql; git ls-files --others --exclude-standard -- "$MIG"/*.sql)"
new_migs="$(sort -u <<<"$new_migs" | grep -v '^$')"
m="$(cat $new_migs 2>/dev/null)"
table() { awk -v t="CREATE TABLE \"$1\"" 'index($0, t) {f=1} f {print} f && /^\);/ {exit}' <<<"$m"; }

# --- Check 1: AC 1: per pitch type, per game, one function ---
PT="$(grep -rlE 'export function playerGamePitchTypeFacts\(' "$DOMAIN" 2>/dev/null | head -1)"
if [ -z "$PT" ]; then
	bad 1 "packages/domain exports no playerGamePitchTypeFacts"
else
	grep -qE 'export const PITCH_TYPE_NONE = "none";' "$PT" || bad 1 "$PT does not export PITCH_TYPE_NONE = \"none\""
	for f in isPlateAppearance isAtBat isStrikeout isWalk isHit totalBases isSwing isSwingingStrike isBattedBall isHardHit; do
		grep -qE "\b$f\(" "$PT" || bad 1 "$PT does not count through $f"
	done
fi
grep -rlE 'S230 AC 1' functions/src --include='*.test.ts' 2>/dev/null | xargs -r grep -lE '823823' | xargs -r grep -lqE 'PITCH_TYPE_NONE' \
	|| bad 1 "no functions/src test 'S230 AC 1' reads fixture game 823823 and checks PITCH_TYPE_NONE"
run_tagged 1 packages/domain "S230 AC 1"
run_tagged 1 functions "S230 AC 1"

# --- Check 2: AC 2: same pass, same statement ---
[ "$(grep -c . <<<"$new_migs")" = "1" ] || bad 2 "S230 adds $(grep -c . <<<"$new_migs") migrations (want one): $(tr '\n' ' ' <<<"$new_migs")"
ptf="$(table player_game_pitch_type_facts)"
[ -n "$ptf" ] || bad 2 "the migration does not create player_game_pitch_type_facts"
for col in season game_pk player_id role pitch_type pitches swings whiffs batted_balls hard_hit_balls two_strike_pitches put_aways plate_appearances at_bats hits total_bases strikeouts walks; do
	grep -qF "\"$col\"" <<<"$ptf" || bad 2 "player_game_pitch_type_facts lacks $col"
done
rgf="$(awk '/async replaceGameFacts\(/,/^\t\}$/' "$REPOS")"
grep -qE 'INSERT INTO player_game_pitch_type_facts' <<<"$rgf" || bad 2 "PostgresPlayerFactsRepository.replaceGameFacts does not write player_game_pitch_type_facts"
[ "$(grep -cE 'this\.db\.execute\(' <<<"$rgf")" = "1" ] || bad 2 "replaceGameFacts makes more than one statement"
grep -qE 'export const PLAYER_FACTS_EXTRACTOR_VERSION = 2;' "$DOMAIN/player-facts.ts" || bad 2 "PLAYER_FACTS_EXTRACTOR_VERSION is not raised to 2"
grep -qE 'pitchTypeFacts' "$PORTS/repositories.ts" || bad 2 "PlayerFactsWrite carries no pitchTypeFacts"
run_tagged 2 functions "S230 AC 2"
# The contract (all or none, refused together) on each adapter, not only the raise test.
run_tagged 2 functions "InMemoryPlayerFactsRepository — player facts contract (S233) S230 AC 2"
run_tagged 2 functions "PostgresPlayerFactsRepository — player facts contract (S233) S230 AC 2"

# --- Check 3: AC 3: season to date, stored with the game ---
gpt="$(table game_pitch_type_totals)"
[ -n "$gpt" ] || bad 3 "the migration does not create game_pitch_type_totals"
for col in season game_pk official_date watermark computed_at totals; do
	grep -qF "\"$col\"" <<<"$gpt" || bad 3 "game_pitch_type_totals lacks $col"
done
grep -qE '"totals" jsonb' <<<"$gpt" || bad 3 "game_pitch_type_totals.totals is not jsonb"
grep -qE '"game_pk" integer PRIMARY KEY' <<<"$gpt" || bad 3 "game_pitch_type_totals is not keyed by game_pk (one row a game)"
defs PITCH_TYPE_TOTALS_GAMES | grep -q "$REPOS" || bad 3 "PITCH_TYPE_TOTALS_GAMES is not defined in $REPOS"
[ "$(grep -cF '${PITCH_TYPE_TOTALS_GAMES(' "$REPOS")" -ge 2 ] || bad 3 "PITCH_TYPE_TOTALS_GAMES is not called by both the check and the writes"
defs PITCH_TYPE_PASS_MAX_DATES | grep -qE 'export const PITCH_TYPE_PASS_MAX_DATES = 30;' || bad 3 "no PITCH_TYPE_PASS_MAX_DATES = 30 (a run's dates, AC 3)"
grep -qE '\bPITCH_TYPE_PASS_MAX_DATES\b' "$REPOS" && grep -qE '\bPITCH_TYPE_PASS_MAX_DATES\b' "$MEM" || bad 3 "the writes do not cap a run at PITCH_TYPE_PASS_MAX_DATES dates on both adapters"
grep -qE 'ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW' "$REPOS" || bad 3 "$REPOS computes no running sum (ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW)"
grep -qE 'class InMemoryPitchTypeResultsRepository' "$MEM" || bad 3 "no InMemoryPitchTypeResultsRepository"
grep -qE 'class PostgresPitchTypeResultsRepository' "$REPOS" || bad 3 "no PostgresPitchTypeResultsRepository"
grep -qE 'export interface PitchTypeResultsRepository\b' "$PORTS/repositories.ts" || bad 3 "packages/ports has no PitchTypeResultsRepository"
run_tagged 3 functions "S230 AC 3"

# --- Check 4: AC 4: earlier seasons, the cron step and its statements ---
ppr="$(table player_pitch_type_results)"
[ -n "$ppr" ] || bad 4 "the migration does not create player_pitch_type_results"
ppa="$(table player_pitch_type_aggregations)"
[ -n "$ppa" ] || bad 4 "the migration does not create player_pitch_type_aggregations"
for col in season kind watermark ran_at today_watermark today_date resume_date written_at; do
	grep -qF "\"$col\"" <<<"$ppa" || bad 4 "player_pitch_type_aggregations lacks $col"
done
grep -qE "\"kind\" IN \('current', 'earlier'\)" <<<"$ppa" || bad 4 "player_pitch_type_aggregations does not hold kind to current or earlier"
grep -qE 'job: "pitch-type-results"' functions/src/worker.ts || bad 4 "worker.ts runs no cron scope with job \"pitch-type-results\""
grep -qE 'ON CONFLICT \(game_pk\) DO UPDATE[^;]*WHERE excluded\.watermark >= game_pitch_type_totals\.watermark' "$REPOS" \
	|| bad 4 "the per-game upsert does not overwrite only from a watermark at least as new"
grep -qE 'ON CONFLICT DO NOTHING' "$REPOS" || bad 4 "a season's first run is not an INSERT … ON CONFLICT DO NOTHING"
defs PITCH_TYPE_RETENTION_MAX_ROWS | grep -qE 'export const PITCH_TYPE_RETENTION_MAX_ROWS = 50_000;' || bad 4 "no PITCH_TYPE_RETENTION_MAX_ROWS = 50_000 (a run's retention batch, AC 4)"
grep -qE '\bPITCH_TYPE_RETENTION_MAX_ROWS\b' "$REPOS" && grep -qE '\bPITCH_TYPE_RETENTION_MAX_ROWS\b' "$MEM" || bad 4 "the retention delete is not batched by PITCH_TYPE_RETENTION_MAX_ROWS on both adapters"
run_tagged 4 functions "S230 AC 4"
run_tagged 4 functions "S230 AC 4: a span longer than PITCH_TYPE_PASS_MAX_DATES"

# --- Check 5: cost, counted ---
for c in PITCH_TYPE_CHECK_MAX_ROWS_READ PITCH_TYPE_PASS_MAX_ROWS_READ PITCH_TYPE_EXTRACTED_ROW_MAX_ENTRIES PITCH_TYPE_UNEXTRACTED_ROW_MAX_ENTRIES; do
	defs "$c" | grep -qE "export const $c\b" || bad 5 "no named constant $c"
done
defs PITCH_TYPE_CHECK_MAX_ROWS_READ | grep -qE '= 4 \+ 2 \+ 1 \+ 2 \+ 1 \+ 2 \* 2 \* 20;' || bad 5 "PITCH_TYPE_CHECK_MAX_ROWS_READ is not 4 + 2 + 1 + 2 + 1 + 2 * 2 * 20"
run_tagged 5 functions "S230 AC 5"
run_tagged 5 functions "S230 AC 5: at a realistic season"
run_tagged 5 functions "S230 AC 5: the check with today's and yesterday's rows present"

# --- Check 6: served, labelled as BT's ---
ROUTE='GET /api/v1/games/:gamePk/pitch-types'
grep -qF "\"$ROUTE\":" "$DOMAIN/api-routes.ts" || bad 6 "ApiRoutes has no $ROUTE"
grep -qF "route: \"$ROUTE\"" functions/src/handlers/api.ts || bad 6 "api.ts serves no $ROUTE"
SPEC=openapi/bt-api.v1.json
node -e '
	const spec = require(require("path").resolve(process.argv[1]));
	const op = spec.paths["/api/v1/games/{gamePk}/pitch-types"]?.get;
	if (!op) { console.log("the spec has no /api/v1/games/{gamePk}/pitch-types"); process.exit(1); }
	const text = JSON.stringify(op);
	for (const [re, why] of [[/BT.s own/i, "BT'"'"'s own"], [/Savant/, "Savant"], [/after/i, "full-season includes games after the one shown"]])
		if (!re.test(text)) { console.log("its description does not say " + why); process.exit(1); }
' "$SPEC" >"$TMP/spec.log" 2>&1 || bad 6 "$(cat "$TMP/spec.log")"
grep -qF '"/api/v1/games/{gamePk}/pitch-types"' web/src/api/generated/bt-api.v1.ts || bad 6 "web/src/api/generated/ is not regenerated with the route"
git diff --quiet "$BASE" -- openapi/bt-api.v1.baseline.json 2>/dev/null || bad 6 "the frozen baseline spec changed"
pnpm -s api:breaking >"$TMP/b.log" 2>&1 || { bad 6 "pnpm api:breaking failed:"; tail -8 "$TMP/b.log" | sed 's/^/        /'; }
grep -rqE 'export function pitchTypeRates\(' "$DOMAIN" || bad 6 "packages/domain has no pitchTypeRates"
grep -qE 'export const [A-Z_]+ = `public, max-age=\$\{CACHE_LIFETIME_FLOOR_MS / 1000\}, s-maxage=\$\{CACHE_LIFETIME_FLOOR_MS / 1000\}`;' functions/src/handlers/cache-control.ts \
	|| bad 6 "cache-control.ts names no pending answer's lifetime of the floor (CACHE_LIFETIME_FLOOR_MS)"
awk '/route: "GET \/api\/v1\/games\/:gamePk\/pitch-types"/,/^\t\},$/' functions/src/handlers/api.ts | grep -qF 'edgeCacheControl(' \
	|| bad 6 "the pitch-types route gives no graduated lifetime through edgeCacheControl"
grep -qE '\bRECENT_GAME_RECHECK_DAYS\b' functions/src/services/pitch-type-results.ts || bad 6 "the pitch-types answer does not read S212's RECENT_GAME_RECHECK_DAYS"
run_tagged 6 packages/domain "S230 AC 6"
run_tagged 6 functions "S230 AC 6"
run_tagged 6 functions "on PostgresPitchTypeResultsRepository"

# --- Check 7: laws, copy and seed ---
CLS=functions/src/services/data-classification.ts
for k in InMemoryPitchTypeResultsRepository PostgresPitchTypeResultsRepository player_game_pitch_type_facts game_pitch_type_totals player_pitch_type_results player_pitch_type_aggregations; do
	grep -qE "^\s*$k: \{" "$CLS" || bad 7 "$CLS does not label $k"
	awk -v k="$k" '$0 ~ "^[[:space:]]*" k ": [{]" {f=1} f && /kind:/ {print; exit}' "$CLS" | grep -qF 'kind: "none"' || bad 7 "$CLS does not label $k kind \"none\""
done
COPY=functions/src/services/baseball-copy.ts
for t in player_game_pitch_type_facts game_pitch_type_totals player_pitch_type_results player_pitch_type_aggregations; do
	grep -qE "^\s*$t: \"neverCopied\"," "$COPY" || bad 7 "COPY_RULES does not give $t neverCopied"
	awk '/export const NEVER_COPIED_WHY/,/;$/' "$COPY" | grep -qF "$t" || bad 7 "NEVER_COPIED_WHY does not name $t"
	grep -qF "$t" functions/src/services/baseball-copy.test.ts || bad 7 "baseball-copy.test.ts does not list $t"
done
grep -qE 'seedPitchTypeResults\(' functions/src/services/seed.ts || bad 7 "seed.ts does not run the daily pass (seedPitchTypeResults)"
run_tagged 7 functions "S230 AC 7"

# --- Check 8: defined once ---
for n in playerGamePitchTypeFacts PITCH_TYPE_NONE pitchTypeRates PITCH_TYPE_TOTALS_GAMES PITCH_TYPE_PASS_MAX_DATES PITCH_TYPE_RETENTION_MAX_ROWS isPlateAppearance isAtBat isStrikeout isWalk isHit totalBases isSwing isSwingingStrike isBattedBall isHardHit servedSeason PLAYER_DAILY_FIGURES_CACHE_CONTROL; do
	c="$(defs "$n" | grep -c .)"
	[ "$c" = "1" ] || bad 8 "$n has $c definitions (want 1)"
done

# --- Check 9: SAVANT-DATA ---
SD=docs/v3/SAVANT-DATA.md
sec="$(awk '/^## .*BT.s own figures/{f=1; print; next} /^## /{f=0} f' "$SD")"
if [ -z "$sec" ]; then
	bad 9 "$SD has no '## … BT's own figures' section"
else
	grep -qF 'If we can compute it without exorbitant cost, do that' <<<"$sec" || bad 9 "the section does not quote the owner's answer on computing the results"
	grep -qF 'Which should S230 do?' <<<"$sec" || bad 9 "the section does not quote the owner's question on computing the results"
	grep -qiE 'pitch-arsenal-stats.{0,80}not downloaded|not download.{0,80}pitch-arsenal-stats' <<<"$sec" || bad 9 "the section does not say Savant's pitch-arsenal-stats file is not downloaded"
	grep -qF 'PITCH_TYPE_NONE' <<<"$sec" || bad 9 "the section does not state the crediting rule (PITCH_TYPE_NONE)"
	grep -qF 'Can we store the running totals with the game' <<<"$sec" || bad 9 "the section does not quote the owner's answer on storing totals with the game"
	grep -qF 'use the season total for earlier seasons' <<<"$sec" || bad 9 "the section does not quote the owner's answer on earlier seasons"
	grep -qF 'Accept the gap (Recommended)' <<<"$sec" || bad 9 "the section does not quote the owner's accepted gap"
	grep -qiE 'doubleheader' <<<"$sec" && grep -qiE 'suspended' <<<"$sec" || bad 9 "the section does not state the doubleheader and suspended-game limits"
	for c in PITCH_TYPE_CHECK_MAX_ROWS_READ PITCH_TYPE_PASS_MAX_ROWS_READ PITCH_TYPE_EXTRACTED_ROW_MAX_ENTRIES PITCH_TYPE_UNEXTRACTED_ROW_MAX_ENTRIES; do
		grep -qF "$c" <<<"$sec" || bad 9 "the section does not give $c beside the estimate"
	done
	grep -qiE 'Neon' <<<"$sec" && grep -qiE 'CPU' <<<"$sec" || bad 9 "the section does not state the Neon compute and the Worker CPU separately"
	grep -qF 'PITCH_TYPE_PASS_MAX_DATES' <<<"$sec" && grep -qF '60 s' <<<"$sec" || bad 9 "the section does not state the per-statement budget (PITCH_TYPE_PASS_MAX_DATES) against Hyperdrive's 60 s"
fi
sed -n 5p "$SD" | grep -qE "results by pitch type \(\`pitch-arsenal-stats\`\)" && bad 9 "$SD line 5 still says the results by pitch type are Savant's pitch-arsenal-stats"

# --- Check 10: Status done ---
[ "$(story_snapshot_status S230)" = "done" ] || bad 10 "S230's snapshot does not record Status done"

# --- Check 11: fence ---
fence='^(packages/domain/|packages/ports/|functions/src/|functions/vitest\.config\.ts$|openapi/|web/src/api/|docs/v3/SAVANT-DATA\.md$|docs/v3/backlog/|docs/v3/audit/|changelog\.d/S230\.md$|scripts/verify-S230\.sh$)'
while IFS= read -r f; do
	[ -z "$f" ] && continue
	grep -qE "$fence" <<<"$f" || bad 11 "outside the fence: $f"
done < <(story_own_changed_files S230 "$BASE" .)
own_added="$(story_own_diff S230 "$BASE" --name-status --diff-filter=A -- scripts/verify-S230.sh)"
[ -n "$own_added" ] || [ -n "$(git ls-files --others --exclude-standard -- scripts/verify-S230.sh)" ] || bad 11 "scripts/verify-S230.sh was not created by S230"

report "verify-S230"
exit $?
