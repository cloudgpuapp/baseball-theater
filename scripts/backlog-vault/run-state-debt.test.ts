/**
 * S295: the debt scripts and the review gate read a run's state in the backlog repository, and rules-pending.md moves
 * with a run. The fixture is run-state-fixture.ts.
 */

import {
	appendFileSync, existsSync, readFileSync,
} from "node:fs";
import { join } from "node:path";
import {
	afterEach, describe, expect, it,
} from "vitest";
import type { Layout } from "./backlog-layout-fixture.ts";
import {
	commitIn, gitIn, runIn, writeIn,
} from "./backlog-layout-fixture.ts";

import {
	debtJson, dueByCount, freshLayout, HEAVY, start,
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

describe("S295: the debt scripts and the gate read the run state", {
	timeout: HEAVY,
}, () =>
{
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

	it("S295 review: review-gate.sh is not silenced by a run's state in the backlog checkout, only by other edits there", () =>
	{
		const l = fresh();
		// fresh()'s copy of plan-review.py would leave the product checkout dirty, which quiets the gate on its own.
		commitIn(l.product, "plan-review.py");
		dueByCount(l);
		writeIn(l.backlog!, "runs/between/claims/S1.json", "{}\n");
		writeIn(l.backlog!, "pending/needs-input.md", "## A question\n");
		const gate = () => runIn(l, "bash", ["scripts/review-gate.sh", "prompt"]).stdout;
		expect(gate()).toContain("Review debt is due");
		writeIn(l.backlog!, "frame/02 a note.md", "a review's hand edit\n");
		expect(gate()).toBe("");
	});

	it("S295 review: rules-pending.md moves into a run at its start and back out at its end", () =>
	{
		const l = fresh();
		writeIn(l.backlog!, "runs/between/rules-pending.md", "- a rule change waiting\n");
		const id = start(l);
		expect(existsSync(join(l.backlog!, "runs/between/rules-pending.md"))).toBe(false);
		expect(readFileSync(join(l.backlog!, "runs", id, "rules-pending.md"), "utf8")).toBe("- a rule change waiting\n");
		appendFileSync(join(l.backlog!, "runs", id, "rules-pending.md"), "- another, found in the run\n");
		const ended = runIn(l, "bash", ["scripts/audit.sh", "run", "--abandoned"]);
		expect(ended.status, `${ended.stdout}${ended.stderr}`).toBe(0);
		expect(existsSync(join(l.backlog!, "runs", id, "rules-pending.md"))).toBe(false);
		expect(gitIn(l.backlog!, "show", "HEAD:runs/between/rules-pending.md")).toBe("- a rule change waiting\n- another, found in the run");
	});
});
