## 2026-11-30 — backlog review (`amended`)

| | |
|---|---|
| Entry | backlog review pass |
| Captured (UTC) | `2026-11-30T15:14:23Z` |
| HEAD at review | `c314e30e` (tree dirty) |
| Trigger | run R20261128T131047Z hard ceiling: S225 (#841) changed ADR-030 (rule 4), docs/v3/LAWS.md, CLAUDE.md, frame note 00's rules and pnpm verify itself (scripts/verify.sh, scripts/backlog-vault/verify-plan.ts, turbo.json); scripts/ became @bt/backlog-vault and @bt/laws |
| Stories `done` since last review | S225 |
| In flight | none |
| Turn-cap hits read | none |
| Verdict | `amended` |

**Findings / amendments**

**Focused mid-run review** (run R20261128T131047Z, the thirteenth focused): the tracker's brief (S225's moved paths in S226 and S186, every open story naming a moved path) plus the next 3 items, not a full sweep. In flight: none (S268 parked on its design match, its claim held; its text not edited).

query: seed backlog --since 3dfdfcf3 → S264, S258, S259, S253, S81, S202, S203, S204, S276, S268, S256, S226, S228, #839, S281, S225
query: issues --since 2026-11-30T11:38:09.000Z → #839, #824, #688, #687 (as of 2026-11-30T15:00:01.000Z)
query: next 6 → S268, S264, S258, S259, S226, S228
query: next 12 → S268, S264, S258, S259, S226, S228, S233, S230, S237, S234, S235, S231
query: item S226 → S226
query: item S186 → S186
query: item S263 → S263
query: item S256 → S256
query: item S222 → S222
query: deps S233 → S104
query: deps S258 → S256
query: text scripts/verify-plan.ts → S168, S222, S225, S226
query: text scripts/verify-record.ts → S226
query: text scripts/verify-stamp.ts → S222, S224, S225, S226
query: text scripts/wait-for-port.ts → none
query: text @bt/scripts → S168, S222, S225, S226
query: text scripts/package.json → S225
query: text scripts/backlog-vault/ci-law → S89, S146, S152, S168, S186
query: text scripts/backlog-vault/laws.test → S85, S87, S262
query: text scripts/backlog-vault/review-debt.test → S225
query: text scripts/backlog-vault/merge-safety → S156
query: text scripts/backlog-vault/grader-ci-law → S156
query: text scripts/backlog-vault/verify-chain → S62, S152, S168
query: text scripts/backlog-vault/test-load → S156, S225
query: text pre-commit-tests → S156, S222, S225, S226, S228
query: text scripts#test → S225
query: text backlog-vault/vitest.config → S225
query: text test:backlog → S152, S156, S168

What S225 moved (`git diff --name-status -M 3dfdfcf3 HEAD`): `scripts/{verify-plan,verify-record,verify-stamp,wait-for-port}.ts` → `scripts/backlog-vault/`; thirteen law tests `scripts/backlog-vault/*.test.ts` → `scripts/laws/` (`ci-law`, `laws`, `verify-chain`, `merge-safety`, `grader-ci-law`, `test-load`, `frontmatter`, `build-graph`, `check-at-commit`, `release-order`, `worktree-for`, `worktree-ports`, `build-label-workflow`); `scripts/package.json` (`@bt/scripts`) deleted, `scripts/backlog-vault/package.json` (`@bt/backlog-vault`) and `scripts/laws/package.json` (`@bt/laws`) added; the hook's body moved into `scripts/backlog-vault/pre-commit-tests.ts`, `scripts/pre-commit-tests.ts` now a 10-line entry; `review-debt.test.ts` split into seven files. Of the open items only S226 (paths, `@bt/scripts`) and S186 (`ci-law.test.ts`) name a moved path, and S228 names the hook's old home (the `text` searches above; a grep of the text records written since 2026-11-28 for the same paths found only S222, S224, S225, S262 and S226, the first four done).

