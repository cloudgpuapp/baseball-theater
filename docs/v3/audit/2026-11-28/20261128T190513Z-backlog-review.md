## 2026-11-28 — backlog review (`amended`)

| | |
|---|---|
| Entry | backlog review pass |
| Captured (UTC) | `2026-11-28T19:05:13Z` |
| HEAD at review | `b2f3f56d` (tree dirty) |
| Trigger | the run's hard ceiling (S222 and rules PR #751 changed rule files and scripts/verify.sh), focused mid-run |
| Stories `done` since last review | S250, S260, S251, S254, S222 |
| In flight | none |
| Turn-cap hits read | none |
| Verdict | `amended` |

**Findings / amendments**

**Focused mid-run review** (run R20261128T131047Z; run-backlog step 2, "Reviews inside a run"): the hard ceiling's focus plus the next 3 items, not a full sweep. Nothing in flight. Long evidence: `.run/reports/review-20261128f.md` (main checkout, git-ignored).

query: seed backlog --since 68402188 → S236, S256, S260, S253, S258, S259, S234, S81, S204, S232, S176, S177, S257, S250, S91, S108, S251, S223, S224, S261, S226, S225, S190, B730, #721, B720, #719, S254, S227, S222, #619, B616, #600, #501, #500, B334
query: issues --since 2026-11-28T13:31:13.000Z → #733, #732, #730, #721, #720, #719, #715, #707, #706, #705, #704, #703, #702, #700, #699, #689, #686, #684, #619, #616, #600, #501, #500, #334, #240 (as of 2026-11-28T18:51:53.000Z)
query: item S224 → S224
query: item S225 → S225
query: item B613 → B613
query: item B614 → B614

## Focus 1: do S222 and the rules PR (#751) change what an open story assumes?

What changed (`git diff 68402188..b2f3f56d`): S222's stamp (`scripts/verify.sh` `stamp_begin`/`stamp_end` through `scripts/verify-stamp.ts`, which imports `isOwnRecord` from `scripts/backlog-vault/claims.ts:715`; the hook's skip in `scripts/pre-commit-tests.ts`); the bug brief writes `changelog.d/B<N>.md` before the gate; agents never use a bare `git stash`; LOOP §7 items 36 (forked text-record chains) and 37 (closing keywords); rule 18 and CLAUDE.md name S253's exemption; ADR-029's Download sentence.

- **S226** (amended, AC 3 and Depends on): a shadow run between `stamp_begin` and `stamp_end` that writes any non-ignored file makes the two manifests differ, so a passing gate writes no stamp and every commit reruns its tests (S222's gain lost silently). Input that breaks the old AC: the precise gate writing a report into the tree. AC 3 now says the shadow run writes nothing in the tree outside ignored paths and its exit never reaches `stamp_end`, with tests: a passing gate with the shadow on leaves a matching stamp; a failing precise gate beside a passing full gate leaves it too.
- **S225** (amended, note): "Whichever merges second keeps both" is settled: S222 merged (`436002f4`); S225 keeps the stamp skip, AC 7's tests run with no matching stamp, and `scripts/backlog-vault/verify-stamp.test.ts` counts in AC 2's groups. AC 9's `ci.yml` reference is unchanged by #751.
- **S224** (amended, AC 3, AC 4, notes): AC 3 said "a worker runs the check before its one commit"; at HEAD no agent definition runs `claims.ts touched` (grep over `.claude/agents/*.md`: none), and its one caller is run-backlog SKILL.md:93, the coordinator's check in the worktree after the worker returns. Left as written, a worker could add a worker-side `touched` step to the agent files in its fence. Now it names the real caller and adds no worker step. AC 4's `plan-review.test.ts` is `scripts/backlog-vault/plan-review.test.ts` (now named). Note added: `isOwnRecord`, which S222's skip imports, stays as it is. Symbols present at HEAD: `isBarrierPath`, `PACKAGE_OWN_CONFIG` (claims.ts:154: `packages/<name>|functions|web` × `vitest.config.ts|package.json|tsconfig.json`, as AC 1 says), `HOT_FILES`, `hotKeys`, `reviewerFlags`, `RUN_KINDS`, `RUN_ITEM_KINDS`; runs.ts `summarizeRun`, `concurrencyFromRuns`, `underBar`, `bars`, `prePrFindingsByPr`, `runRecordOf`, `MIN_ITEMS`; `review-tracker.md` has `tools: Read, Grep, Glob` and `model: haiku`. Checklist item 37: S224's and S256's notes name #689 and #705 with no closing keyword beside the number; both are closed superseded already (seed).
- **S228**: no change. It depends on S226 (todo); its HOT_FILES edit (AC 5) composes with S224's hot keys; a barrier either way (`scripts/`, `eslint.config.js`, `CLAUDE.md`).

## Focus 2: S223's fence against S260 and S254

S260 (`4e336594`) added `extras-repair.test.ts` (435 lines), `ingest.late-asks.test.ts` (513), `ingest.ask-queue.test.ts` (392) and grew `functions/src/adapters/repository-contract.ts` by 213 lines; S254 (`8ee26d07`) added `user-agent.test.ts`, `mlb.test.ts` cases and `functions/src/scripts/check-user-agent.ts` (a reviewer path, no test). Non-test modules under `functions/src/` that only tests import (git grep of importers): `repository-contract.ts` (imports vitest; per-case `beforeEach` at :73 and :499), `storage-contract.ts`, `handlers/account-harness.ts`, `services/fake-durable-storage.ts`. AC 4 allowed only `*.test.ts` and `functions/src/test/`, so moving a PGlite contract suite's set-up into `beforeAll` (AC 3's own suggested method) broke AC 4 and would stop the story. **Amended**: AC 4 and the fence note allow a module only test files import (grader: every importer is a `*.test.ts`). S260's `functions/vitest.config.ts` change is a comment (floors unchanged).

