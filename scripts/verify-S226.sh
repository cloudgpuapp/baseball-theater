#!/usr/bin/env bash
# Grader for story S226 — the shadow gate: the commit hook's import-graph test selection becomes one shared function
# that reads the workspace's units, a precise gate built on it runs beside every finishing gate (`pnpm verify --all`)
# without deciding it, each result is kept (the worktree's git directory, the story's completion fragment, the run
# journal and run entry), and a report says where the trial stands. A commit-time proof of this story (S84).
# Contract: frame note 00, "Verify-script contract" (docs/v3/backlog/frame/). No network. No writes outside /tmp.
# Does its own checking (never `pnpm verify`); runs only the story-scoped Vitest files named below (their tests
# tagged "S226 AC <n>").

set -uo pipefail
cd "$(dirname "$0")/.."

# shellcheck source=lib/checks.sh
source "$(dirname "$0")/lib/checks.sh"

check 1 "AC 1: the hook's import-graph selection is one exported function in @bt/backlog-vault (scripts/backlog-vault/test-selection.ts) that the commit hook and the precise gate both call, reading the units and their dependents from readUnits (no packageDirs list, no second manifest reader); the 'S226 AC 1' tests pin the units the hook's lists named and cover an e2e/ change and a unit no list names"
check 2 "AC 2: the precise gate (narrowed lint and typecheck, the root tasks, the selected tests, no coverage floors) prints its selection and exits nonzero when a part fails; the 'S226 AC 2' tests cover a test-file-only change, a service change, a web component change, a fixtures/ change and a root toolchain change"
check 3 "AC 3: scripts/verify.sh runs the shadow gate beside the --all gate only, between stamp_begin and stamp_end, with BT_VERIFY_FULL unset and BT_VERIFY_SHADOW=0 as the back-out; the shadow never calls pnpm verify; the 'S226 AC 3' tests (flags, stamp kept beside a passing and a failing precise gate and with BT_VERIFY_FULL=1, a tracked-file-writing stand-in leaving no matching stamp, the back-out) pass"
check 4 "AC 4: each gate's result is appended to a log in the worktree's git directory, audit.sh story writes one Shadow gate row per result for the item (failed first), claims.ts takes a shadow item event and runs.ts carries the run's shadow results into the run entry; the 'S226 AC 4' tests pass"
check 5 "AC 5: node scripts/backlog-vault/verify-shadow.ts report reads the ledger through ledger.ts (no root package.json script, no loose scripts/*.ts); the 'S226 AC 5' test pins its output for a fixed ledger whose only miss is on an item's failed first gate"
check 6 "AC 6: no workflow under .github/workflows/ changed, and docs/v3/ARCHITECTURE.md and docs/v3/LAWS.md are untouched (S226's own diff)"
check 7 "AC 7: run-backlog's step 6 prints the report's trial line and puts the result to the owner at 20 observed (an ADR-030 rule 8 change or keep the full gate); the verify skill says what the shadow run is and that BT_VERIFY_SHADOW=0 turns it off"
check 8 "AC 8: the shared selection, the precise gate and the shadow step say what is selected, what is left to CI (coverage floors, law L6) and that the full gate alone decides"
check 9 "AC 9: S226 changed no file outside its fence (scripts/, the verify and run-backlog skills, docs/v3/backlog/, docs/v3/audit/, changelog.d/) and created scripts/verify-S226.sh"
check 10 "AC 9: S226's Status is done: its snapshot records done"

# The commit S226's own changes start from: `git merge-base origin/stage HEAD` when this grader was written.
BASE=1f3c2082cfda44225d26d25a2fcb0d53d7f2ebe1

TMP="$(mktemp -d /tmp/verify-S226.XXXXXX)"
trap 'rm -rf "$TMP"' EXIT
VAULT=scripts/backlog-vault
SELECT=$VAULT/test-selection.ts
SHADOW=$VAULT/verify-shadow.ts
HOOK=$VAULT/pre-commit-tests.ts
VERIFY=scripts/verify.sh
AUDIT=scripts/audit.sh
RUN_SKILL=.claude/skills/run-backlog/SKILL.md
VERIFY_SKILL=.claude/skills/verify/SKILL.md
TESTS=(test-selection.test.ts verify-shadow.test.ts)

story_own_changed_files S226 "$BASE" . >"$TMP/changed"

# Runs the story's test files once; each check then asks for its own titles.
TEST_OK=0
if [ -f "$VAULT/test-selection.test.ts" ] && [ -f "$VAULT/verify-shadow.test.ts" ]; then
	if (cd scripts/backlog-vault && pnpm exec vitest run "${TESTS[@]}" --reporter=json --outputFile="$TMP/r.json" >"$TMP/r.log" 2>&1); then
		TEST_OK=1
	fi
