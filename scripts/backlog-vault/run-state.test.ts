/**
 * S295: a /run-backlog run's state and the owner's questions live in the backlog repository (runs/<run id>/,
 * runs/between/, runs/ended/, pending/needs-input.md) and every reader finds them through the resolver (backlog-dir.ts
 * runState, backlog-dir.sh backlog_run_state). Every test runs the real tools, copied into a separate-layout fixture
 * (run-state-fixture.ts), so no network and no real backlog is touched. The commits and pushes are in
 * run-state-commits.test.ts, the debt scripts and the review fixes in run-state-debt.test.ts and
 * run-state-review.test.ts.
 */

import {
	existsSync, mkdirSync, rmSync, writeFileSync,
} from "node:fs";
import { join } from "node:path";
import {
	afterEach, describe, expect, it, vi,
} from "vitest";
import type { Layout } from "./backlog-layout-fixture.ts";
import {
	gitIn, inlineLayout, runIn, shellIn, tmp, writeIn,
} from "./backlog-layout-fixture.ts";
import {
	main as backlogDirMain, newJournalPath, oldStateWarnings, openJournalIn, printRunState, runState, runStateIn,
} from "./backlog-dir.ts";
import {
	commitRunState, pushRunState, withRunsLock,
} from "./claims.ts";
import {
	claims, dueByCount, freshLayout, HEAVY, start,
} from "./run-state-fixture.ts";

let layouts: Layout[] = [];
afterEach(() =>
{
	layouts.forEach((l) => l.cleanup());
	layouts = [];
});
/** A fixture this file cleans up after each test. */
function fresh(): Layout
{
	const l = freshLayout();
	layouts.push(l);
	return l;
}

