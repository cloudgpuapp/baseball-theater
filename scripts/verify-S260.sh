#!/usr/bin/env bash
# Grader for story S260 — a finished game keeps its uniforms, rule settings, player of the game and play metrics: the
# cron's and the ingest object's bounded asks no longer run out their limit while queued (B720), a digest's game whose
# after-response asks are cut off is marked on its stored row and asked once more (#719), and a paced cron pass fills in
# the stored games missing them (#721, #619). A commit-time proof of this story (S84). Contract: frame note 00,
# "Verify-script contract" (docs/v3/backlog/frame/).
# No network. No writes outside /tmp. Does its own checking (never `pnpm verify`); runs only the story-scoped Vitest
# tests named below (tagged "S260 AC <n>").

set -uo pipefail
cd "$(dirname "$0")/.."

# shellcheck source=lib/checks.sh
source "$(dirname "$0")/lib/checks.sh"

check 1 "AC 1: on the cron's ingest, the cron re-check and the game ingest object's poll a bounded ask no longer runs out its limit while queued for one of the Worker's six connections: tests 'S260 AC 1' (one per path, a fake client holding six slots for 2 s, uniforms, rule settings and the pick each answering 100 ms after sent, all three stored; and an ask that never answers left out at its limit, the stored extras kept) pass"
check 2 "AC 2: a cut-off game is marked on its games row (nullable late_asks_owed_at column with a partial index, own migration, never written by the versioned upsert, labelled in data-classification.ts), lateAsksOwed in packages/domain/src/player-of-the-game.ts built from the parts askDueExtras and withAskedPlayerOfTheGame call, AskLimit's onLimit, GameRepository's mark/clear/lookup in the Postgres, memory and counting repos with contract cases; tests 'S260 AC 2' (at least 18, 19 of them in ingest.late-asks.test.ts) and the round-trip split pass; openapi/ and web/src/api/generated/ untouched"
check 3 "AC 3: readGames' comment no longer calls the cut-off gap unrepaired, backfill.ts' header names this story's pass as #619's repair, game-recheck.ts' budget comment matches AC 1; pnpm comments:stale against the story's base lists no symbol in a file S260 changed, except those COMMENTS_STILL_TRUE names"
check 4 "AC 4: the extras-repair cron job (its own waitUntil and database scope, job \"extras-repair\") calls repairStoredExtras (functions/src/services/extras-repair.ts): a cursor in one row of its own table (own migration, classified, handled in baseball-copy.ts), EXTRAS_REPAIR_SCAN_PER_TICK <= 20, EXTRAS_REPAIR_ASKS_PER_TICK <= 1, EXTRAS_REPAIR_STATEMENTS_PER_TICK (its value stated in its test), recordSourceDay and GIVE_UP_AFTER_DAYS reused, its comment stating buffers measured and the 4-a-tick, 5,760-a-day ceiling; tests 'S260 AC 4' pass, at least 10 of them in extras-repair.test.ts"
check 5 "AC 5: functions/vitest.config.ts' coverage floors are not lowered and record S260's measurement"
check 6 "AC 6: S260's Status is done: its snapshot records done"
check 7 "S260 changed no file outside its fence (plus creating scripts/verify-S260.sh and its own records), nothing else under scripts/ or test/"

# The commit S260's own changes start from: `git merge-base origin/stage HEAD` when this grader was written.
BASE=a7467b3779eeec977a35ebfa10128979371af0e9

# Symbols comments:stale may flag in a file S260 changed, each "<file>:<symbol> <why its comment still holds>".
COMMENTS_STILL_TRUE=(
	"functions/src/services/data-classification.ts:DATA_CLASSIFICATION every repository class, table and field is still labelled here; S260 added labels, not a rule"
	"functions/src/worker-app.ts:createWorkerApp it still wires the API for env on db; S260 added one store to the ingest deps it composes"
)

