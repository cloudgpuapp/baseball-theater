#!/usr/bin/env bash
# Grader for backlog story S268 — the Live room's win-probability chart and status card placed in the pitch
# view at medium and desktop (game-rooms A9, ## Rules, **The Live room**, and ## Components, `split-visuals`):
# two slots `PitchView` gains, the chart at the top of the left column and the status card at the top of the
# right, one height (the status card's natural one), each as wide as its column; a compact chart size; the
# no-data and Hide Scores states; the status card's inning alone; the render-count budgets and `pnpm size`;
# and A9's two Live frames captured for the owner's design match.
# Contract: frame note 00, "Verify-script contract" (docs/v3/backlog/frame/).
# No network. No writes outside /tmp. Does its own checking (never `pnpm verify`); runs only the story-scoped
# Vitest files named below, once, and reads each test's result by name, plus `pnpm size` (AC 8). AC 2's and
# AC 5's browser measurements are CI's `flows` job (e2e/flows/); this checks the spec holds each named test.

set -uo pipefail
cd "$(dirname "$0")/.."

# shellcheck source=lib/checks.sh
source "$(dirname "$0")/lib/checks.sh"

check 1 "AC 1: PitchView takes two slots (win probability, live status); RTL 'S268 AC 1' places the chart first in the left column and the status card first in the right at medium and desktop (PitchView and the Live room), and Plays' AtBatViewer passes neither"
check 2 "AC 2: RTL 'S268 AC 2': the status card sets no h or height, nor does the chart card; e2e/flows/ holds the test 'S268 AC 2 chart and status one height', on stubLiveGame imported from ../design/helpers.js"
check 3 "AC 3: RTL 'S268 AC 3': the compact chart's SVG carries no fixed 300 x 150 size; WinProbabilityLine is the one win-probability line component under web/src/; the scoreboard slot's tests pass and S268 changed none of them"
check 4 "AC 4: RTL 'S268 AC 4': with no play metrics no chart card, the left column starts with the pitcher and batter cards, the status card heads the right column"
check 5 "AC 5: RTL 'S268 AC 5': with Hide Scores on the compact chart reads '–' and 'Hidden with scores'; e2e/flows/ holds the test 'S268 AC 5 hidden chart keeps the height'"
check 6 "AC 6: RTL (LiveRoom.test.tsx, S109's 'medium:' and 'desktop: the status reads the inning alone' tests, green before the build as the story's note allows): the status card reads the inning alone, no 'Out'"
check 7 "AC 7: e2e/design/S268.spec.ts imports stubLiveGame from ./helpers.js and captures live-newpitch-medium (768px) and live-newpitch-desktop (1200px) under docs/v3/design-checks/S268/"
check 8 "AC 8: the Live room's render-count test (LiveRoom.test.tsx) and GamePage.live.test.tsx pass, and pnpm size exits 0"
check 9 "AC 9: S268's Status is done: its snapshot fragment records done"
check 10 "S268 changed no file outside its fence (plus creating scripts/verify-S268.sh and its own records)"

# The commit S268's own changes start from: origin/stage when this grader was written.
BASE=17f24a226be07ebd6e67136d2bc10bb93e9be2c1

TMP="$(mktemp -d /tmp/verify-S268.XXXXXX)"
trap 'rm -rf "$TMP"' EXIT

# run_vitest <unit dir> <out name> <test files…> — runs the files present, once, into $TMP/<out name>.json.
run_vitest() {
	local dir="$1" out="$2" present=() t
	shift 2
	for t in "$@"; do [ -f "$dir/$t" ] && present+=("$t"); done
	[ "${#present[@]}" -gt 0 ] || return 0
	(cd "$dir" && pnpm exec vitest run "${present[@]}" --reporter=json --outputFile="$TMP/$out.json" >"$TMP/$out.log" 2>&1)
}
run_vitest web web src/components/pitch/PitchView.test.tsx src/components/game/LiveRoom.test.tsx src/components/game/LiveStatus.test.tsx \
	src/components/game/WinProbabilityCard.test.tsx src/pages/GamePage.live.test.tsx \
	src/components/scoreboard/GameRowSlot.test.tsx src/components/scoreboard/GameRowSlot.retry.test.tsx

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

