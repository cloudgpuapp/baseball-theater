#!/usr/bin/env bash
# Grader for story S201: a design story that reworks the Plays room (owner, 2026-11-23 and 2026-11-25):
# a spaced-out line score whose inning columns select their inning, a docked inning picker (left at
# desktop, bottom or top at mobile), Runs grouped under half-inning headers naming the batting team,
# every play row led by its outcome with MLB's description in full under it, and an opened at-bat
# that starts with no pitch chosen (the others dimmed when one is), its side and top views one view,
# its pitch list on the right at desktop. Recorded as a game-rooms amendment headed "(S201)" (A9 or
# the next free number) and ratified by the owner (rule 18). A design story writes no code.
# Contract: frame note 00, "Verify-script contract". No network. No writes outside /tmp. Does its own
# checking (never `pnpm verify`).
# Every match reads a here-string (`grep -q … <<<"$x"`), never `… | grep -q`: under pipefail an early-exiting
# grep -q gives the writer SIGPIPE, so a present match could report as missing (S201 pre-PR review).

set -uo pipefail
cd "$(dirname "$0")/.."

# shellcheck source=lib/checks.sh
source "$(dirname "$0")/lib/checks.sh"

check 1 "AC 1: S201's story text carries an **Owner answer:** line settling the pitch view's open behavior and the Live room's share (it names Live and the pitch, and quotes the owner)"
check 2 "AC 2: S201's story text carries a second **Owner answer:** line settling scoring plays' open details (it names the runs scored and quotes the owner)"
check 3 "AC 3: a game-rooms amendment headed '(S201)' draws at mobile, medium and desktop the inning view and Runs (each with Hide Scores on too), the opened at-bat with no pitch and with one chosen, and the Live room with a new pitch arriving (each frame exported and listed), and its ## Rules say what AC 3 (a)-(c) require"
check 4 "AC 4: shared pieces are components: ## Components names the line score (shared with Box, and says so), the inning picker, the play row and the pitch view, each one Figma component placed as instances"
check 5 "AC 5: the owner ratified it, quoted (Ratified by, Date, Go-ahead), it no longer calls itself a draft, every open question is answered and quoted, and its ## Manifest hashes exactly its own PNGs"
check 6 "AC 6: its **Supersedes:** section names the floating picker (plays-mobile.png, plays-medium.png, plays-desktop.png, 'floats at the right edge'), the flat Runs list (plays-scoring-mobile.png), the 'batter — result' row and the phone-width at-bat ('mobile width', plays-opened-desktop.png)"
check 7 "AC 7: S201's snapshot records Status done (story_snapshot_status)"
check 8 "no sealed game-rooms file changed: RATIFIED.md and its PNGs, the other amendments and the PNGs their manifests seal"
check 9 "S201 changed no file outside its fence (game-rooms amendments, docs/v3/VISUAL-DESIGN.md, docs/v3/FEATURES.md, docs/v3/backlog/, docs/v3/audit/, changelog.d/, plus creating scripts/verify-S201.sh) and nothing else under scripts/ or test/"

V="docs/v3/visual/game-rooms"
DIR="$V/amendments"
# The commit S201 started from (origin/stage when its grader was written).
BASE=640ab186
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

# Lines of section "## <name>" in a file.
section() {
	awk -v h="## $2" '$0==h{f=1;next} /^## /{f=0} f' "$1"
}

# The body of the bullet "- **<label>:** …" in the amendment's ## Rules (empty when absent).
rule() {
	section "$A" Rules | awk -v l="- **$1:**" 'index($0, l)==1{print substr($0, length(l)+1)}' | sed 's/^[[:space:]]*//'
}

# The "**Supersedes:**" block: from that line to the next bold label line or heading.
supersedes() {
	awk 'index($0, "**Supersedes:**")==1{f=1; print; next} f && (/^\*\*[A-Z][^*]*:\*\*/ || /^## /){f=0} f' "$A"
}

