#!/usr/bin/env bash
# Grader for story S108 — the scoreboard's Game-Row Slot gains Win Probability: a live row
# shows the line so far with each team's chance, a final row the whole game's line, as
# shell-scoreboard A7 (ratified 2026-11-19) draws it; a scheduled row has no box, and a game
# with no line falls back to the Status occupant.
# A commit-time proof of this story (S84).
# Contract: frame note 00, "Verify-script contract" (docs/v3/backlog/frame/).
# No network. No writes outside /tmp. Does its own checking (never `pnpm verify`); runs only the
# story-scoped Vitest files named below, once per package, and reads each test's result by name.

set -uo pipefail
cd "$(dirname "$0")/.."

# shellcheck source=lib/checks.sh
source "$(dirname "$0")/lib/checks.sh"

check 1 "AC 1: GAME_ROW_SLOTS is status, roomMenu, winProbability; Settings labels it 'Win Probability', offered third, and saves it to the account; older saved settings still parse; the openapi spec is up to date with the new value; pnpm api:breaking exits 0 (tests named 'S108 AC 1' passing in the domain and web suites)"
check 2 "AC 2: slotOccupant takes the game's line: winProbability on a live or final game with a line gives the Win Probability occupant, without one the Status occupant, on a pregame game null; status and roomMenu unchanged in every phase (table test named 'S108 AC 2' over every setting, phase and line); RTL 'S108 AC 2 scheduled' (both probables in the body, no game-row-slot)"
check 3 "AC 3: slotWinProbability in packages/domain/src/win-probability.ts (away line, labels that add to 100, null when absent or null; tests 'S108 AC 3 absent', '823823', '49.5', 'one point'); one shared WinProbabilityLine drawn by both the Live card and the slot; RTL 'S108 AC 3 live', 'final', 'hidden live', 'hidden final', 'null final', 'null live' passing; the card's tests pass; ScoreboardPage.test.tsx passes, changed only in its desktop columns row, its #429 columns test, the S108 AC 7 test and their helpers (owner, 2026-11-29: \"Yes, just that test (Recommended)\")"
check 4 "AC 4: files S108 adds or edits under web/src have no team logo and don't call useMediaQuery, hiddenFrom or visibleFrom outside web/src/layout/"
check 5 "AC 5: e2e/design/S108.spec.ts picks rows by gamePk and captures A7's four frames into docs/v3/design-checks/S108/ at their pairing widths (390 / 768 / 1200)"
check 6 "AC 6: S108's Status is done: its snapshot fragment records done"
check 7 "S108 changed no file outside its fence (plus creating scripts/verify-S108.sh and its own records; .size-limit.json and ADR-026's number in docs/v3/ARCHITECTURE.md, L5's number in docs/v3/LAWS.md and tools/size-limit/size-limit.test.js by the owner's 2026-11-28 answers)"
check 8 "AC 7: the desktop scoreboard and its loading skeleton draw two games across below a 1130px grid and three from 1130px, by a container query (type=\"container\"), never the viewport; medium two, mobile one (RTL 'S108 AC 7' passing; owner, 2026-11-29: \"~1400px, every name fits (Recommended)\")"

# The commit S108's own changes start from: `git merge-base origin/stage HEAD` when this grader was written.
BASE=ebd1706dfb08b9454ee09d26feeccb7b7c833040

TMP="$(mktemp -d /tmp/verify-S108.XXXXXX)"
trap 'rm -rf "$TMP"' EXIT

WEB_TESTS=(src/components/scoreboard/GameRowSlot.test.tsx src/components/game/WinProbabilityCard.test.tsx src/pages/ScoreboardPage.test.tsx)
(cd web && pnpm exec vitest run "${WEB_TESTS[@]}" --reporter=json --outputFile="$TMP/web.json" >"$TMP/web.log" 2>&1) &
(cd packages/domain && pnpm exec vitest run src/slot-occupant.test.ts src/win-probability.test.ts src/settings.test.ts --reporter=json --outputFile="$TMP/domain.json" >"$TMP/domain.log" 2>&1) &
(cd functions && pnpm exec tsx src/scripts/generate-openapi.ts --check >"$TMP/spec.log" 2>&1; echo $? >"$TMP/spec.rc") &
(pnpm -s api:breaking >"$TMP/breaking.log" 2>&1; echo $? >"$TMP/breaking.rc") &
wait

