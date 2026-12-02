#!/usr/bin/env bash
# Grader for story S294 — the cut and the swap-over: the backlog's records leave the product tree for the private
# backlog repository (jakelauer/baseball-theater-backlog), with their history, and the product's hooks, laws, CI and
# rules stop reading them there. A commit-time proof of this story (S84). Contract: frame note 00, "Verify-script
# contract" (docs/v3/backlog/frame/). No network: the cut is checked against the local backlog checkout
# (BT_BACKLOG_DIR, or the main checkout's .backlog) and the product commit its migration/CUT names. No writes outside
# /tmp. Does its own checking (never `pnpm verify`); runs only the story's own Vitest files below.
# What runs against the network or takes longer than 60 seconds (the cut's own checks, the merge's push, the
# ruleset, a green backlog CI run, AC 10's before/after comparisons) is evidence in the completion entry's notes and
# the pull request description, not a check here.

set -uo pipefail
cd "$(dirname "$0")/.."

# shellcheck source=lib/checks.sh
source "$(dirname "$0")/lib/checks.sh"

check 1 "AC 1: S294's snapshot holds the five Owner answer lines (laws, ADR-030, public history, history, backlog CI) with the owner's choices"
check 2 "AC 2: the backlog checkout's migration/CUT names a product commit C; every fragment blob under C's docs/v3/audit/ is at the same path under the checkout's audit/, and its AUDIT.md hashes to FROZEN_AUDIT_SHA256; every frozen-ledger entry has an anchor; its review log is frame/00 review log.md and it holds no copy of frame note 00's rules; migration/commit-map and migration/anchors.tsv are there"
check 3 "AC 3: the backlog checkout's main keeps the owner's first commit (d6623ba0) as an ancestor, and its README.md says what it holds, that it is committed to directly and where its tools live"
check 4 "AC 4: the backlog checkout's .github/workflows/check.yml runs on push, workflow_dispatch and every 6 hours; checks out the public product sparsely at stage; installs @bt/backlog-vault...; runs cli.ts check, an append-only diff check and backlog:sync then check --live with GH_TOKEN and BT_GITHUB_REPO; .gitattributes unions runs/*/findings.md and runs/*/rules-pending.md"
check 5 "AC 5: no record path is left in the product tree (docs/v3/audit/, docs/v3/AUDIT.md, docs/v3/VAULT-MIGRATION-AUDIT.md, frame notes 01-06); frame note 00 keeps its rules and has no review log"
check 6 "AC 6: the checkout and merge hooks build only when a backlog checkout is found and name pnpm backlog:clone otherwise; the pre-commit hook and precommit.ts no longer check the frozen AUDIT.md; status S<N> done needs a landed entry in every layout and B<N> needs none; its 'S294 AC 6' tests pass"
check 7 "AC 7: law L20 forbids records in the product tree (scripts/laws/records-out.test.ts, red on a fixture holding one); LAWS.md has its row, L8, L9 and L13 run in backlog CI quoting the owner and L13 reads 'concurrent direct commits rebase cleanly; fragments are append-only'; laws.test.ts accepts the backlog CI step kind; the four law tests that read the records changed; L20 and laws.test.ts pass"
check 8 "AC 8: ci.yml runs no backlog:check; turbo.json has no //#backlog:check; ADR-030's rules 3, 4, 7 and 11 are amended quoting 'Amend ADR-030 (Recommended)'; package.json keeps backlog:check"
check 9 "AC 9: the rule files say records live in the backlog repository (BT_BACKLOG_DIR, .backlog, frame/01 Current baseline.md, pnpm backlog:commit), that create and edit push then apply, that a story is done with a completion and a landed entry, that a cited product change merges first (Product commit), and that a red backlog CI stops new starts; no rule file names an in-tree record path but L20's own row; review-gate.sh has no open pull request scan"
check 10 "AC 11: CLAUDE.md names pnpm backlog:clone and BT_BACKLOG_DIR as each checkout's setup step"
check 11 "AC 12: the changed hooks, the backlog workflow and review-gate.sh say why, quoting the owner"
check 12 "AC 13: no file outside the fence, no shipped grader changed; S294's snapshot records done"

