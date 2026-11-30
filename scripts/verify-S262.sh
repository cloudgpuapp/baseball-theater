#!/usr/bin/env bash
# Grader for story S262 — BT's identity rule is a law, checked on every commit: docs/v3/LAWS.md gains row L19 (every
# request to an MLB or Baseball Savant host goes through withBtUserAgent, and a 401, 403 or 451 is never retried or
# rerouted), enforced by one functions test that scans every non-test .ts file under functions/src/ for every use of the
# global fetch (wrapped, or in a file its NOT_MLB list names) and drives PoliteFetch, HttpMlbStatsClient (through
# S254's per-method table, moved under functions/src/test/) and the recorder with each refusal. A commit-time proof of
# this story (S84). Contract: frame note 00, "Verify-script contract" (docs/v3/backlog/frame/).
# No network. No writes outside /tmp (the planted run's temporary worktree lives there and is removed). Does its own
# checking (never `pnpm verify`); runs only the story-scoped Vitest files named below (tagged "S262 AC <n>") and
# scripts/backlog-vault/laws.test.ts.

set -uo pipefail
cd "$(dirname "$0")/.."

# shellcheck source=lib/checks.sh
source "$(dirname "$0")/lib/checks.sh"

check 1 "AC 1: docs/v3/LAWS.md gains exactly one row, L19, right after L18 (nothing else in the file changes), saying every MLB or Baseball Savant request goes through withBtUserAgent (BT_USER_AGENT) and a 401, 403 or 451 is never retried or rerouted; its Source quotes the owner's answer (S262), its Enforced-by names the law test, its Step is @bt/functions#test, its Status enforced; scripts/backlog-vault/laws.test.ts passes"
check 2 "AC 2: the law test scans every non-test .ts file under functions/src/ for every use of the global fetch with one syntax-tree pass, failing unless each is wrapped by withBtUserAgent or in a file its NOT_MLB list names (with hosts and why), a listed file naming an MLB or Savant host fails; its planted cases (tests 'S262 AC 2') pass; the list names the files HEAD needs; a file planted under functions/src/ in a temporary worktree makes the test fail, and it passes without it"
check 3 "AC 3: tests 'S262 AC 3' drive PoliteFetch (one request per refusal, a 429 control that retries), HttpMlbStatsClient through S254's per-method table imported from one place under functions/src/test/ (never copied), and the recorder's two fetches, each with every REFUSAL_STATUSES status; a control shows the check fails on a fetch that retries a 403"
check 4 "AC 4: functions/vitest.config.ts' coverage floors are never lowered; the story's changes under functions/src/ are only tests and the shared table's move"
check 5 "AC 5: S262's Status is done: its snapshot records done"
check 6 "S262 changed no file outside its fence (plus creating scripts/verify-S262.sh and its own records), nothing else under scripts/ or test/"

# The commit S262's own changes start from: `git merge-base origin/stage HEAD` when this grader was written.
BASE=17f24a226be07ebd6e67136d2bc10bb93e9be2c1

LAWS=docs/v3/LAWS.md
LAW_TEST=functions/src/adapters/http/user-agent-law.test.ts
TABLE_DIR=functions/src/test
MLB_TEST=functions/src/adapters/http/mlb.test.ts
CONFIG=functions/vitest.config.ts

TMP="$(mktemp -d /tmp/verify-S262.XXXXXX)"
WT="$TMP/wt"
cleanup() {
	if [ -d "$WT" ]; then git worktree remove --force "$WT" >/dev/null 2>&1; fi
	git worktree prune >/dev/null 2>&1
	rm -rf "$TMP"
}
trap cleanup EXIT

story_own_changed_files S262 "$BASE" . >"$TMP/changed"

# run_tagged <check> <tag> <min tests> <file> — runs <file> (from the repository root, under functions/) filtered to the
# tests carrying <tag>, and wants at least <min> of them passing and none failing.
run_tagged() {
	local id="$1" tag="$2" min="$3" file="$4" total
	if [ ! -f "$file" ]; then
		bad "$id" "$file is missing"
		return
	fi
	if ! (cd functions && pnpm exec vitest run "${file#functions/}" -t "$tag" --reporter=json --outputFile="$TMP/r.json" >"$TMP/r.log" 2>&1); then
		bad "$id" "functions '$tag' failed:"; tail -15 "$TMP/r.log" | sed 's/^/        /'
		return
	fi
	total="$(node -e 'const r = require(process.argv[1]); process.stdout.write(String(r.numFailedTests === 0 ? r.numPassedTests : -1000))' "$TMP/r.json")"
	[ "$total" -ge "$min" ] || bad "$id" "'$tag' ran $total passing tests (want at least $min, none failing)"
}

