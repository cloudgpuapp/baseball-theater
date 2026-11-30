#!/usr/bin/env bash
# Grader for story S280 — a root script that is an install or run hook (pnpm 9's install lifecycle names, a pre/post
# of an existing script, or a script whose pre/post partner already exists) still makes its story a barrier, narrowing
# S224's one-added-script exemption. A commit-time proof of this story (S84). Contract: frame note 00, "Verify-script
# contract" (docs/v3/backlog/frame/). No network. No writes outside /tmp. Does its own checking (never `pnpm verify`);
# runs only scripts/backlog-vault/claims.test.ts, and calls rootScriptChange itself for a matrix of changes.

set -uo pipefail
cd "$(dirname "$0")/.."

# shellcheck source=lib/checks.sh
source "$(dirname "$0")/lib/checks.sh"

check 1 "AC 1: rootScriptChange reports, naming the script, an added install hook (the seven names in one exported list), run hook (pre/post of a script in the root package.json) or a script whose pre/post already exists; every other one-script change passes (publish-only names among them); the 'S280 AC 1' tests and S224's rootScriptChange and touched tests pass, S224's unchanged"
check 2 "AC 2: claims.ts touched reports an added postinstall as a barrier path under a non-barrier claim; the 'S280 AC 2' test passes"
check 3 "AC 3: run-backlog's step 3.1 says one added root script is not a barrier unless it is an install or run hook, naming both kinds and quoting the owner"
check 4 "AC 4: rootScriptChange's comment and the touched command's say what a hook is, why it runs alone (it changes what every item installs or runs), and quote the owner"
check 5 "AC 5: S280 changed no file outside its fence (scripts/backlog-vault/, .claude/skills/run-backlog/SKILL.md, docs/v3/backlog/, docs/v3/audit/, changelog.d/), created scripts/verify-S280.sh, and its snapshot records done"

# The commit S280's own changes start from: `git merge-base origin/stage HEAD` when this grader was written.
BASE=f0794c7a2fba3c21139483ed6be899eb3fae2707

TMP="$(mktemp -d /tmp/verify-S280.XXXXXX)"
trap 'rm -rf "$TMP"' EXIT
VAULT=scripts/backlog-vault
CLAIMS=$VAULT/claims.ts
TESTS=$VAULT/claims.test.ts
SKILL=.claude/skills/run-backlog/SKILL.md
OWNER="Hooks run alone (Recommended)"

story_own_changed_files S280 "$BASE" . >"$TMP/changed"

TEST_OK=0
if (cd scripts && pnpm exec vitest run --config backlog-vault/vitest.config.ts backlog-vault/claims.test.ts --reporter=json --outputFile="$TMP/r.json" >"$TMP/r.log" 2>&1); then
	TEST_OK=1
fi
[ "$TEST_OK" -eq 1 ] || echo "note: $TESTS has a failing test (see each check)"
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

# --- Check 1: AC 1: an added hook is reported ---
# The seven names pnpm 9's scripts page lists for `pnpm install`, in one exported list.
node --input-type=module -e '
	const m = await import(process.cwd() + "/scripts/backlog-vault/claims.ts");
	const want = ["preinstall", "install", "postinstall", "preprepare", "prepare", "postprepare", "pnpm:devPreinstall"];
	const list = m.INSTALL_HOOKS;
	if (!Array.isArray(list) || list.length !== want.length || !want.every((n) => list.includes(n))) {
		console.log(`INSTALL_HOOKS is ${JSON.stringify(list)}, not the seven install hooks`);
	}
	const pkg = (scripts) => `${JSON.stringify({ name: "bt", scripts, devDependencies: { t: "1" } }, null, "\t")}\n`;
	const plain = { lint: "eslint", verify: "v", a: "echo a" };
	const add = (base, name) => m.rootScriptChange(pkg(base), pkg({ ...base, [name]: "echo x" }));
	const reported = [
		...["postinstall", "install", "preprepare", "postprepare", "pnpm:devPreinstall", "prepare", "preinstall", "prelint", "postverify"].map((n) => [plain, n]),
		[{ ...plain, prefoo: "p" }, "foo"],
		[{ ...plain, postfoo: "p" }, "foo"],
	];
	for (const [base, n] of reported) {
		const why = add(base, n);
		if (typeof why !== "string") console.log(`not reported: an added ${n} on ${Object.keys(base).join(",")}`);
		else if (!why.includes(n)) console.log(`the reason for ${n} does not name it: ${why}`);
	}
	for (const n of ["preview", "postfoo", "prefoo", "prepublishOnly", "prepublish", "prepack", "clips:engagement-export", "foo"]) {
		const why = add(plain, n);
		if (why !== undefined) console.log(`reported, should pass: an added ${n} (${why})`);
	}