# The stage commit S294's product changes start from: C, the cut commit migration/CUT names (S294 review: the
# first BASE written here was no commit at all).
BASE=ebd28afe1db988f3a9eda5c8b63a1c42f186442d
OWNER_FIRST=d6623ba015a2af8d8fe8005605b9457d6ed27174

TMP="$(mktemp -d /tmp/verify-S294.XXXXXX)"
trap 'rm -rf "$TMP"' EXIT
VAULT=scripts/backlog-vault
FRAME00="docs/v3/backlog/frame/00 Baseball Theater v3 — Checkable backlog.md"

story_own_changed_files S294 "$BASE" . >"$TMP/changed"

# The backlog checkout, as every tool finds it (S293's resolver): BT_BACKLOG_DIR, then the main checkout's .backlog.
# shellcheck source=lib/backlog-dir.sh
source scripts/lib/backlog-dir.sh
backlog_resolve 2>/dev/null
BL=""
[ "${BT_BACKLOG_LAYOUT:-}" = separate ] && BL="$BT_BACKLOG_ROOT"

# --- The story's own tests, run once (the 60-second budget) ---
TESTS=("$VAULT/hooks-backlog.test.ts" "$VAULT/status-landed.test.ts" scripts/laws/records-out.test.ts scripts/laws/laws.test.ts)
run_unit() {
	local dir="$1" out="$2"
	shift 2
	(cd "$dir" && pnpm exec vitest run "$@" --reporter=json --outputFile="$out" >"$out.log" 2>&1) || echo "note: a test in $dir failed or did not run (see each check)"
}
vault=() laws=()
for t in "${TESTS[@]}"; do
	[ -f "$t" ] || continue
	case "$t" in
		"$VAULT"/*) vault+=("${t#"$VAULT"/}") ;;
		scripts/laws/*) laws+=("${t#scripts/laws/}") ;;
	esac
done
[ "${#vault[@]}" -gt 0 ] && run_unit "$VAULT" "$TMP/vault.json" "${vault[@]}"
[ "${#laws[@]}" -gt 0 ] && run_unit scripts/laws "$TMP/laws.json" "${laws[@]}"
for r in "$TMP/vault.json" "$TMP/laws.json"; do
	[ -f "$r" ] && node -e '
		const r = require(process.argv[1]);
		for (const a of r.testResults.flatMap((t) => t.assertionResults)) console.log(`${a.status}\t${a.fullName.replace(/\n/g, " ")}`);
	' "$r" >>"$TMP/results.tsv"
done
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

# --- Check 1: AC 1: the owner's answers are on the story ---
story_snapshot S294 >"$TMP/snap" 2>/dev/null || true
if [ -s "$TMP/snap" ]; then
	for line in "**Owner answer (laws):**|Approve all three (Recommended)" "**Owner answer (ADR-030):**|Amend ADR-030 (Recommended)" \
		"**Owner answer (public history):**|Yes, private from now on (Recommended)" "**Owner answer (history):**|Keep history (Recommended)" \
		"**Owner answer (backlog CI):**|Push, on demand, every 6h (Recommended)"; do
		label="${line%%|*}" words="${line#*|}"
		got="$(grep -F -- "$label" "$TMP/snap" || true)"
		[ -n "$got" ] && grep -qF -- "$words" <<<"$got" || bad 1 "S294's snapshot has no '$label' line quoting '$words'"
	done
else
	bad 1 "S294 has no snapshot (scripts/audit.sh story S294 writes it)"
fi

# --- Checks 2-4: the backlog checkout ---
if [ -z "$BL" ]; then
	for c in 2 3 4; do bad "$c" "no backlog checkout found (BT_BACKLOG_DIR or the main checkout's .backlog; pnpm backlog:clone)"; done
else
	BG="$BT_BACKLOG_GIT"
	# AC 2: the cut keeps every record byte for byte.
	C="$(grep -oE '^[0-9a-f]{40}' "$BL/migration/CUT" 2>/dev/null | head -1)"
	if [ -z "$C" ]; then
		bad 2 "$BL/migration/CUT names no product commit"
	elif ! git cat-file -e "$C^{commit}" 2>/dev/null; then
		bad 2 "migration/CUT's commit $C is not in this product checkout (git fetch origin stage)"
	else
		git ls-tree -r "$C" -- docs/v3/audit | awk -F'\t' '{ split($1, m, " "); sub(/^docs\/v3\//, "", $2); print m[3] "\t" $2 }' | sort >"$TMP/cut"
		git -C "$BG" ls-tree -r HEAD -- audit | awk -F'\t' '{ split($1, m, " "); print m[3] "\t" $2 }' | sort >"$TMP/now"
		[ -s "$TMP/cut" ] || bad 2 "C ($C) holds no docs/v3/audit/ fragments"
		missing="$(comm -23 "$TMP/cut" "$TMP/now" | head -5)"
		[ -z "$missing" ] || bad 2 "fragments at C missing or changed in the backlog checkout: $(tr '\n' ' ' <<<"$missing")"
	fi
	frozen="$(grep -oE 'FROZEN_AUDIT_SHA256 = "[0-9a-f]{64}"' "$VAULT/ledger.ts" | grep -oE '[0-9a-f]{64}')"
	[ -n "$frozen" ] && [ "$(sha256sum "$BL/AUDIT.md" 2>/dev/null | cut -d' ' -f1)" = "$frozen" ] || bad 2 "$BL/AUDIT.md does not hash to FROZEN_AUDIT_SHA256"
	[ -f "$BL/frame/00 review log.md" ] && grep -q '^\*\*Last review:\*\*' "$BL/frame/00 review log.md" || bad 2 "$BL/frame/00 review log.md missing or holds no **Last review:** line"
	compgen -G "$BL/frame/00 Baseball*" >/dev/null && bad 2 "the backlog checkout holds a copy of frame note 00's rules"
	# Every frozen-ledger entry resolves without asking git which commit added it (this repository's commits are not
	# product commits): each Captured stamp in AUDIT.md and VAULT-MIGRATION-AUDIT.md has a `<ledger>#<stamp>` anchor,
	# which shipping_commit reads for an entry naming no Shipped in commit (113 completion entries do not).
	for L in AUDIT.md VAULT-MIGRATION-AUDIT.md; do
		grep -oE '^\| Captured \(UTC\) \| `[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9:]+Z`' "$BL/$L" 2>/dev/null | grep -oE '[0-9]{4}-[0-9-]+T[0-9:]+Z' | sort -u | sed "s|^|$L#|" >"$TMP/stamps-$L"
		cut -f1 "$BL/migration/anchors.tsv" 2>/dev/null | grep -F "$L#" | sort -u >"$TMP/anchored-$L"
		unanchored="$(comm -23 "$TMP/stamps-$L" "$TMP/anchored-$L" | head -3)"
		[ -z "$unanchored" ] || bad 2 "frozen-ledger entries with no anchor in migration/anchors.tsv: $(tr '\n' ' ' <<<"$unanchored")"
	done
	for f in migration/commit-map migration/anchors.tsv VAULT-MIGRATION-AUDIT.md "frame/01 Current baseline.md"; do
		[ -s "$BL/$f" ] || bad 2 "$BL/$f missing or empty"
	done
	# AC 3: merged in, never force-pushed: the owner's first commit stays an ancestor.
	git -C "$BG" merge-base --is-ancestor "$OWNER_FIRST" HEAD 2>/dev/null || bad 3 "the owner's first commit ($OWNER_FIRST) is not an ancestor of the backlog checkout's HEAD"
	has_all 3 "$BL/README.md" "committed to directly" "jakelauer/baseball-theater" "pnpm backlog:commit" "the ledger" "frame/01 Current baseline.md" "review log"
	# The cut was taken from this story's own base: the commit its product changes start from.
	[ "$C" = "$BASE" ] || bad 2 "migration/CUT names $C, not this story's base $BASE"
	# AC 4: the backlog's own CI.
	W="$BL/.github/workflows/check.yml"
	has_all 4 "$W" "push:" "workflow_dispatch:" "schedule:" "cron: \"0 */6 * * *\"" "sparse-checkout" "ref: stage" \
		"pnpm install" "--filter @bt/backlog-vault..." "scripts/backlog-vault/cli.ts check" "--diff-filter=MDR" \
		"pnpm backlog:sync" "check --live" 'GH_TOKEN: ${{ github.token }}' "BT_GITHUB_REPO: jakelauer/baseball-theater" \
		"BT_BACKLOG_DIR" "Push, on demand, every 6h (Recommended)"
	grep -qE '^runs/\*/findings\.md merge=union' "$BL/.gitattributes" 2>/dev/null || bad 4 ".gitattributes does not union runs/*/findings.md"
	grep -qE '^runs/\*/rules-pending\.md merge=union' "$BL/.gitattributes" 2>/dev/null || bad 4 ".gitattributes does not union runs/*/rules-pending.md"
