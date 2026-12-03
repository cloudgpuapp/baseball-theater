/**
 * S295's pre-PR review fixes: an emptied claims folder git never knew, the rebase under the claims lock, a release's
 * push, a refused claim's commit, and claims settled after an interrupted start or end. The fixture is
 * run-state-fixture.ts.
 */

import {
	existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync,
} from "node:fs";
import { join, relative } from "node:path";
import {
	afterEach, describe, expect, it,
} from "vitest";
import type { Layout } from "./backlog-layout-fixture.ts";
import {
	gitIn, runIn, writeIn,
} from "./backlog-layout-fixture.ts";

import { commitBacklog } from "./commit.ts";
import {
	claims, freshLayout, HEAVY, localCount, start,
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

describe("S295: the run state's review fixes", {
	timeout: HEAVY,
}, () =>
{
	it("S295 review: a claim released outside a run, then a run start, commits and pushes (an emptied claims folder git never knew)", () =>
	{
		const l = fresh();
		expect(claims(l, "claim", "S1", "--file", "a.ts").status).toBe(0);
		const released = claims(l, "release", "S1");
		expect(released.stderr).not.toContain("failed");
		const started = claims(l, "run", "start", "--n", "4", "--c", "2");
		expect(started.status, started.stderr).toBe(0);
		expect(started.stderr).not.toContain("failed");
		expect(gitIn(l.backlog!, "status", "--porcelain")).toBe("");
		expect(gitIn(l.remote!, "rev-parse", "main")).toBe(gitIn(l.backlog!, "rev-parse", "HEAD"));
	});

	it("S295 review: claim, run start, release, an event and audit.sh run --abandoned all commit", () =>
	{
		const l = fresh();
		expect(claims(l, "claim", "S1", "--file", "a.ts").status).toBe(0);
		const id = start(l);
		for (const r of [claims(l, "release", "S1"), claims(l, "run", "event", "item-start", "S2")])
		{
			expect(r.status, r.stderr).toBe(0);
			expect(r.stderr).not.toContain("failed");
		}
		const ended = runIn(l, "bash", ["scripts/audit.sh", "run", "--abandoned"]);
		expect(ended.status, `${ended.stdout}${ended.stderr}`).toBe(0);
		expect(gitIn(l.backlog!, "status", "--porcelain")).toBe("");
		expect(gitIn(l.backlog!, "ls-tree", "-r", "--name-only", "HEAD", "--", "runs/ended")).toBe(`runs/ended/${id}.json`);
	});

	it("S295 review: the rebase waits for the run state's claims lock, so no run write lands between the autostash and its apply", () =>
	{
		const l = fresh();
		const id = start(l);
		writeIn(l.backlog!, `runs/${id}/findings.md`, "- S1 | 8 | a.ts | x\n");
		// A live holder (this process) keeps the claims lock: the push stops at the rebase, the commit kept locally.
		const lock = join(l.backlog!, "runs", "claims.lock");
		mkdirSync(lock);
		writeFileSync(join(lock, "pid"), `${process.pid}\n`);
		expect(() => commitBacklog({
			message: "m",
			paths: [join(l.backlog!, "runs", id)],
			productRoot: l.product,
			env: l.env,
			runsLockWaitMs: 200,
		})).toThrow(`${lock} is held by pid ${process.pid}, which is still running`);
		expect(gitIn(l.backlog!, "log", "-1", "--format=%s")).toBe("m");
		rmSync(lock, {
			recursive: true,
		});
		expect(commitBacklog({
			paths: [],
			productRoot: l.product,
			env: l.env,
		}).pushed).toBe(true);
	});

	it("S295 review: a release outside a run pushes; a refused claim in a run commits its journal event", () =>
	{
		const l = fresh();
		const synced = () => gitIn(l.remote!, "rev-parse", "main") === gitIn(l.backlog!, "rev-parse", "HEAD");
		expect(claims(l, "claim", "S1", "--file", "a.ts").status).toBe(0);
		expect(synced()).toBe(false);
		expect(claims(l, "release", "S1").status).toBe(0);
		expect(synced()).toBe(true);
		const id = start(l);
		expect(claims(l, "claim", "S2", "--file", "a.ts", "--symbol", "shared").status).toBe(0);
		const local = localCount(l);
		// Two items adding one symbol conflict.
		expect(claims(l, "claim", "S3", "--file", "b.ts", "--symbol", "shared").status).toBe(1);
		// Pinned: the refusal is logged in the journal and that is committed (locally), no claim file written.
		expect(localCount(l)).toBe(local + 1);
		expect(gitIn(l.backlog!, "log", "-1", "--format=%s")).toBe("claim S3: refused");
		expect(gitIn(l.backlog!, "status", "--porcelain")).toBe("");
		expect(existsSync(join(l.backlog!, "runs", id, "claims/S3.json"))).toBe(false);
		const events = (JSON.parse(readFileSync(join(l.backlog!, "runs", id, "run.json"), "utf8")) as { events: { kind: string;
			id?: string }[] }).events;
		expect(events.at(-1)).toMatchObject({
			kind: "claim-refused",
			id: "S3",
		});
	});

	it("S295 review: a claim left between runs while a run is open is taken in; run end puts a held claim back between runs", () =>
	{
		const l = fresh();
		const id = start(l);
		// What an interrupted start (journal written, claims not yet moved) or end (claims moved, journal not) leaves.
		writeIn(l.backlog!, "runs/between/claims/S1.json", JSON.stringify({
			id: "S1",
			files: ["a.ts"],
			symbols: [],
			docLines: [],
			barrier: false,
			mergeAfter: [],
			claimedAt: "2026-12-03T00:00:00.000Z",
		}));
		expect(claims(l, "run", "event", "item-start", "S2").status).toBe(0);
		expect(existsSync(join(l.backlog!, "runs/between/claims/S1.json"))).toBe(false);
		expect(existsSync(join(l.backlog!, "runs", id, "claims/S1.json"))).toBe(true);
		expect(gitIn(l.backlog!, "status", "--porcelain")).toBe("");
		// An abandoned run's end puts the claim still held back between runs, committed.
		const ended = runIn(l, "bash", ["scripts/audit.sh", "run", "--abandoned"]);
		expect(ended.status, `${ended.stdout}${ended.stderr}`).toBe(0);
		expect(existsSync(join(l.backlog!, "runs/between/claims/S1.json"))).toBe(true);
		expect(gitIn(l.backlog!, "ls-tree", "-r", "--name-only", "HEAD", "--", "runs/between/claims")).toBe("runs/between/claims/S1.json");
		expect(claims(l, "list").stdout.trim()).toBe("S1");
	});
	it("S295 review: a run-state commit waits briefly for the commit lock, and is never fatal", () =>
	{
		const l = fresh();
		start(l);
		// A live holder (this process) keeps the commit lock; claims.ts's commit gives up after its short wait (the seam
		// shortens RUN_STATE_LOCK_WAIT_MS; without --lock-wait it would wait commit.ts's 120 s, past this test's timeout).
		const lock = join(l.backlog!, ".git", "bt-backlog-commit.lock");
		mkdirSync(lock);
		writeFileSync(join(lock, "pid"), `${process.pid}\n`);
		const began = Date.now();
		const r = runIn(l, "node", ["scripts/backlog-vault/claims.ts", "run", "event", "item-start", "S1", "--root", l.product], {
			BT_RUN_STATE_LOCK_WAIT_MS: "300",
		});
		expect(r.status, r.stderr).toBe(0);
		expect(r.stderr).toContain(`held by pid ${process.pid}, which is still running`);
		expect(Date.now() - began).toBeLessThan(15_000);
		rmSync(lock, {
			recursive: true,
		});
	});

	it("S295 review: the commit helper gets the backlog checkout as an absolute BT_BACKLOG_DIR, whatever folder it runs from", () =>
	{
		const l = fresh();
		start(l);
		// The tools run from a worktree nested in the product checkout, with BT_BACKLOG_DIR relative to the main checkout
		// (--root): relative to the worktree it names a folder that doesn't exist.
		const wt = join(l.product, ".claude", "wt");
		gitIn(l.product, "worktree", "add", "-q", "--detach", wt);
		symlinkSync(join(l.product, "node_modules"), join(wt, "node_modules"));
		const before = localCount(l);
		const r = runIn(l, "node", [join(wt, "scripts/backlog-vault/claims.ts"), "run", "event", "item-start", "S1", "--root", l.product], {
			BT_BACKLOG_DIR: relative(l.product, l.backlog!),
		});
		expect(r.status, r.stderr).toBe(0);
		expect(r.stderr).not.toContain("failed");
		expect(localCount(l)).toBe(before + 1);
	});
});
