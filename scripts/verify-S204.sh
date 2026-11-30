#!/usr/bin/env bash
# Grader for backlog story S204 — one pitch view (game-rooms A9's `pitch-view`) in the Plays and Live rooms:
# an opened at-bat ends its replay with no pitch chosen, a chosen pitch dims the rest (list, zone, canvas
# flights) and the side-and-top view draws its flight alone (every pitch's flight with none chosen), the side
# and top views open together from one link, the pitch list sits right of a 326px left column at medium and
# desktop, the pitch row is A9's `pitch-accordion-row` (no four-column grid), Live keeps its newest pitch open
# by the owner's three states, the render-count budgets and `pnpm size` hold, and A9's frames are captured for
# the owner's design match.
# Contract: frame note 00, "Verify-script contract" (docs/v3/backlog/frame/).
# No network. No writes outside /tmp. Does its own checking (never `pnpm verify`); runs only the story-scoped
# Vitest files named below, once, and reads each test's result by name, plus `pnpm size` (AC 8). AC 4's
# browser measurement is CI's `flows` job (e2e/flows/); this checks the spec holds the named test.

set -uo pipefail
cd "$(dirname "$0")/.."

# shellcheck source=lib/checks.sh
source "$(dirname "$0")/lib/checks.sh"

check 1 "AC 1: RTL 'S204 AC 1' through PlaysPanel (autoplay and transition end fired): no row expanded, no pitch chosen, Animate pitch disabled, the opened side-and-top view drawing one flight per pitch; PitchTrajectoryView takes several pitches"
check 2 "AC 2: RTL 'S204 AC 2' on the list rows (data-dimmed), the zone's .bt-pitch-dot opacity and the trajectory view's one flight; drawFlights exported from StrikeZoneChart.tsx and unit-tested ('S204 AC 2 drawFlights': unchosen 0.55, chosen 1)"
check 3 "AC 3: RTL 'S204 AC 3': one toggle labelled 'Show side and top views' / 'Hide side and top views' opening and closing both charts; no separate Side view / Top view links"
check 4 "AC 4: RTL 'S204 AC 4' for the stacked (mobile) and split (medium, desktop) structure; AtBatViewer has no maw={420} and its comment names A9; e2e/flows/ holds the test 'S204 AC 4 split layout keeps its height'"
check 5 "AC 5: RTL 'S204 AC 5' at mobile and medium (Spin rate, Break as 'in (H) · in (V)', Release point, Zone, Result detail, the speed in MPH); no pitch-detail-grid or SimpleGrid left in PitchSequence or any test"
check 6 "AC 6: web/src/components/pitch/PitchView.tsx exports PitchView; AtBatViewer.tsx and LiveRoom.tsx render <PitchView and not PitchTheater, PitchSequence or MatchupCards directly; Live passes headshots; one definition of each component under web/src/"
check 7 "AC 7: RTL 'S204 AC 7 <case>' on LiveRoom for each of the eleven listed cases, the mobile list with no 'Pitch sequence' heading, and the side-and-top view closed at every pairing"
check 8 "AC 8: the Live room's render-count tests (LiveRoom.test.tsx, GamePage.live.test.tsx) pass, and pnpm size exits 0"
check 9 "AC 9: e2e/design/S204.spec.ts imports stubLiveGame from ./helpers.js and captures the eight frames under docs/v3/design-checks/S204/ at their pairing widths (390 / 768 / 1200)"
check 10 "AC 10: S204's Status is done: its snapshot fragment records done"
check 11 "S204 changed no file outside its fence (plus creating scripts/verify-S204.sh and its own records)"

# The commit S204's own changes start from: origin/stage when this grader was written.
BASE=59cc15e3ffefe84e69a267f13fbc3b8816f2bc59

TMP="$(mktemp -d /tmp/verify-S204.XXXXXX)"
trap 'rm -rf "$TMP"' EXIT

# run_vitest <unit dir> <out name> <test files…> — runs the files present, once, into $TMP/<out name>.json.
run_vitest() {
	local dir="$1" out="$2" present=() t
	shift 2
	for t in "$@"; do [ -f "$dir/$t" ] && present+=("$t"); done
	[ "${#present[@]}" -gt 0 ] || return 0
	(cd "$dir" && pnpm exec vitest run "${present[@]}" --reporter=json --outputFile="$TMP/$out.json" >"$TMP/$out.log" 2>&1)
}
run_vitest web web src/components/pitch/PlaysPanel.test.tsx src/components/pitch/pitch.test.tsx src/components/pitch/PitchView.test.tsx \
	src/components/game/LiveRoom.test.tsx src/pages/GamePage.live.test.tsx