fi

# --- Check 5: AC 5: the records are gone from the product tree ---
for p in docs/v3/audit docs/v3/AUDIT.md docs/v3/VAULT-MIGRATION-AUDIT.md; do
	[ -e "$p" ] && bad 5 "$p is still in the product tree"
done
compgen -G "docs/v3/backlog/frame/0[1-6]*" >/dev/null && bad 5 "frame notes 01-06 are still in the product tree"
if [ -f "$FRAME00" ]; then
	grep -q '^### Verify-script contract' "$FRAME00" && grep -q '^### Story status' "$FRAME00" || bad 5 "frame note 00 lost its rules"
	grep -q '^\*\*Last review:\*\*' "$FRAME00" && bad 5 "frame note 00 still holds its review log (a **Last review:** line)"
	grep -q '^\*\*Next review due:\*\*' "$FRAME00" || bad 5 "frame note 00 lost its **Next review due:** rule"
else
	bad 5 "frame note 00 is gone; its rules stay in the product tree"
fi

# --- Check 6: AC 6: the backlog checkout is required ---
for h in .husky/post-checkout .husky/post-merge; do
	has_all 6 "$h" "backlog-dir.ts" "pnpm backlog:clone"
done
grep -qE 'AUDIT\.md|FROZEN_AUDIT' .husky/pre-commit && bad 6 ".husky/pre-commit still checks the frozen AUDIT.md"
grep -qE 'FROZEN_AUDIT|frozenAuditProblem' "$VAULT/precommit.ts" && bad 6 "precommit.ts still checks the frozen AUDIT.md"
for t in "S294 AC 6: post-checkout builds with a backlog checkout" "S294 AC 6: post-checkout names backlog:clone without one" \
	"S294 AC 6: post-merge builds with a backlog checkout" "S294 AC 6: post-merge names backlog:clone without one" \
	"S294 AC 6: status S<N> done refuses without a landed entry in today's layout" "S294 AC 6: status B<N> done still passes"; do
	want_passed 6 "$t"
