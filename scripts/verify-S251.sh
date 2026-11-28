#!/usr/bin/env bash
# Grader for story S251 — the video player loses its Download button (owner, 2026-11-28: "Let's ditch the download
# option. We already have the direct link"), with the service worker's download route and the domain check only it
# used; and the player cleanup folded in from S261: hls.js gets its own size budget (#500), an HLS-only clip gets one
# more try (#501), and clipClock's comment is true again (#600). A commit-time proof of this story (S84). Contract:
# frame note 00, "Verify-script contract" (docs/v3/backlog/frame/).
# No network. No writes outside /tmp (the web build goes to a temp dir, as verify-S110.sh's does). Does its own
# checking (never `pnpm verify`); runs only the story-scoped Vitest files named below.

set -uo pipefail
cd "$(dirname "$0")/.."

# shellcheck source=lib/checks.sh
source "$(dirname "$0")/lib/checks.sh"

check 1 "AC 1: PlayerActions draws no Download, has no useDownloadRoute and imports nothing from web/src/pwa/download.ts; tests 'S251 AC 1' in PlayerActions.test.tsx (a worker that would have answered S151's ping, no Download, Copy link / Direct link / Share kept) and the file's Direct link tests pass"
check 2 "AC 2: web/src/pwa/download.ts and its test are deleted; sw.ts registers no /download/clip route, answers no download ping, and its navigation denylist is only /^\\/api\\//; tests 'S251 AC 2' in pwa.test.ts pass (at least 3); no non-test file under web/src names S151's download identifiers outside comments"
check 3 "AC 3: isMlbClipMp4 and MLB_CLIP_HOSTS are gone: no file under packages/ or web/src/ defines or reads either"
check 4 "AC 4: PlayerActions' comment lists its tools without Download and gives the owner's words; sw.ts' header, VideoPlayer's doc comment and fileQuality's comment no longer list Download; pnpm comments:stale against the story's base lists no symbol in a file S251 changed, except those COMMENTS_STILL_TRUE names"
check 5 "AC 5: the Current baseline's PWA row (its '| PWA (ADR-023) |' line) names S251"
check 6 "AC 6: .size-limit.json keeps the entry chunk's entry first and unchanged and gains an hls.js entry after it: gzip, its path matching exactly one file of a fresh build (not index-*.js), its limit that file's gzipped size rounded up to the next 5 KB, its name saying it loads only when an HLS clip plays; size-limit.test.js asserts both limits with a stand-in hls.js chunk; size-limit on the fresh build and the tools unit's size-limit tests exit 0"
check 7 "AC 7: an HLS-only clip gets one more try: VideoPlayer calls recoverMediaError; tests 'S251 AC 7' in VideoPlayer.test.tsx (at least 4: a refused chunk then a good one plays on from the same time; a media error recovers once and a second gives up; both failing stays paused with no added text; a clip with an MP4 falls back with loadHls called once) pass"
check 8 "AC 8: clipClock stays exported and its comment names clipDuration, not the player's elapsed / total time (S70); the comment above VideoPlayer's hls.js effect describes the retry, not 'it stays paused'"
check 9 "AC 9: web/vitest.config.ts' coverage floors are not lowered"
check 10 "AC 10: S251's Status is done: its snapshot records done"
check 11 "S251 changed no file outside its fence (plus creating scripts/verify-S251.sh and its own records), nothing else under scripts/ or test/"

# The commit S251's own changes start from: `git merge-base origin/stage HEAD` when this grader was written.
BASE=475e477526ae526b143aa8662071339eaa0e6f69

# Symbols comments:stale may flag in a file S251 changed, each "<file>:<symbol> <why its comment still holds>".
COMMENTS_STILL_TRUE=(
)

TMP="$(mktemp -d /tmp/verify-S251.XXXXXX)"
trap 'rm -rf "$TMP"' EXIT
PA=web/src/components/videos/PlayerActions.tsx
PAT=web/src/components/videos/PlayerActions.test.tsx
VP=web/src/components/videos/VideoPlayer.tsx
VPT=web/src/components/videos/VideoPlayer.test.tsx
SW=web/src/pwa/sw.ts
PWAT=web/src/pwa/pwa.test.ts
VQ=packages/domain/src/video-quality.ts
HL=packages/domain/src/highlights.ts
SLT=tools/size-limit/size-limit.test.js
BL="docs/v3/backlog/frame/01 Current baseline.md"

