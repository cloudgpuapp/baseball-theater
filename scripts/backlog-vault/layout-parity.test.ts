/**
 * S293 AC 3: layout-parity.ts on a fixture repository (today's layout, one done story and both reviews logged): the
 * checkout's tools unchanged from the base pass, and one helper changed to answer differently is caught, named.
 */

import { appendFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import {
	afterEach, describe, expect, it,
} from "vitest";
import type { Layout } from "./backlog-layout-fixture.ts";
import {
	commitIn, gitIn, inlineLayout, runIn, storyBody, VAULT, writeIn,
} from "./backlog-layout-fixture.ts";
import { main as parityMain } from "./layout-parity.ts";
import { renderRecord } from "./text-records.ts";

/** Each of these tests runs many git and script processes: about 8 s alone (2026-12-02), so twice that and more under the full parallel run (checklist item 42). */
const HEAVY = 60_000;

let layout: Layout | undefined;
afterEach(() =>
{
	layout?.cleanup();
	layout = undefined;
});

/** The fixture: S9 shipped (its snapshot records done) and both reviews logged, all committed. */
function fixture(): { l: Layout;
	base: string }
{
	const l = inlineLayout();
	layout = l;
	const body = `${storyBody("nine")}\n**Baseline:** S9 shipped.\n`;
	writeIn(l.records, "audit/2026-12-01/20261201T000001Z-S9-create.md", renderRecord({
		kind: "create",
		id: "S9",
		date: "2026-12-01",
		stamp: "2026-12-01T00:00:01Z",
		head: "h",
		body,
		title: "t",
		reason: "r",
	} as Parameters<typeof renderRecord>[0]));
	writeIn(l.records, "audit/2026-12-01/20261201T000002Z-S9-snapshot.md", renderRecord({
		kind: "snapshot",
		id: "S9",
		date: "2026-12-01",
		stamp: "2026-12-01T00:00:02Z",
		head: "h",
		body,
		status: "done",
		record: "x",
	} as Parameters<typeof renderRecord>[0]));
	writeIn(l.records, "audit/2026-12-01/20261201T000003Z-S9-completed.md", "## 2026-12-01 — S9 completed\n\n| Captured (UTC) | `2026-12-01T00:00:03Z` |\n| Shipped in | the commit that adds this entry |\n");
	for (const kind of ["review", "parity"])
	{
		expect(runIn(l, "bash", ["scripts/audit.sh", kind, "--verdict", "continue", "--trigger", "t", "--findings", "query: x"]).status).toBe(0);
	}
	return {
		l,
		base: commitIn(l.product, "S9 shipped; reviews"),
	};
}

const parity = (l: Layout, base: string) => runIn(l, "node", [join(VAULT, "layout-parity.ts"), "--base", base, "--repo", l.product]);

describe("S293 AC 3: layout-parity.ts", {
	timeout: HEAVY,
}, () =>
{
	it("S293 AC 3: unchanged tools pass", () =>
	{
		const { l, base } = fixture();
		const r = parity(l, base);
		expect(r.status, r.stdout + r.stderr).toBe(0);
		expect(r.stdout).toContain("1 stories whose snapshot records done");
		expect(r.stdout).toContain("same\tstory_tip S9");
		expect(r.stdout).toContain("same\tshipping_commit S9");
		expect(r.stdout).toContain("same\treview-debt.sh --json");
		expect(r.stdout).toContain("same\taudit.jsonl");
		expect(r.stdout).toContain("same\tstory_own_changed_files (fixture branch)");
		expect(r.stdout).toMatch(/linked \d+ node_modules folder\(s\) \(the lockfiles match\)/);
		expect(r.stdout).not.toContain("DIFFERENT");
		// Its worktrees and fixture branches are gone.
		expect(gitIn(l.product, "worktree", "list").split("\n")).toHaveLength(1);
		expect(gitIn(l.product, "branch", "--list", "layout-parity-*")).toBe("");
	});

	it("S293 AC 3: a changed helper is caught", () =>
	{
		const { l, base } = fixture();
		appendFileSync(join(l.product, "scripts/lib/checks.sh"), "\nstory_snapshot_status() { echo DONE; }\n");
		// A tool the checkout deleted is deleted in the changed worktree too (nothing compared reads this one).
		rmSync(join(l.product, "scripts/review-gate.sh"));
		const r = parity(l, base);
		expect(r.status).toBe(1);
		expect(r.stdout).toContain("DIFFERENT\tstory_snapshot_status S9");
		expect(r.stdout).toContain("same\tstory_tip S9");
		expect(r.stdout).toMatch(/layout-parity: \d+ of \d+ answers identical/);
		// The same comparison in process: only that helper's answer differs.
		const old = process.env.BT_BACKLOG_CACHE;
		process.env.BT_BACKLOG_CACHE = l.env.BT_BACKLOG_CACHE;
		try
		{
			const lines: string[] = [];
			expect(parityMain(["--base", base, "--repo", l.product], (x) => lines.push(x))).toBe(1);
			expect(lines).toContain("DIFFERENT\tstory_snapshot_status S9");
			expect(parityMain([], (x) => lines.push(x))).toBe(2);
			expect(parityMain(["--base", "no-such-commit", "--repo", l.product], (x) => lines.push(x))).toBe(1);
			expect(lines.filter((x) => x.startsWith("DIFFERENT"))).toEqual(["DIFFERENT\tstory_snapshot_status S9"]);
			expect(lines).toContain(`  base:    ${JSON.stringify("done")}\n  changed: ${JSON.stringify("DONE")}`);
		}
		finally
		{
			if (old === undefined)
			{
				delete process.env.BT_BACKLOG_CACHE;
			}
			else
			{
				process.env.BT_BACKLOG_CACHE = old;
			}
		}
	});
});
