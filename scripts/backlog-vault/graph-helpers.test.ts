/**
 * The graph helpers' pure parts, on inputs of their own (S225). Law P8 and laws L14–L17 call them on
 * the real tree in the law-test unit (scripts/laws/); these tests keep the tool's own floors measuring
 * them when the tool alone changes, as they did while both kinds of test shared one unit.
 */
import {
	describe, expect, it,
} from "vitest";
import { entryTasks } from "./build-graph.ts";
import {
	browserSteps, browserTasks, verifyChain,
} from "./verify-chain.ts";
import { plan } from "./verify-plan.ts";

describe("S225: the graph helpers on inputs of their own", () =>
{
	it("S225: entryTasks reads the task names of the first uncommented `turbo run lint` line, up to its first flag", () =>
	{
		expect(entryTasks([
			"# turbo run lint not this one",
			"pnpm exec turbo run lint typecheck test --filter=x build",
			"pnpm exec turbo run lint other",
		].join("\n"))).toEqual(["lint", "typecheck", "test"]);
		expect(entryTasks("echo nothing here\n")).toEqual([]);
	});

	it("S225: verifyChain follows pnpm scripts from verify, each once, and browserSteps keeps those that start a browser", () =>
	{
		const scripts = {
			"verify": "pnpm verify:run && pnpm -s run e2e",
			"verify:run": "scripts/verify.sh && pnpm verify",
			"e2e": "playwright test",
			"other": "pnpm lighthouse",
			"lighthouse": "lhci autorun",
		};
		expect([...verifyChain(scripts)].sort()).toEqual(["e2e", "verify", "verify:run"]);
		expect(browserSteps(scripts)).toEqual(["e2e"]);
		expect(verifyChain({})).toEqual(new Set());
	});

	it("S225: browserTasks judges a task by its command and the root scripts it runs", () =>
	{
		const tasks = [{
			taskId: "@t/web#size",
			command: "pnpm -w run size",
		}, {
			taskId: "@t/web#test",
			command: "vitest run",
		}, {
			taskId: "@t/e2e#test",
			command: "playwright test",
		}];
		expect(browserTasks(tasks, {
			size: "size-limit",
		})).toEqual(["@t/e2e#test"]);
		expect(browserTasks(tasks, {
			size: "pnpm run lh",
			lh: "lhci autorun",
		}).sort()).toEqual(["@t/e2e#test", "@t/web#size"]);
	});

	it("S225: browserTasks reads a root script that runs itself once", () =>
	{
		expect(browserTasks([{
			taskId: "@t/web#size",
			command: "pnpm -w run size",
		}], {
			size: "pnpm run size && lhci autorun",
		})).toEqual(["@t/web#size"]);
	});

	it("S225: plan reads a config with no global dependencies and a task with no inputs", () =>
	{
		const units = [{
			name: "@t/a",
			dir: "a",
		}];
		expect(plan({
			tasks: {
				test: {},
			},
		}, units, ["a/x.ts"], false)).toEqual({
			mode: "narrow",
			filters: ["//", "...@t/a"],
			orphan: false,
		});
	});
});