describe("S295: run state in the backlog repository", {
	timeout: HEAVY,
}, () =>
{
	it("S295 AC 2: the resolver's run state in the separate layout", () =>
	{
		const l = fresh();
		const runs = join(l.backlog!, "runs");
		const between = runState(l.product, l.env);
		expect(between).toMatchObject({
			committed: true,
			runs,
			ended: join(runs, "ended"),
			journal: undefined,
			folder: join(runs, "between"),
			claims: join(runs, "between", "claims"),
			lock: join(runs, "claims.lock"),
			needsInput: join(l.backlog!, "pending", "needs-input.md"),
		});
		expect(newJournalPath(between, "R20261203T000000Z")).toBe(join(runs, "R20261203T000000Z", "run.json"));
		writeIn(runs, "R20261203T000000Z/run.json", JSON.stringify({
			id: "R20261203T000000Z",
		}));
		writeIn(runs, "ended/R20261201T000000Z.json", "{}");
		const open = runState(l.product, l.env);
		expect(open).toMatchObject({
			journal: join(runs, "R20261203T000000Z", "run.json"),
			runId: "R20261203T000000Z",
			folder: join(runs, "R20261203T000000Z"),
			reports: join(runs, "R20261203T000000Z", "reports"),
			findings: join(runs, "R20261203T000000Z", "findings.md"),
		});
		// With no backlog checkout the state is the container's own flat run folder, as before S295.
		const inline = inlineLayout();
		layouts.push(inline);
		const own = runState(inline.product, inline.env);
		expect(own).toMatchObject({
			committed: false,
			runs: join(inline.product, ".run"),
			folder: join(inline.product, ".run"),
			needsInput: join(inline.product, ".pending", "needs-input.md"),
		});
		writeIn(inline.product, ".run/run.json", "{}");
		expect(openJournalIn(own.runs)).toBe(join(inline.product, ".run", "run.json"));
	});

	it("S295 AC 2: the shell form reads the same run state", () =>
	{
		const l = fresh();
		writeIn(l.backlog!, "runs/R20261203T000000Z/run.json", JSON.stringify({
			id: "R20261203T000000Z",
		}));
		const r = shellIn(l, ". scripts/lib/backlog-dir.sh; backlog_resolve; backlog_run_state && env | grep '^BT_RUN_' | grep -v '^BT_RUN_STATE_WARNED=' | sort");
		expect(r.status, r.stderr).toBe(0);
		expect(r.stdout.trim()).toBe(printRunState(runState(l.product, l.env)).split("\n").sort().join("\n"));
	});

	it("S295 AC 2: claims.ts claim, list, release, findings and questions use the backlog's runs and pending folders", () =>
	{
		const l = fresh();
		const runs = join(l.backlog!, "runs");
		expect(claims(l, "claim", "S1", "--file", "a.ts").status).toBe(0);
		// Outside a run the claim is kept between runs, and committed there.
		expect(existsSync(join(runs, "between/claims/S1.json"))).toBe(true);
		expect(gitIn(l.backlog!, "log", "--format=%h", "--", "runs/between/claims/S1.json")).not.toBe("");
		expect(claims(l, "list").stdout.trim()).toBe("S1");
		// A run starting takes it into its own folder.
		const id = start(l);
		expect(existsSync(join(runs, "between/claims/S1.json"))).toBe(false);
		expect(existsSync(join(runs, id, "claims/S1.json"))).toBe(true);
		expect(claims(l, "claim", "S2", "--file", "b.ts").status).toBe(0);
		expect(claims(l, "list").stdout.trim().split("\n")).toEqual(["S1", "S2"]);
		writeIn(runs, `${id}/findings.md`, "- S1 | 8 | a.ts | x\n");
		expect(claims(l, "findings").stdout).toContain("[8] a.ts: S1");
		writeIn(l.backlog!, "pending/needs-input.md", "## A: q?\nBlocks: S1\n");
		expect(claims(l, "questions").stdout).toContain("1 blocked (S1): A: q?");
		expect(claims(l, "release", "S1").status).toBe(0);
		expect(existsSync(join(runs, id, "claims/S1.json"))).toBe(false);
		expect(claims(l, "list").stdout.trim()).toBe("S2");
		// The release's deletion is committed (S295 AC 3).
		expect(gitIn(l.backlog!, "ls-tree", "-r", "--name-only", "HEAD", "--", `runs/${id}/claims`)).toBe(`runs/${id}/claims/S2.json`);
	});

	it("S295 AC 2: in-flight items are read from the open run's claims in the backlog", () =>
	{
		const l = fresh();
		expect(claims(l, "claim", "S2", "--file", "b.ts").status).toBe(0);
		const inFlight = () => runIn(l, "node", ["scripts/backlog-vault/cli.ts", "in-flight"]).stdout.trim();
		expect(inFlight()).toBe("S2");
		start(l);
		expect(claims(l, "claim", "S1", "--file", "a.ts").status).toBe(0);
		expect(inFlight()).toBe("S1, S2");
	});

	it("S295 AC 2: audit.sh refuses a review's record for an item claimed in the backlog's runs folder", () =>
	{
		const l = fresh();
		start(l);
		expect(claims(l, "claim", "S1", "--file", "a.ts").status).toBe(0);
		writeIn(l.product, "body.md", "x\n");
		const edit = (id: string) => runIn(l, "bash", ["scripts/audit.sh", "edit", id, "--review", "--body-file", "body.md", "--reason", "a review's finding"]);
		const held = edit("S1");
		expect(held.status).toBe(1);
		expect(held.stderr).toContain(`S1 is in flight (claimed in ${join(l.backlog!, "runs")}/`);
		expect(edit("S2").stderr).not.toContain("in flight");
	});

	it("S295 AC 5: the product checkout's old .run/ and .pending/ are no longer read, and a tool warns once naming the new place", () =>
	{
		const l = fresh();
		mkdirSync(join(l.product, ".run/claims"), {
			recursive: true,
		});
		writeFileSync(join(l.product, ".run/claims/S9.json"), JSON.stringify({
			id: "S9",
			files: [],
			symbols: [],
			docLines: [],
		}));
		writeFileSync(join(l.product, ".run/run.json"), JSON.stringify({
			id: "R20261101T000000Z",
			n: 1,
			c: 2,
			startedAt: "2026-11-01T00:00:00.000Z",
			events: [],
		}));
		writeIn(l.product, ".pending/needs-input.md", "## Old: q?\nBlocks: S9\n");
		const once = (stderr: string, place: string) => stderr.split("\n").filter((line) => line.includes(`${place} is no longer read`)).length;
		const list = claims(l, "list");
		expect(list.stdout.trim()).toBe("");
		expect(once(list.stderr, join(l.product, ".run")), list.stderr).toBe(1);
		expect(once(list.stderr, join(l.product, ".pending"))).toBe(1);
		expect(list.stderr).toContain(join(l.backlog!, "runs"));
		expect(list.stderr).toContain(join(l.backlog!, "pending", "needs-input.md"));
		expect(claims(l, "questions").stdout).not.toContain("Old");
		expect(runIn(l, "node", ["scripts/backlog-vault/cli.ts", "in-flight"]).stdout.trim()).toBe("");
		// A shell tool says it once, however many tools it runs (backlog_run_state sets BT_RUN_STATE_WARNED); the
		// reviews are logged first, so the debt script reads that far.
		dueByCount(l);
		const debt = runIn(l, "bash", ["scripts/review-debt.sh", "--in-flight", ""]);
		expect(debt.stdout).not.toContain("inside run R20261101T000000Z");
		expect(once(debt.stderr, join(l.product, ".run")), debt.stderr).toBe(1);
	});

	it("S295 review: more than one open run is warned about once, naming both", () =>
	{
		const dir = tmp("bt-two-runs-");
		const runs = join(dir, "runs");
		writeIn(runs, "R20261201T000000Z/run.json", "{}");
		writeIn(runs, "R20261202T000000Z/run.json", "{}");
		const errors: string[] = [];
		const spy = vi.spyOn(console, "error").mockImplementation((m: string) => errors.push(m));
		try
		{
			expect(openJournalIn(runs)).toBe(join(runs, "R20261202T000000Z", "run.json"));
			openJournalIn(runs);
		}
		finally
		{
			spy.mockRestore();
			rmSync(dir, {
				recursive: true,
				force: true,
			});
		}
		expect(errors).toHaveLength(1);
		expect(errors[0]).toContain("R20261201T000000Z, R20261202T000000Z");
	});

	it("S295 AC 2: the run state's pieces in process: both shapes, an unreadable journal, the warnings and the run-state command", () =>
	{
		const dir = tmp("bt-runstate-");
		const runs = join(dir, "runs");
		// No folder at all: no run open, the between-runs folder current.
		expect(openJournalIn(runs)).toBeUndefined();
		expect(runStateIn(runs, join(dir, "pending"), true).folder).toBe(join(runs, "between"));
		// A journal that doesn't parse still names its run by its folder.
		writeIn(runs, "R20261203T000000Z/run.json", "{");
		expect(runStateIn(runs, join(dir, "pending"), true).runId).toBe("R20261203T000000Z");
		// The flat shape (no backlog checkout): the folder is the runs folder itself.
		const flat = join(dir, "flat");
		writeIn(flat, "run.json", JSON.stringify({
			id: "R20261101T000000Z",
		}));
		const own = runStateIn(flat, join(dir, ".pending"), false);
		expect(own).toMatchObject({
			folder: flat,
			runId: "R20261101T000000Z",
			journal: join(flat, "run.json"),
		});
		expect(newJournalPath(own, "R1")).toBe(join(flat, "run.json"));
		// The old places' warnings: only once the state is committed, and not again once a parent said them.
		mkdirSync(join(dir, ".run"));
		mkdirSync(join(dir, ".pending"));
		const committed = runStateIn(runs, join(dir, "pending"), true);
		expect(oldStateWarnings(dir, committed, {})).toHaveLength(2);
		expect(oldStateWarnings(dir, committed, {
			BT_RUN_STATE_WARNED: "1",
		})).toEqual([]);
		expect(oldStateWarnings(dir, own, {})).toEqual([]);
		// The run-state command, with the shell form's flags and without them.
		const warned: string[] = [];
		const printed = backlogDirMain(["run-state", "--runs", runs, "--pending", join(dir, "pending"), "--committed", "1"], dir, {}, (m) => warned.push(m));
		expect(printed).toContain(`BT_RUN_RUNS=${runs}`);
		expect(printed).toContain("BT_RUN_COMMITTED=1");
		expect(warned).toHaveLength(2);
		expect(backlogDirMain(["run-state"], dir, {}, () => undefined)).toContain(`BT_RUN_RUNS=${join(dir, ".run")}`);
		// Nothing to commit or push with no backlog checkout, or with nothing on disk; the runs lock is the runs folder's.
		commitRunState(own, [flat], "m");
		commitRunState(committed, [join(dir, "missing")], "m");
		pushRunState(own);
		expect(withRunsLock(join(dir, "locked"), () => existsSync(join(dir, "locked", "claims.lock")))).toBe(true);
		expect(existsSync(join(dir, "locked", "claims.lock"))).toBe(false);
		rmSync(dir, {
			recursive: true,
			force: true,
		});
	});
});
