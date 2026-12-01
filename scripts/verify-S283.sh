#!/usr/bin/env bash
# Grader for story S283 — the Attributions page thanks MLB for the player photos in the Live room, in the owner's
# approved words (a new "## Photos" section after Video), and changes nothing else on the page. A commit-time proof of
# this story (S84). Contract: frame note 00, "Verify-script contract" (docs/v3/backlog/frame/).
# No network. No writes outside /tmp. Does its own checking (never `pnpm verify`); runs only the story-scoped Vitest
# block named below.

set -uo pipefail
cd "$(dirname "$0")/.."

# shellcheck source=lib/checks.sh
source "$(dirname "$0")/lib/checks.sh"

check 1 "AC 1: attributions.md equals S253's Approved (Attributions page) block with S283's Approved (photo credit) block inserted after the Video list item (- MLB Advanced Media (MLBAM)), a blank line on each side, byte for byte (at most one trailing newline trimmed); both markers and blocks present and non-empty; the story's own diff of the file removes no line"
check 2 "AC 2: LegalPage.test.tsx's 'the Attributions page (S253 AC 4)' block expects the headings Video, Photos, Data in that order and the Photos list item's full text, its own diff changing no other assertion (the Chadwick item's index moves past the new item); the block passes"
check 3 "AC 3: the comments are true: LEGAL_TEXT's comment and LegalPage.test.tsx's header name the photos, LegalPage's names them if it lists what the page thanks; pnpm comments:stale against the story's base lists no symbol in a file S283 changed, except those COMMENTS_STILL_TRUE names"
check 4 "AC 4: S283's Status is done: its snapshot records done"
check 5 "S283 changed no file outside its fence (web/src/pages/, docs/v3/backlog/, docs/v3/audit/, changelog.d/S283.md, plus creating scripts/verify-S283.sh), nothing else under scripts/ or test/"

# The commit S283's own changes start from: `git merge-base origin/stage HEAD` when this grader was written.
BASE=8375ba7fd65c0ca9c6103874acad037512515c44

# Symbols comments:stale may flag in a file S283 changed, each "<file>:<symbol> <why its comment still holds>".
COMMENTS_STILL_TRUE=()

TMP="$(mktemp -d /tmp/verify-S283.XXXXXX)"
trap 'rm -rf "$TMP"' EXIT
AT=web/src/pages/legal/attributions.md
LT=web/src/pages/legal/legalText.ts
LP=web/src/pages/LegalPage.tsx
TEST=web/src/pages/LegalPage.test.tsx

PHOTO_ITEM="MLB, for the player photos in the Live room, which load straight from MLB's own image servers."

story_own_changed_files S283 "$BASE" . >"$TMP/changed"

# has <file> <fixed string> — true when <file> holds the string (no pipe, so no SIGPIPE under pipefail).
has() { grep -F -- "$2" "$1" >/dev/null 2>&1; }

# approved_block <ID> <marker> <out> — writes the first fenced block after <marker> in <ID>'s newest text record,
# the fence lines left out and one trailing newline trimmed; fails (message on stderr) when either is missing or empty.
approved_block() {
	local id="$1" marker="$2" out="$3"
	node scripts/backlog-vault/text-records.ts newest "$id" >"$TMP/$id.md" 2>"$TMP/$id.err" || { echo "no newest text record for $id" >&2; return 1; }
	node -e '
		const t = require("node:fs").readFileSync(process.argv[1], "utf8");
		const marker = process.argv[2];
		const at = t.indexOf(marker);
		if (at < 0) { console.error("no " + marker + " marker"); process.exit(1); }
		const lines = t.slice(at).split("\n");
		const open = lines.findIndex((l) => /^```/.test(l));
		if (open < 0) { console.error("no fenced block after " + marker); process.exit(1); }
		const close = lines.findIndex((l, i) => i > open && /^```\s*$/.test(l));
		if (close < 0) { console.error("the fenced block after " + marker + " is not closed"); process.exit(1); }
		const block = lines.slice(open + 1, close).join("\n");
		if (block.trim() === "") { console.error("the block after " + marker + " is empty"); process.exit(1); }
		process.stdout.write(block);
	' "$TMP/$id.md" "$marker" >"$out"
}