## Check 1: coverage

- **S225 left no orphan work.** ADR-030 rule 4's 2026-11-28 amendment, LAWS.md's rows (`@bt/laws#test`), CLAUDE.md's Testing section and the Current baseline's **Pull-request checks** row (frame note 01 line 42) name the two units at HEAD; the row reflects S225's **Baseline:** line. Two rule files still name a stale path, for the coordinator's rules pull request (outside this review's write scope): `docs/v3/LOOP.md:164` (checklist item 35, `scripts/backlog-vault/frontmatter.test.ts`, now `scripts/laws/frontmatter.test.ts`), and the twelfth review's hand-off, `.claude/skills/run-backlog/SKILL.md:61` "`e2e/` (not a workspace package", still there. The frame notes' other hits (note 00 lines 564 and 571, note 06) are history and stay.
- **Doc parity hand-off:** the newest parity review (`docs/v3/audit/2026-11-30/20261130T114416Z-parity-review.md:37`) queued "none".
- **The twelfth review's hand-offs:** #839 was filed (triaged below); the `.pending/needs-input.md` questions it listed are still open (10 sections: S256's provider, photo words, Savant load, feeds, names, every pitch, S268's design, Savant refusal, package hooks, red stage); whether S264's grader and ADR-031 keep the copy rule waits for S264 to be built.
- **Bugs:** no open `bug` issue (listing below), so no priority to place.
- **S264's title (the coordinator's question, from the parity reviewer).** Titles are carried by records but not sent for edits: S264's newest record (`docs/v3/audit/2026-11-30/20261130T094006Z-S264-edit.md`, its `Title` row: "A pitch's Savant video plays in BT's player from MLB's servers, through a private package, and links to Savant otherwise") already holds the per-pitch title, and `audit.sh edit` takes `--title` (`scripts/audit.sh:269`, `:304`), but `apply`'s edit branch patches only `body` (`scripts/backlog-vault/github.ts:1146-1150`; `record.title` is read only for a create, `:1137-1138`), so #762 keeps its old title (the cache, synced 2026-11-30T14:58:35Z). Another edit would not help. The coordinator renames #762 by hand to the record's title, and a later item teaches `apply` to send an edit's title (a tooling gap, not story text).

## Check 2: ground truth (S264, S258, S259, the seed's next three, plus S226, S228 and S186 from the brief)

