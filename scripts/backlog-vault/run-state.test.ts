/**
 * S295: a /run-backlog run's state and the owner's questions live in the backlog repository (runs/<run id>/,
 * runs/between/, runs/ended/, pending/needs-input.md), every reader finds them through the resolver
 * (backlog-dir.ts runState, backlog-dir.sh backlog_run_state), a run commits on every event and pushes at its
 * checkpoints, and its end prunes its reports. Every test runs the real tools, copied into a separate-layout fixture
 * (a product repository and a backlog checkout cloned from a local bare origin: backlog-layout-fixture.ts), so no
 * network and no real backlog is touched.
 */

import {
	appendFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync,
} from "node:fs";
import { join } from "node:path";
import {
	afterEach, describe, expect, it,
} from "vitest";
import type { Layout } from "./backlog-layout-fixture.ts";
import {
	commitIn, gitIn, inlineLayout, runIn, SCRIPTS, separateLayout, shellIn, tmp, writeIn,
} from "./backlog-layout-fixture.ts";
import {
	main as backlogDirMain, newJournalPath, oldStateWarnings, openJournalIn, printRunState, runState, runStateIn,
} from "./backlog-dir.ts";
import {
	commitRunState, pushRunState, withRunsLock,
} from "./claims.ts";
import { writeCache } from "./github.ts";

/**
 * Each test runs many git, node and shell processes (checklist item 42): measured 2026-12-03 at 2–9 s each alone, the
 * debt scripts' the longest; 60 s leaves room for a loaded machine.
 */
const HEAVY = 60_000;

let layouts: Layout[] = [];
afterEach(() =>
{
	layouts.forEach((l) => l.cleanup());
	layouts = [];
});

/**
 * A separate-layout fixture whose issue cache holds open stories S1–S6, so claims.ts admits them, with the reviewer
 * path list claims.ts asks for each claim (scripts/claude-review/plan-review.py, which the fixture doesn't copy).
 */
function fresh(): Layout
{
	const l = separateLayout();
	layouts.push(l);
	writeIn(l.product, "scripts/claude-review/plan-review.py", readFileSync(join(SCRIPTS, "claude-review/plan-review.py"), "utf8"));
	writeCache(l.env.BT_BACKLOG_CACHE!, {
		repo: "o/r",
		trusted: ["o"],
		syncedAt: "x",
		issues: [1, 2, 3, 4, 5, 6].map((k) => ({
			number: k,
			title: `S${k}: story`,
			state: "open",
			state_reason: null,
			labels: [{
				name: "story",
			}, {
				name: "status:todo",
			}],
			user: {
				login: "o",
			},
			body: "### Backlog fields\n\n```yaml\npriority: 1\n```\n",
		})),
	});
	return l;
}

