#!/usr/bin/env bash
# Grader for BACKLOG story S225 — the law tests that read the product tree move into a workspace unit
# of their own, with inputs narrowed to the files they read, and the backlog tool's own tests stay in
# theirs, so a product change no longer reruns the tool's tests (owner, 2026-11-28: "Yes, their own
# unit (Recommended)"). A commit-time proof of this story (S84). Contract: frame note 00,
# "Verify-script contract" (docs/v3/backlog/frame/). No network. No writes outside /tmp (a detached
# worktree at the story's base, removed on exit, as S262's grader makes one). Does its own checking
# (never `pnpm verify`); runs only the story's named tests (titled "S225 AC <n>"), laws.test.ts, and
# each group's suite once in a copy holding only what its task declares (AC 3).
#
# Every check reads the workspace as it is when it runs: the units from `pnpm ls -r`, the law-test
# unit from ADR-030's "Law-test unit" setting, the test names from `vitest list --json` at the base
# and the tip, turbo.json's inputs. No list of test files is written here.
#
# AC 3's isolated runs execute both groups' whole suites, so this grader runs for minutes, past the
# contract's 60 s, as S168's did for the same check: the AC asks for those runs and outranks the budget.
#
# Reading of AC 2 (written down so the reading is checkable): the union of the two groups' names must
# hold every base name exactly as often as the base did; a name new at the tip is allowed only when it
# carries "S225" (the AC 4 and AC 7 tests this story adds), and the L17 test's one-test-per-leaf-unit
# names (`… > @bt/<unit>`), which follow the workspace, are compared as "one per leaf" instead. Since
# laws.test.ts titles one test per LAWS.md row with the row's Enforced-by path and Step, which AC 5
# requires this story to reword, names are compared with the scripts unit a path or task names folded
# to one token (`scripts/<unit>/`, `@bt/<unit>`): added under rule 7 before shipping, once the law tests
# ran and showed those titles move with the rows (a tightening of nothing; no other difference passes).

set -uo pipefail
cd "$(dirname "$0")/.."
ROOT="$PWD"

# shellcheck source=lib/checks.sh
source "$(dirname "$0")/lib/checks.sh"

check 1 "AC 1: S225's newest text carries an **Owner ruling:** line quoting the owner"
check 2 "AC 2: scripts/ splits into two workspace units (neither nested in another, the law-test unit the ADR names); every base test name of @bt/scripts#test is in exactly one group as often as at the base; new names are S225's; no .skip/.todo/.only/.fails/.skipIf/.runIf added"
check 3 "AC 3: the law tests' task names only outside files it reads (docs/**, changelog.d/**, releases/**, functions/src/** only with an ADR sentence naming the test and why); each group's suite passes in a copy holding only its declared inputs"
check 4 "AC 4: a law-unit test titled 'S225 AC 4' proves a web/src component and a functions/src/services change leave the tool's test hash unchanged, and a scripts/backlog-vault change does not; it passes"
check 5 "AC 5: ADR-030 rule 4 carries the ruling's words; L16, L17 and every row that named @bt/scripts#test name the task that runs its test file; laws.test.ts passes"
check 6 "AC 6: review-debt.test.ts is split into several files keeping every test name and every expect call, no timeout raised; the longest part's median is under a third of the original's (Measured note)"
check 7 "AC 7: the commit hook picks suites by what each group's task reads; tests titled 'S225 AC 7' (product-only, backlog-vault, workflow) pass"
check 8 "AC 8: the **Measured:** note has @bt/scripts#test before, each group after, review-debt and its longest part, and pnpm verify for a web/src change before and after"
check 9 "AC 9: CLAUDE.md's Testing section, the verify skill and ci.yml's docs job name the new task(s) and never @bt/scripts"
check 10 "AC 10: turbo.json comments both tasks, each group's Vitest config says what it holds, PACKAGE_OWN_CONFIG's comment names the units its exception covers and drops 'not a workspace package'"
check 11 "AC 11: no file outside the fence changed (story_own_changed_files); S225's snapshot records done"

# The commit S225's own changes start from: `git merge-base origin/stage HEAD` when this grader was written.
BASE=2906d018777f29600ef015fa284634c10e50664a

TMP="$(mktemp -d /tmp/verify-S225.XXXXXX)"
WT="$TMP/base"
cleanup() { git worktree remove --force "$WT" >/dev/null 2>&1; rm -rf "$TMP"; }
trap cleanup EXIT
VITEST="$ROOT/node_modules/.bin/vitest"
TURBO="$ROOT/node_modules/.bin/turbo"
ADR=docs/v3/ARCHITECTURE.md
LAWS=docs/v3/LAWS.md

