#!/usr/bin/env bash
# `pnpm verify` (ADR-030 rule 7, S168): the one entry point and one exit code of the local check and
# CI. It runs the tasks the change reaches (scripts/backlog-vault/verify-plan.ts: the merge base with `stage`,
# committed, uncommitted and untracked files alike, the units they lie in and their dependents, the
# root tasks), reading and writing the local Turborepo cache.
#   pnpm verify           what the change reaches
#   pnpm verify --all     every task, unchanged ones replayed from the cache: the finishing gate
#                         (`scripts/audit.sh story`; the owner, 2026-11-26: "Full suite, cached")
#   pnpm verify --full    every task, executed, no cache read (= BT_VERIFY_FULL=1): `audit.sh story
#                         --reverify`, pushes to stage or main, Deploy's verify job
#   BT_VERIFY_ONLY=<unit> runs only that unit's test (CI's functions shard jobs, BT_COVERAGE_SHARD)
#   BT_VERIFY_SUMMARIZE=1 writes Turborepo's run summary (.turbo/runs/), which audit.sh story records
# A full run (--all or --full) that passes on a tree no one changed while it ran leaves a stamp of that tree
# in the worktree's own git directory, and a failed one removes any; a narrowed run never touches it. The
# commit hook skips its tests on the stamped tree (scripts/backlog-vault/verify-stamp.ts, S222).
# A --all run (the finishing gate) also runs the precise gate beside it, the shadow run (S226,
# scripts/backlog-vault/verify-shadow.ts), and records whether the two agreed; BT_VERIFY_SHADOW=0 turns it off.
# Turborepo runs at half the cores and each Vitest at half its workers (issue #643's load timeouts).
set -uo pipefail
cd "$(dirname "$0")/.."

ALL=""
for arg in "$@"; do
	case "$arg" in
		--full) BT_VERIFY_FULL=1 ;;
		--all) ALL="--all" ;;
		*) echo "usage: pnpm verify [--all | --full]" >&2; exit 2 ;;
	esac
done
export BT_VITEST_MAX_WORKERS="50%"
COMMON=(--concurrency=50% --output-logs=errors-only)
[ -n "${BT_VERIFY_SUMMARIZE:-}" ] && COMMON+=(--summarize)

if [ -n "${BT_VERIFY_ONLY:-}" ]; then
	exec pnpm exec turbo run test --filter="$BT_VERIFY_ONLY" --cache=local:w "${COMMON[@]}"
fi

# stamp_begin / stamp_end <status>: around a full run only (scripts/backlog-vault/verify-stamp.ts says what they hash).
# begin removes any stamp first, so a full run stopped before its end leaves none.
GATE=""
STAMP_START=""
SHADOW_OUT=""
trap 'rm -f "$STAMP_START" "$SHADOW_OUT"' EXIT
stamp_begin() {
	GATE="$1"
	STAMP_START="$(mktemp "${TMPDIR:-/tmp}/bt-verify-stamp.XXXXXX")"
	node scripts/backlog-vault/verify-stamp.ts begin "$STAMP_START" || echo "pnpm verify: could not record the tree for the stamp (scripts/backlog-vault/verify-stamp.ts)" >&2
}
stamp_end() {
	node scripts/backlog-vault/verify-stamp.ts end "$STAMP_START" "$GATE" "$1" || echo "pnpm verify: could not write the stamp (scripts/backlog-vault/verify-stamp.ts)" >&2
	rm -f "$STAMP_START"
}

if [ "${BT_VERIFY_FULL:-}" = 1 ]; then
	echo "pnpm verify: every task, executed fresh (BT_VERIFY_FULL=1, no cache read)"
	stamp_begin full
	pnpm exec turbo run lint typecheck test build size backlog:check dup:check format:md --cache=local:w "${COMMON[@]}"
	status=$?
	stamp_end "$status"
	exit "$status"
fi

