#!/usr/bin/env bash
# Grader for story S224 — /run-backlog's barrier narrowed (a product package's own build configs and one added root
# script run beside other items, as hot files) and a run's "clean" judged by a fresh agent (run-judge) over an evidence
# record, with tripwires that override it (S227 folded in). A commit-time proof of this story (S84). Contract: frame
# note 00, "Verify-script contract" (docs/v3/backlog/frame/). No network. No writes outside /tmp. Does its own checking
# (never `pnpm verify`); runs only the story-scoped Vitest files named below (their tests titled "S224 AC <n>") and
# plan-review.test.ts (AC 4).

set -uo pipefail
cd "$(dirname "$0")/.."

# shellcheck source=lib/checks.sh
source "$(dirname "$0")/lib/checks.sh"

check 1 "AC 1: isBarrierPath treats every *.config.* and tsconfig*.json at a product package's root (packages/<name>/, functions/, web/) as not a barrier, besides vitest.config.ts, package.json and tsconfig.json; root configs, scripts/, tools/, e2e/, .github/, .husky/, functions/src/scripts/, functions/src/deploy/, nested configs, CLAUDE.md, docs/v3/LOOP.md and .claude/ stay barriers; the 'S224 AC 1' tests pass"
check 2 "AC 2: each such config is a hot file keyed by its own path (hotKeys): the same package's config orders the merge, different packages' don't collide; the 'S224 AC 2' tests pass"
check 3 "AC 3: a claim naming the root package.json is a hot file, not a barrier; claims.ts touched compares the worktree's root package.json with --base <ref> (origin/stage by default) and passes exactly one new script, reporting any other change as a barrier path under a non-barrier claim; the 'S224 AC 3' tests (committed, uncommitted, every other change, stacked) pass"
check 4 "AC 4: the story's own diff leaves scripts/claude-review/ untouched, and scripts/backlog-vault/plan-review.test.ts passes"
check 5 "AC 5: S151's recorded scope_files are not a barrier, and a claim like S174's is not one at claim or at commit time; the 'S224 AC 5' tests pass"
check 6 "AC 6: run-backlog's step 3.1 names the package-own configs and the one-script root package.json as not barriers, and step 3.2's hot-file list names them"
check 7 "AC 7: PACKAGE_OWN_CONFIG, isBarrierPath, hotKeys and the touched check's comments say what is excepted and why (worktrees, merge order, CI)"
check 8 "AC 8: .claude/agents/run-judge.md has name: run-judge, a description, a tools: line naming only Read, Grep, Glob, model: haiku, and asks its one question, answering clean or not-clean with a short reason citing numbers"
check 9 "AC 9: runs.ts builds the judge's input in one function (runEvidence) from the journal; the 'S224 AC 9' test pins it for a fixed journal"
check 10 "AC 10: tripwire is a run-level kind in RUN_KINDS (--kind red-stage|revert|escape --ref, optional --run); each tripwire turns a judged-clean run not clean, and one logged in a later run marks the earlier run's record not clean; the 'S224 AC 10' tests pass"
check 11 "AC 11: clean-verdict is a run-level kind (--verdict clean|not-clean --reason); clean = counted, no tripwire and a clean verdict; underBar and bars are gone; the run entry records the verdict, its reason and the evidence; the 'S224 AC 11' tests pass"
check 12 "AC 12: concurrencyFromRuns's body and its existing tests are unchanged, and they pass"
check 13 "AC 13: run-backlog's Concurrency paragraph (step 3) and step 6 say the judge decides clean, name the tripwires, how both are logged, and that its input is runs.ts evidence"
check 14 "AC 14: runs.ts's header, summarizeRun and runEvidence say what clean now means and quote the owner's question, naming the 2026-11-20 and 2026-11-26 decisions as replaced"
check 15 "AC 15: S224 changed no file outside its fence (scripts/backlog-vault/, .claude/agents/, .claude/skills/run-backlog/SKILL.md, docs/v3/backlog/, docs/v3/audit/, changelog.d/), created scripts/verify-S224.sh, and its snapshot records done"