node scripts/backlog-vault/text-records.ts newest S225 >"$TMP/text" 2>"$TMP/text.err" || bad 1 "text-records.ts newest S225 failed: $(head -c 200 "$TMP/text.err")"
story_own_changed_files S225 "$BASE" . >"$TMP/changed"
story_own_diff S225 "$BASE" . >"$TMP/diff" 2>/dev/null || true

# --- Check 1: AC 1: the owner's ruling ---
grep -qE '^\*\*Owner ruling:\*\*.*(\*"[^"]+"\*|"[^"]+")' "$TMP/text" || bad 1 "no **Owner ruling:** line with a quotation"

# --- Check 2: AC 2: two units, no test lost ---
LAWUNIT="$(sed -n 's/^- Law-test unit: `\([^`]*\)`.*/\1/p' "$ADR" | head -1)"
pnpm ls -r --depth -1 --json 2>/dev/null | node -e '
	const r = require("path").relative;
	const j = JSON.parse(require("fs").readFileSync(0, "utf8"));
	for (const p of j) { const d = r(process.argv[1], p.path); if (d) console.log(p.name + "\t" + d); }' "$ROOT" >"$TMP/units.tsv"
grep -P '\tscripts(/|$)' "$TMP/units.tsv" >"$TMP/sunits.tsv" || true
LAWNAME="$(awk -F'\t' -v d="$LAWUNIT" '$2 == d {print $1}' "$TMP/sunits.tsv")"
TOOLUNIT="$(awk -F'\t' -v d="$LAWUNIT" '$2 != d {print $2}' "$TMP/sunits.tsv")"
TOOLNAME="$(awk -F'\t' -v d="$LAWUNIT" '$2 != d {print $1}' "$TMP/sunits.tsv")"
LAWTASK="$LAWNAME#test"
TOOLTASK="$TOOLNAME#test"
if [ "$(wc -l <"$TMP/sunits.tsv")" -ne 2 ] || [ -z "$LAWNAME" ] || [ -z "$TOOLUNIT" ] || [ "$(wc -w <<<"$TOOLUNIT")" -ne 1 ]; then
	bad 2 "scripts/ is not two workspace units, one of them the ADR's law-test unit (${LAWUNIT:-none named}): $(tr '\n\t' '; ' <"$TMP/sunits.tsv")"
	LAWNAME="" TOOLUNIT=""
