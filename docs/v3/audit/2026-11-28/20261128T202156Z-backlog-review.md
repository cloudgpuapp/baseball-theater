## 2026-11-28 — backlog review (`amended`)

| | |
|---|---|
| Entry | backlog review pass |
| Captured (UTC) | `2026-11-28T20:21:56Z` |
| HEAD at review | `2018ff3b` (tree dirty) |
| Trigger | review tracker 7/7 after the owner's /pending answers (#756): S253 rewritten, S262 inserted, S108's fence widened, S256 answered |
| Stories `done` since last review | none |
| In flight | S108 |
| Turn-cap hits read | none |
| Verdict | `amended` |

**Findings / amendments**

**Focused mid-run review** (run R20261128T131047Z, run-backlog step 2 "Reviews inside a run"): the review tracker's focus (S253's rewritten ACs, S262 inserted, S108's widened fence, S256's park, S258's wait on S256) plus the next 3 `todo` items (S253, S258, S259; S258 and S259 wait on the blocked S256), not a full sweep. Base `d73289f6`, HEAD `2018ff3b`. In flight: S108 (findings below go to the overseer; its text was not edited).

query: seed backlog --since d73289f6 → S223, S224, S226, S253, S262, S258, S259, S225, S227, S222, S228, S233, S108, S250, S251, S254, S256, B752, S236, B614, B613
query: issues --since 2026-11-28T18:51:53.000Z → #757, #752, #715, #702, #688, #687, #686, #685, #614, #613, #240 (as of 2026-11-28T20:07:58.000Z)
query: next 14 → S108, S253, S258, S259, S262, S223, S224, S225, S226, S228, S233, S230, S237, S234
query: dependents S256 → S257, S258, S259
query: item S253 → S253
query: item S262 → S262
query: text L19 → S139, S140, S144, S147, S262
query: text LAWS.md → S225, S226, S262 (open ones)

### Check 1: coverage

