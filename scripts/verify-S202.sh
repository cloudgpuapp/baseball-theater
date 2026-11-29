#!/usr/bin/env bash
# Grader for backlog story S202 — the Plays room's line score fills its width in twelve equal columns
# (innings 1–9, then R · H · E), each inning's column selects that inning and the chosen one is marked;
# the floating inning sidebar gives way to a docked picker (a sticky column on the left at medium and
# desktop, a sticky strip at the screen's bottom at mobile that comes to rest above the footer, the
# update notice and the corner player floating above it); the Box room shares the line score's spacing;
# and game-rooms A9's frames are captured for the owner's design match.
# Contract: frame note 00, "Verify-script contract" (docs/v3/backlog/frame/).
# No network. No writes outside /tmp. Does its own checking (never `pnpm verify`); runs only the
# story-scoped Vitest files named below, once, and reads each test's result by name. The Playwright
# flow needs a browser and the dev server (Docker), so the grader reads it rather than runs it: CI's
# `flows` job runs it on every pull request and push.

set -uo pipefail
cd "$(dirname "$0")/.."

# shellcheck source=lib/checks.sh
source "$(dirname "$0")/lib/checks.sh"

check 1 "AC 1: each inning's column in the Plays room's line score is one control named 'Inning N' that selects the inning as the picker does, the chosen column marked (aria-current), none while Runs is chosen (RTL named 'S202 AC 1' in PlaysPanel.test.tsx: click, keyboard, Runs)"
check 2 "AC 2: the floating sidebar is gone; the picker is a sticky column left of the plays at medium and desktop and a sticky bottom:0 strip at mobile with overflow-x auto and env(safe-area-inset-bottom), never fixed or absolute (RTL named 'S202 AC 2'); e2e/flows/plays-innings.spec.ts holds the five named 'S202 AC 2' tests"
check 3 "AC 3: one line score component (Linescore) used by Plays and Box; Box has no inning control and no marked column; an 11-inning line score keeps the nine-inning column rule and scrolls sideways (RTL named 'S202 AC 3'); the flow spec holds 'S202 AC 3 line score spread in Plays' and '... in Box'"
check 4 "AC 4: the team column's header is visually hidden and no visible 'TEAM' (RTL named 'S202 AC 4' in Linescore.test.tsx)"
check 5 "AC 5: with Hide Scores on the line score reads '–' everywhere and its columns still select (RTL named 'S202 AC 5' in PlaysPanel.test.tsx)"
check 6 "AC 6: e2e/design/S202.spec.ts captures the eight A9 frames and box-mobile under docs/v3/design-checks/S202/ at their pairing widths, the two picker screens exactly 390 x 844; capture() has a viewport-only option, full page by default; frames.json maps box-mobile.png to A9's plays-innings-mobile.png"
check 7 "AC 7: S202's Status is done: its snapshot fragment records done"
check 8 "S202 changed no file outside its fence (plus creating scripts/verify-S202.sh and its own records)"

# The commit S202's own changes start from: origin/stage when this grader was written.
BASE=f44d83b97aefddbef8a579061d1e930c638c7db8

TMP="$(mktemp -d /tmp/verify-S202.XXXXXX)"
trap 'rm -rf "$TMP"' EXIT

TESTS=(src/components/pitch/PlaysPanel.test.tsx src/components/game/Linescore.test.tsx src/components/game/BoxRoom.test.tsx)
present=()
for t in "${TESTS[@]}"; do [ -f "web/$t" ] && present+=("$t"); done
(cd web && pnpm exec vitest run "${present[@]}" --reporter=json --outputFile="$TMP/web.json" >"$TMP/web.log" 2>&1)

# passed_in <file-suffix> <regex> — at least one test in a file ending <file-suffix> whose full name matches ran, and all such passed.
passed_in() {
	[ -f "$TMP/web.json" ] || return 1
	node -e '
		const r = require(process.argv[1]);
		const re = new RegExp(process.argv[3]);
		const hit = r.testResults.filter((f) => f.name.endsWith(process.argv[2])).flatMap((f) => f.assertionResults).filter((t) => re.test(t.fullName));
		process.exit(hit.length > 0 && hit.every((t) => t.status === "passed") ? 0 : 1);
	' "$TMP/web.json" "$1" "$2"
}

