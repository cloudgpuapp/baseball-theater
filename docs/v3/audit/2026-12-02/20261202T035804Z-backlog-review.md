## 2026-12-02 — backlog review (`amended`)

| | |
|---|---|
| Entry | backlog review pass |
| Captured (UTC) | `2026-12-02T03:58:04Z` |
| HEAD at review | `fec16e96` (tree dirty) |
| Trigger | the run's end (run-backlog step 6): full end-of-run review of run R20261128T131047Z |
| Stories `done` since last review | none |
| In flight | none |
| Turn-cap hits read | none |
| Verdict | `amended` |

**Findings / amendments**

**Full end-of-run backlog review** (run R20261128T131047Z, run-backlog step 6), in fresh context, in a worktree cut from `origin/stage` at `fec16e96`. It is not focused. It covers the seed, the next 3 stories, and every open item placed ahead of S176 during the run (the owner's 2026-12-01 prioritization rule, as a finding). It also covers what the planned backlog-repo move would invalidate, the parity review's end-of-run notes, and the issue triage. Nothing is in flight. S258 and S285 are parked on owner answers and not claimed.

query: seed backlog --since cff250c4 → S285, S286, S287, S288, S289, S290, S291, S264, S259, S237, S284, S283, S81, S92, S91, S258, S228, S176, S256, S177, S178, S253, S202, S203, S204, S276, S234, S233, S104, S230, S235, #899, #898, B894, #893, #892, #891, #890, B886, B874, B854, B849
query: issues --since 2026-12-01T23:02:45.000Z → #899, #898, #894, #893, #892, #891, #890, #886, #881, #880, #879, #878, #877, #876, #874, #862, #854, #849, #762, #716, #706, #704 (as of 2026-12-02T03:42:38.000Z)
query: next 60 → S264, S259, S237, S234, S235, S292, S231, S232, S236, S270, S271, S272, S273, S274, S275, S276, S277, S278, S279, S228, S176, S286, S287, S288, S289, S290, S291, S177, S178, S179, S180, S181, S182, S183, S185, S90, S186, S187, S188, S189, S190, S92, S91, S285, S258
query: text SiteFooter → S125, S142, S148, S154, S209, S253, S285 (only S285 open)
query: path web/src/layout/SiteFooter.tsx → none
query: text footer → open: S264, S270, S271, S285
query: text NavRail; text "Changelog button" → open: S285 only
query: text A20 → open: S264, S270, S271, S278, S285
query: item S264, S259, S237, S270, S271, S272, S273, S274, S275, S276, S277, S278, S279, S285, S292, S258, S231, S232, S176, S178, S190, S91, S289, S290, S291, S228, S186 (text through text-records newest)

## What changed since the eighteenth review (`cff250c4..fec16e96`)
No story flipped to `done`. These merged:
- B874 (#889, 10d50547).
- B849 with B854 (#896). It adds `PG_INTEGER_MIN`/`PG_INTEGER_MAX` in `packages/domain/src/api-routes.ts:271,274`, and the game routes check them at `api.ts:753`, `:782` and `live.ts:38`.
- B886 (#897): `claims.ts` passes its paths on stdin.
- B894 (#901): `deploy.yml` records a "no build changes" deployment.
- S258's checkpoint (#884), the grader only.
- The Discord move (#888): S286–S291 go to 122.01–122.06, on the owner's "Yes, move the Discord set".
- **S285's checkpoint (#885), which puts its code on `stage`.** `SiteFooter.tsx` and its tests are deleted, and the rail and drawer carry More and the foot. S285 stays `blocked` on the owner's design match (pending "S285 match" and "S285 drawer"). If the owner rejects the match, the fix round edits code that is already on staging.

## The owner's prioritization rule (2026-12-01), applied as a finding
Owner: *"the backlog reviews should be prioritizing things based on dependency relationships to existing items and my ruling as to whether they are or are not more important than some other thing"*.

The open items ahead of S176 (122) that were created during the run are S264, S270–S279, S285 and S292. The run started 2026-11-28T13:10:47Z, and issue creation dates were checked with `gh api`. The original items are S228, S231, S232, S234, S235, S236, S237, S258 and S259.
- **S264 (103.2): justified by an owner ruling.** Owner, 2026-11-28: *"I want to move the pitch video stuff up to the very top of the backlog"*.
- **S270 (121.47) and S271 (121.48): justified by an owner ruling.** Owner, 2026-11-29: *"End of this run's list"*. S271 also depends on S270.
- **S272–S276 (121.49–121.53): justified by an owner ruling.** Owner, 2026-11-30: *"End of this run (Recommended)"*, whose option read *"After the items already planned, before S176, like Best of."* S274 depends on S272. S275 depends on S272 and S274. S276 depends on S264, S273 and S274.
- **S285 (103.182): moot.** The coordinator placed it right after its design, S284. Its code merged in #885 and only the owner's match verdict remains, so its place holds nothing back.
- **S277 (121.54): not justified.** It was placed "as the coordinator was told for the owner's 2026-11-30 answers", with no owner words on order. Nothing depends on it, and it gates nothing.
- **S278 (121.55): not justified.** Same as S277. Only S279 depends on it.
- **S279 (121.56): not justified.** Its dependency places it after S278, but only S278's place puts it ahead of S176.
- **S292 (121.14): not justified.** It is the coordinator's placement. The owner's words rule what it does, not where it goes. S232 shows the counts S292 corrects, but S232 does not depend on S292 (S232 depends on S230 and S81, and its design is S231).

I re-prioritized none of them. Questions for the owner: "Order: S277–S279" and "Order: S292" (in the reply, in the pending format).

## The backlog-repo move: ACs it would invalidate (flagged, not acted on)
- **S264, work item 3 and its Gap.** They read `.run/reports/savant-video-options.md` §6 and `.run/reports/legal-savant-video.md`. Both exist only in the main checkout's git-ignored `.run/reports/`. The plan's S-C turns `.run/` into `runs/<run id>/reports/`, and `audit.sh run` deletes a run's reports when it ends. This run ends before the cut, so both files must first be copied somewhere durable and private: the backlog repository, never the public one, because they discuss the Savant key. Once that destination exists, S264's text needs the new path through `audit.sh edit`.
- **The S285 and S258 graders** (`scripts/verify-S285.sh:165,316`, `scripts/verify-S258.sh:78,204`). They call `text-records.ts newest` and `story_snapshot_status`. Both stories are parked across the cut, so they would be the first graders to finish under S-A's resolver. Finishing S285 before the cut (it needs one match verdict) avoids that.
- **S228.** Its scope (`scripts/backlog-vault/`, `CLAUDE.md`, the run-backlog SKILL, and AC 5's `HOT_FILES` in `claims.ts`, plus `verify-shadow.ts report`) is the set of files S-A and S-B rewrite and S-C moves. S228 already waits for its trial, so build it after S-A and S-B, or rebase it onto them.
- **Every open story.** The fences list `docs/v3/backlog/` and `docs/v3/audit/`, and the last AC says "its snapshot records `done`". The design-gate line also says "`pnpm backlog:check` enforces it". S-B's rules edit rewords these; no single story needs it.

## Check 1: coverage
- **Nothing builds the membership yet.** This is parity note 1, and the eighteenth review found the same gap. SUPPORT-MODEL's "What follows" lists the stories it needs, and no story, issue or text record owns any of them:
  - entitlements reshaped from `PatronTier`/`entitlementsForTier` to the membership
  - S209's stats-site choice made free
  - S215's staging tier override retired or re-valued
  - the membership's design and build
  - payments' own story, after the ADR-019 amendment is accepted

  The owner's pending "Membership" question holds all of this, so I wrote no story. When those stories are written, they must re-point S178's `canReadAiOutput` ("at or above Backer") and S190's and S91's "paid tier".
- **Superfan AI credits.** Owner, 2026-12-01: *"(and will grant AI credits if/when they exist - this should be documented with any related stories as well)"*. S289, S290 and S291 record it, but S176–S182 and the next-pitch stories did not. **Amended:**
  - **S176:** a note that the upgrade grants any future credits, counted through AC 8's log beside AC 5's cap.
  - **S178:** a note that the gate stands until the membership stories re-point it, plus the credits.

  S179–S182 gate through S178's function. No AC changed.
- **Parity note 3 (S291):** already conditional. AC 1 stops if S289's answer (b) chose Polar's benefit.
- **Parity note 5 (S289):** already asked. AC 2(d) asks for the request channel and AC 2(e) for the benefit's words.
- **Parity note 4 (S258 AC 2(a)):** the pending "Benefit" question already offers only Model B's options (membership for a time, scaled or flat, or a lasting discount) with draft words, so no edit while S258 is parked on it.
- **The eighteenth review's "For the next review" list:**
  - S264's (a)–(e) and (j): still open.
  - B874: shipped. Its checklist class waits in `.run/rules-pending.md`, not yet in LOOP §7.
  - The membership stories: still unwritten.
  - S286–S291: placed by the owner.
  - S292: not shipped.
- **The newest logged parity entry** (`20261130T165100Z-parity-review.md:45`) queues "none".

## Check 2: ground truth for the next three (at `fec16e96`)
- **S264 (103.2).**
  - All 54 paths it names exist, or are ones it creates (ADR-031, `e2e/design/S264.spec.ts`, `scripts/verify-S264.sh`, `changelog.d/S264.md`). Bare names were resolved to full paths: `functions/src/deploy/build-inputs.ts`, `packages/domain/src/entitlements.ts`, `video-play-links.ts`, `functions/src/services/baseball-copy.ts`.
  - Its dependencies S253, S81, S202, S203 and S204 are `done`, and so are its designs S263 and S282.
  - **Amended AC 7.** It named `CLIP_VIEW_GAME_PK_MAX` "or the route-neutral name … if it has shipped". That name shipped as `PG_INTEGER_MAX` (#896), so the AC now uses it, and the test asks with `PG_INTEGER_MAX + 1`.
  - The footer that AC 10 expects A20 to remove is gone at HEAD.
  - Turn cap 17 holds.
  - It can't start yet: questions (a)–(e) and (j) are open, the private repository is not attached, and work item 3 needs the reports flagged above.
- **S259 (121.033).** It depends on S258, which is `blocked`, so it can't start.
  - Rechecked: `ARCHITECTURE.md:1409` and `:1413` (its ADR-028 rows, verbatim), `schema.ts:444`, `data-classification.ts:304`, `worker-app.ts:63` and `:87`.
  - `SignInCallback.tsx` changed only in a comment.
  - Turn cap 13 holds. No edit.
- **S237 (121.0955), the next story that can start.** It depends on S233, S104 and S230, all `done`.
  - These all still resolve outside tests: `factsBatchDue`, `extractDuePlayerFacts`, `PLAYER_FACTS_GAMES_PER_RUN`, `parsePersonIds`, `PERSON_ID_MAX` (now `= PG_INTEGER_MAX`), `PLAYER_PROFILES_MAX_IDS`, `PLAYER_DAILY_FIGURES_CACHE_CONTROL`, `isHardHit`, `FACT_COLUMNS`, `servedSeason` and `PLAYER_FACTS_EXTRACTOR_VERSION`.
  - The functions test and hook timeouts are 20 s (`functions/vitest.config.ts:18,21`).
  - **Amended AC 5:** its conditional "follow B874's pattern if it shipped first" becomes B874's shipped pattern: one generated database per test, and a named timeout of at least 3× the busy-core time.
  - Turn cap 15 and the fence hold.

## Check 2b: adversarial pass
Scope: S264, S259 and S237; S285, whose ACs were rewritten; S286–S291, which were re-prioritized; and the open stories that cite A20 or the footer.
- **S264.** Items applied: 6 (one bound, ADR-025), 18 (stale conditional) and 34. Breaking input: under the "… if it has shipped" wording, a new route can import a route-specific alias, which is what #854 removed. Amended.
- **S237.** Items applied: 11, 12 (the B874 class) and 18. Breaking input: the old `beforeAll` at 2× a fresh `verify --full`, plus "follow B874 instead", left two rules that disagreed on the factor (2× against 3×) and on how time is measured. Amended to one rule.
- **S259.** Items applied: 1, 6, 11 and 18. Nothing it names moved. No finding.
- **S270 (AC 2, Notes, Reuse check).** Items applied: 17 and 18. Breaking input: the hidden frames ended with "the footer following the games", but A20 (S284, ratified, built by S285) removed the footer. The note "S271 measures what A20 states" sends a worker to `A20.md`, the footer amendment, while S270's own amendment is A21 or later. Amended.
- **S271 (Gap, AC 4, AC 5).** Breaking input: AC 4 measured card width "as A20's ## Interpretation reads it", which is the wrong amendment. AC 5's "the footer follows the games" names an element no page has at HEAD. Amended to S270's amendment and A20's page end.
- **S277 (AC 1, AC 3).** Items applied: 17, 18 and 33. Breaking input:
  - "S272 (A9) and S273 (A10)" is wrong, because S282 took game-shell A9.
  - A20's answer (b) (*"Ratify A20, top bar always"*), built by S285, puts the app's top bar above the game bar at mobile and medium. A phone frame drawn as "only the header changes" would differ from A20 and from HEAD.
  - A20's sealed `game-header-always-mobile.png` and `-medium.png`, and A17's `game-updated-*` frames, draw the two-row header, but nothing listed them as superseded.

  Amended: the frames place A20's `header-mobile`, and Supersedes, with its grader, names A20's and A17's game-page frames.
- **S278 (AC 1).** Breaking input: it said "A20 is claimed by S270", but A20 is S284's. Amended.
- **S285.** Items applied: 11 and 18. Only AC 9 (the match) and AC 10 (status) remain, and the code merged in #885. Frame 01's rows already reflect it. No text finding.
- **S286–S291.** Only their priorities moved, by the owner. The dependencies stay in order (S291 > S288, S289, S290), and S286 keeps **Prefer after:** S258. No finding.
- **S272 and S273 numbering.** The latest game-shell amendment is A9 and the latest game-rooms one is A11, so their "A10 or later", "A11 or later" and "A12 or later" hold.
- **Database checks.** S264 AC 7 sends no query for an id past `int4` (`api-routes.ts:271–274`). S237 leaves out ids above `PERSON_ID_MAX` (contract test, 2147483648). No new table or migration.

## Check 3: order
- No story is `done` and none is obsolete. S285's build made the S270/S271 footer wording stale (amended).
- **A recurring class: a heavy test's time under the full run is systematically underestimated** (#874, #892, #891). It goes to the rules pull request (`.run/rules-pending.md`), and S237 AC 5 now carries the shipped pattern.
- Arrivals since the last review: B886 and B894 (both done) and the six enhancements (triaged below). No new story arrived.

## Current baseline (rule 17)
Frame 01's App shell row reads "`SiteFooter` (removed by **S285**)" and the Plays row reads "(since **S285** there is none …)". Both are true at `fec16e96`, where `SiteFooter.tsx` is deleted. The As of line is S256's (2026-12-01), and no story is `done` since. No insert, removal or re-scope here, so no row changes.

## Issue triage
triage: since 2026-12-01T23:12:23Z → #899, #898, #893, #892, #891, #890 (as of 2026-12-02T03:51:07Z)
#890 keep: no route reaches the Postgres game repository with an unchecked id (`api.ts:753` and `:782`, `live.ts:38` check `PG_INTEGER_MAX` first). S264 AC 7 (amended) makes the next game-keyed route check it before any read. A repository-level filter is defence in depth that no story ahead needs.
#891 group (proposed `test-load`): B874 made the file pass (`GENERATED_TEST_TIMEOUT_MS`, 60 s), and this only speeds it up. Not a failure.
#892 group (proposed `test-load`): the 1 s `waitFor` default in LiveRoom.test.tsx (S204 AC 7, and the waits near :271 and :691) failed two unrelated gates (B849's `verify --all` and S285's `verify`). It is the B874 class, in `web`.
#893 ideas: cosmetic. `1e+21` shows only for an id of 22 or more digits, and its filer marked it "Low value".
#898 keep: the cancelled `staging-inputs` path is one of the two race exceptions B894 documented (`deploy.yml:484–490`), and it is rare. A workflow edit needs the owner's go-ahead (CLAUDE.md).
#899 ideas: on 2026-12-02 the owner chose "Record 'no changes' too (Recommended)" over "Make failures loud", and the issue says the form is "the owner's call; this records the suggestion only".
group test-load (proposed): accept #892 as bug (priority 121.09), accept #891 as bug (priority 121.09) — `web/src/…/LiveRoom.test.tsx` and `functions/src/services/pitch-type-results.test.ts`. One method covers both test-only files: hold the cores busy as Deploy's full run does, show the failure or time, then size the wait or build once. It is proposed, not decided, for three reasons: the two are in different units; #891 has no failure to show red (no test: it changes no behaviour, and its proof is the time measured before and after); and #891's part 1 is not small. Placing it ahead of S237, whose AC 5 adds cost tests of the same class, is the owner's call under the 2026-12-01 rule.
Counts: done 0, moot 0, keep 2, story 0, ideas 2, group 2 (both proposed); groups decided 0; groups proposed 1. No open `bug` issue (the full listing is empty).

## Duplication sweep (ADR-025)
Code added since the last review:
- S285: `NavRail.tsx`, `AppShellLayout.tsx`, `footerMode.ts`, `version.ts`, `bottomBar.ts` and `web/src/pwa/*`.
- B849/B854: `api-routes.ts`, `clip-views.ts`, `player-links.ts`, both `repos.ts`, `api.ts` and `live.ts`.
- B874: test only.
- B886: `claims.ts`.
- B894: `deploy.yml` and `staging-deployment.test.ts`.

What I checked:
- `pnpm dup:check`: "Found 0 clones" (355 files).
- `git grep '2147483647|-2147483648'` outside tests finds only:
  - `PG_INTEGER_MIN` and `PG_INTEGER_MAX` (`api-routes.ts:271,274`)
  - the OpenAPI `@maximum`, which `openapi.test.ts` pins
  - `PAST_YEAR_MONTH_EDGE_TTL_S` (`cache-control.ts:68`), which is seconds, a different meaning
- `CLIP_VIEW_GAME_PK_MAX` and `PERSON_ID_MAX` are now aliases of one name.
- The copyright year comes from `copyrightYear` alone (`NavRail.tsx:11,125`), and `getFullYear()` appears only in `CalendarPanel.tsx:41`, a date format.

None found.

## Personal-data sweep (ADR-028)
- The new `console.*` calls are only in graders and their `node -e` checks (counts and parse errors, no personal fields).
- S285 keeps More's state in component state, and its grader forbids `localStorage`/`sessionStorage`.
- B894 writes GitHub deployment records, with no fan data.
- S264 stores gamePk/playId/feed (L3 `none`). S259's ADR-028 rows were rechecked verbatim. S237 stores player facts.
- The S176 and S178 notes add no store.

None missing.

## Verdict
`amended`: S264, S237, S270, S271, S277, S278, S176 and S178 (text records), plus frame note 00's review log. The questions for the owner block nothing: the S277–S279 and S292 order, the `test-load` group, and #893 and #899 to Ideas.