fi
grep -qP '\tscripts$' "$TMP/sunits.tsv" && bad 2 "scripts/ itself is still a workspace unit (Turborepo does not support a package nested inside another)"
while IFS=$'\t' read -r _ a; do
	while IFS=$'\t' read -r _ b; do
		[ "$a" != "$b" ] && [[ "$b" == "$a"/* ]] && bad 2 "unit $b is nested inside unit $a"
	done <"$TMP/units.tsv"
done <"$TMP/units.tsv"

# vlist <dir> <out> [args…]: the tests Vitest lists in <dir>, as JSON.
vlist() { local d="$1" o="$2"; shift 2; (cd "$d" && "$VITEST" list --json="$o" "$@" >"$o.log" 2>&1); }
# A unit's Vitest config (never the vitest.config.ts.timestamp-*.mjs Vite leaves beside it while loading one).
cfg_of() { find "$1" -maxdepth 1 -regextype posix-extended -regex '.*/vitest\.config\.[cm]?[jt]s' | head -1; }
if git worktree add --detach "$WT" "$BASE" >"$TMP/wt.log" 2>&1; then
	ln -s "$ROOT/node_modules" "$WT/node_modules"
	# The linked node_modules is untracked and .gitignore's `node_modules/` doesn't match a link, so an
	# exclude file given through the environment keeps it out of the base tests' `git ls-files` (their
	# tree copies), with no write to the shared .git/info/exclude.
	printf 'node_modules\n' >"$TMP/exclude"
	GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=core.excludesFile GIT_CONFIG_VALUE_0="$TMP/exclude" \
		vlist "$WT/scripts" "$TMP/base.json" --config backlog-vault/vitest.config.ts || bad 2 "vitest list failed at the base: $(grep -m1 -E 'Error' "$TMP/base.json.log")"
else
	bad 2 "could not make a worktree at the base: $(head -c 200 "$TMP/wt.log")"
fi
if [ -n "$LAWNAME" ]; then
	vlist "$LAWUNIT" "$TMP/law.json" --config "$(basename "$(cfg_of "$LAWUNIT")")" || bad 2 "vitest list failed in $LAWUNIT: $(grep -m1 -E 'Error' "$TMP/law.json.log")"
	vlist "$TOOLUNIT" "$TMP/tool.json" --config "$(basename "$(cfg_of "$TOOLUNIT")")" || bad 2 "vitest list failed in $TOOLUNIT: $(grep -m1 -E 'Error' "$TMP/tool.json.log")"
	node -e '
		const fs = require("fs");
		const [b, l, t] = process.argv.slice(1).map((p) => { try { return JSON.parse(fs.readFileSync(p, "utf8")); } catch { return null; } });
		if (!b || !l || !t) { console.log("BAD a list is missing"); process.exit(0); }
		const perLeaf = (n) => /L17: a change in one leaf unit executes only what reads it > @bt\/[\w-]+$/.test(n);
		// laws.test.ts titles a test per LAWS.md row with its Enforced-by path and Step, which AC 5 rewords:
		// the unit a path or task names is folded to one token, so only that rewording is forgiven.
		const norm = (n) => n.replace(/scripts\/(backlog-vault|laws)\//g, "scripts/<unit>/").replace(/@bt\/(scripts|backlog-vault|laws)\b/g, "@bt/<unit>");
		const count = (xs) => { const m = new Map(); for (const x of xs) if (!perLeaf(x.name)) { const k = norm(x.name); m.set(k, (m.get(k) ?? 0) + 1); } return m; };
		const B = count(b), L = count(l), T = count(t);
		for (const [n, c] of B) { const got = (L.get(n) ?? 0) + (T.get(n) ?? 0); if (got !== c) console.log(`BAD base test listed ${c}x, now ${got}x: ${n.slice(0, 160)}`); }
		for (const n of new Set([...L.keys(), ...T.keys()])) if (!B.has(n) && !n.includes("S225")) console.log(`BAD a new test name not titled S225: ${n.slice(0, 160)}`);
		for (const n of L.keys()) if (T.has(n)) console.log(`BAD in both groups: ${n.slice(0, 160)}`);
		if (!l.some((x) => perLeaf(x.name))) console.log("BAD the L17 test lists no leaf unit");
		console.log(`OK base ${b.length} law ${l.length} tool ${t.length}`);
	' "$TMP/base.json" "$TMP/law.json" "$TMP/tool.json" >"$TMP/c2.out"
	while IFS= read -r line; do case "$line" in BAD\ *) bad 2 "${line#BAD }" ;; OK\ *) echo "note: ${line#OK }" ;; esac; done <"$TMP/c2.out"
fi
# No test modifier added. Tightened under rule 7 before shipping (S225's pre-PR review): the story's own diff
# missed an untracked test file and the skipIf/runIf/fails forms, so the diff check takes every form, and
# each form's count over every test file, at the base and on disk now (untracked included), may not grow.
TESTRE='\.test\.[cm]?[jt]sx?$'
MODRE='\b(it|test|describe|suite|bench)(\.[A-Za-z]+)*\.(skip|todo|only|fails|skipIf|runIf)\b'
grep -E '^\+[^+]' <(awk '/^diff --git/{t=($0 ~ /\.test\.[cm]?[jt]sx? /)} t' "$TMP/diff") | grep -E "$MODRE" | head -3 | while IFS= read -r l; do bad 2 "an added test modifier: ${l:0:160}"; done
# mods <dir> <ls-files options…>: each modifier form and its count over the test files git lists in <dir>.
mods() { local d="$1"; shift; (cd "$d" && git -c core.quotePath=false ls-files -z "$@" | grep -zE "$TESTRE" | xargs -0r grep -ohE "$MODRE" | sed -E 's/.*\.//' | sort | uniq -c | awk '{print $2"\t"$1}'); }
if [ -d "$WT" ]; then
	mods "$WT" >"$TMP/mods.base"
	mods "$ROOT" -co --exclude-standard >"$TMP/mods.tip"
	awk -F'\t' 'NR==FNR{b[$1]=$2; next} $2 > b[$1]+0 {print $1 "\t" b[$1]+0 "\t" $2}' "$TMP/mods.base" "$TMP/mods.tip" |
		while IFS=$'\t' read -r form was now; do bad 2 "test files hold .$form $now time(s), $was at the base"; done
fi

# turbo.json as data (full-line comments dropped).
node -e 'console.log(JSON.stringify(JSON.parse(require("fs").readFileSync("turbo.json","utf8").replace(/^\s*\/\/.*$/gm,""))))' >"$TMP/turbo.json" 2>/dev/null || echo '{}' >"$TMP/turbo.json"
inputs_of() { node -e 'const t=require(process.argv[1]);const x=t.tasks?.[process.argv[2]]??t.tasks?.[process.argv[3]]??{};for(const i of x.inputs??[])console.log(i)' "$TMP/turbo.json" "$1" "${2:-}"; }

# --- Check 3: AC 3: each group declares only what it reads ---
if [ -n "$LAWNAME" ]; then
	inputs_of "$LAWTASK" >"$TMP/law.inputs"
	grep -qx '\$TURBO_DEFAULT\$' "$TMP/law.inputs" || bad 3 "$LAWTASK declares no inputs of its own unit"
	# The ADR-030 section's sentences, for the "which test and why" check.
	awk '/^### ADR-030 /{f=1;print;next} f&&/^### ADR-0/{f=0} f' "$ADR" | tr '\n' ' ' | sed 's/\. /.\n/g; s/; /;\n/g' >"$TMP/adr.sentences"
	for wide in docs changelog.d releases functions/src; do
		grep -qx "\$TURBO_ROOT\$/$wide/\*\*" "$TMP/law.inputs" || continue
		grep -F "\`$wide/**\`" "$TMP/adr.sentences" | grep -E '[A-Za-z0-9_-]+\.test\.ts' | grep -qF -e "$LAWNAME" -e "$LAWUNIT" ||
			bad 3 "$LAWTASK declares $wide/** but no ADR-030 sentence names it with the law test that reads it and the law-test unit"
	done
	# AC 3's isolated-copy check (S168 AC 4's, as its grader runs it): each group's test, in a copy holding
	# only its unit, its test and lint tasks' declared outside inputs, the toolchain files,
	# pnpm-workspace.yaml and each workspace dependency's unit, with the installed modules linked.
	GLOBJS='const glob=(p)=>new RegExp("^"+p.replace(/[.+^${}()|[\]\\]/g,"\\$&").replace(/\*\*/g,"\u0000").replace(/\*/g,"[^/]*").replace(/\u0000/g,".*")+"$");'
	iso() {
		local u="$1" I="$TMP/iso-${1//\//-}"
		mkdir -p "$I"
		node -e "$GLOBJS"'
const fs=require("fs"),cp=require("child_process");const [R,u,tsv]=process.argv.slice(1);
const t=JSON.parse(fs.readFileSync(R+"/turbo.json","utf8").replace(/^\s*\/\/.*$/gm,""));
const files=cp.execSync("git -c core.quotePath=false ls-files -co --exclude-standard",{cwd:R,encoding:"utf8"}).split("\n").filter(Boolean);
const dirOf=Object.fromEntries(fs.readFileSync(tsv,"utf8").split("\n").filter(Boolean).map((l)=>l.split("\t")));
const pkg=JSON.parse(fs.readFileSync(R+"/"+u+"/package.json","utf8"));
const keep=new Set([...(t.globalDependencies??[]),"pnpm-workspace.yaml"]);
const under=(d)=>files.filter((f)=>f.startsWith(d+"/"));
for(const f of under(u))keep.add(f);
for(const name of ["test","lint"])for(const i of (t.tasks[pkg.name+"#"+name]??t.tasks[name]??{}).inputs??[])
 if(i.startsWith("$TURBO_ROOT$/"))for(const f of files.filter((x)=>glob(i.slice(13)).test(x)))keep.add(f);
const deps=[pkg.name];
for(let k=0;k<deps.length;k++){const p=JSON.parse(fs.readFileSync(R+"/"+(dirOf[deps[k]]??u)+"/package.json","utf8"));
 for(const [n,v] of Object.entries({...p.dependencies,...p.devDependencies}))if(String(v).startsWith("workspace:")&&!deps.includes(n))deps.push(n);}
for(const n of deps.slice(1))for(const f of under(dirOf[n]))keep.add(f);
for(const f of keep)if(fs.existsSync(R+"/"+f))console.log(f);' "$ROOT" "$u" "$TMP/units.tsv" >"$I.list"
		tar -cf - -T "$I.list" 2>/dev/null | tar -xf - -C "$I"
		ln -s "$ROOT/node_modules" "$I/node_modules"
		# Each unit's own installed links where the copy holds that unit's directory, as S168's check copies them.
		while IFS=$'\t' read -r _ d; do [ -d "$I/$d" ] && [ -d "$ROOT/$d/node_modules" ] && cp -a "$ROOT/$d/node_modules" "$I/$d/"; done <"$TMP/units.tsv"
		(cd "$I" && git init -q -b stage && printf "/node_modules\n" >>.git/info/exclude && git add -A && git -c user.email=g@t -c user.name=g commit -qm iso --no-verify)
		(cd "$I/$u" && BT_VERIFY_BASE=stage pnpm run test >"$TMP/iso-${1//\//-}.log" 2>&1)
	}
	iso "$LAWUNIT" & LAWPID=$!
	iso "$TOOLUNIT" & TOOLPID=$!
	wait "$LAWPID" || bad 3 "$LAWTASK fails in a copy holding only its declared inputs: $(grep -m2 -E 'FAIL|ENOENT|Error' "$TMP/iso-${LAWUNIT//\//-}.log" | tr '\n' ' ' | head -c 300)"
	wait "$TOOLPID" || bad 3 "$TOOLTASK fails in a copy holding only its declared inputs: $(grep -m2 -E 'FAIL|ENOENT|Error' "$TMP/iso-${TOOLUNIT//\//-}.log" | tr '\n' ' ' | head -c 300)"
else
	bad 3 "no law-test unit to check"
fi

# run_titled <check> <unit> <title> <min>: the unit's tests titled <title> (at least <min>) run and pass.
run_titled() {
	local id="$1" u="$2" title="$3" min="$4" json="$TMP/t-${1}.json"
	[ -n "$u" ] && [ -d "$u" ] || { bad "$id" "no unit to run '$title' in"; return; }
	local cfg; cfg="$(basename "$(cfg_of "$u")")"
	(cd "$u" && "$VITEST" run --config "$cfg" -t "$title" --reporter=json --outputFile="$json" >"$json.log" 2>&1)
	node -e '
		let r; try { r = require(process.argv[1]); } catch { console.log("no report"); process.exit(1); }
		const hit = r.testResults.flatMap((t) => t.assertionResults).filter((a) => a.fullName.includes(process.argv[2]));
		const ok = hit.filter((a) => a.status === "passed").length;
		if (hit.length < Number(process.argv[3]) || ok !== hit.length) { console.log(`${ok} of ${hit.length} passed`); process.exit(1); }
	' "$json" "$title" "$min" >"$json.why" || bad "$id" "the tests titled '$title' in $u: $(cat "$json.why") (need ${min}+, all passing): $(grep -m2 -iE 'error|fail' "$json.log" | tr '\n' ' ' | head -c 300)"
}

# --- Check 4: AC 4: a product change runs no tool test ---
run_titled 4 "$LAWUNIT" "S225 AC 4" 1
f4="$(grep -rlF "S225 AC 4" "$LAWUNIT" --include='*.test.ts' 2>/dev/null | head -1)"
if [ -n "$f4" ]; then
	grep -qE 'dryRun|--dry=json' "$f4" || bad 4 "$f4 does not dry-run the graph"
	for p in 'web/src/' 'functions/src/services/' 'scripts/backlog-vault/'; do grep -qF "$p" "$f4" || bad 4 "$f4 does not change a file under $p"; done
fi

# --- Check 5: AC 5: the ADR and laws follow the ruling ---
# Rule 4 is its numbered line and the indented lines under it (an amendment sits there, as rule 1's note does).
awk '/^### ADR-030 /{f=1} f&&/^4\. \*\*/{r=1; print; next} r&&/^    /{print; next} r{exit}' "$ADR" | grep -qF "Yes, their own unit (Recommended)" || bad 5 "ADR-030 rule 4 does not carry the owner's words"
git show "$BASE:$LAWS" >"$TMP/laws.base"
node -e '
	const fs = require("fs");
	const [base, tip, law, tool, lawDir, toolDir] = process.argv.slice(1);
	const rows = (t) => new Map(t.split("\n").filter((l) => /^\| [LP]\d+ \|/.test(l)).map((l) => { const c = l.split(" | "); return [c[0].slice(2), { enf: c[c.length - 3], step: c[c.length - 2], line: l }]; }));
	const B = rows(fs.readFileSync(base, "utf8")), T = rows(fs.readFileSync(tip, "utf8"));
	for (const [id, r] of B)
	{
		if (!r.step.includes("@bt/scripts#test")) continue;
		const t = T.get(id);
		if (!t) { console.log(`BAD ${id} is gone`); continue; }
		const file = /`(scripts\/[^`]+\.test\.ts)`/.exec(t.enf)?.[1] ?? "";
		const want = file.startsWith(lawDir + "/") ? law : file.startsWith(toolDir + "/") ? tool : "";
		if (!want || !t.step.includes(`\`${want}\``)) console.log(`BAD ${id}: its test ${file || "(none)"} runs in ${want || "no unit"}, but its step is ${t.step}`);
	}
	for (const id of ["L16", "L17"]) if (!T.get(id)?.line.includes("Yes, their own unit (Recommended)")) console.log(`BAD ${id} does not quote the ruling`);
	for (const [id, r] of T) if (r.line.includes("@bt/scripts")) console.log(`BAD ${id} still names @bt/scripts`);
