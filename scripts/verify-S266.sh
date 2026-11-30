#!/usr/bin/env bash
# Grader for story S266 — a run that scores during an at-bat (a wild pitch, a passed ball, a steal of home, a balk)
# reaches BT: `AtBat.actions` in the domain, kept by the live mapper against the running score, served additively and
# stored as part of the game. A commit-time proof of this story (S84). Contract: frame note 00, "Verify-script contract"
# (docs/v3/backlog/frame/).
# No network. No writes outside /tmp. Does its own checking (never `pnpm verify`); runs only the story-scoped Vitest
# files named below.

set -uo pipefail
cd "$(dirname "$0")/.."

# shellcheck source=lib/checks.sh
source "$(dirname "$0")/lib/checks.sh"

check 1 "AC 1: AtBat in packages/domain/src/plays.ts has an optional actions?: AtBatAction[]; AtBatAction carries index, actionPlayId (string | null), event, eventType, description, awayScore and homeScore (number, never null) and outs (number | null); its comment cites A9's Runs rule, the owner's 'Its own row (Recommended)' and the keep rule; pnpm --filter @bt/domain typecheck exits 0"
check 2 "AC 2: the mapper keeps a non-pitch event against the running score carried from the caller (mapLiveFeed no longer maps allPlays with .map(mapAtBat); mapAtBat takes the score before the at-bat); the table tests 'S266 AC 2' in functions/src/mappers/live.test.ts pass (at least 10, one per listed case)"
check 3 "AC 3: no served fixture changes: the story's own diff touches nothing under fixtures/, and functions/src/services/fixture-823823.test.ts passes unchanged"
check 4 "AC 4: the spec's AtBat carries actions as an optional array of AtBatAction; the committed spec is current (api:spec --check), web/src/api/generated/ equals a fresh codegen and names actions?:, and pnpm api:breaking exits 0"
check 5 "AC 5: stored games round-trip: the tests 'S266 AC 5' in functions/src/adapters/postgres/repos.contract.test.ts pass (at least 2: a game with actions reads back with them; one stored before, with none, reads as none)"
check 6 "AC 6: S266's Status is done: its snapshot records done"
check 7 "S266 changed no file outside its fence (plus creating scripts/verify-S266.sh and its own records), nothing else under scripts/ or test/"

# The commit S266's own changes start from: `git merge-base origin/stage HEAD` when this grader was written.
BASE=e8cbbd23116c48a8d90682b3758ee93adecde534

TMP="$(mktemp -d /tmp/verify-S266.XXXXXX)"
trap 'rm -rf "$TMP"' EXIT
PT=packages/domain/src/plays.ts
LV=functions/src/mappers/live.ts
SPEC=openapi/bt-api.v1.json
GEN=web/src/api/generated/bt-api.v1.ts

story_own_changed_files S266 "$BASE" . >"$TMP/changed"

# run_tagged <check> <dir> <file> <tag> <min> — runs <file> in <dir> filtered to tests naming <tag>; wants at least
# <min> passing and none failing.
run_tagged() {
	local id="$1" dir="$2" file="$3" tag="$4" min="$5" got
	if [ ! -f "$dir/$file" ]; then
		bad "$id" "$dir/$file missing"
		return
	fi
	rm -f "$TMP/r.json"
	if ! (cd "$dir" && pnpm exec vitest run "$file" -t "$tag" --coverage.enabled=false --reporter=json --outputFile="$TMP/r.json" >"$TMP/r.log" 2>&1); then
		bad "$id" "$dir/$file '$tag' failed:"; tail -15 "$TMP/r.log" | sed 's/^/        /'
		return
	fi
	got="$(node -e 'const r = require(process.argv[1]); process.stdout.write(String(r.numFailedTests === 0 ? r.numPassedTests : -1))' "$TMP/r.json")"
	[ "$got" -ge "$min" ] || bad "$id" "$dir/$file ran $got passing '$tag' tests (want at least $min, none failing)"
}

