/**
 * The commit hook's choice of tooling suites (S225 AC 7): a suite runs when a staged file lies in its unit
 * or is a file its `test` task declares in turbo.json, so turbo.json is the one list of what each suite
 * reads. Run on the repository's turbo.json (a global dependency every task reads), with the units named
 * as the hook names them, and on a small config of its own for the edges.
 */
import { join } from "node:path";
import {
	describe, expect, it,
} from "vitest";
import { toolingSuitesFor, type ToolingSuite } from "./pre-commit-tests.ts";
import { readTurbo, type TurboConfig } from "./verify-plan.ts";

const ROOT = join(import.meta.dirname, "../..");
const SUITES: ToolingSuite[] = [
	{
		name: "@bt/backlog-vault",
		dir: "scripts/backlog-vault",
		config: "vitest.config.ts",
	},
	{
		name: "@bt/laws",
		dir: "scripts/laws",
		config: "vitest.config.ts",
	},
	{
		name: "@bt/tools",
		dir: "tools",
		config: "vitest.config.js",
	},
];
const picked = (staged: string[], turbo: TurboConfig = readTurbo(ROOT)): string[] => toolingSuitesFor(staged, turbo, SUITES).map((s) => s.name);

describe("S225 AC 7: the commit hook runs the suites whose task reads a staged file", () =>
{
	it("S225 AC 7: a staged product-only file runs neither the tool's tests nor the law tests", () =>
	{
		expect(picked(["web/src/components/HiddenValue.tsx"])).toEqual([]);
		expect(picked(["packages/domain/src/window.ts", "functions/src/handlers/api.ts"])).not.toContain("@bt/backlog-vault");
	});

	it("S225 AC 7: a staged scripts/backlog-vault/ file runs the tool's tests", () =>
	{
		expect(picked(["scripts/backlog-vault/claims.ts"])).toContain("@bt/backlog-vault");
	});

	it("S225 AC 7: a staged workflow runs the law tests, and not the tool's", () =>
	{
		expect(picked([".github/workflows/ci.yml"])).toEqual(["@bt/laws"]);
	});

	it("S225 AC 7: a declared outside input, a global dependency and a root config each reach the suites they should", () =>
	{
		const turbo: TurboConfig = {
			globalDependencies: ["turbo.json"],
			tasks: {
				"@bt/laws#test": {
					inputs: ["$TURBO_DEFAULT$", "$TURBO_ROOT$/docs/**"],
				},
				"test": {
					inputs: ["$TURBO_DEFAULT$"],
				},
			},
		};
		expect(picked(["docs/v3/LAWS.md"], turbo)).toEqual(["@bt/laws"]);
		expect(picked(["changelog.d/S1.md"], turbo)).toEqual([]);
		expect(picked(["tools/eslint-rules/x.js"], turbo)).toEqual(["@bt/tools"]);
		expect(picked(["turbo.json"], turbo)).toEqual(["@bt/backlog-vault", "@bt/laws", "@bt/tools"]);
		expect(picked(["pnpm-lock.yaml"], turbo)).toEqual(["@bt/backlog-vault", "@bt/laws", "@bt/tools"]);
	});
});
