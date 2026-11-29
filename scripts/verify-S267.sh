#!/usr/bin/env bash
# Grader for backlog story S267 — the pitcher and batter cards as game-rooms A9 draws them (`matchup-cards`):
# a full-bleed PITCHER / BATTER band on Raised current, the name on its own line, the pitcher's count as
# "94 P (61 S / 33 B)" with its balls from `pitcherLine`, the two cards one height, and in the Live room the
# players' headshots from MLB's image server, built by one domain function (`playerHeadshotUrl`); plus one
# stubbed Live game helper for the design specs, and the design-match captures.
# Contract: frame note 00, "Verify-script contract" (docs/v3/backlog/frame/).
# No network. No writes outside /tmp. Does its own checking (never `pnpm verify`); runs only the story-scoped
# Vitest files named below and reads each test's result by name. The Playwright flow needs a browser and the
# dev server (Docker), so the grader reads it rather than runs it: CI's `flows` job runs it.

set -uo pipefail
cd "$(dirname "$0")/.."

# shellcheck source=lib/checks.sh
source "$(dirname "$0")/lib/checks.sh"

check 1 "AC 1: pitcherLine returns balls over the same pitches (unit tests 'S267 AC 1' in live.test.ts: 3 strikes and 2 balls, only balls, none), and the card reads balls from it (RTL 'S267 AC 1' in MatchupCards.test.tsx: 3 B)"
check 2 "AC 2: the pitcher's detail reads '<hand> · <pitches> P (<strikes> S / <balls> B)' with non-breaking spaces inside the parenthesis, the batter's as before (RTL 'S267 AC 2' in MatchupCards.test.tsx)"
check 3 "AC 3: each card's first element is its PITCHER / BATTER band on var(--bt-raised-current), the full name in its own element after it and before the detail (RTL 'S267 AC 3' in MatchupCards.test.tsx)"
check 4 "AC 4: e2e/flows/matchup-cards.spec.ts holds 'S267 AC 4 cards one height in Plays' and 'S267 AC 4 cards one height in Live' at 390, 768 and 1200, stubbing a long pitcher name, asserting it wrapped, the heights within 1px and each band as wide as its card"
check 5 "AC 5: playerHeadshotUrl in player-links.ts (unit tests 'S267 AC 5', null for 0, negative, non-integer) is the only non-test builder of a headshot address under web/src, functions/src and packages; MatchupCards' headshots prop is off by default, on in Live and off in Plays, no img for id 0, alt is the name, error or offline leaves no img (RTL 'S267 AC 5')"
check 6 "AC 6: e2e/design/helpers.ts exports stubLiveGame, defined there or re-exported from a module beside it (game GET, routeWebSocket on the live route, a page.route on the image host answered from a PNG under e2e/design/, a pitcher-name override); @bt/e2e typecheck and lint exit 0"
check 7 "AC 7: the Live room's pinned re-render counts hold (LiveRoom.test.tsx, GamePage.live.test.tsx pass) and size-limit on a fresh build exits 0"
check 8 "AC 8: e2e/design/S267.spec.ts captures the six A9 frames under docs/v3/design-checks/S267/ at their pairing widths, the Live ones on stubLiveGame"
check 9 "AC 9: S267's Status is done: its snapshot fragment records done"
check 10 "S267 changed no file outside its fence (plus creating scripts/verify-S267.sh and its own records)"

# The commit S267's own changes start from: origin/stage when this grader was written.
BASE=85dd03ccc2b9306d300860fd1f2098acacd88316

TMP="$(mktemp -d /tmp/verify-S267.XXXXXX)"
trap 'rm -rf "$TMP"' EXIT