# doc_before <file> <regex> — the comment lines right above the first line matching <regex>.
doc_before() {
	node -e '
		const lines = require("node:fs").readFileSync(process.argv[1], "utf8").split("\n");
		const re = new RegExp(process.argv[2]);
		const at = lines.findIndex((l) => re.test(l));
		if (at < 0) process.exit(0);
		const out = [];
		for (let i = at - 1; i >= 0; i--)
		{
			const t = lines[i].trim();
			if (/^(\/\*\*|\*|\*\/|\/\/)/.test(t)) out.unshift(lines[i]);
			else break;
		}
		console.log(out.join("\n"));
	' "$1" "$2" 2>/dev/null
}

# --- Check 1: AC 1: the approved words, exactly where approved ---
ok1=1
approved_block S253 "**Approved (Attributions page):**" "$TMP/page.md" 2>"$TMP/page.err" || { bad 1 "S253: $(cat "$TMP/page.err")"; ok1=""; }
approved_block S283 "**Approved (photo credit):**" "$TMP/photo.md" 2>"$TMP/photo.err" || { bad 1 "S283: $(cat "$TMP/photo.err")"; ok1=""; }
if [ -n "$ok1" ]; then
	has "$TMP/photo.md" "$PHOTO_ITEM" || bad 1 "S283's approved block does not hold the photo credit's words"
	node -e '
		const fs = require("node:fs");
		const page = fs.readFileSync(process.argv[1], "utf8").split("\n");
		const photo = fs.readFileSync(process.argv[2], "utf8");
		const at = page.findIndex((l) => l.startsWith("- MLB Advanced Media (MLBAM)"));
		if (at < 0) { console.log("the S253 block has no Video list item"); process.exit(1); }
		const want = [...page.slice(0, at + 1), "", ...photo.split("\n"), ...page.slice(at + 1)].join("\n");
		let got;
		try { got = fs.readFileSync(process.argv[3], "utf8"); } catch { console.log(process.argv[3] + " is missing"); process.exit(1); }
		if (got.replace(/\n$/, "") !== want) { console.log(process.argv[3] + " differs from the expected file (the S253 block with the S283 block after the Video item)"); process.exit(1); }
	' "$TMP/page.md" "$TMP/photo.md" "$AT" >"$TMP/at.log" 2>&1 || bad 1 "$(cat "$TMP/at.log")"
fi
story_own_diff S283 "$BASE" -U0 -- "$AT" | grep -E '^-' | grep -vE '^--- ' >"$TMP/at.removed"
[ -s "$TMP/at.removed" ] && bad 1 "the story's own diff of $AT removes a line: $(head -1 "$TMP/at.removed")"

# --- Check 2: AC 2: the page shows it, and nothing else changes ---
node -e '
	const s = require("node:fs").readFileSync(process.argv[1], "utf8");
	const m = s.match(/describe\("the Attributions page \(S253 AC 4\)"[\s\S]*?\n\}\);\n/);
	if (!m) { console.log("no \"the Attributions page (S253 AC 4)\" block"); process.exit(1); }
	const b = m[0];
	if (!b.includes("expect(words(\"h2\")).toEqual([\"Video\", \"Photos\", \"Data\"]);")) { console.log("the block does not expect the headings Video, Photos, Data in that order"); process.exit(1); }
	if (!b.includes(JSON.stringify(process.argv[2]) + ",")) { console.log("the block does not expect the Photos list item'"'"'s full text"); process.exit(1); }
' "$TEST" "$PHOTO_ITEM" >"$TMP/t.log" 2>&1 || bad 2 "$TEST: $(cat "$TMP/t.log")"
# Its own diff may only: swap the h2 line, add the Photos item, move the Chadwick item's index, and touch comment lines.
story_own_diff S283 "$BASE" -U0 -- "$TEST" | grep -E '^[-+]' | grep -vE '^(\+\+\+|---) ' >"$TMP/t.diff"
while IFS= read -r l; do
	body="${l:1}"
	case "$body" in
		' *'* | '/**' | ' */') ;;
		$'\t\texpect(words("h2")).toEqual(["Video", "Data"]);') [ "${l:0:1}" = "-" ] || bad 2 "$TEST adds the old headings line" ;;
		$'\t\texpect(words("h2")).toEqual(["Video", "Photos", "Data"]);') [ "${l:0:1}" = "+" ] || bad 2 "$TEST removes the new headings line" ;;
		$'\t\t\t"'"$PHOTO_ITEM"'",') [ "${l:0:1}" = "+" ] || bad 2 "$TEST removes the Photos item" ;;
		$'\t\tconst chadwick = container.querySelectorAll("li")[3]!;') [ "${l:0:1}" = "-" ] || bad 2 "$TEST adds the old Chadwick index" ;;
		$'\t\tconst chadwick = container.querySelectorAll("li")[4]!;') [ "${l:0:1}" = "+" ] || bad 2 "$TEST removes the new Chadwick index" ;;
		*) bad 2 "the story's own diff of $TEST changes another line: $l" ;;
	esac
