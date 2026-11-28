#!/usr/bin/env bash
# Grader for story S254 — BT names itself on every request to MLB and Savant, and never gets around a refusal: one
# `BT_USER_AGENT` constant and one `withBtUserAgent` wrapper in functions/src/adapters/http/, built once by
# `HttpMlbStatsClient` and by each of the recorder's two fetches; a 401, 403 or 451 is answered as it is, logged once per
# host as `upstream-refused`; SAVANT-DATA's Terms of use writes the rule down; one live request per host proved MLB
# answers the new identity. A commit-time proof of this story (S84). Contract: frame note 00, "Verify-script contract"
# (docs/v3/backlog/frame/).
# No network (AC 5's live check is read from the story's own text, never repeated here). No writes outside /tmp. Does
# its own checking (never `pnpm verify`); runs only the story-scoped Vitest tests named below (tagged "S254 AC <n>").

set -uo pipefail
cd "$(dirname "$0")/.."

# shellcheck source=lib/checks.sh
source "$(dirname "$0")/lib/checks.sh"

check 1 "AC 1: one exported BT_USER_AGENT in functions/src/adapters/http/ holds 'BaseballTheater (+https://baseball.theater/about)' with a comment quoting the owner's 2026-11-28 words, beside one exported withBtUserAgent(fetchImpl); with comments stripped, the only \"User-Agent\"/\"user-agent\" string literal in functions/src's non-test files is the wrapper's, set to BT_USER_AGENT, and no other code names a second identity; tests 'S254 AC 1' pass"
check 2 "AC 2: HttpMlbStatsClient builds its fetch through withBtUserAgent once, in its constructor, from the given fetch or the runtime's; the recorder's two doFetch are built through it; the client's test is a per-method table, run with the default fetch stubbed and with a fetchImpl, guarded by the prototype's method list; tests 'S254 AC 2' pass (mlb.test.ts at least 4, recorder.test.ts at least 2); the Chadwick register, the Cloudflare purge and the identity provider adapters are unchanged"
check 3 "AC 3: a 401, 403 or 451 is answered as it is: withBtUserAgent logs event 'upstream-refused' with host, status and path, once per host per wrapper instance; tests 'S254 AC 3' pass (polite-fetch.test.ts at least 3, user-agent.test.ts at least 2, mlb.test.ts at least 1); no line S254 adds under functions/src/adapters/http/ or functions/src/services/ names a proxy"
check 4 "AC 4: docs/v3/SAVANT-DATA.md § Terms of use gains a dated paragraph naming BT_USER_AGENT's value and withBtUserAgent, ADR-002's cadence, changing nothing to get around a block, asking the owner on an upstream-refused line or a letter, quoting the owner's 2026-11-28 answer, and where the wrapper's instances are made"
check 5 "AC 5: the story's text has a **User-Agent check:** line, dated, naming every host BT reads (statsapi.mlb.com, www.mlb.com, fastball-gateway.mlb.com, data-graph.mlb.com, bdfed.stitch.mlbinfra.com, baseballsavant.mlb.com) with a 2xx or 3xx status and no 401, 403 or 451; the one-off script under functions/src/scripts/ sends through withBtUserAgent"
check 6 "AC 6: the comments on HttpMlbStatsClient's fetch, PoliteFetch's retry rule and the recorder say what is sent (BT_USER_AGENT) and why a refusal is not retried; pnpm comments:stale against the story's base lists no symbol in a file S254 changed, except those COMMENTS_STILL_TRUE names"
check 7 "AC 7: S254's Status is done: its snapshot records done"
check 8 "S254 changed no file outside its fence (plus creating scripts/verify-S254.sh and its own records), nothing else under scripts/ or test/"

# The commit S254's own changes start from: `git merge-base origin/stage HEAD` when this grader was written.
BASE=bd27b9733183354c3fe09336742f7f1d5d5cc276

# Symbols comments:stale may flag in a file S254 changed, each "<file>:<symbol> <why its comment still holds>".
COMMENTS_STILL_TRUE=()

UA_VALUE='BaseballTheater (+https://baseball.theater/about)'
HTTP=functions/src/adapters/http
MLB=$HTTP/mlb.ts
REC=functions/src/services/recorder.ts
POLITE=functions/src/services/polite-fetch.ts
DOC=docs/v3/SAVANT-DATA.md

