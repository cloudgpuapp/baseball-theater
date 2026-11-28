#!/usr/bin/env bash
# Grader for story S222 — a commit made right after a passing finishing gate skips the commit hook's test rerun: the
# full `pnpm verify` stamps the working tree it checked (scripts/verify-stamp.ts) and scripts/pre-commit-tests.ts skips
# its tests only on that same tree, plus the item's own completion fragment audit.sh story adds after the gate. A commit-time
# proof of this story (S84). Contract: frame note 00, "Verify-script contract" (docs/v3/backlog/frame/).
# No network. No writes outside /tmp. Does its own checking (never `pnpm verify`); runs only the story-scoped Vitest
# file named below (its tests tagged "S222 AC <n>").

set -uo pipefail
cd "$(dirname "$0")/.."

# shellcheck source=lib/checks.sh
source "$(dirname "$0")/lib/checks.sh"

check 1 "AC 1: a passing full pnpm verify (--all, or --full / BT_VERIFY_FULL=1) writes a stamp (manifest of path, mode and content hash of every tracked and untracked, not ignored, file; one hash over it; the mode; the time) in the worktree's own git directory, only when the manifests taken at the gate's start and end match; a narrowed run never writes or removes one; a failed full run writes none and removes any there: scripts/verify-stamp.ts, scripts/verify.sh calling it in both full branches, and the 'S222 AC 1' tests in scripts/backlog-vault/verify-stamp.test.ts pass"
check 2 "AC 2: scripts/pre-commit-tests.ts skips its test run, printing one line naming the stamp it matched, only when the working tree matches the stamp (the same manifest function), allowing only the branch's item's own added completion fragment under docs/v3/audit/ (isOwnRecord, kind completed); BT_SKIP_PRECOMMIT_TESTS kept; the 'S222 AC 2' tests (same tree, changed byte, added file, deleted file, own added fragment, other own record kinds, changed own fragment, no stamp, narrowed run) pass"
check 3 "AC 3: the bug-worker brief in .claude/skills/run-backlog/SKILL.md and .claude/agents/bug-worker.md put changelog.d/B<N>.md before pnpm verify --all"
check 4 "AC 4: .husky/pre-commit still runs lint-staged and cli.ts pre-commit on every commit, before the test step, with no early exit added"
check 5 "AC 5: S222's newest text record has a **Measured:** note with a finished item's commit time before and after"
check 6 "AC 6: the hook's header comment and the stamp writer's comment say what is hashed, what difference is allowed and why the skip is safe"
check 7 "AC 7: S222's Status is done: its snapshot records done"
check 8 "AC 7: S222 changed no file outside its fence (scripts/, .husky/, the verify and run-backlog skills, the bug-worker agent, docs/v3/backlog/, docs/v3/audit/, changelog.d/) and created scripts/verify-S222.sh"

# The commit S222's own changes start from: `git merge-base origin/stage HEAD` when this grader was written.
BASE=8ee26d075978362e70d3f2ce4435262561d259b8

TMP="$(mktemp -d /tmp/verify-S222.XXXXXX)"
trap 'rm -rf "$TMP"' EXIT
STAMP=scripts/verify-stamp.ts
HOOK=scripts/pre-commit-tests.ts
VERIFY=scripts/verify.sh
TEST=scripts/backlog-vault/verify-stamp.test.ts
SKILL=.claude/skills/run-backlog/SKILL.md
AGENT=.claude/agents/bug-worker.md
HUSKY=.husky/pre-commit

story_own_changed_files S222 "$BASE" . >"$TMP/changed"

# Runs the story's test file once; each check then asks for its own titles.
TEST_OK=0
if [ -f "$TEST" ]; then
	if (cd scripts && pnpm exec vitest run --config backlog-vault/vitest.config.ts verify-stamp.test.ts --reporter=json --outputFile="$TMP/r.json" >"$TMP/r.log" 2>&1); then
		TEST_OK=1
	fi
fi
# want_passed <check> <title> — the test whose full name contains <title> ran and passed.
want_passed() {
	local id="$1" title="$2"
	if [ "$TEST_OK" -ne 1 ]; then
		bad "$id" "$TEST missing or failing; '$title' not proven"
		return
	fi
	node -e '
		const r = require(process.argv[1]);
		const hit = r.testResults.flatMap((t) => t.assertionResults).filter((a) => a.fullName.includes(process.argv[2]));
		process.exit(hit.length > 0 && hit.every((a) => a.status === "passed") ? 0 : 1);
	' "$TMP/r.json" "$title" || bad "$id" "no passing test named '$title'"
}

