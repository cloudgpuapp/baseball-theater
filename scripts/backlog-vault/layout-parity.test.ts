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
import { parseAnswers, main as parityMain } from "./layout-parity.ts";
import { renderRecord } from "./text-records.ts";

/**
 * Each comparison runs many git and script processes: 8.1 s and 8.5 s for this file's two alone (2 workers), up to
 * 9.5 s under the full `@bt/backlog-vault` run with 2 workers, and 19.4 s under an unbounded parallel run (2026-12-02),
 * so 60 s leaves room (checklist item 42).
 */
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
		// Three changed helpers: one answers differently on its first line, one adds a second line, and one keeps its
		// output but exits nonzero; every line and exit code is compared, so each is caught.
		appendFileSync(join(l.product, "scripts/lib/checks.sh"), [
			"",
			"story_snapshot_status() { echo DONE; }",
			"eval \"$(declare -f story_snapshot_file | sed '1s/story_snapshot_file/_parity_ssf/')\"",
			"story_snapshot_file() { _parity_ssf \"$@\"; echo 'a second line'; }",
			"eval \"$(declare -f story_tip | sed '1s/story_tip/_parity_tip/')\"",
			"story_tip() { _parity_tip \"$@\"; return 3; }",
			"",
		].join("\n"));
		// A tool the checkout deleted is deleted in the changed worktree too (nothing compared reads this one).
		rmSync(join(l.product, "scripts/review-gate.sh"));
		// In process (the unchanged test drives the CLI as a child), so its lines are read directly.
		const old = process.env.BT_BACKLOG_CACHE;
		process.env.BT_BACKLOG_CACHE = l.env.BT_BACKLOG_CACHE;
		try
		{
			const lines: string[] = [];
			expect(parityMain(["--base", base, "--repo", l.product], (x) => lines.push(x))).toBe(1);
			// story_snapshot reads story_snapshot_file's answer, so its hash moves with the extra line too.
			expect(lines.filter((x) => x.startsWith("DIFFERENT")).sort()).toEqual(["DIFFERENT\tstory_snapshot S9", "DIFFERENT\tstory_snapshot_file S9", "DIFFERENT\tstory_snapshot_status S9",
				"DIFFERENT\tstory_tip S9"]);
			expect(lines).toContain("same\tshipping_commit S9");
			expect(lines.some((x) => /^layout-parity: \d+ of \d+ answers identical/.test(x))).toBe(true);
			expect(lines).toContain(`  base:    ${JSON.stringify("done")}\n  changed: ${JSON.stringify("DONE")}`);
			expect(lines.find((x) => x.includes("[exit 3]"))).toBeDefined();
			expect(lines.find((x) => x.includes("a second line"))).toBeDefined();
			expect(parityMain([], (x) => lines.push(x))).toBe(2);
			// The CLI's own exit code, as a child process: a base that is no commit fails.
			expect(runIn(l, "node", [join(VAULT, "layout-parity.ts"), "--base", "no-such-commit", "--repo", l.product]).status).toBe(1);
			expect(parityMain(["--base", "no-such-commit", "--repo", l.product], (x) => lines.push(x))).toBe(1);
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

	it("reads every framed answer: all its lines and a nonzero exit", () =>
	{
		const answers = parseAnswers("exit 0\nnoise\n@@\tS9\tstory_tip\texit 0\nabc1234\n@@end\n@@\tS9\tstory_snapshot_file\texit 2\nline one\nline two\n@@end\n");
		expect(answers.get("story_tip S9")).toBe("abc1234");
		expect(answers.get("story_snapshot_file S9")).toBe("line one\nline two [exit 2]");
	});
});
