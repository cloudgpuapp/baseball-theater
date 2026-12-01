#!/usr/bin/env bash
# Grader for story S282: a design story that amends two surfaces' ratified Savant designs (S263's game-shell A8
# and game-rooms A10) to the owner's 2026-12-01 answers. "Savant feeds": chose "Play whichever feed has it", so a
# pitch's clip opens on the broadcast whose clip BT's server found (Home when both were, Away when only Away's
# was) in a draft game-shell amendment (AC 1); "Savant names": chose "Start with visible words (Recommended)", so
# every Savant entry's accessible name starts with the words it shows, and the entry is Available when either
# broadcast's clip was found, in a draft game-rooms amendment (AC 2). Both edit shared Figma components, never
# frames, and prove their reach (AC 3); each is ratified in the owner's words (AC 4); FEATURES says what was
# ratified (AC 5). A design story writes no code. Frame names not given by the ACs are the grader's.
# The owner answered on 2026-12-01 (question dialog): ratification "Ratify A9 and A11 as drawn", pinned in check 6
# and found in FEATURES by check 7; AC 3 reworded ("Not only should it be reworded, but the expectation should never
# be a pixel-perfect match because that's essentially impossible for any design."), so check 5 proves the reach by
# S282's own before/after byte identity, rebuilding each page digest from its per-frame rows, not a sealed-PNG match.
# Contract: frame note 00, "Verify-script contract". No network. No writes outside /tmp. Does its own checking
# (never `pnpm verify`). Under `set -o pipefail` it never pipes into `grep -q` (a pipe closed early fails the
# pipeline at random): text is matched with here-strings or `>/dev/null`.

set -uo pipefail
cd "$(dirname "$0")/.."

# shellcheck source=lib/checks.sh
source "$(dirname "$0")/lib/checks.sh"

check 1 "AC 1: a game-shell amendment A<N>.md headed '(S282)', the next free number, quotes \"Play whichever feed has it\" and \"Start with visible words (Recommended)\", has **Overrides:** naming A8's **The broadcast** rule and quoting \"a clip opens on Home\", and A8's **Screen reader** rule; its ## Rules say which broadcast opens (Home when both clips were found, Away when only Away's was) and that the switch is otherwise unchanged, and name the Savant link and the failed state's link starting with their visible words (\"Baseball Savant\", \"Watch it on Baseball Savant\"); its ## Interpretation labels the agent's readings; it says it is a draft until ratified (checked while no Go-ahead)"
check 2 "AC 1: its ## Frames lists, each paired with its width and present, video-player-savant-away-only at mobile and medium and video-player-savant-away-only-home-failed at mobile, and every PNG it adds"
check 3 "AC 2: a game-rooms amendment A<N>.md headed '(S282)', the next free number, has **Overrides:** naming A10's **Screen reader** rule (quoting \"Play pitch 3's video from Baseball Savant\"), its **Available** and **Order** rules; its ## Rules name Available \"Watch this pitch: pitch 3, from Baseball Savant\" word for word, start Not yet's and Link out's names with \"Watch this pitch on Baseball Savant\", keep the play triangle and the arrow decorative, make the entry Available when either broadcast's clip was found, Not yet when either broadcast's answer is not-yet, else Link out; it quotes \"Show Link out (Recommended)\" for the undrawn loading, error and offline states; its ## Interpretation labels the agent's readings; it says it is a draft until ratified (checked while no Go-ahead)"
check 4 "AC 2: its ## Frames lists, each paired with its width and present, plays-savant-away-only at mobile, medium and desktop, and every PNG it adds"
check 5 "AC 3: each amendment names BT's Figma file and links its section's node; its ## Components names the shared components it edits (game-shell: video-player 448:4176; game-rooms: savant-video-entry 825:18441), says they are placed as instances, lists every frame outside its own that places them (game-rooms: the live-newpitch frames among them), proves the reach by exports before and after the edit that are byte-identical, listing each such frame's '<node id> <SHA-256>' line, every page digest rebuilt from those lines matching its page row before and after, compares each of its own frames with the sealed PNG it copies over the live frame's area, and says the live file is never evidence of what is ratified"
check 6 "AC 4: each amendment's ## Ratification has the line 'Go-ahead: \"Ratify A9 and A11 as drawn\"' (the owner's literal words, 2026-12-01), neither still calls itself a draft, and each ## Manifest hashes exactly its own PNGs"
check 7 "AC 5: FEATURES' Savant play/pitch video links row says a pitch whose home clip is missing plays the away one, quoting \"Play whichever feed has it\" (2026-12-01), names both amendments and quotes their Go-ahead words, dated"
check 8 "AC 6: S282's snapshot records Status done (story_snapshot_status)"
check 9 "no sealed file changed: game-shell's and game-rooms' RATIFIED.md and the PNGs they seal, the other amendments and the PNGs their manifests seal"
check 10 "S282 changed no file outside its fence (game-rooms and game-shell amendments, docs/v3/VISUAL-DESIGN.md, docs/v3/FEATURES.md, docs/v3/backlog/, docs/v3/audit/, changelog.d/, plus creating scripts/verify-S282.sh) and nothing else under scripts/ or test/"