# --- Check 1: AC 1: the stamp writer ---
if [ ! -f "$STAMP" ]; then
	bad 1 "$STAMP does not exist"
else
	grep -qE '^export function treeManifest\b' "$STAMP" || bad 1 "$STAMP exports no treeManifest"
	grep -qF 'rev-parse' "$STAMP" && grep -qF 'git-dir' "$STAMP" || bad 1 "$STAMP does not place the stamp in the worktree's own git directory (git rev-parse --*git-dir)"
fi
# Both full branches of verify.sh begin before turbo and end after it; the full branch no longer `exec`s turbo.
grep -cE 'verify-stamp\.ts" begin|verify-stamp\.ts begin' "$VERIFY" | grep -qE '^[1-9]' || bad 1 "$VERIFY never starts the stamp (verify-stamp.ts begin)"
grep -cE 'verify-stamp\.ts" end|verify-stamp\.ts end' "$VERIFY" | grep -qE '^[1-9]' || bad 1 "$VERIFY never ends the stamp (verify-stamp.ts end)"
grep -qE '^\s*exec pnpm exec turbo run lint' "$VERIFY" && bad 1 "$VERIFY still execs the full run, so nothing can stamp after it"
for t in \
	"S222 AC 1: a passing full run writes the stamp" \
	"S222 AC 1: an edit, an added file and a deleted file each change the manifest" \
	"S222 AC 1: a file changed between the gate's start and end leaves no stamp" \
	"S222 AC 1: the stamp lives in the worktree's own git directory" \
	"S222 AC 1: a narrowed run never writes or removes a stamp" \
	"S222 AC 1: a failed full run writes none and removes the old stamp" \
	"S222 AC 1: verify.sh"; do
	want_passed 1 "$t"
done

# --- Check 2: AC 2: the hook's skip ---
grep -qE 'from "\./verify-stamp\.ts"' "$HOOK" || bad 2 "$HOOK does not use scripts/verify-stamp.ts (one manifest function, ADR-025)"
grep -qF 'BT_SKIP_PRECOMMIT_TESTS' "$HOOK" || bad 2 "$HOOK lost BT_SKIP_PRECOMMIT_TESTS"
[ -f "$STAMP" ] && { grep -qE 'import \{[^}]*isOwnRecord[^}]*\} from "\./backlog-vault/claims\.ts"' "$STAMP" || bad 2 "$STAMP does not take the allowed fragments from isOwnRecord (scripts/backlog-vault/claims.ts)"; }
[ -f "$STAMP" ] && { grep -qF -- '-completed.md' "$STAMP" || bad 2 "$STAMP does not limit the allowance to the item's completion fragment (-<ID>-completed.md)"; }
for t in \
	"S222 AC 2: the same tree skips" \
	"S222 AC 2: one changed byte in a tracked file runs" \
	"S222 AC 2: an added untracked file runs" \
	"S222 AC 2: a deleted file runs" \
	"S222 AC 2: only the item's own added ledger fragment skips" \
	"S222 AC 2: an own text record or other ledger kind added after the gate runs" \
	"S222 AC 2: a changed own fragment runs" \
	"S222 AC 2: no stamp runs" \
	"S222 AC 2: a narrowed run writes no stamp, so it runs" \
	"S222 AC 2: the hook"; do
	want_passed 2 "$t"
done

# --- Check 3: AC 3: the bug's changelog fragment before its gate ---
order_ok() { # <file> <line pattern> — on the matching line, changelog.d/B<N>.md comes before pnpm verify --all
	local line
	line="$(grep -E "$2" "$1" | head -1)"
	[ -n "$line" ] || return 1
	node -e '
		const l = process.argv[1];
		const c = l.indexOf("changelog.d/B<N>.md"), v = l.indexOf("pnpm verify --all");
		process.exit(c >= 0 && v >= 0 && c < v ? 0 : 1);
	' -- "$line"
}
order_ok "$SKILL" '^> If issue #<N> is closed' || bad 3 "$SKILL's bug brief does not put changelog.d/B<N>.md before pnpm verify --all"
order_ok "$AGENT" '^- Order: read the bug' || bad 3 "$AGENT's Order does not put changelog.d/B<N>.md before pnpm verify --all"

