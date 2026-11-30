#!/usr/bin/env bash
# Grader for story S263: a design story for a pitch's and a play's Savant video playing inside BT, with
# a link to Savant's page when BT can't play it (owner, 2026-11-28: "B0, in a private repo. We ensure
# local development without that package is still possible."). It asks the owner four questions
# before drawing (AC 1), then draws a game-rooms amendment (the entry on A9's play row and pitch view,
# in each state, AC 2) and a game-shell amendment (the player playing a Savant clip, AC 3), each headed
# "(S263)", with shared pieces as Figma components (AC 4), ratified in the owner's words (AC 5), and
# FEATURES' Tiers row quoting the answers (AC 6). A design story writes no code.
# Contract: frame note 00, "Verify-script contract". No network. No writes outside /tmp. Does its own
# checking (never `pnpm verify`).
# Every match reads a here-string or a file (`grep -q … <<<"$x"`), never `… | grep -q`: under pipefail an
# early-exiting grep -q gives the writer SIGPIPE, so a present match could report as missing.
# AC 1's answers are recorded one per decision as `**Owner answer:** (a) …` to `(d) …` (the grader's
# reading of "one question per decision"), so AC 6 can find (a)–(c)'s quotes. The owner answered on
# 2026-11-29, so check 1 pins the literal words (AC 1) and checks 2 and 3 follow what they settled: every
# Savant video on a pitch row of the opened at-bat, none on the closed row, a run row or in Live, a Home /
# Away switch in the player, a server check from 24 hours after the game starts, and the full player only.
# The owner ratified both amendments on 2026-11-30, through /pending, asked "Ratify S263: Do you ratify
# game-rooms A10 and game-shell A8 (a Savant video playing inside BT), as drawn now with your answers?
# It's per pitch, the wild pitch carries the ordinary pitch entry, and a Savant clip shows the Savant link
# only.": chose "Ratify". So check 5 pins that go-ahead, the date and the question in each amendment's
# ## Ratification (AC 5; rule 7: the grader may change before the shipping commit).

set -uo pipefail
cd "$(dirname "$0")/.."

# shellcheck source=lib/checks.sh
source "$(dirname "$0")/lib/checks.sh"

check 1 "AC 1: S263's text carries an **Owner answer:** line for each of (a) placement, (b) broadcast feed, (c) which games play in BT and (d) the corner player, each quoting the owner, with the owner's 2026-11-29 words pinned"
check 2 "AC 2: a game-rooms amendment headed '(S263)' draws plays-savant-<state>-<width> for every state (pitch, notyet, linkout, hidden) and no play-level or run-row frame (the owner's \"The savant link shouldn't be per play, it's per pitch\") at mobile, medium and desktop, each exported and listed with its width (and every own frame listed), its ## Rules give where the entry sits (the opened at-bat only), the run rows' link out, Live kept out behind a component property, the available, not yet, link out and failed states, Hide Scores, the states' order, which states may look alike, what a screen reader reads and what it overrides, and its ## Components name the Live frames (live-newpitch-*) the pitch view's instances reach"
check 3 "AC 3: a game-shell amendment headed '(S263)' draws the player playing a Savant clip, video-player-savant-<dialog|failed>-<mobile|medium> and video-player-savant-pitch-away-mobile (no stage frame: the owner's \"Always the dialog\", 2026-11-29), each exported and listed with its width (and every own frame listed), and its ## Rules cover the dialog, A4's floating version and the stage, the title, MLB's credit, the MLBAM disclaimer, the Savant link beside or in place of Direct and MLB.com, no download, no quality menu, the Home / Away switch and the corner player"
check 4 "AC 4: shared pieces are components: both amendments' ## Components name the Savant video entry as one component set whose variants cover the states, placed as instances; the game-shell one edits video-player (448:4176) as its component; each names BT's Figma file and links its section's node"
check 5 "AC 5: each amendment is ratified (Ratified by, Date 2026-11-30, Go-ahead: \"Ratify\" and the owner's question quoted in ## Ratification), no longer calls itself a draft, answers every open question in quotes, and its ## Manifest hashes exactly its own PNGs"
check 6 "AC 6: FEATURES' Savant play/pitch video links (+ delay) row quotes every owner quote of AC 1 (a)-(c)"
check 7 "AC 7: S263's snapshot records Status done (story_snapshot_status)"
check 8 "no sealed game-rooms or game-shell file changed: RATIFIED.md, DESIGN.md and their PNGs, the other amendments and the PNGs their manifests seal"
check 9 "S263 changed no file outside its fence (game-rooms and game-shell amendments, docs/v3/VISUAL-DESIGN.md, docs/v3/FEATURES.md, docs/v3/backlog/, docs/v3/audit/, changelog.d/, plus creating scripts/verify-S263.sh) and nothing else under scripts/ or test/"

