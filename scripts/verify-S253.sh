#!/usr/bin/env bash
# Grader for story S253 — every page credits MLB (the footer's line and an Attributions page), the full player links a
# clip's MLB.com page where MLB has one (Direct and MLB.com), and the About page credits the Chadwick Bureau Register
# (S229, merged in). A commit-time proof of this story (S84). Contract: frame note 00, "Verify-script contract"
# (docs/v3/backlog/frame/).
# No network. No writes outside /tmp. Does its own checking (never `pnpm verify`); runs only the story-scoped Vitest
# files named below.

set -uo pipefail
cd "$(dirname "$0")/.."

# shellcheck source=lib/checks.sh
source "$(dirname "$0")/lib/checks.sh"

check 1 "AC 1: @bt/domain exports mlbVideoPageUrl, its comment naming https://www.mlb.com/video/conforto-clubs-cubs-200th-homer-in-close-win and the date it was read; MediaHighlight has optional mlbPageUrl: string | null; the content mapper sets it through mlbVideoPageUrl and Search's mapper sets null; game-823823.json carries the Conforto clip's URL and the six older game fixtures carry no mlbPageUrl; tests 'S253 AC 1' pass in the domain, the content mapper, the search mapper and the 823823 route"
check 2 "AC 2: the spec's MediaHighlight carries mlbPageUrl as an optional string-or-null; the committed spec is current (api:spec --check), web/src/api/generated/ equals a fresh codegen and names mlbPageUrl, and pnpm api:breaking exits 0"
check 3 "AC 3: the owner's words are pinned: S253's newest text record holds the Owner answer (footer), (clip credit) and (corner player) lines and the Approved (Attributions page) line, each quoting the owner, and the literal words they set"
check 4 "AC 4: SiteFooter shows 'Video is from MLBAM and data is sourced from MLB and others.' in its own span inside the copyright Text, then an Attributions link to /attributions (Anchor component={Link}, --bt-light); attributions.md equals the approved block of S253's newest text record byte for byte; legalText.ts imports ./attributions.md?raw and lists it in LEGAL_TEXT; routes.tsx routes /attributions to <LegalPage page=\"attributions\" />; tests 'S253 AC 4' pass in SiteFooter.test.tsx and LegalPage.test.tsx"
check 5 "AC 5: PlayerActions draws Direct (no 'Direct link') and MLB.com from mlbPageUrl, https:// only; VideoPlayer passes the clip's mlbPageUrl and its own diff removes no disclaimer line; no non-test file under web/src names mlb.com/video; no test under web/src names 'Direct link'; tests 'S253 AC 5' pass in PlayerActions.test.tsx, VideoPlayer.test.tsx and PlayerProvider.test.tsx"
check 6 "AC 6: S253's newest text record carries the Approved (S229's sentence) line with a quotation; about.md's 'Where the data comes from' section holds the approved sentence with the register's and the licence's links, and the story's own diff of about.md adds only that line and a blank one, removing nothing; parseLegalText reads [text](url) links; tests 'S253 AC 6' pass in LegalPage.test.tsx"
check 7 "AC 7: no design match: the story adds no design capture spec (e2e/design/S253.spec.ts) and no docs/v3/design-checks/S253/"
check 8 "AC 8: the comments are true: SiteFooter's names the credit line and Attributions; PlayerActions' names Direct and MLB.com and no 'Direct link'; parseLegalText's says links are read; LEGAL_TEXT's no longer says three pages and names Attributions; LegalPage's names Attributions; fileQuality's names Direct and not 'Direct link'; the disclaimer's comment is unchanged; pnpm comments:stale against the story's base lists no symbol in a file S253 changed, except those COMMENTS_STILL_TRUE names"
check 9 "AC 9: S253's Status is done: its snapshot records done"
check 10 "S253 changed no file outside its fence (plus creating scripts/verify-S253.sh and its own records), nothing else under scripts/ or test/"

# The commit S253's own changes start from: `git merge-base origin/stage HEAD` when this grader was written.
BASE=b1cbb5879465d8790f20b47747e7ba10daad94a1