done

# --- Check 7: AC 7: the laws move ---
[ -f scripts/laws/records-out.test.ts ] || bad 7 "scripts/laws/records-out.test.ts missing"
l20="$(grep -E '^\| L20 \|' docs/v3/LAWS.md || true)"
[ -n "$l20" ] && grep -qF "records-out.test.ts" <<<"$l20" || bad 7 "LAWS.md has no L20 row naming scripts/laws/records-out.test.ts"
for l in L8 L9 L13; do
	row="$(grep -E "^\| $l \|" docs/v3/LAWS.md || true)"
	grep -qF "backlog CI" <<<"$row" && grep -qF "Approve all three (Recommended)" <<<"$row" || bad 7 "LAWS.md's $l row does not run in backlog CI quoting 'Approve all three (Recommended)'"
done
l13="$(grep -E '^\| L13 \|' docs/v3/LAWS.md || true)"
grep -qF "concurrent direct commits rebase cleanly; fragments are append-only" <<<"$l13" || bad 7 "L13 does not read 'concurrent direct commits rebase cleanly; fragments are append-only'"
grep -qF "backlog CI" scripts/laws/laws.test.ts || bad 7 "laws.test.ts does not accept the backlog CI step kind"
for f in merge-safety check-at-commit product-tree worktree-for; do
	grep -qxF "scripts/laws/$f.test.ts" "$TMP/changed" || bad 7 "scripts/laws/$f.test.ts did not change"
done
for t in "L20: no record path in the product tree" "L20: a fixture tree holding a record fails" "backlog CI"; do want_passed 7 "$t"; done