GS="docs/v3/visual/game-shell"
GR="docs/v3/visual/game-rooms"
# The commit S282 started from (origin/stage when its grader was written).
BASE=6ab5f48d
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

# Lines of section "## <name>" in a file.
section() {
	awk -v h="## $2" '$0==h{f=1;next} /^## /{f=0} f' "$1"
}

# True when the text in $1 contains the fixed string $2 (no pipe into grep -q).
has() {
	grep -F -- "$2" >/dev/null <<<"$1"
}

# True when the text in $1 matches the extended regex $2.
hasre() {
	grep -E -- "$2" >/dev/null <<<"$1"
}

# PNGs in folder $1 that no amendment there but $2 seals in its manifest.
own_frames() {
	local dir="$1" mine="$2" f a other m
	for f in $(cd "$dir" && ls ./*.png 2>/dev/null | sed 's|^\./||'); do
		other=0
		for a in "$dir"/A[0-9]*.md; do
			[ "$a" = "$mine" ] && continue
			m=$(section "$a" Manifest)
			hasre "$m" "^[0-9a-f]{64}  $f\$" && other=1
		done
		[ "$other" = 0 ] && echo "$f"
	done
}

# The amendment in folder $1 headed "(S282)".
amendment() {
	grep -lE '^# A[0-9]+ .*\(S282\)$' "$1"/A[0-9]*.md 2>/dev/null | head -1
}

# Checks shared by both amendments: next free number, sections, draft wording ($1 file, $2 folder, $3 check id).
common() {
	local a="$1" dir="$2" c="$3" n i h
	n=$(basename "$a" .md)
	n=${n#A}
	git cat-file -e "$BASE:$a" 2>/dev/null && bad "$c" "$a existed before S282 (A<N> must be the next free number)"
	for ((i = 1; i < n; i++)); do
		[ -f "$dir/A$i.md" ] || bad "$c" "A$n is not the next free number: A$i.md is free"
	done
	for h in Frames Rules Interpretation Components "Open questions" Ratification Manifest; do
		grep -qx "## $h" "$a" || bad "$c" "$a has no ## $h"
	done
	hasre "$(section "$a" Interpretation)" '\*Agent:\*' || bad "$c" "## Interpretation labels no reading as the agent's (*Agent:*)"
	if ! hasre "$(cat "$a")" '^Go-ahead:[[:space:]]*".+"'; then
		hasre "$(head -5 "$a")" '[Tt]his amendment is a draft' || bad "$c" "$a is not ratified and its opening lines do not say 'This amendment is a draft'"
	fi
}

# A ## Frames row for <name>-<width>.png paired with <width>, and the file ($1 frames text, $2 folder, $3 name,
# $4 width, $5 check id).
need() {
	local f="$3-$4.png"
	hasre "$1" "^\| \`$f\` \| $4 \|" || bad "$5" "## Frames has no \`$f\` row paired with $4"
	[ -f "$2/$f" ] || bad "$5" "frame $2/$f is missing"
}

# Rebuild each page's digest from the per-frame rows of ## Components ($1 file, $2 its Components text): the first 16
# hex digits of the SHA-256 of the page's sorted lines "<node id> <SHA-256>", each followed by "|" (A8's form), must
# equal both digests on that page's row, and the page's frame count its row's count. A mistyped, missing or extra
# per-frame row changes the digest or the count.
page_digests() {
	local a="$1" cs="$2" pages=0 page n d1 d2 lines got count
	while IFS='|' read -r _ page n d1 d2 _; do
		page=$(sed -E 's/^ +| +$//g' <<<"$page")
		n=$(tr -d ' ' <<<"$n")
		d1=$(tr -d ' `' <<<"$d1")
		d2=$(tr -d ' `' <<<"$d2")
		pages=$((pages + 1))
		lines=$(grep -E '^\| `[0-9]+:[0-9]+` \| `[^`]+` \| [^|]+ \| `[0-9a-f]{64}` \|$' <<<"$cs" |
			awk -F'|' -v p="$page" '{g=$4; gsub(/^ +| +$/, "", g); if (g == p) {id=$2; h=$5; gsub(/[ `]/, "", id); gsub(/[ `]/, "", h); print id " " h}}' |
			LC_ALL=C sort)
		count=$(grep -c . <<<"$lines")
		got=$(printf '%s|' $(sed 's/ /\x1f/' <<<"$lines") | tr '\037' ' ' | shasum -a 256 | cut -c1-16)
		[ "$count" = "$n" ] || bad 5 "$a: page '$page' lists $n frames on its digest row but $count per-frame rows"
		[ "$got" = "$d1" ] && [ "$got" = "$d2" ] ||
			bad 5 "$a: page '$page' digest rebuilt from its per-frame rows is $got, not its row's $d1 / $d2"
	done < <(grep -E '^\| [^|`]+ \| [0-9]+ \| `[0-9a-f]{16}` \| `[0-9a-f]{16}` \|$' <<<"$cs")
	[ "$pages" -gt 0 ] || bad 5 "$a's ## Components has no page digest row"
}

# The reach proof and the component naming ($1 file, $2 component name, $3 node id).
components() {
	local a="$1" cs body
	cs=$(section "$a" Components)
	body=$(cat "$a")
	has "$body" 'https://www.figma.com/design/wqGKEFlvyxq0ObWZhRJdPF?node-id=' || bad 5 "$a does not link a node in BT's Figma file"
	has "$cs" "$2" && has "$cs" "$3" || bad 5 "$a's ## Components does not name $2 ($3)"
	hasre "$cs" '[Ii]nstance' || bad 5 "$a's ## Components does not say the pieces are placed as instances"
	hasre "$cs" '[Rr]each' || bad 5 "$a's ## Components does not name the frames its edit reaches"
	has "$cs" 'byte-identical' || bad 5 "$a's ## Components does not prove the reach by exports that are byte-identical before and after the edit"
	hasre "$cs" '^\| `[0-9]+:[0-9]+` \| `[^`]+` \| [^|]+ \| `[0-9a-f]{64}` \|$' || bad 5 "$a's ## Components lists no reached frame's '<node id> <SHA-256>' line"
	page_digests "$a" "$cs"
	hasre "$cs" "^\| This amendment's frame \| Copies" || bad 5 "$a's ## Components does not compare each frame it copies with the sealed PNG it copies"
	has "$cs" "over the live frame's area" || bad 5 "$a's ## Components does not say its copied-frame comparison is over the live frame's area"
	for f in $(own_frames "$(dirname "$a")" "$a"); do
		has "$cs" "\`${f%.png}\` | \`" || bad 5 "$a's ## Components does not compare its frame ${f%.png} with the sealed PNG it copies"
	done
	hasre "$body" 'live (Figma )?file is (never|not) evidence' || bad 5 "$a does not say the live file is never evidence of what is ratified"
}

# Ratification and manifest ($1 file, $2 folder); sets GOAHEAD to the Go-ahead words (a global, not printed, so
# its `bad` calls run in this shell rather than a command substitution's subshell).
ratified() {
	local a="$1" dir="$2" rat goahead manifest want got line sum f
	rat=$(section "$a" Ratification)
	goahead=$(grep -E '^Go-ahead: ".+"$' <<<"$rat" | head -1 | sed -E 's/^Go-ahead: "(.*)"$/\1/')
	[ -n "$goahead" ] || bad 6 "$a's ## Ratification has no 'Go-ahead: \"…\"' line with the owner's words"
	[ "$goahead" = "Ratify A9 and A11 as drawn" ] || bad 6 "$a's Go-ahead is not the owner's literal words, \"Ratify A9 and A11 as drawn\" (2026-12-01)"
	hasre "$(cat "$a")" '\*\*Draft|[Tt]his amendment is a draft|not (yet )?ratified' && bad 6 "$a still calls itself a draft"
	manifest=$(section "$a" Manifest | grep -E '^[0-9a-f]{64}  ')
	want=$(own_frames "$dir" "$a" | sort)
	got=$(printf '%s\n' "$manifest" | sed -E 's/^[0-9a-f]{64}  //' | sed '/^$/d' | sort)
	[ -n "$want" ] && [ "$want" = "$got" ] || bad 6 "$a's ## Manifest does not list every frame of this amendment exactly once"
	while IFS= read -r line; do
		[ -z "$line" ] && continue
		sum=${line%%  *}
		f=${line#*  }
		[ -f "$dir/$f" ] || {
			bad 6 "manifest names missing $dir/$f"
			continue
		}
		[ "$(shasum -a 256 "$dir/$f" | cut -d' ' -f1)" = "$sum" ] || bad 6 "SHA-256 mismatch: $dir/$f"
	done <<<"$manifest"
	GOAHEAD="$goahead"
}

# --- Check 1: the game-shell amendment, its lines and sections ----------------------------------------------
AS=$(amendment "$GS/amendments")
GO_S=""
if [ -z "$AS" ]; then
	for c in 1 2 5 6 7; do bad "$c" "no amendment in $GS/amendments headed '(S282)'"; done
else
	common "$AS" "$GS/amendments" 1
	body=$(cat "$AS")
	for q in "Play whichever feed has it" "Start with visible words (Recommended)"; do
		has "$body" "$q" || bad 1 "$AS does not quote the owner's \"$q\""
	done
	ov=$(grep -E '^\*\*Overrides:\*\*' "$AS" | head -1)
	[ -n "$ov" ] || bad 1 "$AS has no **Overrides:** line"
	has "$ov" "A8" || bad 1 "**Overrides:** does not name A8"
	has "$ov" "**The broadcast**" || bad 1 "**Overrides:** does not name A8's **The broadcast** rule"
	has "$ov" "a clip opens on Home" || bad 1 "**Overrides:** does not quote \"a clip opens on Home\""
	has "$ov" "**Screen reader**" || bad 1 "**Overrides:** does not name A8's **Screen reader** rule"
	rules=$(section "$AS" Rules)
	hasre "$rules" 'Home when both' || bad 1 "## Rules does not say the clip opens on Home when both clips were found"
	hasre "$rules" 'Away when only Away' || bad 1 "## Rules does not say the clip opens on Away when only Away's was found"
	hasre "$rules" '[Ss]witch[^.]*unchanged|unchanged[^.]*switch' || bad 1 "## Rules does not say the switch is otherwise unchanged"
	hasre "$rules" '"Baseball Savant[,:]' || bad 1 "## Rules does not name the Savant link starting with its visible words (\"Baseball Savant…\")"
	hasre "$rules" '"Watch it on Baseball Savant[,:]' || bad 1 "## Rules does not name the failed state's link starting with its visible words (\"Watch it on Baseball Savant…\")"
	interp=$(section "$AS" Interpretation)
	has "$interp" "Baseball Savant" || bad 1 "## Interpretation does not label the link names as the agent's reading"

	# --- Check 2: the game-shell frames -------------------------------------------------------------------
	frames=$(section "$AS" Frames)
	need "$frames" "$GS/amendments" video-player-savant-away-only mobile 2
	need "$frames" "$GS/amendments" video-player-savant-away-only medium 2
	need "$frames" "$GS/amendments" video-player-savant-away-only-home-failed mobile 2
	for f in $(own_frames "$GS/amendments" "$AS"); do
		has "$frames" "\`$f\`" || bad 2 "$f is not listed in $AS's ## Frames"
	done

	components "$AS" video-player 448:4176
	GOAHEAD=""
	ratified "$AS" "$GS/amendments"
	GO_S="$GOAHEAD"
fi

# --- Check 3: the game-rooms amendment, its lines and sections ----------------------------------------------
AR=$(amendment "$GR/amendments")
GO_R=""
if [ -z "$AR" ]; then
	for c in 3 4 5 6 7; do bad "$c" "no amendment in $GR/amendments headed '(S282)'"; done
else
	common "$AR" "$GR/amendments" 3
	body=$(cat "$AR")
	for q in "Play whichever feed has it" "Start with visible words (Recommended)" "Show Link out (Recommended)"; do
		has "$body" "$q" || bad 3 "$AR does not quote the owner's \"$q\""
	done
	ov=$(grep -E '^\*\*Overrides:\*\*' "$AR" | head -1)
	[ -n "$ov" ] || bad 3 "$AR has no **Overrides:** line"
	has "$ov" "A10" || bad 3 "**Overrides:** does not name A10"
	for w in "**Screen reader**" "**Available**" "**Order**" "Play pitch 3's video from Baseball Savant"; do
		has "$ov" "$w" || bad 3 "**Overrides:** does not name or quote $w"
	done
	rules=$(section "$AR" Rules)
	has "$rules" '"Watch this pitch: pitch 3, from Baseball Savant"' || bad 3 "## Rules does not hold the owner's example name, \"Watch this pitch: pitch 3, from Baseball Savant\", word for word"
	has "$rules" '"Watch this pitch on Baseball Savant' || bad 3 "## Rules does not start Not yet's and Link out's names with \"Watch this pitch on Baseball Savant\""
	hasre "$rules" '[Tt]riangle[^.]*decorative' || bad 3 "## Rules does not keep the play triangle and the arrow decorative"
	hasre "$rules" 'either broadcast' || bad 3 "## Rules does not make the entry Available when either broadcast's clip was found"
	has "$rules" 'not-yet' || bad 3 "## Rules does not make the entry Not yet when either broadcast's answer is not-yet"
	interp=$(section "$AR" Interpretation)
	has "$interp" "Watch this pitch on Baseball Savant" || bad 3 "## Interpretation does not label Not yet's and Link out's names as the agent's reading"
	has "$interp" "not-yet" || bad 3 "## Interpretation does not label the order over both broadcasts as the agent's reading"

	# --- Check 4: the game-rooms frames -------------------------------------------------------------------
	frames=$(section "$AR" Frames)
	for w in mobile medium desktop; do need "$frames" "$GR/amendments" plays-savant-away-only "$w" 4; done
	for f in $(own_frames "$GR/amendments" "$AR"); do
		has "$frames" "\`$f\`" || bad 4 "$f is not listed in $AR's ## Frames"
	done

	components "$AR" savant-video-entry 825:18441
	has "$(section "$AR" Components)" 'live-newpitch' || bad 5 "$AR's ## Components does not list the Live frames (live-newpitch-*) among those reached"
	GOAHEAD=""
	ratified "$AR" "$GR/amendments"
	GO_R="$GOAHEAD"
fi

# --- Check 7: FEATURES says what was ratified ---------------------------------------------------------------
row=$(grep -E '^\| Savant play/pitch video links \(\+ delay\) \|' docs/v3/FEATURES.md | head -1)
has "$row" '*"Play whichever feed has it"*' || bad 7 "FEATURES' Savant row does not quote *\"Play whichever feed has it\"*"
hasre "$row" 'Play whichever feed has it[^|]*2026-12-01|2026-12-01[^|]*Play whichever feed has it' || bad 7 "FEATURES' Savant row does not date \"Play whichever feed has it\" 2026-12-01"
hasre "$row" '[Aa]way' || bad 7 "FEATURES' Savant row does not say a pitch whose home clip is missing plays the away one"
for a in "$AS" "$AR"; do
	[ -z "$a" ] && continue
	n=$(basename "$a" .md)
	has "$row" "$n" || bad 7 "FEATURES' Savant row does not name $n ($a)"
done
for g in "$GO_S" "$GO_R"; do
	if [ -n "$g" ]; then
		has "$row" "*\"$g\"*" || bad 7 "FEATURES' Savant row does not quote the Go-ahead \"$g\""
	else
		bad 7 "no Go-ahead words to find in FEATURES' Savant row"
	fi
done
hasre "$row" 'Go-ahead[^|]*20[0-9]{2}-[0-9]{2}-[0-9]{2}|ratified[^|]*20[0-9]{2}-[0-9]{2}-[0-9]{2}' || bad 7 "FEATURES' Savant row does not date the ratification"

# --- Check 8: Status done -----------------------------------------------------------------------------------
[ "$(story_snapshot_status S282)" = "done" ] || bad 8 "S282's snapshot does not record Status done"

# --- Check 9: sealed files untouched ------------------------------------------------------------------------
story_own_changed_files S282 "$BASE" . >"$TMP/changed.txt"
for V in "$GS" "$GR"; do
	grep -xF "$V/RATIFIED.md" "$TMP/changed.txt" >/dev/null && bad 9 "S282 changed $V/RATIFIED.md"
	grep -xF "$V/DESIGN.md" "$TMP/changed.txt" >/dev/null && bad 9 "S282 changed $V/DESIGN.md"
	while IFS= read -r line; do
		[ -z "$line" ] && continue
		sum=${line%%  *}
		f=${line#*  }
		[ -f "$V/$f" ] && [ "$(shasum -a 256 "$V/$f" | cut -d' ' -f1)" != "$sum" ] && bad 9 "sealed $V/$f changed"
	done <<<"$(section "$V/RATIFIED.md" Manifest | grep -E '^[0-9a-f]{64}  ')"
	for a in "$V"/amendments/A[0-9]*.md; do
		[ "$a" = "${AS:-}" ] || [ "$a" = "${AR:-}" ] && continue
		grep -xF "$a" "$TMP/changed.txt" >/dev/null && bad 9 "S282 changed another amendment, $a"
		while IFS= read -r line; do
			[ -z "$line" ] && continue
			sum=${line%%  *}
			f=${line#*  }
			[ -f "$V/amendments/$f" ] && [ "$(shasum -a 256 "$V/amendments/$f" | cut -d' ' -f1)" != "$sum" ] &&
				bad 9 "$V/amendments/$f sealed by $(basename "$a") changed"
		done <<<"$(section "$a" Manifest | grep -E '^[0-9a-f]{64}  ')"
	done
done

# --- Check 10: fence ----------------------------------------------------------------------------------------
grep -vE '^(docs/v3/visual/game-rooms/amendments/|docs/v3/visual/game-shell/amendments/|docs/v3/VISUAL-DESIGN\.md$|docs/v3/FEATURES\.md$|docs/v3/backlog/|docs/v3/audit/|changelog\.d/|scripts/verify-S282\.sh$)' "$TMP/changed.txt" >"$TMP/fence.txt"
[ -s "$TMP/fence.txt" ] && bad 10 "outside the fence: $(tr '\n' ' ' <"$TMP/fence.txt")"
grep -E '^(test/|scripts/)' "$TMP/changed.txt" | grep -vE '^scripts/verify-S282\.sh$' >"$TMP/test-dir.txt"
[ -s "$TMP/test-dir.txt" ] && bad 10 "changes under scripts/ or test/: $(tr '\n' ' ' <"$TMP/test-dir.txt")"
git cat-file -e "$BASE:scripts/verify-S282.sh" 2>/dev/null && bad 10 "scripts/verify-S282.sh existed before S282 (it may only be created)"

report "verify-S282"
exit $?