## Focus 3: parked items still match HEAD

- **S108** (blocked, p104): parked on the entry-JS budget (`.pending/needs-input.md`, "Entry JavaScript budget"). Measured at `b2f3f56d`: `pnpm --filter @bt/web build` exit 0, `size-limit --json` entry chunk 199,677 B of 200,000 (S251 freed 5 B against the 199,682 the question quotes); hls.js chunk 118,940 B of 120 KB. Text still matches (deps unchanged; frame 01 says "S108 builds it"). No edit; the question stands.
- **S253** (todo, next): every path in its ACs exists (`VideoPlayer.tsx` "Disclaimer:" :421, `compact` :156; `PlayerActions.tsx`, `PlayerDialog.tsx`, `PlayerStage.tsx`, `CornerPlayer.tsx`; `SiteFooter.tsx` copyright :106; `about.md` "Where the data comes from" :13; `legalText.ts`, `LegalPage.tsx`; `playerProfileUrl` player-links.ts:37; `functions/src/mappers/content.ts`, `search.ts`; `fixtures/raw/content-823823.json` holds the slug; `fixtures/search--team-147--tag-home-run.json`; `graphql-content.ts`; `scripts/verify-S127.sh`, `verify-S141.sh`; `scripts/verify-S253.sh` absent, which it creates). Prefer-after S250, S251 done. **Amended**: its exemption said rule 18's text names only S151 until the next rules pull request (#751 did it; checklist 18); and the budget: `SiteFooter` is in `AppShellLayout` (entry chunk) while `VideoPlayer` loads lazily (`PlayerProvider.tsx:27`), so AC 4's footer line has 323 bytes; a size failure stops under rule 10 naming the budget question, never a lazy split of the footer (S108 found a split adds file names to the entry).
- **S256** (blocked): checkpoint docs `docs/v3/SUPPORT-MODEL.md`, `PAYMENTS-RESEARCH.md` at HEAD (`7812b517`, `256c9a4f`); text matches.
- **S258, S259** (todo, next 3): both depend on S256 (blocked), so neither can start. Paths: `docs/v3/visual/standings-search-settings/amendments/` exists, `patreon_user_id` (schema.ts:225), `web/src/session/SignInCallback.tsx`, `tier_overrides` (schema.ts:249). Turn caps unchanged by what landed.

## Focus 4: the run's notes for a review