# --- Check 4: AC 4: lint and the notes step still run ---
ls_line="$(grep -nE '^pnpm exec lint-staged' "$HUSKY" | head -1 | cut -d: -f1)"
cli_line="$(grep -nE '^node scripts/backlog-vault/cli\.ts pre-commit' "$HUSKY" | head -1 | cut -d: -f1)"
test_line="$(grep -nE '^node scripts/pre-commit-tests\.ts' "$HUSKY" | head -1 | cut -d: -f1)"
if [ -z "$ls_line" ] || [ -z "$cli_line" ] || [ -z "$test_line" ]; then
	bad 4 "$HUSKY lacks lint-staged, cli.ts pre-commit or pre-commit-tests.ts"
elif [ "$ls_line" -gt "$test_line" ] || [ "$cli_line" -gt "$test_line" ]; then
	bad 4 "$HUSKY runs the test step before lint-staged or cli.ts pre-commit"
fi
# Only the partially-staged refusal may exit early; nothing may skip lint or the notes step.
[ "$(grep -cE '^\s*exit\b' "$HUSKY")" -le 1 ] || bad 4 "$HUSKY gained an early exit"
grep -qE 'verify-stamp|stamp' "$HUSKY" && grep -qE '^\s*(if|\[).*stamp' "$HUSKY" && bad 4 "$HUSKY branches on the stamp itself (the skip belongs to the test step only)"

# --- Check 5: AC 5: Measured ---
node scripts/backlog-vault/text-records.ts newest S222 >"$TMP/text" 2>/dev/null || bad 5 "no text record for S222"
measured="$(grep -E '^\*\*Measured:\*\*' "$TMP/text" | head -1)"
if [ -z "$measured" ]; then
	bad 5 "S222's text has no **Measured:** note"
else
	n="$(grep -oE '[0-9]+(\.[0-9]+)? ?(s|ms|seconds?|min|minutes?)\b' <<<"$measured" | wc -l)"
	[ "$n" -ge 2 ] || bad 5 "the **Measured:** note does not give two times (before and after)"
	grep -qiE 'before' <<<"$measured" && grep -qiE 'after' <<<"$measured" || bad 5 "the **Measured:** note does not say which time is before and which after"
fi

# --- Check 6: AC 6: comments ---
head_hook="$(sed -n '1,/^\*\//p' "$HOOK")"
for w in stamp manifest "full graph" "docs/v3/audit/"; do
	grep -qiF "$w" <<<"$head_hook" || bad 6 "$HOOK's header comment does not mention '$w'"
done
if [ -f "$STAMP" ]; then
	head_stamp="$(sed -n '1,/^\*\//p' "$STAMP")"
	for w in "content hash" mode untracked "docs/v3/audit/" isOwnRecord "full graph" safe; do
		grep -qiF "$w" <<<"$head_stamp" || bad 6 "$STAMP's header comment does not mention '$w'"
	done
fi
grep -qiE 'stamp' "$VERIFY" || bad 6 "$VERIFY's comments do not mention the stamp"

# --- Check 7: AC 7: Status done ---
[ "$(story_snapshot_status S222)" = "done" ] || bad 7 "S222's snapshot does not record Status done"

# --- Check 8: AC 7: fence ---
fence='^(scripts/|\.husky/|\.claude/skills/verify/SKILL\.md$|\.claude/skills/run-backlog/SKILL\.md$|\.claude/agents/bug-worker\.md$|docs/v3/backlog/|docs/v3/audit/|changelog\.d/)'
while IFS= read -r f; do
	[ -z "$f" ] && continue
	grep -qE "$fence" <<<"$f" || bad 8 "outside the fence: $f"
done <"$TMP/changed"
own_added="$(story_own_diff S222 "$BASE" --name-status --diff-filter=A -- scripts/verify-S222.sh)"
[ -n "$own_added" ] || [ -n "$(git ls-files --others --exclude-standard -- scripts/verify-S222.sh)" ] || bad 8 "scripts/verify-S222.sh was not created by S222"

report "verify-S222"
exit $?
