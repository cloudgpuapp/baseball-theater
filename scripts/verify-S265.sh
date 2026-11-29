#!/usr/bin/env bash
# Grader for story S265: a design story that amends shell-scoreboard A7's frames, whose live game card
# (Dodgers–Padres, "BOT 7") puts its status on its own line above R H E and so is taller than a final
# card. The owner, during S108's design match: "The Dodgers game is taller for some reason and that's
# not acceptable"; then chose "Matches; amend the frame (Recommended)". The fix is a new shell-scoreboard
# amendment headed "(S265)" that draws the live card with its status on the R H E line, as tall as a
# final card, at mobile, medium and desktop; the game card stays one Figma component set; and the
# amendment names the frames it supersedes. Ratified only in the owner's words (rule 18).
# Contract: frame note 00, "Verify-script contract". No network. No writes outside /tmp. Does its own
# checking (never `pnpm verify`). Under `set -o pipefail` it never pipes into `grep -q` (a pipe closed
# early fails the pipeline at random): text is matched with here-strings or `>/dev/null`.

set -uo pipefail
cd "$(dirname "$0")/.."

# shellcheck source=lib/checks.sh
source "$(dirname "$0")/lib/checks.sh"

check 1 "a shell-scoreboard amendment headed '(S265)' quotes the owner ('The Dodgers game is taller for some reason', 'Matches; amend the frame'), has **Adds:**, **Overrides:**, **Repeals:** and the sections ## Frames, ## Heights, ## Components, ## Decisions, ## Open questions, ## Ratification and ## Manifest, and says it is a draft until the owner ratifies it"
check 2 "its ## Frames draws the live card (LAD–SD, Bot 7) with its status on the R H E line at mobile, medium and desktop (scoreboard-card-height-{mobile,medium,desktop}.png, each listed, paired and present), and every PNG it adds is listed"
check 3 "its ## Heights table gives, for each of the three frames, the live, final and scheduled cards' heights measured on the exported PNG, and all three are equal (the owner, 2026-11-29: \"Make it 126px too\"; where python3 has PIL, the PNG measures the same)"
check 4 "the game card is one component: ## Components names the 'Rich Scoreboard Module' component set (207:1983) with its Live, Final and Scheduled variants placed as instances, says no copy of the card was found or which copies were swapped, and names the frames its edit reaches"
check 5 "a ## Supersedes section names A7's three frames by path (amendments/scoreboard-slot-winprob-mobile.png, -medium.png, -desktop.png), and every .png path it names is a file under docs/v3/visual/"
check 6 "ratified by the owner, quoted: its ## Ratification has the line 'Go-ahead: \"Ratify it\"' (the owner's words, 2026-11-29; rule 18), records the scheduled-card answer 'Make it 126px too', no longer calls itself a draft, and its ## Manifest hashes exactly its own PNGs"
check 7 "S265's snapshot records Status done (story_snapshot_status)"
check 8 "no sealed file changed: shell-scoreboard's RATIFIED.md and its PNGs, the other amendments and the PNGs their manifests seal"
check 9 "S265 changed no file outside its fence (shell-scoreboard amendments, docs/v3/VISUAL-DESIGN.md, docs/v3/backlog/, docs/v3/audit/, changelog.d/, plus creating scripts/verify-S265.sh) and nothing else under scripts/ or test/"

V="docs/v3/visual/shell-scoreboard"
DIR="$V/amendments"
# The commit S265 started from (origin/stage when its grader was written).
BASE=ec1cd9e9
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

