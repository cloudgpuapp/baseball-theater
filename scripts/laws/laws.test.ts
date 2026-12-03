/**
 * `docs/v3/LAWS.md` (S84): every law marked **enforced** names a file that exists and a
 * step that `pnpm verify` actually runs, so the registry can't claim a guard that has
 * quietly gone away. Proposed laws are skipped — nothing enforces them yet. Since ADR-030 (S168)
 * a step is a task of the graph: `<unit>#<task>`, `//#<task>`, or "each unit's `<task>`", and it
 * must be in the full dry run of the entry point's task list.
 *
 * Since S294 a step may instead be the backlog repository's CI: laws L8, L9 and L13 check the backlog's records,
 * which moved to jakelauer/baseball-theater-backlog, so they run in that repository's check.yml, not in `pnpm verify`
 * (owner, 2026-12-02, asked whether L8, L9 and L13 may move to the backlog repository's CI (a "backlog CI" step kind),
 * L13 be reworded and a new law forbid records in the product tree: "Approve all three (Recommended)"). That workflow
 * runs the tools from this repository's `stage`, so such a law's enforcing file must still exist here, and its step
 * must name `backlog CI`; it is not looked up in the graph, which never runs it.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
	describe, expect, it,
} from "vitest";
import { graphTasks } from "../backlog-vault/verify-chain.ts";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));

interface Law
{
	id: string;
	enforcedBy: string;
	step: string;
	status: string;
}

/** The rows of the first table under `## The laws`. */
export function parseLaws(markdown: string): Law[]
{
	const section = markdown.split(/^## The laws$/m)[1]?.split(/^## /m)[0] ?? "";
	return section.split("\n")
		.filter((line) => /^\| [LP]\d+ \|/.test(line))
		.map((line) =>
		{
			const cells = line.split(" | ").map((c) => c.replace(/^\| ?| ?\|$/g, "").trim());
			return {
				id: cells[0] ?? "",
				enforcedBy: /`([^`]+)`/.exec(cells[3] ?? "")?.[1] ?? "",
				step: cells[4] ?? "",
				status: cells[5] ?? "",
			};
		});
}

const laws = parseLaws(readFileSync(join(ROOT, "docs/v3/LAWS.md"), "utf8"));
const graph = new Set(graphTasks().map((t) => t.taskId));

/** The step kind of a law the backlog repository's CI enforces (S294): a step naming it is not a task of the graph. */
export const BACKLOG_CI = "backlog CI";

/** Whether a law's step is the backlog repository's CI rather than a task of the graph (S294). */
export function stepInBacklogCi(step: string): boolean
{
	return step.startsWith(BACKLOG_CI);
}

/** Whether a law's step names tasks that are all in the graph (at least one task for "each unit's"). */
export function stepInGraph(step: string, ids: Set<string>): boolean
{
	const each = /each unit's `?([\w:-]+)`?/.exec(step)?.[1];
	if (each) return [...ids].some((id) => id.endsWith(`#${each}`) && !id.startsWith("//#"));
	const named = [...step.matchAll(/`?((?:@[\w/-]+|\/\/)#[\w:-]+)`?/g)].map((m) => m[1]!);
	return named.length > 0 && named.every((n) => ids.has(n));
}

/** Whether a law's step is one that runs: the backlog repository's CI (S294), or tasks all in the graph. */
export function stepRuns(step: string, ids: Set<string>): boolean
{
	return stepInBacklogCi(step) || stepInGraph(step, ids);
}

describe("docs/v3/LAWS.md (S84)", () =>
{
	it("lists enforced and proposed laws", () =>
	{
		expect(laws.filter((l) => l.status === "enforced").length).toBeGreaterThan(0);
		expect(laws.every((l) => l.status === "enforced" || l.status === "proposed")).toBe(true);
	});

	for (const law of laws.filter((l) => l.status === "enforced" && !stepInBacklogCi(l.step)))
	{
		it(`${law.id}: ${law.enforcedBy} exists and its step "${law.step}" is a task of the graph pnpm verify runs`, () =>
		{
			expect(existsSync(join(ROOT, law.enforcedBy)), law.enforcedBy).toBe(true);
			expect(stepInGraph(law.step, graph), `graph: ${[...graph].join(", ")}`).toBe(true);
		});
	}

	for (const law of laws.filter((l) => l.status === "enforced" && stepInBacklogCi(l.step)))
	{
		it(`${law.id}: ${law.enforcedBy} exists and its step "${law.step}" is the backlog CI`, () =>
		{
			expect(existsSync(join(ROOT, law.enforcedBy)), law.enforcedBy).toBe(true);
			expect(stepInGraph(law.step, graph)).toBe(false);
		});
	}

	it("a backlog CI step is accepted, and a made-up step kind still fails (S294)", () =>
	{
		// L8, L9 and L13 run there since S294; each still names a file of this repository.
		expect(laws.filter((l) => stepInBacklogCi(l.step)).map((l) => l.id)).toEqual(["L8", "L9", "L13"]);
		const fake = parseLaws("## The laws\n\n| ID | Law | Source | Enforced by | Step | Status |\n"
			+ "| L8 | x | y | `scripts/backlog-vault/parse.ts` | backlog CI (jakelauer/baseball-theater-backlog's check.yml) | enforced |\n"
			+ "| L9 | x | y | `scripts/backlog-vault/cli.ts` | nightly CI (somewhere else) | enforced |\n");
		expect(stepRuns(fake[0]!.step, graph)).toBe(true);
		expect(existsSync(join(ROOT, fake[0]!.enforcedBy))).toBe(true);
		// A step kind nobody defined is neither the backlog CI nor a task of the graph, so its law fails.
		expect(stepRuns(fake[1]!.step, graph)).toBe(false);
		// Naming the backlog CI anywhere but at the start is not that kind either.
		expect(stepRuns("`//#deploy`, then backlog CI", graph)).toBe(false);
	});

	it("the check itself catches a missing file and a step outside the chain", () =>
	{
		const fake = parseLaws("## The laws\n\n| ID | Law | Source | Enforced by | Step | Status |\n| L9 | x | y | `no/such/file.ts` | deploy | enforced |\n");
		expect(existsSync(join(ROOT, fake[0]!.enforcedBy))).toBe(false);
		expect(stepInGraph("deploy", graph)).toBe(false);
		expect(stepInGraph("`@bt/web#deploy`", graph)).toBe(false);
		expect(stepInGraph("each unit's `deploy`", graph)).toBe(false);
	});
});