# passed_in <file-suffix> <regex> — at least one test in a file ending <file-suffix> whose full name matches
# ran, and every such test passed.
passed_in() {
	[ -f "$TMP/web.json" ] || return 1
	node -e '
		const r = require(process.argv[1]);
		const re = new RegExp(process.argv[3]);
		const hit = r.testResults.filter((f) => f.name.endsWith(process.argv[2])).flatMap((f) => f.assertionResults).filter((t) => re.test(t.fullName));
		process.exit(hit.length > 0 && hit.every((t) => t.status === "passed") ? 0 : 1);
	' "$TMP/web.json" "$1" "$2"
}

# all_passed_in <file-suffix> — the file ran at least one test and every test in it passed.
all_passed_in() {
	[ -f "$TMP/web.json" ] || return 1
	node -e '
		const r = require(process.argv[1]);
		const tests = r.testResults.filter((f) => f.name.endsWith(process.argv[2])).flatMap((f) => f.assertionResults);
		process.exit(tests.length > 0 && tests.every((t) => t.status === "passed") ? 0 : 1);
	' "$TMP/web.json" "$1"
}

# code_lines <file> — the file without its comment lines (those starting, after indentation, with //, /* or *).
code_lines() {
	[ -f "$1" ] || return 0
	grep -vE '^[[:space:]]*(//|/\*|\*)' "$1" || true
}

P=web/src/components/pitch
PP=components/pitch/PlaysPanel.test.tsx
PT=components/pitch/pitch.test.tsx
PV=components/pitch/PitchView.test.tsx
LR=components/game/LiveRoom.test.tsx

# --- Check 1: no pitch chosen at first ---
passed_in "$PP" "S204 AC 1" || bad 1 "no passing 'S204 AC 1' test in web/src/$PP"
code_lines "$P/PitchTrajectoryView.tsx" | grep -E '\bpitches\b' >/dev/null || bad 1 "$P/PitchTrajectoryView.tsx takes no list of pitches (its several-pitch mode)"

# --- Check 2: one chosen, the rest dimmed ---
for c in "list" "zone" "drawFlights" "trajectory"; do
	passed_in "" "S204 AC 2 $c" || bad 2 "no passing 'S204 AC 2 $c' test"
done
code_lines "$P/StrikeZoneChart.tsx" | grep -E '^export function drawFlights\(' >/dev/null || bad 2 "$P/StrikeZoneChart.tsx does not export drawFlights"
grep -F 'data-dimmed' "$P/PitchSequence.tsx" >/dev/null 2>&1 || bad 2 "$P/PitchSequence.tsx marks no row data-dimmed"

# --- Check 3: one trajectory view ---
passed_in "" "S204 AC 3" || bad 3 "no passing 'S204 AC 3' test"
for label in "Show side and top views" "Hide side and top views"; do
	grep -rF "$label" "$P" --include='*.tsx' --exclude='*.test.tsx' >/dev/null || bad 3 "no component under $P reads '$label'"
done
grep -E 'label: "(Side|Top) view"' "$P/PitchTheater.tsx" >/dev/null 2>&1 && bad 3 "$P/PitchTheater.tsx still has separate Side view / Top view links"

# --- Check 4: the layout ---
for c in "stacked" "split medium" "split desktop"; do
	passed_in "$PV" "S204 AC 4 $c" || bad 4 "no passing 'S204 AC 4 $c' test in web/src/$PV"
done
grep -F 'maw={420}' "$P/AtBatViewer.tsx" >/dev/null && bad 4 "$P/AtBatViewer.tsx still sets maw={420}"
grep -F 'A9' "$P/AtBatViewer.tsx" >/dev/null || bad 4 "$P/AtBatViewer.tsx's doc comment does not name A9"
grep -F 'keep their mobile width' "$P/AtBatViewer.tsx" | grep -vF 'A9' >/dev/null && bad 4 "$P/AtBatViewer.tsx's comment still states the mobile-width rule as current"
grep -rlF 'S204 AC 4 split layout keeps its height' e2e/flows >/dev/null 2>&1 || bad 4 "no e2e/flows spec holds the test 'S204 AC 4 split layout keeps its height'"

# --- Check 5: the pitch row as ratified ---
for c in "mobile" "medium"; do
	passed_in "$PT" "S204 AC 5 $c" || bad 5 "no passing 'S204 AC 5 $c' test in web/src/$PT"
done
left="$(git grep --untracked -n 'pitch-detail-grid' -- web/src || true)"
[ -z "$left" ] || bad 5 "pitch-detail-grid is still named: ${left%%$'\n'*}"
grep -F 'SimpleGrid' "$P/PitchSequence.tsx" >/dev/null && bad 5 "$P/PitchSequence.tsx still lays the detail out as a grid"