# The commit S224's own changes start from: `git merge-base origin/stage HEAD` when this grader was written.
BASE=66acda4365dc82d0b9a94a12a4930f45f7d3bf0b

TMP="$(mktemp -d /tmp/verify-S224.XXXXXX)"
trap 'rm -rf "$TMP"' EXIT
VAULT=scripts/backlog-vault
CLAIMS=$VAULT/claims.ts
RUNS=$VAULT/runs.ts
SKILL=.claude/skills/run-backlog/SKILL.md
JUDGE=.claude/agents/run-judge.md

story_own_changed_files S224 "$BASE" . >"$TMP/changed"

# Runs the story's two test files once; each check then asks for its own titles.
TEST_OK=0
if (cd scripts && pnpm exec vitest run --config backlog-vault/vitest.config.ts backlog-vault/claims.test.ts backlog-vault/runs.test.ts --reporter=json --outputFile="$TMP/r.json" >"$TMP/r.log" 2>&1); then
	TEST_OK=1
fi
# want_passed <check> <title> — a test whose full name contains <title> ran, and every such test passed.
want_passed() {
	local id="$1" title="$2"
	if [ ! -f "$TMP/r.json" ]; then
		bad "$id" "the story's tests did not run; '$title' not proven"
		return
	fi
	node -e '
		const r = require(process.argv[1]);
		const hit = r.testResults.flatMap((t) => t.assertionResults).filter((a) => a.fullName.includes(process.argv[2]));
		process.exit(hit.length > 0 && hit.every((a) => a.status === "passed") ? 0 : 1);
	' "$TMP/r.json" "$title" || bad "$id" "no passing test named '$title'"
}
[ "$TEST_OK" -eq 1 ] || echo "note: $VAULT/claims.test.ts or runs.test.ts has a failing test (see each check)"

# barrier <path>… — prints "<path> <true|false>" per path: isBarrierPath with plan-review.py's own flag.
barrier() {
	node --input-type=module -e '
		const { isBarrierPath, reviewerFlags } = await import(process.cwd() + "/scripts/backlog-vault/claims.ts");
		const paths = process.argv.slice(1);
		const flags = reviewerFlags(paths);
		for (const [i, p] of paths.entries()) console.log(`${p} ${isBarrierPath(p, flags[i])}`);
	' "$@" 2>"$TMP/barrier.err"
}

# --- Check 1: AC 1: package-own build configs are not barriers ---
barrier web/vite.config.ts web/tsconfig.sw.json functions/vitest.workers.config.ts packages/domain/tsconfig.build.json web/tsconfig.node.json \
	packages/mlb-api/vitest.config.ts functions/package.json web/tsconfig.json >"$TMP/not" || bad 1 "isBarrierPath could not be called: $(head -3 "$TMP/barrier.err")"
grep -E ' true$' "$TMP/not" | while read -r p _; do echo "$p"; done >"$TMP/not.bad"
while read -r p; do bad 1 "still a barrier: $p"; done <"$TMP/not.bad"
barrier package.json eslint.config.js tsconfig.base.json vitest.config.ts pnpm-workspace.yaml scripts/lib/checks.sh scripts/backlog-vault/vitest.config.ts \
	tools/vitest.config.js e2e/playwright.config.ts e2e/tsconfig.json .github/workflows/ci.yml .husky/pre-commit functions/src/scripts/x.ts \
	functions/src/deploy/x.ts web/src/nested/vite.config.ts packages/domain/src/tsconfig.json functions/src/x/drizzle.config.ts CLAUDE.md docs/v3/LOOP.md \
	.claude/agents/x.md >"$TMP/still" || bad 1 "isBarrierPath could not be called: $(head -3 "$TMP/barrier.err")"