# passed <report> <regex> — at least one test whose full name matches ran, and every one that matches passed.
passed() {
	[ -f "$1" ] || return 1
	node -e '
		const r = require(process.argv[1]);
		const re = new RegExp(process.argv[2]);
		const all = r.testResults.flatMap((f) => f.assertionResults);
		const hit = all.filter((t) => re.test(t.fullName));
		process.exit(hit.length > 0 && hit.every((t) => t.status === "passed") ? 0 : 1);
	' "$1" "$2"
}
# file_passed <report> <file suffix> — the file ran, and every test in it passed.
file_passed() {
	[ -f "$1" ] || return 1
	node -e '
		const r = require(process.argv[1]);
		const f = r.testResults.find((x) => x.name.endsWith(process.argv[2]));
		process.exit(f && f.assertionResults.length > 0 && f.assertionResults.every((t) => t.status === "passed") ? 0 : 1);
	' "$1" "$2"
}

# --- Check 1: the setting ---
grep -qE 'GAME_ROW_SLOTS = \["status", "roomMenu", "winProbability"\] as const' packages/domain/src/settings.ts ||
	bad 1 "GAME_ROW_SLOTS is not [\"status\", \"roomMenu\", \"winProbability\"] (packages/domain/src/settings.ts)"
grep -qE 'winProbability: "Win Probability"' web/src/pages/SettingsPage.tsx || bad 1 "SettingsPage does not label winProbability 'Win Probability'"
passed "$TMP/domain.json" "S108 AC 1\\b" || bad 1 "no passing domain test named 'S108 AC 1' (settings.test.ts: older settings parse, winProbability accepted)"
passed "$TMP/web.json" "S108 AC 1\\b" || bad 1 "no passing web test named 'S108 AC 1' (offered third, saved to the account)"
node -e '
	const s = require(process.argv[1]).components.schemas.GameRowSlot;
	process.exit(s && JSON.stringify(s.enum) === JSON.stringify(["status", "roomMenu", "winProbability"]) ? 0 : 1);
' "$PWD/openapi/bt-api.v1.json" || bad 1 "openapi/bt-api.v1.json's GameRowSlot enum is not status, roomMenu, winProbability"
[ "$(cat "$TMP/spec.rc" 2>/dev/null)" = "0" ] || bad 1 "openapi/bt-api.v1.json is stale (pnpm api:spec)"
[ "$(cat "$TMP/breaking.rc" 2>/dev/null)" = "0" ] || { bad 1 "pnpm api:breaking fails:"; tail -5 "$TMP/breaking.log" | sed 's/^/        /'; }