PP=components/pitch/PlaysPanel.test.tsx
LS=components/game/Linescore.test.tsx
BX=components/game/BoxRoom.test.tsx
F=e2e/flows/plays-innings.spec.ts
PANEL=web/src/components/pitch/PlaysPanel.tsx

# code_lines <file> — the file without its comment lines: those starting, after indentation, with //, /*
# or *. A line inside a block comment that starts with none of these (a bare `test("…",` line between
# `/*` and `*/`) is still read as code; the specs this grader reads write block comments with a leading
# `*` on each line, as the repo's other specs do.
code_lines() {
	grep -vE '^[[:space:]]*(//|/\*|\*)' "$1" || true
}

# has_title <file> <title> — the spec's code names a test with this title (at the start of its title string).
has_title() {
	[ -f "$1" ] || return 1
	code_lines "$1" | grep -F "test(\"$2" >/dev/null
}

# has_exact_title <file> <title> — the spec's code names a test with exactly this title (the string closes after it).
has_exact_title() {
	[ -f "$1" ] || return 1
	code_lines "$1" | grep -F "test(\"$2\"," >/dev/null
}

# --- Check 1: an inning's column selects it ---
for c in "column" "keyboard" "Runs"; do
	passed_in "$PP" "S202 AC 1.*$c" || bad 1 "no passing 'S202 AC 1' test of '$c' in web/src/$PP"
done

# --- Check 2: the picker is docked ---
for c in "medium" "desktop" "mobile" "11"; do
	passed_in "$PP" "S202 AC 2.*$c" || bad 2 "no passing 'S202 AC 2' test of '$c' in web/src/$PP"
done
if [ -f "$PANEL" ]; then
	grep -E 'position: "(fixed|absolute)"' "$PANEL" >/dev/null && bad 2 "$PANEL positions something fixed or absolute"
	grep -F 'InningSidebar' "$PANEL" >/dev/null && bad 2 "$PANEL still has the floating InningSidebar"
fi
if [ ! -f "$F" ]; then
	bad 2 "$F missing"
else
	for t in "S202 AC 2 picker pinned at 390" "S202 AC 2 picker at rest above the footer at 390" "S202 AC 2 picker column beside the plays" "S202 AC 2 picker column stays in view"; do
		has_title "$F" "$t" || bad 2 "$F has no test titled '$t'"
	done
	# AC 2's "floats above the strip", once for each floating box, each title whole.
	for t in "S202 AC 2 floats above the strip: the update notice" "S202 AC 2 floats above the strip: the after-update notice" "S202 AC 2 floats above the strip: the corner player"; do
		has_exact_title "$F" "$t" || bad 2 "$F has no test titled exactly '$t'"
	done
	code_lines "$F" | grep -F 'scrollY' >/dev/null || bad 2 "$F never reads scrollY in code (each scroll must be asserted)"
	code_lines "$F" | grep -F 'getByTestId("notice-float")' >/dev/null || bad 2 "$F never finds the update notice (notice-float) in code"
	code_lines "$F" | grep -F 'getByTestId("after-update-notice")' >/dev/null || bad 2 "$F never finds the after-update notice in code"
	code_lines "$F" | grep -F 'getByTestId("corner-player")' >/dev/null || bad 2 "$F never finds the corner player in code"
fi

# --- Check 3: one line score, spread out ---
passed_in "$LS" "S202 AC 3.*11" || bad 3 "no passing 'S202 AC 3' test of an 11-inning line score in web/src/$LS"
passed_in "$BX" "S202 AC 3" || bad 3 "no passing 'S202 AC 3' test in web/src/$BX (Box: no inning control, no marked column)"
owners="$(git grep --untracked -lE 'aria-label="Linescore"|"Linescore"' -- web/src | grep -v '\.test\.' || true)"
[ "$owners" = "web/src/components/game/Linescore.tsx" ] || bad 3 "the line score table is drawn from ${owners:-nowhere}, not only Linescore.tsx"
for f in web/src/components/game/BoxRoom.tsx "$PANEL"; do
	grep -F '<Linescore' "$f" >/dev/null || bad 3 "$f does not draw <Linescore"