# --- Check 1: AC 1: the law is written down ---
story_own_diff S262 "$BASE" -U0 -- "$LAWS" >"$TMP/laws.diff"
# LAWS.md as the story's own diff ends: at its shipping commit once it has one (a fix round's gate, run before the new
# completion entry is committed, still proves that commit), else the working tree.
TIP="$(story_tip S262)"
if [ -n "$TIP" ]; then git show "$TIP:$LAWS" >"$TMP/laws.md"; else cp "$LAWS" "$TMP/laws.md"; fi
added="$(grep -E '^\+' "$TMP/laws.diff" | grep -v '^+++')"
removed="$(grep -E '^-' "$TMP/laws.diff" | grep -v '^---')"
row="$(grep -E '^\| L19 \|' "$TMP/laws.md")"
if [ -z "$row" ]; then
	bad 1 "$LAWS has no L19 row"
else
	[ "$(grep -cE '^\| L19 \|' "$TMP/laws.md")" = "1" ] || bad 1 "$LAWS has more than one L19 row"
	# The own diff is each own commit's diff in turn (then the working tree's), so a later commit rewording the row shows
	# as -old +new after the first +old. Net of that, exactly the one current L19 row is added, and every line removed is
	# one the story itself added earlier: no line the base held is removed or changed.
	net="$(node -e '
		const [added, removed] = [process.argv[1], process.argv[2]].map((t) => t.split("\n").filter(Boolean).map((l) => l.slice(1)));
		const left = [...added];
		for (const line of removed)
		{
			const at = left.indexOf(line);
			if (at < 0) { console.log("REMOVED " + line); continue; }
			left.splice(at, 1);
		}
		for (const line of left) console.log("ADDED " + line);
	' "$added" "$removed")"
	[ "$(grep -c '^ADDED ' <<<"$net")" = "1" ] && [ "$(grep '^ADDED ' <<<"$net")" = "ADDED $row" ] || bad 1 "the story's own diff of $LAWS adds more than the one L19 row"
	grep -q '^REMOVED ' <<<"$net" && bad 1 "the story's own diff of $LAWS removes or changes a line: $(grep -m1 '^REMOVED ' <<<"$net" | cut -c9-)"
	prev="$(grep -B1 -E '^\| L19 \|' "$TMP/laws.md" | head -1)"
	grep -qE '^\| L18 \|' <<<"$prev" || bad 1 "L19 does not come right after L18"
	IFS='|' read -r _ id law source enforced step status _ <<<"$row"
	for w in withBtUserAgent BT_USER_AGENT 401 403 451 retried rerouted; do grep -qF "$w" <<<"$law" || bad 1 "L19's law does not say '$w'"; done
	grep -qiE 'Savant' <<<"$law" && grep -qE 'MLB' <<<"$law" || bad 1 "L19's law does not name MLB and Baseball Savant hosts"
	grep -qF 'Yes, make it a law (Recommended)' <<<"$source" || bad 1 "L19's Source does not quote the owner's answer"
	grep -qF '2026-11-28' <<<"$source" && grep -qF 'S262' <<<"$source" || bad 1 "L19's Source is not dated 2026-11-28 and attributed to S262"
	grep -qF "\`$LAW_TEST\`" <<<"$enforced" || bad 1 "L19's Enforced-by does not name \`$LAW_TEST\`"
	[ "$(xargs <<<"$step")" = '`@bt/functions#test`' ] || bad 1 "L19's Step is not \`@bt/functions#test\` (got '$(xargs <<<"$step")')"
	[ "$(xargs <<<"$status")" = "enforced" ] || bad 1 "L19's Status is not enforced"
fi
if ! (cd scripts && pnpm exec vitest run backlog-vault/laws.test.ts --reporter=json --outputFile="$TMP/laws.json" >"$TMP/laws.log" 2>&1); then
	bad 1 "scripts/backlog-vault/laws.test.ts failed:"; tail -10 "$TMP/laws.log" | sed 's/^/        /'
else
	node -e 'const r = require(process.argv[1]); const t = r.testResults.flatMap((f) => f.assertionResults); process.exit(t.some((a) => a.title.startsWith("L19:") && a.status === "passed") ? 0 : 1)' "$TMP/laws.json" || bad 1 "laws.test.ts ran no passing L19 test"
fi

