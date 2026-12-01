#!/usr/bin/env bash
# Grader for story S284: a design story that redraws shell-scoreboard's shared footer and menu to the
# owner's 2026-12-01 messages: no footer under any page (A14's columns go; A13's Live strip stays at the
# page's bottom "as if the footer were still there but 0 height"), the sidebar's foot holding the version
# line (a link to the change log), "© {year} Baseball Theater" and "Attributions | Privacy | Terms of Use",
# a "More" item that toggles About, Support & Community, Changelog and Your Data, and the menu's Changelog
# link gone. It asks the owner its three questions (AC 1), draws a shell-scoreboard amendment headed
# "(S284)" (AC 2) by editing the shared Figma components (AC 3), is ratified in the owner's words (AC 4),
# and FEATURES says what was ratified (AC 5). A design story writes no code.
# The owner answered AC 1's questions on 2026-12-01 (via the question dialog), so check 1 pins the literal
# words: (a) "The version link (Recommended)"; (b), in Other, "I either want a way to show the top bar from
# these pages, or show it all the time", so the amendment draws both alternatives (a way to reveal the top
# bar from a phone or tablet game page, `game-header-reveal-*`, and the top bar shown there all the time,
# `game-header-always-*`) for the owner to choose between at ratification, and picks neither itself;
# (c) "Leave the page as it is", so no `**Approved (Attributions page, with the credit):**` marker is
# recorded and S285 makes no Attributions page edit. Frame names not given by AC 2 are the grader's.
# The owner ratified A20 on 2026-12-01 (the question dialog: asked "Do you ratify shell-scoreboard A20
# (S284) … and which game-page option on phones and tablets?", chose "Ratify A20, top bar always"), so this
# grader was updated before S284's shipping commit (rule 7, red first): check 3 requires only the chosen
# alternative's frames (`game-header-always-*`) and none of the other's (`game-header-reveal-*`), and its
# ## Open questions must record the choice; check 5 pins the literal Go-ahead, the owner's correction given
# right after it ("The live data bar in the design was floating above the bottom of the screen but it
# should be all the way at the bottom") and the owner's "Yes, that's right" on the corrected frames; check 6
# finds the chosen option's words in FEATURES as FEATURES quotes a dialog choice (chose *"…"*).
# Contract: frame note 00, "Verify-script contract". No network. No writes outside /tmp. Does its own
# checking (never `pnpm verify`). Under `set -o pipefail` it never pipes into `grep -q` (a pipe closed
# early fails the pipeline at random): text is matched with here-strings or `>/dev/null`.

set -uo pipefail
cd "$(dirname "$0")/.."

# shellcheck source=lib/checks.sh
source "$(dirname "$0")/lib/checks.sh"

check 1 "AC 1: S284's text carries an **Owner answer:** line for (a) the after-update pointer, (b) phone and tablet game pages and (c) the video credit, each quoting the owner's 2026-12-01 words (\"The version link (Recommended)\"; \"I either want a way to show the top bar from these pages, or show it all the time\"; \"Leave the page as it is\"), and no Attributions page approval marker, since the page stays as it is"
check 2 "AC 2: a shell-scoreboard amendment A<N>.md headed '(S284)', the next free number, quotes the owner's messages, has **Overrides:** naming A14's footer, A13's strip, A18, A9's changelog-link and version line, S253's credit line and S135's pointer, a ## Rules giving More's expanded state, the version link's name and the decorative pipes, a ## Interpretation labelling the agent's readings (A13's strip and A18's rule, Your Data signed out, \"always\" collapsed, More's place, the credit line per AC 1(c), copyrightYear), the foot's three lines and links, More's four links in order, and says it is a draft until ratified"
check 3 "AC 2 and AC 1(b): its ## Frames lists, each paired with its width and present, page-no-footer, page-no-footer-signed-out, page-no-footer-live, page-no-footer-live-short, menu-foot, menu-foot-version-current, menu-foot-version-highlighted, menu-more-collapsed and menu-more-expanded at mobile, medium and desktop, menu-more-expanded-signed-out at mobile, and the chosen game-page alternative (game-header-always) at mobile and medium, with no game-header-reveal frame listed or left in the folder; every PNG it adds is listed; its ## Open questions records the owner's choice (\"Ratify A20, top bar always\")"
check 4 "AC 3: ## Components names BT's Figma file and the components it edits (site-footer 705:23532, nav-rail 493:4757, nav-drawer 762:22645, changelog-link), says they are placed as instances, what the copy audit found, every frame and surface the edit reaches (shell-scoreboard, game-shell, game-rooms, standings-search-settings), and that the live file is never evidence of what is ratified"
check 5 "AC 4: its ## Ratification has the line 'Go-ahead: \"Ratify A20, top bar always\"' (the owner's option, as A17 records a dialog choice) and quotes the owner's correction of the Live strip's place and \"Yes, that's right\" on the corrected frames, the amendment no longer calls itself a draft, and its ## Manifest hashes exactly its own PNGs"
check 6 "AC 5: FEATURES' Site footer row names the amendment and quotes the owner's choice (chose *\"Ratify A20, top bar always\"*), dated, and says the links are in the menu (More and its foot); its Update / change log UX row names the version link as the after-update pointer's target"
check 7 "AC 6: S284's snapshot records Status done (story_snapshot_status)"
check 8 "no sealed file changed: shell-scoreboard's RATIFIED.md and its PNGs, the other amendments and the PNGs their manifests seal"
check 9 "S284 changed no file outside its fence (shell-scoreboard amendments, docs/v3/VISUAL-DESIGN.md, docs/v3/FEATURES.md, docs/v3/backlog/, docs/v3/audit/, changelog.d/, plus creating scripts/verify-S284.sh) and nothing else under scripts/ or test/"