# flows_test <title> — some spec under e2e/flows/ holds a test with exactly this title.
flows_test() {
	grep -rlF "test(\"$1\"" e2e/flows >/dev/null 2>&1
}

G=web/src/components/game
P=web/src/components/pitch
PV=components/pitch/PitchView.test.tsx
LR=components/game/LiveRoom.test.tsx
WP=components/game/WinProbabilityCard.test.tsx

# --- Check 1: the two slots ---
code_lines "$P/PitchView.tsx" | grep -E '^\s*winProbability\??:' >/dev/null || bad 1 "$P/PitchView.tsx has no winProbability slot prop"
code_lines "$P/PitchView.tsx" | grep -E '^\s*liveStatus\??:' >/dev/null || bad 1 "$P/PitchView.tsx has no liveStatus slot prop"
code_lines "$G/LiveRoom.tsx" | grep -E '\bwinProbability=' >/dev/null || bad 1 "$G/LiveRoom.tsx does not pass the win-probability slot"
code_lines "$G/LiveRoom.tsx" | grep -E '\bliveStatus=' >/dev/null || bad 1 "$G/LiveRoom.tsx does not pass the live-status slot"
code_lines "$G/LiveRoom.tsx" | grep -F 'live-top' >/dev/null && bad 1 "$G/LiveRoom.tsx still lays out the interim live-top row"
code_lines "$P/AtBatViewer.tsx" | grep -E '\b(winProbability|liveStatus)=' >/dev/null && bad 1 "$P/AtBatViewer.tsx passes a Live slot"
for c in "split medium" "split desktop" "Plays"; do
	passed_in "$PV" "S268 AC 1 $c" || bad 1 "no passing 'S268 AC 1 $c' test in web/src/$PV"
done
passed_in "$LR" "S268 AC 1 Live" || bad 1 "no passing 'S268 AC 1 Live' test in web/src/$LR"

# --- Check 2: one height, each as wide as its column ---
passed_in "$LR" "S268 AC 2" || bad 2 "no passing 'S268 AC 2' test in web/src/$LR"
for f in "$G/LiveStatus.tsx" "$G/WinProbabilityCard.tsx"; do
	code_lines "$f" | grep -E '\bw=\{320\}' >/dev/null && bad 2 "$f still fixes its card at w={320}"
done
flows_test "S268 AC 2 chart and status one height" || bad 2 "no e2e/flows spec holds the test 'S268 AC 2 chart and status one height'"
spec="$(grep -rlF 'S268 AC 2 chart and status one height' e2e/flows 2>/dev/null | head -n 1)"
if [ -n "$spec" ]; then
	grep -zoE 'import \{[^}]*\bstubLiveGame\b[^}]*\} from "\.\./design/helpers\.js"' "$spec" >/dev/null || bad 2 "$spec does not import stubLiveGame from ../design/helpers.js"
fi

# --- Check 3: a compact chart, one line component ---
passed_in "$WP" "S268 AC 3" || bad 3 "no passing 'S268 AC 3' test in web/src/$WP"
n="$(git grep --untracked -nE 'function WinProbabilityLine\(' -- 'web/src/*.tsx' | grep -cvE '\.test\.tsx?:' || true)"
[ "$n" = "1" ] || bad 3 "$n definitions of WinProbabilityLine under web/src/, not one"
# Any other component under web/src/ drawing a win-probability line: an SVG path in a file that names win probability, other than the one.
others="$(git grep --untracked -lE '<path\b' -- 'web/src/*.tsx' | grep -vE '\.test\.tsx$' | xargs -r grep -liE 'win.?probability' | grep -vF "$G/WinProbabilityLine.tsx" || true)"
[ -z "$others" ] || bad 3 "another file under web/src/ draws a win-probability path: ${others%%$'\n'*}"
for t in GameRowSlot.test.tsx GameRowSlot.retry.test.tsx; do
	all_passed_in "components/scoreboard/$t" || bad 3 "web/src/components/scoreboard/$t did not all pass"