MC=components/pitch/MatchupCards.test.tsx
LR=components/game/LiveRoom.test.tsx
GL=pages/GamePage.live.test.tsx
WEB_TESTS=("src/$MC" "src/$LR" "src/$GL")
present=()
for t in "${WEB_TESTS[@]}"; do [ -f "web/$t" ] && present+=("$t"); done
(cd web && pnpm exec vitest run "${present[@]}" --reporter=json --outputFile="$TMP/web.json" >"$TMP/web.log" 2>&1)
(cd packages/domain && pnpm exec vitest run src/live.test.ts src/player-links.test.ts --reporter=json --outputFile="$TMP/domain.json" >"$TMP/domain.log" 2>&1)

# passed_in <json> <file-suffix> <regex> — at least one test in a file ending <file-suffix> whose full name
# matches ran, and all such passed.
passed_in() {
	[ -f "$1" ] || return 1
	node -e '
		const r = require(process.argv[1]);
		const re = new RegExp(process.argv[3]);
		const hit = r.testResults.filter((f) => f.name.endsWith(process.argv[2])).flatMap((f) => f.assertionResults).filter((t) => re.test(t.fullName));
		process.exit(hit.length > 0 && hit.every((t) => t.status === "passed") ? 0 : 1);
	' "$1" "$2" "$3"
}

# file_passed <json> <file-suffix> — the file ran, with at least one test, and every test in it passed.
file_passed() {
	[ -f "$1" ] || return 1
	node -e '
		const r = require(process.argv[1]);
		const tests = r.testResults.filter((f) => f.name.endsWith(process.argv[2])).flatMap((f) => f.assertionResults);
		process.exit(tests.length > 0 && tests.every((t) => t.status === "passed") ? 0 : 1);
	' "$1" "$2"
}

# code_only <file> — the file without its comments.
code_only() {
	node -e '
		const s = require("node:fs").readFileSync(process.argv[1], "utf8");
		process.stdout.write(s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:\\])\/\/.*$/gm, "$1"));
	' "$1"
}

W="$TMP/web.json"
D="$TMP/domain.json"
CARDS=web/src/components/pitch/MatchupCards.tsx
LINKS=packages/domain/src/player-links.ts

# --- Check 1: balls, in the domain ---
for c in "3 strikes and 2 balls" "only balls" "none"; do
	passed_in "$D" "src/live.test.ts" "S267 AC 1.*$c" || bad 1 "no passing 'S267 AC 1' test of '$c' in packages/domain/src/live.test.ts"
done
passed_in "$W" "$MC" "S267 AC 1" || bad 1 "no passing 'S267 AC 1' test in web/src/$MC"
grep -qE 'balls:' packages/domain/src/live.ts || bad 1 "packages/domain/src/live.ts's pitcherLine has no balls"
if [ -f "$CARDS" ]; then
	code_only "$CARDS" | grep -qE '\.balls\b' || bad 1 "$CARDS never reads balls from pitcherLine"
	code_only "$CARDS" | grep -qE 'pitchOutcome|"ball"' && bad 1 "$CARDS counts balls itself"
fi

# --- Check 2: the count's text ---
passed_in "$W" "$MC" "S267 AC 2" || bad 2 "no passing 'S267 AC 2' test in web/src/$MC"
[ -f "$CARDS" ] && code_only "$CARDS" | grep -qF 'Pitches (' && bad 2 "$CARDS still writes 'Pitches ('"

# --- Check 3: the band and the name ---
passed_in "$W" "$MC" "S267 AC 3" || bad 3 "no passing 'S267 AC 3' test in web/src/$MC"
[ -f "$CARDS" ] && { code_only "$CARDS" | grep -qF 'var(--bt-raised-current)' || bad 3 "$CARDS never paints var(--bt-raised-current)"; }

# --- Check 4: one height (Playwright, run by CI's flows job) ---
F=e2e/flows/matchup-cards.spec.ts
if [ ! -f "$F" ]; then
	bad 4 "$F missing"