V="docs/v3/visual/shell-scoreboard"
DIR="$V/amendments"
# The commit S284 started from (origin/stage when its grader was written).
BASE=8375ba7f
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

# --- Check 1: AC 1's owner answers ------------------------------------------------------------------
node scripts/backlog-vault/text-records.ts newest S284 >"$TMP/story.md" 2>/dev/null || bad 1 "no text record for S284"
grep -E '^\*\*Owner answer:\*\*' "$TMP/story.md" >"$TMP/answers.txt"
# The owner's literal words (2026-12-01), each on its own decision's line, quoted as *"…"*.
pin() {
	local line
	line=$(grep -E "^\*\*Owner answer:\*\* \($1\) " "$TMP/answers.txt" | head -1)
	if [ -z "$line" ]; then
		bad 1 "no '**Owner answer:** ($1) …' line"
		return
	fi
	has "$line" "*\"$2\"*" || bad 1 "the ($1) answer does not quote the owner's \"$2\""
	hasre "$line" "$3" || bad 1 "the ($1) answer does not name what it settles ($3)"
}
pin a "The version link (Recommended)" 'pointer'
pin b "I either want a way to show the top bar from these pages, or show it all the time" 'both'
pin c "Leave the page as it is" 'Attributions'
# The marker begins its own line; AC 1(c) names it inside backticks mid-sentence, which is not a record.
grep -E '^\*\*Approved \(Attributions page, with the credit\):\*\*' "$TMP/story.md" >/dev/null &&
	bad 1 "S284's text records an Attributions page approval, but the owner chose \"Leave the page as it is\""

# --- Check 2: the amendment, its lines and sections ---------------------------------------------------
A=$(grep -lE '^# A[0-9]+ .*\(S284\)$' "$DIR"/A[0-9]*.md 2>/dev/null | head -1)

if [ -z "$A" ]; then
	for c in 2 3 4 5 6; do bad "$c" "no amendment in $DIR headed '(S284)'"; done
