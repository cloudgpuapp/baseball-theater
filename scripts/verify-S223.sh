#!/usr/bin/env bash
# Grader for story S223 — functions' five slowest test files run markedly faster with no test weakened: every test
# still listed, no skip or only marker added, no fewer `expect(` calls, no timeout raised, no fixture swapped, and no
# product code or coverage floor touched. A commit-time proof of this story (S84). Contract: frame note 00,
# "Verify-script contract" (docs/v3/backlog/frame/).
# No network. No writes outside /tmp (Vitest's own cache aside, as every grader that runs Vitest). Does its own checking
# (never `pnpm verify`); runs `vitest list` (collection only, no test bodies) on the story's own test files and the
# test files that import a module it changed, at its base and at its tip, so it stays well under the contract's minute.

set -uo pipefail
cd "$(dirname "$0")/.."

# shellcheck source=lib/checks.sh
source "$(dirname "$0")/lib/checks.sh"

check 1 "AC 1: S223's text has a **Measured:** note naming five functions test files, each with a before time, each tracked under functions/src/ at the story's base, with the machine's cores and load average"
check 2 "AC 2: the **Measured:** note holds an after time beside each named file's before time, and the five after times sum to at most two thirds of the before sum"
check 3 "AC 3: every test Vitest lists at the base (vitest.config.ts and, when reached, vitest.workers.config.ts) is still listed at the tip, compared as a count of each full name, over the story's own test files and every test file importing a module it changed"
check 4 "AC 3: no .skip, .todo, .only, skipIf, runIf or describe.skip added, no timeout raised, and no fixture (a .json name or a game number) a changed test read dropped, in the story's own diff"
check 5 "AC 3: the count of expect( calls over the changed test files, the test files the story adds and AC 4's four test-only modules is not lower at the tip than at the base, nor (when no split-off test file is added) over the files the base had"
check 6 "AC 4: no file under functions/ changed other than *.test.ts, functions/src/test/, the four test-only modules and functions/vitest.config.ts, and no coverage floor there is lower"
check 7 "AC 5: each changed helper under functions/src/test/, and each changed test file adding a beforeAll( or a helper import from functions/src/test/, says in a comment it adds what it shares, what is reset, and why no state leaks between tests"
check 8 "AC 6: S223 changed no file outside its fence (functions/src/, functions/vitest.config.ts, docs/v3/backlog/, docs/v3/audit/, changelog.d/, its own records) and under scripts/ only created scripts/verify-S223.sh"
check 9 "AC 6: S223's Status is done: its snapshot records done"

# The commit S223's own changes start from: `git merge-base origin/stage HEAD` when this grader was written.
BASE=568694ec57aed1129490e8407dad66ff15ebf7ac

TMP="$(mktemp -d /tmp/verify-S223.XXXXXX)"
trap 'rm -rf "$TMP"' EXIT
FOUR='^functions/src/(adapters/repository-contract\.ts|adapters/storage-contract\.ts|handlers/account-harness\.ts|services/fake-durable-storage\.ts)$'

story_own_changed_files S223 "$BASE" . >"$TMP/changed"
grep -E '^functions/' "$TMP/changed" >"$TMP/changed-functions" || true

# --- Check 1: AC 1: the before measurement ---
node scripts/backlog-vault/text-records.ts newest S223 >"$TMP/text" 2>/dev/null || bad 1 "no text record for S223"
grep -E '^\*\*Measured:\*\*' "$TMP/text" | head -1 >"$TMP/measured"
# One line per named file: <path>\t<before s>\t<after s or empty>. Entries read "`<path>` before <n> s, after <n> s".
node -e '
	const line = require("node:fs").readFileSync(process.argv[1], "utf8");
	const re = /`(functions\/src\/[^`]+\.test\.ts)`[^`;]*?before ([0-9]+(?:\.[0-9]+)?) s(?:,? after ([0-9]+(?:\.[0-9]+)?) s)?/g;
	for (const m of line.matchAll(re)) console.log([m[1], m[2], m[3] ?? ""].join("\t"));
