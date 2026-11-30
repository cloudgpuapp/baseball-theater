#!/usr/bin/env bash
# Grader for story S281 — a run's end check reads stage's CI history itself (`gh api`, REST only), so a red `stage`
# during the run marks the run not clean without anyone logging it, and a history it can't read, or that never
# settles, is not clean either. A commit-time proof of this story (S84). Contract: frame note 00, "Verify-script
# contract" (docs/v3/backlog/frame/). No network: the tests drive stubbed clients, and this script calls the pure
# reading function itself on fixed REST JSON. No writes outside /tmp. Does its own checking (never `pnpm verify`);
# runs only scripts/backlog-vault/runs.test.ts.

set -uo pipefail
cd "$(dirname "$0")/.."

# shellcheck source=lib/checks.sh
source "$(dirname "$0")/lib/checks.sh"

check 1 "AC 1: one pure exported function in runs.ts (stageCiRuns) reads GitHub's REST answer for ci.yml's runs since the run's start: red is the latest attempt's failure, timed_out or startup_failure; in progress and the number read too; cancelled, skipped, earlier, not stage and not push runs are not red; a run created exactly at startedAt is read, one a second before is not; its 'S281 AC 1' tests pass"
check 2 "AC 2: the CLI reads through gh api (REST), reusing github.ts's request and nextPage, the repository from the checkout's origin remote (no hard-coded name); a 'S281 AC 2' test drives it through a fake with no network"
check 3 "AC 3: check-end logs each red run once as a red-stage tripwire (refs compared by run id), prints it, still exits 0, and the summary records the run not clean; --rerecord and --abandoned read no CI; its 'S281 AC 3' tests pass"
check 4 "AC 4: offline, unauthenticated, non-2xx or unsettled reads leave the run not clean with the reason; check-end waits about once a minute for at most about 30 minutes (its own constants) for unsettled runs and the head commit's run; each read leaves a start and a result record and only the newest counts; its 'S281 AC 4' tests pass"
check 5 "AC 5: runs.ts evidence includes stage's CI runs (red, in progress, read, or why not read) in the judge's input; a 'S281 AC 5' test pins it; run-judge.md names the field"
check 6 "AC 6: run-backlog's Concurrency paragraph and step 6 say check-end reads stage's CI and logs each red run as red-stage, an unreadable history is not clean, revert and escape are still logged by hand, and step 6 runs scripts/audit.sh run in the background"
check 7 "AC 7: runs.ts's header (check-end and evidence), claims.ts's header (the new journal records), stageCiRuns and summarizeRun say what is read, from where, how it behaves offline, and quote the owner"
check 8 "AC 8: S281 changed no file outside its fence (scripts/backlog-vault/, .claude/agents/run-judge.md, .claude/skills/run-backlog/SKILL.md, docs/v3/backlog/, docs/v3/audit/, changelog.d/), created scripts/verify-S281.sh, and its snapshot records done"

# The commit S281's own changes start from: `git merge-base origin/stage HEAD` when this grader was written.
BASE=520f86f0f167ca88fbb53514d2edd404fb16d430

TMP="$(mktemp -d /tmp/verify-S281.XXXXXX)"
trap 'rm -rf "$TMP"' EXIT
VAULT=scripts/backlog-vault
RUNS=$VAULT/runs.ts
CLAIMS=$VAULT/claims.ts
SKILL=.claude/skills/run-backlog/SKILL.md
JUDGE=.claude/agents/run-judge.md
OWNER="Yes, check CI (Recommended)"

story_own_changed_files S281 "$BASE" . >"$TMP/changed"

TEST_OK=0
if (cd scripts && pnpm exec vitest run --config backlog-vault/vitest.config.ts backlog-vault/runs.test.ts --reporter=json --outputFile="$TMP/r.json" >"$TMP/r.log" 2>&1); then
	TEST_OK=1
fi
[ "$TEST_OK" -eq 1 ] || echo "note: $VAULT/runs.test.ts has a failing test (see each check)"
# want_passed <check> <title> — a test whose full name contains <title> ran, and every such test passed.
want_passed() {
	local id="$1" title="$2"
	if [ ! -f "$TMP/r.json" ]; then
		bad "$id" "the tests did not run; '$title' not proven"
		return
	fi
	node -e '
		const r = require(process.argv[1]);
		const hit = r.testResults.flatMap((t) => t.assertionResults).filter((a) => a.fullName.includes(process.argv[2]));
		process.exit(hit.length > 0 && hit.every((a) => a.status === "passed") ? 0 : 1);
	' "$TMP/r.json" "$title" || bad "$id" "no passing test named '$title'"
}
# prose <text> — comment text joined into one line: comment markers dropped and whitespace collapsed, so a phrase
# wrapped across two comment lines is still found.
prose() { sed -E 's#^[[:space:]]*(/\*\*|\*/|\*|//)[[:space:]]?##' <<<"$1" | tr '\n' ' ' | tr -s '[:space:]' ' '; }
# has <text> <phrase> — <phrase> appears in <text> (fixed string, case-sensitive).
has() { grep -qF -- "$2" <<<"$1"; }
# doc_of <file> <function> — the /** … */ comment right above `export function <function>(`.
doc_of() { sed -n '/^\/\*\*$/{h;d};H;/^export \(async \)\?function '"$2"'[(<]/{x;p;q}' "$1"; }