- **Savant play/pitch video links** (FEATURES:308; parity reviews 141107Z and 163945Z, "For the next backlog review"): no story; the owner question is pending (`.pending/needs-input.md`, "Savant's play and pitch video links: build, park, or drop?"). No story before the answer (what it builds is the owner's). **Amended** gap map frame 05 line 20, which read as if S250 owned the links: S250 freed only the flag, and the links are unowned until the answer.
- **`cloudSyncedSettings`** (entitlements.ts:55, `rank >= TIER_RANK.Backer`; FEATURES:307 free since 2026-10-19): readers at HEAD only `repos.ts:988,1017`, `schema.ts:238`, tests and `web/src/test/meApi.ts`; nothing gates on it. S256's checkpoint `SUPPORT-MODEL.md:15` and `:146` list it and its follow-up (true for every fan when the entitlement code is reshaped). No new item; S256 AC 5 carries it.
- **types.ts stale comments** (`packages/domain/src/types.ts` 393, 397, 402, 409, 412): `withAskedExtras` no longer exists in code (git grep: docs and changelog only) and "#619's scope" is S260's extras repair now. A comment-only fix that regenerates `openapi/bt-api.v1.json` and `web/src/api/generated/`. Call: a bug for the coordinator to file (no regression test: a comment changes no behaviour), priority 121.094 (after S228 at 121.093, before the design-checks group at 121.095), alone: no open bug shares its files.
- **ADR-020's S220 note** (ARCHITECTURE.md:1205: "each cron job (ingest start-up, the month refresh, the 7-day re-check, the owed purges)"): `functions/src/worker.ts` runs six jobs (`ingest-start` :78, `month-refresh` :83, `game-recheck` :87, `edge-purge-retry` :91, `extras-repair` :96, `player-ids` :110), so S209's `player-ids` is missing too. ADRs are outside this review's write scope: queued for the run-end pull request.

## Check 2: next 3 at HEAD (S253, S258, S259)

As above. S253's commands (`pnpm api:breaking`, `pnpm comments:stale`, `node scripts/backlog-vault/text-records.ts newest S253`) exist. Depends: S253 none; S258 S256 (blocked); S259 S256 (blocked) and S258 (todo). Turn caps: S253's 9 holds (S251's Download removal only shrinks AC 5's palette work).

## Check 2b: adversarial pass

Scope: S253, S258, S259 (next 3); S236, S256, S260 (ACs rewritten since the last review; S260 done, read for what it left); the focus stories S223–S226, S228.

- **S253**: items 9, 11 (exemption vs #751, fixed), 18 (the "next rules PR" clause, fixed), 25 (200 KB gzipped, measured in bytes), 26, 31 (`mlbVideoPageUrl` checks the slug first: AC 1), 34, 37 (its note "closes #694 as well as #702" is story text; its PR writes two `Closes` lines only).
- **S258**: 23, 28, 34. No finding.
- **S259**: 1–3 (OAuth return single use from Patreon's code), 13 (signed `state` with TTL), 21, 23; ADR-028 entries in AC 3. No finding.
- **S236**: 9, 24, 25, 30. Finding: AC 5's parentheticals described `tools/size-limit/size-limit.test.js` before S251; at HEAD `sizeLimit(limit)` already runs at committed limits and :53 hard-codes `["200 KB", "120 KB"]`. **Amended** to name what S236 replaces.
- **S256**: 11, 28, 34. No finding.
- **S260** (done): leftovers above (types.ts, ADR-020's list).
- **S223**: 16, 20, 26 (AC 3's `beforeAll` method vs AC 4's allowance; fixed).
- **S224**: 11, 16, 29 (procedure vs rule: the `touched` caller; fixed), 32, 35 (L18 frontmatter for `run-judge.md`).
- **S225**: 18 (the S222 note; fixed), 20.
- **S226**: 15 (shared state between features: the stamp; fixed), 20.
- **S228**: 9, 24 (AC 4's grep skips `.sh` graders on purpose). No finding.
- Database checks (db-reviewer list): only S259 adds a table or fields; its AC 3 requires port, migration, contract test, classification, download and deletion.

## Check 3: order around what changed

Run plan after S222: S223 (121.07), S224 (121.08), S225 (121.09), S226 (121.091), S228 (121.093), B613/B614 (121.095). S224–S226 and S228 are barriers, one at a time; S226 needs S222 (done); S228 needs S226. S225 before S226 holds: S226's AC 1 pins the hook's selection, best after S225 changes it. S253 (121.031) is next among `todo`. No re-prioritization. Nothing arrived since the last review (no new story; no open `bug` or `enhancement` changed since 2026-11-28T13:41:34Z). #613 and #614 carry `status:doing` with no claim in `.run/claims/`, and the run's plan has B613 later: the coordinator relabels them `status:todo`.

Current baseline (frame 01): S250, S251, S254, S260, S222 each named; S108 "builds it"; S256 absent (not done). `pnpm backlog:check` exit 0.

## Duplication sweep (ADR-025)

S254: `BT_USER_AGENT` defined once (`functions/src/adapters/http/user-agent.ts:19`; git grep of the string outside tests: one hit). S260: `extras-repair.ts` goes through `askAndStoreOwed` (ingest.ts) and domain's `lateAsksOwed`/`askedExtraDue`/`extraAskDue` (player-of-the-game.ts:112–155); its `heldOf`/`owedOf` only reshape. S222: one manifest function in `verify-stamp.ts` (:120–128) for gate and hook. None found.

## Personal-data sweep (ADR-028)

S260's stores are classified `kind: "none"` (`InMemoryExtrasRepairRepository`, `PostgresExtrasRepairRepository`, `extras_repair`, games' `late_asks_owed_at`) in `data-classification.ts`; new log lines (S260's `console.warn` on game pk and extra; S254's hostname, path and status) carry no personal field; S222's stamp holds file hashes; S250 changed entitlement values, no store. Next 3: S253 adds no store or browser key; S259 AC 3 names its inventory entries. None found.

## Issue triage

triage: since 2026-11-28T13:41:34Z → none (as of 2026-11-28T18:57:10Z)

No open `enhancement` issue changed since. Open bugs: #613, #614, already the recorded group `design-checks` (no changed bug to pair). No group decided or proposed. To file (not an issue yet, so no group line): the types.ts comment bug above, priority 121.094, no test (comment only).

Calls: done 0, moot 0, keep 0, story 0, ideas 0, group 0.

## Amendments

Text records: S253, S223, S224, S225, S226, S236 (`scripts/audit.sh edit … --review`). Frame notes: gap map 05 line 20; frame 00 Backlog reviews notes.

## Hand-offs (none blocking)

- Owner questions already pending: the entry-JS budget (now also reaches S253's footer if its words don't fit 323 bytes), Savant's video links, S256's model and Patreon plan.
- Coordinator: file the types.ts comment bug (121.094); queue ADR-020's cron list for the run-end pull request; relabel #613/#614 `status:todo` until B613 starts; add S253 to the budget question's `Blocks:` line.