done
touched="$(story_own_changed_files S268 "$BASE" . | grep -E '^web/src/components/scoreboard/.*\.test\.tsx$' || true)"
[ -z "$touched" ] || bad 3 "S268 changed the scoreboard slot's tests: ${touched%%$'\n'*}"

# --- Check 4: no win-probability data ---
passed_in "$LR" "S268 AC 4" || bad 4 "no passing 'S268 AC 4' test in web/src/$LR"

# --- Check 5: Hide Scores ---
passed_in "$WP" "S268 AC 5" || bad 5 "no passing 'S268 AC 5' test in web/src/$WP"
flows_test "S268 AC 5 hidden chart keeps the height" || bad 5 "no e2e/flows spec holds the test 'S268 AC 5 hidden chart keeps the height'"

# --- Check 6: the status card's words ---
for v in medium desktop; do
	passed_in "$LR" "$v: the status reads the inning alone" || bad 6 "no passing '$v: the status reads the inning alone' test in web/src/$LR"
done

# --- Check 7: captures ---
SPEC=e2e/design/S268.spec.ts
if [ -f "$SPEC" ]; then
	grep -zoE 'import \{[^}]*\bstubLiveGame\b[^}]*\} from "\./helpers\.js"' "$SPEC" >/dev/null || bad 7 "$SPEC does not import stubLiveGame from ./helpers.js"
else
	bad 7 "$SPEC missing"
fi
D=docs/v3/design-checks/S268
png_dim() { node -e 'const b=require("fs").readFileSync(process.argv[1]);process.stdout.write(String(b.readUInt32BE(16)))' "$1"; }
for frame in live-newpitch-medium live-newpitch-desktop; do
	case "$frame" in *-medium) want=768 ;; *-desktop) want=1200 ;; esac
	f="$D/$frame.png"
	if [ ! -f "$f" ]; then
		bad 7 "$f missing"
		continue
	fi
	[ "$(png_dim "$f")" = "$want" ] || bad 7 "$f is $(png_dim "$f")px wide, not $want"
done

# --- Check 8: budgets ---
passed_in "$LR" "render count" || bad 8 "the Live room's render-count test in web/src/$LR did not pass"
all_passed_in pages/GamePage.live.test.tsx || bad 8 "web/src/pages/GamePage.live.test.tsx did not all pass"
pnpm -s size >"$TMP/size.log" 2>&1 || bad 8 "pnpm size fails: $(tail -n 4 "$TMP/size.log" | tr '\n' ' ')"

# --- Check 9: Status done ---
[ "$(story_snapshot_status S268)" = "done" ] || bad 9 "S268's snapshot does not record Status done"

# --- Check 10: fence ---
fence='^(web/src/|web/vitest\.config\.ts$|e2e/design/|e2e/flows/|docs/v3/design-checks/|docs/v3/backlog/|docs/v3/audit/|changelog\.d/S268\.md$|scripts/verify-S268\.sh$)'
while IFS= read -r f; do
	[ -z "$f" ] && continue
	grep -E "$fence" <<<"$f" >/dev/null || bad 10 "outside the fence: $f"
done < <(story_own_changed_files S268 "$BASE" .)
own_added="$(story_own_diff S268 "$BASE" --name-status --diff-filter=A -- scripts/verify-S268.sh)"
[ -n "$own_added" ] || [ -n "$(git ls-files --others --exclude-standard -- scripts/verify-S268.sh)" ] || bad 10 "scripts/verify-S268.sh was not created by S268"

report "verify-S268"
exit $?