story_own_changed_files S251 "$BASE" . >"$TMP/changed"

# run_tagged <check> <dir> <file> <tag> <min> — runs <file> in <dir> filtered to tests naming <tag>; wants at least
# <min> passing and none failing.
run_tagged() {
	local id="$1" dir="$2" file="$3" tag="$4" min="$5" got
	if [ ! -f "$dir/$file" ]; then
		bad "$id" "$dir/$file missing"
		return
	fi
	if ! (cd "$dir" && pnpm exec vitest run "$file" -t "$tag" --reporter=json --outputFile="$TMP/r.json" >"$TMP/r.log" 2>&1); then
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
	' "$1"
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

# --- Check 1: AC 1: no Download in the player ---
grep -qE 'useDownloadRoute' "$PA" && bad 1 "$PA still has useDownloadRoute"
grep -qE "from \"[./]*/pwa/download(\.js)?\"" "$PA" && bad 1 "$PA still imports from pwa/download"
code_only "$PA" | grep -qE 'IconDownload|>\s*Download\s*<|\bdownload\b' && bad 1 "$PA still draws a Download button"
run_tagged 1 web "src/components/videos/PlayerActions.test.tsx" "S251 AC 1" 1
run_tagged 1 web "src/components/videos/PlayerActions.test.tsx" "Direct link" 2

# --- Check 2: AC 2: the worker no longer saves clips ---
for f in web/src/pwa/download.ts web/src/pwa/download.test.ts; do
	[ -e "$f" ] && bad 2 "$f still exists"
done
grep -qE '/download/clip|download\.js' "$SW" && bad 2 "$SW still registers or imports the download route"
deny="$(grep -E '^const NAVIGATION_DENYLIST = ' "$SW" | head -1)"
[ "$(sed -E 's/.*NAVIGATION_DENYLIST = //' <<<"$deny" | tr -d ' ;')" = '[/^\/api\//]' ] || bad 2 "$SW's navigation denylist is not only /^\\/api\\//: ${deny:-missing}"
code_only "$SW" | grep -qE 'registerRoute\(\(' && bad 2 "$SW still registers a function-matched route"
run_tagged 2 web "src/pwa/pwa.test.ts" "S251 AC 2" 3
NAMES='DOWNLOAD_PATH|DOWNLOAD_PING|DOWNLOAD_READY|downloadHref|downloadResponse|answerDownloadPing|askDownloadRoute|DOWNLOAD_PING_TIMEOUT_MS|canStreamDownloads|contentDisposition|useDownloadRoute'
while IFS= read -r f; do
	case "$f" in *.test.ts | *.test.tsx) continue ;; esac
	code_only "$f" | grep -qE "\b($NAMES)\b" && bad 2 "$f still names $(code_only "$f" | grep -oE "\b($NAMES)\b" | head -1)"
done < <(git ls-files -co --exclude-standard -- 'web/src/*.ts' 'web/src/*.tsx' | sort -u)

# --- Check 3: AC 3: what only Download used is gone ---
hits="$(git ls-files -co --exclude-standard -- packages web/src | sort -u | while IFS= read -r f; do [ -f "$f" ] && grep -lE '\b(isMlbClipMp4|MLB_CLIP_HOSTS)\b' "$f"; done)"
[ -z "$hits" ] || bad 3 "isMlbClipMp4 or MLB_CLIP_HOSTS still named in: $(tr '\n' ' ' <<<"$hits")"

# --- Check 4: AC 4: comments are true ---
pa="$(doc_before "$PA" '^export function PlayerActions\(')"
[ -n "$pa" ] || bad 4 "PlayerActions has no comment"
grep -qE '\*\*Download\*\*|\(S151\) saves' <<<"$pa" && bad 4 "PlayerActions' comment still lists Download as a tool"
grep -qF "Let's ditch the download option" <<<"$pa" || bad 4 "PlayerActions' comment does not give the owner's words for removing Download"
head -30 "$SW" | grep -qE '/download/clip|download route' && bad 4 "$SW's header comment still lists the download route"
vp="$(doc_before "$VP" '^export function VideoPlayer\(')"
grep -qiE 'download \(S151\)|download,' <<<"$vp" && bad 4 "VideoPlayer's doc comment still lists download"
fq="$(doc_before "$VQ" '^export function fileQuality\(')"
grep -qE 'Download' <<<"$fq" && bad 4 "fileQuality's comment still lists Download"
node tools/comments-stale/comments-stale.js --base "$BASE" >"$TMP/stale.log" 2>&1 || bad 4 "pnpm comments:stale exited nonzero: $(tail -3 "$TMP/stale.log" | tr '\n' ' ')"
while IFS= read -r line; do
	f="${line%%: *}"
	rest="${line#*: }"
	sym="${rest%% —*}"
	grep -qxF "$f" "$TMP/changed" || continue
	ok=""
	for k in ${COMMENTS_STILL_TRUE[@]+"${COMMENTS_STILL_TRUE[@]}"}; do [ "${k%% *}" = "$f:$sym" ] && ok=1; done
	[ -n "$ok" ] || bad 4 "comments:stale flags $f: $sym (code changed, comment did not) and COMMENTS_STILL_TRUE does not name it"
