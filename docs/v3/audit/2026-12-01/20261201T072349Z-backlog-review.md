## 2026-12-01 — backlog review (`amended`)

| | |
|---|---|
| Entry | backlog review pass |
| Captured (UTC) | `2026-12-01T07:23:49Z` |
| HEAD at review | `28c2a00a` (tree dirty) |
| Trigger | review tracker 7/7 (focused, mid-run): S284 ratified shell-scoreboard A20; S282's AC 3 no longer holds |
| Stories `done` since last review | S268, S283, S284 |
| In flight | S285 |
| Turn-cap hits read | none |
| Verdict | `amended` |

**Findings / amendments**

**Focused mid-run review** (run R20261128T131047Z, `.claude/skills/run-backlog/SKILL.md` step 2, "Reviews inside a run"), not a full sweep. The tracker's focus, verbatim: "S284 moved the shared footer and rail into the sidebar (the shell S282 and S264 build on); S282's AC 3 (0-pixel-vs-sealed-PNG proof) no longer holds against merged code — a next item's AC wrong against what merged. Focus: (1) S282 AC 3 — the new before/after byte-identity wording vs post-A20 footer/rail and sealed A20 PNGs, and whether its pending owner question covers it; (2) S285's scope and ACs vs merged S284 shell (neither duplicates nor reverts it); (3) S264's dependency on S282 and whether its fence touches footer or rail; (4) whether S283/S284 left any Source or Baseline line stale. Don't reread S237/S234/S235 unless a check reaches them. Triage #853-#855, #863." Plus the next 3 `todo` (S264, S258, S259). S270, S272, S273, S276 and S281, rewritten since the base, were rewritten to apply owner answers and amendment numbering (their records' reasons: S270 "the next free number (A21 or later)", S272 "(A10 or later)", S273 "game-rooms A12 or later, game-shell A11 or later", S276 "the reel reads both broadcasts' answers", S281 the owner's "Not clean (Recommended)"); left to the run's end full review. S237, S234, S235 not reread.

query: seed backlog --since 9022d16c → S264, S270, S272, S273, S276, S281, S282, S283, S284, S285, S258, S259, S253, S81, S202, S203, S204, S271, S232, S236, S274, S275, S263, S277, S278, S280, S92, S91, S256, B849, S237, S228, #863, #855, #854, #853, B850, S268, S234, S230
query: issues --since 2026-12-01T01:02:22.000Z → #863, #862, #861, #860, #859, #855, #854, #853, #850, #849, #824, #810, #807, #806, #790, #782, #762, #716, #713, #709 (as of 2026-12-01T07:09:44.000Z)
query: item S282 → S282
query: item S285 → S285

## Focus 1: S282's AC 3 rewording against the post-A20 footer and rail (S282 parked with owner questions pending: findings to the overseer, its text not edited)

Read: S282's newest text record; `.run/reports/S282-ac3-edit-body.md` (changes only AC 3's reach sentence); `.pending/needs-input.md` "S282 AC 3" and "Ratify S282"; `.run/reports/S282-check5-reword.sh`; the S282 worktree's game-shell A9 and game-rooms A11 at `43f9aa69` (## Components and "Against the sealed PNGs"); A20 ## Components ("`game-topbar` (236:3345, 126 instances) is not edited, so the always-shown top bar appears on no other frame"); A8's and A10's digest sentences (identical, so "A8's form" fits both amendments).

