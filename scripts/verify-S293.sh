#!/usr/bin/env bash
# Grader for story S293 — the backlog tools find the records wherever they are: a resolver (TypeScript and shell
# forms) says where, every git question about a record goes to the records' repository, a record names the product
# commit it shipped in, `audit.sh landed` proves a story reached stage, one commit helper writes to a separate
# backlog checkout, and with no backlog configured every tool answers as before. A commit-time proof of this story
# (S84). Contract: frame note 00, "Verify-script contract" (docs/v3/backlog/frame/). No network: the tests build
# temporary repositories (a bare one stands in for the backlog's remote, github-fake.ts for GitHub). No writes
# outside /tmp. Does its own checking (never `pnpm verify`); runs only the story's own Vitest files below.
# AC 3's recorded run (layout-parity.ts against the real ledger, and the S267 and S100 reverifies) is evidence in the
# completion entry, not a check here: this grader must finish in 60 seconds.

set -uo pipefail
cd "$(dirname "$0")/.."

# shellcheck source=lib/checks.sh
source "$(dirname "$0")/lib/checks.sh"

check 1 "AC 1: one resolver in two forms (scripts/backlog-vault/backlog-dir.ts, scripts/lib/backlog-dir.sh): BT_BACKLOG_DIR, then the main checkout's .backlog, then docs/v3, then none; a folder without AUDIT.md passed over with a warning; a worktree finds the main checkout's .backlog; the shell form agrees; a folder in the product's own repository (inside it, or another clone of it) is passed over; a symlinked .backlog resolves to its real path; the separate layout exports BT_AUDIT_LEDGER and a grader runs without it; its 'S293 AC 1' tests pass"
check 2 "AC 2: every git question about a record runs in the records' repository (origin/main in the separate layout), review-gate skips its pull request scan there, cli.ts reads the docs from the product checkout, INDEX.md links into the backlog checkout and audit.jsonl is built there; its 'S293 AC 2' tests pass against both layouts"
check 3 "AC 3: scripts/backlog-vault/layout-parity.ts --base <sha> compares the base commit's tools with the changed ones in today's layout, installs its base worktree's dependencies offline only (or links them), and its 'S293 AC 3' tests catch a changed helper and pass unchanged tools"
check 4 "AC 4: in the separate layout audit.sh story refuses a dirty product tree and writes Shipped in, branch and Product repo rows; review, parity and answers entries carry Product commit; shipping_commit reads Shipped in, then anchors.tsv, and refuses an entry with neither; today's layout writes as before; a failed run commits no completion entry and pushes nothing; its 'S293 AC 4' tests pass"
check 5 "AC 5: audit.sh landed S<N> --pr <n> writes a landed entry (pull request and merge commit) and refuses a commit not on stage, an unmerged pull request, one whose merge commit lacks the shipped commit, and a bug; the landed kind moves no count, As of line or run summary; github.ts status S<N> done refuses without a newer landed entry in the separate layout, B<N> unchanged; its 'S293 AC 5' tests pass"
check 6 "AC 6: migration/anchors.tsv is read through one ledger.ts function, and a pre-cut story's tip and review's base resolve to the same product commits as in today's layout; its 'S293 AC 6' test passes"
check 7 "AC 7: review-debt.sh and parity-debt.sh read record drift from the backlog repository and product drift from the product repository, giving the same --json for one backlog laid out both ways; its 'S293 AC 7' tests pass"
check 8 "AC 8: pnpm backlog:commit (scripts/backlog-vault/commit.ts) locks like withClaimsLock (a withDirLock call, no flock), commits only the named paths, rebases, re-checks, pushes with retries, has --no-push, aborts a rebase conflict naming the file and sets the writer's commit aside, pushes nothing after a failed fast check, counts unpushed commits offline, and guards the tool version; its 'S293 AC 8' tests pass"
check 9 "AC 9: cli.ts check --backlog-only checks only the records (fragments, AUDIT.md's SHA-256, the chain, one item per ID, fields blocks) in seconds; its 'S293 AC 9' test times it and pins its failures"
check 10 "AC 10: with no records found backlog:build lists only the docs, backlog:search exits 3, audit.sh writers refuse; backlog:clone refuses before the cut; backlog:clone and backlog:pull run backlog-dir.ts; .backlog/ and a .backlog symlink are git- and prettier-ignored, and so is an interrupted clone's .backlog.clone-*/; its 'S293 AC 10' tests pass"
check 11 "AC 11: the resolver, the commit helper, shipping_commit and audit.sh landed say which layout they read, from which repository, and quote the owner"
check 12 "AC 12: no file outside the fence, no rule file and no shipped grader changed; S293's snapshot records done"

# The commit S293's own changes start from: `git merge-base origin/stage HEAD` when this grader was written.
BASE=c1cf4f022dca8325c8d4f0fb35052626502ac35a