# code_only <file> — the file with its comments removed (block comments, and line comments not inside a URL).
code_only() {
	node -e '
		const s = require("node:fs").readFileSync(process.argv[1], "utf8");
		process.stdout.write(s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1"));
	' "$1" 2>/dev/null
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

# --- Check 1: AC 1: one type, in the domain ---
code_only "$PT" >"$TMP/pt.code"
node -e '
	const s = require("node:fs").readFileSync(process.argv[1], "utf8");
	const body = (name) =>
	{
		const m = s.match(new RegExp("export type " + name + " = \\{([\\s\\S]*?)\\n\\};"));
		return m ? m[1] : null;
	};
	const atBat = body("AtBat");
	if (!atBat) { console.log("no AtBat type"); process.exit(1); }
	if (!/^\s*actions\?: AtBatAction\[\];/m.test(atBat)) { console.log("AtBat has no optional actions?: AtBatAction[]"); process.exit(1); }
	const action = body("AtBatAction");
	if (!action) { console.log("no exported AtBatAction type"); process.exit(1); }
	const want = {
		index: "number",
		actionPlayId: "string \\| null",
		event: "string",
		eventType: "string",
		description: "string",
		awayScore: "number",
		homeScore: "number",
		outs: "number \\| null",
	};
	for (const [field, type] of Object.entries(want))
	{
		if (!new RegExp("^\\s*" + field + ": " + type + ";", "m").test(action)) { console.log("AtBatAction has no " + field + ": " + type.replace(/\\\\/g, "")); process.exit(1); }
	}
' "$TMP/pt.code" >"$TMP/pt.log" 2>&1 || bad 1 "$PT: $(cat "$TMP/pt.log")"
doc="$(doc_before "$PT" '^export type AtBatAction = ')"
grep -F 'A9' <<<"$doc" >/dev/null || bad 1 "AtBatAction's comment does not cite A9"
grep -F 'Its own row (Recommended)' <<<"$doc" >/dev/null || bad 1 "AtBatAction's comment does not quote the owner's 'Its own row (Recommended)'"
grep -F 'isScoringPlay' <<<"$doc" >/dev/null || bad 1 "AtBatAction's comment does not state the keep rule (isScoringPlay or a score above the running score)"
grep -iF 'running score' <<<"$doc" >/dev/null || bad 1 "AtBatAction's comment does not state the keep rule's running score"
(pnpm --filter @bt/domain typecheck >"$TMP/tc.log" 2>&1) || { bad 1 "pnpm --filter @bt/domain typecheck failed:"; tail -5 "$TMP/tc.log" | sed 's/^/        /'; }

# --- Check 2: AC 2: which events are kept ---
code_only "$LV" >"$TMP/lv.code"
grep -E 'allPlays\.map\(mapAtBat\)' "$TMP/lv.code" >/dev/null && bad 2 "$LV still maps allPlays with .map(mapAtBat), carrying no running score"
grep -E '^export function mapAtBat\(play: LiveGamePlay, [a-zA-Z]+' "$TMP/lv.code" >/dev/null || bad 2 "$LV's mapAtBat does not take the score before the at-bat as its second parameter"
grep -E 'actionPlayId' "$TMP/lv.code" >/dev/null || bad 2 "$LV does not read actionPlayId"
run_tagged 2 functions "src/mappers/live.test.ts" "S266 AC 2" 10

# --- Check 3: AC 3: no served fixture changes ---
grep -E '^fixtures/' "$TMP/changed" >"$TMP/fx"
[ -s "$TMP/fx" ] && bad 3 "S266 changes a fixture: $(head -1 "$TMP/fx")"
story_own_diff S266 "$BASE" --name-only -- functions/src/services/fixture-823823.test.ts >"$TMP/fx-test"
[ -s "$TMP/fx-test" ] && bad 3 "S266 changes functions/src/services/fixture-823823.test.ts"
if (cd functions && pnpm exec vitest run src/services/fixture-823823.test.ts --coverage.enabled=false >"$TMP/fx.log" 2>&1); then
	:
else
	bad 3 "functions/src/services/fixture-823823.test.ts failed:"; tail -15 "$TMP/fx.log" | sed 's/^/        /'
fi

# --- Check 4: AC 4: the API change is additive ---
node -e '
	const s = require("./'"$SPEC"'");
	const a = s.components?.schemas?.AtBat;
	const p = a?.properties?.actions;
	if (!p || p.type !== "array" || p.items?.$ref !== "#/components/schemas/AtBatAction") { console.log("AtBat.actions is " + JSON.stringify(p) + " (want an array of AtBatAction)"); process.exit(1); }
	if ((a.required ?? []).includes("actions")) { console.log("AtBat lists actions as required"); process.exit(1); }
	const x = s.components?.schemas?.AtBatAction;
	if (!x) { console.log("no AtBatAction schema"); process.exit(1); }
	for (const f of ["index", "actionPlayId", "event", "eventType", "description", "awayScore", "homeScore", "outs"])
	{
		if (!x.properties?.[f]) { console.log("AtBatAction has no " + f); process.exit(1); }
	}
' >"$TMP/spec.log" 2>&1 || bad 4 "$(cat "$TMP/spec.log")"
(pnpm -s api:spec --check >"$TMP/s.log" 2>&1) || { bad 4 "the committed spec is stale (pnpm api:spec --check):"; tail -5 "$TMP/s.log" | sed 's/^/        /'; }
if (cd web && node src/api/codegen.ts "$TMP/gen" >"$TMP/g.log" 2>&1); then
	cmp -s "$TMP/gen/$(basename "$GEN")" "$GEN" || bad 4 "$GEN differs from a fresh codegen (pnpm api:types)"
else
	bad 4 "codegen failed: $(tail -3 "$TMP/g.log" | tr '\n' ' ')"
fi
grep -E 'actions\?: components\["schemas"\]\["AtBatAction"\]\[\]' "$GEN" >/dev/null || bad 4 "$GEN does not name actions?: AtBatAction[]"
(pnpm -s api:breaking >"$TMP/b.log" 2>&1) || { bad 4 "pnpm api:breaking failed:"; tail -5 "$TMP/b.log" | sed 's/^/        /'; }

# --- Check 5: AC 5: stored games round-trip ---
run_tagged 5 functions "src/adapters/postgres/repos.contract.test.ts" "S266 AC 5" 2

# --- Check 6: AC 6: Status done ---
[ "$(story_snapshot_status S266)" = "done" ] || bad 6 "S266's snapshot does not record Status done"

# --- Check 7: fence ---
fence='^(packages/domain/|functions/src/|openapi/|web/src/api/generated/|docs/v3/backlog/|docs/v3/audit/|changelog\.d/|scripts/verify-S266\.sh$)'
while IFS= read -r f; do
	[ -z "$f" ] && continue
	grep -E "$fence" <<<"$f" >/dev/null || bad 7 "outside the fence: $f"
done <"$TMP/changed"
own_added="$(story_own_diff S266 "$BASE" --name-status --diff-filter=A -- scripts/verify-S266.sh)"
[ -n "$own_added" ] || [ -n "$(git ls-files --others --exclude-standard -- scripts/verify-S266.sh)" ] || bad 7 "scripts/verify-S266.sh was not created by S266"
grep -E '^(scripts|test)/' "$TMP/changed" | grep -vxF 'scripts/verify-S266.sh' >"$TMP/scripts" || true
[ -s "$TMP/scripts" ] && bad 7 "S266 changed a file under scripts/ or test/: $(head -1 "$TMP/scripts")"

report "verify-S266"
exit $?
