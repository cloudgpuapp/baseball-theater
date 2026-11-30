#!/usr/bin/env bash
# Grader for backlog story S203 — the Plays room's rows lead with what happened: one row timeline and
# one runs count in the domain (each run that scores during an at-bat its own row), Runs grouped under
# half-inning headers naming the batting team, one play row for the inning view and Runs (MLB's event
# as its title, its description in full under it, the pitcher, pitch count, outs, runs and score on its
# right), Hide Scores masking the runs and score, and game-rooms A9's frames captured for the owner's
# design match.
# Contract: frame note 00, "Verify-script contract" (docs/v3/backlog/frame/).
# No network. No writes outside /tmp. Does its own checking (never `pnpm verify`); runs only the
# story-scoped Vitest files named below, once per unit, and reads each test's result by name, plus the
# e2e unit's typecheck (AC 5).

set -uo pipefail
cd "$(dirname "$0")/.."

# shellcheck source=lib/checks.sh
source "$(dirname "$0")/lib/checks.sh"

check 1 "AC 1: playRows, runsOnRow and scoringRowsByHalfInning in packages/domain/src/plays-room.ts, each unit case named 'S203 AC 1' passing; scoringPlays deleted (no 'scoringPlays(' in non-test files under packages/domain/ or web/src/)"
check 2 "AC 2: Runs headers 'Top 3 · <full team name>' through one domain label function in inning.ts (tested 'S203 AC 2'); RTL 'S203 AC 2' on the fixture game: the exact headers, no inning tag on a row"
check 3 "AC 3: ClosedRow and OpenHeader gone, one PlayRow component rendered once for both views, no shortPlayerName in PlaysPanel.tsx; RTL 'S203 AC 3' (inning view, Runs, no short names); VideoPlayLinks.test.tsx unchanged and passing"
check 4 "AC 4: an action row is its own row with its own open value: RTL 'S203 AC 4' in the inning view and in Runs (one pitch view, its at-bat's row closed)"
check 5 "AC 5: web/src/test/scoring-action.ts has no imports, its test 'S203 AC 5' passes, e2e/design/S203.spec.ts imports it by relative path, and pnpm --filter @bt/e2e typecheck exits 0"
check 6 "AC 6: RTL 'S203 AC 6' for a play opening in the inning view, a play link (?play=) and a scoring play under its half-inning header in Runs"
check 7 "AC 7: RTL 'S203 AC 7' with Hide Scores on, inning view and Runs (action rows included): a single '–' through HiddenValue, the descriptions present"
check 8 "AC 8: RTL 'S203 AC 8': no '5th inning' heading with the 5th chosen; Runs' heading present"
check 9 "AC 9: e2e/design/S203.spec.ts captures the twelve A9 frames under docs/v3/design-checks/S203/ at their pairing widths (390 / 768 / 1200)"
check 10 "AC 10: S203's Status is done: its snapshot fragment records done"
check 11 "S203 changed no file outside its fence (plus creating scripts/verify-S203.sh and its own records)"

# The commit S203's own changes start from: origin/stage when this grader was written.
BASE=23aa94b218f647745ee375021e5f1c32f8916d86

TMP="$(mktemp -d /tmp/verify-S203.XXXXXX)"
trap 'rm -rf "$TMP"' EXIT

# run_vitest <unit dir> <out name> <test files…> — runs the files present, once, into $TMP/<out name>.json.
run_vitest() {
	local dir="$1" out="$2" present=() t
	shift 2
	for t in "$@"; do [ -f "$dir/$t" ] && present+=("$t"); done
	[ "${#present[@]}" -gt 0 ] || return 0
	(cd "$dir" && pnpm exec vitest run "${present[@]}" --reporter=json --outputFile="$TMP/$out.json" >"$TMP/$out.log" 2>&1)
}
run_vitest packages/domain domain src/plays-room.test.ts src/inning.test.ts
run_vitest web web src/components/pitch/PlaysPanel.test.tsx src/test/scoring-action.test.ts src/components/videos/VideoPlayLinks.test.tsx

# passed_in <json> <file-suffix> <regex> — at least one test in a file ending <file-suffix> whose full name
# matches ran, and every such test passed.
passed_in() {
	[ -f "$TMP/$1.json" ] || return 1
	node -e '
		const r = require(process.argv[1]);
		const re = new RegExp(process.argv[3]);
		const hit = r.testResults.filter((f) => f.name.endsWith(process.argv[2])).flatMap((f) => f.assertionResults).filter((t) => re.test(t.fullName));
		process.exit(hit.length > 0 && hit.every((t) => t.status === "passed") ? 0 : 1);
	' "$TMP/$1.json" "$2" "$3"
}