# --- Check 2: the slot's occupant ---
passed "$TMP/domain.json" "S108 AC 2\\b" || bad 2 "no passing domain test named 'S108 AC 2' (packages/domain/src/slot-occupant.test.ts)"
file_passed "$TMP/domain.json" "slot-occupant.test.ts" || bad 2 "packages/domain/src/slot-occupant.test.ts did not pass"
grep -qE '"winProbability"' packages/domain/src/slot-occupant.ts || bad 2 "slot-occupant.ts names no \"winProbability\" occupant"
# The signature may span lines: count slotOccupant's parameters up to its closing parenthesis.
node -e '
	const src = require("fs").readFileSync(process.argv[1], "utf8");
	const at = src.search(/^export function slotOccupant\(/m);
	if (at < 0) process.exit(1);
	let depth = 0, params = [""];
	for (const ch of src.slice(src.indexOf("(", at)))
	{
		if ("(<[{".includes(ch)) { depth++; if (depth === 1) continue; }
		if (")>]}".includes(ch)) { depth--; if (depth === 0) break; }
		if (ch === "," && depth === 1) params.push(""); else params[params.length - 1] += ch;
	}
	process.exit(params.filter((x) => x.trim() !== "").length >= 3 ? 0 : 1);
' "$PWD/packages/domain/src/slot-occupant.ts" || bad 2 "slotOccupant does not take the game's line as a third input"
passed "$TMP/web.json" "S108 AC 2 scheduled\\b" || bad 2 "no passing web test named 'S108 AC 2 scheduled'"

# --- Check 3: the occupant ---
WP=packages/domain/src/win-probability.ts
grep -qE '^export function slotWinProbability\(' "$WP" || bad 3 "$WP exports no slotWinProbability"
for name in "S108 AC 3 absent" "S108 AC 3 823823" "S108 AC 3 49.5" "S108 AC 3 one point"; do
	passed "$TMP/domain.json" "$name\\b" || bad 3 "no passing domain test named '$name'"
done
file_passed "$TMP/domain.json" "win-probability.test.ts" || bad 3 "packages/domain/src/win-probability.test.ts did not pass"
LINE=web/src/components/game/WinProbabilityLine.tsx
if [ ! -f "$LINE" ]; then
	bad 3 "$LINE (the shared line, extracted from WinProbabilityCard) missing"
else
	grep -qE '^export function WinProbabilityLine\(' "$LINE" || bad 3 "$LINE exports no WinProbabilityLine"
fi
grep -q 'WinProbabilityLine' web/src/components/game/WinProbabilityCard.tsx || bad 3 "WinProbabilityCard does not draw through WinProbabilityLine"
grep -q 'strokeDasharray' web/src/components/game/WinProbabilityCard.tsx && bad 3 "WinProbabilityCard still draws its own dashed 50% line"
# The slot's occupant lives in its own module beside GameRowSlot (loaded lazily to keep the entry bundle in
# ADR-026's budget): that file must render WinProbabilityLine and call slotWinProbability in code, not a comment,
# and GameRowSlot must load it.
OCC=web/src/components/scoreboard/SlotWinProbability.tsx
# Its readers end in `grep -E … >/dev/null`, never `grep -q`: under pipefail a `grep -q` that matches and exits early
# can kill code_of's grep with SIGPIPE on a file bigger than one pipe write, so the pipeline fails at random (it failed
# check 3 in S108's finishing run, and 27 of 300 runs on GameRowSlot.tsx).
code_of() { grep -vE '^[[:space:]]*(//|/?\*)' "$1"; }
if [ ! -f "$OCC" ]; then
	bad 3 "$OCC (the Win Probability occupant) missing"
else
	code_of "$OCC" | grep -E '<WinProbabilityLine\b' >/dev/null || bad 3 "$OCC does not draw through WinProbabilityLine"
	code_of "$OCC" | grep -E '\bslotWinProbability\(' >/dev/null || bad 3 "$OCC does not read slotWinProbability"
fi
# Loaded lazily, never statically: a static import would put the occupant back in the entry bundle.
code_of web/src/components/scoreboard/GameRowSlot.tsx | grep -E '\blazy\(' >/dev/null || bad 3 "GameRowSlot does not load SlotWinProbability through lazy("
code_of web/src/components/scoreboard/GameRowSlot.tsx | grep -E 'import\("\./SlotWinProbability\.js"\)' >/dev/null || bad 3 "GameRowSlot does not import(\"./SlotWinProbability.js\") dynamically"
code_of web/src/components/scoreboard/GameRowSlot.tsx | grep -vE '^[[:space:]]*import type\b' | grep -E 'from "\./SlotWinProbability\.js"' >/dev/null && bad 3 "GameRowSlot imports SlotWinProbability statically (it belongs out of the entry bundle)"
for name in "S108 AC 3 live" "S108 AC 3 final" "S108 AC 3 hidden live" "S108 AC 3 hidden final" "S108 AC 3 null final" "S108 AC 3 null live"; do
	passed "$TMP/web.json" "$name\\b" || bad 3 "no passing web test named '$name'"
done
file_passed "$TMP/web.json" "game/WinProbabilityCard.test.tsx" || bad 3 "web/src/components/game/WinProbabilityCard.test.tsx did not pass"
file_passed "$TMP/web.json" "pages/ScoreboardPage.test.tsx" || bad 3 "web/src/pages/ScoreboardPage.test.tsx did not pass"
# The render-count baseline holds: S108 edits ScoreboardPage.test.tsx only where the three-across breakpoint (AC 7)
# makes it (the owner's 2026-11-29 answer, "Yes, just that test (Recommended)"): inside the layout describe, the
# desktop row of the columns table (`["desktop", "N"],`), the #429 columns test (its reads, since desktop's base is now
# two), the new `S108 AC 7` test, and the helpers `gridColumnsAt` and `skeletonGrid` with their doc comments.
# `allowed_out` drops exactly those from a version of the file; every other line must be the same before and after
# each of S108's own commits (first-parent, no merges, as story_own_diff counts them), and the working tree while it
# is unshipped (blank lines in the layout describe aside). A renamed test or another helper is not dropped, so it
# shows as a change.
PAGE_TEST=web/src/pages/ScoreboardPage.test.tsx
allowed_out() {
	awk '
		/^describe\("ScoreboardPage layout \(S66\)"/ { layout = 1 }
		/^describe\(/ && !/^describe\("ScoreboardPage layout \(S66\)"/ { layout = 0 }
		drop { if ($0 == "\t});") drop = 0; next }
		helper { if ($0 == "\t}") helper = 0; next }
		layout && /^\t\t\["desktop", "[0-9]+"\],$/ { next }
		layout && (/^\tit\("columns: three games per row on wide screens, then two, then one as the width shrinks, and the loading skeleton matches \(#429\)"/ || /^\tit\("S108 AC 7: /) { drop = 1; next }
		layout && $0 == "" { next }
		layout && /^\t\/\*\*.*\*\/$/ { buf = $0; next }
		layout && $0 == "\t/**" { buf = $0; inbuf = 1; next }
		inbuf { buf = buf "\n" $0; if ($0 == "\t */") inbuf = 0; next }
		buf != "" {
			if (layout && /^\tfunction (gridColumnsAt|skeletonGrid)\(/) { buf = ""; helper = 1; next }
			print buf; buf = ""
		}
		layout && /^\tfunction (gridColumnsAt|skeletonGrid)\(/ { helper = 1; next }
		{ print }
		END { if (buf != "") print buf }
	'
}
TIP="$(story_tip S108)"
while IFS= read -r c; do
	[ -z "$c" ] && continue
	cmp -s <(git show "$c^:$PAGE_TEST" 2>/dev/null | allowed_out) <(git show "$c:$PAGE_TEST" 2>/dev/null | allowed_out) ||
		bad 3 "S108's commit $c edited $PAGE_TEST beyond the desktop columns row, the #429 test, the S108 AC 7 test and their helpers (the render-count baseline)"
done < <(git log --first-parent --no-merges --format=%H "$BASE..${TIP:-HEAD}" -- "$PAGE_TEST")
if [ -z "$TIP" ]; then
	cmp -s <(git show "HEAD:$PAGE_TEST" | allowed_out) <(allowed_out <"$PAGE_TEST") ||
		bad 3 "the working tree edits $PAGE_TEST beyond the desktop columns row, the #429 test, the S108 AC 7 test and their helpers (the render-count baseline)"
fi

# --- Check 4: no logo, no viewport queries outside web/src/layout/ ---
story_own_changed_files S108 "$BASE" web/src | while read -r f; do
	[ -f "$f" ] || continue
	grep -liE 'TeamLogo|team-logo|logo\.(svg|png)' "$f"
	case "$f" in web/src/layout/*) ;; *) grep -lE 'useMediaQuery|hiddenFrom|visibleFrom' "$f" ;; esac
done >"$TMP/q.txt"
[ -s "$TMP/q.txt" ] && bad 4 "a team logo or a viewport query in: $(tr '\n' ' ' <"$TMP/q.txt")"

# --- Check 5: the captures at their pairing widths ---
SPEC=e2e/design/S108.spec.ts
if [ ! -f "$SPEC" ]; then
	bad 5 "$SPEC missing"
else
	grep -q 'data-game-pk' "$SPEC" || bad 5 "$SPEC does not pick its rows by gamePk (data-game-pk)"
	grep -qE '\.(nth|last)\(' "$SPEC" && bad 5 "$SPEC picks something by its position (.nth( or .last()"
fi
for frame in scoreboard-slot-winprob-mobile scoreboard-slot-winprob-medium scoreboard-slot-winprob-desktop scoreboard-slot-winprob-hidden-mobile; do
	case "$frame" in *-mobile) want=390 ;; *-medium) want=768 ;; *-desktop) want=1200 ;; esac
	f="docs/v3/design-checks/S108/$frame.png"
	if [ ! -f "$f" ]; then
		bad 5 "$f missing"
	else
		w=$(node -e 'const b=require("fs").readFileSync(process.argv[1]);process.stdout.write(String(b.readUInt32BE(16)))' "$f")
		[ "$w" = "$want" ] || bad 5 "$f is ${w}px wide, not $want"
	fi
done

# --- Check 6: Status done ---
[ "$(story_snapshot_status S108)" = "done" ] || bad 6 "S108's snapshot does not record Status done"

# --- Check 8 (AC 7): three across only from a 1130px grid, read from the grid's own width ---
passed "$TMP/web.json" "S108 AC 7\\b" || bad 8 "no passing web test named 'S108 AC 7' (web/src/pages/ScoreboardPage.test.tsx: grid and skeleton at 1129px and 1130px)"
code_of web/src/pages/ScoreboardPage.tsx | grep -E '<SimpleGrid\b[^>]*\btype="container"' >/dev/null || bad 8 "the scoreboard grid is not a container query (SimpleGrid type=\"container\")"
code_of web/src/components/ViewState.tsx | grep -E '<SimpleGrid\b[^>]*\btype="container"[^>]*data-testid="skeleton-grid"' >/dev/null || bad 8 "the games skeleton's grid is not a container query (SimpleGrid type=\"container\")"
code_of web/src/pages/ScoreboardPage.tsx | grep -E '"1130px"' >/dev/null || bad 8 "ScoreboardPage.tsx names no 1130px breakpoint"

# --- Check 7: fence ---
fence='^(web/src/|web/vitest\.config\.ts$|packages/domain/|functions/src/|functions/vitest\.config\.ts$|openapi/|docs/v3/backlog/|docs/v3/audit/|changelog\.d/S108\.md$|e2e/design/|docs/v3/design-checks/|\.size-limit\.json$|docs/v3/ARCHITECTURE\.md$|docs/v3/LAWS\.md$|tools/size-limit/size-limit\.test\.js$|scripts/verify-S108\.sh$)'
while IFS= read -r f; do
	[ -z "$f" ] && continue
	grep -qE "$fence" <<<"$f" || bad 7 "outside the fence: $f"
done < <(story_own_changed_files S108 "$BASE" .)
# The owner's 2026-11-28 answer widened the fence to the entry budget only: .size-limit.json's first
# entry (the entry JavaScript) is 210 KB, hls.js stays 120 KB second, and ARCHITECTURE.md's changed lines are ADR-026's number.
node -e '
	const c = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"));
	process.exit(c[0] && c[0].limit === "210 KB" && c[1] && c[1].limit === "120 KB" ? 0 : 1);
' "$PWD/.size-limit.json" || bad 7 ".size-limit.json's first limit is not 210 KB (or hls.js's second is not 120 KB)"
story_own_diff S108 "$BASE" -U0 -- docs/v3/ARCHITECTURE.md | grep -E '^[-+][^-+]' | grep -vE 'KB' >"$TMP/arch.txt"
[ -s "$TMP/arch.txt" ] && bad 7 "docs/v3/ARCHITECTURE.md changes more than ADR-026's budget number: $(head -c 200 "$TMP/arch.txt")"
# The owner's second answer: LAWS.md only for L5's number.
story_own_diff S108 "$BASE" -U0 -- docs/v3/LAWS.md | grep -E '^[-+][^-+]' | grep -vE '^[-+]\| L5 \|' >"$TMP/laws.txt"
[ -s "$TMP/laws.txt" ] && bad 7 "docs/v3/LAWS.md changes more than L5: $(head -c 200 "$TMP/laws.txt")"
grep -qE '^\| L5 \| The entry JavaScript stays within 210 KB gzipped' docs/v3/LAWS.md || bad 7 "law L5 does not say 210 KB"
own_added="$(story_own_diff S108 "$BASE" --name-status --diff-filter=A -- scripts/verify-S108.sh)"
[ -n "$own_added" ] || [ -n "$(git ls-files --others --exclude-standard -- scripts/verify-S108.sh)" ] || bad 7 "scripts/verify-S108.sh was not created by S108"

report "verify-S108"
exit $?