- Since `d73289f6`: owner answers (#756: S253 edit, S262 create), the previous review's pre-PR fixes (S223, S224, S226), B613/B614's e2e fixes (`e2e/design/S20.spec.ts`, `S170.spec.ts`). No story done (`review-debt.sh`: 0 of 6).
- **S108's budget leaves stale "200 KB" text** (in flight, to the overseer): `web/src/api/live-stream.ts:4` ("ADR-026's 200 KB budget", inside S108's fence, ADR-025 comment rule), frame note 01's S54 row ("200 KB gzipped entry JS"), `tools/size-limit/size-limit.test.js:51-53` (claimed), and frame note 00 rule 21 (line 133, "passes 200 KB gzipped", a rule file: the wave's rules pull request). Frozen graders (`verify-S54.sh:35`, `verify-S73.sh:115`, `verify-S110.sh`) run only at their own shipping commits; LAWS.md:296 (S54's grader row) is history.
- The parity review's queue (`20261128T185855Z-parity-review.md`, "For the next backlog review"): rule 18's "Two exceptions" omits the owner's 2026-11-25 S195/S199 waiver. Answer: no backlog amendment; rule text is outside this review's scope, so it goes to the overseer for the wave's rules pull request.
- The previous review's queue: the entry budget (answered: 210 KB, S108 applies it), Savant's video links (owner skipped; `.pending` holds it), S256's model (answered; S256's worker records it), ADR-020's cron note (coordinator), the `types.ts` comments (filed as #752, below), #613/#614 (closed, B613/B614 done).
- Bugs: B752 (#752, owner-filed, open, no fields block) is not fixed at HEAD (`packages/domain/src/types.ts:393,397,402,409,412` still name `withAskedExtras` and #619). Priority it should get: **121.03**, just before S253, since both regenerate `openapi/` and `web/src/api/generated/` and B752 is comment-only (no regression test can go red). The coordinator accepts it.

### Check 2: ground truth (next 3 plus S262 and S256)

- **S253** (todo, p121.031): every path exists at HEAD: `web/src/layout/SiteFooter.tsx` (copyright `Text` :105-107, `PageLink` :36), `web/src/pages/LegalPage.tsx`, `web/src/pages/legal/legalText.ts` (`LEGAL_TEXT` :11, `parseLegalText` :34, "no links" :31), `web/src/routes.tsx` legal routes :112-114, `PlayerActions.tsx` ("Direct link" :144, `ActionButton` :15), `VideoPlayer.tsx` "Disclaimer:" :421, `packages/domain/src/player-links.ts` `playerProfileUrl` :37 (the only `www.mlb.com/` page builder in `packages`, `functions/src`, `web/src`), `packages/mlb-api/src/content.ts` `slug` :52/:118, `functions/src/mappers/content.ts` :80 (slug only as an `id` fallback), `fixtures/raw/content-823823.json` holds the slug, `fixtures/game-823823.json` and `-live.json`, `SiteFooter.test.tsx`, `LegalPage.test.tsx`. Commands `pnpm api:spec`, `api:breaking`, `comments:stale` exist (`package.json` :31-38). Depends on none; prefer_after S250, S251 done, S108 doing (a barrier, so S253 can't start beside it; were it to start at 200 KB, a size failure stops under rule 10). Grader absent (red-first).
- **S258** (todo, p121.032): depends on S256 (`blocked`), so not startable. `docs/v3/visual/standings-search-settings/amendments/` holds A1-A10 and A3's `settings-patreon-linked-mobile.png`, `-unlinked-mobile.png`. Its Note "Waits for all of S256" still holds: the model answer (one membership; "former backers get membership for a time") is given, but what a membership is and how long "for a time" runs come with S256's ADR-019 amendment (AC 12) after the provider answer (AC 11); drawing the former-backer states before then risks a redraw. Kept; no edit.
- **S259** (todo, p121.033): depends on S256 and S258 (neither done); `**Design:** S258`; prefer_after S253. Not startable; its ACs name ADR-028's Patreon link row and the keyed-HMAC exception.
- **S262** (todo, p121.058, inserted): `functions/src/adapters/http/user-agent.ts` exports `BT_USER_AGENT` :19, `REFUSAL_STATUSES` :26, `withBtUserAgent` :53; S254's `REQUEST_METHODS` table is `functions/src/adapters/http/mlb.test.ts:721`; `PoliteFetch` retries only 429 and 5xx (`polite-fetch.ts:234-238`); `recorder.ts:250,294`, `mlb.ts:357`, `check-user-agent.ts:39` wrap; `cookie-law.test.ts` and `scripts/backlog-vault/laws.test.ts` exist; LAWS.md ends at L18 (:34) and no open item but S262 names L19; S225/S226 touch LAWS.md only for `@bt/scripts#test` rows. Depends on S254 (done). A barrier (LAWS.md), after S108, which edits L5.
- **S256** (blocked, parked, not claimed): SUPPORT-MODEL.md and PAYMENTS-RESEARCH.md are at HEAD (checkpoints `7812b517`, `256c9a4f`). Its text doesn't carry the three answers yet; AC 4 and AC 7 make its worker record them (`**Owner answer (support model):**`, `**Owner answer (Patreon plan):**`; "I don't know" is covered by AC 7's "an answer that names no plan is quoted as given and the row says BT's plan is unknown"), then it drafts ACs 10-11 and parks at AC 11, as its `/goal` line says. Parks cleanly; no edit (one here would fork the worker's own answer record). The coordinator hands the worker the answers verbatim.

### Check 2b: adversarial pass (LOOP.md §7 review-class checklist)

- **S253** (rewritten). Items applied: the owner's words vs invented wording; ambiguity two workers would resolve differently; one implementation (ADR-025); comments true; outside-link safety; entry budget.
  - Footer sentence: "Video is from MLBAM and data is sourced from MLB and others." plus "Attributions" follows the owner's sentence (*"It should say video is from MLBAM and data is sourced from MLB and others, with a link to a page called Attributions."*) with nothing added, flagged as the agent's reading. Holds.
  - **Broken: the Attributions page's words.** AC 4 had the agent write them ("plain facts only") and "the pull request quotes the page's words for the owner". `legalText.ts:7-9` says a page is served only once the owner has approved its words (S154 AC 2), and a pull request merges on `ci-passed` alone, so a quote in it is no approval: the page would ship unapproved. Amended: a **Draft (Attributions page, for the owner's approval)** in the story (S229's approved sentence plus plain facts); AC 4 takes the words from an `**Approved (Attributions page):**` line; the story builds ACs 1, 2, 5, 6 and parks before committing the page, route and footer link if the approval isn't recorded. Question to the owner via the overseer.
  - Ambiguity: "next to its centred line" (same line or a second?) and the link's colour (muted or `--bt-light`?): pinned to the same `Text`, after the copyright (the owner's question said "It sits next to") and `PageLink`'s `--bt-light`.
  - Link form: AC 6 named no accepted targets and no new-tab rule: pinned to `[text](url)` in paragraphs and list items, `https://`, `http://` (the approved licence URL is `http://`) and `/` paths only, a `javascript:` target left as text, outside links in a new tab with `rel="noopener noreferrer"` like the footer's Support link, with unit tests.
  - Comments: `LEGAL_TEXT`'s "The three pages of words the site footer links" becomes untrue: added to AC 8.
  - MLB.com URL builder: one (`mlbVideoPageUrl`, AC 1), the web never builds one (AC 5's grep for `mlb.com/video`), its slug pattern rejects `/` and `?`; Search results and old stored games get `null` and no action. Holds.
  - Design: Attributions reuses `LegalPage` (as About, Privacy, Terms: the owner's "Reuse change log layout"), footer and player reuse existing components; rule 18's S253 exemption. Holds.
- **S262** (inserted). Items applied: tests that pass on nothing; a scanner's false positives and negatives; fence vs ACs; the law table's contract.
  - **Broken: AC 2's scanner definition.** "a `fetch(` not preceded by `.` or a word character" matches the `fetch(request: Request)` handlers at `functions/src/worker.ts:40`, `day-hub-object.ts:71`, `game-hub-object.ts:86`, `game-ingest-object.ts:73` and the stand-ins' members in `functions/src/test/logto-tokens.ts:15,70`, `logto-management.ts:16,48` (false positives two workers would handle differently), and misses `(this.config.fetch ?? fetch)(url)` (`adapters/logto/identity.ts:257` at HEAD) and `globalThis.fetch(url)`: `(options.fetch ?? fetch)("https://statsapi.mlb.com/api/v1/sports")` in an unlisted file would pass the law. Amended: AC 2 says what a use is (a call, a value, `globalThis.fetch`; not a member named `fetch`, not `typeof fetch`), adds those planted cases, and lists the files at `2018ff3b`.
  - AC 3's 429 control row can see a retry (`polite-fetch.ts:234`). Holds. AC 1's L19 is free. Holds.
- **S223, S224, S226** (rewritten by the previous review's pre-PR fixes, `fc736bb0`), diffs read word by word: S223's four test-only modules (`repository-contract.ts` is imported outside tests only by `storage-contract.ts`; the other three only by tests; 212 `expect(` in `repository-contract.ts`, as AC 3 says); S226's `stamp_begin` at `scripts/verify.sh:41` and `BT_VERIFY_LOCK_HELD` at `scripts/with-verify-lock.sh:24,34,104`; S224 AC 3 names both `touched` callers. Hold.

### Check 3: order

- S262 at 121.058: after S253 and the S256-bound S258/S259, before the tooling run S223-S228; small (turn cap 5), a barrier after S108's LAWS.md edit, and nothing above waits on it. Kept.
- S253 after S108: S108 is a barrier (claim `barrier: true`), so S253 can't start beside it and gets 210 KB once S108 merges. Kept as `prefer_after`.
- S258's `depends_on: S256` kept (check 2). B752 at 121.03 (check 1), for the coordinator to accept.
- Current baseline: no story done since the last review; nothing to reflect.

### Duplication sweep (ADR-025)

None found. Code since `d73289f6`: `e2e/design/S20.spec.ts`, `S170.spec.ts`. The new WebSocket stand-in calls Playwright's `page.routeWebSocket` directly, as `S19`, `S75`, `S106`, `S109`, `S142`, `S148`, `S149` and `flows/mini-player.spec.ts` do (a library call, no BT logic). S253: one URL builder (`mlbVideoPageUrl` beside `playerProfileUrl`), one link form (`parseLegalText`).

### Personal-data sweep (ADR-028)

None found. S253 adds `mlbPageUrl` inside the stored game JSON (`data-classification.ts` labels `games` "projections of MLB games; no user data"); no table, browser key, log line or outside service. S262 adds a test only. S258/S259 already name the Patreon link's inventory row and the HMAC exception. The e2e changes keep nothing.

### For the overseer (in flight: S108)

1. S108's newest text on `story/S108` (`20261128T192939Z-S108-edit.md`) widens the fence to `.size-limit.json` and `docs/v3/ARCHITECTURE.md` only; the owner's eleventh answer ("Yes, L5 says 210 KB") also gives `docs/v3/LAWS.md` (L5's number only) and `tools/size-limit/size-limit.test.js`, which its claim lists but its fence, `/goal` line and `scope_files` don't: one more edit record quoting that answer before it ships, or its grader's fence check fails on its own change.
2. Stale "200 KB" S108 updates in the same pull request: `web/src/api/live-stream.ts:4`'s comment, frame note 01's S54 row, the size-limit test's title and expectation (`:51-53`); rule 21's text (frame note 00 :133) goes to the wave's rules pull request.

### Issue triage

triage: since 2026-11-28T18:57:10Z → #752 (as of 2026-11-28T20:17:30Z)

- No open `enhancement` issue changed since `<T>` (the listing returned none): no enhancement calls.
- group: none. The only open bug is #752 (B752), with no other bug to pair; its priority (121.03) is in check 1, for the coordinator to accept.