TMP="$(mktemp -d /tmp/verify-S293.XXXXXX)"
trap 'rm -rf "$TMP"' EXIT
VAULT=scripts/backlog-vault
TESTS=(backlog-dir.test.ts backlog-layouts.test.ts backlog-debt-layouts.test.ts audit-landed.test.ts commit.test.ts backlog-missing.test.ts layout-parity.test.ts)

story_own_changed_files S293 "$BASE" . >"$TMP/changed"

present=()
for t in "${TESTS[@]}"; do [ -f "$VAULT/$t" ] && present+=("$t"); done
if [ "${#present[@]}" -gt 0 ]; then
	# Vitest's file filters match a substring (an absolute path too), so `commit.test.ts` would also run
	# precommit.test.ts, which proves nothing here and costs the 60-second budget: it is excluded by name.
	(cd "$VAULT" && pnpm exec vitest run "${present[@]}" --exclude '**/precommit.test.ts' --reporter=json --outputFile="$TMP/r.json" >"$TMP/r.log" 2>&1) || echo "note: an S293 test failed or did not run (see each check)"
fi
# Every test's status and full name, one `<status><TAB><full name>` line each, read from the run's report once (one
# node, not one per title: the 60-second budget).
[ -f "$TMP/r.json" ] && node -e '
	const r = require(process.argv[1]);
	for (const a of r.testResults.flatMap((t) => t.assertionResults)) console.log(`${a.status}\t${a.fullName.replace(/\n/g, " ")}`);
' "$TMP/r.json" >"$TMP/results.tsv"
# want_passed <check> <title> — a test whose full name contains <title> ran, and every such test passed.
want_passed() {
	local id="$1" title="$2" hits
	if [ ! -f "$TMP/results.tsv" ]; then
		bad "$id" "the tests did not run; '$title' not proven"
		return
	fi
	# The lines whose name holds the title (the status column holds no title's text), captured, never piped into
	# `grep -q` under pipefail (checklist item 38).
	hits="$(cut -f2- "$TMP/results.tsv" | grep -nF -- "$title" | cut -d: -f1 || true)"
	if [ -z "$hits" ]; then
		bad "$id" "no passing test named '$title'"
		return
	fi
	local n
	for n in $hits; do
		[ "$(sed -n "${n}p" "$TMP/results.tsv" | cut -f1)" = passed ] || { bad "$id" "no passing test named '$title'"; return; }
	done
}
# prose <file> — the file's comment text joined into one line, markers dropped, whitespace collapsed.
prose() { sed -E 's#^[[:space:]]*(/\*\*|\*/|\*|//|\#)[[:space:]]?##' "$1" 2>/dev/null | tr '\n' ' ' | tr -s '[:space:]' ' '; }
# has_all <check> <file> <phrase>… — each phrase is in the file's comment prose.
has_all() {
	local id="$1" file="$2" text p
	shift 2
	text="$(prose "$file")"
	for p in "$@"; do grep -qF -- "$p" <<<"$text" || bad "$id" "$file does not say '$p'"; done
}

# --- Check 1: AC 1: one resolver, in two forms ---
[ -f "$VAULT/backlog-dir.ts" ] && grep -qE '^export function resolveBacklog\(' "$VAULT/backlog-dir.ts" || bad 1 "$VAULT/backlog-dir.ts exports no resolveBacklog"
[ -f scripts/lib/backlog-dir.sh ] && grep -qE '^backlog_resolve\(\)' scripts/lib/backlog-dir.sh || bad 1 "scripts/lib/backlog-dir.sh defines no backlog_resolve"
for t in "S293 AC 1: BT_BACKLOG_DIR holding AUDIT.md comes first" "S293 AC 1: the main checkout's .backlog comes next" \
	"S293 AC 1: today's docs/v3 comes third" "S293 AC 1: none when no records are found" \
	"S293 AC 1: a BT_BACKLOG_DIR or .backlog without AUDIT.md is passed over with one warning" \
	"S293 AC 1: a worktree finds the main checkout's .backlog" "S293 AC 1: the shell form agrees with the TypeScript form" \
	"S293 AC 1: a folder inside the product repository is passed over" "S293 AC 1: another clone of the product is passed over" \
	"S293 AC 1: a symlinked .backlog resolves to its real path" \
	"S293 AC 1: in the separate layout the resolver exports BT_AUDIT_LEDGER" "S293 AC 1: a grader runs without the resolver's BT_AUDIT_LEDGER"; do
	want_passed 1 "$t"
done