' "$TMP/measured" >"$TMP/named"
if [ ! -s "$TMP/measured" ]; then
	bad 1 "S223's text has no **Measured:** note"
else
	n="$(cut -f1 "$TMP/named" | sort -u | wc -l)"
	[ "$n" -eq 5 ] || bad 1 "the **Measured:** note names $n distinct files with a before time, not five"
	while IFS=$'\t' read -r f _ _; do
		[ -n "$(git ls-tree --name-only "$BASE" -- "$f")" ] || bad 1 "$f is not tracked under functions/src/ at the base"
	done <"$TMP/named"
	grep -qiE '[0-9]+[ -]cores?' "$TMP/measured" || bad 1 "the **Measured:** note does not give the machine's core count"
	grep -qiE 'load average' "$TMP/measured" || bad 1 "the **Measured:** note does not give the load average"
	grep -qE '[0-9]+(\.[0-9]+)? ?%' "$TMP/measured" || bad 1 "the **Measured:** note does not give the five files' share of the suite's summed file time"
fi

# --- Check 2: AC 2: the after measurement ---
if [ ! -s "$TMP/named" ]; then
	bad 2 "no named file to compare"
else
	node -e '
		const rows = require("node:fs").readFileSync(process.argv[1], "utf8").trim().split("\n").map((l) => l.split("\t"));
		const missing = rows.filter((r) => r[2] === "").map((r) => r[0]);
		if (missing.length) { console.log("no after time for " + missing.join(", ")); process.exit(1); }
		const before = rows.reduce((s, r) => s + Number(r[1]), 0), after = rows.reduce((s, r) => s + Number(r[2]), 0);
		if (after * 3 > before * 2) { console.log(`after sum ${after.toFixed(1)} s is more than two thirds of the before sum ${before.toFixed(1)} s`); process.exit(1); }
		console.log(`five files: before ${before.toFixed(1)} s, after ${after.toFixed(1)} s (${(100 * after / before).toFixed(0)}%)`);
	' "$TMP/named" >"$TMP/sum" || bad 2 "$(cat "$TMP/sum")"
	[ "${CHECK_FAIL[2]}" -eq 0 ] && cat "$TMP/sum"
fi

