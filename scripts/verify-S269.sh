#!/usr/bin/env bash
# Grader for backlog story S269 — shell-scoreboard A19's one card height: a live, a final and a scheduled game
# card each 126px tall (A19 ## Heights; owner, 2026-11-29: "Make it 126px too"), measured by a Playwright flow at
# 390, 768 and 1200px with Hide Scores off and on, the build changed if it disagrees, and the design-match captures.
# Contract: frame note 00, "Verify-script contract" (docs/v3/backlog/frame/).
# No network. No writes outside /tmp. Does its own checking (never `pnpm verify`). The Playwright flow needs a
# browser and the dev server (Docker), so the grader reads it rather than runs it: CI's `flows` job runs it on
# every pull request and push (AC 1), as for S73, S193, S196 and S198.

set -uo pipefail
cd "$(dirname "$0")/.."

# shellcheck source=lib/checks.sh
source "$(dirname "$0")/lib/checks.sh"

check 1 "AC 1: e2e/flows/scoreboard-card-height.spec.ts holds 'S269 AC 1 cards one height' and 'S269 AC 1 cards one height with Hide Scores', sets 390, 768 and 1200px, serves a day with a final, a live and a scheduled game from fixtures/ (built in the spec or the e2e/design/__tests__/ module it imports), measures each card's box against 126px within 1px with the Status, Win Probability and Room Menu slots, with Hide Scores off and on, and says why a wrapping delayed start is left out; @bt/e2e typecheck and lint exit 0"
check 2 "AC 2: the scoreboard card keeps one status box and row gap for every phase (ScoreboardModule's tests pass whole), so the three cards are drawn one height"
check 3 "AC 3: e2e/design/S269.spec.ts captures scoreboard-card-height-mobile, -medium and -desktop under docs/v3/design-checks/S269/, each at its pairing's width (390, 768, 1200)"
check 4 "AC 4: S269's Status is done: its snapshot fragment records done"
check 5 "S269 changed no file outside its fence (plus creating scripts/verify-S269.sh and its own records), nothing else under scripts/ or test/"

# The commit S269's own changes start from: origin/stage when this grader was written.
BASE=568694ec57aed1129490e8407dad66ff15ebf7ac

TMP="$(mktemp -d /tmp/verify-S269.XXXXXX)"
trap 'rm -rf "$TMP"' EXIT

# code_only <file> — the file without its comments.
code_only() {
	node -e '
		const s = require("node:fs").readFileSync(process.argv[1], "utf8");
		process.stdout.write(s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:\\])\/\/.*$/gm, "$1"));
	' "$1"
}

# --- Check 1: the flow spec (run by CI's flows job) ---
F=e2e/flows/scoreboard-card-height.spec.ts
if [ ! -f "$F" ]; then
	bad 1 "$F missing"
