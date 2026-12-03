#!/usr/bin/env bash
# Grader for story S295 — a /run-backlog run's state and the owner's open questions move into the private backlog
# repository (runs/<run id>/, runs/ended/, pending/needs-input.md), every reader finds them through S293's resolver,
# a run commits on every event and pushes at its checkpoints, and the run's end prunes its reports. A commit-time
# proof of this story (S84). Contract: frame note 00, "Verify-script contract" (docs/v3/backlog/frame/). No network:
# every test runs against temporary repositories with a local bare origin, and AC 5's carry-over is read from the
# local backlog checkout's history. No writes outside /tmp. Does its own checking (never `pnpm verify`); runs only the
# story's own Vitest files below.

set -uo pipefail
cd "$(dirname "$0")/.."

# shellcheck source=lib/checks.sh
source "$(dirname "$0")/lib/checks.sh"

check 1 "AC 1: S295's snapshot holds the Owner answer (run reports) line quoting 'Commit, prune at end (Recommended)'"
check 2 "AC 2: none of runs.ts, claims.ts, in-flight.ts, verify-shadow.ts, search.ts, cli.ts, github.ts, audit.sh, review-debt.sh, parity-debt.sh, story-notes.sh or review-gate.sh names .run/ or .pending/ itself; the resolver gives the run state; its 'S295 AC 2' tests pass (the debt scripts report an open run's tracker from <backlog>/runs/)"
check 3 "AC 3: claims.ts commits through pnpm backlog:commit --no-push and pushes at the checkpoints (run start, park, merged, review-start, interrupted, run end); its 'S295 AC 3' tests pass (an event's local commit, a checkpoint's push, two clones' findings.md and rules-pending.md appends merging); commit.ts stages deletions (#918) and its test passes"
check 4 "AC 4: audit.sh run deletes the run's reports/ in the run entry's commit and moves run.json to runs/ended/; its 'S295 AC 4' test passes"
check 5 "AC 5: a tool that finds the product checkout's old .run/ or .pending/ warns once naming the new place (its 'S295 AC 5' test passes); one commit in the backlog checkout's history adds runs/ended/R20261125T180846Z.json, runs/ended/R20261128T131047Z.json and pending/needs-input.md; the backlog ignores runs/claims.lock/ and runs/**/.*.tmp; its history never holds savant-video-options.md or legal-savant-video.md"
check 6 "AC 6: no rule file (CLAUDE.md, docs/v3/LOOP.md, frame note 00, .claude/skills/, .claude/agents/) names .run/ or .pending/; CLAUDE.md, LOOP.md, frame note 00 and the run-backlog skill name runs/<run id>/ and pending/needs-input.md and say a run commits on every run event and pushes at its checkpoints"
check 7 "AC 7: the changed tools' comments say where run state is now (backlog-dir.ts, claims.ts, runs.ts, in-flight.ts, commit.ts, audit.sh, review-debt.sh, parity-debt.sh, story-notes.sh)"
check 8 "AC 8: no file outside the fence, no shipped grader changed; S295's snapshot records done"

# The stage commit S295 is cut from (S294 merged).
BASE=87b27840e448b8c0443eb12815c48d32f17a8cf2

TMP="$(mktemp -d /tmp/verify-S295.XXXXXX)"
trap 'rm -rf "$TMP"' EXIT
VAULT=scripts/backlog-vault
FRAME00="docs/v3/backlog/frame/00 Baseball Theater v3 — Checkable backlog.md"

story_own_changed_files S295 "$BASE" . >"$TMP/changed"

# --- The story's own tests, run once (the 60-second budget) ---
# The story's own files, named by path: a bare name is a substring filter (commit.test.ts also matched
# precommit.test.ts, and the whole of commit.test.ts ran, 63-81 s under load; S295 review). The B918 proof lives in
# run-state-commits.test.ts. Four files so Vitest runs them side by side (one file's tests run one after another).
TESTS=(./run-state.test.ts ./run-state-commits.test.ts ./run-state-debt.test.ts ./run-state-review.test.ts)
have=()
for t in "${TESTS[@]}"; do [ -f "$VAULT/$t" ] && have+=("$t"); done
if [ "${#have[@]}" -gt 0 ]; then
	(cd "$VAULT" && GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1 pnpm exec vitest run "${have[@]}" --reporter=json --outputFile="$TMP/vault.json" >"$TMP/vault.log" 2>&1) ||
		echo "note: a test failed or did not run (see each check)"
