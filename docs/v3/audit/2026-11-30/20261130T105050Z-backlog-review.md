## 2026-11-30 — backlog review (`amended`)

| | |
|---|---|
| Entry | backlog review pass |
| Captured (UTC) | `2026-11-30T10:50:50Z` |
| HEAD at review | `9f24a2d6` (tree dirty) |
| Trigger | the run's hard ceiling: S280 (#834) changed .claude/skills/run-backlog/SKILL.md step 3.1, run R20261128T131047Z, focused |
| Stories `done` since last review | S280 |
| In flight | none |
| Turn-cap hits read | none |
| Verdict | `amended` |

**Findings / amendments**

Focused mid-run review (run R20261128T131047Z, `.claude/skills/run-backlog/SKILL.md` step 2, "Reviews inside a run"): the hard ceiling, S280 (#834) changed step 3.1 of run-backlog's SKILL.md. Focus as briefed: (1) that line against `docs/v3/LOOP.md`, `CLAUDE.md` and the other skills and agents; (2) S281 (next), S225, S226 and S228 against the merged S280 and B831; (3) issue triage. Not a full sweep. In flight: none (S268 parked for its design match, S256 waiting on the owner).

query: seed backlog --since 788b9b57 → S264, S258, S259, S253, S81, S202, S203, S204, S276, S268, S256, S281, S225, B831, S280, S273, S262, S234
query: issues --since 2026-11-30T09:26:18.000Z → #831, #824, #823, #810, #807, #762, #757, #713, #704 (as of 2026-11-30T10:41:13.000Z)
query: item S281 → S281
query: item S225 → S225
query: item S226 → S226
query: item S228 → S228
query: text matchup-cards.spec → S204, S267
query: text scoreboard-card-height.spec → S269
query: path e2e/flows/ → S89, S135, S142, S151, S152, S193, S196, S198, S202, S204, S232, S236, S264, S267, S268, S269, S271, S274, S275, S276, S279

The seed's "next 3 todo" (S264, S258, S259): S258 and S259 depend on S256 (`blocked`) and can't start; S264 (103.2) parks at its AC 1 on the owner's legal and private-repository questions, and the last review (20261130T094221Z) checked it against L19, A10 and A8, with no change to it or its dependencies since. So the next buildable items are the brief's: S281, S225, S226, S228.

## Focus 1: run-backlog step 3.1 (S280's line) against the other rule files

- Diff `788b9b57..9f24a2d6 -- .claude/skills/run-backlog/SKILL.md`: one line, step 3.1. It matches the code it describes: `scripts/backlog-vault/claims.ts:686` `INSTALL_HOOKS` (the seven names), `hookReason` (`:694-705`: install hook; `pre`/`post` of an existing root script; a script whose `pre`/`post` partner exists), `rootScriptChange` (`:727`), and the `touched` path at `:1766-1768`.
- `rg "one added script|added script|install hook|run hook|INSTALL_HOOKS"` over the tree outside the ledger: no other rule file restates the root-script exception. `docs/v3/LOOP.md` (only `:124`, `:184` say "barrier", both about pull requests), `CLAUDE.md` (no barrier rule) and `.claude/agents/run-judge.md:17-18` (a barrier as the run judge's evidence) don't contradict it. Step 3.2's hot-file list says "the root `package.json` (one added script, step 1)", which defers to step 1's wording, so it stays true.
- **Finding (owner question, not amended): the reason S280 gives also covers a workspace package's own `package.json`, which stays wholly excepted.** Step 3.1 makes a root hook a barrier "since either changes what every item installs or runs". `PACKAGE_OWN_CONFIG` (`claims.ts:186`, `/^(packages\/[^/]+|functions|web)\/(package\.json|…)$/`) excepts any change to `web/package.json`, `functions/package.json` or `packages/<name>/package.json`, and `isBarrierPath` (`:676`) passes it without reading it. Input that breaks the stated reason: a story adds `"postinstall": "…"` to `web/package.json`; `pnpm install` runs workspace packages' lifecycle scripts, so every later item's `scripts/worktree-for.sh` install runs it, yet the story ran beside others. Likewise `"prelint"` in `web/package.json` runs before `web#lint` in every `pnpm verify`. The owner's 2026-11-30 answer ("Hooks run alone (Recommended)") was asked of the root `package.json` only, and the 2026-11-22 answer ("Don't count them (Recommended)") excepted a package's `package.json` for coverage floors, so whether to narrow that exception is the owner's call, not this review's. Rules freeze while the run is in flight; asked in the reply and in frame note 00's next-review bullet.
- **Stale text carried (to the overseer, for the wave boundary's rules pull request):** step 3.1 still says "`e2e/` (not a workspace package; …)", false since S168 (`pnpm-workspace.yaml` lists `e2e`). S225's note already names it and passes it to the coordinator; S280 rewrote this line without fixing it. Not amended here (rule file, rules freeze).

## Check 1: coverage

- S280's change is covered by its own grader and claims tests; no new work beyond the owner question above. B831 (#831, closed at `144b02de` via #833) split `e2e/flows/matchup-cards.spec.ts` and `e2e/flows/scoreboard-card-height.spec.ts` into one test per width, keeping each old title as the `describe` title. No open story names either spec (`text` queries above: only `done` S204, S267, S269); S267's and S269's graders grep for those titles, which still appear, and are frozen (`--reverify` runs at their shipping commits). S268 (parked, fence `e2e/flows/`) names no flow spec by file.
- The previous parity review's (20261130T093437Z) items for the next backlog review, S264 and law L19, and S256's FEATURES/INTENT reach: both answered by the 20261130T094221Z backlog review (S264 AC 12 joined L19's drive; S256 AC 4 and its fence amended). Nothing further.
- No ADR accepted and no workspace package added since 788b9b57 (`git diff --stat 788b9b57 HEAD`: `.claude/skills/run-backlog/SKILL.md`, `scripts/backlog-vault/claims*.ts`, `scripts/verify-S280.sh`, `e2e/flows/` two specs, records).
- No open `bug` issue (REST listing below), so none waits for a fields block.

## Check 2: ground truth (S281, S225, S226, S228) at HEAD 9f24a2d6

- **S281** (121.086): depends none; prefer after S280, `done` (#834). Paths: `scripts/backlog-vault/runs.ts` (`check-end` `:1057`, `evidence` `:1117`, `summarizeRun` `:346`, `runEvidence` `:580`, `renderRunEntry` `:666`), `claims.ts` `TRIPWIRE_KINDS` `:261` (`red-stage`, `revert`, `escape`), `github.ts` `request` `:165` and `nextPage` `:111`, `github-fake.ts` present, `.claude/agents/run-judge.md` present, `.github/workflows/ci.yml` present (`on: push`, `concurrency: ci-${{ github.ref }}`, `cancel-in-progress: true`, so a superseded `stage` run reads `cancelled`, not red, as AC 1 says). `check-end` is called only from `scripts/audit.sh:730` (`run`), with `--abandoned` or `--rerecord` passed through (`:721`, `:730`). GraphQL confirmed refused in this session (`gh pr list` answered HTTP 403 naming REST), so AC 2's REST-only stays right. Fence: `scripts/backlog-vault/`, `run-judge.md`, run-backlog SKILL.md, records; every AC's file lies inside. S280 merged into `claims.ts` and the SKILL's step 3.1, which S281 doesn't touch (its AC 6 is step 3's **Concurrency** and step 6), so no conflict. Turn cap 7 → 8 (amendment below).
- **S225** (121.09): depends none; prefer after S224, `done`. Its owner ruling is recorded. Paths: `turbo.json:150` `@bt/scripts#test`, `ci.yml:119` `pnpm --filter @bt/scripts test` (AC 9's claim holds), `docs/v3/LAWS.md` names `@bt/scripts#test` 9 times (the Gap's nine rows), `scripts/backlog-vault/review-debt.test.ts`, `scripts/pre-commit-tests.ts`, `scripts/verify-plan.ts`, `scripts/verify-stamp.ts` all exist; `PACKAGE_OWN_CONFIG` at `claims.ts:186` (AC 10) still exists after S280. S280 added `S280 AC 1` tests to `claims.test.ts` (`:428-470`), which AC 2 sorts like any other at its base. No change needed.
- **S226** (121.091): depends S222, `done`; prefer after S225 (`todo`, before it). `scripts/verify.sh:41` `stamp_begin` (AC 3's citation still right), `:51-58` the `BT_VERIFY_FULL` path stamping, `:62` `--all` stamping; `scripts/with-verify-lock.sh:34,104` `BT_VERIFY_LOCK_HELD`. Neither S280 nor B831 touched its files. No change needed.
- **S228** (121.093): depends S226, `todo`, listed. `e2e/select-specs.test.ts` exists; `git grep -l` for a bare `@bt/domain` import over `*.ts *.tsx *.js *.mjs` outside `packages/domain/`, `packages/ports/src/`, `functions/src/`, `web/src/`, `scripts/backlog-vault/` finds only `e2e/select-specs.test.ts`, already in its fence, so AC 4 can be met inside it; B831's specs import no domain. S280 changed neither `HOT_FILES` nor step 3.2. No change needed.

## Check 2b: adversarial pass

- **S281** (next, amended at 20261130T094221Z; checked again against HEAD): applied *1 interrupted work*, *2 state that must survive a restart*, *4 the real source of truth*, *5 unsettled states*, *12 boundaries*, *11 contradictions*, *25 a limit in the unit the tool counts*, *17 a structured value says what its label says*.
  - **Broken (2, state across a re-run):** AC 4 records "stage CI not settled" in the journal and `summarizeRun` calls the run not clean; `check-end` is re-run after any refusal (`audit.sh:730-733`, exit 1, nothing written). Sequence: `check-end` at 12:00 waits 30 minutes, records "not settled"; the coordinator re-runs at 12:40 after CI settled green; the old record still stands and the run is recorded not clean. **Amended:** each read leaves a start record and a result record; the newest result decides; a test covers "not settled" then green.
  - **Broken (1 and 25, interrupted work, a limit's unit):** `check-end` may wait about 30 minutes inside `scripts/audit.sh run`, which the coordinator runs from a Bash call stopped at 2 minutes by default (10 at most): it is killed mid-wait and nothing is recorded, so the summary can't tell an unread history from a green one. **Amended:** a start record with no result reads "stage CI not read: check-end did not finish"; AC 6's SKILL text says step 6 runs `scripts/audit.sh run` in the background.
  - **Broken (12 and 4, an unbounded range, the wrong source):** AC 1 reads runs created at or after `startedAt`, with no upper bound. `audit.sh run --journal .run/ended/R1.json` (`--rerecord`, `audit.sh:721`) re-records ended run R1 hours later: the read takes run R2's 15:00 red `stage` as R1's tripwire. **Amended:** `--rerecord` reads no CI and summarizes the records its journal already holds; `--abandoned` reads none.
  - Checked and holding: 5 (a run in progress is waited on, never green; a cancelled run is not red, matching `cancel-in-progress`); 11 (logging is not a refusal; `revert` and `escape` stay manual, AC 6); 17 (the run entry's "stage CI not read" names its reason).
- **S225**: applied *9 generated files inside the fence* (`pnpm-lock.yaml`, `pnpm-workspace.yaml` in it), *11* (AC 2's "no test lost" vs AC 6's split: same names, no `expect` lost), *14 matching too broadly* (AC 7's staged-file selection), *24 a list that claims a class* (AC 5's "every row that named `@bt/scripts#test`": 9 rows at HEAD), *29 a CLAUDE.md rule changes its procedure* (AC 9 covers CLAUDE.md and the verify skill). Nothing S280 or B831 changed breaks it.
- **S226**: applied *1* (a failed gate's result outlives its fix, AC 4), *16 what a tool actually sees* (the shadow run never calls `pnpm verify`, so `stamp_begin` can't clear the stamp, `verify.sh:41-53`), *15 shared state* (S222's stamp, AC 3's tests), *20* (CI unchanged, AC 6). Holds at HEAD.
- **S228**: applied *30 an AC that removes a thing* (AC 3 may remove the barrel; S268, S271, S274-S276 told by its note), *14* (AC 4's `git grep` over source extensions, not `.sh`), *24* (every consumer: the `git grep` above), *11* (AC 2 parks without converting). Holds at HEAD.
- No story in scope adds a table, column, index, migration or query pattern, so the db-reviewer list doesn't apply.

## Check 3: order

Order 121.086 (S281) → 121.09 (S225) → 121.091 (S226) → 121.093 (S228) stands: all four are barriers and run one at a time; S280's merge removes S281's only `prefer_after`; S226 prefers after S225 (shared commit hook), S228 depends on S226. B831 closed (#833). Nothing new arrived since the last review besides S280 and B831 finishing, and #824 (S281), #810, #807, #762, #713, #704 updated by the previous review's applied edits, whose text the 094221Z review already placed. No priority change.

Current baseline: S280's row edit is in `01 Current baseline.md` (the parallel-runs row names `INSTALL_HOOKS`), and S280's text carries its `**Baseline:**` line. B831 is a bug (no row).

## Duplication sweep (ADR-025)

Code added since 788b9b57: `scripts/backlog-vault/claims.ts` (S280: `INSTALL_HOOKS`, `hookReason`) and `e2e/flows/matchup-cards.spec.ts`, `e2e/flows/scoreboard-card-height.spec.ts` (B831). `rg "postinstall|preinstall"` over `scripts tools e2e functions/src` (tests aside): only `claims.ts`, S280's grader and S168's frozen grader (a different exemption list for law L14's scripts). B831's two specs each keep their own measuring helper, as before the split (they measure different cards). None found.

## Personal-data sweep (ADR-028)

S281 keeps CI run URLs and ids in the local journal and the run's ledger entry, and its warnings name a `gh` failure's reason: no personal data. S225, S226 (a shadow log in the git directory), S228: tooling only. S280 and B831 add no store, field, service, browser key or log line. None found.

## Issue triage

triage: since 2026-11-30T09:36:01Z → none (as of 2026-11-30T10:47:44Z)

No open `enhancement` or `bug` issue updated since the last triage (REST listing per the skill, both labels); no open `bug` issue at all, so no group to form or join. Calls: done 0, moot 0, keep 0, story 0, ideas 0, group 0.

## Amendments

- **S281**: each CI read leaves a start and a result record, the newest result decides, a start with no result is not clean; `--rerecord` and `--abandoned` read no CI; step 6 runs `scripts/audit.sh run` in the background; turn cap 7 → 8. Recorded at `docs/v3/audit/2026-11-30/20261130T104927Z-S281-edit.md`.
- Frame note 00's Backlog reviews notes updated.

## Owner question

- Should a workspace package's own install or run hook (`postinstall`, `prepare`, `pre<name>`/`post<name>` added to `web/`, `functions/` or `packages/<name>/package.json`) also make its story a barrier, as S280 does for the root `package.json`? Today any change to those files is excepted (`claims.ts:186`). Not blocking: no story in the backlog adds one.