# Symbols comments:stale may flag in a file S253 changed, each "<file>:<symbol> <why its comment still holds>".
COMMENTS_STILL_TRUE=(
	"web/src/routes.tsx:AppRoutes its comment says each page gets the layout's pairing and how chunks load, which the /attributions route (a LegalPage like /about) keeps true"
)

TMP="$(mktemp -d /tmp/verify-S253.XXXXXX)"
trap 'rm -rf "$TMP"' EXIT
PL=packages/domain/src/player-links.ts
TY=packages/domain/src/types.ts
VQ=packages/domain/src/video-quality.ts
CM=functions/src/mappers/content.ts
SM=functions/src/mappers/search.ts
SPEC=openapi/bt-api.v1.json
GEN=web/src/api/generated/bt-api.v1.ts
FT=web/src/layout/SiteFooter.tsx
LT=web/src/pages/legal/legalText.ts
LP=web/src/pages/LegalPage.tsx
AT=web/src/pages/legal/attributions.md
AB=web/src/pages/legal/about.md
RT=web/src/routes.tsx
PA=web/src/components/videos/PlayerActions.tsx
VP=web/src/components/videos/VideoPlayer.tsx

URL_CONFORTO="https://www.mlb.com/video/conforto-clubs-cubs-200th-homer-in-close-win"
FOOTER_SENTENCE="Video is from MLBAM and data is sourced from MLB and others."
DISCLAIMER_TEXT="This video is provided by MLBAM and MLB.com and has no affiliation with or connection to Baseball Theater."
S229_SENTENCE="Player ids that link to other stats sites come from the Chadwick Bureau Register, used under the Open Data Commons Attribution License."
REGISTER_URL="https://github.com/chadwickbureau/register"
LICENCE_URL="http://opendatacommons.org/licenses/by/1.0/"

story_own_changed_files S253 "$BASE" . >"$TMP/changed"
node scripts/backlog-vault/text-records.ts newest S253 >"$TMP/text.md" 2>"$TMP/text.err" || true

# has <file> <fixed string> — true when <file> holds the string (no pipe, so no SIGPIPE under pipefail).
has() { grep -F -- "$2" "$1" >/dev/null 2>&1; }

# run_tagged <check> <dir> <file> <tag> <min> — runs <file> in <dir> filtered to tests naming <tag>; wants at least
# <min> passing and none failing.
run_tagged() {
	local id="$1" dir="$2" file="$3" tag="$4" min="$5" got
	if [ ! -f "$dir/$file" ]; then
		bad "$id" "$dir/$file missing"
		return
	fi
	rm -f "$TMP/r.json"
	if ! (cd "$dir" && pnpm exec vitest run "$file" -t "$tag" --coverage.enabled=false --reporter=json --outputFile="$TMP/r.json" >"$TMP/r.log" 2>&1); then
		bad "$id" "$dir/$file '$tag' failed:"; tail -15 "$TMP/r.log" | sed 's/^/        /'
		return
	fi
	got="$(node -e 'const r = require(process.argv[1]); process.stdout.write(String(r.numFailedTests === 0 ? r.numPassedTests : -1))' "$TMP/r.json")"
	[ "$got" -ge "$min" ] || bad "$id" "$dir/$file ran $got passing '$tag' tests (want at least $min, none failing)"
}