else
	src="$(code_only "$F")"
	for t in "S269 AC 1 cards one height" "S269 AC 1 cards one height with Hide Scores"; do
		grep -qF "\"$t\"" <<<"$src" || bad 1 "$F has no test titled '$t'"
	done
	for w in 390 768 1200; do
		grep -qE "\b$w\b" <<<"$src" || bad 1 "$F never sets a $w px width"
	done
	grep -qE '\b126\b' <<<"$src" || bad 1 "$F never compares against 126px"
	grep -qF 'boundingBox' <<<"$src" || bad 1 "$F measures no box"
	grep -qF 'expectOneHeight(browser, false)' <<<"$src" || bad 1 "$F never measures with Hide Scores off"
	grep -qF 'expectOneHeight(browser, true)' <<<"$src" || bad 1 "$F never measures with Hide Scores on"
	for slot in status winProbability roomMenu; do
		grep -qF "\"$slot\"" <<<"$src" || bad 1 "$F never measures with the $slot slot"
	done
	# The day may be built in the spec or in the e2e/design/__tests__/ module it imports (shared with the design spec).
	day="$F"
	from="$(sed -nE 's#^import .* from "\.\./design/(__tests__/[^"]+)\.js";$#\1#p' <<<"$src")"
	from="${from%%$'\n'*}"
	[ -n "$from" ] && [ -f "e2e/design/$from.ts" ] && day="e2e/design/$from.ts"
	both="$src
$(code_only "$day")"
	grep -qF 'fixtures/' <<<"$both" || bad 1 "neither $F nor $day builds the day from fixtures/"
	for phase in final live pregame; do
		grep -qF "\"$phase\"" <<<"$both" || bad 1 "neither $F nor $day names the $phase card (data-phase=\"$phase\")"
	done
	grep -qF 'data-phase' <<<"$both" || bad 1 "$F never checks a card's data-phase"
	grep -qiE 'delayed start' "$F" || bad 1 "$F's comment does not say a wrapping delayed start is left out"
	grep -qF 'Its own line below' "$F" || bad 1 "$F's comment does not quote the owner's 'Its own line below (Recommended)'"
fi
(pnpm --filter @bt/e2e typecheck >"$TMP/e2e-tc.log" 2>&1) || { bad 1 "@bt/e2e typecheck failed:"; tail -10 "$TMP/e2e-tc.log" | sed 's/^/        /'; }
(pnpm --filter @bt/e2e lint >"$TMP/e2e-lint.log" 2>&1) || { bad 1 "@bt/e2e lint failed:"; tail -10 "$TMP/e2e-lint.log" | sed 's/^/        /'; }

# --- Check 2: the build draws one height ---
M=web/src/components/scoreboard/ScoreboardModule.tsx
(cd web && pnpm exec vitest run src/components/scoreboard/ScoreboardModule.test.tsx src/components/scoreboard/ScoreboardModule.status.test.tsx \
	--reporter=json --outputFile="$TMP/web.json" >"$TMP/web.log" 2>&1)
node -e '
	const r = require(process.argv[1]);
	const tests = r.testResults.flatMap((f) => f.assertionResults);
	process.exit(r.testResults.length === 2 && tests.length > 0 && tests.every((t) => t.status === "passed") ? 0 : 1);
' "$TMP/web.json" 2>/dev/null || bad 2 "ScoreboardModule's two test files did not pass whole"
# The status box is one box for every phase: its min height is one constant or number, never chosen by an
# expression (a ternary on phase, scored or anything else), and no height in the card is chosen by phase.
msrc="$(code_only "$M")"
mih="$(grep -oE 'mih=\{[^}]*\}' <<<"$msrc")"
[ -n "$mih" ] || bad 2 "$M gives the status box no min height"
grep -vqE '^mih=\{([A-Z_]+|[0-9]+)\}$' <<<"$mih" && bad 2 "$M sets a min height by an expression: $(tr '\n' ' ' <<<"$mih")"
grep -qE '(\bh=\{|[hH]eight: *)[^,}]*\b(phase|scored)\b' <<<"$msrc" && bad 2 "$M picks a height by phase"

# --- Check 3: captures ---
DC=docs/v3/design-checks/S269
SPEC=e2e/design/S269.spec.ts
[ -f "$SPEC" ] || bad 3 "$SPEC missing"
png_dim() { node -e 'const b=require("fs").readFileSync(process.argv[1]);process.stdout.write(b.readUInt32BE(16)+"x"+b.readUInt32BE(20))' "$1"; }
for frame in scoreboard-card-height-mobile scoreboard-card-height-medium scoreboard-card-height-desktop; do
	case "$frame" in *-mobile) want=390 ;; *-medium) want=768 ;; *-desktop) want=1200 ;; esac
	[ -f "$SPEC" ] && { grep -qF "\"$frame\"" <<<"$(code_only "$SPEC")" || bad 3 "$SPEC does not capture $frame"; }
	f="$DC/$frame.png"
	if [ ! -f "$f" ]; then
		bad 3 "$f missing"
		continue
	fi
	dim="$(png_dim "$f")"
	[ "${dim%x*}" = "$want" ] || bad 3 "$f is ${dim%x*}px wide, not $want"
done

# --- Check 4: Status done ---
[ "$(story_snapshot_status S269)" = "done" ] || bad 4 "S269's snapshot does not record Status done"

# --- Check 5: fence ---
fence='^(web/src/|web/vitest\.config\.ts$|e2e/design/|e2e/flows/|fixtures/|docs/v3/design-checks/|docs/v3/backlog/|docs/v3/audit/|changelog\.d/S269\.md$|scripts/verify-S269\.sh$)'
while IFS= read -r f; do
	[ -z "$f" ] && continue
	grep -E "$fence" <<<"$f" >/dev/null || bad 5 "outside the fence: $f"
done < <(story_own_changed_files S269 "$BASE" .)
git cat-file -e "$BASE:scripts/verify-S269.sh" 2>/dev/null && bad 5 "scripts/verify-S269.sh existed before S269 (it may only be created)"

report "verify-S269"
exit $?