done < <(grep -E ' — code changed, comment did not' "$TMP/stale.log")

# --- Check 5: AC 5: the baseline's PWA row ---
grep -E '^\| PWA \(ADR-023\) \|' "$BL" | grep -qE '\bS251\b' || bad 5 "the Current baseline's PWA row does not name S251"

# --- Check 6: AC 6: hls.js has its own budget ---
first_now="$(node -e 'process.stdout.write(JSON.stringify(require("./.size-limit.json")[0] ?? null))')"
first_base="$(git show "$BASE:.size-limit.json" | node -e 'let s = ""; process.stdin.on("data", (d) => s += d).on("end", () => process.stdout.write(JSON.stringify(JSON.parse(s)[0])))')"
[ "$first_now" = "$first_base" ] || bad 6 ".size-limit.json's first entry changed: $first_now (was $first_base)"
HPATH="$(node -e 'const c = require("./.size-limit.json"); process.stdout.write(c.length >= 2 ? String(c[1].path) : "")')"
HLIMIT="$(node -e 'const c = require("./.size-limit.json"); process.stdout.write(c.length >= 2 ? String(c[1].limit) : "")')"
if [ -z "$HPATH" ]; then
	bad 6 ".size-limit.json has no second entry"
else
	node -e 'const e = require("./.size-limit.json")[1]; process.exit(e.gzip === true ? 0 : 1)' || bad 6 "the hls.js entry is not measured gzipped"
	node -e 'const e = require("./.size-limit.json")[1]; process.exit(/hls\.js/i.test(e.name) && /HLS clip plays/i.test(e.name) ? 0 : 1)' || bad 6 "the hls.js entry's name does not say it measures hls.js, loaded only when an HLS clip plays"
	case "$HPATH" in web/dist/assets/*) ;; *) bad 6 "the hls.js entry's path $HPATH is not under web/dist/assets/" ;; esac
	if ! (cd web && pnpm exec vite build --outDir "$TMP/web/dist" --emptyOutDir >"$TMP/build.log" 2>&1); then
		bad 6 "vite build failed:"; tail -10 "$TMP/build.log" | sed 's/^/        /'
	else
		glob="${HPATH#web/dist/assets/}"
		mapfile -t matched < <(cd "$TMP/web/dist/assets" && for f in $glob; do [ -f "$f" ] && echo "$f"; done)
		if [ "${#matched[@]}" -ne 1 ]; then
			bad 6 "$HPATH matches ${#matched[@]} built files (want exactly 1): ${matched[*]}"
		elif [[ "${matched[0]}" == index-*.js ]]; then
			bad 6 "$HPATH matches the entry chunk ${matched[0]}"
		else
			SIZE="$(node -e 'const zlib = require("zlib"); process.stdout.write(String(zlib.gzipSync(require("fs").readFileSync(process.argv[1]), { level: 9 }).length))' "$TMP/web/dist/assets/${matched[0]}")"
			WANT="$(( (SIZE + 4999) / 5000 * 5 )) KB"
			echo "  hls.js chunk: ${matched[0]}, $SIZE bytes gzipped; limit wanted $WANT, committed $HLIMIT"
			[ "$HLIMIT" = "$WANT" ] || bad 6 "the hls.js entry's limit is '$HLIMIT'; the chunk is $SIZE bytes gzipped, so want '$WANT'"
		fi
		# size-limit on the fresh build, with the repo's own config and plugins (`pnpm size`'s command).
		ln -s "$PWD/node_modules" "$TMP/node_modules"
		cp package.json .size-limit.json "$TMP/"
		read -r -a sizecmd <<<"$(node -e 'process.stdout.write(require("./package.json").scripts.size)')"
		bin="$PWD/node_modules/.bin/${sizecmd[0]}"
		(cd "$TMP" && "$bin" "${sizecmd[@]:1}" >"$TMP/size.log" 2>&1) || { bad 6 "size-limit on the fresh build exited nonzero:"; tail -10 "$TMP/size.log" | sed 's/^/        /'; }
	fi
fi
grep -qF "\"$HLIMIT\"" "$SLT" 2>/dev/null && [ -n "$HLIMIT" ] || bad 6 "$SLT does not assert the hls.js entry's limit ${HLIMIT:-(none)}"
grep -qE 'hls\.light-' "$SLT" || bad 6 "$SLT adds no stand-in hls.js chunk"
if ! (cd tools && pnpm exec vitest run --config vitest.config.js size-limit >"$TMP/tools.log" 2>&1); then
	bad 6 "the tools unit's size-limit tests failed:"; tail -10 "$TMP/tools.log" | sed 's/^/        /'
fi

# --- Check 7: AC 7: one more try for an HLS-only clip ---
code_only "$VP" | grep -qE 'recoverMediaError\(\)' || bad 7 "$VP never calls recoverMediaError"
run_tagged 7 web "src/components/videos/VideoPlayer.test.tsx" "S251 AC 7" 4

# --- Check 8: AC 8: the comments are true ---
grep -qE '^export function clipClock\(' "$HL" || bad 8 "clipClock is no longer exported"
cc="$(doc_before "$HL" '^export function clipClock\(')"
grep -qE 'clipDuration' <<<"$cc" || bad 8 "clipClock's comment does not name clipDuration"
grep -qiE 'elapsed|S70' <<<"$cc" && bad 8 "clipClock's comment still names the player's elapsed / total time (S70)"
eff="$(awk '/^\t\/\/ hls\.js plays `libraryUrl`/,/^\tuseEffect\(\(\) =>$/' "$VP")"
[ -n "$eff" ] || bad 8 "the comment above VideoPlayer's hls.js effect is missing"
grep -qF 'it stays paused' <<<"$eff" && bad 8 "the comment above VideoPlayer's hls.js effect still says 'it stays paused'"
grep -qiE 'retr|once more|another try|one more' <<<"$eff" || bad 8 "the comment above VideoPlayer's hls.js effect does not describe the retry"

# --- Check 9: AC 9: coverage floors ---
floors() { grep -oE '^\s*(lines|functions|branches|statements): [0-9.]+' | tr -d '\t ' ; }
git show "$BASE:web/vitest.config.ts" | floors >"$TMP/f0"
floors <web/vitest.config.ts >"$TMP/f1"
while IFS=: read -r k v; do
	now="$(grep -E "^$k:" "$TMP/f1" | head -1 | cut -d: -f2)"
	[ -n "$now" ] && node -e 'process.exit(Number(process.argv[1]) >= Number(process.argv[2]) ? 0 : 1)' "$now" "$v" || bad 9 "web/vitest.config.ts lowered $k from $v to ${now:-nothing}"
done <"$TMP/f0"

# --- Check 10: AC 10: Status done ---
[ "$(story_snapshot_status S251)" = "done" ] || bad 10 "S251's snapshot does not record Status done"

# --- Check 11: fence ---
fence='^(packages/domain/|web/src/components/videos/|web/src/pwa/|web/vitest\.config\.ts$|\.size-limit\.json$|tools/size-limit/|docs/v3/backlog/|docs/v3/audit/|changelog\.d/S251\.md$|scripts/verify-S251\.sh$)'
while IFS= read -r f; do
	[ -z "$f" ] && continue
	grep -qE "$fence" <<<"$f" || bad 11 "outside the fence: $f"
done <"$TMP/changed"
own_added="$(story_own_diff S251 "$BASE" --name-status --diff-filter=A -- scripts/verify-S251.sh)"
[ -n "$own_added" ] || [ -n "$(git ls-files --others --exclude-standard -- scripts/verify-S251.sh)" ] || bad 11 "scripts/verify-S251.sh was not created by S251"
grep -E '^(scripts|test)/' "$TMP/changed" | grep -vxF 'scripts/verify-S251.sh' | grep -q . && bad 11 "S251 changed a file under scripts/ or test/: $(grep -E '^(scripts|test)/' "$TMP/changed" | grep -vxF 'scripts/verify-S251.sh' | head -1)"

report "verify-S251"
exit $?