fi
[ -f "$TMP/vault.json" ] && node -e '
	const r = require(process.argv[1]);
	for (const a of r.testResults.flatMap((t) => t.assertionResults)) console.log(`${a.status}\t${a.fullName.replace(/\n/g, " ")}`);
' "$TMP/vault.json" >"$TMP/results.tsv"
# want_passed <check> <title> — a test whose full name contains <title> ran, and every such test passed.
want_passed() {
	local id="$1" title="$2" hits n
	if [ ! -f "$TMP/results.tsv" ]; then
		bad "$id" "the tests did not run; '$title' not proven"
		return
	fi
	# Captured first, never piped into `grep -q` under pipefail (checklist item 38).
	hits="$(cut -f2- "$TMP/results.tsv" | grep -nF -- "$title" | cut -d: -f1 || true)"
	[ -n "$hits" ] || { bad "$id" "no passing test named '$title'"; return; }
	for n in $hits; do
		[ "$(sed -n "${n}p" "$TMP/results.tsv" | cut -f1)" = passed ] || { bad "$id" "no passing test named '$title'"; return; }
	done
}
# prose <file> — the file's comment text joined into one line, markers dropped, whitespace collapsed.
prose() { sed -E 's#^[[:space:]]*(/\*\*|\*/|\*|//|\#)[[:space:]]?##' "$1" 2>/dev/null | tr '\n' ' ' | tr -s '[:space:]' ' '; }
# has_all <check> <file> <phrase>… — each phrase is in the file's text, read as one line (comments' markers dropped).
has_all() {
	local id="$1" file="$2" text p
	shift 2
	[ -f "$file" ] || { bad "$id" "$file missing"; return; }
	text="$(prose "$file")"
	for p in "$@"; do grep -qF -- "$p" <<<"$text" || bad "$id" "$file does not say '$p'"; done
}
# names_old_state <file> — the lines naming the old places: `.run/`, `.pending/`, or a quoted or path-ending `.run`
# / `.pending` (`join(main, ".run")`, `$main/.run`), never a method call such as `io.run(`.
names_old_state() {
	grep -nE '\.run/|\.pending/|["'\''`/]\.run(["'\''`]|$|[[:space:])])|["'\''`/]\.pending(["'\''`]|$|[[:space:])])' "$1" 2>/dev/null || true
}

# --- Check 1: AC 1: the owner's answer is on the story ---
story_snapshot S295 >"$TMP/snap" 2>/dev/null || true
if [ -s "$TMP/snap" ]; then
	got="$(grep -F -- "**Owner answer (run reports):**" "$TMP/snap" || true)"
	[ -n "$got" ] && grep -qF -- "Commit, prune at end (Recommended)" <<<"$got" || bad 1 "S295's snapshot has no '**Owner answer (run reports):**' line quoting 'Commit, prune at end (Recommended)'"
else
	bad 1 "S295 has no snapshot (scripts/audit.sh story S295 writes it)"
fi

# --- Check 2: AC 2: every reader goes through the resolver ---
for f in "$VAULT/runs.ts" "$VAULT/claims.ts" "$VAULT/in-flight.ts" "$VAULT/verify-shadow.ts" "$VAULT/search.ts" "$VAULT/cli.ts" "$VAULT/github.ts" \
	scripts/audit.sh scripts/review-debt.sh scripts/parity-debt.sh scripts/lib/story-notes.sh scripts/review-gate.sh; do
	hits="$(names_old_state "$f")"
	[ -z "$hits" ] || bad 2 "$f names the old place itself: $(head -c 200 <<<"$hits")"
done
for f in "$VAULT/runs.ts" "$VAULT/claims.ts" "$VAULT/in-flight.ts" "$VAULT/verify-shadow.ts"; do
	grep -qE '\brunState(In)?\b' "$f" || bad 2 "$f does not read the run state through the resolver (backlog-dir.ts runState)"
done
for f in scripts/audit.sh scripts/review-debt.sh scripts/parity-debt.sh; do
	grep -qF 'backlog_run_state' "$f" || bad 2 "$f does not read the run state through the resolver (backlog-dir.sh backlog_run_state)"
done
grep -qE '^export function runState\(' "$VAULT/backlog-dir.ts" || bad 2 "backlog-dir.ts exports no runState"
grep -qE '^backlog_run_state\(\)' scripts/lib/backlog-dir.sh || bad 2 "backlog-dir.sh has no backlog_run_state"
for t in "S295 AC 2: the resolver's run state in the separate layout" "S295 AC 2: the shell form reads the same run state" \
	"S295 AC 2: claims.ts claim, list, release, findings and questions use the backlog's runs and pending folders" \
	"S295 AC 2: in-flight items are read from the open run's claims in the backlog" \
	"S295 AC 2: review-debt.sh --json reports the run's tracker for an open run in the backlog's runs folder" \
	"S295 AC 2: parity-debt.sh reports the run's tracker for an open run in the backlog's runs folder" \
	"S295 AC 2: audit.sh refuses a review's record for an item claimed in the backlog's runs folder"; do
	want_passed 2 "$t"
done

# --- Check 3: AC 3: commits and checkpoint pushes ---
grep -qF -- '--no-push' "$VAULT/claims.ts" && grep -qF 'commit.ts' "$VAULT/claims.ts" || bad 3 "claims.ts does not commit through commit.ts --no-push"
# Captured first, never piped into `grep -q` under pipefail (checklist item 38).
kinds="$(grep -E '^export const CHECKPOINT_KINDS' "$VAULT/claims.ts" || true)"
for k in '"park"' '"merged"' '"review-start"'; do
	grep -qF -- "$k" <<<"$kinds" || bad 3 "claims.ts's CHECKPOINT_KINDS does not name $k"
done
for t in "S295 AC 3: a run event commits locally and pushes nothing" "S295 AC 3: a checkpoint pushes every commit waiting" \
	"S295 AC 3: concurrent findings.md and rules-pending.md appends from two clones merge" "B918: a revert that deletes a record commits"; do
	want_passed 3 "$t"
done
grep -qE '"add", "-A"' "$VAULT/commit.ts" || bad 3 "commit.ts does not stage named paths with deletions included (git add -A)"

# --- Check 4: AC 4: the run's end prunes its reports ---
want_passed 4 "S295 AC 4: audit.sh run deletes reports/ in the run entry's commit; the commit before still holds them"
has_all 4 "$VAULT/claims.ts" "reports/" "Commit, prune at end (Recommended)"

# --- Check 5: AC 5: today's state comes along ---
want_passed 5 "S295 AC 5: the product checkout's old .run/ and .pending/ are no longer read, and a tool warns once naming the new place"
# shellcheck source=lib/backlog-dir.sh
source scripts/lib/backlog-dir.sh
backlog_resolve 2>/dev/null
if [ "${BT_BACKLOG_LAYOUT:-}" != separate ]; then
	bad 5 "no backlog checkout found (BT_BACKLOG_DIR or the main checkout's .backlog), so the carry-over can't be read"
else
	BG="$BT_BACKLOG_GIT"
	# The carry-over is ONE commit: each path's first adding commit is the same one.
	carry=""
	for p in runs/ended/R20261125T180846Z.json runs/ended/R20261128T131047Z.json pending/needs-input.md; do
		added="$(git -C "$BG" log --format=%H --diff-filter=A -- "$p" 2>/dev/null | tail -1)"
		if [ -z "$added" ]; then
			bad 5 "no commit in the backlog checkout's history adds $p (the carry-over commit)"
		elif [ -z "$carry" ]; then
			carry="$added"
		elif [ "$added" != "$carry" ]; then
			bad 5 "$p was added by ${added:0:8}, not by the carry-over commit ${carry:0:8} that added the others (AC 5: one commit)"
		fi
	done
	# The claims lock and the atomic writes' temporary files stay out of every commit.
	for p in runs/claims.lock/pid runs/R20261203T000000Z/claims/.S1.json.123.tmp; do
		git -C "$BG" check-ignore -q "$p" 2>/dev/null || bad 5 "the backlog checkout does not ignore $p (runs/claims.lock/ and runs/**/.*.tmp in its .gitignore)"
	done
	# The third-party key in these reports goes in no repository, private or not.
	secret="$(git -C "$BG" log --all --format= --name-only 2>/dev/null | grep -E '(^|/)(savant-video-options|legal-savant-video)\.md$' | head -3 || true)"
	[ -z "$secret" ] || bad 5 "the backlog history holds a report carrying a secret: $(tr '\n' ' ' <<<"$secret")"
fi

# --- Check 6: AC 6: the rules say where state lives ---
rulefiles=(CLAUDE.md docs/v3/LOOP.md "$FRAME00")
while IFS= read -r f; do rulefiles+=("$f"); done < <(find .claude/skills .claude/agents -type f -name '*.md' 2>/dev/null | sort)
for f in "${rulefiles[@]}"; do
	[ -f "$f" ] || continue
	hits="$(grep -nE '\.run/|\.pending/' "$f" || true)"
	[ -z "$hits" ] || bad 6 "$f still names .run/ or .pending/: $(head -c 200 <<<"$hits")"
done
for f in CLAUDE.md docs/v3/LOOP.md "$FRAME00" .claude/skills/run-backlog/SKILL.md; do
	has_all 6 "$f" "runs/<run id>/" "pending/needs-input.md" "commits on every run event" "pushes at its checkpoints"
done

# --- Check 7: AC 7: comments are true ---
grep -qF "no tool reads it yet" "$VAULT/backlog-dir.ts" && bad 7 "backlog-dir.ts still says no tool reads the run state"
grep -qF "nothing reads them yet" scripts/lib/backlog-dir.sh && bad 7 "backlog-dir.sh still says nothing reads the run state"
has_all 7 "$VAULT/backlog-dir.ts" "runs/<run id>/" "runs/ended/" "pending/needs-input.md"
has_all 7 "$VAULT/claims.ts" "runs/<run id>/" "pnpm backlog:commit" "pushes at its checkpoints"
has_all 7 "$VAULT/runs.ts" "runs/ended/"
has_all 7 "$VAULT/in-flight.ts" "runState"
has_all 7 "$VAULT/commit.ts" "deletion"
has_all 7 scripts/audit.sh "runs/ended/" "reports/"
has_all 7 scripts/review-debt.sh "backlog_run_state"
has_all 7 scripts/parity-debt.sh "backlog_run_state"
has_all 7 scripts/lib/story-notes.sh "journal"

# --- Check 8: AC 8: the fence ---
outside="$(grep -vE '^(scripts/|CLAUDE\.md$|docs/v3/LOOP\.md$|docs/v3/backlog/|\.claude/skills/|\.claude/agents/|\.gitignore$|changelog\.d/(S295|B918)\.md$)' "$TMP/changed" | grep -v '^$' || true)"
[ -z "$outside" ] || bad 8 "files outside the fence: $(tr '\n' ' ' <<<"$outside")"
graders="$(grep -E '^scripts/verify-[A-Z][0-9]+\.sh$' "$TMP/changed" | grep -vxF scripts/verify-S295.sh || true)"
[ -z "$graders" ] || bad 8 "shipped graders changed: $(tr '\n' ' ' <<<"$graders")"
grep -qxF scripts/verify-S295.sh "$TMP/changed" || bad 8 "scripts/verify-S295.sh is not among S295's own files"
[ "$(story_snapshot_status S295)" = "done" ] || bad 8 "S295's snapshot does not record done (scripts/audit.sh story S295 writes it)"

report "verify-S295"
exit $?