# code_only <file> — the file with its comments removed (block comments, and line comments not inside a URL).
code_only() {
	node -e '
		const s = require("node:fs").readFileSync(process.argv[1], "utf8");
		process.stdout.write(s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1"));
	' "$1" 2>/dev/null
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

# --- Check 1: AC 1: a clip's MLB page, built once, checked first ---
code_only "$PL" >"$TMP/pl.code"
grep -E '^export function mlbVideoPageUrl\(' "$TMP/pl.code" >/dev/null || bad 1 "$PL does not export mlbVideoPageUrl (packages/domain/src/index.ts re-exports player-links.js)"
grep -E '^export \* from "\./player-links\.js";' packages/domain/src/index.ts >/dev/null || bad 1 "packages/domain/src/index.ts no longer re-exports player-links.js"
mv_doc="$(doc_before "$PL" '^export function mlbVideoPageUrl\(')"
grep -F -- "$URL_CONFORTO" <<<"$mv_doc" >/dev/null || bad 1 "mlbVideoPageUrl's comment does not name $URL_CONFORTO"
grep -E '20[0-9]{2}-[01][0-9]-[0-3][0-9]' <<<"$mv_doc" >/dev/null || bad 1 "mlbVideoPageUrl's comment gives no date the page was read"
grep -E '^\s*mlbPageUrl\?: string \| null;' "$TY" >/dev/null || bad 1 "MediaHighlight in $TY has no optional 'mlbPageUrl?: string | null;'"
code_only "$CM" >"$TMP/cm.code"
grep -E 'mlbPageUrl: mlbVideoPageUrl\(item\.slug\)' "$TMP/cm.code" >/dev/null || bad 1 "$CM does not set mlbPageUrl through mlbVideoPageUrl(item.slug)"
code_only "$SM" >"$TMP/sm.code"
grep -E 'mlbPageUrl: null' "$TMP/sm.code" >/dev/null || bad 1 "$SM does not set mlbPageUrl: null"
got_url="$(node -e '
	const g = require("./fixtures/game-823823.json");
	const h = (g.highlights ?? []).find((x) => x.id === "conforto-clubs-cubs-200th-homer-in-close-win");
	process.stdout.write(h ? String(h.mlbPageUrl) : "(no clip)");
' 2>&1)"
[ "$got_url" = "$URL_CONFORTO" ] || bad 1 "fixtures/game-823823.json's Conforto clip has mlbPageUrl $got_url (want $URL_CONFORTO)"
for g in 744834 745001 776836 776854 776897 777861; do
	has "fixtures/game-$g.json" '"mlbPageUrl"' && bad 1 "fixtures/game-$g.json carries mlbPageUrl (it has no raw content recording to map again)"
done
run_tagged 1 packages/domain "src/player-links.test.ts" "S253 AC 1" 6
run_tagged 1 functions "src/mappers/content.test.ts" "S253 AC 1" 1
run_tagged 1 functions "src/mappers/search.test.ts" "S253 AC 1" 1
run_tagged 1 functions "src/services/fixture-823823.test.ts" "S253 AC 1" 1

# --- Check 2: AC 2: served additively ---
node -e '
	const s = require("./'"$SPEC"'");
	const h = s.components?.schemas?.MediaHighlight;
	const p = h?.properties?.mlbPageUrl;
	const t = p && [].concat(p.type ?? []).sort().join(",");
	if (!p || t !== "null,string") { console.log("MediaHighlight.mlbPageUrl is " + JSON.stringify(p) + " (want type string or null)"); process.exit(1); }
	if ((h.required ?? []).includes("mlbPageUrl")) { console.log("MediaHighlight lists mlbPageUrl as required"); process.exit(1); }
' >"$TMP/spec.log" 2>&1 || bad 2 "$(cat "$TMP/spec.log")"
(pnpm -s api:spec --check >"$TMP/s.log" 2>&1) || { bad 2 "the committed spec is stale (pnpm api:spec --check):"; tail -5 "$TMP/s.log" | sed 's/^/        /'; }
if (cd web && node src/api/codegen.ts "$TMP/gen" >"$TMP/g.log" 2>&1); then
	cmp -s "$TMP/gen/$(basename "$GEN")" "$GEN" || bad 2 "$GEN differs from a fresh codegen (pnpm api:types)"
else
	bad 2 "codegen failed: $(tail -3 "$TMP/g.log" | tr '\n' ' ')"
fi
grep -E 'mlbPageUrl\?: string \| null' "$GEN" >/dev/null || bad 2 "$GEN does not name mlbPageUrl?: string | null"
(pnpm -s api:breaking >"$TMP/b.log" 2>&1) || { bad 2 "pnpm api:breaking failed:"; tail -5 "$TMP/b.log" | sed 's/^/        /'; }

# --- Check 3: AC 3: the words are the owner's ---
[ -s "$TMP/text.md" ] || bad 3 "no newest text record for S253: $(head -2 "$TMP/text.err" | tr '\n' ' ')"
# each marker line must quote the owner and hold its own answer's words (in that line, not elsewhere in the record)
while IFS='|' read -r marker phrase what; do
	line="$(grep -F -- "$marker" "$TMP/text.md" | head -1)"
	if [ -z "$line" ]; then
		bad 3 "S253's newest text record has no $marker line"
		continue
	fi
	grep -E '\*"[^"]+' <<<"$line" >/dev/null || bad 3 "$marker does not quote the owner"
	grep -F -- "$phrase" <<<"$line" >/dev/null || bad 3 "the $what words are not on its $marker line"
done <<'EOF_ANSWERS'
**Owner answer (footer):**|It should say video is from MLBAM and data is sourced from MLB and others, with a link to a page called Attributions.|footer answer's
**Owner answer (clip credit):**|Change Direct Link to just Direct, then add another link labeled MLB.com|clip credit answer's
**Owner answer (corner player):**|Leave it out (Recommended)|corner player answer's
**Approved (Attributions page):**|Approve these exact words|Attributions page's approval
EOF_ANSWERS

# --- Check 4: AC 4: the footer's line and the Attributions page ---
code_only "$FT" >"$TMP/ft.code"
has "$TMP/ft.code" "<span>$FOOTER_SENTENCE</span>" || bad 4 "$FT does not draw '<span>$FOOTER_SENTENCE</span>'"
node -e '
	const s = require("node:fs").readFileSync(process.argv[1], "utf8");
	const t = s.match(/<Text fz=\{12\} c="var\(--bt-muted\)"[^>]*>([\s\S]*?)<\/Text>/);
	if (!t) { console.log("the copyright Text (fz={12}, --bt-muted) is missing"); process.exit(1); }
	const body = t[1];
	const c = body.indexOf("Baseball Theater"), sp = body.indexOf("<span>" + process.argv[2] + "</span>");
	const a = body.search(/<Anchor component=\{Link\} to="\/attributions"[^>]*c="var\(--bt-light\)"[^>]*>\s*Attributions\s*<\/Anchor>/);
	if (sp < 0) { console.log("the sentence is not in its own span inside the copyright Text"); process.exit(1); }
	if (c < 0 || sp < c) { console.log("the sentence does not follow the copyright"); process.exit(1); }
	if (a < 0 || a < sp) { console.log("no Attributions Anchor (component={Link}, to=\"/attributions\", --bt-light) after the sentence in the same Text"); process.exit(1); }
' "$TMP/ft.code" "$FOOTER_SENTENCE" >"$TMP/ft.log" 2>&1 || bad 4 "$FT: $(cat "$TMP/ft.log")"
node -e '
	const t = require("node:fs").readFileSync(process.argv[1], "utf8");
	const marker = "**Approved (Attributions page):**";
	const at = t.indexOf(marker);
	if (at < 0) { console.error("no Approved (Attributions page) marker"); process.exit(1); }
	const line = t.slice(at, t.indexOf("\n", at) < 0 ? undefined : t.indexOf("\n", at));
	if (/not yet recorded/i.test(line)) { console.error("the Approved line still says not yet recorded"); process.exit(1); }
	const lines = t.slice(at).split("\n");
	const open = lines.findIndex((l) => /^```/.test(l));
	if (open < 0) { console.error("no fenced block after the marker"); process.exit(1); }
	const close = lines.findIndex((l, i) => i > open && /^```\s*$/.test(l));
	if (close < 0) { console.error("the fenced block is not closed"); process.exit(1); }
	let block = lines.slice(open + 1, close).join("\n") + "\n";
	block = block.replace(/\n$/, "");
	if (block.trim() === "") { console.error("the approved block is empty"); process.exit(1); }
	process.stdout.write(block);
' "$TMP/text.md" >"$TMP/approved.md" 2>"$TMP/approved.err" || bad 4 "the approved Attributions words: $(cat "$TMP/approved.err")"
if [ -s "$TMP/approved.md" ]; then
	if [ ! -f "$AT" ]; then
		bad 4 "$AT is missing"
	else
		node -e '
			const fs = require("node:fs");
			const want = fs.readFileSync(process.argv[1], "utf8");
			const got = fs.readFileSync(process.argv[2], "utf8").replace(/\n$/, "");
			process.exit(got === want ? 0 : 1);
		' "$TMP/approved.md" "$AT" || bad 4 "$AT differs from the approved block in S253's newest text record"
	fi
fi
code_only "$LT" >"$TMP/lt.code"
grep -E '^import attributions from "\./attributions\.md\?raw";' "$TMP/lt.code" >/dev/null || bad 4 "$LT does not import ./attributions.md?raw"
node -e '
	const s = require("node:fs").readFileSync(process.argv[1], "utf8");
	const m = s.match(/export const LEGAL_TEXT = \{([\s\S]*?)\}/);
	process.exit(m && /\battributions\b/.test(m[1]) ? 0 : 1);
' "$TMP/lt.code" || bad 4 "LEGAL_TEXT does not list attributions"
code_only "$RT" >"$TMP/rt.code"
has "$TMP/rt.code" '<Route path="/attributions" element={<LegalPage page="attributions" />} />' || bad 4 "$RT does not route /attributions to <LegalPage page=\"attributions\" />"
run_tagged 4 web "src/layout/SiteFooter.test.tsx" "S253 AC 4" 4
run_tagged 4 web "src/pages/LegalPage.test.tsx" "S253 AC 4" 1

# --- Check 5: AC 5: the full player's Direct and MLB.com actions ---
code_only "$PA" >"$TMP/pa.code"
has "$TMP/pa.code" 'Direct link' && bad 5 "$PA still draws 'Direct link'"
grep -E '^\s*Direct\s*$' "$TMP/pa.code" >/dev/null || bad 5 "$PA draws no 'Direct' label"
grep -E '^\s*MLB\.com\s*$' "$TMP/pa.code" >/dev/null || bad 5 "$PA draws no 'MLB.com' label"
grep -E 'const mlbPage = mlbPageUrl\?\.startsWith\("https://"\) \? mlbPageUrl : null;' "$TMP/pa.code" >/dev/null || bad 5 "$PA does not keep mlbPageUrl to https:// addresses (mlbPage)"
grep -E 'href=\{mlbPage\}' "$TMP/pa.code" >/dev/null || bad 5 "$PA's MLB.com action does not link mlbPage (the https:// mlbPageUrl)"
code_only "$VP" >"$TMP/vp.code"
grep -E 'mlbPageUrl=\{video\.mlbPageUrl' "$TMP/vp.code" >/dev/null || bad 5 "$VP does not pass the clip's mlbPageUrl to PlayerActions"
story_own_diff S253 "$BASE" -- "$VP" >"$TMP/vp.diff"
grep -E '^-[^-]' "$TMP/vp.diff" | grep -F -e 'DISCLAIMER' -e "$DISCLAIMER_TEXT" -e 'Disclaimer:' >"$TMP/vp.removed"
[ -s "$TMP/vp.removed" ] && bad 5 "the story's own diff of $VP removes a disclaimer line: $(head -1 "$TMP/vp.removed")"
has "$VP" "const DISCLAIMER = \"$DISCLAIMER_TEXT" || bad 5 "$VP's disclaimer text changed"
built="$(git ls-files -co --exclude-standard -- 'web/src/*.ts' 'web/src/*.tsx' | sort -u | grep -vE '\.test\.tsx?$' | while IFS= read -r f; do [ -f "$f" ] && grep -lF 'mlb.com/video' "$f"; done)"
[ -z "$built" ] || bad 5 "a non-test file under web/src names mlb.com/video: $(tr '\n' ' ' <<<"$built")"
old="$(git ls-files -co --exclude-standard -- 'web/src/*.test.ts' 'web/src/*.test.tsx' | sort -u | while IFS= read -r f; do [ -f "$f" ] && grep -lE '"Direct link"' "$f"; done)"
[ -z "$old" ] || bad 5 "a test under web/src still names \"Direct link\": $(tr '\n' ' ' <<<"$old")"
run_tagged 5 web "src/components/videos/PlayerActions.test.tsx" "S253 AC 5" 4
run_tagged 5 web "src/components/videos/VideoPlayer.test.tsx" "S253 AC 5" 2
run_tagged 5 web "src/components/videos/PlayerProvider.test.tsx" "S253 AC 5" 1

# --- Check 6: AC 6: the About page credits the register ---
line="$(grep -F -- "**Approved (S229's sentence, carried over verbatim):**" "$TMP/text.md" | head -1)"
if [ -z "$line" ]; then
	bad 6 "S253's newest text record has no Approved (S229's sentence) line"
else
	grep -F 'Approve as drafted (Recommended)' <<<"$line" >/dev/null || bad 6 "the Approved (S229's sentence) line does not quote the owner's approval"
	grep -F -- "$S229_SENTENCE" <<<"$line" >/dev/null || bad 6 "the Approved (S229's sentence) line does not hold the sentence"
fi
WANT_LINE="Player ids that link to other stats sites come from the [Chadwick Bureau Register]($REGISTER_URL), used under the [Open Data Commons Attribution License]($LICENCE_URL)."
node -e '
	const s = require("node:fs").readFileSync(process.argv[1], "utf8");
	const m = s.match(/\n## Where the data comes from\n([\s\S]*?)(\n## |$)/);
	if (!m) { console.log("no Where the data comes from section"); process.exit(1); }
	if (!m[1].split("\n").includes(process.argv[2])) { console.log("the section does not hold the sentence with its two links as its own line"); process.exit(1); }
	const plain = m[1].replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");
	if (!plain.includes(process.argv[3])) { console.log("the section does not read the approved sentence word for word"); process.exit(1); }
' "$AB" "$WANT_LINE" "$S229_SENTENCE" >"$TMP/ab.log" 2>&1 || bad 6 "$AB: $(cat "$TMP/ab.log")"
story_own_diff S253 "$BASE" -U0 -- "$AB" | grep -E '^[-+]' | grep -vE '^(\+\+\+|---) ' >"$TMP/ab.diff"
while IFS= read -r l; do
	case "$l" in
		"+$WANT_LINE" | "+") ;;
		*) bad 6 "the story's own diff of $AB changes more than the sentence: $l" ;;
	esac
done <"$TMP/ab.diff"
has "$TMP/ab.diff" "+$WANT_LINE" || bad 6 "the story's own diff of $AB does not add the sentence"
run_tagged 6 web "src/pages/LegalPage.test.tsx" "S253 AC 6" 6

# --- Check 7: AC 7: no design match ---
grep -E '^(e2e/design/S253\.spec\.ts|docs/v3/design-checks/S253/)' "$TMP/changed" >"$TMP/design"
[ -s "$TMP/design" ] && bad 7 "S253 adds design-match files: $(head -1 "$TMP/design")"

# --- Check 8: AC 8: the comments are true ---
ft="$(doc_before "$FT" '^export function SiteFooter\(')"
grep -F 'Attributions' <<<"$ft" >/dev/null || bad 8 "SiteFooter's comment does not name the Attributions link"
grep -F 'S253' <<<"$ft" >/dev/null || bad 8 "SiteFooter's comment does not name S253's credit line"
grep -F 'Nothing else: no age' <<<"$ft" >/dev/null && bad 8 "SiteFooter's comment still says the copyright line is the last and nothing else"
pa="$(doc_before "$PA" '^export function PlayerActions\(')"
grep -F 'Direct link' <<<"$pa" >/dev/null && bad 8 "PlayerActions' comment still names 'Direct link'"
grep -F '**Direct**' <<<"$pa" >/dev/null || bad 8 "PlayerActions' comment does not list **Direct**"
grep -F '**MLB.com**' <<<"$pa" >/dev/null || bad 8 "PlayerActions' comment does not list **MLB.com**"
grep -F 'Change Direct Link to just Direct' <<<"$pa" >/dev/null || bad 8 "PlayerActions' comment does not give the owner's words"
pl="$(doc_before "$LT" '^export function parseLegalText\(')"
grep -F 'no links' <<<"$pl" >/dev/null && bad 8 "parseLegalText's comment still says there are no links"
grep -F '[text](url)' <<<"$pl" >/dev/null || bad 8 "parseLegalText's comment does not describe the [text](url) link"
lx="$(doc_before "$LT" '^export const LEGAL_TEXT = ')"
grep -iF 'three pages' <<<"$lx" >/dev/null && bad 8 "LEGAL_TEXT's comment still says three pages"
grep -F 'Attributions' <<<"$lx" >/dev/null || bad 8 "LEGAL_TEXT's comment does not name the Attributions page"
lp="$(doc_before "$LP" '^export function LegalPage\(')"
grep -F 'Attributions' <<<"$lp" >/dev/null || bad 8 "LegalPage's comment does not name the Attributions page"
fq="$(doc_before "$VQ" '^export function fileQuality\(')"
grep -F 'Direct link' <<<"$fq" >/dev/null && bad 8 "fileQuality's comment still names the player's 'Direct link'"
grep -F 'Direct' <<<"$fq" >/dev/null || bad 8 "fileQuality's comment does not name the player's Direct"
[ "$(doc_before "$VP" '^const DISCLAIMER = ')" = "$(git show "$BASE:$VP" >"$TMP/vp.base" && doc_before "$TMP/vp.base" '^const DISCLAIMER = ')" ] || bad 8 "the disclaimer's comment changed"
node tools/comments-stale/comments-stale.js --base "$BASE" >"$TMP/stale.log" 2>&1 || bad 8 "pnpm comments:stale exited nonzero: $(tail -3 "$TMP/stale.log" | tr '\n' ' ')"
while IFS= read -r line; do
	f="${line%%: *}"
	rest="${line#*: }"
	sym="${rest%% —*}"
	grep -xF -- "$f" "$TMP/changed" >/dev/null || continue
	ok=""
	for k in ${COMMENTS_STILL_TRUE[@]+"${COMMENTS_STILL_TRUE[@]}"}; do [ "${k%% *}" = "$f:$sym" ] && ok=1; done
	[ -n "$ok" ] || bad 8 "comments:stale flags $f: $sym (code changed, comment did not) and COMMENTS_STILL_TRUE does not name it"
done < <(grep -E ' — code changed, comment did not' "$TMP/stale.log")

# --- Check 9: AC 9: Status done ---
[ "$(story_snapshot_status S253)" = "done" ] || bad 9 "S253's snapshot does not record Status done"

# --- Check 10: fence ---
fence='^(packages/domain/|packages/mlb-api/src/|functions/src/|functions/vitest\.config\.ts$|fixtures/|openapi/|web/src/|web/vitest\.config\.ts$|docs/v3/backlog/|docs/v3/audit/|changelog\.d/S253\.md$|scripts/verify-S253\.sh$)'
while IFS= read -r f; do
	[ -z "$f" ] && continue
	grep -E "$fence" <<<"$f" >/dev/null || bad 10 "outside the fence: $f"
done <"$TMP/changed"
own_added="$(story_own_diff S253 "$BASE" --name-status --diff-filter=A -- scripts/verify-S253.sh)"
[ -n "$own_added" ] || [ -n "$(git ls-files --others --exclude-standard -- scripts/verify-S253.sh)" ] || bad 10 "scripts/verify-S253.sh was not created by S253"
grep -E '^(scripts|test)/' "$TMP/changed" | grep -vxF 'scripts/verify-S253.sh' >"$TMP/scripts" || true
[ -s "$TMP/scripts" ] && bad 10 "S253 changed a file under scripts/ or test/: $(head -1 "$TMP/scripts")"

report "verify-S253"
exit $?