# PNGs in the amendments folder that no other amendment's manifest seals.
own_frames() {
	local f a other m
	for f in $(cd "$DIR" && ls ./*.png 2>/dev/null | sed 's|^\./||'); do
		other=0
		for a in "$DIR"/A[0-9]*.md; do
			[ "$a" = "$A" ] && continue
			m=$(section "$a" Manifest)
			hasre "$m" "^[0-9a-f]{64}  $f\$" && other=1
		done
		[ "$other" = 0 ] && echo "$f"
	done
}

A=$(grep -lE '^# A[0-9]+ .*\(S265\)$' "$DIR"/A[0-9]*.md 2>/dev/null | head -1)

if [ -z "$A" ]; then
	for c in 1 2 3 4 5 6; do bad "$c" "no amendment in $DIR headed '(S265)'"; done
else
	body=$(cat "$A")
	# --- Check 1: the amendment, the owner's words, draft until ratified ----------------------------
	has "$body" "The Dodgers game is taller for some reason" || bad 1 "$A does not quote 'The Dodgers game is taller for some reason'"
	has "$body" "Matches; amend the frame" || bad 1 "$A does not quote 'Matches; amend the frame'"
	for l in Adds Overrides Repeals; do
		hasre "$body" "^\*\*$l:\*\*" || bad 1 "$A has no **$l:** line"
	done
	for h in Frames Heights Supersedes Components Decisions "Open questions" Ratification Manifest; do
		grep -qx "## $h" "$A" || bad 1 "$A has no ## $h"
	done
	has "$body" 'wqGKEFlvyxq0ObWZhRJdPF' || bad 1 "$A does not name the Figma file"
	if ! hasre "$body" '^Go-ahead:[[:space:]]*".+"'; then
		hasre "$(head -5 "$A")" '[Dd]raft' || bad 1 "$A is not ratified and its opening lines do not say it is a draft"
	fi

	# --- Check 2: the three frames ---------------------------------------------------------------------
	frames=$(section "$A" Frames)
	for w in mobile medium desktop; do
		f="scoreboard-card-height-$w.png"
		hasre "$frames" "^\| \`$f\` \| $w \|" || bad 2 "## Frames has no \`$f\` row paired with $w"
		[ -f "$DIR/$f" ] || bad 2 "frame $f is missing"
	done
	has "$frames" "Bot 7" || has "$frames" "BOT 7" || bad 2 "## Frames does not describe the live card's 'Bot 7' status"
	hasre "$frames" 'R H E (line|header)' || bad 2 "## Frames does not say the status sits on the R H E line"
	for f in $(own_frames); do
		has "$frames" "\`$f\`" || bad 2 "$f is not listed in ## Frames"
	done

	# --- Check 3: measured heights, live = final ---------------------------------------------------------
	heights=$(section "$A" Heights)
	for w in mobile medium desktop; do
		f="scoreboard-card-height-$w.png"
		row=$(grep -E "^\| \`$f\` \|" <<<"$heights" | head -1)
		if [ -z "$row" ]; then
			bad 3 "## Heights has no row for \`$f\`"
			continue
		fi
		live=$(awk -F'|' '{gsub(/[^0-9]/,"",$3); print $3}' <<<"$row")
		final=$(awk -F'|' '{gsub(/[^0-9]/,"",$4); print $4}' <<<"$row")
		sched=$(awk -F'|' '{gsub(/[^0-9]/,"",$5); print $5}' <<<"$row")
		[ -n "$live" ] && [ -n "$final" ] && [ -n "$sched" ] || {
			bad 3 "## Heights row for $f has no live, final and scheduled heights"
			continue
		}
		[ "$live" = "$final" ] && [ "$sched" = "$final" ] || bad 3 "$f: live card ${live}px, final card ${final}px, scheduled card ${sched}px"
		# Measure the PNG itself when python3 with PIL is here (it is optional, so CI without it still
		# grades the table): in a column 4px inside a card's left edge, each card is a run of pixels that
		# differ from the page's ground. Card columns are where A7's frames, which these copy, place them:
		# mobile stacks final, live, scheduled in one column; medium and desktop put final left, live
		# right, and scheduled left in the second row.
		[ -f "$DIR/$f" ] || continue
		python3 -I -c 'import PIL' 2>/dev/null || continue
		measured=$(python3 -I - "$DIR/$f" "$w" <<'PY'
import sys
from PIL import Image
path, width = sys.argv[1], sys.argv[2]
im = Image.open(path).convert("RGB")
px = im.load()
def runs(x, y0=130, y1=560):
    bg = px[x, y0]
    out, start = [], None
    for y in range(y0, min(y1, im.size[1])):
        d = sum(abs(a - b) for a, b in zip(px[x, y], bg)) > 6
        if d and start is None:
            start = y
        if not d and start is not None:
            out.append(y - start)
            start = None
    return out
cols = {"mobile": (20, 20, 1, 2), "medium": (20, 394, 0, 1), "desktop": (260, 634, 0, 1)}[width]
left = runs(cols[0])
final = left[0]
live = runs(cols[1])[cols[2]]
sched = left[cols[3]]
print(live, final, sched)
PY
		) || {
			bad 3 "$f: could not measure its cards"
			continue
		}
		[ "$measured" = "$live $final $sched" ] || bad 3 "$f: measured live, final and scheduled ${measured// /px, }px, the ## Heights row says ${live}px, ${final}px, ${sched}px"
	done

	# --- Check 4: one component set, placed as instances -------------------------------------------------
	cs=$(section "$A" Components)
	has "$cs" 'Rich Scoreboard Module' && has "$cs" '207:1983' || bad 4 "## Components does not name the 'Rich Scoreboard Module' set (207:1983)"
	for s in Live Final Scheduled; do
		has "$cs" "State=$s" || bad 4 "## Components does not name the State=$s variant"
	done
	hasre "$cs" '[Ii]nstance' || bad 4 "## Components does not say the card is placed as instances"
	hasre "$cs" '[Cc]op(y|ies)' || bad 4 "## Components does not say what the copy audit found"
	hasre "$cs" '[Rr]eaches' || bad 4 "## Components does not name the frames its edit reaches"
	hasre "$body" 'live (Figma )?file is (never|not) evidence' || bad 4 "$A does not say the live file is never evidence of what is ratified"

	# --- Check 5: Supersedes -----------------------------------------------------------------------------
	sup=$(section "$A" Supersedes)
	for w in mobile medium desktop; do
		has "$sup" "amendments/scoreboard-slot-winprob-$w.png" || bad 5 "## Supersedes does not name amendments/scoreboard-slot-winprob-$w.png"
	done
	# AC 3 names each frame by path: every `….png` it lists is a real file under docs/v3/visual/
	# (a brace pattern or a misspelt path names no file).
	while IFS= read -r p; do
		[ -z "$p" ] && continue
		[ -f "docs/v3/visual/$p" ] || bad 5 "## Supersedes names $p, which is no file under docs/v3/visual/"
	done <<<"$(grep -oE '`[^`]+\.png`' <<<"$sup" | tr -d '`' | sort -u)"

	# --- Check 6: ratified in the owner's words, manifest ------------------------------------------------
	rat=$(section "$A" Ratification)
	hasre "$rat" '^Go-ahead: "Ratify it"$' || bad 6 "## Ratification has no line 'Go-ahead: \"Ratify it\"', the owner's words"
	has "$body" 'Make it 126px too' || bad 6 "$A does not record the owner's answer 'Make it 126px too'"
	hasre "$body" '\*\*Draft|not (yet )?ratified' && bad 6 "$A still calls itself a draft"
	manifest=$(section "$A" Manifest | grep -E '^[0-9a-f]{64}  ')
	want=$(own_frames | sort)
	got=$(printf '%s\n' "$manifest" | sed -E 's/^[0-9a-f]{64}  //' | sed '/^$/d' | sort)
	[ -n "$want" ] && [ "$want" = "$got" ] || bad 6 "## Manifest does not list every frame of this amendment exactly once"
	while IFS= read -r line; do
		[ -z "$line" ] && continue
		sum=${line%%  *}
		f=${line#*  }
		[ -f "$DIR/$f" ] || {
			bad 6 "manifest names missing $f"
			continue
		}
		[ "$(shasum -a 256 "$DIR/$f" | cut -d' ' -f1)" = "$sum" ] || bad 6 "SHA-256 mismatch: $f"
	done <<<"$manifest"
fi

# --- Check 7: Status done ---------------------------------------------------------------------------
[ "$(story_snapshot_status S265)" = "done" ] || bad 7 "S265's snapshot does not record Status done"

# --- Check 8: sealed files untouched ----------------------------------------------------------------
story_own_changed_files S265 "$BASE" . >"$TMP/changed.txt"
grep -xF "$V/RATIFIED.md" "$TMP/changed.txt" >/dev/null && bad 8 "S265 changed $V/RATIFIED.md"
while IFS= read -r line; do
	[ -z "$line" ] && continue
	sum=${line%%  *}
	f=${line#*  }
	[ -f "$V/$f" ] && [ "$(shasum -a 256 "$V/$f" | cut -d' ' -f1)" != "$sum" ] && bad 8 "sealed $f changed"
done <<<"$(section "$V/RATIFIED.md" Manifest | grep -E '^[0-9a-f]{64}  ')"
for a in "$DIR"/A[0-9]*.md; do
	[ -n "${A:-}" ] && [ "$a" = "$A" ] && continue
	grep -xF "$a" "$TMP/changed.txt" >/dev/null && bad 8 "S265 changed another amendment, $a"
	while IFS= read -r line; do
		[ -z "$line" ] && continue
		sum=${line%%  *}
		f=${line#*  }
		[ -f "$DIR/$f" ] && [ "$(shasum -a 256 "$DIR/$f" | cut -d' ' -f1)" != "$sum" ] &&
			bad 8 "$f sealed by $(basename "$a") changed"
	done <<<"$(section "$a" Manifest | grep -E '^[0-9a-f]{64}  ')"
done

# --- Check 9: fence -----------------------------------------------------------------------------------
grep -vE '^(docs/v3/visual/shell-scoreboard/amendments/|docs/v3/VISUAL-DESIGN\.md$|docs/v3/backlog/|docs/v3/audit/|changelog\.d/|scripts/verify-S265\.sh$)' "$TMP/changed.txt" >"$TMP/fence.txt"
[ -s "$TMP/fence.txt" ] && bad 9 "outside the fence: $(tr '\n' ' ' <"$TMP/fence.txt")"
grep -E '^(test/|scripts/)' "$TMP/changed.txt" | grep -vE '^scripts/verify-S265\.sh$' >"$TMP/test-dir.txt"
[ -s "$TMP/test-dir.txt" ] && bad 9 "changes under scripts/ or test/: $(tr '\n' ' ' <"$TMP/test-dir.txt")"
git cat-file -e "$BASE:scripts/verify-S265.sh" 2>/dev/null && bad 9 "scripts/verify-S265.sh existed before S265 (it may only be created)"

report "verify-S265"
exit $?
