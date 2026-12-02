/**
 * test-setup.ts loads for every test file: each test is followed by one yield to the event loop, and the backlog's
 * variables are removed from process.env first (S293), so no fixture inherits a grader's or a developer's backlog.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
	describe, expect, it,
} from "vitest";
import { BACKLOG_ENV_KEYS, scrubBacklogEnv } from "./test-setup.ts";

const yields = () => (globalThis as { __btEventLoopYields?: number }).__btEventLoopYields;

describe("the event-loop yield after each test (test-setup.ts)", () =>
{
	it("is registered: no yield has run before the first test", () =>
	{
		expect(yields()).toBe(0);
	});

	it("ran after the first test", () =>
	{
		expect(yields()).toBe(1);
	});
});

describe("the backlog environment scrub (test-setup.ts, S293)", () =>
{
	it("removes every variable that redirects a backlog tool, and keeps the rest", () =>
	{
		const env: Record<string, string | undefined> = {
			PATH: "/bin",
			BT_BACKLOG_CACHE: "/c",
			BT_BACKLOG_PUSH_BACKOFF_MS: "10",
		};
		for (const k of BACKLOG_ENV_KEYS)
		{
			env[k] = "/x";
		}
		expect(scrubBacklogEnv(env)).toEqual({
			PATH: "/bin",
			BT_BACKLOG_CACHE: "/c",
			BT_BACKLOG_PUSH_BACKOFF_MS: "10",
		});
		expect(BACKLOG_ENV_KEYS).toEqual(expect.arrayContaining(["BT_AUDIT_LEDGER", "BT_BACKLOG_DIR", "BT_BACKLOG_REF", "BT_BACKLOG_LAYOUT", "BT_BACKLOG_LEDGER", "BT_BACKLOG_GIT"]));
	});

	it("runs for every backlog-vault test file: the config loads the setup file, and it scrubs process.env", () =>
	{
		// Only this unit's own files: its Turborepo task's inputs (laws' config is that unit's; S294 widens the inputs).
		expect(readFileSync(join(import.meta.dirname, "vitest.config.ts"), "utf8")).toMatch(/setupFiles: \["\.\/test-setup\.ts"\]/);
		expect(readFileSync(join(import.meta.dirname, "test-setup.ts"), "utf8")).toMatch(/^scrubBacklogEnv\(process\.env\);$/m);
		for (const k of BACKLOG_ENV_KEYS)
		{
			expect(process.env[k], k).toBeUndefined();
		}
	});
});
