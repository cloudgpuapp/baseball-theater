/**
 * Runs before every test file (vitest.config.ts `setupFiles`). Many of these tests call git, bash and
 * the debt scripts synchronously (execFileSync / spawnSync) for a long stretch (review-debt.test.ts
 * alone takes about 45 s), which blocks the worker's event loop, so its progress messages to the main
 * process time out (`[vitest-worker]: Timeout calling "onTaskUpdate"`, seen in CI on #132 and on
 * stage's push of 6f149855). After each test the worker yields once to the event loop, so those
 * messages go out between tests. The count lets test-setup.test.ts prove the hook runs.
 *
 * It also removes the backlog's variables from `process.env` (S293), before any test runs: many fixtures copy
 * `process.env` into the tools they run, and a `BT_AUDIT_LEDGER` or `BT_BACKLOG_DIR` inherited from whoever ran
 * vitest (a grader under `scripts/audit.sh story`, or a developer with a separate backlog checkout) would point a
 * fixture's writes at the real backlog. A test that wants one sets it in its own fixture's environment.
 */
import { afterEach } from "vitest";

/**
 * The variables that redirect where a backlog tool reads or writes records: the caller's inputs (`BT_AUDIT_LEDGER`,
 * `BT_BACKLOG_DIR`, `BT_BACKLOG_REF`, the commit helper's `BT_BACKLOG_TOOL_DEV`, `backlog:clone`'s `BT_BACKLOG_REMOTE`,
 * `BT_BACKLOG_TOOLS`), every answer the shell resolver exports (scripts/lib/backlog-dir.sh), and `BT_RUN_STATE_WARNED`,
 * which silences the old run state's warning (S295) a test may need to see. `BT_BACKLOG_CACHE`
 * and `BT_BACKLOG_PUSH_BACKOFF_MS` are not among them: a fixture sets its own, and neither reaches a record.
 */
export const BACKLOG_ENV_KEYS = ["BT_AUDIT_LEDGER", "BT_BACKLOG_DIR", "BT_BACKLOG_REF", "BT_BACKLOG_TOOL_DEV", "BT_BACKLOG_REMOTE", "BT_BACKLOG_TOOLS",
	"BT_BACKLOG_LAYOUT", "BT_BACKLOG_ROOT", "BT_BACKLOG_LEDGER", "BT_BACKLOG_RECORDS", "BT_BACKLOG_FRAME", "BT_BACKLOG_NOTES", "BT_BACKLOG_GIT",
	"BT_BACKLOG_GIT_DIR", "BT_BACKLOG_MAIN_REF", "BT_BACKLOG_INDEX", "BT_BACKLOG_RUNS", "BT_BACKLOG_PENDING", "BT_RUN_STATE_WARNED"] as const;

/** Removes {@link BACKLOG_ENV_KEYS} from `env`, in place; returns it. */
export function scrubBacklogEnv<T extends Record<string, string | undefined>>(env: T): T
{
	for (const k of BACKLOG_ENV_KEYS)
	{
		delete env[k];
	}
	return env;
}

scrubBacklogEnv(process.env);

const counter = globalThis as { __btEventLoopYields?: number };
counter.__btEventLoopYields = 0;

afterEach(async () =>
{
	await new Promise((resolve) => setImmediate(resolve));
	counter.__btEventLoopYields = (counter.__btEventLoopYields ?? 0) + 1;
});
