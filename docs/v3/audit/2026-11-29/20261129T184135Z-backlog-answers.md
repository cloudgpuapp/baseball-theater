## 2026-11-29 — backlog review answers (2026-11-29)

| | |
|---|---|
| Entry | owner's answers to the 2026-11-29 backlog review — part of finishing that review, not new drift |
| Captured (UTC) | `2026-11-29T18:41:35Z` |
| HEAD at capture | `b65bcbdb` (tree dirty) |
| Applied in | the commit that adds this entry |

**Answers and what was applied**

The owner's answers, on 2026-11-29, to the fourteen questions of the design intake of game-rooms A9 and shell-scoreboard A19 (ledger fragment `20261129T173702Z-backlog-review.md`; A9-Q14 was asked when the pre-PR review's fix plan found Q11 left one case open). That fragment's "Thirteen owner questions (A9-Q1 to A9-Q13 …) hold S202, S203, S204, S267 and S268 from `doing`" no longer holds: every question is answered and applied here, and no story waits on the owner. Verbatim:

- A9-Q1 (S203 AC 8, AC 9): "Stay removed (Recommended)"
- A9-Q2 (S202 AC 4): "Stay removed (Recommended)"
- A9-Q3 (S268 AC 6, AC 7): "A5 stands (Recommended)". No story is queued yet to correct the shared `split-visuals` status art that draws `Bot 7th · 1 Out`; frame note 00 asks the next review to weigh one.
- A9-Q4 (S202 AC 1): "Every column (Recommended)"
- A9-Q5 (S202 AC 3): "Keep width, scroll (Recommended)" (the option read: "Each column stays as wide as in a nine-inning game, and the line score scrolls sideways, as it does today.")
- A9-Q6 (S202 AC 2): "Stay in view (Recommended)"
- A9-Q7 (S202 AC 2): "Above the strip (Recommended)"
- A9-Q8 (S203 ACs 1 and 4): "Opens its at-bat (Recommended)" (the option read: "Opening it shows the same pitch view as the batter's row. In the inning view it sits in game order, just before the at-bat it interrupted.")
- A9-Q9 (S267 AC 5, note): "Browser loads MLB's (Recommended)" (the option read: "The fan's browser loads MLB's headshot by player id from MLB's image server, as Videos already loads MLB's thumbnails. Nothing shows offline or if it fails. Caveat: BT builds the image address itself, so if MLB changes it, only the fallback catches it.")
- A9-Q10 (S267 AC 1): "Game total, as built (Recommended)"
- A9-Q11 (S204 AC 7): "Keep it closed, don’t open new pitches either (remember that the user prefers the newest pitch closed until they open the newest pitch again)". This is the one answer that differs from the recommendation; S204 AC 7 adds the Closed state.
- A9-Q12 (S268 AC 5): "\"–\" and the note (Recommended)" (the option read: "A5's treatment, \"–\" and \"Hidden with scores\", at the status card's height.")
- A9-Q13 (S268 AC 4): "Cards move up (Recommended)" (the option read: "The left column starts with the pitcher and batter cards; the status card stays top right.")
- A9-Q14 (S204 AC 7): "Only leaving the room (Recommended)" (the option read: "Their closed choice holds across new batters; leaving the Live room and coming back (or opening the newest pitch) brings back the newest-open default.")

Applied in the same change as the pre-PR review's fixes, recorded as `--review` edits of S202, S203, S204, S263, S264, S266, S267, S268 and S269. Each "depends on A9-Qn" mark became the settled rule, quoting the answer, and each "Waits on the owner" paragraph was removed. Beyond the answers, the fixes from the pre-PR review are not drift either: they correct this review's own text before it merges.

A correction to that fragment's "A9: ownership" line: "9 owned but re-scoped" counts A9 items, and the list after it names their ACs.