# --- Check 2: AC 2: no direct fetch to MLB outside the wrapper ---
run_tagged 2 "S262 AC 2" 20 "$LAW_TEST"
if [ -f "$LAW_TEST" ]; then
	grep -qE 'from "typescript"' "$LAW_TEST" || bad 2 "the law test does not scan with the TypeScript compiler API"
	grep -qE '^const NOT_MLB\b|^export const NOT_MLB\b' "$LAW_TEST" || bad 2 "the law test has no NOT_MLB list"
	# The planted cases AC 2 names, each present in the test's own text (its string escapes undone: lint writes "\"").
	sed -e 's/\\"/"/g' "$LAW_TEST" >"$TMP/law-text"
	for planted in \
		'fetch("https://statsapi.mlb.com/api/v1/sports")' \
		'(options.fetch ?? fetch)("https://statsapi.mlb.com/api/v1/sports")' \
		'globalThis.fetch(' 'self.fetch(' 'window.fetch(' 'globalThis["fetch"](' 'self["fetch"](' \
		'{ fetch }' \
		'`${await fetch("https://statsapi.mlb.com/api/v1/sports")}`' \
		'const u = "https://statsapi.mlb.com/api/v1/sports"; fetch(u)' \
		"// don't fetch(x)" \
		'withBtUserAgent((input, init) => fetch(input, init))' \
		'fetch(request: Request): Promise<Response>' \
		'fetch?: typeof fetch' \
		'// fetch("https://statsapi.mlb.com/")' \
		'job: "fetch"' \
		'`fetch ${id}`' \
		'baseballsavant.mlb.com'; do
		grep -qF -- "$planted" "$TMP/law-text" || bad 2 "the law test has no planted case '$planted'"
	done
	# The list names the files HEAD needs (AC 2's list at 2018ff3b, checked at the story's start).
	for f in services/polite-fetch.ts scripts/backfill.ts adapters/logto/admin.ts adapters/logto/identity.ts adapters/http/chadwick-register.ts \
		adapters/cloudflare/edge-cache-purger.ts handlers/account-harness.ts scripts/deploy-cleanup-previews.ts scripts/db-copy-baseball.ts scripts/deploy-apis.ts; do
		grep -qE "^\s*\"$f\":" "$LAW_TEST" || bad 2 "NOT_MLB does not list $f"
	done
	for f in adapters/http/mlb.ts services/recorder.ts scripts/check-user-agent.ts; do
		grep -qE "^\s*\"$f\":" "$LAW_TEST" && bad 2 "NOT_MLB lists $f, which calls MLB through withBtUserAgent"
	done
fi
# The planted run: a temporary worktree at HEAD carrying the story's working-tree files, node_modules linked in.
if [ -f "$LAW_TEST" ] && git worktree add --detach "$WT" HEAD >"$TMP/wt.log" 2>&1; then
	while IFS= read -r f; do
		[ -z "$f" ] && continue
		if [ -e "$f" ]; then mkdir -p "$WT/$(dirname "$f")" && cp "$f" "$WT/$f"; else rm -f "$WT/$f"; fi
	done <"$TMP/changed"
	ln -s "$PWD/node_modules" "$WT/node_modules"
	ln -s "$PWD/functions/node_modules" "$WT/functions/node_modules"
	run_law() { (cd "$WT/functions" && ./node_modules/.bin/vitest run "${LAW_TEST#functions/}" -t "S262 AC 2" --reporter=dot >"$TMP/$1.log" 2>&1); }
	cat >"$WT/functions/src/services/planted-mlb.ts" <<-'EOF'
	/** Planted by verify-S262.sh: a direct MLB request outside the wrapper. */
	export async function planted(): Promise<Response>
	{
		return fetch("https://statsapi.mlb.com/api/v1/sports");
	}
	EOF
	if run_law planted; then
		bad 2 "the law test passed with a direct MLB fetch planted in functions/src/services/planted-mlb.ts"
	else
		grep -qF 'services/planted-mlb.ts' "$TMP/planted.log" || bad 2 "the planted run failed without naming services/planted-mlb.ts: $(tail -5 "$TMP/planted.log" | tr '\n' ' ')"
	fi
	rm -f "$WT/functions/src/services/planted-mlb.ts"
	run_law clean || bad 2 "the law test failed in the temporary worktree without the plant: $(tail -8 "$TMP/clean.log" | tr '\n' ' ')"
else
	bad 2 "could not run the planted check (no law test, or no temporary worktree: $(tail -1 "$TMP/wt.log" 2>/dev/null))"
fi