# --- Check 1: AC 1: the one reading function ---
# The grader's own call on fixed REST JSON, two pages, one run repeated across them (a page boundary that shifted).
node --input-type=module -e '
	const m = await import(process.cwd() + "/scripts/backlog-vault/runs.ts");
	if (typeof m.stageCiRuns !== "function") { console.log("runs.ts exports no stageCiRuns function"); process.exit(0); }
	const start = "2026-11-30T10:00:00.000Z";
	const run = (id, extra) => ({ id, html_url: `https://github.com/o/r/actions/runs/${id}`, head_branch: "stage", event: "push",
		head_sha: `sha${id}`, status: "completed", conclusion: "success", run_attempt: 1, created_at: "2026-11-30T11:00:00Z", ...extra });
	const pages = [{ total_count: 12, workflow_runs: [
		run(1, { conclusion: "failure", run_attempt: 2 }),
		run(2, { conclusion: "timed_out" }),
		run(3, { conclusion: "startup_failure" }),
		run(4, { conclusion: "cancelled" }),
		run(5, { conclusion: "skipped" }),
		run(6, { status: "in_progress", conclusion: null }),
	] }, { total_count: 12, workflow_runs: [
		run(6, { status: "in_progress", conclusion: null }),
		run(7, { conclusion: "failure", created_at: "2026-11-30T09:59:59Z" }),
		run(8, { conclusion: "failure", head_branch: "main" }),
		run(9, { conclusion: "failure", event: "pull_request" }),
		run(10, { conclusion: "failure", created_at: "2026-11-30T10:00:00Z" }),
		run(11, { status: "queued", conclusion: null }),
		run(12, {}),
	] }];
	const got = m.stageCiRuns(pages, start);
	const ids = (xs) => (xs ?? []).map((x) => x.id).sort((a, b) => a - b).join(",");
	if (ids(got.red) !== "1,2,3,10") console.log(`red runs are [${ids(got.red)}], want [1,2,3,10] (failure, timed_out, startup_failure, and one created exactly at startedAt)`);
	if (ids(got.inProgress) !== "6,11") console.log(`in-progress runs are [${ids(got.inProgress)}], want [6,11] (each read once)`);
	if (got.read !== 9) console.log(`read is ${got.read}, want 9 (runs 1-6 and 10-12, each once; not the one a second early, not main, not a pull request)`);
	const r1 = (got.red ?? []).find((x) => x.id === 1);
	if (!r1 || !String(r1.url ?? "").includes("/actions/runs/1")) console.log("a red run does not carry its URL");
' >"$TMP/fn" 2>"$TMP/fn.err" || bad 1 "stageCiRuns could not be called: $(head -3 "$TMP/fn.err")"
while IFS= read -r l; do bad 1 "$l"; done <"$TMP/fn"
for t in "S281 AC 1" "created exactly at startedAt" "a second before startedAt" "cancelled" "skipped" "not on stage" "not a push" "timed_out" "startup_failure" "every page"; do
	want_passed 1 "$t"
done

# --- Check 2: AC 2: gh api, REST, origin ---
runs_code="$(grep -vE '^[[:space:]]*(\*|//|/\*\*)' "$RUNS")"
node -e '
	const src = require("fs").readFileSync(process.argv[1], "utf8");
	const imports = [...src.matchAll(/import\s*\{([^}]*)\}\s*from\s*"\.\/github\.ts"/g)].map((m) => m[1]).join(",");
	for (const n of ["request", "nextPage"]) if (!new RegExp(`\\b${n}\\b`).test(imports)) console.log(`runs.ts does not import ${n} from ./github.ts`);
' "$RUNS" >"$TMP/imp"
while IFS= read -r l; do bad 2 "$l"; done <"$TMP/imp"
has "$runs_code" "actions/workflows/ci.yml/runs" || bad 2 "runs.ts does not read actions/workflows/ci.yml/runs"
has "$runs_code" "get-url" || bad 2 "runs.ts does not read the origin remote's URL (git remote get-url origin)"
grep -qiE 'jakelauer|baseball-theater' <<<"$runs_code" && bad 2 "runs.ts code names a repository"
grep -qiE 'graphql' <<<"$runs_code" && bad 2 "runs.ts code reaches GraphQL"
want_passed 2 "S281 AC 2"

# --- Check 3: AC 3: check-end logs red runs ---
for t in "S281 AC 3" "red run logged" "bare id" "/job/<n> tail" "green history logs nothing" "--rerecord makes no read" "--abandoned makes no read"; do
	want_passed 3 "$t"