# shadow_begin / shadow_end <full status> <full start ms> (S226): around the --all gate's full graph only, inside its
# stamp_begin and stamp_end. begin runs the precise gate (the narrowed lint and type checks, the root tasks and the
# commit hook's import-graph test selection, without coverage floors) and end records the result beside the full
# graph's in the worktree's git directory, never a file of the tree, so the stamp's manifests still match. The full
# gate alone decides: neither's exit reaches $status or stamp_end. The shadow never calls pnpm verify, runs with
# BT_VERIFY_FULL unset, inside this gate's hold on the verify lock; never under GitHub Actions (CI is unchanged), and
# BT_VERIFY_SHADOW=0 turns it off (the back-out). A precise gate still running after 15 minutes (BT_VERIFY_SHADOW_TIMEOUT
# seconds) is killed and recorded as timed out, so the full graph still starts; the killed child is pnpm, so turbo,
# its tasks and any Vitest workers keep running as orphans until they finish.
shadow_begin() {
	if [ "${BT_VERIFY_SHADOW:-1}" = 0 ]; then
		echo "pnpm verify: shadow gate off (BT_VERIFY_SHADOW=0)"
		return 0
	fi
	[ -n "${GITHUB_ACTIONS:-}" ] && return 0
	SHADOW_OUT="$(mktemp "${TMPDIR:-/tmp}/bt-verify-shadow.XXXXXX")"
	env -u BT_VERIFY_FULL node scripts/backlog-vault/verify-shadow.ts begin "$SHADOW_OUT" ||
		echo "pnpm verify: the shadow gate could not run (scripts/backlog-vault/verify-shadow.ts); the full gate alone decides, as always" >&2
}
shadow_end() {
	[ -n "$SHADOW_OUT" ] || return 0
	env -u BT_VERIFY_FULL node scripts/backlog-vault/verify-shadow.ts end "$SHADOW_OUT" "$1" "$2" ||
		echo "pnpm verify: the shadow gate's result was not recorded (scripts/backlog-vault/verify-shadow.ts)" >&2
	rm -f "$SHADOW_OUT"
	SHADOW_OUT=""
}

# Only `--all` stamps: a toolchain change also runs every task (mode all), but as a narrowed `pnpm verify`.
# It begins before the plan, so a plan that fails still clears the stamp as a failed full run.
[ -n "$ALL" ] && stamp_begin all
PLAN="$(node scripts/backlog-vault/verify-plan.ts $ALL)" || { echo "pnpm verify: could not work out the change (scripts/backlog-vault/verify-plan.ts)" >&2; [ -n "$GATE" ] && stamp_end 2; exit 2; }
MODE="$(sed -n 's/^mode //p' <<<"$PLAN")"
read -r -a FILTERS <<<"$(sed -n 's/^filters //p' <<<"$PLAN")"
ORPHAN="$(sed -n 's/^orphan //p' <<<"$PLAN")"
echo "pnpm verify: $(sed -n 's/^changed //p' <<<"$PLAN") changed file(s) against the merge base with stage; mode ${MODE}"

case "$MODE" in
	none)
		echo "pnpm verify: nothing changed, so nothing runs (pnpm verify --all runs every task)"
		exit 0
		;;
	all)
		[ -n "$GATE" ] && shadow_begin
		# The shadow's record of the full graph's failing tasks comes from its Turborepo run summary (.turbo/runs/).
		[ -n "$SHADOW_OUT" ] && [ -z "${BT_VERIFY_SUMMARIZE:-}" ] && COMMON+=(--summarize)
		full_start="$(node -e 'console.log(Date.now())')"
		pnpm exec turbo run lint typecheck test build size backlog:check dup:check format:md --cache=local:rw "${COMMON[@]}"
		status=$?
		[ -n "$GATE" ] && shadow_end "$status" "$full_start"
		[ -n "$GATE" ] && stamp_end "$status"
		exit "$status"
		;;
esac

pnpm exec turbo run lint typecheck test build size backlog:check dup:check format:md "${FILTERS[@]}" --cache=local:rw "${COMMON[@]}"
status=$?
if [ "$ORPHAN" = 1 ]; then
	# A file in no unit and no task's inputs changes no hash, so a plain run would replay a cached pass; a
	# test file or Vitest config in no unit may reach only a task other than the law tests' (verify-plan.ts
	# isUnitFile, S225): run the law-test unit's test and the root tasks write-only, so they execute and
	# law (a) sees it.
	echo "pnpm verify: a changed file lies in no unit and no task's inputs, or is a test file or Vitest config in no unit; running the law tests and root tasks fresh"
	pnpm exec turbo run test backlog:check dup:check format:md --filter=@bt/laws --filter=// --cache=local:w "${COMMON[@]}" || status=1
fi
exit "$status"