# The root package.json is no barrier at claim time (AC 3); every other path here still is.
grep -vE '^package\.json ' "$TMP/still" | grep -E ' false$' | while read -r p _; do echo "$p"; done >"$TMP/still.bad"
while read -r p; do bad 1 "no longer a barrier: $p"; done <"$TMP/still.bad"
grep -qE '^const PACKAGE_OWN_CONFIG = .*config.*tsconfig|^const PACKAGE_OWN_CONFIG = .*tsconfig.*config' "$CLAIMS" || bad 1 "PACKAGE_OWN_CONFIG does not name *.config.* and tsconfig*.json"
for t in "S224 AC 1: a product package's root build configs are not barriers" "S224 AC 1: root configs, scripts/, tools/, e2e/"; do want_passed 1 "$t"; done

# --- Check 2: AC 2: hot files keyed by their own path ---
node --input-type=module -e '
	const { hotKeys } = await import(process.cwd() + "/scripts/backlog-vault/claims.ts");
	const ok = ["web/vite.config.ts", "web/tsconfig.sw.json", "functions/vitest.workers.config.ts", "packages/domain/tsconfig.build.json"]
		.every((p) => hotKeys(p).includes(p) && hotKeys(p).length === 1);
	process.exit(ok ? 0 : 1);
' 2>/dev/null || bad 2 "hotKeys does not key each package build config by its own path"
for t in "S224 AC 2: a package's build config is a hot file keyed by its own path" "S224 AC 2: the same package's config orders the merge; different packages' don't collide"; do want_passed 2 "$t"; done

# --- Check 3: AC 3: one added root script ---
grep -qE '"base"' "$CLAIMS" || bad 3 "claims.ts takes no --base"
grep -qF 'origin/stage' <<<"$(sed -n '/case "touched":/,/case "review-edits":/p' "$CLAIMS")" || bad 3 "touched does not default --base to origin/stage"
node --input-type=module -e '
	const { hotKeys } = await import(process.cwd() + "/scripts/backlog-vault/claims.ts");
	process.exit(hotKeys("package.json").includes("package.json") ? 0 : 1);
' 2>/dev/null || bad 3 "the root package.json is not a hot file"
# A direct run: a temp repository whose origin/stage has one script; one added passes, two added are reported.
R="$TMP/repo" M="$TMP/main"
mkdir -p "$R" "$M/.run/claims"
printf '{\n\t"name": "x",\n\t"scripts": {\n\t\t"a": "echo a"\n\t}\n}\n' >"$R/package.json"
git -C "$R" init -q && git -C "$R" add -A && git -C "$R" -c user.email=g@x -c user.name=g commit -qm base && git -C "$R" update-ref refs/remotes/origin/stage HEAD
printf '{"id":"S9","files":["package.json"],"symbols":[],"docLines":[],"barrier":false,"mergeAfter":[],"claimedAt":"x"}\n' >"$M/.run/claims/S9.json"
printf '{\n\t"name": "x",\n\t"scripts": {\n\t\t"a": "echo a",\n\t\t"b": "echo b"\n\t}\n}\n' >"$R/package.json"
(cd "$R" && node "$OLDPWD/$CLAIMS" touched S9 --root "$M" --file package.json >"$TMP/one" 2>&1) || bad 3 "touched refused one added root script: $(cat "$TMP/one")"
printf '{\n\t"name": "x",\n\t"scripts": {\n\t\t"a": "echo a",\n\t\t"b": "echo b",\n\t\t"c": "echo c"\n\t}\n}\n' >"$R/package.json"
if (cd "$R" && node "$OLDPWD/$CLAIMS" touched S9 --root "$M" --file package.json >"$TMP/two" 2>&1); then
	bad 3 "touched passed two added root scripts"
else
	grep -qF 'reviewer path under a non-barrier claim: package.json' "$TMP/two" || bad 3 "touched did not report two added scripts as a barrier path: $(cat "$TMP/two")"
