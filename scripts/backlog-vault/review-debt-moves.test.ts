/**
 * review-debt.sh and parity-debt.sh: story notes moved between status folders.
 * Part of review-debt.test.ts as S225 AC 6 split it; the shared repository and helpers are review-debt-fixture.ts.
 */
import {
	describe, expect, it,
} from "vitest";

import {
	BUGS, bugNote, commit, debt, git, move, note, reviewed, STORIES, TIMEOUT, useTempRepo, write,
} from "./review-debt-fixture.ts";

useTempRepo();

describe.each(["review-debt.sh", "parity-debt.sh"])("%s: story notes moved between status folders", (script) =>
{
	const dueFor = script === "review-debt.sh" ? "S7's acceptance criteria rewritten" : "S7's **Source:** changed";
	const edited = script === "review-debt.sh" ? note("done", {
		ac: "1. It works twice.",
	}) : note("done", {
		source: "Feature: Scoreboard",
	});

	it("a pure status move (todo → done): not due", () =>
	{
		reviewed({
			[`${STORIES}/todo/S7.md`]: note("todo"),
		});
		move(`${STORIES}/todo/S7.md`, `${STORIES}/done/S7.md`);
		write(`${STORIES}/done/S7.md`, note("done"));
		commit("S7 done");
		const run = debt(script);
		expect(run.status, run.stdout).toBe(0);
		expect(run.stdout).toContain("not due");
	}, TIMEOUT);

	it("a bug note in the base, re-prioritized, then moved to done: not due (the debt scripts read story notes only)", () =>
	{
		reviewed({
			[`${STORIES}/todo/S7.md`]: note("todo"),
			[`${BUGS}/todo/B74.md`]: bugNote("todo", 3),
		});
		write(`${BUGS}/todo/B74.md`, bugNote("todo", 1));
		commit("B74 re-prioritized");
		move(`${BUGS}/todo/B74.md`, `${BUGS}/done/B74.md`);
		write(`${BUGS}/done/B74.md`, bugNote("done", 1));
		commit("B74 fixed");
		const run = debt(script);
		expect(run.status, run.stdout).toBe(0);
		expect(run.stdout).toContain("not due");
	}, TIMEOUT);

	it("a bug note added: not due (the debt scripts read story notes only)", () =>
	{
		reviewed({
			[`${STORIES}/todo/S7.md`]: note("todo"),
		});
		write(`${BUGS}/todo/B74.md`, bugNote("todo", 3));
		commit("B74 filed");
		const run = debt(script);
		expect(run.status, run.stdout).toBe(0);
		expect(run.stdout).toContain("not due");
	}, TIMEOUT);

	it("a move from the flat layout (base before status folders): not due", () =>
	{
		reviewed({
			[`${STORIES}/S7.md`]: note("todo"),
		});
		move(`${STORIES}/S7.md`, `${STORIES}/todo/S7.md`);
		commit("status folders");
		const run = debt(script);
		expect(run.status, run.stdout).toBe(0);
	}, TIMEOUT);

	it("a move with an edit is an edit, not an add or remove: due", () =>
	{
		reviewed({
			[`${STORIES}/todo/S7.md`]: note("todo"),
		});
		move(`${STORIES}/todo/S7.md`, `${STORIES}/done/S7.md`);
		write(`${STORIES}/done/S7.md`, edited);
		commit("S7 done, rewritten");
		const run = debt(script);
		expect(run.status, run.stdout).toBe(1);
		expect(run.stdout).toContain(dueFor);
		expect(run.stdout).not.toMatch(/S7 (inserted|removed|added)/);
	}, TIMEOUT);

	it("a story really removed: due", () =>
	{
		reviewed({
			[`${STORIES}/todo/S7.md`]: note("todo"),
		});
		git("rm", "-q", `${STORIES}/todo/S7.md`);
		commit("S7 dropped");
		const run = debt(script);
		expect(run.status, run.stdout).toBe(1);
		expect(run.stdout).toMatch(/S7 (removed outside a review|removed)/);
	}, TIMEOUT);

	it("a priority change made with a move: a re-prioritization for the backlog review, nothing for parity", () =>
	{
		reviewed({
			[`${STORIES}/todo/S7.md`]: note("todo"),
		});
		move(`${STORIES}/todo/S7.md`, `${STORIES}/blocked/S7.md`);
		write(`${STORIES}/blocked/S7.md`, note("blocked").replace("priority: 3", "priority: 9"));
		commit("S7 blocked and moved down");
		const run = debt(script);
		if (script === "review-debt.sh")
		{
			expect(run.status, run.stdout).toBe(1);
			expect(run.stdout).toContain("S7 re-prioritized outside a review");
		}
		else
		{
			expect(run.status, run.stdout).toBe(0);
		}
		expect(run.stdout).not.toMatch(/S7 (inserted|removed|added)/);
	}, TIMEOUT);

	it("an ID whose note sits in another folder with different text: compared as one story, edited", () =>
	{
		reviewed({
			[`${STORIES}/done/S7.md`]: note("done"),
		});
		git("rm", "-q", `${STORIES}/done/S7.md`);
		write(`${STORIES}/todo/S7.md`, script === "review-debt.sh" ? note("todo", {
			ac: "1. Something else entirely.",
		}) : note("todo", {
			source: "Feature: Scoreboard",
		}));
		commit("S7 reopened as different work");
		const run = debt(script);
		expect(run.status, run.stdout).toBe(1);
		expect(run.stdout).toContain(dueFor);
		expect(run.stdout).not.toMatch(/S7 (inserted|removed|added)/);
	}, TIMEOUT);

	it("a story really added: due", () =>
	{
		reviewed();
		write(`${STORIES}/todo/S7.md`, note("todo"));
		commit("S7 added");
		const run = debt(script);
		expect(run.status, run.stdout).toBe(1);
		expect(run.stdout).toMatch(/S7 (inserted outside a review|added)/);
	}, TIMEOUT);
});