# --- Check 6: one pitch view in both rooms ---
code_lines "$P/PitchView.tsx" | grep -E '^export function PitchView\(' >/dev/null || bad 6 "$P/PitchView.tsx does not export function PitchView"
for f in "$P/AtBatViewer.tsx" web/src/components/game/LiveRoom.tsx; do
	code_lines "$f" | grep -F '<PitchView' >/dev/null || bad 6 "$f does not render <PitchView"
	code_lines "$f" | grep -E '<(PitchTheater|PitchSequence|MatchupCards)\b' >/dev/null && bad 6 "$f still renders PitchTheater, PitchSequence or MatchupCards itself"
done
code_lines web/src/components/game/LiveRoom.tsx | grep -E '<PitchView[^>]*\bheadshots\b|^\s*headshots\b' >/dev/null || bad 6 "LiveRoom.tsx does not turn the pitch view's headshots on"
code_lines "$P/AtBatViewer.tsx" | grep -E '\bheadshots\b' >/dev/null && bad 6 "AtBatViewer.tsx turns headshots on"
for comp in PitchView PitchTheater PitchSequence MatchupCards; do
	n="$(git grep --untracked -nE "function $comp\(|const $comp = " -- 'web/src/*.tsx' 'web/src/*.ts' | grep -cvE '\.test\.tsx?:' || true)"
	[ "$n" = "1" ] || bad 6 "$n definitions of $comp under web/src/, not one"
done

# --- Check 7: Live keeps its newest pitch open ---
for c in "Default, then an arrival" "Older, then an arrival" "Older, then reopening the newest" "Older, then a new batter" \
	"Older, then unmount and mount" "Default, then closing the open pitch, then two arrivals" "Closed, then opening an older pitch, then an arrival" \
	"Closed, then opening an older pitch, then closing it" "Closed, then a new batter" "Closed, then opening the newest" "Closed, then unmount and mount" \
	"no Pitch sequence heading at mobile" "side-and-top view starts closed at every pairing"; do
	passed_in "$LR" "S204 AC 7 $c" || bad 7 "no passing 'S204 AC 7 $c' test in web/src/$LR"
done

# --- Check 8: budgets ---
passed_in "$LR" "render count" || bad 8 "the Live room's render-count test in web/src/$LR did not pass"
all_passed_in pages/GamePage.live.test.tsx || bad 8 "web/src/pages/GamePage.live.test.tsx did not all pass"
pnpm -s size >"$TMP/size.log" 2>&1 || bad 8 "pnpm size fails: $(tail -n 4 "$TMP/size.log" | tr '\n' ' ')"

# --- Check 9: captures ---
SPEC=e2e/design/S204.spec.ts
if [ -f "$SPEC" ]; then
	grep -zoE 'import \{[^}]*\bstubLiveGame\b[^}]*\} from "\./helpers\.js"' "$SPEC" >/dev/null || bad 9 "$SPEC does not import stubLiveGame from ./helpers.js"
else
	bad 9 "$SPEC missing"
fi
D=docs/v3/design-checks/S204
png_dim() { node -e 'const b=require("fs").readFileSync(process.argv[1]);process.stdout.write(String(b.readUInt32BE(16)))' "$1"; }
for frame in plays-atbat-{mobile,medium,desktop} plays-atbat-pitch-{mobile,medium,desktop} live-newpitch-mobile live-newpitch-kept-mobile; do
	case "$frame" in *-mobile) want=390 ;; *-medium) want=768 ;; *-desktop) want=1200 ;; esac
	f="$D/$frame.png"
	if [ ! -f "$f" ]; then
		bad 9 "$f missing"
		continue
	fi
	[ "$(png_dim "$f")" = "$want" ] || bad 9 "$f is $(png_dim "$f")px wide, not $want"
done

# --- Check 10: Status done ---
[ "$(story_snapshot_status S204)" = "done" ] || bad 10 "S204's snapshot does not record Status done"

# --- Check 11: fence ---
fence='^(web/src/|web/vitest\.config\.ts$|e2e/design/|e2e/flows/|docs/v3/design-checks/|docs/v3/backlog/|docs/v3/audit/|changelog\.d/S204\.md$|scripts/verify-S204\.sh$)'
while IFS= read -r f; do
	[ -z "$f" ] && continue
	grep -E "$fence" <<<"$f" >/dev/null || bad 11 "outside the fence: $f"
done < <(story_own_changed_files S204 "$BASE" .)
own_added="$(story_own_diff S204 "$BASE" --name-status --diff-filter=A -- scripts/verify-S204.sh)"
[ -n "$own_added" ] || [ -n "$(git ls-files --others --exclude-standard -- scripts/verify-S204.sh)" ] || bad 11 "scripts/verify-S204.sh was not created by S204"

report "verify-S204"
exit $?