else
	body=$(cat "$A")
	n=$(basename "$A" .md)
	n=${n#A}
	git cat-file -e "$BASE:$A" 2>/dev/null && bad 2 "$A existed before S284 (A<N> must be the next free number)"
	for ((i = 1; i < n; i++)); do
		[ -f "$DIR/A$i.md" ] || bad 2 "A$n is not the next free number: A$i.md is free"
	done
	for q in "I decided I want to ditch the large footer" "Footer redesign. This is how I want it." \
		"What is not shown here is the More part" "Put it at the bottom as if the footer were still there but 0 height" \
		"Always starts collapsed" "The version link (Recommended)" "Leave the page as it is" \
		"I either want a way to show the top bar from these pages, or show it all the time"; do
		has "$body" "$q" || bad 2 "$A does not quote the owner's \"$q\""
	done
	ov=$(grep -E '^\*\*Overrides:\*\*' "$A" | head -1)
	[ -n "$ov" ] || bad 2 "$A has no **Overrides:** line"
	for w in A14 A13 A18 A9 '`changelog-link`' 'version line' S253 S135 \
		"Video is from MLBAM and data is sourced from MLB and others."; do
		has "$ov" "$w" || bad 2 "**Overrides:** does not name $w"
	done
	for h in Frames Rules Interpretation Components "Open questions" Ratification Manifest; do
		grep -qx "## $h" "$A" || bad 2 "$A has no ## $h"
	done
	rules=$(section "$A" Rules)
	has "$rules" 'aria-expanded' || bad 2 "## Rules does not give More's expanded state (aria-expanded)"
	hasre "$rules" '[Pp]ipes?.*(decorative|aria-hidden)' || bad 2 "## Rules does not make the pipes decorative"
	hasre "$rules" '[Vv]ersion link.*(name|reads).*(starts|begins) with' || bad 2 "## Rules does not say the version link's name starts with its visible words"
	for l in /attributions /privacy /terms /changelog /about /settings 'https://www.reddit.com/r/BaseballTheater/' \
		'Attributions | Privacy | Terms of Use' '© {year} Baseball Theater'; do
		has "$rules" "$l" || bad 2 "## Rules does not give $l"
	done
	hasre "$rules" 'About, Support & Community, Changelog,? and Your Data' || bad 2 "## Rules does not list More's links in order (About, Support & Community, Changelog and Your Data)"
	interp=$(section "$A" Interpretation)
	for w in A13 A18 'Your Data' always copyrightYear 'AC 1(c)'; do
		has "$interp" "$w" || bad 2 "## Interpretation does not label the reading about $w"
	done
	# AC 2: where More sits relative to the foot is drawn for ratification, so it is a labelled reading of its
	# own; "More" alone appears in the other readings too.
	hasre "$interp" "^- \*\*More's place:\*\*" || bad 2 "## Interpretation has no labelled reading of More's place (- **More's place:** …)"
	has "$interp" '"as drafted"' || bad 2 "## Interpretation does not quote the owner's \"as drafted\" for Your Data signed out"
	if ! hasre "$body" '^Go-ahead:[[:space:]]*".+"'; then
		hasre "$(head -5 "$A")" '[Tt]his amendment is a draft' || bad 2 "$A is not ratified and its opening lines do not say 'This amendment is a draft'"
	fi

	# --- Check 3: the frames -------------------------------------------------------------------------
	frames=$(section "$A" Frames)
	need() {
		local f="$1-$2.png"
		hasre "$frames" "^\| \`$f\` \| $2 \|" || bad 3 "## Frames has no \`$f\` row paired with $2"
		[ -f "$DIR/$f" ] || bad 3 "frame $f is missing"
	}
	for p in page-no-footer page-no-footer-signed-out page-no-footer-live page-no-footer-live-short menu-foot \
		menu-foot-version-current menu-foot-version-highlighted menu-more-collapsed menu-more-expanded; do
		for w in mobile medium desktop; do need "$p" "$w"; done
	done
	need menu-more-expanded-signed-out mobile
	for w in mobile medium; do need game-header-always "$w"; done
	# The owner chose "always", so the reveal alternative's frames are deleted, not sealed.
	has "$frames" 'game-header-reveal' && bad 3 "## Frames still lists a game-header-reveal frame (the owner chose \"Ratify A20, top bar always\")"
	ls "$DIR"/game-header-reveal*.png >/dev/null 2>&1 && bad 3 "a game-header-reveal frame is still in $DIR"
	for f in $(own_frames); do
		has "$frames" "\`$f\`" || bad 3 "$f is not listed in ## Frames"
	done
	oq=$(section "$A" "Open questions")
	has "$oq" 'game-header-always' && has "$oq" 'Ratify A20, top bar always' ||
		bad 3 "## Open questions does not record the owner's choice of game-header-always (\"Ratify A20, top bar always\")"

	# --- Check 4: components, placed as instances, the reach ---------------------------------------------
	cs=$(section "$A" Components)
	has "$body" 'wqGKEFlvyxq0ObWZhRJdPF' || bad 4 "$A does not name BT's Figma file"
	has "$cs" 'site-footer' && has "$cs" '705:23532' || bad 4 "## Components does not name site-footer (705:23532)"
	has "$cs" 'nav-rail' && has "$cs" '493:4757' || bad 4 "## Components does not name nav-rail (493:4757)"
	has "$cs" 'nav-drawer' && has "$cs" '762:22645' || bad 4 "## Components does not name nav-drawer (762:22645)"
	has "$cs" 'changelog-link' || bad 4 "## Components does not name changelog-link"
	hasre "$cs" '[Ii]nstance' || bad 4 "## Components does not say the pieces are placed as instances"
	hasre "$cs" '[Cc]op(y|ies)' || bad 4 "## Components does not say what the copy audit found"
	hasre "$cs" '[Rr]each' || bad 4 "## Components does not name the frames its edit reaches"
	for s in shell-scoreboard game-shell game-rooms standings-search-settings; do
		has "$cs" "$s" || bad 4 "## Components does not say whether the edit reaches $s's frames"
	done
	hasre "$body" 'live (Figma )?file is (never|not) evidence' || bad 4 "$A does not say the live file is never evidence of what is ratified"

	# --- Check 5: ratified in the owner's words, manifest ------------------------------------------------
	rat=$(section "$A" Ratification)
	goahead=$(grep -E '^Go-ahead: ".+"$' <<<"$rat" | head -1 | sed -E 's/^Go-ahead: "(.*)"$/\1/')
	[ -n "$goahead" ] || bad 5 "## Ratification has no 'Go-ahead: \"…\"' line with the owner's words"
	# The owner's words, pinned (2026-12-01, the question dialog): the go-ahead, the correction given right
	# after it, and the answer once shown the corrected frames.
	[ "$goahead" = 'Ratify A20, top bar always' ] || bad 5 "the Go-ahead is not the owner's option, \"Ratify A20, top bar always\""
	has "$rat" "The live data bar in the design was floating above the bottom of the screen but it should be all the way at the bottom" ||
		bad 5 "## Ratification does not quote the owner's correction of the Live strip's place"
	has "$rat" "Yes, that's right" || bad 5 "## Ratification does not quote the owner's \"Yes, that's right\" on the corrected frames"
	hasre "$body" '\*\*Draft|[Tt]his amendment is a draft|not (yet )?ratified' && bad 5 "$A still calls itself a draft"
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

	# --- Check 6: FEATURES says what was ratified ----------------------------------------------------------
	footer=$(grep -E '^\| \*\*Site footer\*\* \|' docs/v3/FEATURES.md | head -1)
	update=$(grep -E '^\| Update / change log UX \|' docs/v3/FEATURES.md | head -1)
	has "$footer" "A$n" || bad 6 "FEATURES' Site footer row does not name A$n"
	has "$footer" 'chose *"Ratify A20, top bar always"*' || bad 6 "FEATURES' Site footer row does not quote the owner's choice, chose *\"Ratify A20, top bar always\"*"
	hasre "$footer" "A$n[^|]*20[0-9]{2}-[0-9]{2}-[0-9]{2}|20[0-9]{2}-[0-9]{2}-[0-9]{2}[^|]*A$n" || bad 6 "FEATURES' Site footer row does not date A$n's ratification"
	# After the A<N> mention, so the row's older words (which already say More, menu and sidebar) can't pass it.
	hasre "$footer" "A$n[^|]*More[^|]*(menu|sidebar|rail)" || bad 6 "FEATURES' Site footer row does not say, after naming A$n, that the links are in the menu's More list and foot"
	hasre "$update" '[Vv]ersion link' || bad 6 "FEATURES' Update / change log UX row does not name the version link as the pointer's target"
fi

# --- Check 7: Status done -----------------------------------------------------------------------------
[ "$(story_snapshot_status S284)" = "done" ] || bad 7 "S284's snapshot does not record Status done"

# --- Check 8: sealed files untouched ------------------------------------------------------------------
story_own_changed_files S284 "$BASE" . >"$TMP/changed.txt"
grep -xF "$V/RATIFIED.md" "$TMP/changed.txt" >/dev/null && bad 8 "S284 changed $V/RATIFIED.md"
while IFS= read -r line; do
	[ -z "$line" ] && continue
	sum=${line%%  *}
	f=${line#*  }
	[ -f "$V/$f" ] && [ "$(shasum -a 256 "$V/$f" | cut -d' ' -f1)" != "$sum" ] && bad 8 "sealed $f changed"
done <<<"$(section "$V/RATIFIED.md" Manifest | grep -E '^[0-9a-f]{64}  ')"
for a in "$DIR"/A[0-9]*.md; do
	[ -n "${A:-}" ] && [ "$a" = "$A" ] && continue
	grep -xF "$a" "$TMP/changed.txt" >/dev/null && bad 8 "S284 changed another amendment, $a"
	while IFS= read -r line; do
		[ -z "$line" ] && continue
		sum=${line%%  *}
		f=${line#*  }
		[ -f "$DIR/$f" ] && [ "$(shasum -a 256 "$DIR/$f" | cut -d' ' -f1)" != "$sum" ] &&
			bad 8 "$f sealed by $(basename "$a") changed"
	done <<<"$(section "$a" Manifest | grep -E '^[0-9a-f]{64}  ')"
done

# --- Check 9: fence -----------------------------------------------------------------------------------
grep -vE '^(docs/v3/visual/shell-scoreboard/amendments/|docs/v3/VISUAL-DESIGN\.md$|docs/v3/FEATURES\.md$|docs/v3/backlog/|docs/v3/audit/|changelog\.d/|scripts/verify-S284\.sh$)' "$TMP/changed.txt" >"$TMP/fence.txt"
[ -s "$TMP/fence.txt" ] && bad 9 "outside the fence: $(tr '\n' ' ' <"$TMP/fence.txt")"
grep -E '^(test/|scripts/)' "$TMP/changed.txt" | grep -vE '^scripts/verify-S284\.sh$' >"$TMP/test-dir.txt"
[ -s "$TMP/test-dir.txt" ] && bad 9 "changes under scripts/ or test/: $(tr '\n' ' ' <"$TMP/test-dir.txt")"
git cat-file -e "$BASE:scripts/verify-S284.sh" 2>/dev/null && bad 9 "scripts/verify-S284.sh existed before S284 (it may only be created)"

report "verify-S284"
exit $?