# --- Check 3: AC 3: no retry or reroute of a refusal ---
run_tagged 3 "S262 AC 3" 8 "$LAW_TEST"
defs="$(grep -rlE '^(export )?const REQUEST_METHODS\b' functions/src --include='*.ts')"
if [ "$(grep -c . <<<"$defs")" != "1" ] || [[ "$defs" != "$TABLE_DIR/"* ]]; then
	bad 3 "S254's per-method table is not defined exactly once, under $TABLE_DIR/ (found: $(tr '\n' ' ' <<<"$defs"))"
else
	mod="$(basename "${defs%.ts}")"
	grep -qE "import \{[^}]*REQUEST_METHODS[^}]*\} from \"\.\./\.\./test/$mod\.js\"" <(tr '\n' ' ' <"$MLB_TEST") || bad 3 "mlb.test.ts does not import REQUEST_METHODS from $defs"
	[ -f "$LAW_TEST" ] && { grep -qE "import \{[^}]*REQUEST_METHODS[^}]*\} from \"\.\./\.\./test/$mod\.js\"" <(tr '\n' ' ' <"$LAW_TEST") || bad 3 "the law test does not import REQUEST_METHODS from $defs"; }
fi
if [ -f "$LAW_TEST" ]; then
	grep -qE 'REFUSAL_STATUSES' "$LAW_TEST" || bad 3 "the law test does not drive REFUSAL_STATUSES"
	grep -qE '\b429\b' "$LAW_TEST" || bad 3 "the law test has no 429 control row"
	# The retry control specifically (not any toThrow, which the recorder's rejects.toThrow would satisfy): a passing test
	# named for a fetch that retries a 403, whose body asserts the check throws on it (or an it.fails of that name).
	grep -qE 'expect\(\(\) => expectNoRetry\([^;]*"retrying 403"\)\)\.toThrow\(|it\.fails\("[^"]*retries a 403' "$LAW_TEST" || bad 3 "the law test has no control asserting the check fails on a fetch that retries a 403"
	[ -s "$TMP/r.json" ] && node -e '
		const r = require(process.argv[1]);
		const hit = r.testResults.flatMap((f) => f.assertionResults).filter((a) => /control: the check fails on a fetch that retries a 403/.test(a.title));
		process.exit(hit.length === 1 && hit[0].status === "passed" ? 0 : 1);
	' "$TMP/r.json" || bad 3 "no passing 'control: the check fails on a fetch that retries a 403' test ran"
	for w in PoliteFetch HttpMlbStatsClient recordEndpoints recordSearch; do grep -qF "$w" "$LAW_TEST" || bad 3 "the law test does not drive $w"; done
fi

# --- Check 4: AC 4: coverage holds; only tests ---
for k in lines functions branches statements; do
	old="$(git show "$BASE:$CONFIG" | grep -E "^\s*$k: [0-9.]+," | tail -1 | grep -oE '[0-9.]+')"
	new="$(grep -E "^\s*$k: [0-9.]+," "$CONFIG" | tail -1 | grep -oE '[0-9.]+')"
	[ -n "$new" ] && awk -v o="$old" -v n="$new" 'BEGIN { exit !(n + 0 >= o + 0) }' || bad 4 "$CONFIG's $k floor fell from $old to ${new:-nothing}"
done
grep -E '^functions/src/' "$TMP/changed" | grep -vE '\.test\.ts$' | grep -vE "^$TABLE_DIR/" >"$TMP/product"
[ -s "$TMP/product" ] && bad 4 "S262 changed product code under functions/src/: $(head -1 "$TMP/product")"

# --- Check 5: AC 5: Status done ---
[ "$(story_snapshot_status S262)" = "done" ] || bad 5 "S262's snapshot does not record Status done"

# --- Check 6: fence ---
fence='^(functions/src/|functions/vitest\.config\.ts$|docs/v3/LAWS\.md$|docs/v3/backlog/|docs/v3/audit/|changelog\.d/S262\.md$|scripts/verify-S262\.sh$)'
while IFS= read -r f; do
	[ -z "$f" ] && continue
	grep -qE "$fence" <<<"$f" || bad 6 "outside the fence: $f"
done <"$TMP/changed"
own_added="$(story_own_diff S262 "$BASE" --name-status --diff-filter=A -- scripts/verify-S262.sh)"
[ -n "$own_added" ] || [ -n "$(git ls-files --others --exclude-standard -- scripts/verify-S262.sh)" ] || bad 6 "scripts/verify-S262.sh was not created by S262"
grep -E '^(scripts|test)/' "$TMP/changed" | grep -vxF 'scripts/verify-S262.sh' | grep -q . && bad 6 "S262 changed a file under scripts/ or test/: $(grep -E '^(scripts|test)/' "$TMP/changed" | grep -vxF 'scripts/verify-S262.sh' | head -1)"

report "verify-S262"
exit $?