- **The wording holds against A20's footer and rail.** A20 shrank `site-footer` (A11's sealed sources are 183px taller, the footer A20 removes; A8's dialog frames 108/183px taller from a crop) and added More and the foot to `nav-rail` (A11 desktop: 2117 px at x 24–215). The proposed text attributes exactly those ("a named change made outside S282 (shell-scoreboard A20, ratified 2026-12-01, or a crop after sealing)"), the amendment's own state, and anti-aliasing (68/69/68 px, max channel 15/255). The pending question covers the pixel proof.
- **S282-F1 (checklist 24).** "each frame placing a component it edits, exported at 1× … just before the edit and just after it, is byte-identical" includes the amendment's own new frames (`video-player-savant-away-only-*`, `plays-savant-away-only-*` place `video-player` / `savant-video-entry`), which have no "before" export; A9's reach lists 34 frames, none its own. Breaking input: a literal reading asks for a before-export of `video-player-savant-away-only-mobile`. Fix: "each frame outside the amendment's own placing a component it edits". Not in the pending question; fold into the prepared body before the owner answers.
- **S282-F2 (checklist 21/25).** "compared with the sealed PNG it copies" names no area, while after A20 the live frames are shorter than the sealed PNGs; A9/A11 compare "over the live frame's area", which the AC should say, or a count over the sealed PNG's extra 183 rows is an equally valid reading. Same handling as F1.
- **S282-F3 (checklist 11, rule 18; not covered by either pending question).** A20 overrides game-shell's "The game view's header is the top bar alone." and A17's "no menu button shows": phone and tablet game pages always show the app's top bar above the game's. A11's `plays-savant-away-only-mobile`/`-medium` copy A10's frames (game top bar alone) and A9's dialogs sit over the same page; neither mentions A20's top bar (grep "top bar": none). Ratified after A20 they would be the newest ratified phone game-page frames without it. Breaking input: S264's 390px capture after S285 shows the app header; against A11 it reads as a mismatch, or a builder reads A11 as reverting A20. Recommend one ## Interpretation line in each before ratification: the shell around the entry and dialog is A20's (no footer; More and the foot in the rail; the app top bar above the game's on phone and tablet game pages), which these copied frames don't draw, and they override nothing of A20.

## Focus 2: S285 against the merged S284 (in flight: findings to the overseer, not edited)

Read: S285's newest text record; A20 (## Rules, ## Interpretation, ## Components, frame table); S284's text (answer (c), **Baseline:**); `web/src/layout/AppShellLayout.tsx` 64–234; `AppShellLayout.test.tsx` 245–265; `GameTopBar.tsx:84` (a `<header>` inside `<main>`, not a second banner landmark); `e2e/flows/` (`changelog-modal.spec.ts`, `mini-player.spec.ts`, `plays-innings.spec.ts`, `game-topbar-border.spec.ts`). S285 neither duplicates S284 (design only; `git diff --stat 9022d16c..HEAD -- web/src` touches only the legal page) nor reverts it. It misses three of A20's rules:

- **S285-F1 (answer (b); checklist 30, 26, 16).** `AppShellLayout.tsx:213` draws `{gameRoute ? null : <AppHeader … pointer={desktop ? null : pointer} />}`; A20 ("Ratify A20, top bar always") needs the app header on game routes at mobile and medium above the game's top bar, desktop unchanged. AC 2 only says the foot and More "are reached as S284's answer (b) says", untested. Traps: `AppShellLayout.test.tsx:247` ("game route on mobile: no app header": no banner, no "Open navigation") must flip; dropping the `gameRoute ? null :` guard alone hands `pointer` to the burger on game routes, which A20's ## Interpretation rejects ("keeps A17's notice as ratified … aiming A9's pointer at the menu button there … was not chosen"), so the pointer and `UpdatedNotice` (line 222) would both show. Recommend an AC 2 sentence and RTL: on `/game/:pk` at mobile and medium the banner with the burger renders above the game page and opens the drawer with More and the foot; no pointer on it while A17's notice shows (`changelog-modal.spec.ts`, S193, still passes); desktop game routes draw no app header; the shell comment (lines 73–74, 89, "Game routes draw no app header") updated under AC 8 (`comments:stale` sees symbols, not this prose).
- **S285-F2 (answer (c); checklist 11, 18).** S284's answer (c) is "Leave the page as it is": no marker, no page edit. S285's Gap ("MLB's video credit line moved to the Attributions page, as S284's answer (c) places it"), Impact ("MLB's video credit is on the Attributions page"), AC 1's "(AC 5 puts it inside the Attributions page's `<main>`)", AC 5's heading and Depends-on ("the Attributions page with the credit") still say it moves. AC 5's fallback keeps the grader right, but the Impact feeds the changelog. Recommend: the credit sentence goes with the footer and the page keeps its approved words (its Video section already thanks MLB Advanced Media); drop AC 1's parenthetical.
- **S285-F3 (checklist 3).** A20 `menu-more-expanded-signed-out-mobile`: "Your Data is left out". AC 3's sentence ("for a signed-out visitor as S284's ratified amendment says, its reading being left out, as A14 had it") is garbled and its RTL has no signed-out case. Recommend: "Your Data is left out of More for a signed-out visitor (A20 ## Interpretation)", with an RTL case.

## Focus 3: S264 against S282, and its fence

- Depends on S282 through `design: [S263, S282]` and its **Design:** line; S282 is `blocked`, so S264 can't go to `doing` (rule 18). AC 1(g)/(h) and AC 8 build "S282's ratified amendments … unless their ratified text says otherwise", consistent with A9/A11 as drafted (Home first, Away when only Away's found; Not yet when either answer is `not-yet`).
- Fence: `web/src/` covers the shell, but no AC touches footer, rail or header; AC 8's credit is the player's (`Broadcast video from MLB, via Baseball Savant`). **Amended:** AC 10 captures A10's, A8's and S282's frames, which draw A14's footer, the pre-A20 rail and no app top bar on phone game pages, while S285 (103.182, before S264's 103.2) builds A20; AC 10 now judges only the Savant entry, player block and failed state, the shell listed as expected differences (owner, 2026-10-28: "Judge only the story's own parts", as S74 and S153 carry it). The Depends-on note "and the footer's credit, which its credit joins" became untrue with A20 (checklist 30); corrected.

## Focus 4: Source and Baseline lines after S283 and S284

- S283 Source "Feature: Site footer"; S284/S285 "Site footer; Update / change log UX; Live marker": all three FEATURES rows exist and name A20 (FEATURES:105 "Until A20 …"; :106 "ratified as shell-scoreboard A20 … *"Ratify A20, top bar always"*"). Not stale (and Source lines are the parity review's).
- S283's **Baseline:** ("the footer's credit line stays as it was") and S284's (A20, 30 sealed frames, top bar always, "S285 builds it") are true at their commits; frame note 01 row 12 (`SiteFooter` still at HEAD) and row 19 (A20 with the owner's words) match HEAD; S268, done since, has its row and Baseline line. None stale.

## Check 1: coverage

- The sixteenth review's queue: #849/#850 (B849 accepted at 121.094; B850 done); S264's `gamePk` bound (present in AC 7); the two duplicate-constant findings (filed as #854, #855; triaged below). The newest parity review (2026-11-30T165100Z) queued "none".
- A20's answer (b) has no AC that builds and tests it (S285-F1); passed to the overseer, since S285 is A20's builder, not a new story.
- No open bug lacks a fields block (only #849, accepted).

## Check 2: ground truth for the next three

- **S264** (`todo`, 103.2): every path its ACs name exists at HEAD (`functions/src/test/counting-repos.ts`; `packages/domain/src/clip-views.ts`, `CLIP_VIEW_GAME_PK_MAX = 2147483647` at :76; `functions/src/services/polite-fetch.ts`; `functions/src/adapters/http/user-agent.ts` (`REFUSAL_STATUSES`, `path` :33); `user-agent-law.test.ts`; `baseball-copy.ts`; `functions/src/deploy/build-inputs.ts`; `web/src/pwa/options.ts` (`RUNTIME_CACHED`, `isRuntimeCached`); `sw.ts`; `functions/src/handlers/cache-control.ts` (`CACHE_LIFETIME_FLOOR_MS`, `STALE_WHILE_REVALIDATE_S`); `plays-room.ts` (`runsOnRow` :74); `pitch-outcome.ts`; `types.ts`; `LiveRoom.tsx`; `PlayerActions.tsx`; `video-quality.ts`; `player-links.ts`; `backfill.ts`; `data-classification.ts`; `SAVANT-DATA.md`; A10; A8); the five workflows exist. Depends on S253, S81, S202, S203, S204: all `done`; design S263 `done`, S282 `blocked`: not startable. Turn cap 17 holds (AC 10's clause adds no work).
- **S258** (`todo`, 121.032): depends on S256 (`blocked`, the owner's provider answer): not startable. Scope path exists. Its Settings frames reuse A3–A6, whose live instances now carry A20's shell; AC 4 asks no reach proof, so nothing to prove. Turn cap 7 holds.
- **S259** (`todo`, 121.033): depends on S256 and S258, neither `done`; design S258. No path it names changed since the base (`git diff --stat 9022d16c..HEAD -- web/src packages functions/src`: test PGlite wrapper, `worker.workerd.test.ts`, the legal page). Turn cap 13 holds.

## Check 2b: review-class checklist

- **S282** (inserted): 11 (contradiction with A20's top bar, F3); 21/25 (the compared area, F2); 24 (own frames, F1); 34 (the owner's example name in AC 2 matches the `/pending` option text in its **Owner** block); 27 (the prepared body changes AC 3 only, the rest whole).
- **S285** (inserted, in flight): 30 (footer credit removed vs AC 1's parenthetical and S264's note, F2); 26 (A20's pointer exception on game pages, F1); 3 (signed-out More, F3); 16 (`comments:stale` misses prose, F1); 22 (More never in storage: AC 3's `Storage.prototype.setItem` spy, holds).
- **S283** (inserted, done): 34 (Photos words "Approve as drafted" in Baseline and `legalText.ts`); 27 (Baseline whole).
- **S284** (inserted, done): 17 (Baseline names the frames and words as A20 has them); 28 (FEATURES' three rows carry the answers).
- **S264**: 30 (footer credit note, amended); 11 (AC 10 vs A20, amended); 12 (`CLIP_VIEW_GAME_PK_MAX + 1` → 404 with 0 round trips; now follows group `pg-integer-bound`'s name); 7 (AC 12's request budget unchanged since the tenth review's L19 check); 2 (the refusal pause's end stored, AC 12).
- **S258**: 13 (Patreon's answers untrusted until AC 1's documented check); 23 (Patreon may not show a former tier: AC 1's fallback wording); ADR-028 (AC 2(b)'s keyed hash as an owner amendment).
- **S259**: 2 (OAuth `state` across the redirect, in its turn cap); 1 (a claim interrupted mid-grant: AC 4 "never apart from its claim"); ADR-028 (AC 3: manifest, download, deletion).

## Check 3: order

- Arrived since the last review: S282 (103.195, just before S264, which waits on it), S283 (103.185, done), S284 (103.18, done), S285 (103.182, in flight). The coordinator's placements hold. B849 stays 121.094 (just ahead of S237); #854 joins its group at 121.0941. No arguable order; no `/pending` question.
- S264 waits on S282's ratification and its own answers (a)–(e); S258/S259 on S256; the next startable after S285 lie lower (S237, the group).

## Duplication sweep (ADR-025)

Code since the base (`git diff --stat 9022d16c..HEAD -- web/src packages functions/src`): `functions/src/test/pglite-server.ts` (+204, B850's wrapper) and test, `worker.workerd.test.ts`, `web/src/pages/legal/attributions.md`, `legalText.ts`, `LegalPage.test.tsx`. Searched `readInt32BE|readUInt32BE` in `functions/src`, `scripts`, `tools`, `e2e`: the wrapper is the only protocol framing in `functions/src` (the scripts' hits read PNG headers). Duplicates, both filed: `PERSON_ID_MAX` (`packages/domain/src/player-links.ts:114`) and `CLIP_VIEW_GAME_PK_MAX` (`clip-views.ts:76`), both 2147483647 (#854, now group `pg-integer-bound`); the pitch-types ladder's `24 * HOUR` (`packages/domain/src/cache-lifetime.ts:76`) beside `PLAYER_DAILY_FIGURES_CACHE_CONTROL` (`functions/src/handlers/cache-control.ts:145`, = the profiles' 86400) (#855, kept).

## Personal-data sweep (ADR-028)

Stories: S264 (its check's table holds `gamePk`, `playId`, feed, no person; labelled `none` with a copy rule, AC 12; its `upstream-refused` line drops the path); S285 (More in component state only, AC 3; no new log line or browser key); S282, S284 (designs); S258 (AC 2(b): a kept keyed hash is an owner amendment to ADR-028); S259 (AC 3). Code since the base: test-only wrapper and legal text; `git diff 9022d16c..HEAD -- functions/src | grep '^+.*console\.'`: none. None found.

## Issue triage

triage: since 2026-12-01T01:08:53Z → #863, #855, #854, #853, #849 (as of 2026-12-01T07:18:26Z)

- #853 keep: holds at HEAD: `extractDuePlayerFacts` stamps `const at = now.toISOString()` at the run's start (`functions/src/services/player-facts.ts`), and the upsert writes `extracted_at = COALESCE(excluded.extracted_at, …)` (`functions/src/adapters/postgres/repos.ts:1612`); only a run outliving its 5-minute lease with no re-claim reaches it, never observed. No open bug shares `player-facts.ts`; worth doing beside S237, which reads the watermark it can leave stale.
- #854 group: accepted as a bug into `pg-integer-bound` with B849 (below).
- #855 keep: holds: `PITCH_TYPES_CACHE_LIFETIME_LADDER` filters at `24 * HOUR` (`packages/domain/src/cache-lifetime.ts:76`) while the settled lifetime is the separate 86400 of `PLAYER_DAILY_FIGURES_CACHE_CONTROL` (`functions/src/handlers/cache-control.ts:145`); they agree today, nothing wrong yet, and no open bug touches the ladder.
- #863 keep: B850's wrapper (`functions/src/test/pglite-server.ts`, holding a connection's extended-protocol messages through Sync) holds and CI relies on it; reporting upstream is a write to an outside project, the owner's to send, and changes nothing in BT until the library changes.
- group pg-integer-bound (decided): B849, accept #854 as bug (priority 121.0941) — `packages/domain/src/clip-views.ts` (`CLIP_VIEW_GAME_PK_MAX`), `packages/domain/src/player-links.ts` (`PERSON_ID_MAX`), `functions/src/handlers/api.ts` (the game routes B849 bounds; the pitch-types check at :779); one pass because B849's fields already planned "a route-neutral name in packages/domain/src/clip-views.ts", so naming the bound once while bounding the game routes with it is the same edit, with no owner decision between them. #854 no test: it changes no behaviour (2147483647 stays; `openapi.test.ts` keeps checking the spec's `@maximum`); B849's regression test covers the bound.

Calls: done 0, moot 0, keep 3, story 0, ideas 0, group 1 (one group decided, one enhancement accepted as a bug).

## Findings for the overseer (not edited)

- **S285** (in flight): F1 (answer (b): the app header on phone and tablet game routes with no pointer on its burger; `AppShellLayout.test.tsx:247` flips; comment lines 73–74/89), F2 (answer (c): the credit is dropped, not moved; Gap, Impact, AC 1's parenthetical, AC 5's heading, Depends-on), F3 (signed-out More leaves out Your Data, with an RTL case).
- **S282** (parked, AC 3 edit waiting on the owner): F1 and F2 tighten the prepared AC 3 body (own frames excluded; compared over the live frame's area) before the owner is asked; F3 adds an ## Interpretation line to A9 and A11 on A20's top bar before ratification. The "S282 AC 3" question covers the pixel proof only, not F3.

## Verdict

`amended`: S264 (AC 10's judged parts, the Depends-on note, AC 7's bound name) and B849 (group `pg-integer-bound`). Nothing blocks the next starts; no owner question added.
