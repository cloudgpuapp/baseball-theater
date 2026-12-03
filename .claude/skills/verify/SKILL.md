---
name: verify
description: Prove the Baseball Theater v3 working tree is healthy with a single exit code. Use after any code change, before declaring a story done, and when a loop/goal asks whether the app works.
---

# Verify

## Single gate (required)

```bash
pnpm verify
```

This is the truth signal. Exit code **0** means:

1. ESLint passes in every unit the change reaches (each unit's `lint` task)
2. Type checks and builds succeed (each unit's `typecheck` and `build` tasks)
3. Vitest passes in every unit the change reaches **with its coverage thresholds** (each unit's `test` task)

Exit code **non-zero** means the change is not done. Do not claim success.

**One at a time.** `pnpm verify` runs `scripts/with-verify-lock.sh pnpm verify:run`: the gate itself is `verify:run`, and the wrapper holds one lock shared by every worktree of the repository (`<git common dir>/bt-verify.lock`), so parallel workers queue for the gate instead of running three or four at once, which timed tests out (owner, 2026-11-23: "yeah, one at a time lock"). A waiting run prints `verify lock: waiting for the pnpm verify in <worktree> (pid <n>)…`, then `verify lock: acquired after <n> s`; a lock whose holder's pid is gone is taken over. The exit code is the gate's. CI (`GITHUB_ACTIONS`) skips the lock, and `BT_VERIFY_LOCK=0` skips it locally. Inside `scripts/audit.sh story` those lines land in the verify log, so a run that seems slow to start may be waiting its turn. Because the wait counts toward its time, run `pnpm verify` and `scripts/audit.sh story` in the background (`run_in_background: true`) with a `timeout` of `7200000` (two hours, the most a background call takes; one given no `timeout` stops at 30 minutes, which the lock's wait plus the gate can pass) rather than under the Bash tool's 10-minute limit.

The output is kept short to save context (owner, 2026-11-04): tests print a dot each, logs only from failing tests, and coverage as totals per package; a failure still prints in full, and a missed floor names the metric. For the per-file coverage table, run `pnpm --filter <package> exec vitest run --coverage`.

**What `pnpm verify` runs** (ADR-030, S168): the tasks a change reaches, each unit's `lint`, `typecheck`, `test` (with its coverage floors), `build` and `size`, and the root `dup:check` and `format:md` tasks (not `backlog:check` since S294, owner, 2026-12-02: "Amend ADR-030 (Recommended)": the backlog repository's CI runs it on the records, which live there), for the files that differ from the merge base with `stage` (committed, uncommitted and untracked alike), their units' dependents and the tasks that name them as inputs, replaying unchanged tasks from the local Turborepo cache, at half the cores. The law tests are `@bt/laws#test` (`scripts/laws/`) and the backlog tool's own tests `@bt/backlog-vault#test` (`scripts/backlog-vault/`), so a product change replays the tool's tests and reruns the law tests only when they declare a file it changed (ADR-030 rule 4, S225). `pnpm verify --full` (or `BT_VERIFY_FULL=1`) executes every task again, reading no cache: `scripts/audit.sh story --reverify` and Deploy's `verify` job use it.
**The finishing gate** (`scripts/audit.sh story`) runs the full graph with the local cache, replaying unchanged tasks (`pnpm verify --all`; owner, 2026-11-26: "Full suite, cached"), and its ledger entry lists the tasks that ran, were replayed and were not affected. Every push to `stage` or `main` runs everything: CI sets `BT_VERIFY_FULL=1` there, so a wrong narrowing or an undeclared input shows on `stage` before it ships.

**The stamp** (S222): a full run (`--all` or `--full`) that exits 0, on a tree no file of which changed while it ran, writes a stamp of that tree (each tracked and untracked, not ignored, file's path, mode and content hash) to the worktree's own git directory; a failed full run removes it, and a narrowed run never touches it. The commit hook (`scripts/backlog-vault/pre-commit-tests.ts`) skips its test rerun when the tree still matches the stamp (`scripts/backlog-vault/verify-stamp.ts`), so write everything the commit holds (a changelog fragment, the code) before the gate. That is a bug's order (`pnpm verify --all`, then its commit). A story's gate runs after its commit since S294 (`scripts/audit.sh story` refuses a dirty product tree and pushes its completion fragment to the backlog repository, outside this tree), so its commit gets no stamp from it; the allowance the tools still make for a completion fragment in the tree dates from when the ledger lived here.

**The shadow run** (S226; owner, 2026-11-28, asked "Should I create the speed review's tooling stories T1–T7 in the backlog?": "Yes, all seven"): every finishing gate (`pnpm verify --all`, from `scripts/audit.sh story` or a bug's own run) first runs the **precise gate** beside it, the narrowed `pnpm verify`'s lint and type checks, the root tasks, and only the tests the commit hook's import-graph selection picks (`scripts/backlog-vault/test-selection.ts`), without coverage floors, then times both and records whether they agreed: a **miss** when the full gate failed and the precise one passed, a **disagreement** the other way round (`scripts/backlog-vault/verify-shadow.ts`). The full gate alone decides, its exit and its stamp unchanged; the shadow's output goes to `bt-verify-shadow.log` and its results to `bt-verify-shadow.jsonl` in the worktree's own git directory, a story's completion fragment carries them as `Shadow gate` rows, and under `/run-backlog` each is the item's `shadow` event in the run journal. It adds the precise gate's own time to each finishing gate (the speed review's estimate: under a minute for a test-only change, about 80–110 s for a service or component change); its median times partly measure the cache, since the precise gate's tests always run while the full gate replays every task whose inputs an earlier run already passed. A precise gate still running after 15 minutes (`BT_VERIFY_SHADOW_TIMEOUT`, in seconds) is killed and recorded as failed, timed out, so the full gate still starts; the killed child is `pnpm`, so turbo, its tasks and any Vitest workers keep running as orphans until they finish (the timeout only keeps the gate from waiting forever). **`BT_VERIFY_SHADOW=0` turns it off**; it never runs under GitHub Actions, on a narrowed run or on `--full`. `node scripts/backlog-vault/verify-shadow.ts precise` runs the precise gate alone, and `node scripts/backlog-vault/verify-shadow.ts report` says where the trial stands (20 pull requests observed completes it; making the precise gate the finishing gate is the owner's ADR-030 rule 8 decision, not this run's).

### What this covers

| Check                    | How                                                                     |
| ------------------------ | ----------------------------------------------------------------------- |
| Lint                     | each unit's `lint` task (`pnpm lint` runs them all)                     |
| Unit / integration tests | each unit's `test` task (coverage and its floors), in Turborepo's graph |
| Coverage floors          | Per-package Vitest thresholds                                           |
| Types + production build | each unit's `typecheck` and `build` tasks                               |
| HTTP schedule/game smoke | Covered by `functions/src/handlers/api.test.ts` (fixture API)           |

### What this does **not** cover yet

- Visual pitch-animation correctness (manual / future Playwright)
- Cloudflare Workers runtime, Postgres, and Logto adapters (not wired yet; ADR-017–019)
- Live MLB network calls (fixtures only by default)
- Deployed Hosting/Functions health

When a story needs a check beyond `pnpm verify`, add a **named test or script** and put that command in the story’s acceptance criteria. Do not rely on “looks right.”

## Faster local loops (optional)

While iterating inside one package:

```bash
pnpm --filter @bt/domain test
pnpm --filter @bt/functions test
pnpm --filter @bt/web test
pnpm lint
```

Still run **`pnpm verify`** before marking a goal/story complete.

When finishing a backlog story, also add its one-paragraph `**Baseline:**` line with `scripts/audit.sh edit <ID>` (rule 17; pushed to the backlog repository as it is written), write its changelog fragment `changelog.d/<ID>.md` (rule 16), commit the fragment with the code, and then run `scripts/audit.sh story <ID>`, which records the ship-time snapshot (`done`) before it runs the grader and `pnpm verify` (rule 5), and pushes both entries to the backlog repository (`pnpm backlog:commit`); after the merge the coordinator records a landed entry (`scripts/audit.sh landed S<N> --pr <n>`) and only then GitHub's `status:done`. Verify alone is not enough if the text records are inconsistent: `pnpm backlog:commit` runs the records' fast check before every push, and the backlog repository's CI runs `pnpm backlog:check` on them (`pnpm verify` no longer does, since S294).

## Capture the run (required to call a story done)

`pnpm verify` prints and forgets. Once a finished story's code is committed, capture the story's grader run and the verify run into the ledger:

```bash
scripts/audit.sh story S14
```

This runs `scripts/verify-S14.sh` and `pnpm verify` for real, writes a new ledger fragment, `audit/<YYYY-MM-DD>/<stamp>-<ID>-completed.md` in the backlog checkout (`BT_BACKLOG_DIR`, else `<main checkout>/.backlog`; never appending to the frozen `AUDIT.md` there), listing every check the grader performed with its PASS/FAIL, commits and pushes it to the backlog repository (`pnpm backlog:commit`; a failed run pushes nothing), and prints a summary block. It refuses a dirty product tree: the entry's `Shipped in` row names the product commit the story ships in (`shipping_commit` reads it), so the code is committed first, and a fix round commits and runs it again, the newest entry winning. A story is done with this completion entry and, once its pull request merges into `stage`, a landed entry (owner, 2026-12-02: "Yes, both (Recommended)").

Never hand-write a ledger entry. A hand-written entry is indistinguishable from a fabricated one, which is the whole thing the file exists to rule out.

**A grader is a commit-time proof of its own story** (S84): it is expected to pass against the code as of its story's commit, not forever. To re-check a shipped story, `scripts/audit.sh story <ID> --reverify` runs today's grader in a worktree at the story's shipping commit. What must hold on every commit is a law in `docs/v3/LAWS.md`, and `pnpm verify` — this skill's gate — is what enforces it.

Do **not** start another backlog story or `/goal` while the finished story’s changes are still uncommitted — commit first.

## Recipe maintenance

If you discover a new way a change can be “green” on verify but wrong in the product, add:

1. An automated test that fails for that case, **or**
2. A script invoked from `pnpm verify` / story AC

Then update this file with the new step.