# PNGs in the amendments folder that no other amendment's manifest seals.
own_frames() {
	local f a other
	for f in $(cd "$DIR" && ls ./*.png 2>/dev/null | sed 's|^\./||'); do
		other=0
		for a in "$DIR"/A[0-9]*.md; do
			[ "$a" = "$A" ] && continue
			grep -qE "^[0-9a-f]{64}  $f\$" <<<"$(section "$a" Manifest)" && other=1
		done
		[ "$other" = 0 ] && echo "$f"
	done
}

# --- Check 1: AC 1's owner answer ---------------------------------------------------------------------
node scripts/backlog-vault/text-records.ts newest S201 >"$TMP/story.md" 2>/dev/null || bad 1 "no text record for S201"
grep -E '^\*\*Owner answer:\*\*' "$TMP/story.md" >"$TMP/answers.txt"
ac1=$(grep -E 'Live' "$TMP/answers.txt" | grep -iE 'pitch')
grep -qE '"[^"]+"' <<<"$ac1" ||
	bad 1 "S201's story text has no **Owner answer:** line naming Live and the pitch view with the owner's words quoted"
# The chosen options themselves, so a line quoting only the questions doesn't pass (AC 1, and A9's open
# question 3, which the owner answered after AC 1's Live answer left Live's layout open).
for o in "Keep it, end unchosen" "Every pitch's flight" "Live keeps the newest open" "Same layout as Plays" "Stay on theirs"; do
	grep -qF "$o" "$TMP/answers.txt" || bad 1 "no **Owner answer:** line records the owner's choice \"$o\""
done

# --- Check 2: AC 2's owner answer ---------------------------------------------------------------------
[ "$(grep -c . "$TMP/answers.txt")" -ge 2 ] || bad 2 "S201's story text has fewer than two **Owner answer:** lines"
ac2=$(grep -iE 'scor' "$TMP/answers.txt" | grep -iE 'runs?' | grep -vE 'Live')
for o in "Show it" "Right side of the row" "Its own row"; do
	grep -qF "$o" <<<"$ac2" || bad 2 "AC 2's **Owner answer:** line does not record the owner's choice \"$o\""
done
grep -qE '"[^"]+"' <<<"$ac2" ||
	bad 2 "S201's story text has no **Owner answer:** line (apart from AC 1's) on scoring plays' runs with the owner's words quoted"

A=$(grep -lE '^# A[0-9]+ .*\(S201\)$' "$DIR"/A[0-9]*.md 2>/dev/null | head -1)

if [ -z "$A" ]; then
	bad 3 "no amendment in $DIR headed '(S201)'"
	bad 4 "no amendment, so no components"
	bad 5 "no amendment, so no ratification record"
	bad 6 "no amendment, so no **Supersedes:** section"
else
	# --- Check 3: the frames and the rules ---------------------------------------------------------------
	for l in Adds Overrides Repeals; do
		grep -qE "^\*\*$l:\*\*" "$A" || bad 3 "$A has no **$l:** line"
	done
	for h in Frames Rules Components Decisions Interpretation "Open questions" Ratification Manifest; do
		grep -qx "## $h" "$A" || bad 3 "$A has no ## $h"
	done
	grep -qF 'wqGKEFlvyxq0ObWZhRJdPF' "$A" || bad 3 "$A does not name the Figma file"
	frames_table=$(section "$A" Frames)
	for kind in plays-innings plays-innings-hidden plays-scoring-grouped plays-scoring-grouped-hidden plays-atbat plays-atbat-pitch live-newpitch; do
		for w in mobile medium desktop; do
			f="$kind-$w.png"
			grep -qE "^\| \`$f\` \| $w \|" <<<"$frames_table" || bad 3 "## Frames has no \`$f\` row paired with $w"
			[ -f "$DIR/$f" ] || bad 3 "frame $f is missing"
		done
	done
	for f in $(own_frames); do
		grep -qF "\`$f\`" <<<"$frames_table" || bad 3 "$f is not listed in ## Frames"
	done
	for l in "The line score" "The inning picker" "Runs" "The play row" "The opened at-bat" "The Live room" "Hide Scores"; do
		[ -n "$(rule "$l")" ] || bad 3 "## Rules has no '- **$l:**' bullet"
	done
	# (a) the line score and the inning picker
	ls_rule=$(rule "The line score")
	grep -qiE 'column' <<<"$ls_rule" && grep -qiE 'select' <<<"$ls_rule" ||
		bad 3 "The line score: does not say each inning's column selects that inning"
	grep -qiE 'marked|mark' <<<"$ls_rule" || bad 3 "The line score: does not say how the selected inning is marked in it"
	grep -qF 'baseball.theater' <<<"$ls_rule" || bad 3 "The line score: does not say what it took from the live baseball.theater's spacing"
	grep -qF 'amount of width it requires' "$A" ||
		bad 3 "$A does not say whether it supersedes the owner's 2026-10-29 'only take up the amount of width it requires' line score rule"
	ip=$(rule "The inning picker")
	grep -qiE 'left' <<<"$ip" && grep -qiE 'desktop' <<<"$ip" || bad 3 "The inning picker: does not dock it on the left at desktop"
	grep -qiE 'mobile' <<<"$ip" && grep -qiE 'bottom|top' <<<"$ip" || bad 3 "The inning picker: does not dock it at the bottom or top at mobile"
	grep -qiE 'because|so that|why' <<<"$ip" || bad 3 "The inning picker: does not say why it picks the mobile edge it does"
	grep -qF 'Runs' <<<"$ip" || bad 3 "The inning picker: does not keep Runs in it"
	# (b) Runs and the play row
	runs=$(rule "Runs")
	grep -qE '(Top|Bottom) [0-9]+ · [A-Z]' <<<"$runs" || bad 3 "Runs: has no half-inning header example such as 'Top 4 · Chicago Cubs'"
	grep -qiE 'batting team' <<<"$runs" || bad 3 "Runs: does not say the header names the batting team"
	pr=$(rule "The play row")
	grep -qF 'event' <<<"$pr" && grep -qiE 'title' <<<"$pr" || bad 3 "The play row: does not make MLB's event the title"
	grep -qiE 'description' <<<"$pr" && grep -qiE 'in full' <<<"$pr" || bad 3 "The play row: does not make MLB's description in full the subtitle"
	grep -qiE 'out of room|not enough room|room' <<<"$pr" || bad 3 "The play row: does not say names are shortened only when the row is out of room"
	grep -qiE 'inning view' <<<"$pr" && grep -qF 'Runs' <<<"$pr" || bad 3 "The play row: does not say it is the row of the inning view and of Runs alike"
	grep -qiE 'closed' <<<"$pr" || bad 3 "The play row: does not say the closed row shows the description"
	# (c) the opened at-bat and Live
	ab=$(rule "The opened at-bat")
	grep -qiE 'no pitch' <<<"$ab" || bad 3 "The opened at-bat: does not open with no pitch chosen"
	grep -qiE 'dim' <<<"$ab" || bad 3 "The opened at-bat: does not dim the other pitches when one is chosen"
	grep -qiE 'side and top' <<<"$ab" && grep -qiE 'one view|together' <<<"$ab" || bad 3 "The opened at-bat: does not make the side and top views one view that opens together"
	grep -qiE 'right' <<<"$ab" && grep -qiE 'desktop' <<<"$ab" || bad 3 "The opened at-bat: does not put the pitch list on the right at desktop"
	grep -qiE 'height' <<<"$ab" || bad 3 "The opened at-bat: does not say choosing a pitch doesn't change its height"
	grep -qiE 'replay' <<<"$ab" || bad 3 "The opened at-bat: does not say what the opening replay does (AC 1's answer)"
	grep -qiE 'mobile' <<<"$ab" && grep -qiE 'order' <<<"$ab" || bad 3 "The opened at-bat: does not give the order at mobile"
	grep -qiE 'new (live )?pitch' <<<"$(rule "The Live room")" || bad 3 "The Live room: does not say what a new live pitch does"
	grep -qF 'A3' <<<"$(rule "Hide Scores")" || bad 3 "Hide Scores: does not say how game-rooms A3's Hide Scores applies"

	# --- Check 4: components -------------------------------------------------------------------------
	cs=$(section "$A" Components)
	grep -qiE 'instance' <<<"$cs" || bad 4 "## Components does not say the shared pieces are placed as instances"
	for p in "line score" "inning picker" "play row" "pitch view"; do
		grep -qiF "$p" <<<"$cs" || bad 4 "## Components does not name the $p"
	done
	grep -qiF 'line score' <<<"$cs" && grep -qF 'Box' <<<"$cs" || bad 4 "## Components does not say the line score is shared with the Box room's frames"
	grep -qiE 'live (Figma )?file is (never|not) evidence' "$A" || bad 4 "$A does not say the live file is never evidence of what is ratified"

	# --- Check 5: ratified, quoted, manifest ---------------------------------------------------------
	grep -qE '^Ratified by:[[:space:]]*[^[:space:]]' "$A" || bad 5 "no 'Ratified by:' line"
	grep -qE '^Date:[[:space:]]*[0-9]{4}-[0-9]{2}-[0-9]{2}[[:space:]]*$' "$A" || bad 5 "no 'Date: YYYY-MM-DD' line"
	grep -qE '^Go-ahead:[[:space:]]*".+"' "$A" || bad 5 "no quoted 'Go-ahead: \"…\"' line"
	grep -qiE 'Draft, not ratified|awaiting ratification' "$A" && bad 5 "$A still calls itself a draft"
	oq=$(section "$A" "Open questions" | sed '/^[[:space:]]*$/d')
	if [ "$oq" != "None." ]; then
		[ "$(echo "$oq" | grep -cE '^[0-9]+\. ')" -gt 0 ] || bad 5 "## Open questions is neither 'None.' nor a numbered list"
		while IFS= read -r q; do
			[ -z "$q" ] && continue
			grep -qE '\*\*Answered [0-9]{4}-[0-9]{2}-[0-9]{2}:\*\* \*".+"\*' <<<"$q" ||
				bad 5 "unanswered or unquoted: $(echo "$q" | cut -c1-60)…"
		done <<<"$(echo "$oq" | grep -E '^[0-9]+\. ')"
	fi
	manifest=$(section "$A" Manifest | grep -E '^[0-9a-f]{64}  ')
	want=$(own_frames | sort)
	got=$(printf '%s\n' "$manifest" | sed -E 's/^[0-9a-f]{64}  //' | sed '/^$/d' | sort)
	[ -n "$want" ] && [ "$want" = "$got" ] || bad 5 "## Manifest does not list every frame of this amendment exactly once"
	while IFS= read -r line; do
		[ -z "$line" ] && continue
		sum=${line%%  *}
		f=${line#*  }
		[ -f "$DIR/$f" ] || {
			bad 5 "manifest names missing $f"
			continue
		}
		[ "$(shasum -a 256 "$DIR/$f" | cut -d' ' -f1)" = "$sum" ] || bad 5 "SHA-256 mismatch: $f"
	done <<<"$manifest"

	# --- Check 6: what it supersedes -------------------------------------------------------------------
	sup=$(supersedes)
	if [ -z "$sup" ]; then
		bad 6 "$A has no **Supersedes:** section"
	else
		for n in plays-mobile.png plays-medium.png plays-desktop.png plays-scoring-mobile.png plays-opened-desktop.png "floats at the right edge" "batter — result" "mobile width"; do
			grep -qF "$n" <<<"$sup" || bad 6 "**Supersedes:** does not name '$n'"
		done
	fi
fi

# --- Check 7: Status done ---------------------------------------------------------------------------
[ "$(story_snapshot_status S201)" = "done" ] || bad 7 "S201's snapshot does not record Status done"

# --- Check 8: sealed files untouched ----------------------------------------------------------------
story_own_changed_files S201 "$BASE" . >"$TMP/changed.txt"
grep -qxF "$V/RATIFIED.md" "$TMP/changed.txt" && bad 8 "S201 changed $V/RATIFIED.md"
grep -qxF "$V/DESIGN.md" "$TMP/changed.txt" && bad 8 "S201 changed $V/DESIGN.md"
while IFS= read -r line; do
	[ -z "$line" ] && continue
	sum=${line%%  *}
	f=${line#*  }
	[ -f "$V/$f" ] && [ "$(shasum -a 256 "$V/$f" | cut -d' ' -f1)" != "$sum" ] && bad 8 "sealed $f changed"
done <<<"$(section "$V/RATIFIED.md" Manifest | grep -E '^[0-9a-f]{64}  ')"
for a in "$DIR"/A[0-9]*.md; do
	[ -n "${A:-}" ] && [ "$a" = "$A" ] && continue
	grep -qxF "$a" "$TMP/changed.txt" && bad 8 "S201 changed another amendment, $a"
	while IFS= read -r line; do
		[ -z "$line" ] && continue
		sum=${line%%  *}
		f=${line#*  }
		[ -f "$DIR/$f" ] && [ "$(shasum -a 256 "$DIR/$f" | cut -d' ' -f1)" != "$sum" ] &&
			bad 8 "$f sealed by $(basename "$a") changed"
	done <<<"$(section "$a" Manifest | grep -E '^[0-9a-f]{64}  ')"
done

# --- Check 9: fence -----------------------------------------------------------------------------------
grep -vE '^(docs/v3/visual/game-rooms/amendments/|docs/v3/VISUAL-DESIGN\.md$|docs/v3/FEATURES\.md$|docs/v3/backlog/|docs/v3/audit/|changelog\.d/|scripts/verify-S201\.sh$)' "$TMP/changed.txt" >"$TMP/fence.txt"
[ -s "$TMP/fence.txt" ] && bad 9 "outside the fence: $(tr '\n' ' ' <"$TMP/fence.txt")"
grep -E '^(test/|scripts/)' "$TMP/changed.txt" | grep -vE '^scripts/verify-S201\.sh$' >"$TMP/test-dir.txt"
[ -s "$TMP/test-dir.txt" ] && bad 9 "changes under scripts/ or test/: $(tr '\n' ' ' <"$TMP/test-dir.txt")"
git cat-file -e "$BASE:scripts/verify-S201.sh" 2>/dev/null && bad 9 "scripts/verify-S201.sh existed before S201 (it may only be created)"

report "verify-S201"
exit $?