TMP="$(mktemp -d /tmp/verify-S254.XXXXXX)"
trap 'rm -rf "$TMP"' EXIT

story_own_changed_files S254 "$BASE" . >"$TMP/changed"

# run_tagged <check> <tag> <min tests> [<file>:<min> ...] — runs every Node test file in functions/src naming <tag>,
# filtered to the tests carrying it, and wants at least <min> of them passing and none failing, and at least each
# <file>'s own <min> passing in that file (a path from the repository root).
run_tagged() {
	local id="$1" tag="$2" min="$3" files total spec file want got
	shift 3
	files="$(cd functions && grep -rlF --include='*.test.ts' -- "$tag" src 2>/dev/null | grep -v '\.workerd\.test\.ts$')"
	if [ -z "$files" ]; then
		bad "$id" "no functions test names '$tag'"
		return
	fi
	# shellcheck disable=SC2086
	if ! (cd functions && pnpm exec vitest run $files -t "$tag" --reporter=json --outputFile="$TMP/r.json" >"$TMP/r.log" 2>&1); then
		bad "$id" "functions '$tag' failed:"; tail -15 "$TMP/r.log" | sed 's/^/        /'
		return
	fi
	total="$(node -e 'const r = require(process.argv[1]); process.stdout.write(String(r.numFailedTests === 0 ? r.numPassedTests : -1000))' "$TMP/r.json")"
	node -e '
		const path = require("node:path");
		const r = require(process.argv[1]);
		for (const t of r.testResults) console.log(path.relative(process.argv[2], t.name), t.assertionResults.filter((a) => a.status === "passed").length);
	' "$TMP/r.json" "$PWD" >"$TMP/per-file"
	[ "$total" -ge "$min" ] || bad "$id" "'$tag' ran $total passing tests (want at least $min, none failing)"
	for spec in "$@"; do
		file="${spec%:*}"
		want="${spec##*:}"
		got="$(awk -v f="$file" '$1 == f { n += $2 } END { print n + 0 }' "$TMP/per-file")"
		[ "$got" -ge "$want" ] || bad "$id" "'$tag' ran $got passing tests in $file (want at least $want)"
	done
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

# strip_comments <file> — the file's code with every comment removed (TypeScript's own scanner, so a "//" inside a
# string, such as a URL, is kept).
strip_comments() {
	(cd functions && node -e '
		const ts = require("typescript");
		const text = require("node:fs").readFileSync(process.argv[1], "utf8");
		const scanner = ts.createScanner(ts.ScriptTarget.Latest, false, ts.LanguageVariant.Standard, text);
		let out = "";
		for (let kind = scanner.scan(); kind !== ts.SyntaxKind.EndOfFileToken; kind = scanner.scan())
		{
			if (kind === ts.SyntaxKind.SingleLineCommentTrivia || kind === ts.SyntaxKind.MultiLineCommentTrivia) continue;
			out += scanner.getTokenText();
		}
		process.stdout.write(out);
	' "../$1")
}

# --- Check 1: AC 1: one identity, set in one place ---
grep -rlE --include='*.ts' "^export const BT_USER_AGENT = \"BaseballTheater \(\+https://baseball\.theater/about\)\";" "$HTTP" 2>/dev/null | grep -v '\.test\.ts$' >"$TMP/ua-files"
UA_FILE="$(head -1 "$TMP/ua-files")"
if [ "$(wc -l <"$TMP/ua-files")" -ne 1 ] || [ -z "$UA_FILE" ]; then
	bad 1 "want exactly one non-test file in $HTTP exporting BT_USER_AGENT = \"$UA_VALUE\" (found $(wc -l <"$TMP/ua-files"))"
else
	c="$(doc_before "$UA_FILE" '^export const BT_USER_AGENT = ')"
	grep -qF 'I want to do all your suggestions except redrawing the fields' <<<"$c" || bad 1 "BT_USER_AGENT's comment does not quote the owner's 2026-11-28 words"
	grep -qE '^export function withBtUserAgent\(fetchImpl: typeof fetch\)' "$UA_FILE" || bad 1 "$UA_FILE exports no withBtUserAgent(fetchImpl: typeof fetch)"
fi
# Every non-test file under functions/src in one pass (one node, not one a file, to stay well under 60 s): per file, how
# many "User-Agent"/"user-agent" string literals its code holds, and whether it spells out an identity of its own.
find functions/src -name '*.ts' ! -name '*.test.ts' ! -name '*.d.ts' | sort | (cd functions && node -e '
	const ts = require("typescript");
	const fs = require("node:fs");
	for (const f of fs.readFileSync(0, "utf8").split("\n").filter(Boolean))
	{
		const text = fs.readFileSync("../" + f, "utf8");
		const scanner = ts.createScanner(ts.ScriptTarget.Latest, false, ts.LanguageVariant.Standard, text);
		let code = "";
		for (let kind = scanner.scan(); kind !== ts.SyntaxKind.EndOfFileToken; kind = scanner.scan())
		{
			if (kind === ts.SyntaxKind.SingleLineCommentTrivia || kind === ts.SyntaxKind.MultiLineCommentTrivia) continue;
			code += scanner.getTokenText();
		}
		const literals = (code.match(/["\x27](User-Agent|user-agent)["\x27]/g) ?? []).length;
		const identity = /BaseballTheater \(|Mozilla\//.test(code) ? 1 : 0;
		if (literals > 0 || identity > 0) console.log(f, literals, identity);
	}
') >"$TMP/ua-scan"
awk '$2 > 0 { print $1, $2 }' "$TMP/ua-scan" >"$TMP/ua-literals"
if [ "$(wc -l <"$TMP/ua-literals")" -ne 1 ] || [ "$(cut -d' ' -f1 "$TMP/ua-literals")" != "${UA_FILE:-none}" ] || [ "$(cut -d' ' -f2 "$TMP/ua-literals")" != "1" ]; then
	bad 1 "the User-Agent header name appears as a string literal outside the wrapper, or more than once: $(tr '\n' ';' <"$TMP/ua-literals")"
fi
[ -n "$UA_FILE" ] && { strip_comments "$UA_FILE" | grep -qE "\.set\(\"User-Agent\", BT_USER_AGENT\)" || bad 1 "the wrapper does not set User-Agent to BT_USER_AGENT"; }
# One identity: nowhere else does code spell out a product name for MLB (no list, rotation or second constant).
awk -v ua="${UA_FILE:-none}" '$3 > 0 && $1 != ua { print $1 }' "$TMP/ua-scan" >"$TMP/ua-others"
[ -s "$TMP/ua-others" ] && bad 1 "$(head -1 "$TMP/ua-others") names a User-Agent of its own"
run_tagged 1 "S254 AC 1" 3 "${UA_FILE%.ts}.test.ts:3"

# --- Check 2: AC 2: every MLB and Savant request carries it ---
[ "$(strip_comments "$MLB" | grep -cE 'withBtUserAgent\(')" = "1" ] || bad 2 "$MLB does not call withBtUserAgent exactly once"
ctor="$(awk '/^\tconstructor\(options: HttpMlbStatsClientOptions/,/^\t\}$/' "$MLB")"
grep -qE 'this\.fetchImpl = withBtUserAgent\(options\.fetchImpl \?\?' <<<"$ctor" || bad 2 "HttpMlbStatsClient's constructor does not build this.fetchImpl through withBtUserAgent from the given fetch or the runtime's"
strip_comments "$MLB" | grep -E '[^.]\bfetch\(' | grep -vE '\(input, init\) => fetch\(input, init\)' | grep -q . && bad 2 "$MLB calls the runtime fetch outside the constructor's default"
[ "$(strip_comments "$REC" | grep -cE 'const doFetch = withBtUserAgent\(options\.fetchImpl \?\?')" = "2" ] || bad 2 "the recorder's two doFetch are not both built through withBtUserAgent"
[ "$(strip_comments "$REC" | grep -cE 'const doFetch = ')" = "2" ] || bad 2 "the recorder no longer has exactly its two doFetch"
grep -qE 'Object\.getOwnPropertyNames\(HttpMlbStatsClient\.prototype\)' $HTTP/mlb.test.ts || bad 2 "mlb.test.ts has no guard listing HttpMlbStatsClient's prototype"
grep -qE 'stubGlobal\("fetch"' $HTTP/mlb.test.ts || bad 2 "mlb.test.ts does not run the table with the runtime fetch stubbed"
run_tagged 2 "S254 AC 2" 6 $HTTP/mlb.test.ts:4 functions/src/services/recorder.test.ts:2
for f in $HTTP/chadwick-register.ts functions/src/adapters/cloudflare/edge-cache-purger.ts; do
	grep -qxF "$f" "$TMP/changed" && bad 2 "S254 changed $f, a host that is not MLB's"
done
grep -E '^functions/src/adapters/logto/' "$TMP/changed" | grep -q . && bad 2 "S254 changed the identity provider's adapter"

# --- Check 3: AC 3: a refusal is never routed around ---
if [ -n "$UA_FILE" ]; then
	code="$(strip_comments "$UA_FILE")"
	grep -qF '"upstream-refused"' <<<"$code" || bad 3 "the wrapper logs no upstream-refused line"
	for s in 401 403 451; do grep -qE "\b$s\b" <<<"$code" || bad 3 "the wrapper does not treat $s as a refusal"; done
	grep -qE '\bhost\b' <<<"$code" && grep -qE '\bstatus\b' <<<"$code" && grep -qE '\bpath\b' <<<"$code" || bad 3 "the upstream-refused line does not carry host, status and path"
fi
run_tagged 3 "S254 AC 3" 6 functions/src/services/polite-fetch.test.ts:3 "${UA_FILE%.ts}.test.ts:2" $HTTP/mlb.test.ts:1
story_own_diff S254 "$BASE" -- functions/src/adapters/http functions/src/services | grep -E '^\+' | grep -v '^+++' | grep -qi 'proxy' && bad 3 "a line S254 adds under the HTTP adapter or the services names a proxy"

# --- Check 4: AC 4: the rule is written down ---
terms="$(awk '/^## Terms of use/{on=1; next} /^## /{on=0} on' "$DOC")"
para="$(grep -F "$UA_VALUE" <<<"$terms")"
if [ -z "$para" ]; then
	bad 4 "$DOC § Terms of use has no paragraph naming '$UA_VALUE'"
else
	grep -qF 'withBtUserAgent' <<<"$para" || bad 4 "the paragraph does not name withBtUserAgent"
	grep -qE '2026-11-28' <<<"$para" || bad 4 "the paragraph is not dated"
	grep -qF 'ADR-002' <<<"$para" || bad 4 "the paragraph does not name ADR-002's cadence"
	grep -qF 'I want to do all your suggestions except redrawing the fields' <<<"$para" || bad 4 "the paragraph does not quote the owner's 2026-11-28 answer"
	grep -qF 'upstream-refused' <<<"$para" || bad 4 "the paragraph does not say what to do on an upstream-refused line"
	grep -qiE 'ask(s)? the owner' <<<"$para" || bad 4 "the paragraph does not say the agent asks the owner"
	grep -qF 'HttpMlbStatsClient' <<<"$para" && grep -qiE 'recorder' <<<"$para" || bad 4 "the paragraph does not say where withBtUserAgent instances are made (each HttpMlbStatsClient, each recorder run)"
fi

# --- Check 5: AC 5: MLB answers the new identity ---
text="$(story_snapshot S254 2>/dev/null)"
[ -n "$text" ] || text="$(node scripts/backlog-vault/text-records.ts newest S254 2>/dev/null)"
line="$(grep -E '^\*\*User-Agent check:\*\*' <<<"$text" | head -1)"
if [ -z "$line" ]; then
	bad 5 "S254's text has no **User-Agent check:** line"
else
	grep -qE '20[0-9]{2}-[0-9]{2}-[0-9]{2}' <<<"$line" || bad 5 "the User-Agent check line is not dated"
	grep -qF 'withBtUserAgent' <<<"$line" || bad 5 "the User-Agent check line does not say the requests went through withBtUserAgent"
	for h in statsapi.mlb.com www.mlb.com fastball-gateway.mlb.com data-graph.mlb.com bdfed.stitch.mlbinfra.com baseballsavant.mlb.com; do
		seg="$(tr ';' '\n' <<<"$line" | grep -F "$h" | head -1)"
		[ -n "$seg" ] || { bad 5 "the User-Agent check line does not name $h"; continue; }
		grep -qE 'answered [23][0-9]{2}\b' <<<"$seg" || bad 5 "the User-Agent check line does not give $h a 2xx or 3xx status"
	done
	grep -qE 'answered (401|403|451)\b' <<<"$line" && bad 5 "a host answered a refusal: the story must stop and ask the owner"
fi
grep -lE 'withBtUserAgent\(' functions/src/scripts/*.ts 2>/dev/null | grep -q . || bad 5 "no script under functions/src/scripts/ sends through withBtUserAgent"

# --- Check 6: AC 6: comments are true ---
c="$(doc_before "$MLB" '^\tconstructor\(options: HttpMlbStatsClientOptions')$(doc_before "$MLB" '^\tprivate readonly fetchImpl: typeof fetch;')"
grep -qE 'BT_USER_AGENT|withBtUserAgent' <<<"$c" || bad 6 "HttpMlbStatsClient's fetch comment does not say it sends BT_USER_AGENT"
grep -qiE 'refus' <<<"$c" || bad 6 "HttpMlbStatsClient's fetch comment does not say why a refusal is not retried"
c="$(head -30 "$POLITE")"
grep -qE '401' <<<"$c" && grep -qE '403' <<<"$c" && grep -qE '451' <<<"$c" || bad 6 "PoliteFetch's retry rule comment does not name 401, 403 and 451"
grep -qiE 'refus' <<<"$c" || bad 6 "PoliteFetch's retry rule comment does not say why a refusal is not retried"
c="$(head -30 "$REC")"
grep -qE 'BT_USER_AGENT|withBtUserAgent' <<<"$c" || bad 6 "the recorder's header comment does not say it sends BT_USER_AGENT"
grep -qiE 'refus' <<<"$c" || bad 6 "the recorder's header comment does not say why a refusal is not retried"
node tools/comments-stale/comments-stale.js --base "$BASE" >"$TMP/stale.log" 2>&1 || bad 6 "pnpm comments:stale exited nonzero: $(tail -3 "$TMP/stale.log" | tr '\n' ' ')"
while IFS= read -r l; do
	f="${l%%: *}"
	rest="${l#*: }"
	sym="${rest%% —*}"
	grep -qxF "$f" "$TMP/changed" || continue
	ok=""
	for k in ${COMMENTS_STILL_TRUE[@]+"${COMMENTS_STILL_TRUE[@]}"}; do [ "${k%% *}" = "$f:$sym" ] && ok=1; done
	[ -n "$ok" ] || bad 6 "comments:stale flags $f: $sym (code changed, comment did not) and COMMENTS_STILL_TRUE does not name it"
done < <(grep -E ' — code changed, comment did not' "$TMP/stale.log")

# --- Check 7: AC 7: Status done ---
[ "$(story_snapshot_status S254)" = "done" ] || bad 7 "S254's snapshot does not record Status done"

# --- Check 8: fence ---
fence='^(functions/src/adapters/http/|functions/src/services/|functions/src/scripts/|functions/vitest\.config\.ts$|docs/v3/SAVANT-DATA\.md$|docs/v3/backlog/|docs/v3/audit/|changelog\.d/S254\.md$|scripts/verify-S254\.sh$)'
while IFS= read -r f; do
	[ -z "$f" ] && continue
	grep -qE "$fence" <<<"$f" || bad 8 "outside the fence: $f"
done <"$TMP/changed"
own_added="$(story_own_diff S254 "$BASE" --name-status --diff-filter=A -- scripts/verify-S254.sh)"
[ -n "$own_added" ] || [ -n "$(git ls-files --others --exclude-standard -- scripts/verify-S254.sh)" ] || bad 8 "scripts/verify-S254.sh was not created by S254"
grep -E '^(scripts|test)/' "$TMP/changed" | grep -vxF 'scripts/verify-S254.sh' | grep -q . && bad 8 "S254 changed a file under scripts/ or test/: $(grep -E '^(scripts|test)/' "$TMP/changed" | grep -vxF 'scripts/verify-S254.sh' | head -1)"

report "verify-S254"
exit $?