fi
# want_passed <check> <title> — a test whose full name contains <title> ran, and every such test passed.
want_passed() {
	local id="$1" title="$2"
	if [ "$TEST_OK" -ne 1 ]; then
		bad "$id" "the S226 test files are missing or failing; '$title' not proven"
		return
	fi
	node -e '
		const r = require(process.argv[1]);
		const hit = r.testResults.flatMap((t) => t.assertionResults).filter((a) => a.fullName.includes(process.argv[2]));
		process.exit(hit.length > 0 && hit.every((a) => a.status === "passed") ? 0 : 1);
	' "$TMP/r.json" "$title" || bad "$id" "no passing test named '$title'"
}
# section <file> <heading regex> — the lines from the heading to the next heading of the same level.
section() {
	awk -v h="$2" '$0 ~ h {f=1; print; next} f && /^## / {exit} f' "$1"
}

# --- Check 1: AC 1: one selection, shared, read from the workspace ---
if [ ! -f "$SELECT" ]; then
	bad 1 "$SELECT missing"
else
	grep -qE '^export function selectTests\(' "$SELECT" || bad 1 "$SELECT exports no selectTests function"
	tr '\n' ' ' <"$SELECT" | grep -qE 'import \{[^}]*\breadUnits\b[^}]*\} from "\./verify-plan\.ts"' || bad 1 "$SELECT does not read the units through readUnits (verify-plan.ts)"
fi
grep -qE 'from "\./test-selection\.ts"' "$HOOK" && grep -q 'selectTests(' "$HOOK" || bad 1 "the commit hook does not call the shared selectTests"
[ -f "$SHADOW" ] && grep -qE 'from "\./test-selection\.ts"' "$SHADOW" && grep -q 'selectTests(' "$SHADOW" || bad 1 "the precise gate ($SHADOW) does not call the shared selectTests"
grep -qE '\bpackageDirs\b|\btoolingDirs\b|function readPackages|function toolingSuites\b' "$HOOK" && bad 1 "the hook still holds its own unit lists or manifest readers (packageDirs, toolingDirs, readPackages, toolingSuites)"
want_passed 1 "S226 AC 1: the hook's selection for the units its lists named is unchanged"
want_passed 1 "S226 AC 1: a staged e2e/ change runs e2e's related tests"
want_passed 1 "S226 AC 1: a unit in pnpm-workspace.yaml that no list names runs its related tests"
want_passed 1 "S226 AC 1: the units and their dependents come from readUnits"

# --- Check 2: AC 2: the precise gate is defined and runnable ---
[ -f "$SHADOW" ] || bad 2 "$SHADOW missing"
want_passed 2 "S226 AC 2: a test-file-only change"
want_passed 2 "S226 AC 2: a service change"
want_passed 2 "S226 AC 2: a web component change"
want_passed 2 "S226 AC 2: a fixtures/ change runs the whole functions suite"
want_passed 2 "S226 AC 2: a root toolchain change runs everything"
want_passed 2 "S226 AC 2: the precise gate prints what it selected and exits nonzero when a part fails"

# --- Check 3: AC 3: shadow mode at the finishing gate ---
grep -q 'verify-shadow.ts' "$VERIFY" || bad 3 "$VERIFY never runs the shadow gate"
grep -q 'BT_VERIFY_SHADOW' "$VERIFY" || bad 3 "$VERIFY has no BT_VERIFY_SHADOW back-out"
grep -q 'env -u BT_VERIFY_FULL' "$VERIFY" || bad 3 "$VERIFY does not unset BT_VERIFY_FULL for the shadow run"
# Inside the `all)` branch, the shadow starts after stamp_begin (taken before the plan) and ends before stamp_end.
awk '/^\tall\)/{f=1} f && /^\t\t;;/{exit} f' "$VERIFY" >"$TMP/all-branch"
grep -n 'shadow_begin' "$TMP/all-branch" | head -1 | cut -d: -f1 >"$TMP/sb"
grep -n 'shadow_end' "$TMP/all-branch" | head -1 | cut -d: -f1 >"$TMP/se"
grep -n 'stamp_end' "$TMP/all-branch" | head -1 | cut -d: -f1 >"$TMP/st"
if [ ! -s "$TMP/sb" ] || [ ! -s "$TMP/se" ] || [ ! -s "$TMP/st" ] || [ "$(cat "$TMP/sb")" -gt "$(cat "$TMP/se")" ] || [ "$(cat "$TMP/se")" -gt "$(cat "$TMP/st")" ]; then
	bad 3 "the --all branch of $VERIFY does not run shadow_begin, then shadow_end, before stamp_end"
fi
[ -f "$SHADOW" ] && grep -nE '"(verify|verify:run)"|"scripts/verify\.sh"' "$SHADOW" >/dev/null && bad 3 "$SHADOW calls pnpm verify or verify.sh"
want_passed 3 "S226 AC 3: miss and disagreement flags"
want_passed 3 "S226 AC 3: a passing full gate with the shadow run on leaves a stamp the hook's skip matches"
want_passed 3 "S226 AC 3: a failing precise gate beside a passing full one leaves the stamp"
want_passed 3 "S226 AC 3: a shadow run started with BT_VERIFY_FULL=1 leaves the stamp"
want_passed 3 "S226 AC 3: a shadow stand-in that writes a tracked file leaves no stamp the hook's skip matches"
want_passed 3 "S226 AC 3: BT_VERIFY_SHADOW=0 turns the shadow run off"