# --- Check 2: AC 2: every git question goes to the records' repository ---
for t in "S293 AC 2: ledgerBase" "S293 AC 2: shipping_commit and story_tip" "S293 AC 2: story_snapshot_file" \
	"S293 AC 2: github.ts's fragment list" "S293 AC 2: live-check.ts's records at a ref" "S293 AC 2: audit.sh apply" \
	"S293 AC 2: audit.sh create" "S293 AC 2: record_changes, story_changes and migrated_deletions" "S293 AC 2: review-gate.sh" \
	"S293 AC 2: cli.ts reads the docs from the product checkout" "S293 AC 2: INDEX.md links into the backlog checkout"; do
	want_passed 2 "$t"
done

# --- Check 3: AC 3: today's answers are unchanged ---
if [ -f "$VAULT/layout-parity.ts" ]; then
	grep -qF -- "--frozen-lockfile" "$VAULT/layout-parity.ts" && grep -qF -- "--offline" "$VAULT/layout-parity.ts" ||
		bad 3 "layout-parity.ts does not install its base worktree's dependencies with --frozen-lockfile --offline"
	# Each install call names its arguments on one line: `"install"` never without `"--offline"` beside it. The lines
	# are captured first, never piped into `grep -q` under pipefail (checklist item 38).
	installs="$(grep -E '"install"' "$VAULT/layout-parity.ts" || true)"
	[ -n "$installs" ] || bad 3 "layout-parity.ts runs no install for a base whose lockfile differs"
	[ -n "$(grep -vF -- '"--offline"' <<<"$installs")" ] && bad 3 "layout-parity.ts has an install without --offline"
	grep -qF -- "--base" "$VAULT/layout-parity.ts" || bad 3 "layout-parity.ts takes no --base"
else
	bad 3 "$VAULT/layout-parity.ts missing"
fi
for t in "S293 AC 3: a changed helper is caught" "S293 AC 3: unchanged tools pass"; do want_passed 3 "$t"; done

# --- Check 4: AC 4: explicit rows ---
for t in "S293 AC 4: audit.sh story refuses a dirty product tree" "S293 AC 4: the completion entry names its product commit" \
	"S293 AC 4: a fix round's newer entry wins" "S293 AC 4: review, parity and answers entries carry the product commit" \
	"S293 AC 4: shipping_commit reads Shipped in, then anchors" "S293 AC 4: shipping_commit refuses an entry with neither" \
	"S293 AC 4: today's layout writes as before" "S293 AC 4: a failed run writes no completion entry and pushes nothing"; do
	want_passed 4 "$t"
done

# --- Check 5: AC 5: audit.sh landed ---
grep -qE '^\s*landed\)' scripts/audit.sh || bad 5 "audit.sh has no landed mode"
for t in "S293 AC 5: landed writes an entry naming the pull request and its merge commit" "S293 AC 5: landed refuses a commit not on stage" \
	"S293 AC 5: landed refuses an unmerged pull request" "S293 AC 5: landed refuses a bug" "S293 AC 5: the landed kind moves no count" \
	"S293 AC 5: status S<N> done refuses without a landed entry" "S293 AC 5: status B<N> done needs no landed entry" \
	"S293 AC 5: landed refuses a pull request whose merge commit lacks the shipped commit"; do
	want_passed 5 "$t"
done

# --- Check 6: AC 6: anchors.tsv ---
grep -qE '^export function readAnchors\(' "$VAULT/ledger.ts" || bad 6 "ledger.ts exports no readAnchors"
want_passed 6 "S293 AC 6: a pre-cut story's tip and review's base resolve through anchors.tsv"

# --- Check 7: AC 7: the debt scripts read two histories ---
for t in "S293 AC 7: review-debt.sh --json is the same both ways" "S293 AC 7: parity-debt.sh --json is the same both ways" \
	"S293 AC 7: record drift from the backlog repository and product drift from the product repository"; do
	want_passed 7 "$t"
done

# --- Check 8: AC 8: one commit helper ---
if [ -f "$VAULT/commit.ts" ]; then
	# A withDirLock( call on a line that is no comment (the header names it too), captured first, never piped into
	# `grep -q` under pipefail (checklist item 38).
	calls="$(grep -vE '^[[:space:]]*(\*|//|/\*)' "$VAULT/commit.ts" | grep -E '\bwithDirLock\(' || true)"
	[ -n "$calls" ] || bad 8 "commit.ts does not lock the way withClaimsLock does (no withDirLock( call)"
	# A call, not the header's word for what it avoids: `"flock"` passed to a spawn, or a `flock -…` command line.
	grep -qE '"flock"|flock -' "$VAULT/commit.ts" && bad 8 "commit.ts uses flock"
else
	bad 8 "$VAULT/commit.ts missing"
fi
grep -qE '"backlog:commit": "node scripts/backlog-vault/commit.ts' package.json || bad 8 "package.json has no backlog:commit running commit.ts"
for t in "S293 AC 8: a clean push" "S293 AC 8: --no-push then a push" "S293 AC 8: a rejected push rebases and succeeds" \
	"S293 AC 8: a rebase conflict" "S293 AC 8: offline" "S293 AC 8: the tool version guard" \
	"S293 AC 8: every audit.sh writer commits in the separate layout" "S293 AC 8: a failed fast check pushes nothing"; do
	want_passed 8 "$t"