' "$TMP/laws.base" "$LAWS" "$LAWTASK" "$TOOLTASK" "$LAWUNIT" "$TOOLUNIT" | while IFS= read -r l; do bad 5 "${l#BAD }"; done
LAWSTEST="$(find "${LAWUNIT:-/nonexistent}" -maxdepth 1 -name 'laws.test.ts' 2>/dev/null | head -1)"
if [ -z "$LAWSTEST" ]; then
	bad 5 "laws.test.ts is not in the law-test unit"
elif ! LAWCFG="$(basename "$(cfg_of "$LAWUNIT")")" || ! (cd "$LAWUNIT" && "$VITEST" run --config "$LAWCFG" laws.test.ts >"$TMP/laws.log" 2>&1); then
	bad 5 "laws.test.ts fails: $(grep -m3 -E 'FAIL|Error' "$TMP/laws.log" | tr '\n' ' ' | head -c 400)"
fi

# --- Check 6: AC 6: review-debt.test.ts is split ---
git show "$BASE:scripts/backlog-vault/review-debt.test.ts" >"$TMP/rd.base"
mapfile -t PARTS < <(find "${TOOLUNIT:-/nonexistent}" -maxdepth 1 -name 'review-debt*.test.ts' 2>/dev/null | sort)
[ "${#PARTS[@]}" -ge 2 ] || bad 6 "review-debt.test.ts is not split into several files in the tool unit (${#PARTS[@]} found)"
[ -f "${TOOLUNIT:-x}/review-debt.test.ts" ] && bad 6 "the original review-debt.test.ts still exists beside its parts"
if [ -f "$TMP/base.json" ] && [ -f "$TMP/law.json" ]; then
	node -e '
		const fs = require("fs");
		const [b, l, t] = process.argv.slice(1, 4).map((p) => JSON.parse(fs.readFileSync(p, "utf8")));
		const base = b.filter((x) => /\/review-debt\.test\.ts$/.test(x.file)).map((x) => x.name);
		const tip = new Set([...l, ...t].map((x) => x.name));
		const lost = base.filter((n) => !tip.has(n));
		if (base.length === 0) console.log("BAD the base lists no review-debt test");
		for (const n of lost.slice(0, 3)) console.log(`BAD lost: ${n.slice(0, 160)}`);
	' "$TMP/base.json" "$TMP/law.json" "$TMP/tool.json" | while IFS= read -r l; do bad 6 "${l#BAD }"; done