TMP="$(mktemp -d /tmp/verify-S260.XXXXXX)"
trap 'rm -rf "$TMP"' EXIT
INGEST=functions/src/services/ingest.ts
POTG=functions/src/services/player-of-the-game.ts
DPOTG=packages/domain/src/player-of-the-game.ts
RECHECK=functions/src/services/game-recheck.ts
BACKFILL=functions/src/services/backfill.ts
REPAIR=functions/src/services/extras-repair.ts
WORKER=functions/src/worker.ts
SCHEMA=functions/src/adapters/postgres/schema.ts
PGREPOS=functions/src/adapters/postgres/repos.ts
MEMREPOS=functions/src/adapters/memory/repos.ts
COUNTING=functions/src/test/counting-repos.ts
PORTS=packages/ports/src/repositories.ts
CLASS=functions/src/services/data-classification.ts
COPY=functions/src/services/baseball-copy.ts
MIGR=functions/src/adapters/postgres/migrations

story_own_changed_files S260 "$BASE" . >"$TMP/changed"

# run_tagged <check> <tag> <min tests> [<file>:<min> ...] — runs every Node test file in functions/src and
# packages/domain/src naming <tag>, filtered to the tests carrying it, and wants at least <min> of them passing and none
# failing, and at least each <file>'s own <min> passing in that file (a path from the repository root). Per file since
# the pre-PR review (rule 7, tightened before shipping): a total across packages let the domain, contract and round-trip
# cases stand in for most of one service file's cases.
run_tagged() {
	local id="$1" tag="$2" min="$3" pkg files total=0 spec file want got
	shift 3
	: >"$TMP/per-file"
	for pkg in functions packages/domain; do
		files="$(cd "$pkg" && grep -rlF --include='*.test.ts' -- "$tag" src 2>/dev/null | grep -v '\.workerd\.test\.ts$')"
		[ -z "$files" ] && continue
		# shellcheck disable=SC2086
		if ! (cd "$pkg" && pnpm exec vitest run $files -t "$tag" --reporter=json --outputFile="$TMP/r.json" >"$TMP/r.log" 2>&1); then
			bad "$id" "$pkg '$tag' failed:"; tail -15 "$TMP/r.log" | sed 's/^/        /'
			return
		fi
		total=$((total + $(node -e 'const r = require(process.argv[1]); process.stdout.write(String(r.numFailedTests === 0 ? r.numPassedTests : -1000))' "$TMP/r.json")))
		node -e '
			const path = require("node:path");
			const r = require(process.argv[1]);
			for (const t of r.testResults) console.log(path.relative(process.cwd(), t.name), t.assertionResults.filter((a) => a.status === "passed").length);
		' "$TMP/r.json" >>"$TMP/per-file"
	done
	[ "$total" -ge "$min" ] || bad "$id" "'$tag' ran $total passing tests (want at least $min, none failing)"
	for spec in "$@"; do
		file="${spec%:*}"
		want="${spec##*:}"
		got="$(awk -v f="$file" '$1 == f { n += $2 } END { print n + 0 }' "$TMP/per-file")"
		[ "$got" -ge "$want" ] || bad "$id" "'$tag' ran $got passing tests in $file (want at least $want)"
	done
}

# doc_before <file> <regex> — the comment lines right above the first line matching <regex>.
doc_before() {
	node -e '
		const lines = require("node:fs").readFileSync(process.argv[1], "utf8").split("\n");
		const re = new RegExp(process.argv[2]);
		const at = lines.findIndex((l) => re.test(l));
		if (at < 0) process.exit(0);
		const out = [];
		for (let i = at - 1; i >= 0; i--)
		{
			const t = lines[i].trim();
			if (/^(\/\*\*|\*|\*\/|\/\/)/.test(t)) out.unshift(lines[i]);
			else break;
		}
		console.log(out.join("\n"));
	' "$1" "$2" 2>/dev/null
}

# new_sql — every migration S260 added, concatenated.
new_sql() {
	grep -E "^$MIGR/[0-9]{4}_[^/]+\.sql$" "$TMP/changed" | while IFS= read -r f; do
		git cat-file -e "$BASE:$f" 2>/dev/null || cat "$f"
	done
}
new_sql >"$TMP/new.sql"

# --- Check 1: AC 1: the limit no longer runs out in the queue ---
run_tagged 1 "S260 AC 1" 4 functions/src/services/ingest.ask-queue.test.ts:4 functions/src/services/game-ingest.test.ts:2
for f in "$INGEST" "$RECHECK" functions/src/services/game-ingest.ts; do
	grep -q "S260\|B720" "$f" || bad 1 "$f does not say how S260 (B720) changed its asks"