done

# --- Check 9: AC 9: a fast check ---
want_passed 9 "S293 AC 9: check --backlog-only"

# --- Check 10: AC 10: missing checkout ---
grep -qF '"backlog:clone": "node scripts/backlog-vault/backlog-dir.ts clone"' package.json || bad 10 "package.json has no backlog:clone running backlog-dir.ts clone"
grep -qF '"backlog:pull": "node scripts/backlog-vault/backlog-dir.ts pull"' package.json || bad 10 "package.json has no backlog:pull running backlog-dir.ts pull"
git check-ignore -q .backlog.clone-1/AUDIT.md || bad 10 "an interrupted clone's .backlog.clone-<pid>/ is not git-ignored"
grep -qxF ".backlog.clone-*/" .prettierignore || bad 10 ".prettierignore does not ignore an interrupted clone's .backlog.clone-*/"
# A symlink named .backlog (to a checkout elsewhere) is no directory, so `.backlog/` alone misses it.
grep -qxF ".backlog" .gitignore || bad 10 ".gitignore does not ignore a .backlog symlink (a .backlog line)"
grep -qxF ".backlog" .prettierignore || bad 10 ".prettierignore does not ignore a .backlog symlink (a .backlog line)"
grep -qxF ".backlog/" .gitignore || bad 10 ".gitignore does not ignore .backlog/"
grep -qxF ".backlog/" .prettierignore || bad 10 ".prettierignore does not ignore .backlog/"
for t in "S293 AC 10: backlog:build" "S293 AC 10: backlog:search exits 3" "S293 AC 10: audit.sh writers refuse" "S293 AC 10: backlog:clone refuses"; do
	want_passed 10 "$t"
done

# --- Check 11: AC 11: comments are true ---
has_all 11 "$VAULT/backlog-dir.ts" "separate layout" "today's layout" "git-common-dir" "Issues stay, records move (Recommended)"
has_all 11 scripts/lib/backlog-dir.sh "separate layout" "today's layout" "backlog-dir.ts"
has_all 11 "$VAULT/commit.ts" "separate layout" "The backlog repo could be just direct commits." "withClaimsLock" "--no-push"
has_all 11 scripts/lib/reverify.sh "separate layout" "today's layout" "anchors.tsv" "Shipped in"
has_all 11 scripts/audit.sh "landed" "Yes, both (Recommended)" "origin/stage"

# --- Check 12: AC 12: the fence ---
outside="$(grep -vE '^(scripts/|package\.json$|turbo\.json$|\.gitignore$|\.prettierignore$|docs/v3/backlog/|docs/v3/audit/|changelog\.d/S293\.md$)' "$TMP/changed" | grep -v '^$' || true)"
[ -z "$outside" ] || bad 12 "files outside the fence: $(tr '\n' ' ' <<<"$outside")"
grep -qE '^changelog\.d/' "$TMP/changed" && ! grep -qxF changelog.d/S293.md "$TMP/changed" && bad 12 "a changelog fragment other than S293's changed"
rules="$(grep -E '^(CLAUDE\.md|docs/v3/LOOP\.md|docs/v3/LAWS\.md|\.claude/|docs/v3/backlog/frame/00 )' "$TMP/changed" || true)"
[ -z "$rules" ] || bad 12 "rule files changed: $(tr '\n' ' ' <<<"$rules")"
graders="$(grep -E '^scripts/verify-[A-Z][0-9]+\.sh$' "$TMP/changed" | grep -vxF scripts/verify-S293.sh || true)"
[ -z "$graders" ] || bad 12 "shipped graders changed: $(tr '\n' ' ' <<<"$graders")"
grep -qxF scripts/verify-S293.sh "$TMP/changed" || bad 12 "scripts/verify-S293.sh is not among S293's own files"
[ "$(story_snapshot_status S293)" = "done" ] || bad 12 "S293's snapshot does not record done (scripts/audit.sh story S293 writes it)"

# AC 3's recorded run is evidence, not a check (it reads the real ledger and takes about ten minutes): its committed
# output is printed here, so the completion entry `audit.sh story` writes from this grader's output carries it.
EVIDENCE="$VAULT/fixtures/s293-layout-parity.txt"
if [ -f "$EVIDENCE" ]; then
	echo "--- AC 3's recorded run (${EVIDENCE}; each answer compared is listed there) ---"
	grep -v '^same' "$EVIDENCE"
	echo "($(grep -c '^same' "$EVIDENCE") answers compared, each the same in both worktrees)"
fi

report "verify-S293"
exit $?