else
	for t in "S267 AC 4 cards one height in Plays" "S267 AC 4 cards one height in Live"; do
		code_only "$F" | grep -qF "\"$t\"" || bad 4 "$F has no test titled '$t'"
	done
	for w in 390 768 1200; do
		code_only "$F" | grep -qE "\b$w\b" || bad 4 "$F never sets a $w px width"
	done
	code_only "$F" | grep -qF 'page.route(' || bad 4 "$F stubs no game GET with page.route for Plays"
	code_only "$F" | grep -qF 'stubLiveGame(' || bad 4 "$F does not use stubLiveGame for Live"
	code_only "$F" | grep -qF 'boundingBox' || bad 4 "$F measures no box"
fi

# --- Check 5: headshots in Live ---
for c in "builds" "0" "negative" "integer"; do
	passed_in "$D" "src/player-links.test.ts" "S267 AC 5.*$c" || bad 5 "no passing 'S267 AC 5' test of '$c' in packages/domain/src/player-links.test.ts"
done
grep -qE '^export function playerHeadshotUrl\(' "$LINKS" || bad 5 "$LINKS exports no playerHeadshotUrl"
builders="$(git grep --untracked -lE 'mlbstatic\.com|/headshot/' -- web/src functions/src packages | grep -vE '\.test\.tsx?$' || true)"
[ "$builders" = "$LINKS" ] || bad 5 "a headshot address is built in ${builders:-nowhere}, not only $LINKS"
for c in "off by default" "Plays" "id 0" "alt" "error" "offline"; do
	passed_in "$W" "$MC" "S267 AC 5.*$c" || bad 5 "no passing 'S267 AC 5' test of '$c' in web/src/$MC"
done
passed_in "$W" "$LR" "S267 AC 5.*Live" || bad 5 "no passing 'S267 AC 5' Live test in web/src/$LR"
[ -f "$CARDS" ] && { code_only "$CARDS" | grep -qF 'playerHeadshotUrl(' || bad 5 "$CARDS never calls playerHeadshotUrl"; }
code_only web/src/components/game/LiveRoom.tsx | grep -qE '<MatchupCards[^>]*headshots' || bad 5 "the Live room never turns headshots on"
code_only web/src/components/pitch/AtBatViewer.tsx | grep -qE '<MatchupCards[^>]*headshots' && bad 5 "the Plays room's AtBatViewer passes headshots"

# --- Check 6: one stubbed Live game ---
# helpers.ts exports stubLiveGame, defined there or re-exported from a module beside it (S267 keeps it in
# e2e/design/__tests__/, which e2e's coverage leaves out by Vitest's default; the specs import it from helpers.ts).
H=e2e/design/helpers.ts
STUB=""
if code_only "$H" | grep -qE 'export async function stubLiveGame\('; then
	STUB="$H"