done

# --- Check 2: AC 2: the mark ---
grep -qiE 'ALTER TABLE "games" ADD COLUMN "late_asks_owed_at"' "$TMP/new.sql" || bad 2 "no new migration adds games.late_asks_owed_at"
grep -qiE 'CREATE INDEX[^;]*ON "games"[^;]*late_asks_owed_at[^;]*WHERE[^;]*IS NOT NULL' "$TMP/new.sql" || bad 2 "no new migration adds a partial index on the marked games"
grep -qE 'lateAsksOwedAt' "$SCHEMA" || bad 2 "$SCHEMA's games table does not declare lateAsksOwedAt"
upsert="$(awk '/async upsertMany\(batch: readonly GameSnapshot\[\]\)/,/^\t\}$/' "$PGREPOS")"
[ -n "$upsert" ] || bad 2 "PostgresGameRepository.upsertMany not found"
grep -qE 'late_?[aA]sks' <<<"$upsert" && bad 2 "the versioned games upsert writes the mark"
grep -qE 'late_asks_owed_at' "$CLASS" || bad 2 "$CLASS does not label late_asks_owed_at"
grep -qE '^export function lateAsksOwed\(' "$DPOTG" || bad 2 "$DPOTG exports no lateAsksOwed"
ls packages/domain/src/player-of-the-game*.test.ts >/dev/null 2>&1 && grep -qE 'lateAsksOwed' packages/domain/src/player-of-the-game*.test.ts || bad 2 "lateAsksOwed has no table test in packages/domain"
for part in extraAskDue playerOfTheGameAskDue; do
	grep -qE "^export function $part\(" "$DPOTG" || bad 2 "$DPOTG exports no $part (lateAsksOwed's named part)"
	grep -qE "$part\(" "$POTG" || bad 2 "$POTG does not call $part"
	grep -A12 -E '^export function lateAsksOwed\(' "$DPOTG" | grep -qE "$part\(" || bad 2 "lateAsksOwed does not call $part"
done
grep -qE 'onLimit\?: \(\) => void' "$POTG" || bad 2 "AskLimit has no optional onLimit"
for m in markLateAsksOwed clearLateAsksOwed claimLateAsksOwed; do
	grep -qE "$m\(" "$PORTS" || bad 2 "GameRepository has no $m"
	for f in "$PGREPOS" "$MEMREPOS" "$COUNTING"; do grep -qE "$m" "$f" || bad 2 "$f does not build $m"; done
	cat functions/src/adapters/repository-contract.ts functions/src/adapters/storage-contract.ts | grep -qE "$m" || bad 2 "no contract case calls $m"
done
grep -qF 'at most 7 round trips before its answer and 9 in all' functions/src/services/ingest.round-trips.test.ts && bad 2 "ingest.round-trips.test.ts still has the one S216 AC 4 cold digest case"
grep -qE 'S260 AC 2.*\b8\b.*\b11\b' functions/src/services/ingest.round-trips.test.ts || bad 2 "ingest.round-trips.test.ts has no S260 AC 2 case for a marked cold past digest (8 and 11)"
grep -qE 'S260 AC 2.*\b7\b.*\b9\b' functions/src/services/ingest.round-trips.test.ts || bad 2 "ingest.round-trips.test.ts has no S260 AC 2 case keeping 7 and 9"
# One service case per case AC 2 lists (19), the round-trip split (2), the domain table test, and each adapter's contract cases.
run_tagged 2 "S260 AC 2" 18 functions/src/services/ingest.late-asks.test.ts:19 functions/src/services/ingest.round-trips.test.ts:2 \
	packages/domain/src/player-of-the-game.test.ts:1 functions/src/adapters/memory/repos.contract.test.ts:1 functions/src/adapters/postgres/repos.contract.test.ts:1
grep -E '^(openapi/|web/src/api/generated/)' "$TMP/changed" | grep -q . && bad 2 "S260 changed $(grep -E '^(openapi/|web/src/api/generated/)' "$TMP/changed" | head -1)"
story_own_diff S260 "$BASE" -- packages/domain/src/types.ts | grep -E '^\+' | grep -qiE 'lateAsks|owed' && bad 2 "GameSnapshot (types.ts) gained a mark field"

