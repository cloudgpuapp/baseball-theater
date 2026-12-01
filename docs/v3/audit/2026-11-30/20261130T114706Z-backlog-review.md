## 2026-11-30 — backlog review (`amended`)

| | |
|---|---|
| Entry | backlog review pass |
| Captured (UTC) | `2026-11-30T11:47:06Z` |
| HEAD at review | `3eae2200` (tree dirty) |
| Trigger | run R20261128T131047Z hard ceiling: S281 (#837) changed run-backlog SKILL.md and run-judge.md |
| Stories `done` since last review | S281 |
| In flight | none |
| Turn-cap hits read | none |
| Verdict | `amended` |

**Findings / amendments**

**Focused, mid-run review** (run R20261128T131047Z, twelfth), due by the run's hard ceiling: S281 (#837) changed `.claude/skills/run-backlog/SKILL.md` (Concurrency paragraph, step 6) and `.claude/agents/run-judge.md`. Focus per the brief: S281's rule edits; S225, S226 and S228 (the run's next three) against the merged S280 and S281; issue triage. Not a full sweep. The seed's own next three `todo` (S264, S258, S259) were outside this focus: S258 and S259 wait on S256 (`blocked`), and S264's open owner questions are carried below.

query: issues --since 2026-11-30T10:41:13.000Z → #824, #823 (as of 2026-11-30T11:38:09.000Z)
query: seed backlog --since 19f81e9e → S264, S258, S259, S253, S81, S202, S203, S204, S276, S268, S256, S225, S226, S281, S280
query: item S225 → S225
query: item S226 → S226
query: item S228 → S228

**1. S281's rule edits** (`git diff 3eae2200^1 3eae2200`). Read against `docs/v3/LOOP.md`, `CLAUDE.md`, `.claude/skills/*`, `.claude/agents/*` (`rg "red-stage|tripwire|stage's CI|check-end|audit.sh run|run_in_background"`): LOOP.md and CLAUDE.md never describe tripwires; run-backlog's step 6 summary (line 171) still lists `red-stage` among tripwires, consistent with the end check logging it. `run-judge.md`'s `stageCi` matches `runs.ts evidence` (line 1644: it reads CI once itself, without settling, so the judge, which runs before `audit.sh run`, sees it). Checklist items 17 (each label holds what it says), 29 (no CLAUDE.md rule changed), 32 (by-hand logging still allowed) held.
- **Finding, for the coordinator's rules pull request (rules frozen in a run):** step 6 tells the coordinator to run `scripts/audit.sh run` with `run_in_background: true` and no `timeout`. A background Bash call stops at its default 30 minutes, and `readStageCi` (`runs.ts:971-1010`) polls until `io.now() - begin >= STAGE_CI_WAIT_MS` (30 min, `runs.ts:732`) after a `git fetch` of up to two minutes, so with `stage` CI still running at minute 30 the command is killed before `check-end` writes its `not-settled` record; the coordinator re-runs and waits again instead of recording the run not clean. Fix: name a `timeout` above the wait (e.g. 2700000). Miss class for LOOP §7: widen item 25 ("a limit is stated in the unit the tool counts") to a wait inside a command fitting the caller's own limit on that command.

**2. Ground truth** (S225, S226, S228 at `3eae2200`):
- S225: deps none; prefer_after S224 `done`. `turbo.json`, `pnpm-workspace.yaml`, `scripts/pre-commit-tests.ts`, `scripts/backlog-vault/review-debt.test.ts`, `test-load.test.ts` exist. Note's "52 test files under scripts/, all in scripts/backlog-vault/" still holds (`find scripts -name '*.test.ts'` → 52, none outside). AC 9's `ci.yml` step `pnpm --filter @bt/scripts test` at `.github/workflows/ci.yml:119`. AC 10's stale comment still at `claims.ts:189` ("`e2e/` (not a workspace package"); S280 changed `claims.ts:691-699` beside `PACKAGE_OWN_CONFIG` (`:192`) without touching it. S280's root install/run hook barrier changes nothing: S225 is a barrier by its fence. S280/S281 added tests only to existing files (`claims.test.ts`, `runs.test.ts`, `audit-run.test.ts`); AC 2 sorts from its base. Turn cap 14 holds.
- S226: depends S222 `done`; prefer_after S225 `todo`. AC 3's `scripts/verify.sh:41` is `stamp_begin() {` (holds); `BT_VERIFY_LOCK_HELD` at `scripts/with-verify-lock.sh:24,34,104`. S281 touched `runs.ts`, `claims.ts` and step 6, all in S226's reuse check and fence; no AC broken, one note added (amendment). Turn cap 10 holds.
- S228: depends S226 `todo`. `HOT_FILES` still names `packages/domain/src/index.ts` (`claims.ts:156`). AC 4 fence: `git grep` of bare `@bt/domain` imports in `*.ts|*.tsx|*.js|*.mjs` outside the fence's paths → none (only `package.json` deps, `packages/mlb-api` comments, `turbo.json` task names, graders). No `scripts/backlog-vault/` file imports `@bt/domain`; the exception still covers the hot-file list. Turn cap 14 holds.

**2b. Adversarial** (scope: S225, S226, S228; no story inserted or rewritten since #836 but S226 here):
- S225 — items 9 (generated files: none regenerated), 11 (AC 7 vs S226 AC 1: the existing note orders them), 14 (AC 2's split pattern: "reads files outside `scripts/`"; S281's `audit-run.test.ts` runs `scripts/audit.sh` in a temp repo, tool side), 20 (CI runs everything on `stage`), 24 (AC 3's inputs are read from what tests read). Nothing breaks.
- S226 — items 1 and 2 (a killed `check-end` leaves `stage-ci-start` alone; S226's shadow log lives in the git dir, independent), 15 (shadow event vs S281's CI records: different writers; `run event` refuses `STAGE_CI_KINDS`, `claims.ts:282`), 16 and 17 (`summarizeRun`'s `default:` comment, `runs.ts:558-562`, lists the kinds that move no figure; a `shadow` kind would make it untrue), and the break: an AC 4 test that runs `audit.sh run` in a repo with an `origin` remote reaches `gh api` or waits 30 minutes in `check-end`; `audit-run.test.ts` avoids it by having no origin. Amended with an **After S281** note.
- S228 — items 9, 14 (AC 4's grep excludes `.sh`, so frozen graders `verify-S175.sh`, `verify-S213.sh` don't match), 18 (S268, S271, S274-S276 barrel wording note still stands), 24 (every bare importer is in the fence). Nothing breaks.

**3. Order.** S225 (121.09) < S226 (121.091) < S228 (121.093) stands: S226 pins the hook after S225's split; S228 measures through S226's selection. Nothing arrived since #836 (issues #823, #824 are S280/S281's own, closed `done`). No bug open.

**Current baseline:** S280 and S281 snapshots each carry one `**Baseline:**` line; S281 rewrote the "Parallel backlog runs (run records)" row (`01 Current baseline.md:45`).

**Previous review's carry-overs:** S264 AC 1(f)-(i), S273's placement, the package-hook and red-stage questions are still in `.pending/needs-input.md` (sections "Savant load", "Savant feeds", "Savant names", "Savant refusal", "Every pitch", "Package hooks", "Red stage"); S264's grader and ADR-031 not built yet; step 3.1's "`e2e/` (not a workspace package" still in `run-backlog/SKILL.md:61`. All carried. Newest parity entry (`20261130T104701Z-parity-review.md:41`) queues none.

**Duplication sweep** (S280: `claims.ts`; S281: `runs.ts`, `claims.ts`, `github-fake.ts`). `rg "originRepo|repoFromRemote|github\.com[:/]|remote get-url origin" scripts/`: `scripts/backlog-vault/migrate.ts:606` `originRepo` (regex `github\.com[:/](.+?)(\.git)?$`, returns the URL on no match) and `runs.ts:845` `repoFromRemote` + `runs.ts:897` `originRepo` parse origin's URL to `owner/repo` twice, differently. `migrate.ts` is live (`pnpm backlog:migrate`). No story owns either file's purpose, so this goes to the coordinator to file as an enhancement (one parser in `github.ts`, both callers using it), small enough for a later bug group. Pagination reuses `github.ts` `request`/`nextPage` (no duplicate). None in domain.

**Personal-data sweep** (S280, S281 code; S225, S226, S228): no table, stored field, outside service or browser key added; S281's journal records hold CI run IDs, URLs, statuses; its `console.error` lines (`runs.ts:1612`) print CI reasons, no personal fields. None found.

**Issue triage**
triage: since 2026-11-30T10:47:44Z → none (as of 2026-11-30T11:45:04Z)
No open `enhancement` or `bug` issue updated since; no open `bug` issue at all, so no group. Calls: 0 done, 0 moot, 0 keep, 0 story, 0 ideas, 0 group. Groups decided: none.

**Verdict:** `amended` (S226's note). No owner question new.