# all_passed_in <json> <file-suffix> — the file ran at least one test and every test in it passed.
all_passed_in() {
	[ -f "$TMP/$1.json" ] || return 1
	node -e '
		const r = require(process.argv[1]);
		const tests = r.testResults.filter((f) => f.name.endsWith(process.argv[2])).flatMap((f) => f.assertionResults);
		process.exit(tests.length > 0 && tests.every((t) => t.status === "passed") ? 0 : 1);
	' "$TMP/$1.json" "$2"
}

# code_lines <file> — the file without its comment lines (those starting, after indentation, with //, /* or *).
code_lines() {
	grep -vE '^[[:space:]]*(//|/\*|\*)' "$1" || true
}

ROOM=packages/domain/src/plays-room.ts
DT=src/plays-room.test.ts
PP=components/pitch/PlaysPanel.test.tsx
PANEL=web/src/components/pitch/PlaysPanel.tsx

# --- Check 1: the timeline and the runs count ---
for fn in playRows runsOnRow scoringRowsByHalfInning; do
	[ -f "$ROOM" ] && code_lines "$ROOM" | grep -E "export function $fn\(" >/dev/null || bad 1 "$ROOM exports no function $fn"
done
# One passing test per case AC 1 lists, each named 'S203 AC 1 <case>'.
for c in "game order" "two scoring plays in one half-inning" "scoreless half between" "extra-inning walk-off" "no score" "first at-bat" \
	"previous row with no score" "wild-pitch run then a scoreless result" "wild-pitch run then a scoring single" "two scoring actions" \
	"action scoring two runs" "isScoringPlay at-bat whose only run came on an action" "stored before S266" "in progress" \
	"isScoringPlay action at the score before it" "B794"; do
	passed_in domain "$DT" "S203 AC 1 $c" || bad 1 "no passing 'S203 AC 1 $c' test in packages/domain/$DT"
done
left="$(git grep --untracked -n 'scoringPlays(' -- packages/domain web/src | grep -vE '\.test\.tsx?:' || true)"
[ -z "$left" ] || bad 1 "scoringPlays( is still called or defined: ${left%%$'\n'*}"
[ -z "$(git grep --untracked -n 'scoringPlays' -- packages/domain/src/plays-room.test.ts || true)" ] || bad 1 "scoringPlays' test is still in plays-room.test.ts"

# --- Check 2: Runs headers ---
INNING=packages/domain/src/inning.ts
code_lines "$INNING" | grep -E 'export function halfInningTeamLabel\(' >/dev/null || bad 2 "$INNING has no halfInningTeamLabel beside halfInningLabel"
passed_in domain src/inning.test.ts "S203 AC 2" || bad 2 "no passing 'S203 AC 2' test in packages/domain/src/inning.test.ts"
[ -f "$PANEL" ] && grep -F 'halfInningTeamLabel(' "$PANEL" >/dev/null || bad 2 "$PANEL does not label Runs' headers through halfInningTeamLabel"
passed_in web "$PP" "S203 AC 2" || bad 2 "no passing 'S203 AC 2' test in web/src/$PP"

# --- Check 3: one play row, outcome first ---
if [ -f "$PANEL" ]; then
	grep -E '\b(ClosedRow|OpenHeader)\b' "$PANEL" >/dev/null && bad 3 "$PANEL still has ClosedRow or OpenHeader"
	code_lines "$PANEL" | grep -E '^function PlayRow\(' >/dev/null || bad 3 "$PANEL defines no PlayRow component"
	uses="$(code_lines "$PANEL" | grep -c '<PlayRow ' || true)"
	[ "$uses" = "1" ] || bad 3 "$PANEL renders <PlayRow from $uses places, not one serving both views"
	grep -F 'shortPlayerName' "$PANEL" >/dev/null && bad 3 "$PANEL still shortens names through shortPlayerName"
fi
for c in "inning view" "Runs" "no shortened name"; do
	passed_in web "$PP" "S203 AC 3 $c" || bad 3 "no passing 'S203 AC 3 $c' test in web/src/$PP"