# --- Check 4: AC 4: every shadow result is kept ---
grep -q 'verify-shadow.ts rows' "$AUDIT" || bad 4 "$AUDIT writes no Shadow gate rows"
grep -qE '^export const RUN_ITEM_KINDS = \[[^]]*"shadow"' $VAULT/claims.ts || bad 4 "claims.ts RUN_ITEM_KINDS has no shadow kind"
# (Into a file first: under pipefail, `head` closing the pipe early would fail the pipeline whatever grep found.)
awk '/^export function summarizeRun/{f=1} f' $VAULT/runs.ts | awk '/default:/{f=1} f' | head -8 >"$TMP/default" || true
grep -q 'shadow' "$TMP/default" || bad 4 "summarizeRun's default: comment does not name the shadow event"
grep -q 'Shadow gate' $VAULT/runs.ts || bad 4 "runs.ts renders no Shadow gate rows into the run entry"
want_passed 4 "S226 AC 4: each gate appends its result to the log in the worktree's git directory"
want_passed 4 "S226 AC 4: the shadow run event"
want_passed 4 "S226 AC 4: the run entry's Shadow gate rows"
want_passed 4 "S226 AC 4: a failed gate followed by a passing one leaves both results in the passing gate's fragment"

# --- Check 5: AC 5: the report ---
[ -f "$SHADOW" ] && grep -qE 'from "\./ledger\.ts"' "$SHADOW" || bad 5 "$SHADOW does not read the ledger through ledger.ts"
grep -qx 'package.json' "$TMP/changed" && bad 5 "S226 changed the root package.json"
grep -E '^scripts/[^/]+\.ts$' "$TMP/changed" >"$TMP/loose" && bad 5 "S226 changed a loose scripts/*.ts: $(tr '\n' ' ' <"$TMP/loose")"
want_passed 5 "S226 AC 5: the report's output for a fixed ledger"

# --- Check 6: AC 6: CI and the gate's verdict are unchanged ---
grep -E '^\.github/workflows/|^docs/v3/ARCHITECTURE\.md$|^docs/v3/LAWS\.md$' "$TMP/changed" >"$TMP/ci" && bad 6 "S226 changed: $(tr '\n' ' ' <"$TMP/ci")"

# --- Check 7: AC 7: the rule says when to ask ---
section "$RUN_SKILL" '^## 6\. Stop' >"$TMP/step6"
grep -q 'verify-shadow.ts report' "$TMP/step6" || bad 7 "run-backlog's step 6 does not print the shadow report's trial line"
grep -q 'reads 20 observed' "$TMP/step6" && grep -q 'ADR-030 rule 8' "$TMP/step6" && grep -qi 'owner' "$TMP/step6" || bad 7 "run-backlog's step 6 does not put the result to the owner at 20 observed (ADR-030 rule 8)"
grep -qi 'shadow' "$VERIFY_SKILL" && grep -q 'BT_VERIFY_SHADOW=0' "$VERIFY_SKILL" || bad 7 "$VERIFY_SKILL does not say what the shadow run is and that BT_VERIFY_SHADOW=0 turns it off"

# --- Check 8: AC 8: comments are true ---
if [ -f "$SELECT" ]; then
	grep -qi 'coverage' "$SELECT" && grep -q 'CI' "$SELECT" || bad 8 "$SELECT does not say what it leaves to CI (coverage floors)"
fi
if [ -f "$SHADOW" ]; then
	grep -q 'law L6' "$SHADOW" && grep -qi 'coverage floors' "$SHADOW" || bad 8 "$SHADOW does not say coverage floors (law L6) are left to CI"
	grep -qi 'full gate alone decides' "$SHADOW" || bad 8 "$SHADOW does not say the full gate alone decides"
fi
grep -qi 'full gate alone decides' "$VERIFY" || bad 8 "$VERIFY's shadow step does not say the full gate alone decides"

# --- Check 9: AC 9: inside the fence ---
while IFS= read -r f; do
	[ -n "$f" ] || continue
	case "$f" in
		scripts/* | .claude/skills/verify/SKILL.md | .claude/skills/run-backlog/SKILL.md | docs/v3/backlog/* | docs/v3/audit/* | changelog.d/S226.md) ;;
		*) bad 9 "changed outside the fence: $f" ;;
	esac
done <"$TMP/changed"
grep -qx 'scripts/verify-S226.sh' "$TMP/changed" || bad 9 "scripts/verify-S226.sh is not among S226's own changes"

# --- Check 10: AC 9: status done ---
[ "$(story_snapshot_status S226)" = "done" ] || bad 10 "S226's snapshot does not record Status done"

report "verify-S226"
exit $?