else
	from="$(code_only "$H" | sed -nE 's#^export \{ stubLiveGame \} from "\./([^"]+)\.js";$#\1#p' | head -1)"
	[ -n "$from" ] && [ -f "e2e/design/$from.ts" ] && code_only "e2e/design/$from.ts" | grep -qE 'export async function stubLiveGame\(' && STUB="e2e/design/$from.ts"
fi
if [ -z "$STUB" ]; then
	bad 6 "$H exports no stubLiveGame (defined there or re-exported from a module beside it)"
else
	code_only "$STUB" | grep -qF 'routeWebSocket(' || bad 6 "$STUB's stubLiveGame does not stand in for the live socket"
	code_only "$STUB" | grep -qF 'mlbstatic' || bad 6 "$STUB answers no route on MLB's image host"
	code_only "$STUB" | grep -qE 'pitcherName' || bad 6 "$STUB's stubLiveGame takes no pitcher-name override"
	code_only "$STUB" | grep -qF 'playMetrics' || bad 6 "$STUB serves no playMetrics"
fi
ls e2e/design/*.png >/dev/null 2>&1 || bad 6 "no local PNG under e2e/design/ for the headshots"
(pnpm --filter @bt/e2e typecheck >"$TMP/e2e-tc.log" 2>&1) || { bad 6 "@bt/e2e typecheck failed:"; tail -10 "$TMP/e2e-tc.log" | sed 's/^/        /'; }
(pnpm --filter @bt/e2e lint >"$TMP/e2e-lint.log" 2>&1) || { bad 6 "@bt/e2e lint failed:"; tail -10 "$TMP/e2e-lint.log" | sed 's/^/        /'; }

# --- Check 7: budgets ---
file_passed "$W" "$LR" || bad 7 "web/src/$LR did not pass whole (its pinned render counts among it)"
file_passed "$W" "$GL" || bad 7 "web/src/$GL did not pass whole (its pinned render counts among it)"
if ! (cd web && pnpm exec vite build --outDir "$TMP/web/dist" --emptyOutDir >"$TMP/build.log" 2>&1); then
	bad 7 "vite build failed:"; tail -10 "$TMP/build.log" | sed 's/^/        /'
else
	# size-limit on the fresh build, with the repo's own config (`pnpm size`'s command).
	ln -s "$PWD/node_modules" "$TMP/node_modules"
	cp package.json .size-limit.json "$TMP/"
	read -r -a sizecmd <<<"$(node -e 'process.stdout.write(require("./package.json").scripts.size)')"
	bin="$PWD/node_modules/.bin/${sizecmd[0]}"
	(cd "$TMP" && "$bin" "${sizecmd[@]:1}" >"$TMP/size.log" 2>&1) || { bad 7 "size-limit on the fresh build exited nonzero:"; tail -10 "$TMP/size.log" | sed 's/^/        /'; }
fi

# --- Check 8: captures ---
DC=docs/v3/design-checks/S267
SPEC=e2e/design/S267.spec.ts
if [ ! -f "$SPEC" ]; then
	bad 8 "$SPEC missing"
else
	code_only "$SPEC" | grep -qF 'stubLiveGame(' || bad 8 "$SPEC does not capture Live on stubLiveGame"
fi
png_dim() { node -e 'const b=require("fs").readFileSync(process.argv[1]);process.stdout.write(b.readUInt32BE(16)+"x"+b.readUInt32BE(20))' "$1"; }
for frame in plays-atbat-mobile plays-atbat-medium plays-atbat-desktop live-newpitch-mobile live-newpitch-medium live-newpitch-desktop; do
	case "$frame" in *-mobile) want=390 ;; *-medium) want=768 ;; *-desktop) want=1200 ;; esac
	f="$DC/$frame.png"
	if [ ! -f "$f" ]; then
		bad 8 "$f missing"
		continue
	fi
	dim="$(png_dim "$f")"
	[ "${dim%x*}" = "$want" ] || bad 8 "$f is ${dim%x*}px wide, not $want"
done

# --- Check 9: Status done ---
[ "$(story_snapshot_status S267)" = "done" ] || bad 9 "S267's snapshot does not record Status done"

# --- Check 10: fence ---
fence='^(packages/domain/|web/src/|web/vitest\.config\.ts$|e2e/design/|e2e/flows/|docs/v3/design-checks/|docs/v3/backlog/|docs/v3/audit/|changelog\.d/S267\.md$|scripts/verify-S267\.sh$)'
while IFS= read -r f; do
	[ -z "$f" ] && continue
	grep -E "$fence" <<<"$f" >/dev/null || bad 10 "outside the fence: $f"
done < <(story_own_changed_files S267 "$BASE" .)
own_added="$(story_own_diff S267 "$BASE" --name-status --diff-filter=A -- scripts/verify-S267.sh)"
[ -n "$own_added" ] || [ -n "$(git ls-files --others --exclude-standard -- scripts/verify-S267.sh)" ] || bad 10 "scripts/verify-S267.sh was not created by S267"

report "verify-S267"
exit $?