# --- Check 8: AC 8: product CI stops checking records ---
grep -qE 'backlog:check' .github/workflows/ci.yml && bad 8 "ci.yml still runs backlog:check"
grep -qF '"//#backlog:check"' turbo.json && bad 8 "turbo.json still has //#backlog:check"
adr="$(awk '/^### ADR-030 /{f=1; print; next} f && /^### /{f=0} f' docs/v3/ARCHITECTURE.md)"
grep -qF "Amend ADR-030 (Recommended)" <<<"$adr" || bad 8 "ADR-030 does not quote 'Amend ADR-030 (Recommended)'"
# Rules 3, 7 and 11 each carry an amendment and rule 4 its correction: one per rule, read in rule order.
amended="$(grep -cF "**Amended 2026-12-02 (owner, S294):**" <<<"$adr" || true)"
[ "$amended" -ge 3 ] || bad 8 "ADR-030 has $amended S294 amendments; rules 3, 7 and 11 each need one"
grep -qF "**Corrected 2026-12-02 (S294" <<<"$adr" || bad 8 "ADR-030 rule 4 has no S294 correction"
grep -qF '"backlog:check": "node scripts/backlog-vault/cli.ts check"' package.json || bad 8 "package.json lost backlog:check"

# --- Check 9: AC 9: the rules say how it works now ---
has_all 9 CLAUDE.md "BT_BACKLOG_DIR" ".backlog" "frame/01 Current baseline.md" "pnpm backlog:commit" "Yes, both (Recommended)" \
	"landed" "Product commit" "commits/main/check-runs"
has_all 9 CLAUDE.md "no records-only pull request" "\`create\` and \`edit\` push" "\`scripts/audit.sh apply\` runs at once"
has_all 9 docs/v3/LOOP.md "pnpm backlog:commit" "landed" "Product commit" "records-only pull request"
has_all 9 .claude/skills/run-backlog/SKILL.md "commits/main/check-runs" "pnpm backlog:commit"
# No rule file names an in-tree record path; L20's own row in LAWS.md is the one exception.
rulefiles=(CLAUDE.md docs/v3/LOOP.md docs/v3/LAWS.md "$FRAME00")
while IFS= read -r f; do rulefiles+=("$f"); done < <(find .claude/skills .claude/agents -type f -name '*.md' 2>/dev/null)
for f in "${rulefiles[@]}"; do
	[ -f "$f" ] || continue
	hits="$(grep -nE 'docs/v3/audit/|docs/v3/AUDIT\.md|docs/v3/backlog/frame/0[1-6]' "$f" | grep -vE '^[0-9]+:\| L20 \|' || true)"
	[ -z "$hits" ] || bad 9 "$f names an in-tree record path: $(head -c 160 <<<"$hits")"
done
grep -qE "pulls\?state=open" scripts/review-gate.sh && bad 9 "review-gate.sh still scans open pull requests"

# --- Check 10: AC 11: each checkout's setup step ---
has_all 10 CLAUDE.md "pnpm backlog:clone" "BT_BACKLOG_DIR"

# --- Check 11: AC 12: comments are true ---
has_all 11 .husky/post-checkout "backlog checkout" "Rules stay, log moves (Recommended)"
has_all 11 .husky/post-merge "backlog checkout"
has_all 11 scripts/review-gate.sh "backlog repository" "direct commits"

# --- Check 12: AC 13: the fence ---
outside="$(grep -vE '^(docs/v3/audit/|docs/v3/AUDIT\.md$|docs/v3/VAULT-MIGRATION-AUDIT\.md$|docs/v3/backlog/|docs/v3/LAWS\.md$|docs/v3/LOOP\.md$|docs/v3/ARCHITECTURE\.md$|CLAUDE\.md$|\.claude/skills/|\.claude/agents/|\.github/workflows/ci\.yml$|\.husky/|scripts/|turbo\.json$|package\.json$|\.gitignore$|\.prettierignore$|changelog\.d/S294\.md$)' "$TMP/changed" | grep -v '^$' || true)"
[ -z "$outside" ] || bad 12 "files outside the fence: $(tr '\n' ' ' <<<"$outside")"
graders="$(grep -E '^scripts/verify-[A-Z][0-9]+\.sh$' "$TMP/changed" | grep -vxF scripts/verify-S294.sh || true)"
[ -z "$graders" ] || bad 12 "shipped graders changed: $(tr '\n' ' ' <<<"$graders")"
grep -qxF scripts/verify-S294.sh "$TMP/changed" || bad 12 "scripts/verify-S294.sh is not among S294's own files"
[ "$(story_snapshot_status S294)" = "done" ] || bad 12 "S294's snapshot does not record done (scripts/audit.sh story S294 writes it)"

report "verify-S294"
exit $?