# --- Check 3: AC 3: comments are true ---
rg="$(doc_before "$INGEST" '^async function readGames\(')"
[ -n "$rg" ] || bad 3 "readGames has no comment"
grep -qE 'Not repaired here|needs a stored mark' <<<"$rg" && bad 3 "readGames' comment still calls the cut-off gap unrepaired"
grep -qE 'S260|late_asks_owed_at|marked' <<<"$rg" || bad 3 "readGames' comment does not say how a cut-off game is marked (S260)"
head -60 "$BACKFILL" | grep -qE 'accepted gap, tracked by #619' && bad 3 "$BACKFILL's header still calls #619 an accepted gap"
head -60 "$BACKFILL" | grep -qE 'repairStoredExtras|extras-repair' || bad 3 "$BACKFILL's header does not name this story's pass as the repair"
bud="$(doc_before "$RECHECK" '^export async function recheckDueGame\(')"
grep -qE 'LATE_ASK_LIMIT_MS|after (its|the) write' <<<"$bud" || bad 3 "recheckDueGame's budget comment does not match AC 1 (asks after the write, LATE_ASK_LIMIT_MS)"
node tools/comments-stale/comments-stale.js --base "$BASE" >"$TMP/stale.log" 2>&1 || bad 3 "pnpm comments:stale exited nonzero: $(tail -3 "$TMP/stale.log" | tr '\n' ' ')"
while IFS= read -r line; do
	f="${line%%: *}"
	rest="${line#*: }"
	sym="${rest%% —*}"
	grep -qxF "$f" "$TMP/changed" || continue
	ok=""
	for k in ${COMMENTS_STILL_TRUE[@]+"${COMMENTS_STILL_TRUE[@]}"}; do [ "${k%% *}" = "$f:$sym" ] && ok=1; done
	[ -n "$ok" ] || bad 3 "comments:stale flags $f: $sym (code changed, comment did not) and COMMENTS_STILL_TRUE does not name it"
done < <(grep -E ' — code changed, comment did not' "$TMP/stale.log")

# --- Check 4: AC 4: the paced pass ---
if [ ! -f "$REPAIR" ]; then
	bad 4 "$REPAIR is missing"
else
	grep -qE '^export async function repairStoredExtras\(' "$REPAIR" || bad 4 "$REPAIR exports no repairStoredExtras"
	n="$(grep -oE 'export const EXTRAS_REPAIR_SCAN_PER_TICK = [0-9_]+' "$REPAIR" | grep -oE '[0-9_]+$' | tr -d _)"
	[ -n "$n" ] && [ "$n" -ge 1 ] && [ "$n" -le 20 ] || bad 4 "EXTRAS_REPAIR_SCAN_PER_TICK is '${n:-missing}' (want 1..20)"
	n="$(grep -oE 'export const EXTRAS_REPAIR_ASKS_PER_TICK = [0-9_]+' "$REPAIR" | grep -oE '[0-9_]+$')"
	[ "${n:-x}" = "1" ] || bad 4 "EXTRAS_REPAIR_ASKS_PER_TICK is '${n:-missing}' (want 1)"
	n="$(grep -oE 'export const EXTRAS_REPAIR_STATEMENTS_PER_TICK = [0-9_]+' "$REPAIR" | grep -oE '[0-9_]+$' | tr -d _)"
	[ -n "$n" ] || bad 4 "no EXTRAS_REPAIR_STATEMENTS_PER_TICK constant"
	# AC 4: "a named constant the test states" (tightened after the pre-PR review, rule 7): its test names its value.
	grep -qE "EXTRAS_REPAIR_STATEMENTS_PER_TICK\)\.toBe\(${n:-x}\)" functions/src/services/extras-repair.test.ts || bad 4 "extras-repair.test.ts does not state EXTRAS_REPAIR_STATEMENTS_PER_TICK's value (${n:-missing})"
	grep -qE 'recordSourceDay' "$REPAIR" && grep -qE 'GIVE_UP_AFTER_DAYS' "$REPAIR" || bad 4 "$REPAIR does not reuse recordSourceDay and GIVE_UP_AFTER_DAYS"
	grep -qE '^(export )?function recordSourceDay' "$REPAIR" && bad 4 "$REPAIR copies recordSourceDay"
	c="$(doc_before "$REPAIR" '^export async function repairStoredExtras\(')"
	grep -qi 'buffers' <<<"$c" || bad 4 "repairStoredExtras' comment records no buffers measured"
	grep -qE '2,430' <<<"$c" && grep -qE '4,860' <<<"$c" || bad 4 "repairStoredExtras' comment does not give the 2,430 and 4,860 game measurements"
	grep -qE '5,760' <<<"$c" && grep -qiE '4 (MLB )?requests a tick' <<<"$c" || bad 4 "repairStoredExtras' comment does not state the 4-a-tick, 5,760-a-day ceiling"
	grep -qiE 're-?check' <<<"$c" || bad 4 "repairStoredExtras' comment does not set its ceiling beside the re-check's"