done
if [ -f "$F" ]; then
	for t in "S202 AC 3 line score spread in Plays" "S202 AC 3 line score spread in Box"; do
		has_title "$F" "$t" || bad 3 "$F has no test titled '$t'"
	done
fi

# --- Check 4: no Team label ---
passed_in "$LS" "S202 AC 4" || bad 4 "no passing 'S202 AC 4' test in web/src/$LS"

# --- Check 5: Hide Scores ---
passed_in "$PP" "S202 AC 5" || bad 5 "no passing 'S202 AC 5' test in web/src/$PP"

# --- Check 6: captures ---
D=docs/v3/design-checks/S202
[ -f e2e/design/S202.spec.ts ] || bad 6 "e2e/design/S202.spec.ts missing"
png_dim() { node -e 'const b=require("fs").readFileSync(process.argv[1]);process.stdout.write(b.readUInt32BE(16)+"x"+b.readUInt32BE(20))' "$1"; }
for frame in plays-innings-mobile plays-innings-medium plays-innings-desktop plays-innings-hidden-mobile plays-innings-hidden-medium plays-innings-hidden-desktop plays-picker-pinned-mobile plays-picker-end-mobile box-mobile; do
	case "$frame" in *-mobile) want=390 ;; *-medium) want=768 ;; *-desktop) want=1200 ;; esac
	f="$D/$frame.png"
	if [ ! -f "$f" ]; then
		bad 6 "$f missing"
		continue
	fi
	dim="$(png_dim "$f")"
	[ "${dim%x*}" = "$want" ] || bad 6 "$f is ${dim%x*}px wide, not $want"
	case "$frame" in plays-picker-*) [ "$dim" = "390x844" ] || bad 6 "$f is $dim, not exactly 390x844" ;; esac
done
if [ -f "$D/frames.json" ]; then
	node -e '
		const m = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"));
		const v = m["box-mobile.png"];
		process.exit(Array.isArray(v) && v.length === 1 && v[0] === "docs/v3/visual/game-rooms/amendments/plays-innings-mobile.png" ? 0 : 1);
	' "$D/frames.json" || bad 6 "$D/frames.json does not map box-mobile.png to A9's plays-innings-mobile.png alone"
else
	bad 6 "$D/frames.json missing"
fi
H=e2e/design/helpers.ts
grep -E 'fullPage:.*viewport' "$H" >/dev/null || bad 6 "$H's capture() has no viewport-only option"
grep -E 'fullPage: true' "$H" >/dev/null && bad 6 "$H's capture() still always takes the full page"
if [ -f e2e/design/S202.spec.ts ]; then
	grep -F 'viewport' e2e/design/S202.spec.ts >/dev/null || bad 6 "e2e/design/S202.spec.ts takes no viewport-only capture"
fi

# --- Check 7: Status done ---
[ "$(story_snapshot_status S202)" = "done" ] || bad 7 "S202's snapshot does not record Status done"

# --- Check 8: fence ---
fence='^(web/src/|web/vitest\.config\.ts$|e2e/design/|e2e/flows/|docs/v3/design-checks/|docs/v3/backlog/|docs/v3/audit/|changelog\.d/S202\.md$|scripts/verify-S202\.sh$)'
while IFS= read -r f; do
	[ -z "$f" ] && continue
	grep -E "$fence" <<<"$f" >/dev/null || bad 8 "outside the fence: $f"
done < <(story_own_changed_files S202 "$BASE" .)
own_added="$(story_own_diff S202 "$BASE" --name-status --diff-filter=A -- scripts/verify-S202.sh)"
[ -n "$own_added" ] || [ -n "$(git ls-files --others --exclude-standard -- scripts/verify-S202.sh)" ] || bad 8 "scripts/verify-S202.sh was not created by S202"

report "verify-S202"
exit $?