done

# --- Check 4: AC 4: offline, unsettled, the newest result ---
node --input-type=module -e '
	const m = await import(process.cwd() + "/scripts/backlog-vault/runs.ts");
	const w = m.STAGE_CI_WAIT_MS, p = m.STAGE_CI_POLL_MS;
	if (typeof w !== "number" || w < 25 * 60000 || w > 35 * 60000) console.log(`STAGE_CI_WAIT_MS is ${w}, not about 30 minutes`);
	if (typeof p !== "number" || p < 30000 || p > 120000) console.log(`STAGE_CI_POLL_MS is ${p}, not about once a minute`);
' >"$TMP/wait" 2>"$TMP/wait.err" || bad 4 "runs.ts could not be imported: $(head -3 "$TMP/wait.err")"
while IFS= read -r l; do bad 4 "$l"; done <"$TMP/wait"
wait_doc="$(prose "$(grep -B12 -E '^export const STAGE_CI_WAIT_MS' "$RUNS")")"
has "$wait_doc" "30 minutes" || bad 4 "STAGE_CI_WAIT_MS's comment does not say its limit (30 minutes)"
for t in "S281 AC 4" "a failed gh call" "a 401" "a 404" "settles green" "settles red" "still in progress at the limit" "head commit whose run first appears on the second read" \
	"head commit whose run never appears" "not settled result followed by a green read" "start record with no result"; do
	want_passed 4 "$t"
done

# --- Check 5: AC 5: the judge sees it ---
want_passed 5 "S281 AC 5"
grep -qF '`stageCi`' "$JUDGE" || bad 5 "run-judge.md does not name the stageCi field among its evidence"

# --- Check 6: AC 6: the rule says so ---
conc="$(grep -E '^\*\*Concurrency\*\*' "$SKILL")"
step6="$(sed -n '/^## 6\. Stop$/,/^Each pull request is assigned/p' "$SKILL")"
for w in "check-end" "red-stage" "not clean" "revert" "escape" "by hand" "since the run started"; do
	has "$conc" "$w" || bad 6 "step 3's Concurrency paragraph does not mention '$w'"
done
has "$conc" "can't be read" || bad 6 "step 3's Concurrency paragraph does not say a run whose CI history can't be read is not clean"
for w in "check-end" "red-stage" "run_in_background: true" "scripts/audit.sh run" "30 minutes" "not clean"; do
	has "$step6" "$w" || bad 6 "step 6 does not mention '$w'"
done

# --- Check 7: AC 7: comments ---
header="$(prose "$(sed -n '1,/^ \*\/$/p' "$RUNS")")"
ce="$(sed -E 's/.*(runs\.ts check-end .*)runs\.ts fragment .*/\1/' <<<"$header")"
evl="$(sed -E 's/.*(runs\.ts evidence .*)runs\.ts turn-caps .*/\1/' <<<"$header")"
for where in ce evl; do
	for w in "gh api" "stage" "not read" "$OWNER"; do
		has "${!where}" "$w" || bad 7 "runs.ts header's $([ "$where" = ce ] && echo check-end || echo evidence) lines do not mention '$w'"
	done
done
cheader="$(prose "$(sed -n '1,/^ \*\/$/p' "$CLAIMS")")"
for w in "stage-ci-start" "stage-ci" "check-end"; do
	has "$cheader" "$w" || bad 7 "claims.ts's header does not name '$w'"
done
fn="$(prose "$(doc_of "$RUNS" stageCiRuns)")"
sr="$(prose "$(doc_of "$RUNS" summarizeRun)")"
for w in "gh api" "stage" "$OWNER"; do
	has "$fn" "$w" || bad 7 "stageCiRuns's comment does not mention '$w'"
done
for w in "stage CI not read" "check-end did not finish" "newest" "$OWNER"; do
	has "$sr" "$w" || bad 7 "summarizeRun's comment does not mention '$w'"
done

# --- Check 8: fence and status ---
fence='^(scripts/backlog-vault/|\.claude/agents/run-judge\.md$|\.claude/skills/run-backlog/SKILL\.md$|docs/v3/backlog/|docs/v3/audit/|changelog\.d/|scripts/verify-S281\.sh$)'
while IFS= read -r f; do
	[ -z "$f" ] && continue
	grep -qE "$fence" <<<"$f" || bad 8 "outside the fence: $f"
done <"$TMP/changed"
git cat-file -e "$BASE:scripts/verify-S281.sh" 2>/dev/null && bad 8 "scripts/verify-S281.sh existed before S281"
[ -f scripts/verify-S281.sh ] || bad 8 "scripts/verify-S281.sh is missing"
[ "$(story_snapshot_status S281)" = "done" ] || bad 8 "S281's snapshot does not record Status done"

report "verify-S281"
exit $?