fi
for t in "S224 AC 3: a claim naming the root package.json" "S224 AC 3: touched passes exactly one new root script" "S224 AC 3: touched passes an uncommitted one-script change" \
	"S224 AC 3: touched reports any other root package.json change" "S224 AC 3: a stacked item"; do want_passed 3 "$t"; done

# --- Check 4: AC 4: the reviewer's list unchanged ---
grep -E '^scripts/claude-review/' "$TMP/changed" | while read -r f; do echo "$f"; done >"$TMP/cr"
while read -r f; do bad 4 "S224 changed $f"; done <"$TMP/cr"
(cd scripts && pnpm exec vitest run --config backlog-vault/vitest.config.ts backlog-vault/plan-review.test.ts >"$TMP/pr.log" 2>&1) || bad 4 "plan-review.test.ts fails: $(tail -5 "$TMP/pr.log")"

# --- Check 5: AC 5: real cases ---
node --input-type=module -e '
	const root = process.cwd();
	const { claimBarrierFlags, normalizeEntries } = await import(root + "/scripts/backlog-vault/claims.ts");
	const { execFileSync } = await import("node:child_process");
	const text = execFileSync("node", ["scripts/backlog-vault/text-records.ts", "newest", "S151"], { encoding: "utf8" });
	const block = /^scope_files:\n((?:\s+- .*\n)+)/m.exec(text)?.[1] ?? "";
	const files = [...block.matchAll(/- "?([^"\n]+)"?/g)].map((m) => m[1]);
	if (files.length < 5 || !files.includes("web/vite.config.ts")) process.exit(2);
	const flags = claimBarrierFlags(root, normalizeEntries(root, files));
	process.exit(flags.some(Boolean) ? 1 : 0);
' 2>/dev/null || bad 5 "S151's recorded scope_files are still a barrier (or could not be read)"
for t in "S224 AC 5: S151's recorded scope_files are not a barrier" "S224 AC 5: a claim like S174's is not a barrier at claim or at commit time"; do want_passed 5 "$t"; done

# --- Check 6: AC 6: the SKILL's step 3.1 and 3.2 ---
s31="$(grep -E '^1\. \*\*Barrier\.\*\*' "$SKILL")"
s32="$(grep -E '^2\. \*\*Coarse fence filter\.\*\*' "$SKILL")"
grep -qF '*.config.*' <<<"$s31" && grep -qF 'tsconfig*.json' <<<"$s31" || bad 6 "step 3.1 does not name a package's own *.config.* and tsconfig*.json as not barriers"
grep -qiE 'one (added|new) script|exactly one new (entry|script)' <<<"$s31" || bad 6 "step 3.1 does not name the one-script root package.json as not a barrier"
grep -qF 'claims.ts touched' <<<"$s31" && grep -qF -- '--base' <<<"$s31" || bad 6 "step 3.1 does not say touched checks the root package.json against --base"
grep -qF '*.config.*' <<<"$s32" && grep -qF 'tsconfig*.json' <<<"$s32" || bad 6 "step 3.2's hot-file list does not name the package build configs"
grep -qE 'root `package\.json`' <<<"$s32" || bad 6 "step 3.2's hot-file list does not name the root package.json"