# The commit S263 started from (origin/stage when its grader was written).
BASE=f44d83b9
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

# Lines of section "## <name>" in a file.
section() {
	awk -v h="## $2" '$0==h{f=1;next} /^## /{f=0} f' "$1"
}

# The body of the bullet "- **<label>:** …" in a file's ## Rules (empty when absent).
rule() {
	section "$1" Rules | awk -v l="- **$2:**" 'index($0, l)==1{print substr($0, length(l)+1)}' | sed 's/^[[:space:]]*//'
}

# PNGs in an amendments folder that no other amendment's manifest there seals.
own_frames() {
	local dir="$1" mine="$2" f a other
	for f in $(cd "$dir" && ls ./*.png 2>/dev/null | sed 's|^\./||'); do
		other=0
		for a in "$dir"/A[0-9]*.md; do
			[ "$a" = "$mine" ] && continue
			grep -qE "^[0-9a-f]{64}  $f\$" <<<"$(section "$a" Manifest)" && other=1
		done
		[ "$other" = 0 ] && echo "$f"
	done
}

# Every frame in a ## Frames table row at <width>: prints the export names paired with it.
frames_at() {
	section "$1" Frames | awk -F'|' -v w=" $2 " '$3==w{print $2}' | sed -E 's/^[[:space:]]*`?//; s/`?[[:space:]]*$//'
}

# The amendment in <dir> headed "(S263)", or nothing.
amendment() {
	grep -lE '^# A[0-9]+ .*\(S263\)$' "$1"/A[0-9]*.md 2>/dev/null | head -1
}

# The question the owner answered "Ratify" to (2026-11-30, via /pending), word for word.
RATIFY_Q="Ratify S263: Do you ratify game-rooms A10 and game-shell A8 (a Savant video playing inside BT), as drawn now with your answers? It's per pitch, the wild pitch carries the ordinary pitch entry, and a Savant clip shows the Savant link only."
RD="docs/v3/visual/game-rooms/amendments"
SD="docs/v3/visual/game-shell/amendments"
AR=$(amendment "$RD")
AS=$(amendment "$SD")

# --- Check 1: AC 1's owner answers -----------------------------------------------------------------
node scripts/backlog-vault/text-records.ts newest S263 >"$TMP/story.md" 2>/dev/null || bad 1 "no text record for S263"
grep -E '^\*\*Owner answer:\*\*' "$TMP/story.md" >"$TMP/answers.txt"
for p in a b c d; do
	line=$(grep -E "^\*\*Owner answer:\*\* \($p\) " "$TMP/answers.txt" | head -1)
	if [ -z "$line" ]; then
		bad 1 "no '**Owner answer:** ($p) …' line"
		continue
	fi
	grep -qE '\*"[^"]+"\*' <<<"$line" || bad 1 "the ($p) answer quotes no owner words (*\"…\"*)"
done
a_line=$(grep -E '^\*\*Owner answer:\*\* \(a\) ' "$TMP/answers.txt" | head -1)
grep -qiE 'play row|pitch' <<<"$a_line" && grep -qF 'Live' <<<"$a_line" ||
	bad 1 "the (a) answer does not settle where the entry sits (play row, pitch) and whether Live offers it"
grep -qiE 'highlight' <<<"$a_line" || bad 1 "the (a) answer does not settle how the entry sits beside the play's MLB highlight"
grep -qiE 'Wild Pitch|actionPlayId|scores during' <<<"$a_line" || bad 1 "the (a) answer does not settle whether a run scored during an at-bat offers a video"
grep -qiE 'home|away|feed' <<<"$(grep -E '^\*\*Owner answer:\*\* \(b\) ' "$TMP/answers.txt")" || bad 1 "the (b) answer does not name the feed"
grep -qiE 'regular|postseason|every game' <<<"$(grep -E '^\*\*Owner answer:\*\* \(c\) ' "$TMP/answers.txt")" || bad 1 "the (c) answer does not say which games play in BT"
grep -qiE 'corner' <<<"$(grep -E '^\*\*Owner answer:\*\* \(d\) ' "$TMP/answers.txt")" || bad 1 "the (d) answer does not name the corner player"
# The owner's literal words (2026-11-29), each on its own decision's line.
pin() {
	grep -qF "*\"$2\"*" <<<"$(grep -E "^\*\*Owner answer:\*\* \($1\) " "$TMP/answers.txt")" || bad 1 "the ($1) answer does not quote the owner's \"$2\""
}
pin a "Both (Recommended)"
pin a "Pitch videos only show in the expanded view"
pin a "No, expanded view only"
pin a "Not in Live (Recommended)"
pin a "Link out when it has an id"
pin b "A switch in the player"
pin c "Servers pre checks starting 24h after the game start"
pin c "Any game"
pin d "Full player only (Recommended)"
# After seeing the drafts the owner narrowed (a): every Savant entry belongs to a pitch (2026-11-29).
pin a "The savant link shouldn't be per play, it's per pitch"
# And of the Runs view's Wild Pitch row: its entry is its pitch's, not the run row's (2026-11-29).
pin a "Why would we remove the wild pitch link"
pin a "It should just show on the pitch for the wild pitch"

# --- Check 2: the game-rooms amendment ---------------------------------------------------------------
if [ -z "$AR" ]; then
	bad 2 "no amendment in $RD headed '(S263)'"
else
	for l in Adds Overrides; do
		grep -qE "^\*\*$l:\*\*" "$AR" || bad 2 "$AR has no **$l:** line"
	done
	for h in Frames Rules Components Decisions Interpretation "Open questions" Ratification Manifest; do
		grep -qx "## $h" "$AR" || bad 2 "$AR has no ## $h"
	done
	# Per pitch (owner, 2026-11-29: "The savant link shouldn't be per play, it's per pitch"): no play-level
	# frame, and no plays-savant-play-* export may remain (rule 7: the owner's scope change).
	# And of the Wild Pitch row (owner, 2026-11-29: "It should just show on the pitch for the wild pitch"):
	# the run row carries no entry, so no plays-savant-runs-* export may remain either (rule 7).
	for w in mobile medium desktop; do
		[ -e "$RD/plays-savant-play-$w.png" ] && bad 2 "plays-savant-play-$w.png is a play-level frame; every Savant entry is a pitch's"
		[ -e "$RD/plays-savant-runs-$w.png" ] && bad 2 "plays-savant-runs-$w.png draws a run row's entry; the wild pitch's entry is its pitch's"
	done
	for s in pitch notyet linkout hidden; do
		for w in mobile medium desktop; do
			f="plays-savant-$s-$w.png"
			[ -f "$RD/$f" ] || bad 2 "frame $f is missing"
			grep -qxF "$f" <<<"$(frames_at "$AR" "$w")" || bad 2 "## Frames has no \`$f\` row paired with $w"
		done
	done
	for f in $(own_frames "$RD" "$AR"); do
		grep -qF "\`$f\`" <<<"$(section "$AR" Frames)" || bad 2 "$f is not listed in ## Frames"
	done
	for l in Available "Not yet" "Link out" Failed "Hide Scores" Order "Screen reader" "Where" "Run rows" "Live"; do
		[ -n "$(rule "$AR" "$l")" ] || bad 2 "## Rules has no '- **$l:**' bullet"
	done
	grep -qiE 'player' <<<"$(rule "$AR" Available)" || bad 2 "Available: does not say pressing it opens the player"
	ny=$(rule "$AR" "Not yet")
	grep -qiE 'Savant' <<<"$ny" && grep -qiE '24 hours' <<<"$ny" || bad 2 "Not yet: does not say it links to Savant's page until the server's check (from 24 hours after the game starts)"
	wh=$(rule "$AR" Where)
	grep -qiE 'opened at-bat' <<<"$wh" && grep -qiE 'closed' <<<"$wh" && grep -qF 'B422' <<<"$wh" ||
		bad 2 "Where: does not put every Savant video in the opened at-bat, the closed row keeping only B422's highlight button"
	rr=$(rule "$AR" "Run rows")
	grep -qiF 'no Savant entry on its row' <<<"$rr" && grep -qiF "pitch's own row" <<<"$rr" && grep -qF 'actionPlayId' <<<"$rr" ||
		bad 2 "Run rows: does not say the run row carries no Savant entry, its pitch's own row does, and the actionPlayId carries none"
	lv=$(rule "$AR" Live)
	grep -qiE 'property' <<<"$lv" && grep -qF 'live-newpitch' <<<"$lv" || bad 2 "Live: does not keep the entry out of Live behind a component property its live-newpitch instances turn off"
	lo=$(rule "$AR" "Link out")
	grep -qiE 'package' <<<"$lo" && grep -qiE 'Savant' <<<"$lo" || bad 2 "Link out: does not say it is a plain Savant link when the package is absent"
	fl=$(rule "$AR" Failed)
	grep -qE '400' <<<"$fl" && grep -qiE 'Savant' <<<"$fl" || bad 2 "Failed: does not say what a 400 or a clip that won't play shows, with the Savant link"
	grep -qF 'A3' <<<"$(rule "$AR" "Hide Scores")" || bad 2 "Hide Scores: does not say how game-rooms A3's Hide Scores applies"
	od=$(rule "$AR" Order)
	grep -qiE 'look the same|look alike|same look' <<<"$od" || bad 2 "Order: does not say which states may look the same and why"
	grep -qF 'S264' <<<"$od" || bad 2 "Order: does not follow S264's order"
	cs=$(section "$AR" Components)
	grep -qF 'pitch-view' <<<"$cs" || bad 2 "## Components does not name A9's pitch-view"
	grep -qF 'live-newpitch' <<<"$cs" || bad 2 "## Components does not list the Live frames (live-newpitch-*) its components reach"
fi

# --- Check 3: the game-shell amendment ---------------------------------------------------------------
if [ -z "$AS" ]; then
	bad 3 "no amendment in $SD headed '(S263)'"
else
	for h in Frames Rules Components Ratification Manifest; do
		grep -qx "## $h" "$AS" || bad 3 "$AS has no ## $h"
	done
	# No stage frame: the owner answered A8's open question 1 with "Always the dialog" (2026-11-29), so a Savant
	# clip never plays in the Videos room's stage and the draft's stage frames were removed (rule 7).
	for fw in dialog-mobile:mobile dialog-medium:medium failed-mobile:mobile failed-medium:medium pitch-away-mobile:mobile; do
		f="video-player-savant-${fw%%:*}.png"
		w=${fw#*:}
		[ -f "$SD/$f" ] || bad 3 "frame $f is missing"
		grep -qxF "$f" <<<"$(frames_at "$AS" "$w")" || bad 3 "## Frames has no \`$f\` row paired with $w"
	done
	for f in $(own_frames "$SD" "$AS"); do
		grep -qF "\`$f\`" <<<"$(section "$AS" Frames)" || bad 3 "$f is not listed in ## Frames"
	done
	# Each requirement read from its own ## Rules bullet, so a word elsewhere in the prose can't pass it.
	need() {
		local b="$1"
		shift
		local body
		body=$(rule "$AS" "$b")
		[ -n "$body" ] || {
			bad 3 "## Rules has no '- **$b:**' bullet"
			return
		}
		for t in "$@"; do
			grep -qF "$t" <<<"$body" || bad 3 "## Rules' '$b' bullet does not say '$t'"
		done
	}
	need "The title" "a pitch's" "Pitch "
	need "MLB's credit" "MLBAM" "Broadcast video from MLB"
	need "The broadcast" "\`Home\`" "\`Away\`" "switch"
	need "The Savant link" "Savant" "*Direct*" "*MLB.com*" "*Copy link*" "*Share*"
	need "No download and no quality menu" "download" "quality menu"
	need "Where it plays" "dialog" "A4" "never opens the Videos room's stage" "corner"
fi

# --- Check 4: components -----------------------------------------------------------------------------
for A in "$AR" "$AS"; do
	[ -z "$A" ] && {
		bad 4 "an amendment is missing, so no components"
		continue
	}
	cs=$(section "$A" Components)
	grep -qiE 'component set' <<<"$cs" && grep -qiE 'variant' <<<"$cs" || bad 4 "$A: ## Components does not name the entry's component set and its variants"
	grep -qiE 'instance' <<<"$cs" || bad 4 "$A: ## Components does not say it is placed as instances"
	grep -qF 'wqGKEFlvyxq0ObWZhRJdPF' "$A" || bad 4 "$A does not name BT's Figma file"
	grep -qE 'wqGKEFlvyxq0ObWZhRJdPF\?node-id=[0-9]+-[0-9]+' "$A" || bad 4 "$A does not link its section's node"
	grep -qiE 'live (Figma )?file is (never|not) evidence' "$A" || bad 4 "$A does not say the live file is never evidence of what is ratified"
done
[ -n "$AS" ] && { grep -qF '448:4176' <<<"$(section "$AS" Components)" || bad 4 "$AS: ## Components does not edit video-player (448:4176)"; }

# --- Check 5: ratified, quoted, manifest -------------------------------------------------------------
for pair in "$RD|$AR" "$SD|$AS"; do
	dir=${pair%%|*}
	A=${pair#*|}
	[ -z "$A" ] && {
		bad 5 "an amendment in $dir is missing, so no ratification"
		continue
	}
	rat=$(section "$A" Ratification)
	grep -qE '^Ratified by:[[:space:]]*[^[:space:]]' <<<"$rat" || bad 5 "$A: no 'Ratified by:' line"
	grep -qE '^Date:[[:space:]]*[0-9]{4}-[0-9]{2}-[0-9]{2}[[:space:]]*$' <<<"$rat" || bad 5 "$A: no 'Date: YYYY-MM-DD' line"
	grep -qE '^Go-ahead:[[:space:]]*".+"' <<<"$rat" || bad 5 "$A: no quoted 'Go-ahead: \"…\"' line in ## Ratification"
	# The owner's literal go-ahead, its date and the question it answered (2026-11-30, via /pending).
	grep -qxE 'Go-ahead:[[:space:]]*"Ratify"' <<<"$rat" || bad 5 "$A: Go-ahead does not quote the owner's 2026-11-30 \"Ratify\""
	grep -qE '^Date:[[:space:]]*2026-11-30[[:space:]]*$' <<<"$rat" || bad 5 "$A: Date is not 2026-11-30, the day the owner ratified"
	grep -qF "$RATIFY_Q" <<<"$rat" || bad 5 "$A: ## Ratification does not quote the owner's question word for word"
	grep -qiE 'Draft, not ratified|awaiting ratification|\*\*Draft' "$A" && bad 5 "$A still calls itself a draft"
	oq=$(section "$A" "Open questions" | sed '/^[[:space:]]*$/d')
	if [ -n "$oq" ] && [ "$oq" != "None." ]; then
		while IFS= read -r q; do
			[ -z "$q" ] && continue
			grep -qE '\*\*Answered [0-9]{4}-[0-9]{2}-[0-9]{2}:\*\* \*".+"\*' <<<"$q" ||
				bad 5 "$A: unanswered or unquoted: $(cut -c1-60 <<<"$q")…"
		done <<<"$(grep -E '^[0-9]+\. ' <<<"$oq")"
	fi
	manifest=$(section "$A" Manifest | grep -E '^[0-9a-f]{64}  ')
	want=$(own_frames "$dir" "$A" | sort)
	got=$(sed -E 's/^[0-9a-f]{64}  //' <<<"$manifest" | sed '/^$/d' | sort)
	[ -n "$want" ] && [ "$want" = "$got" ] || bad 5 "$A: ## Manifest does not list every frame of this amendment exactly once"
	while IFS= read -r line; do
		[ -z "$line" ] && continue
		sum=${line%%  *}
		f=${line#*  }
		[ -f "$dir/$f" ] || {
			bad 5 "$A: manifest names missing $f"
			continue
		}
		[ "$(shasum -a 256 "$dir/$f" | cut -d' ' -f1)" = "$sum" ] || bad 5 "$A: SHA-256 mismatch: $f"
	done <<<"$manifest"
done

# --- Check 6: FEATURES quotes the answers ------------------------------------------------------------
row=$(grep -F '| Savant play/pitch video links (+ delay) |' docs/v3/FEATURES.md)
[ -n "$row" ] || bad 6 "FEATURES has no 'Savant play/pitch video links (+ delay)' row"
n=0
for p in a b c; do
	while IFS= read -r q; do
		[ -z "$q" ] && continue
		n=$((n + 1))
		grep -qF "*\"$q\"*" <<<"$row" || bad 6 "FEATURES' row does not quote the ($p) answer's *\"$q\"*"
	done <<<"$(grep -E "^\*\*Owner answer:\*\* \($p\) " "$TMP/answers.txt" | grep -oE '\*"[^"]+"\*' | sed -E 's/^\*"//; s/"\*$//')"
done
[ "$n" -gt 0 ] || bad 6 "no quoted owner answer to (a)-(c) to find in FEATURES"

# --- Check 7: Status done ----------------------------------------------------------------------------
[ "$(story_snapshot_status S263)" = "done" ] || bad 7 "S263's snapshot does not record Status done"

# --- Check 8: sealed files untouched -----------------------------------------------------------------
story_own_changed_files S263 "$BASE" . >"$TMP/changed.txt"
for pair in "docs/v3/visual/game-rooms|$AR" "docs/v3/visual/game-shell|$AS"; do
	V=${pair%%|*}
	mine=${pair#*|}
	for s in RATIFIED.md DESIGN.md; do
		grep -qxF "$V/$s" "$TMP/changed.txt" && bad 8 "S263 changed $V/$s"
	done
	while IFS= read -r line; do
		[ -z "$line" ] && continue
		sum=${line%%  *}
		f=${line#*  }
		[ -f "$V/$f" ] && [ "$(shasum -a 256 "$V/$f" | cut -d' ' -f1)" != "$sum" ] && bad 8 "sealed $V/$f changed"
	done <<<"$(section "$V/RATIFIED.md" Manifest | grep -E '^[0-9a-f]{64}  ')"
	for a in "$V"/amendments/A[0-9]*.md; do
		[ -n "$mine" ] && [ "$a" = "$mine" ] && continue
		grep -qxF "$a" "$TMP/changed.txt" && bad 8 "S263 changed another amendment, $a"
		while IFS= read -r line; do
			[ -z "$line" ] && continue
			sum=${line%%  *}
			f=${line#*  }
			[ -f "$V/amendments/$f" ] && [ "$(shasum -a 256 "$V/amendments/$f" | cut -d' ' -f1)" != "$sum" ] &&
				bad 8 "$f sealed by $(basename "$a") changed"
		done <<<"$(section "$a" Manifest | grep -E '^[0-9a-f]{64}  ')"
	done
done

# --- Check 9: fence ----------------------------------------------------------------------------------
grep -vE '^(docs/v3/visual/game-rooms/amendments/|docs/v3/visual/game-shell/amendments/|docs/v3/VISUAL-DESIGN\.md$|docs/v3/FEATURES\.md$|docs/v3/backlog/|docs/v3/audit/|changelog\.d/|scripts/verify-S263\.sh$)' "$TMP/changed.txt" >"$TMP/fence.txt"
[ -s "$TMP/fence.txt" ] && bad 9 "outside the fence: $(tr '\n' ' ' <"$TMP/fence.txt")"
grep -E '^(test/|scripts/)' "$TMP/changed.txt" | grep -vE '^scripts/verify-S263\.sh$' >"$TMP/test-dir.txt"
[ -s "$TMP/test-dir.txt" ] && bad 9 "changes under scripts/ or test/: $(tr '\n' ' ' <"$TMP/test-dir.txt")"
git cat-file -e "$BASE:scripts/verify-S263.sh" 2>/dev/null && bad 9 "scripts/verify-S263.sh existed before S263 (it may only be created)"

report "verify-S263"
exit $?
