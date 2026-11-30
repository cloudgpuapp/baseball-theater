/**
 * The commit hook's choice of tooling suites (S225 AC 7): a suite runs when a staged file lies in its unit
 * or is a file its `test` task declares in turbo.json, so turbo.json is the one list of what each suite
 * reads. Run on the repository's turbo.json (a global dependency every task reads), with the units named
 * as the workspace names them, and on a small config of its own for the edges. Since S226 the choice is
 * the shared selection's (test-selection.ts selectTests), which reads each unit's workspace dependencies
 * through verify-plan.ts readUnits; these cases pin that the tooling suites are chosen as S225 chose them.
 */
import {
	mkdirSync, mkdtempSync, rmSync, writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
	describe, expect, it,
} from "vitest";
import { selectTests } from "./test-selection.ts";
import {
	readTurbo, readUnits, type TurboConfig, type Unit,
} from "./verify-plan.ts";

const ROOT = join(import.meta.dirname, "../..");
const UNITS: Unit[] = [
	{
		name: "@bt/backlog-vault",
		dir: "scripts/backlog-vault",
		deps: [],
	},
	{
		name: "@bt/laws",
		dir: "scripts/laws",
		deps: ["@bt/backlog-vault"],
	},
	{
		name: "@bt/tools",
		dir: "tools",
		deps: [],
	},
];
/** The tooling suites the shared selection runs whole for `staged`. */
const picked = (staged: string[], turbo: TurboConfig = readTurbo(ROOT)): string[] => selectTests(staged, UNITS, turbo).filter((r) => r.mode === "full").map((r) => r.unit.name);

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

	it("S225 AC 7: a staged file in a unit a suite depends on runs that suite too", () =>
	{
		// The law tests import the backlog tool's modules (their workspace dependency, ADR-030 rule 5), so a
		// staged tool module reaches them even where no input of theirs names it (this config names none).
		const turbo: TurboConfig = {
			tasks: {
				"@bt/laws#test": {
					inputs: ["$TURBO_DEFAULT$", "$TURBO_ROOT$/docs/**"],
				},
				"test": {
					inputs: ["$TURBO_DEFAULT$"],
				},
			},
		};
		expect(picked(["scripts/backlog-vault/parse.ts"], turbo)).toEqual(["@bt/backlog-vault", "@bt/laws"]);
		expect(picked(["scripts/laws/laws.test.ts"], turbo)).toEqual(["@bt/laws"]);
	});

	it("S225 AC 7: the hook reads each suite's workspace dependencies from its manifest", () =>
	{
		// Manifests of its own in a temporary folder (the real ones of other units are no input of this task),
		// with a dependency reached only through another, so the closure is followed (S226: through readUnits).
		const root = mkdtempSync(join(tmpdir(), "bt-hook-suites-"));
		try
		{
			const manifest = (dir: string, json: object): void =>
			{
				mkdirSync(join(root, dir), {
					recursive: true,
				});
				writeFileSync(join(root, dir, "package.json"), JSON.stringify(json));
			};
			writeFileSync(join(root, "pnpm-workspace.yaml"), "packages:\n    - \"packages/*\"\n    - \"scripts/backlog-vault\"\n    - \"scripts/laws\"\n    - \"tools\"\n");
			manifest("packages/domain", {
				name: "@bt/domain",
			});
			manifest("scripts/backlog-vault", {
				name: "@bt/backlog-vault",
				dependencies: {
					"@bt/domain": "workspace:*",
					"yaml": "^2.0.0",
				},
			});
			manifest("scripts/laws", {
				name: "@bt/laws",
				devDependencies: {
					"@bt/backlog-vault": "workspace:*",
				},
			});
			manifest("tools", {
				name: "@bt/tools",
			});
			const units = readUnits(root);
			expect(units.map((u) => [u.name, u.deps])).toEqual([
				["@bt/domain", []],
				["@bt/backlog-vault", ["@bt/domain"]],
				["@bt/laws", ["@bt/backlog-vault"]],
				["@bt/tools", []],
			]);
			// A domain change reaches the law tests only through the backlog tool, which depends on domain.
			expect(selectTests(["packages/domain/src/a.md"], units, {
				tasks: {},
			}).map((r) => r.unit.name)).toEqual(["@bt/backlog-vault", "@bt/laws"]);
		}
		finally
		{
			rmSync(root, {
				recursive: true,
				force: true,
			});
		}
	});
});