- **S264** (p103.2, `todo`): depends on S253, S81, S202, S203, S204, all `done`; design S263 `done`. Paths read at HEAD, all present: `functions/src/adapters/http/user-agent-law.test.ts`, `functions/src/services/polite-fetch.ts` (`BACKOFF_MAX_MS` line 35, 10 min), `functions/src/test/counting-repos.ts`, `functions/src/handlers/cache-control.ts` (`CACHE_LIFETIME_FLOOR_MS`, `STALE_WHILE_REVALIDATE_S` line 12), `functions/src/services/baseball-copy.ts`, `functions/src/services/data-classification.ts`, `functions/src/deploy/build-inputs.ts`, `web/src/pwa/options.ts` (`RUNTIME_CACHED` line 12, `isRuntimeCached` line 15), `web/src/pwa/sw.ts`, `web/src/components/game/LiveRoom.tsx`, `web/src/components/videos/PlayerActions.tsx`, `packages/domain/src/plays-room.ts` (`runsOnRow`), `packages/domain/src/pitch-outcome.ts`, `packages/domain/src/video-quality.ts`, `packages/domain/src/player-links.ts` (`mlbVideoPageUrl` line 73), `packages/domain/src/video-play-links.ts`, `packages/domain/src/entitlements.ts` (`savantLinks: true` line 42), `functions/src/adapters/http/user-agent.ts` (`path` in the refused line, lines 34 and 74), `functions/src/services/backfill.ts`, `docs/v3/SAVANT-DATA.md`, game-rooms A10 and game-shell A8; `extras-repair` composed in `functions/src/worker.ts` / `worker-app.ts`. AC 5's `pnpm --filter @bt/functions typecheck` is unaffected by S225. S225 touched nothing S264 names; its fence lists no `scripts/` path but its grader. Turn cap 17 holds.
- **S258** (p121.032): depends on **S256, `blocked`** (owner questions in `.pending/`), so not eligible; `docs/v3/visual/standings-search-settings/amendments/A3.md` and its `settings-patreon-linked-mobile.png` / `settings-patreon-unlinked-mobile.png` frames present. Untouched by S225.
- **S259** (p121.033): depends on S256 (`blocked`) and S258 (`todo`), not eligible; prefer-after S253 `done`. `web/src/session/SignInCallback.tsx`, `functions/src/adapters/postgres/schema.ts` (`patreonUserId: text("patreon_user_id")` line 225, no unique constraint, as AC 3 says), `data-classification.ts` (`patreonUserId` line 260), `WorkerEnv` (a `type`, `functions/src/worker-app.ts:57`), `accountEntitlements` (`functions/src/services/accounts.ts:135`) present. Untouched by S225.
- **So the next eligible items are S264, S226 and S233** (S233's one dependency, S104, is `done`); S228 waits on S226.
- **S226** (p121.091): depends on S222 `done`; prefer-after S225 `done` (`c314e30e`). At HEAD the hook's body is `main()` in `scripts/backlog-vault/pre-commit-tests.ts` (lines 205-322; `packageDirs` line 57, `toolingDirs` lines 75-88, `toolingSuitesFor` line 128); `scripts/verify.sh:41` is still `stamp_begin()`, calling `scripts/backlog-vault/verify-stamp.ts` (lines 44, 47); `scripts/with-verify-lock.sh:104` exports `BT_VERIFY_LOCK_HELD`; `RUN_ITEM_KINDS` (`claims.ts:267`), `STAGE_CI_KINDS` (`:285`), `summarizeRun` (`runs.ts:405`), `renderRunEntry` (`:1171`) and `scripts/backlog-vault/audit-run.test.ts` present. Stale before this review: the Gap's and Depends on's hook and stamp paths, AC 1's `@bt/scripts` unit and hook path, AC 5's `node scripts/verify-shadow.ts`, the Reuse check's `scripts/verify-plan.ts` / `scripts/verify-record.ts` / `scripts/pre-commit-tests.ts`, and the S225 note's "if S225 is still waiting" branch. Fixed (amendment 1).
- **S228** (p121.093): depends on S226 (`todo`). `HOT_FILES` (`claims.ts:156`) still names `packages/domain/src/index.ts`; `e2e/select-specs.test.ts` present. A `git grep` for a bare `from "@bt/domain"` outside `packages/domain` finds none outside S228's fence; the tooling's other `@bt/domain` hits are strings (`scripts/laws/build-graph.test.ts:133`, `scripts/backlog-vault/pre-commit-tests.test.ts:114`) or a comment (`tools/eslint-rules/fixtures/packages/domain/game.ts:1`), and `bt/no-domain-arithmetic` matches declarations by path (`tools/eslint-rules/no-domain-arithmetic.js:64`), so subpath imports keep it working. Only the Reuse check's hook path was stale. Fixed (amendment 3).
- **S186** (p10000, from the brief): depends on S90 (`todo`, 9999). AC 8 named `scripts/backlog-vault/ci-law.test.ts`, now `scripts/laws/ci-law.test.ts`. The new command was run: `pnpm --filter @bt/laws exec vitest run ci-law.test.ts` → "Test Files 2 passed (2), Tests 18 passed (18)" (the filter also picks `grader-ci-law.test.ts`). `@bt/laws#test` declares `$TURBO_ROOT$/.github/**` (turbo.json), so a `ci.yml` change reruns it. `ml/` doesn't exist yet (S90 creates it). Fixed (amendment 2).

## Check 2b: adversarial pass

Checklist (`docs/v3/LOOP.md` §7, items 1-37), per story:

- **S226**: items 24, 6, 11, 18, 14, 10, 17.
  - **Item 24 breaks AC 1/AC 2:** a staged change to `e2e/select-specs.ts` (`@bt/e2e`, a unit with tests) runs no test in the hook, since `packageDirs` names only `domain`, `mlb-api`, `ports`, `functions`, `web` and `toolingDirs` only `scripts/backlog-vault`, `scripts/laws`, `tools`; AC 2's precise gate built on that selection would never select `@bt/e2e`'s tests, and a unit added later to `pnpm-workspace.yaml` would be skipped the same way. Amended: AC 1 reads the units from `readUnits` (`scripts/backlog-vault/verify-plan.ts:58`), with a unit test for an `e2e/` change and for an unlisted unit.
  - **Item 6 (ADR-030 rule 4 as amended) breaks AC 5:** `node scripts/verify-shadow.ts` would be a loose `scripts/*.ts`, which the amendment retired ("leaving only the commit hook's entry"); `scripts/tsconfig.json` includes only `pre-commit-tests.ts` and no unit lints a loose file, so the report would ship unchecked. Amended: `scripts/backlog-vault/verify-shadow.ts`.
  - **Item 6, the unit's declared inputs:** `@bt/backlog-vault#test` declares outside its folder only the root `package.json`, `scripts/lib/**`, `scripts/claude-review/**`, the hook's entry and named shell scripts (turbo.json), and `turbo.json` is outside S226's fence, so a test reading the real ledger or running a new script outside the unit would be an undeclared read the story can't declare. Amended: a note keeps its tests on fixtures inside the unit, and says to stop and report otherwise.
  - **Item 18:** the S225 note's "if S225 is still waiting" branch described a state that no longer holds. Rewritten as **After S225**.
  - **Item 10:** the **Depends on** line still holds only S222. Items 11, 14, 17: AC 3's stamp sequence matches `verify-stamp.ts`'s header (lines 12-15: `begin` removes, `end` writes only when the manifest matches), and `scripts/laws/ci-law.test.ts`'s `entryPointProblems` (lines 100-108) reads only the `BT_VERIFY_FULL=1` branch's `turbo run`, which AC 3's shadow run (on `--all`, `BT_VERIFY_FULL` unset) doesn't touch. No other break found.
- **S186**: items 6, 11, 34, 20.
  - **Items 11/6 (law P11):** P11 reads "`ci-passed` requires every check for a code change", while AC 8 keeps the `ml/` job out of `ci-passed`'s `needs`; `ci-law.test.ts` checks only the shards there (`:349`), so the grader passes a red `ml/` job that never blocks a merge. A law's reading isn't the agent's: amended with a note putting it to the owner beside AC 8's CI-job OK, and saying that adding the job to `needs` widens the fence (rule 10). Item 34: the P11 quote copied from LAWS.md's P11 row.
- **S228**: items 24, 14, 9. AC 4's grader (`git grep` over `*.ts`, `*.tsx`, `*.js`, `*.mjs`) matches only real imports: the tooling's `@bt/domain` strings are not import statements, and none is outside the fence. No generated file beyond those in its fence. No break found.
- **S264**: items 7, 6, 16, 24, re-checked only against what S225 changed (the tenth focused review and the design intake, both 2026-11-30, ran the full checklist on its ACs). S225 changed no path, command or law S264 names; `@bt/laws#test` now reruns on S264's `functions/src/**` changes (`test-load.test.ts`) with no AC change needed. No break found.
- **S258, S259**: items 6, 11, against HEAD (not eligible while S256 is `blocked`). S259 AC 3's "no unique constraint today" holds (`schema.ts:225`). No break found.

## Check 3: order

- S225 (121.09) is `done`, so S226's `prefer_after` is met and S226 is the next eligible tooling item after S264; S228 follows it by `depends_on`. S258 and S259 sit above S226 but wait on S256 (`blocked` on the owner's provider answer), so a run dispatches S226 first; no priority change needed. Nothing arrived since the last review but #839 (below). Nothing became obsolete or was quietly done.
- **Current baseline** (rule 17): S225's **Baseline:** line is reflected in note 01's **Pull-request checks** row (line 42). No drift.