/** claims.ts in the fixture's product checkout, with `--root` it. */
const claims = (l: Layout, ...args: string[]) => runIn(l, "node", ["scripts/backlog-vault/claims.ts", ...args, "--root", l.product]);
/** The backlog checkout's commit count, and its origin's. */
const localCount = (l: Layout) => Number(gitIn(l.backlog!, "rev-list", "--count", "HEAD"));
const remoteCount = (l: Layout) => Number(gitIn(l.remote!, "rev-list", "--count", "main"));
/** Starts a run; returns its ID. */
function start(l: Layout): string
{
	const r = claims(l, "run", "start", "--n", "4", "--c", "2");
	expect(r.status, r.stderr).toBe(0);
	return /run (R\d{8}T\d{6}Z) started/.exec(r.stdout)![1]!;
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

	/** Both reviews logged, then six stories done since: due by count outside a run. */
	function dueByCount(l: Layout): void
	{
		for (const kind of ["review", "parity"])
		{
			const r = runIn(l, "bash", ["scripts/audit.sh", kind, "--verdict", "continue", "--trigger", "t", "--findings", "query: next 3 → none"]);
			expect(r.status, r.stderr).toBe(0);
		}
		for (const k of [1, 2, 3, 4, 5, 6])
		{
			writeIn(l.backlog!, `audit/2099-01-01/20990101T00000${k}Z-S${k}-completed.md`, `## 2099-01-01 — S${k} completed\n\n| Captured (UTC) | \`2099-01-01T00:00:0${k}Z\` |\n`);
		}
		commitIn(l.backlog!, "six stories done");
	}
	const debtJson = (l: Layout, script: string) =>
	{
		const r = runIn(l, "bash", [`scripts/${script}`, "--json", "--in-flight", ""]);
		expect(r.status, r.stderr).toBe(0);
		return JSON.parse(r.stdout) as { due: boolean;
			events: { kind: string }[] };
	};

	for (const script of ["review-debt.sh", "parity-debt.sh"])
	{
		const title = script === "review-debt.sh"
			? "S295 AC 2: review-debt.sh --json reports the run's tracker for an open run in the backlog's runs folder"
			: "S295 AC 2: parity-debt.sh reports the run's tracker for an open run in the backlog's runs folder";
		it(title, () =>
		{
			const l = fresh();
			dueByCount(l);
			const outside = debtJson(l, script);
			expect(outside.due).toBe(true);
			expect(outside.events.map((e) => e.kind)).toContain("count");
			const id = start(l);
			// Inside the run the tracker decides: nothing scored, so not due, whatever the count says.
			expect(debtJson(l, script).due).toBe(false);
			const text = runIn(l, "bash", [`scripts/${script}`, "--in-flight", ""]);
			expect(text.status, text.stdout).toBe(0);
			expect(text.stdout).toContain(`inside run ${id}`);
			expect(text.stdout).toContain("has scored nothing");
		});
	}

	it("S295 AC 3: a run event commits locally and pushes nothing", () =>
	{
		const l = fresh();
		const id = start(l);
		// run start is a checkpoint: everything is pushed.
		expect(remoteCount(l)).toBe(localCount(l));
		const pushed = remoteCount(l);
		expect(claims(l, "run", "event", "item-start", "S1").status).toBe(0);
		expect(localCount(l)).toBe(pushed + 1);
		expect(remoteCount(l)).toBe(pushed);
		expect(gitIn(l.backlog!, "show", "--name-only", "--format=", "HEAD")).toBe(`runs/${id}/run.json`);
		expect(gitIn(l.backlog!, "status", "--porcelain")).toBe("");
	});

	it("S295 AC 3: a checkpoint pushes every commit waiting", () =>
	{
		const l = fresh();
		const id = start(l);
		const pushed = remoteCount(l);
		expect(claims(l, "claim", "S1", "--file", "a.ts").status).toBe(0);
		expect(claims(l, "run", "event", "item-start", "S1").status).toBe(0);
		// A worker's report, written beside the journal, is swept into the next commit.
		writeIn(l.backlog!, `runs/${id}/reports/S1-report.md`, "the report\n");
		const prOpen = claims(l, "run", "event", "pr-open", "S1", "--pr", "7");
		expect(prOpen.status, prOpen.stderr).toBe(0);
		expect(remoteCount(l)).toBe(pushed);
		expect(localCount(l)).toBe(pushed + 3);
		writeIn(l.backlog!, "pending/needs-input.md", "## A question\n");
		const merged = claims(l, "run", "event", "merged", "S1");
		expect(merged.status, merged.stderr).toBe(0);
		expect(gitIn(l.remote!, "rev-parse", "main")).toBe(gitIn(l.backlog!, "rev-parse", "HEAD"));
		expect(gitIn(l.remote!, "show", `main:runs/${id}/reports/S1-report.md`)).toBe("the report");
		expect(gitIn(l.remote!, "show", "main:pending/needs-input.md")).toBe("## A question");
	});

	it("S295 AC 3: concurrent findings.md and rules-pending.md appends from two clones merge", () =>
	{
		const l = fresh();
		// The attribute S294 set in the backlog repository's .gitattributes.
		writeIn(l.backlog!, ".gitattributes", "runs/*/findings.md merge=union\nruns/*/rules-pending.md merge=union\n");
		const id = start(l);
		writeIn(l.backlog!, `runs/${id}/findings.md`, "# Findings\n");
		writeIn(l.backlog!, `runs/${id}/rules-pending.md`, "# Rules pending\n");
		commitIn(l.backlog!, "the run's files");
		gitIn(l.backlog!, "push", "-q", "origin", "main");
		const other = join(tmp("bt-other-"), "c");
		gitIn(l.product, "clone", "-q", l.remote!, other);
		for (const f of ["findings.md", "rules-pending.md"])
		{
			appendFileSync(join(l.backlog!, "runs", id, f), "- S1 | 8 | a.ts | from the first clone\n");
			appendFileSync(join(other, "runs", id, f), "- S2 | 8 | b.ts | from the second clone\n");
		}
		const commitFrom = (dir: string) => runIn(l, "node", ["scripts/backlog-vault/commit.ts", "--message", "findings", "--", join(dir, "runs", id)], {
			BT_BACKLOG_DIR: dir,
		});
		const first = commitFrom(l.backlog!);
		expect(first.status, first.stderr).toBe(0);
		const second = commitFrom(other);
		expect(second.status, second.stderr).toBe(0);
		expect(second.stdout).toContain("pushed to origin/main");
		for (const f of ["findings.md", "rules-pending.md"])
		{
			const merged = gitIn(l.remote!, "show", `main:runs/${id}/${f}`);
			expect(merged).toContain("from the first clone");
			expect(merged).toContain("from the second clone");
		}
	});

	it("S295 AC 4: audit.sh run deletes reports/ in the run entry's commit; the commit before still holds them", () =>
	{
		const l = fresh();
		const id = start(l);
		writeIn(l.backlog!, `runs/${id}/reports/S1-report.md`, "the report\n");
		expect(claims(l, "run", "event", "item-start", "S1").status).toBe(0);
		const r = runIn(l, "bash", ["scripts/audit.sh", "run", "--abandoned"]);
		expect(r.status, `${r.stdout}${r.stderr}`).toBe(0);
		const changed = gitIn(l.backlog!, "show", "--name-status", "--no-renames", "--format=", "HEAD").split("\n");
		expect(changed).toContain(`D\truns/${id}/reports/S1-report.md`);
		expect(changed).toContain(`D\truns/${id}/run.json`);
		expect(changed).toContain(`A\truns/ended/${id}.json`);
		expect(changed.some((c) => new RegExp(`^A\\taudit/.*-${id}-run\\.md$`).test(c))).toBe(true);
		expect(gitIn(l.backlog!, "show", `HEAD~1:runs/${id}/reports/S1-report.md`)).toBe("the report");
		expect(gitIn(l.remote!, "rev-parse", "main")).toBe(gitIn(l.backlog!, "rev-parse", "HEAD"));
		expect(existsSync(join(l.backlog!, "runs", id, "reports"))).toBe(false);
		expect(JSON.parse(readFileSync(join(l.backlog!, "runs/ended", `${id}.json`), "utf8"))).toMatchObject({
			id,
			abandoned: true,
		});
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