# --- The files AC 3 compares: the story's own test files and every test file importing a module it changed ---
# A changed module (a helper, one of the four) changes the tests of every file that imports it, directly or through
# another module, so those files are listed too; every other test file is byte-identical at base and tip.
node -e '
	const fs = require("node:fs"), path = require("node:path");
	const changed = fs.readFileSync(process.argv[1], "utf8").split("\n").filter((f) => /^functions\/src\/.*\.ts$/.test(f));
	const all = require("node:child_process").execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard", "functions/src"], { encoding: "utf8" })
		.split("\n").filter((f) => f.endsWith(".ts") && fs.existsSync(f));
	const imports = new Map(all.map((f) =>
	{
		const text = fs.readFileSync(f, "utf8");
		const specs = [...text.matchAll(/(?:from|import)\s*\(?\s*"(\.{1,2}\/[^"]+)"/g)].map((m) => path.normalize(path.join(path.dirname(f), m[1].replace(/\.js$/, ".ts"))));
		return [f, specs];
	}));
	const reached = new Set(changed);
	for (let grew = true; grew;)
	{
		grew = false;
		for (const [f, specs] of imports) if (!reached.has(f) && specs.some((s) => reached.has(s))) { reached.add(f); grew = true; }
	}
	for (const f of [...reached].filter((f) => f.endsWith(".test.ts")).sort()) console.log(f);
' "$TMP/changed-functions" >"$TMP/affected"
grep -vE '\.workerd\.test\.ts$' "$TMP/affected" >"$TMP/affected-node" || true
grep -E '\.workerd\.test\.ts$' "$TMP/affected" >"$TMP/affected-workerd" || true

# The base tree for those files: the tip's functions/ with every file the story changed put back as it was at the base
# (removed when the story added it), the rest of the repository linked in, so imports and node_modules resolve.
mkdir -p "$TMP/base/functions"
for e in * .[!.]*; do [ "$e" = functions ] || [ "$e" = .git ] || ln -s "$PWD/$e" "$TMP/base/$e"; done
for e in functions/* functions/.[!.]*; do [ -e "$e" ] && [ "$e" != functions/src ] && ln -s "$PWD/$e" "$TMP/base/$e"; done
# The configs are copied, not linked, so Vitest takes the base tree, not the tip, as their folder.
for e in functions/vitest.config.ts functions/vitest.workers.config.ts; do rm -f "$TMP/base/$e" && cp "$e" "$TMP/base/$e"; done
cp -R functions/src "$TMP/base/functions/src"
while IFS= read -r f; do
	[ -z "$f" ] && continue
	case "$f" in functions/src/* | functions/vitest.config.ts) ;; *) continue ;; esac
	if git cat-file -e "$BASE:$f" 2>/dev/null; then
		mkdir -p "$TMP/base/$(dirname "$f")"
		git show "$BASE:$f" >"$TMP/base/$f"
	else
		rm -f "$TMP/base/$f"
	fi
done <"$TMP/changed-functions"

# list_names <root> <config> <listfile> <out> — the full names (describe chain and test name) Vitest lists for the files
# in <listfile> that exist under <root>, one a line; nothing when none does. Fails when Vitest can't list them.
list_names() {
	local root="$1" config="$2" files=() f
	while IFS= read -r f; do [ -n "$f" ] && [ -f "$root/$f" ] && files+=("${f#functions/}"); done <"$3"
	: >"$4"
	[ "${#files[@]}" -eq 0 ] && return 0
	(cd "$root/functions" && pnpm exec vitest list --config "$config" --json="$4.json" "${files[@]}" >"$4.log" 2>&1) || return 1
	node -e 'for (const t of require(process.argv[1])) console.log(t.name)' "$4.json" >"$4"
}

# --- Check 3: AC 3: every test still listed ---
if [ ! -s "$TMP/affected" ]; then
	bad 3 "the story changed no functions test file or module, so there is nothing faster to compare"
else
	echo "AC 3 lists $(wc -l <"$TMP/affected") test files: $(tr '\n' ' ' <"$TMP/affected")"
	for cfg in node workerd; do
		[ "$cfg" = node ] && conf=vitest.config.ts || conf=vitest.workers.config.ts
		[ -s "$TMP/affected-$cfg" ] || continue
		list_names "$TMP/base" "$conf" "$TMP/affected-$cfg" "$TMP/base-$cfg" || { bad 3 "Vitest could not list the base's tests under $conf: $(tail -5 "$TMP/base-$cfg.log")"; continue; }
		list_names "$PWD" "$conf" "$TMP/affected-$cfg" "$TMP/tip-$cfg" || { bad 3 "Vitest could not list the tip's tests under $conf: $(tail -5 "$TMP/tip-$cfg.log")"; continue; }
		lost="$(node -e '
			const fs = require("node:fs");
			const count = (f) => fs.readFileSync(f, "utf8").split("\n").filter(Boolean).reduce((m, n) => m.set(n, (m.get(n) ?? 0) + 1), new Map());
			const base = count(process.argv[1]), tip = count(process.argv[2]);
			for (const [name, n] of base) if ((tip.get(name) ?? 0) < n) console.log(`${name} (${n} at base, ${tip.get(name) ?? 0} at tip)`);
		' "$TMP/base-$cfg" "$TMP/tip-$cfg")"
		[ -z "$lost" ] || bad 3 "tests listed at the base but not (as often) at the tip under $conf: $lost"
		echo "$conf: $(wc -l <"$TMP/base-$cfg") tests at the base, $(wc -l <"$TMP/tip-$cfg") at the tip"
	done
fi

# --- Check 4: AC 3: no skip, only or timeout added; no fixture dropped ---
# net_added <paths>… — the lines the story's own diff adds under <paths>, trimmed, less the same lines it removes: a
# moved line is neither, and a line one commit adds and a later commit (or the working tree) removes is gone.
net_added() {
	story_own_diff S223 "$BASE" -U0 -- "$@" >"$TMP/diff"
	node -e '
		const lines = require("node:fs").readFileSync(process.argv[1], "utf8").split("\n");
		const net = new Map();
		for (const l of lines)
		{
			if (/^(\+\+\+|---) /.test(l)) continue;
			const sign = l[0] === "+" ? 1 : l[0] === "-" ? -1 : 0;
			if (sign) net.set(l.slice(1).trim(), (net.get(l.slice(1).trim()) ?? 0) + sign);
		}
		for (const [l, n] of net) if (n > 0) console.log(l);
	' "$TMP/diff"
}
# Lines the story's own diff adds under functions/.
net_added functions/ >"$TMP/added"
markers="$(grep -nE '\.(skip|todo|only|skipIf|runIf)\b|\b(xit|xdescribe|fit|fdescribe)\(' "$TMP/added" || true)"
[ -z "$markers" ] || bad 4 "the story adds a skip, todo, only, skipIf or runIf: $markers"
timeouts="$(grep -niE 'timeout|^\}\s*,\s*[0-9][0-9_]*\s*\)' "$TMP/added" | grep -vE '^[0-9]+:\s*(//|\*|/\*)' || true)"
[ -z "$timeouts" ] || bad 4 "the story adds a timeout (none may be raised to make a test pass): $timeouts"
# Every fixture a changed test file or module read at the base (a .json file name or a 6-digit game number) is still
# named by the story's changed and added files at the tip.
grep -E '^functions/src/.*\.ts$' "$TMP/changed-functions" >"$TMP/changed-ts" || true
fixtures_in() { # <root> — the fixture names in the changed files present under <root>
	local f
	while IFS= read -r f; do [ -f "$1/$f" ] && grep -ohE '[A-Za-z0-9_.-]+\.json\b|\b[0-9]{6}\b' "$1/$f"; done <"$TMP/changed-ts" | sort -u
}
fixtures_in "$TMP/base" >"$TMP/fix-base"
fixtures_in "$PWD" >"$TMP/fix-tip"
dropped="$(comm -23 "$TMP/fix-base" "$TMP/fix-tip" | tr '\n' ' ')"
[ -z "${dropped// /}" ] || bad 4 "fixtures the changed files named at the base are gone at the tip: $dropped"

# --- Check 5: AC 3: no fewer expect( calls ---
{
	grep -E '\.test\.ts$' "$TMP/changed-functions"
	printf '%s\n' functions/src/adapters/repository-contract.ts functions/src/adapters/storage-contract.ts \
		functions/src/handlers/account-harness.ts functions/src/services/fake-durable-storage.ts
} | sort -u >"$TMP/counted"
count_expects() { # <root>
	local f total=0 n
	while IFS= read -r f; do
		[ -f "$1/$f" ] || continue
		n="$(grep -o 'expect(' "$1/$f" | wc -l)"
		total=$((total + n))
	done <"$TMP/counted"
	echo "$total"
}
eb="$(count_expects "$TMP/base")"
et="$(count_expects "$PWD")"
echo "expect( calls over $(wc -l <"$TMP/counted") counted files: $eb at the base, $et at the tip"
[ "$et" -ge "$eb" ] || bad 5 "expect( calls fell from $eb at the base to $et at the tip"
# The sum alone would let a new file's assertions hide ones a changed file lost. A test file the story adds outside
# functions/src/test/ may hold tests split off a changed file (AC 3), so only when it adds none are the files the base
# already had compared on their own too.
grep -E '\.test\.ts$' "$TMP/counted" | while IFS= read -r f; do [ -f "$TMP/base/$f" ] || echo "$f"; done >"$TMP/added-tests"
if ! grep -qvE '^functions/src/test/' "$TMP/added-tests"; then
	while IFS= read -r f; do [ -f "$TMP/base/$f" ] && echo "$f"; done <"$TMP/counted" >"$TMP/counted-base"
	cp "$TMP/counted-base" "$TMP/counted"
	eb2="$(count_expects "$TMP/base")"
	et2="$(count_expects "$PWD")"
	echo "expect( calls over the $(wc -l <"$TMP/counted") counted files the base had: $eb2 at the base, $et2 at the tip"
	[ "$et2" -ge "$eb2" ] || bad 5 "expect( calls in the files the base had fell from $eb2 to $et2 (no split-off test file added to hold them)"
fi

# --- Check 6: AC 4: product code and floors untouched ---
while IFS= read -r f; do
	[ -z "$f" ] && continue
	case "$f" in
		functions/vitest.config.ts) ;;
		functions/src/test/*) ;;
		functions/src/*.test.ts) ;;
		*) grep -qE "$FOUR" <<<"$f" || bad 6 "$f is not a test file, a helper under functions/src/test/ or one of the four test-only modules" ;;
	esac
done <"$TMP/changed-functions"
floors() { # <file> — "lines functions branches statements" floors
	node -e '
		const t = require("node:fs").readFileSync(process.argv[1], "utf8");
		console.log(["lines", "functions", "branches", "statements"].map((k) => (t.match(new RegExp("^\\s*" + k + ":\\s*([0-9.]+),", "m")) ?? [])[1] ?? "none").join(" "));
	' "$1"
}
git show "$BASE:functions/vitest.config.ts" >"$TMP/vc-base"
read -r -a fb <<<"$(floors "$TMP/vc-base")"
read -r -a ft <<<"$(floors functions/vitest.config.ts)"
for i in 0 1 2 3; do
	if [ "${ft[$i]}" = none ] || [ "${fb[$i]}" = none ] || ! node -e 'process.exit(Number(process.argv[1]) >= Number(process.argv[2]) ? 0 : 1)' "${ft[$i]}" "${fb[$i]}"; then
		bad 6 "coverage floor $i is ${ft[$i]} at the tip against ${fb[$i]} at the base"
	fi
done

# --- Check 7: AC 5: comments say what is shared, reset, and why nothing leaks ---
# A shared setup lives in a helper under functions/src/test/ (each changed one is read) or in a test file whose own diff
# adds a beforeAll( or an import of a helper from functions/src/test/ (each such file is read).
while IFS= read -r f; do
	[ -z "$f" ] && continue
	[ -f "$f" ] || continue
	shares=0
	case "$f" in
		functions/src/test/*.test.ts) ;;
		functions/src/test/*.ts) shares=1 ;;
	esac
	case "$f" in
		functions/src/*.test.ts)
			story_own_diff S223 "$BASE" -U0 -- "$f" | grep -qE '^\+.*(beforeAll\(|from "(\.\./)+test/[^"]+")' && shares=1 ;;
	esac
	[ "$shares" -eq 1 ] || continue
	# Only the comment lines the story's own diff adds (net of any it later removes): a comment the base already had says
	# nothing about what this story shares.
	comments="$(net_added "$f" | grep -E '^(\*|//|/\*)' || true)"
	grep -qiE 'shar' <<<"$comments" || bad 7 "$f's comments don't say what it shares"
	grep -qiE 'reset|fresh|clean|truncat|rolled back|roll back' <<<"$comments" || bad 7 "$f's comments don't say what each test resets"
	grep -qiE 'leak|between tests|from test to test|no test sees|cannot see|never sees|isolat' <<<"$comments" || bad 7 "$f's comments don't say why sharing can't leak state between tests"
done <"$TMP/changed-functions"

# --- Check 8: AC 6: fence ---
fence='^(functions/src/|functions/vitest\.config\.ts$|docs/v3/backlog/|docs/v3/audit/|changelog\.d/S223\.md$|scripts/verify-S223\.sh$)'
while IFS= read -r f; do
	[ -z "$f" ] && continue
	grep -qE "$fence" <<<"$f" || bad 8 "outside the fence: $f"
done <"$TMP/changed"
own_added="$(story_own_diff S223 "$BASE" --name-status --diff-filter=A -- scripts/verify-S223.sh)"
[ -n "$own_added" ] || [ -n "$(git ls-files --others --exclude-standard -- scripts/verify-S223.sh)" ] || bad 8 "scripts/verify-S223.sh was not created by S223"

# --- Check 9: AC 6: Status done ---
[ "$(story_snapshot_status S223)" = "done" ] || bad 9 "S223's snapshot does not record Status done"

report "verify-S223"
exit $?