## Duplication sweep (ADR-025)

`pnpm dup:check` (jscpd) at HEAD: "Found 0 clones" (351 files). Beyond jscpd, in what S225 added: the workspace's package-and-dependents graph is read three ways: `readPackages` / `withDependents` over a hand-written `packageDirs`, plus `toolingSuites`' `manifestDeps` (S225), in `scripts/backlog-vault/pre-commit-tests.ts:95-202`; `readUnits` in `scripts/backlog-vault/verify-plan.ts:58`; and `readGraph` / `reachedPackages` in `e2e/select-specs.ts:51,95`. Amendment: S226 AC 1 reads the backlog tool's graph once, from `readUnits`; e2e's reading is outside S226's fence and named in its note as a later item's. #839 (`migrate.ts:604-609` `originRepo` beside `runs.ts:845` `repoFromRemote`) stays an enhancement (below).

## Personal-data sweep (ADR-028)

S225 (the one `done` story since the last review) added no table, stored field, outside service, browser key or log line: tooling only. Of the stories in scope: S226 writes a shadow log in the git directory, a run-journal event and ledger rows holding task names, file paths and times, no personal data; S228 none; S186 none (pitch data); S264's tables carry law L3's `none` labels and its refusal line drops the path (AC 12); S259 names its fields in ADR-028's inventory and the deletion and download paths (AC 3, AC 4). None found missing.