# --- Check 7: AC 7: comments ---
block() { sed -n "/$1/,/$2/p" "$CLAIMS"; } # the comment and code between two patterns
own="$(block '^ \* A workspace package' '^const PACKAGE_OWN_CONFIG')"
for w in worktree "merge order" CI "*.config.*" "tsconfig*.json"; do grep -qiF "$w" <<<"$own" || bad 7 "PACKAGE_OWN_CONFIG's comment does not say '$w'"; done
bar="$(block '^ \* Whether a claimed or touched path makes' '^export function isBarrierPath')"
for w in "package.json" "build config" "rootScriptChange"; do grep -qiF "$w" <<<"$bar" || bad 7 "isBarrierPath's comment does not mention '$w'"; done
hot="$(block '^ \* The hot files a claim entry reaches' '^export function hotKeys')"
for w in "own path" "package.json" "merge"; do grep -qiF "$w" <<<"$hot" || bad 7 "hotKeys's comment does not mention '$w'"; done
rs="$(sed -n '/^\/\*\*$/{h;d};H;/^export function rootScriptChange/{x;p;q}' "$CLAIMS")"
for w in "one new" scripts reformat worktree "--base" CI; do grep -qiF -- "$w" <<<"$rs" || bad 7 "rootScriptChange's comment does not mention '$w'"; done

# --- Check 8: AC 8: the judge's definition ---
if [ ! -f "$JUDGE" ]; then
	bad 8 "$JUDGE does not exist"
else
	fm="$(sed -n '2,/^---$/p' "$JUDGE")"
	grep -qE '^name: run-judge$' <<<"$fm" || bad 8 "$JUDGE's frontmatter lacks name: run-judge"
	grep -qE '^description: .{20,}' <<<"$fm" || bad 8 "$JUDGE's frontmatter lacks a description"
	tools="$(grep -E '^tools:' <<<"$fm")"
	if [ -z "$tools" ]; then
		bad 8 "$JUDGE has no tools: line (it would inherit every tool)"
	else
		for t in $(sed -E 's/^tools:\s*//; s/,/ /g' <<<"$tools"); do
			case "$t" in Read | Grep | Glob) ;; *) bad 8 "$JUDGE's tools: names $t" ;; esac
		done
	fi
	grep -qE '^model: haiku$' <<<"$fm" || bad 8 "$JUDGE's model: is not haiku"
	grep -qiF "did running this many items side by side cause problems in this run, and would running one more have?" "$JUDGE" || bad 8 "$JUDGE does not ask its one question in those words"
	grep -qE '`clean`' "$JUDGE" && grep -qE '`not-clean`' "$JUDGE" || bad 8 "$JUDGE does not answer clean or not-clean"
	grep -qiE 'numbers' "$JUDGE" || bad 8 "$JUDGE does not say its reason cites the numbers"
	grep -qiE 'fresh' "$JUDGE" && grep -qiE 'never the coordinator|not the coordinator' "$JUDGE" || bad 8 "$JUDGE does not say it is started fresh and is never the coordinator"
fi

# --- Check 9: AC 9: the evidence record ---
grep -qE '^export function runEvidence\(' "$RUNS" || bad 9 "runs.ts does not export runEvidence"
for w in claimsRefused parks setAside drain findingsByPr tripwires turnCaps peak; do
	sed -n '/^export interface RunEvidence/,/^}/p' "$RUNS" | grep -qF "$w" || bad 9 "RunEvidence has no $w"
done
want_passed 9 "S224 AC 9: runEvidence pins the judge's input for a fixed journal"

# --- Check 10: AC 10: tripwires ---
grep -qE '^export const RUN_KINDS = \[.*"tripwire"' "$CLAIMS" || bad 10 "RUN_KINDS has no tripwire"
for k in red-stage revert escape; do grep -qF "\"$k\"" "$CLAIMS" || bad 10 "claims.ts does not name tripwire kind $k"; done
for t in "S224 AC 10: a red stage, a revert or an escape turns a judged-clean run not clean" "S224 AC 10: an escape logged during a later run" "S224 AC 10: run event tripwire"; do want_passed 10 "$t"; done