fi
grep -qE 'job: "extras-repair"' "$WORKER" || bad 4 "$WORKER runs no job \"extras-repair\""
grep -B3 'job: "extras-repair"' "$WORKER" | grep -qE 'repairStoredExtras' || bad 4 "the extras-repair job does not call repairStoredExtras in its own scope"
tbl="$(grep -oiE 'CREATE TABLE "[a-z_]+"' "$TMP/new.sql" | grep -oE '"[a-z_]+"' | tr -d '"' | head -1)"
if [ -z "$tbl" ]; then
	bad 4 "no new migration creates the pass's cursor table"
else
	grep -qE "^\s*$tbl:" "$CLASS" || bad 4 "$CLASS does not label $tbl"
	grep -qE "^\s*$tbl:" "$COPY" || bad 4 "$COPY does not handle $tbl"
fi
# The ten service cases AC 4 lists (four counted ticks, the scan plan, five further cases), and the domain's own.
run_tagged 4 "S260 AC 4" 10 functions/src/services/extras-repair.test.ts:10 packages/domain/src/extras-repair.test.ts:1

# --- Check 5: AC 5: coverage floors ---
floors() { grep -oE '^\s*(lines|functions|branches|statements): [0-9.]+' | tr -d '\t ' ; }
git show "$BASE:functions/vitest.config.ts" | floors >"$TMP/f0"
floors <functions/vitest.config.ts >"$TMP/f1"
while IFS=: read -r k v; do
	now="$(grep -E "^$k:" "$TMP/f1" | head -1 | cut -d: -f2)"
	[ -n "$now" ] && node -e 'process.exit(Number(process.argv[1]) >= Number(process.argv[2]) ? 0 : 1)' "$now" "$v" || bad 5 "functions/vitest.config.ts lowered $k from $v to ${now:-nothing}"
done <"$TMP/f0"
grep -qE 'S260' functions/vitest.config.ts || bad 5 "functions/vitest.config.ts records no S260 measurement"

# --- Check 6: AC 6: Status done ---
[ "$(story_snapshot_status S260)" = "done" ] || bad 6 "S260's snapshot does not record Status done"

# --- Check 7: fence ---
fence='^(functions/src/|functions/vitest\.config\.ts$|packages/domain/|packages/ports/|docs/v3/backlog/|docs/v3/audit/|changelog\.d/S260\.md$|scripts/verify-S260\.sh$)'
while IFS= read -r f; do
	[ -z "$f" ] && continue
	grep -qE "$fence" <<<"$f" || bad 7 "outside the fence: $f"
done <"$TMP/changed"
own_added="$(story_own_diff S260 "$BASE" --name-status --diff-filter=A -- scripts/verify-S260.sh)"
[ -n "$own_added" ] || [ -n "$(git ls-files --others --exclude-standard -- scripts/verify-S260.sh)" ] || bad 7 "scripts/verify-S260.sh was not created by S260"
grep -E '^(scripts|test)/' "$TMP/changed" | grep -vxF 'scripts/verify-S260.sh' | grep -q . && bad 7 "S260 changed a file under scripts/ or test/: $(grep -E '^(scripts|test)/' "$TMP/changed" | grep -vxF 'scripts/verify-S260.sh' | head -1)"

report "verify-S260"
exit $?
