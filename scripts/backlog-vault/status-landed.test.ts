/**
 * S294 AC 6: `github.ts status S<N> done` refuses a story with no landed entry newer than its newest completion in
 * every layout, not only the separate one (S293 AC 5): a story is done with a completion entry and a landed entry
 * naming its merged pull request (owner, 2026-12-02: "Yes, both (Recommended)"). A bug has neither, so `status B<N>
 * done` passes as before, and with no backlog checkout a story's done is refused, naming the clone step.
 */

import {
	afterEach, describe, expect, it,
} from "vitest";
import type { Layout } from "./backlog-layout-fixture.ts";
import {
	inlineLayout, runIn, separateLayout, writeIn,
} from "./backlog-layout-fixture.ts";
import { main as githubMain } from "./github.ts";

let layouts: Layout[] = [];
afterEach(() =>
{
	layouts.forEach((l) => l.cleanup());
	layouts = [];
});
const one = (l: Layout): Layout =>
{
	layouts.push(l);
	return l;
};

/** What github.ts says once past the landed check: the fixture's empty issue cache holds no issue to change. */
const PASSED = "no trusted issue carries";

/** github.ts's `status <id> done` in the fixture's product checkout, with `env`; returns the error it threw. */
function status(l: Layout, id: string, env = l.env): Error | undefined
{
	try
	{
		githubMain(["status", id, "done"], () => "", l.product, env);
		return undefined;
	}
	catch (error)
	{
		return error as Error;
	}
}

const COMPLETED = "audit/2026-12-01/20261201T000000Z-S9-completed.md";
const LANDED = "audit/2026-12-01/20261201T000100Z-S9-landed.md";

describe("S294 AC 6: status done needs a landed entry in every layout", () =>
{
	it("S294 AC 6: status S<N> done refuses without a landed entry in today's layout", () =>
	{
		const l = one(inlineLayout());
		writeIn(l.records, COMPLETED, "## 2026-12-01 — S9 completed\n\n| Captured (UTC) | `2026-12-01T00:00:00Z` |\n");
		expect(status(l, "S9")?.message).toContain("S9 has no landed entry newer than its newest completion entry");
		writeIn(l.records, LANDED, "## 2026-12-01 — S9 landed\n\n| Pull request | #12 |\n");
		expect(status(l, "S9")?.message).toContain(PASSED);
	});

	it("S294 AC 6: status B<N> done still passes", () =>
	{
		expect(status(one(inlineLayout()), "B12")?.message).toContain(PASSED);
		const s = one(separateLayout());
		expect(status(s, "B12")?.message).toContain(PASSED);
		// With no backlog checkout at all a bug still needs none.
		const none = {
			...s.env,
		};
		delete none.BT_BACKLOG_DIR;
		expect(status(s, "B12", none)?.message).toContain(PASSED);
	});

	it("S294 AC 6: status S<N> done with no backlog checkout names the clone step", () =>
	{
		const s = one(separateLayout());
		const none = {
			...s.env,
		};
		delete none.BT_BACKLOG_DIR;
		expect(status(s, "S9", none)?.message).toContain("pnpm backlog:clone");
		// The CLI exits nonzero on it, as on any refusal.
		expect(runIn(s, "node", ["scripts/backlog-vault/github.ts", "status", "S9", "done"], {
			BT_BACKLOG_DIR: undefined,
		}).status).not.toBe(0);
	});
});