# --- Check 11: AC 11: the verdict decides ---
grep -qE '^export const RUN_KINDS = \[.*"clean-verdict"' "$CLAIMS" || bad 11 "RUN_KINDS has no clean-verdict"
grep -qE '\bunderBar\b|\bbars\b' "$RUNS" && bad 11 "runs.ts still has underBar or bars"
for t in "S224 AC 11: a judged-clean counted run is clean" "S224 AC 11: judged not-clean is not clean" "S224 AC 11: no verdict is not clean" \
	"S224 AC 11: an uncounted run is never clean whatever the verdict" "S224 AC 11: high pre-PR findings with a clean verdict and no tripwire is clean" \
	"S224 AC 11: the run entry records the verdict, its reason and the evidence" "S224 AC 11: run event clean-verdict"; do want_passed 11 "$t"; done

# --- Check 12: AC 12: concurrency unchanged ---
fn() { sed -n '/^export function concurrencyFromRuns/,/^}/p'; }
[ "$(git show "$BASE:$RUNS" | fn)" = "$(fn <"$RUNS")" ] || bad 12 "concurrencyFromRuns's body changed"
tb() { sed -n '/^describe("concurrencyFromRuns (newest first)"/,/^});/p'; }
[ -n "$(tb <"$VAULT/runs.test.ts")" ] && [ "$(git show "$BASE:$VAULT/runs.test.ts" | tb)" = "$(tb <"$VAULT/runs.test.ts")" ] || bad 12 "concurrencyFromRuns's tests changed"
want_passed 12 "concurrencyFromRuns (newest first)"

# --- Check 13: AC 13: the SKILL says so ---
conc="$(grep -E '^\*\*Concurrency\*\*' "$SKILL")"
step6="$(sed -n '/^## 6\. Stop/,$p' "$SKILL")"
for w in run-judge "clean-verdict" "tripwire" "red-stage" "revert" "escape" "runs.ts evidence"; do
	grep -qF "$w" <<<"$conc" || bad 13 "step 3's Concurrency paragraph does not mention '$w'"
	grep -qF "$w" <<<"$step6" || bad 13 "step 6 does not mention '$w'"
done
grep -qF -- '--run' <<<"$conc" || bad 13 "step 3's Concurrency paragraph does not say a later-found tripwire is logged with --run"

# --- Check 14: AC 14: comments ---
head_runs="$(sed -n '1,/^\*\//p' "$RUNS")"
grep -qF "Can the judgment of what is clean actually be a judgment" <<<"$head_runs" || bad 14 "runs.ts's header does not quote the owner's question"
for w in "2026-11-20" "2026-11-26" replaced tripwire run-judge; do grep -qiF "$w" <<<"$head_runs" || bad 14 "runs.ts's header does not mention '$w'"; done
doc() { sed -n '/^\/\*\*$/{h;d};H;/^export function '"$1"'(/{x;p;q}' "$RUNS"; }
for w in verdict tripwire counted; do grep -qiF "$w" <<<"$(doc summarizeRun)" || bad 14 "summarizeRun's comment does not mention '$w'"; done
for w in judge evidence unknown "Can the judgment"; do grep -qiF "$w" <<<"$(doc runEvidence)" || bad 14 "runEvidence's comment does not mention '$w'"; done

# --- Check 15: AC 15: fence and status ---
fence='^(scripts/backlog-vault/|\.claude/agents/|\.claude/skills/run-backlog/SKILL\.md$|docs/v3/backlog/|docs/v3/audit/|changelog\.d/|scripts/verify-S224\.sh$)'
while IFS= read -r f; do
	[ -z "$f" ] && continue
	grep -qE "$fence" <<<"$f" || bad 15 "outside the fence: $f"
done <"$TMP/changed"
own_added="$(story_own_diff S224 "$BASE" --name-status --diff-filter=A -- scripts/verify-S224.sh)"
[ -n "$own_added" ] || [ -n "$(git ls-files --others --exclude-standard -- scripts/verify-S224.sh)" ] || bad 15 "scripts/verify-S224.sh was not created by S224"
[ "$(story_snapshot_status S224)" = "done" ] || bad 15 "S224's snapshot does not record Status done"

report "verify-S224"
exit $?