done
[ -z "$(story_own_changed_files S203 "$BASE" web/src/components/videos/VideoPlayLinks.test.tsx)" ] || bad 3 "web/src/components/videos/VideoPlayLinks.test.tsx was changed"
all_passed_in web components/videos/VideoPlayLinks.test.tsx || bad 3 "B422's web/src/components/videos/VideoPlayLinks.test.tsx did not all pass"

# --- Check 4: an action row of its own ---
for c in "inning view" "Runs"; do
	passed_in web "$PP" "S203 AC 4 $c" || bad 4 "no passing 'S203 AC 4 $c' test in web/src/$PP"
done

# --- Check 5: the constructed game ---
SA=web/src/test/scoring-action.ts
if [ ! -f "$SA" ]; then
	bad 5 "$SA missing"
else
	grep -E '^[[:space:]]*(import|export .* from)\b' "$SA" >/dev/null && bad 5 "$SA imports something"
fi
passed_in web test/scoring-action.test.ts "S203 AC 5" || bad 5 "no passing 'S203 AC 5' test in web/src/test/scoring-action.test.ts"
SPEC=e2e/design/S203.spec.ts
if [ -f "$SPEC" ]; then
	grep -F '../../web/src/test/scoring-action.ts' "$SPEC" >/dev/null || bad 5 "$SPEC does not import ../../web/src/test/scoring-action.ts"
	grep -F 'page.route' "$SPEC" >/dev/null || bad 5 "$SPEC serves no route (page.route) for the constructed game"
else
	bad 5 "$SPEC missing"
fi
pnpm --filter @bt/e2e typecheck >"$TMP/e2e-typecheck.log" 2>&1 || bad 5 "pnpm --filter @bt/e2e typecheck failed: $(tail -n 3 "$TMP/e2e-typecheck.log" | tr '\n' ' ')"

# --- Check 6: still opens ---
for c in "inning view" "play link" "Runs"; do
	passed_in web "$PP" "S203 AC 6 $c" || bad 6 "no passing 'S203 AC 6 $c' test in web/src/$PP"
done

# --- Check 7: Hide Scores ---
for c in "inning view" "Runs"; do
	passed_in web "$PP" "S203 AC 7 $c" || bad 7 "no passing 'S203 AC 7 $c' test in web/src/$PP"
done
[ -f "$PANEL" ] && grep -F '<HiddenValue kind="score"' "$PANEL" >/dev/null || bad 7 "$PANEL masks nothing through HiddenValue"

# --- Check 8: no inning heading ---
passed_in web "$PP" "S203 AC 8" || bad 8 "no passing 'S203 AC 8' test in web/src/$PP"

# --- Check 9: captures ---
D=docs/v3/design-checks/S203
png_dim() { node -e 'const b=require("fs").readFileSync(process.argv[1]);process.stdout.write(String(b.readUInt32BE(16)))' "$1"; }
for frame in plays-innings-{mobile,medium,desktop} plays-innings-hidden-{mobile,medium,desktop} plays-scoring-grouped-{mobile,medium,desktop} plays-scoring-grouped-hidden-{mobile,medium,desktop}; do
	case "$frame" in *-mobile) want=390 ;; *-medium) want=768 ;; *-desktop) want=1200 ;; esac
	f="$D/$frame.png"
	if [ ! -f "$f" ]; then
		bad 9 "$f missing"
		continue
	fi
	[ "$(png_dim "$f")" = "$want" ] || bad 9 "$f is $(png_dim "$f")px wide, not $want"
done

# --- Check 10: Status done ---
[ "$(story_snapshot_status S203)" = "done" ] || bad 10 "S203's snapshot does not record Status done"

# --- Check 11: fence ---
fence='^(packages/domain/|web/src/|web/vitest\.config\.ts$|e2e/design/|docs/v3/design-checks/|docs/v3/backlog/|docs/v3/audit/|changelog\.d/S203\.md$|scripts/verify-S203\.sh$)'
while IFS= read -r f; do
	[ -z "$f" ] && continue
	grep -E "$fence" <<<"$f" >/dev/null || bad 11 "outside the fence: $f"
done < <(story_own_changed_files S203 "$BASE" .)
own_added="$(story_own_diff S203 "$BASE" --name-status --diff-filter=A -- scripts/verify-S203.sh)"
[ -n "$own_added" ] || [ -n "$(git ls-files --others --exclude-standard -- scripts/verify-S203.sh)" ] || bad 11 "scripts/verify-S203.sh was not created by S203"

report "verify-S203"
exit $?
