## 2026-11-29 — backlog review (`amended`)

| | |
|---|---|
| Entry | backlog review pass |
| Captured (UTC) | `2026-11-29T17:37:02Z` |
| HEAD at review | `6ca4579a` (tree dirty) |
| Trigger | design intake: game-rooms A9 (S201, #777) and shell-scoreboard A19 (S265, #778) |
| Stories `done` since last review | S108, S201, S265 |
| In flight | S253 |
| Turn-cap hits read | none |
| Verdict | `amended` |

**Findings / amendments**

Design intake of game-rooms A9 (S201, ratified 2026-11-29, #777) and shell-scoreboard A19 (S265, ratified 2026-11-29, #778), in one review (the coordinator's direction). A9: two independent reviewers (`.run/reports/intake-A9-reviewer-a.md`, `-b.md`, main checkout, git-ignored), merged here by the `design-intake-merger`. A19: the merger alone, at the coordinator's request after S265 merged mid-review. Neither reviewer had Figma tools; component claims rest on A9's node ids and the sealed PNGs, which the merger viewed (`plays-innings-mobile`, `plays-scoring-grouped-mobile`, `plays-atbat-medium`, `live-newpitch-medium`).

```
query: issues --since 2026-11-29T03:45:37.000Z → #772, #752, #715, #702, #457, #240 (as of 2026-11-29T17:06:32.000Z)
query: seed intake --since fd4885cc → S2, S3, S5, S10, S19, S40, S41, S59, S60, S64, S66, S68, S69, S70, S71, S73, S74, S75, S83, S91, S97, S106, S109, S142, S153, S154, S201, S202, S203, S204, S210, S211, S232, S236, S264, S108, S265, S263, S93, S67, S161, S171, S81, S253, S231, S235, B752, docs/v3/visual/game-rooms/amendments/A9.md
query: seed intake --since fd4885cc → S2, S3, S5, S10, S19, S40, S41, S59, S60, S64, S66, S68, S69, S70, S71, S73, S74, S75, S83, S91, S97, S106, S109, S142, S153, S154, S201, S202, S203, S204, S210, S211, S232, S236, S264, S6, S20, S28, S39, S61, S67, S79, S108, S111, S125, S134, S135, S138, S148, S149, S170, S171, S193, S265, S263, S93, S161, S81, S253, S231, S235, B752, docs/v3/visual/game-rooms/amendments/A9.md, docs/v3/visual/shell-scoreboard/amendments/A19.md
```

The issues line has the earliest `as of` among the seeds: reviewer A's, 17:06:32. Reviewer B's (17:06:33) and the merger's (17:16:30 and 17:27:38) list the same six issues. The second seed line is the merger's, run after fast-forwarding to `6ca4579a` (S265's merge). Every story it adds is `done` or `superseded`.

## A9: inventory

- **Screens:** 24 sealed frames; reviewer B checked every manifest SHA-256. They show:
  - the Plays inning view with the 5th chosen, at mobile, medium and desktop, plus the mobile strip pinned and at rest;
  - the same with Hide Scores on;
  - Runs grouped by half-inning, shown and hidden;
  - the opened at-bat with no pitch chosen and with pitch 3 chosen, at three pairings each;
  - Live on the default, at three pairings, and kept on an older pitch, at mobile.
- **Components:**
  - `linescore` 234:2385, shared with Box;
  - `inning-picker` 786:16917 (Column | Strip);
  - `play-row` 500:4714;
  - `pitch-view` 788:17889 (Stacked | Split × None | Chosen), with `Headshots`, `Live status` and `Win probability` properties;
  - `matchup-cards` 795:17849;
  - `side-top-view` 787:16943;
  - `pitch-accordion-row`, with a dimmed state;
  - `split-visuals` 138:925, now Scores=Shown | Hidden, its constraints edited and byte-identical where it is placed at full size.
- **States:**
  - an inning chosen, or Runs (Runs marks no column);
  - Hide Scores: score and runs read "–" together, and descriptions stay;
  - the strip pinned, or at rest;
  - no pitch chosen (every flight drawn, Animate off), or one chosen (the others dimmed in the list and the zone, and its flight alone);
  - Live on the default, or kept;
  - the side-and-top view open (Plays, Live mobile) or closed (Live medium and desktop);
  - a mid-at-bat scoring row (`Wild Pitch`).
- **Settings (§5a):** Hide Scores only.
- **Data:**
  - These exist: the row's title and description, the pitcher, pitch count, outs and score (`scoreAfterLabel`). Runs per row are derived (S203).
  - The mid-at-bat scoring event is **missing**: `functions/src/mappers/live.ts` keeps only `isPitch` events.
  - `pitcherLine` has no balls.
  - Nothing builds a headshot address (the merger's `grep -rln mlbstatic web/src packages functions/src` finds none).

## A9: ownership

There are 30 items, by reviewer B's count (A counted 27, merging Live's rows):
- 13 owned as written;
- 9 owned but re-scoped: S202 ACs 1–3 and 6, S203 ACs 1–3, S204 ACs 1, 2, 4 and 5;
- 8 unowned or undrawn, now S266, S267 and S268, and owner questions A9-Q3 and A9-Q11 to Q13.

ADR checks:
- ADR-023: the strip's `env(safe-area-inset-bottom)` (S202 AC 2).
- ADR-024: Live's choice stays local UI state (S204's note).
- ADR-025: balls, runs per row, the row timeline, the long half-inning label and the headshot address are each one domain function. There is one `Linescore`, one `PitchView` (S204 AC 6), one row component (S203 AC 3), and one `WinProbabilityLine` (S268 AC 3).
- ADR-026: render counts and `pnpm size` (S204 AC 8, S268 AC 8).

## A9: inserted stories

- **S266 (103.115): a run that scores during an at-bat is kept as its own play event.**
  - Evidence: the mapper drops non-pitch events, which `packages/mlb-api/src/parse.ts` already parses, and no fixture holds a scoring action (both reviewers scanned `fixtures/raw/`).
  - Data only, so no Design line. Source: Game → Plays + pitch detail. No dependencies.
- **S267 (103.125): the pitcher and batter cards.** A band, the name at full width, the count as `94 P (61 S / 33 B)`, both cards one height, and headshots in Live.
  - Evidence: `MatchupCards.tsx` reads `55 Pitches (35 S)`, and `pitcherLine` has no balls.
  - Design: S201. Source: Game → Plays + pitch detail; Game → Live play / linescore context.
  - Depends on S81. Waits on A9-Q9 and Q10.
- **S268 (103.135): Live's chart and status card side by side atop the pitch view at medium and desktop, at one height.**
  - Evidence: both cards are `w={320}` (`WinProbabilityCard.tsx`, `LiveStatus.tsx`), the chart is a fixed 300 × 150, and both sit in a right column (`LiveRoom.tsx`).
  - Design: S201. Source: Game → Live play / linescore context.
  - Depends on S204 and S81. Waits on A9-Q3, Q12 and Q13.

## A9: re-scoped stories

- **S202** (turn cap 7 → 8):
  - AC 1: the chosen column is marked, none while Runs is chosen; every column is a target (A9-Q4).
  - AC 2, rewritten: Playwright at 390 × 844, pinned (the strip's bottom equals the viewport's ±1px) and at rest (the strip's bottom at or above the footer's top, with the footer and the last row uncovered). Also the left column at 768 and 1200, sideways scrolling, the safe-area inset, sticky (A9-Q6), and the floats above the strip (A9-Q7).
  - AC 3: measures twelve equal columns and the 56px team column, in Plays and Box, at 390, 768 and 1200; extras per A9-Q5.
  - New AC 4: B433's hidden header stays (A9-Q2).
  - AC 6: names its eight frames, plus a `box-mobile` capture mapped in `frames.json`.
  - The stale B433 note is replaced, and "part (a)" removed.
- **S203** (turn cap 8 → 9; now depends on S266):
  - AC 1: a row timeline, `runsOnRow` over it, and `scoringRowsByHalfInning`, which replaces `scoringPlays`' filter for Runs.
  - AC 2: "Bottom" with the team's full name, through one function beside `halfInningLabel` (`inning.ts` writes `Bot`).
  - AC 3: one row component; the pitcher in full, the count and outs, and the score in both views; runs before the score; B422's play button kept.
  - New AC 4: the action row (A9-Q8).
  - AC 6: Hide Scores settled (the descriptions stay).
  - New AC 7: no inning heading (A9-Q1).
  - AC 8: names twelve frames.
- **S204** (turn cap 8 → 10; now depends on S267):
  - AC 1: Animate is disabled with no pitch chosen (today `open ?? newest`); the conditionals are gone.
  - AC 2: the list rows dim, and the side-and-top view draws only the chosen pitch's flight.
  - AC 3: the two labels.
  - AC 4: the split at 768 and 1200, with the 326px column and `PITCHES · newest first`; `maw={420}` removed.
  - New AC 5: the ratified pitch row. S64's grid RTL test is replaced; S64's grader is frozen at its commit.
  - New AC 6: one `PitchView` for both rooms.
  - New AC 7: Live's arrival rules, each path tested; the mobile heading removed; closing per A9-Q11.
  - AC 8: budgets. AC 9: names eight frames.
- **S263:** AC 1(a) also asks about the `Wild Pitch` row's own video. AC 2 says A9's Live frames are reached through the shared instances.
- **S264:** a note that S268 joins its `depends_on` if S263's AC 1(a) puts the video in Live, and that an action row's `playId` comes from S266.

## A9: the reviewers' disagreements and their resolution

1. **Who owns Live's behaviour.**
   - A: S204 shrinks to "both rooms render one `PitchView`", and NEW-C owns Live's default, dimming, arrival rules, mobile order and all `live-newpitch-*` frames.
   - B: S204 keeps the arrival paths and Live mobile; C takes only medium and desktop.
   - **Resolved for B.** Once `LiveRoom` renders `PitchView`, its #522 rules (`LiveRoom.tsx`) must move in the same change or Live regresses on `stage`. They are tested in S204 AC 7, and S268 keeps the medium and desktop cards.
2. **Live mobile's "Pitch sequence" heading and the closed side-and-top default.** A put them in NEW-C. They go to S204 AC 7, with the rest of Live mobile (follows from 1).
3. **The pitch row's key-value detail.**
   - A: S204 conforms the row.
   - B: it goes in NEW-C's AC 4.
   - **Resolved: S204 AC 5.** S204's own `plays-atbat-pitch-desktop` frame draws the key-value detail, and the row is one shared component.
4. **Whether to ask before conforming the pitch row.** Both reviewers asked (A Q9, B Q8), both recommending "conform".
   - **Resolved without a question.** A5 and A9, both ratified, draw the row, and the merger found no design-match waiver in the ledger (`docs/v3/audit.jsonl` and `AUDIT.md` searched for a speed or pitch-row waiver). Rule 18 builds to ratified frames.
5. **Whether S204 depends on, or only prefers after, the cards.** A: prefer after. B: depends. **Resolved for B:** all eight frames S204 is judged against draw the new cards.
6. **The field's name.** A: `actions`. B: `runnerEvents`. **Resolved: `actions`,** after MLB's `type: "action"`; the reuse check may still rename it.
7. **Box's design match.**
   - A: measure it, or map it in `frames.json`.
   - B: a mapped Box capture.
   - **Resolved: both.** S202 AC 3 measures Box, and AC 6 adds a `box-mobile` capture mapped to `plays-innings-mobile.png`.
8. **Live with no win-probability data.** A decided it in NEW-C AC 6; B asked. **Resolved for B:** the state is undrawn, so it is A9-Q13 (rule 18), with A's layout as the recommendation.
9. **Questions only one reviewer raised.** Unplayed columns (B only) and extras, the sticky picker, the action row's opening and the pitch count (A only) are all kept as questions: each is undrawn, or a frame against an owner rule.
10. **S264's dependencies.**
    - B: add the cards story.
    - A: add NEW-C only if Live offers the video.
    - **Resolved:** the cards reach S264 through S204, so no edit. S268 is conditional, recorded as a note.
11. **S232 and S236 preferring after S268** (A only): **no edit.** At 121.45 and 121.46 they already come after S268 (103.135).
12. **S253 and S265, in flight.** Both reviewers found nothing, and the merger confirmed it:
    - A9 leaves the footer unchanged, and the `split-visuals` edit is byte-identical in A17's frames.
    - S202 AC 2 measures against the footer's box, whatever height S253 gives it.

## A19: inventory and build check

**What A19 draws:**
- three frames, `scoreboard-card-height-{mobile,medium,desktop}`;
- the `Rich Scoreboard Module` Live and Scheduled variants, edited;
- every card 126px tall;
- a live card's status on its R H E line;
- a scheduled card's status line the size of `FINAL`'s, with 8px under it (owner, 2026-11-29: "Make it 126px too");
- 95 sealed frames superseded, in those cards only.

**What is built, in `web/src/components/scoreboard/ScoreboardModule.tsx`:**
- Every phase gets one status box (`mih={20}`) and one 8px row gap.
- A live status is a `LiveIndicator` in that box, so a live card already has it on the R H E line. S108 built that, and the owner judged it matching.
- A scheduled card's status text is `xs`, like `FINAL`, but its rows hold the two-line `ProbableCell` where a scored row has R · H · E.
- No test compares card heights (searched `e2e/` and `web/src/`).
- The merger couldn't measure it: no Playwright browser in this session.

So this review adds **S269 (103.17)**:
- A Playwright spec pins live, final and scheduled cards to one height at 390, 768 and 1200px, with Hide Scores on and off.
- The build changes only if the measurement disagrees.
- Its design match is on A19's three frames. Design: S265. Source: Daily scoreboard by date.

**Open stories judged against frames A19 supersedes: none.**
- Every open item was searched for a scoreboard frame name, `shell-scoreboard`, `ScoreboardModule` or `Rich Scoreboard`.
- S231, S235 and S263 cite shell-scoreboard only as A17's ratification format.
- S253 (in flight) has no design capture.
- B766 is an enhancement outside this window.
- Every story the A19 seed adds is `done` or `superseded`.

## Checks 2, 2b and 3, on the amended backlog

The next three are S263 (103.1), S202 (103.11) and S266 (103.115).

### Check 2: ground truth at HEAD `6ca4579a`

- **S263:** S201 `done`; its scope paths exist.
- **S202:** `Linescore.tsx`, `PlaysPanel.tsx` (its `InningSidebar` is sticky at `top: 16`), `NoticeSlot.tsx`, `CornerPlayer.tsx`, `UpdatedNotice.tsx`, `e2e/flows/` and `e2e/design/` exist. S81 and S201 are `done`.
- **S266:** these exist: `functions/src/mappers/live.ts` (the `isPitch` filter), `packages/mlb-api/src/parse.ts` (`isScoringPlay`), `packages/domain/src/plays.ts`, `fixtures/raw/live-12048.json`, `functions/src/adapters/postgres/repos.contract.test.ts`, `openapi/bt-api.v1.json` and `web/src/api/generated/`. `pnpm api:spec`, `api:breaking` and `api:types` exist. Games are stored as a `jsonb` document (`repos.ts`), so the new field needs no migration.
- Turn caps were re-stated for the wider ACs.

### Check 2b: the review-class checklist, per story

- **S202** (items 3, 11, 12, 30, 34):
  - Old AC 1 said an unplayed column is not a control, against A9's "each inning's column".
  - A strip left static at the page's end passed old AC 2.
  - `w="100%"` with R, H and E still 24px passed old AC 3.
  - The safe-area inset (ADR-023).
  - The B433 quote was checked against `Linescore.tsx`.
- **S203** (items 3, 11, 18, 30, 34):
  - A wild pitch then a single gave the single 2 runs under the old `runsOnPlay`.
  - `scoringPlays` listed an at-bat marked `about.isScoringPlay` whose run came on an action.
  - `halfInningLabel` writes `Bot`.
  - The #526 quote was checked against issue #526's body.
- **S204** (items 10, 11, 18, 30, 34):
  - With `open ?? newest`, the Animate link is never disabled.
  - An unchanged `LiveRoom` passed old AC 5.
  - S64's grid test is replaced; its grader is frozen.
  - The Depends line holds only S81 and S267.
- **S266** (items 3, 5, 9, 21):
  - A stored game with no `actions` reads as none.
  - The generated `openapi/` and `web/src/api/generated/` files are inside the fence.
  - A non-scoring balk, passed ball or wild pitch is not stored.
- **S267** (items 13, 34): a headshot `error` leaves no broken image; the VISUAL-DESIGN quote was checked word for word.
- **S268** (items 5, 18): the no-data and hidden states are questions, not invented; `WinProbabilityLine` stays shared with S108's slot.
- **S269** (items 11, 26): a delayed start's wrapped reason grows on purpose (owner, 2026-11-23: "Its own line below (Recommended)", quoted in `ScoreboardModule.tsx`), so it is left out by name.
- **S263, S264** (items 10, 18): S268 is a conditional note, not on S264's Depends line.

### Check 3: the order

S263 103.1 → S202 103.11 → S266 103.115 → S203 103.12 → S267 103.125 → S204 103.13 → S268 103.135 → S253 103.15 (in flight) → S269 103.17 → S264 103.2.
- S266 can run beside S202, and S267 beside S202 and S203: their files don't overlap.
- Each foundation comes just before its first user.
- Both reviewers weighed folding S268 into S204 (a turn cap of about 11) and rejected it.
- The 13 questions hold S202, S203, S204, S267 and S268 from `doing`. S263, S266 and S269 can start now.

### Sweeps

- **Duplication** (ADR-025): S108's code since `fd4885cc` was checked: `web/src/pages/ScoreboardPage.tsx` (`scoreboardColumns`, `THREE_ACROSS_FROM`, `SimpleGrid type="container"`), `web/src/components/ViewState.tsx` and `ScoreboardPage.test.tsx`. It is layout only, with no derived value and no second component. None found.
- **Personal data** (ADR-028): S266 (play events), S267 (headshots fetched by the browser, nothing stored), S268, S269. None found.
- **Current baseline (rule 17):** frame note 01's scoreboard row names S108 AC 7's 1130px grid, and S265's merge updated it. No drift.

## Issue triage

triage: since 2026-11-29T03:53:34Z → none (as of 2026-11-29T17:34:35Z)

No open `enhancement` or `bug` issue changed since the last triage, and no bug is open, so there are no groups.

## For the parity review

- **FEATURES "Game → Plays + pitch detail"** doesn't say any of:
  - plays are led by what happened, with MLB's description;
  - batting-team headers in Runs;
  - a run scored during an at-bat is its own row;
  - a scoring play shows its runs;
  - an opened at-bat starts with no pitch chosen;
  - the line score's innings are clickable.

  It still says "A chosen inning shows only its half-inning headers (B526)", which A9's frames contradict until A9-Q1 is answered (checklist item 28).
- **FEATURES "Game → Live play / linescore context":** it doesn't say the newest pitch is open by default with the reader's choice kept, that Live uses the Plays pitch view, or that the chart sits beside the status card.
- **FEATURES "Hide Scores":** it names only the Runs view's score, but A9 also masks every row's score and the runs per row.
- **Headshots:** VISUAL-DESIGN allows them, but no FEATURES row names them (S267).
- **New Sources to confirm:** S266, S267, S268 and S269 (Daily scoreboard by date).

## Owner questions

Each is in `.pending/needs-input.md`, with the recommendation first.

1. **A9-Q1, Inning head** (blocks S203): "5TH INNING" is drawn, but #526 removed it ("the Plays view has an inning header and half-inning headers, but we don't need the inning header when an inning is selected."). Recommended: it stays removed.
2. **A9-Q2, TEAM label** (blocks S202): "TEAM" is drawn, but B433 removed it ("should not have the word team on it, that's unnecessary"). Recommended: it stays removed.
3. **A9-Q3, Live status** (blocks S268): "Bot 7th · 1 Out" is drawn, which A5 repealed. Recommended: A5 stands.
4. **A9-Q4, Unplayed inn** (blocks S202): should every column be a target, unplayed ones included? Recommended: every column.
5. **A9-Q5, Extras width** (blocks S202): in extra innings, shrink the columns or scroll? Recommended: keep their width and scroll sideways.
6. **A9-Q6, Picker stick** (blocks S202): should the desktop picker stay in view while the plays scroll? Recommended: yes, sticky.
7. **A9-Q7, Strip floats** (blocks S202): where do the notices and the corner player go beside the bottom strip? Recommended: above the strip.
8. **A9-Q8, Action row** (blocks S203): what does opening `Wild Pitch` do, and where does it sit? Recommended: it opens the at-bat it happened in and sits just above that at-bat's row.
9. **A9-Q9, Headshots** (blocks S267): where do they come from? Recommended: MLB's image, loaded by the browser by player id, showing nothing when offline or on an error.
10. **A9-Q10, Pitch count** (blocks S267): in Plays, the game total through that at-bat (owner, 2026-10-19), or that at-bat's pitches (the frame's "5 P")? Recommended: the game total.
11. **A9-Q11, Live close** (blocks S204): when the reader closes the open pitch in Live, what shows? Recommended: no pitch chosen, as in Plays.
12. **A9-Q12, Live hidden** (blocks S268): with Hide Scores on, what does the compact chart card show? Recommended: A5's "–" and "Hidden with scores", at the shared height.
13. **A9-Q13, No win prob** (blocks S268): Live on a computer with no win-probability data? Recommended: the cards move up, and the status card stays top right.

No question blocks S263, S266, S269 or an item in flight, so the verdict is `amended`, not `blocked`.