## Issue triage

triage: since 2026-11-30T11:45:04Z → #839 (as of 2026-11-30T15:09:15Z)
#839 keep: still at HEAD, `scripts/backlog-vault/migrate.ts:604-609` (`originRepo`, `/github\.com[:/](.+?)(\.git)?$/`, falling back to the raw URL) beside `scripts/backlog-vault/runs.ts:845` (`repoFromRemote`, anchored, `undefined` on no match), both in `@bt/backlog-vault`; `migrate.ts` is S164's one-shot migration (`pnpm backlog:migrate`), so the two disagreeing costs nothing until it runs again, and no open bug exists for it to ride with in a group.
No open `bug` issue (the listing without `since` returned none), so no bug group is decided or proposed.

## Amendments

1. **S226** (`docs/v3/audit/2026-11-30/20261130T151143Z-S226-edit.md`): moved paths and the `@bt/backlog-vault` unit throughout; AC 1 reads the workspace graph from `readUnits` (an `e2e/` change and an unlisted unit selected, with tests); AC 5's report in `scripts/backlog-vault/`; an **After S225** note (declared inputs, `turbo.json` outside the fence) replacing the "shared with S225" note; a note naming e2e's graph reading as out of fence.
2. **S186** (`…T151144Z-S186-edit.md`): AC 8 names `scripts/laws/ci-law.test.ts` and `pnpm --filter @bt/laws exec vitest run ci-law.test.ts`; a P11 note for the owner's CI-job question.
3. **S228** (`…T151145Z-S228-edit.md`): the Reuse check's hook path.

`claims.ts review-edits` over the changed files: exit 0. `pnpm backlog:check`: "the frame notes and the story text records are consistent". No open pull request carries a text record for S226, S186 or S228 (each open PR's files listed through REST).

## Verdict

`amended`: the next items are sound once these fixes land; no decision blocks them. S186's P11 question waits for its own CI-job park; nothing new goes to `.pending/`.