done <"$TMP/t.diff"
if (cd web && pnpm exec vitest run src/pages/LegalPage.test.tsx -t "the Attributions page" --coverage.enabled=false --reporter=json --outputFile="$TMP/r.json" >"$TMP/r.log" 2>&1); then
	got="$(node -e 'const r = require(process.argv[1]); process.stdout.write(String(r.numFailedTests === 0 ? r.numPassedTests : -1))' "$TMP/r.json")"
	[ "$got" -ge 1 ] || bad 2 "the Attributions page block ran $got passing tests (want at least 1, none failing)"
else
	bad 2 "the Attributions page block failed:"; tail -15 "$TMP/r.log" | sed 's/^/        /'
fi

# --- Check 3: AC 3: comments are true ---
lx="$(doc_before "$LT" '^export const LEGAL_TEXT = ')"
grep -iF 'photo' <<<"$lx" >/dev/null || bad 3 "LEGAL_TEXT's comment does not name the photos"
th="$(sed -n '1,/\*\//p' "$TEST")"
grep -iF 'photo' <<<"$th" >/dev/null || bad 3 "$TEST's header does not name the photos"
lp="$(doc_before "$LP" '^export function LegalPage\(')"
if grep -iE 'thanks|video and data|its video|its data' <<<"$lp" >/dev/null; then
	grep -iF 'photo' <<<"$lp" >/dev/null || bad 3 "LegalPage's comment lists what the Attributions page thanks but not the photos"
fi
node tools/comments-stale/comments-stale.js --base "$BASE" >"$TMP/stale.log" 2>&1 || bad 3 "pnpm comments:stale exited nonzero: $(tail -3 "$TMP/stale.log" | tr '\n' ' ')"
while IFS= read -r line; do
	f="${line%%: *}"
	rest="${line#*: }"
	sym="${rest%% —*}"
	grep -xF -- "$f" "$TMP/changed" >/dev/null || continue
	ok=""
	for k in ${COMMENTS_STILL_TRUE[@]+"${COMMENTS_STILL_TRUE[@]}"}; do [ "${k%% *}" = "$f:$sym" ] && ok=1; done
	[ -n "$ok" ] || bad 3 "comments:stale flags $f: $sym (code changed, comment did not) and COMMENTS_STILL_TRUE does not name it"
done < <(grep -E ' — code changed, comment did not' "$TMP/stale.log")

# --- Check 4: AC 4: Status done ---
[ "$(story_snapshot_status S283)" = "done" ] || bad 4 "S283's snapshot does not record Status done"

# --- Check 5: fence ---
fence='^(web/src/pages/|docs/v3/backlog/|docs/v3/audit/|changelog\.d/S283\.md$|scripts/verify-S283\.sh$)'
while IFS= read -r f; do
	[ -z "$f" ] && continue
	grep -E "$fence" <<<"$f" >/dev/null || bad 5 "outside the fence: $f"
done <"$TMP/changed"
own_added="$(story_own_diff S283 "$BASE" --name-status --diff-filter=A -- scripts/verify-S283.sh)"
[ -n "$own_added" ] || [ -n "$(git ls-files --others --exclude-standard -- scripts/verify-S283.sh)" ] || bad 5 "scripts/verify-S283.sh was not created by S283"
grep -E '^(scripts|test)/' "$TMP/changed" | grep -vxF 'scripts/verify-S283.sh' >"$TMP/scripts" || true
[ -s "$TMP/scripts" ] && bad 5 "S283 changed a file under scripts/ or test/: $(head -1 "$TMP/scripts")"

report "verify-S283"
exit $?