' >"$TMP/matrix" 2>"$TMP/matrix.err" || bad 1 "rootScriptChange could not be called: $(head -3 "$TMP/matrix.err")"
while IFS= read -r l; do bad 1 "$l"; done <"$TMP/matrix"
want_passed 1 "S280 AC 1"
want_passed 1 "rootScriptChange (S224 AC 3)"
want_passed 1 "S224 AC 3: touched"
# S224's tests stay as they were: the story only adds lines to the test file.
dels="$(story_own_diff S280 "$BASE" --unified=0 -- "$TESTS" | grep -E '^-[^-]|^-$' || true)"
[ -z "$dels" ] || bad 1 "S280 removed or changed lines in $TESTS: $(head -3 <<<"$dels")"

# --- Check 2: AC 2: touched reports it ---
want_passed 2 "S280 AC 2"

# --- Check 3: AC 3: the rule says so ---
# has <text> <phrase> — <phrase> appears in <text> as whole words: no letter, digit or underscore right before or
# after it, so "prepare" never matches inside "preprepare".
has() { grep -qP "(?<!\\w)\\Q$2\\E(?!\\w)" <<<"$1"; }
# prose <text> — comment text joined into one line: comment markers dropped and whitespace collapsed, so a phrase
# wrapped across two comment lines is still found, and only in the comment it was written in.
prose() { sed -E 's#^[[:space:]]*(/\*\*|\*/|\*|//)[[:space:]]?##' <<<"$1" | tr '\n' ' ' | tr -s '[:space:]' ' '; }
step="$(grep -E '^1\. \*\*Barrier\.\*\*' "$SKILL")"
for w in "install hook" "run hook" "postinstall" "prepare" "pre<name>" "post<name>" "$OWNER"; do
	has "$step" "$w" || bad 3 "step 3.1 does not mention '$w' as whole words"
done

# --- Check 4: AC 4: comments ---
doc_of() { sed -n '/^\/\*\*$/{h;d};H;/^export function '"$1"'(/{x;p;q}' "$CLAIMS"; }
rsc="$(doc_of rootScriptChange)"
rsc="$(prose "$rsc")"
# The touched command's usage entry in the header, and the comments inside its case block, each read on its own.
usage="$(prose "$(sed -n '/claims.ts touched <ID>/,/claims.ts review-edits/p' "$CLAIMS" | sed '$d')")"
cmd="$(prose "$(sed -n '/^		case "touched":$/,/^		case "review-edits":$/p' "$CLAIMS" | grep -E '^[[:space:]]*//')")"
for w in "hook" "installs or runs" "$OWNER" "postinstall" "pre<name>" "post<name>"; do
	has "$rsc" "$w" || bad 4 "rootScriptChange's comment does not mention '$w' as whole words"
done
for where in usage cmd; do
	for w in "hook" "installs or runs" "$OWNER"; do
		has "${!where}" "$w" || bad 4 "the touched command's $where comment does not mention '$w' as whole words"
	done
done

# --- Check 5: fence and status ---
fence='^(scripts/backlog-vault/|\.claude/skills/run-backlog/SKILL\.md$|docs/v3/backlog/|docs/v3/audit/|changelog\.d/|scripts/verify-S280\.sh$)'
while IFS= read -r f; do
	[ -z "$f" ] && continue
	grep -qE "$fence" <<<"$f" || bad 5 "outside the fence: $f"
done <"$TMP/changed"
git cat-file -e "$BASE:scripts/verify-S280.sh" 2>/dev/null && bad 5 "scripts/verify-S280.sh existed before S280"
[ -f scripts/verify-S280.sh ] || bad 5 "scripts/verify-S280.sh is missing"
[ "$(story_snapshot_status S280)" = "done" ] || bad 5 "S280's snapshot does not record Status done"

report "verify-S280"
exit $?