fi
base_expects="$(grep -o 'expect(' "$TMP/rd.base" | wc -l)"
# The parts plus a shared helper they call (a non-test review-debt*.ts beside them).
tip_expects="$(find "${TOOLUNIT:-/nonexistent}" -maxdepth 1 -name 'review-debt*.ts' 2>/dev/null | xargs -r cat | grep -o 'expect(' | wc -l)"
# The tests the split moved to the law-test unit: the expect( calls in each moved test's own body, from its
# `it("<title>"` line to the closing line at the same indentation. Tightened under rule 7 before shipping
# (S225's pre-PR review): it counted every expect( in a file holding a moved test, so a part could lose
# as many as that file's other tests hold. A moved test whose body isn't found fails the check.
moved_expects=0
if [ -f "$TMP/law.json" ]; then
	node -e '
		const fs = require("fs"); const [b, l] = process.argv.slice(1).map((p) => JSON.parse(fs.readFileSync(p, "utf8")));
		const names = new Set(b.filter((x) => /\/review-debt\.test\.ts$/.test(x.file)).map((x) => x.name));
		let n = 0;
		for (const t of l.filter((x) => names.has(x.name)))
		{
			const title = t.name.split(" > ").pop();
			const lines = fs.readFileSync(t.file, "utf8").split("\n");
			const start = lines.findIndex((s) => /^\s*(it|test)\(/.test(s) && s.includes(`(${JSON.stringify(title)},`));
			const indent = start < 0 ? "" : /^\s*/.exec(lines[start])[0];
			const end = start < 0 ? -1 : lines.findIndex((s, i) => i > start && s.startsWith(indent) && /^\}(, [0-9_]+)?\);\s*$/.test(s.slice(indent.length)));
			if (end < 0) { console.log(`BAD no body found for the moved test: ${t.name.slice(0, 160)}`); continue; }
			n += lines.slice(start, end + 1).join("\n").split("expect(").length - 1;
		}
		console.log(`COUNT ${n}`);' "$TMP/base.json" "$TMP/law.json" >"$TMP/moved.out" 2>&1
	moved_expects="$(sed -n 's/^COUNT //p' "$TMP/moved.out")"
	grep '^BAD ' "$TMP/moved.out" | while IFS= read -r l; do bad 6 "${l#BAD }"; done
	[ -n "$moved_expects" ] || { bad 6 "could not count the moved tests' expect( calls: $(head -c 200 "$TMP/moved.out")"; moved_expects=0; }
