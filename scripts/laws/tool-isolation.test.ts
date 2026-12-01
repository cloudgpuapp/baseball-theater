/**
 * S225 AC 4 (ADR-030 rule 4 as amended; owner, 2026-11-28: "Yes, their own unit (Recommended)"): a
 * product change runs none of the backlog tool's tests. As law L17's test does, it compares Turborepo's
 * dry-run hashes in a copy of the tree before and after a one-line edit: a task whose hash is unchanged
 * is a cache hit against a cache a full run filled, one whose hash moved is a miss. The units come from
 * the workspace (the law-test unit from ADR-030's setting, the backlog tool as the other unit under
 * scripts/), the edited files from `git ls-files`, so nothing here names a test file or a task by hand.
 */
import { execSync } from "node:child_process";
import {
	appendFileSync, existsSync, mkdirSync, readFileSync, rmSync,
} from "node:fs";
import { dirname, join } from "node:path";
import {
	afterAll, describe, expect, it,
} from "vitest";
import {
	copyTree, dryRun, ROOT,
} from "../backlog-vault/build-graph.ts";
import {
	inputCovers, readTurbo, readUnits,
} from "../backlog-vault/verify-plan.ts";

const units = readUnits(ROOT);
const turbo = readTurbo(ROOT);
const LAW_DIR = /^- Law-test unit: `([^`]+)`/m.exec(readFileSync(join(ROOT, "docs/v3/ARCHITECTURE.md"), "utf8"))?.[1] ?? "";
const law = units.find((u) => u.dir === LAW_DIR);
const tool = units.find((u) => u.dir.startsWith("scripts/") && u.dir !== LAW_DIR);
const files = execSync("git ls-files", {
	cwd: ROOT,
	encoding: "utf8",
}).split("\n").filter(Boolean);
/** The first tracked non-test source file under `dir` matching `ext`, else a new file named `fallback` there. */
const sourceUnder = (dir: string, ext: RegExp, fallback: string): string => files.find((f) => f.startsWith(dir) && ext.test(f) && !/\.test\./.test(f) && !/(^|\/)fixtures\//.test(f)) ?? `${dir}${fallback}`;

describe("S225 AC 4: a product change runs no tool test", () =>
{
	const copy = copyTree();
	afterAll(() => rmSync(copy, {
		recursive: true,
		force: true,
	}));
	const before = new Map(dryRun(copy).map((t) => [t.taskId, t.hash]));
	const lawTask = `${law?.name}#test`;
	const toolTask = `${tool?.name}#test`;
	const lawDeclares = (file: string): boolean => (turbo.tasks[lawTask]?.inputs ?? []).some((i) => i.startsWith("$TURBO_ROOT$/") && inputCovers(i, file));

	/**
	 * The test tasks whose hash a one-line edit to `file` moves (cache misses), the file restored after. A
	 * file the tree doesn't hold (a copy holding only this unit's declared inputs, AC 3) is written as a
	 * one-line file there instead, and removed after.
	 */
	function missesAfter(file: string): Set<string>
	{
		const path = join(copy, file);
		const original = existsSync(path) ? readFileSync(path, "utf8") : undefined;
		if (original === undefined) mkdirSync(dirname(path), {
			recursive: true,
		});
		appendFileSync(path, "\n// S225 AC 4 probe\n");
		try
		{
			return new Set(dryRun(copy).filter((t) => before.get(t.taskId) !== t.hash).map((t) => t.taskId));
		}
		finally
		{
			if (original === undefined) rmSync(path);
			else
			{
				execSync(`git checkout -q -- ${JSON.stringify(file)}`, {
					cwd: copy,
				});
				expect(readFileSync(path, "utf8")).toBe(original);
			}
		}
	}

	it("S225 AC 4: the law-test unit and the backlog tool are two units of the graph", () =>
	{
		expect(law, `the law-test unit ${LAW_DIR}`).toBeDefined();
		expect(tool, "a second unit under scripts/").toBeDefined();
		expect(before.has(lawTask)).toBe(true);
		expect(before.has(toolTask)).toBe(true);
	});

	for (const [dir, ext, fallback] of [["web/src/components/", /\.tsx?$/, "S225Probe.tsx"], ["functions/src/services/", /\.ts$/, "s225-probe.ts"]] as const)
	{
		it(`S225 AC 4: a one-line change under ${dir} replays the tool's tests, and reruns the law tests only if they declare it`, () =>
		{
			const file = sourceUnder(dir, ext, fallback);
			const misses = missesAfter(file);
			expect(misses.has(toolTask), `${file} made ${toolTask} a miss`).toBe(false);
			expect(misses.has(lawTask), `${file}: ${lawTask} declares it: ${lawDeclares(file)}`).toBe(lawDeclares(file));
		}, 120_000);
	}

	it("S225 AC 4: a one-line change under scripts/backlog-vault/ reruns the tool's tests", () =>
	{
		expect(missesAfter(sourceUnder("scripts/backlog-vault/", /\.ts$/, "s225-probe.ts")).has(toolTask)).toBe(true);
	}, 120_000);
});