fi
[ $((tip_expects + moved_expects)) -ge "$base_expects" ] || bad 6 "the parts hold $((tip_expects + moved_expects)) expect( calls, the original $base_expects"
max_timeout() { grep -ohE '([Tt]imeout|TIMEOUT)[^0-9\n]{0,6}[0-9][0-9_]*|, [0-9][0-9_]{3,}\)' "$@" 2>/dev/null | grep -oE '[0-9][0-9_]*$|[0-9][0-9_]*\)$' | tr -d '_)' | sort -n | tail -1; }
bt="$(max_timeout "$TMP/rd.base")"
# The parts and the helper they share (review-debt-fixture.ts holds TIMEOUT): tightened under rule 7 before
# shipping (S225's pre-PR review), since reading only the parts let the helper's timeout rise unseen.
mapfile -t RDFILES < <(find "${TOOLUNIT:-/nonexistent}" -maxdepth 1 -name 'review-debt*.ts' 2>/dev/null | sort)
tt="$([ "${#RDFILES[@]}" -gt 0 ] && max_timeout "${RDFILES[@]}")"
[ -n "$tt" ] && [ "$tt" -gt "${bt:-0}" ] && bad 6 "a part sets a timeout of $tt, above the original's $bt"
MEASURED="$(grep -E '^\*\*Measured:\*\*' "$TMP/text" | head -1)"
orig="$(grep -oE 'review-debt\.test\.ts[^0-9]{0,40}([0-9]+(\.[0-9]+)?) s' <<<"$MEASURED" | head -1 | grep -oE '[0-9]+(\.[0-9]+)? s$' | tr -d ' s')"
part="$(grep -oE 'longest part \([^)]+\)[^0-9]{0,40}([0-9]+(\.[0-9]+)?) s' <<<"$MEASURED" | head -1 | grep -oE '[0-9]+(\.[0-9]+)? s$' | tr -d ' s')"
if [ -z "$orig" ] || [ -z "$part" ]; then
	bad 6 "the Measured note does not give review-debt.test.ts's median and its longest part's ('longest part (<file>): … <n> s')"
elif ! node -e 'process.exit(Number(process.argv[2]) * 3 < Number(process.argv[1]) ? 0 : 1)' "$orig" "$part"; then
	bad 6 "the longest part's median ($part s) is not under a third of the original's ($orig s)"
fi

# --- Check 7: AC 7: the commit hook follows the split ---
run_titled 7 "$TOOLUNIT" "S225 AC 7" 3
f7="$(grep -rlF "S225 AC 7" "${TOOLUNIT:-/nonexistent}" --include='*.test.ts' 2>/dev/null | head -1)"
if [ -n "$f7" ]; then
	grep -qE '\.github/workflows/' "$f7" || bad 7 "$f7 stages no workflow"
	grep -qE 'scripts/backlog-vault/' "$f7" || bad 7 "$f7 stages no scripts/backlog-vault/ file"
	grep -qE '"(web|functions|packages)/' "$f7" || bad 7 "$f7 stages no product-only file"
fi

# --- Check 8: AC 8: measured ---
if [ -z "$MEASURED" ]; then
	bad 8 "no **Measured:** note in S225's text"
else
	num='[^0-9]{0,60}[0-9]+(\.[0-9]+)? s'
	grep -qE "@bt/scripts#test$num" <<<"$MEASURED" || bad 8 "the note gives no time for @bt/scripts#test before"
	for t in "$LAWTASK" "$TOOLTASK"; do grep -qE "$t$num" <<<"$MEASURED" || bad 8 "the note gives no time for $t"; done
	grep -qE "pnpm verify[^.]*web/src[^.]*before$num" <<<"$MEASURED" || bad 8 "the note gives no pnpm verify time for a web/src change before"
	grep -qE "pnpm verify[^.]*web/src[^.]*after$num" <<<"$MEASURED" || bad 8 "the note gives no pnpm verify time for a web/src change after"
fi

# --- Check 9: AC 9: the docs say how it runs ---
awk '/^## Testing/{f=1;print;next} f&&/^## /{f=0} f' CLAUDE.md >"$TMP/claude.testing"
for f in "$TMP/claude.testing" .claude/skills/verify/SKILL.md .github/workflows/ci.yml; do
	label="$f"; [ "$f" = "$TMP/claude.testing" ] && label="CLAUDE.md's Testing section"
	grep -qF "@bt/scripts" "$f" && bad 9 "$label still names @bt/scripts"
	[ -n "$LAWNAME" ] && ! grep -qF -e "$LAWNAME" -e "$LAWUNIT" "$f" && bad 9 "$label names neither $LAWNAME nor $LAWUNIT"
done
node -e '
	const YAML = require(require.resolve("yaml", { paths: [process.cwd() + "/node_modules"] }));
	const ci = YAML.parse(require("fs").readFileSync(".github/workflows/ci.yml", "utf8"));
	const runs = Object.values(ci.jobs ?? {}).flatMap((j) => (j.steps ?? []).map((s) => String(s.run ?? "")));
	process.exit(runs.some((r) => r.includes(`--filter ${process.argv[1]} test`)) ? 0 : 1);
' "$LAWNAME" || bad 9 "no ci.yml step runs pnpm --filter $LAWNAME test"

# --- Check 10: AC 10: comments are true ---
for t in "$LAWTASK" "$TOOLTASK"; do
	[ -n "${t%#test}" ] || continue
	awk -v k="\"$t\": {" 'index($0, k) {print prev; exit} /^[ \t]*\/\//{prev = prev " " $0; next} {prev = ""}' turbo.json >"$TMP/c10"
	grep -qE '[a-z]{4}' "$TMP/c10" || bad 10 "turbo.json has no comment above $t"
	grep -qiE 'read|declare' "$TMP/c10" || bad 10 "turbo.json's comment above $t does not say why it reads what it declares"
done
for u in "$LAWUNIT" "$TOOLUNIT"; do
	[ -n "$u" ] || continue
	c="$(cfg_of "$u")"
	[ -n "$c" ] || { bad 10 "$u has no vitest.config"; continue; }
	grep -qE '^\s*(//|\*|/\*\*)' "$c" || bad 10 "$c has no comment saying what the group holds"
done
grep -qiE 'law' "$(cfg_of "${LAWUNIT:-/nonexistent}" 2>/dev/null || echo /dev/null)" 2>/dev/null || bad 10 "the law unit's Vitest config does not say it holds the law tests"
awk '/PACKAGE_OWN_CONFIG/ && /=/ {print buf; exit} /^[ \t]*(\/\/|\/\*\*|\*)/ {buf = buf "\n" $0; next} {buf = ""}' scripts/backlog-vault/claims.ts >"$TMP/poc"
grep -q . "$TMP/poc" || bad 10 "no comment above PACKAGE_OWN_CONFIG"
grep -qF "not a workspace package" "$TMP/poc" && bad 10 "PACKAGE_OWN_CONFIG's comment still calls a unit 'not a workspace package'"
for w in "$LAWUNIT" "$TOOLUNIT" e2e barrier; do grep -qF "$w" "$TMP/poc" || bad 10 "PACKAGE_OWN_CONFIG's comment does not name ${w:-a unit}"; done

# --- Check 11: AC 11: fence and status ---
fence='^(turbo\.json|pnpm-workspace\.yaml|pnpm-lock\.yaml|package\.json|scripts/.+|\.github/workflows/.+|CLAUDE\.md|\.claude/skills/verify/.+|docs/v3/ARCHITECTURE\.md|docs/v3/LAWS\.md|docs/v3/backlog/.+|docs/v3/audit/.+|changelog\.d/.+)$'
while IFS= read -r f; do
	[ -z "$f" ] && continue
	grep -qE "$fence" <<<"$f" || bad 11 "outside the fence: $f"
done <"$TMP/changed"
[ "$(story_snapshot_status S225)" = "done" ] || bad 11 "S225's snapshot does not record Status done"

report "verify-S225"
exit $?
