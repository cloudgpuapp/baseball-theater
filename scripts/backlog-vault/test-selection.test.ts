/**
 * The import-graph test selection the commit hook and the precise gate share (S226 ACs 1–2,
 * scripts/backlog-vault/test-selection.ts). The hook cases run the real hook, copied into a temporary repository
 * shaped like the workspace (each unit's manifest with its real workspace dependencies, the real turbo.json, a
 * fake `pnpm` that records what it was asked to run), so they pin what a commit runs, not just the function: the
 * pinning case passed on the hook as S225 left it before the selection moved, and passes on the shared one.
 */
import { execFileSync, spawnSync } from "node:child_process";
import {
	chmodSync, copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import {
	dirname, join, relative,
} from "node:path";
import {
	afterAll, beforeAll, describe, expect, it,
} from "vitest";
import {
	readWorkspace, selectTests, testCommand, withDependents,
} from "./test-selection.ts";

const VAULT = import.meta.dirname;
const SCRIPTS = join(VAULT, "..");
const ROOT = join(SCRIPTS, "..");

/** The workspace's units as the real manifests declare them (name and workspace dependencies), by folder. */
const WORKSPACE: Record<string, { name: string;
	deps: string[] }> = {
	"packages/domain": {
		name: "@bt/domain",
		deps: [],
	},
	"packages/mlb-api": {
		name: "@bt/mlb-api",
		deps: [],
	},
	"packages/ports": {
		name: "@bt/ports",
		deps: ["@bt/domain", "@bt/mlb-api"],
	},
	"functions": {
		name: "@bt/functions",
		deps: ["@bt/domain", "@bt/mlb-api", "@bt/ports"],
	},
	"web": {
		name: "@bt/web",
		deps: ["@bt/domain"],
	},
	"scripts/backlog-vault": {
		name: "@bt/backlog-vault",
		deps: [],
	},
	"scripts/laws": {
		name: "@bt/laws",
		deps: ["@bt/backlog-vault"],
	},
	"tools": {
		name: "@bt/tools",
		deps: [],
	},
	"e2e": {
		name: "@bt/e2e",
		deps: [],
	},
};
const WORKSPACE_YAML = "packages:\n    - \"packages/*\"\n    - \"functions\"\n    - \"web\"\n    - \"scripts/backlog-vault\"\n    - \"scripts/laws\"\n    - \"tools\"\n    - \"e2e\"\n";

function cleanEnv(extra: Record<string, string> = {}): NodeJS.ProcessEnv
{
	const env: NodeJS.ProcessEnv = {
		...process.env,
	};
	for (const k of Object.keys(env)) if (k.startsWith("GIT_") || k.startsWith("BT_VERIFY_") || k === "BT_SKIP_PRECOMMIT_TESTS") delete env[k];
	return {
		...env,
		...extra,
	};
}

function git(root: string, ...args: string[]): string
{
	return execFileSync("git", args, {
		cwd: root,
		encoding: "utf8",
		env: cleanEnv(),
	});
}

function write(root: string, path: string, text: string): void
{
	mkdirSync(dirname(join(root, path)), {
		recursive: true,
	});
	writeFileSync(join(root, path), text);
}

/**
 * A repository shaped like the workspace: every unit's manifest, the tooling suites' Vitest configs, the real
 * turbo.json, the hook (its entry and its module copied, the rest of the backlog tool linked in), and a fake
 * `pnpm` that appends `<cwd> <args>` to `.pnpm.log`. `units` overrides the workspace (a unit no list names).
 */
export function hookRepo(units: Record<string, { name: string;
	deps: string[] }> = WORKSPACE, yaml = WORKSPACE_YAML): string
{
	const root = realpathSync(mkdtempSync(join(tmpdir(), "bt-select-")));
	git(root, "init", "-q", "-b", "main");
	git(root, "config", "user.email", "t@example.com");
	git(root, "config", "user.name", "t");
	git(root, "config", "commit.gpgsign", "false");
	for (const [dir, u] of Object.entries(units))
	{
		write(root, `${dir}/package.json`, JSON.stringify({
			name: u.name,
			dependencies: Object.fromEntries(u.deps.map((d) => [d, "workspace:*"])),
		}));
	}
	write(root, "pnpm-workspace.yaml", yaml);
	write(root, "turbo.json", readFileSync(join(ROOT, "turbo.json"), "utf8"));
	write(root, "scripts/laws/vitest.config.ts", "export default {};\n");
	write(root, "tools/vitest.config.js", "export default {};\n");
	for (const f of readdirSync(VAULT)) if (f !== "pre-commit-tests.ts" && f !== "package.json") symlinkSync(join(VAULT, f), join(root, "scripts", "backlog-vault", f));
	copyFileSync(join(VAULT, "pre-commit-tests.ts"), join(root, "scripts", "backlog-vault", "pre-commit-tests.ts"));
	copyFileSync(join(SCRIPTS, "pre-commit-tests.ts"), join(root, "scripts", "pre-commit-tests.ts"));
	write(root, ".bin/pnpm", "#!/bin/sh\necho \"$PWD $*\" >>\"$BT_FAKE_PNPM_LOG\"\nexit 0\n");
	chmodSync(join(root, ".bin/pnpm"), 0o755);
	write(root, ".gitignore", ".bin/\n.pnpm.log\nnode_modules\n");
	git(root, "add", "-A");
	git(root, "commit", "-q", "-m", "base");
	return root;
}

/** Stages `files` (each written with a line of text), runs the hook, and returns the suites it ran and how, then resets. */
export function hookRuns(root: string, files: string[]): { runs: string[];
	calls: string[] }
{
	// An existing file gains a blank line (a manifest stays valid JSON); a new one gets a line of its own. A linked
	// file of the backlog tool is never written: the write would land in the real one.
	for (const f of files) expect(existsSync(join(root, f)) && lstatSync(join(root, f)).isSymbolicLink(), `${f} is linked to the real tool`).toBe(false);
	for (const f of files) write(root, f, existsSync(join(root, f)) ? `${readFileSync(join(root, f), "utf8")}\n` : f.endsWith(".json") ? "{}\n" : `// ${f}\n`);
	git(root, "add", "--", ...files);
	const log = join(root, ".pnpm.log");
	writeFileSync(log, "");
	const r = spawnSync("node", ["scripts/pre-commit-tests.ts"], {
		cwd: root,
		encoding: "utf8",
		env: cleanEnv({
			PATH: `${join(root, ".bin")}:${process.env.PATH ?? ""}`,
			BT_FAKE_PNPM_LOG: log,
		}),
	});
	expect(r.status, r.stderr).toBe(0);
	git(root, "reset", "-q", "--hard");
	git(root, "clean", "-fdq");
	return {
		runs: r.stdout.split("\n").map((l) => /^pre-commit tests: (\S+) \((.+)\)$/.exec(l)).filter((m) => m !== null).map((m) => `${m[1]} ${m[2]}`),
		// `<cwd> <args>`, the cwd relative to the root ("." for the root) and absolute paths in the arguments made relative.
		calls: readFileSync(log, "utf8").split("\n").filter(Boolean).map((l) =>
		{
			const space = l.indexOf(" ");
			return `${relative(root, l.slice(0, space)) || "."} ${l.slice(space + 1).replaceAll(`${root}/`, "")}`;
		}),
	};
}

const PRODUCT = ["packages/domain", "packages/mlb-api", "packages/ports", "functions", "web"];
const TOOLING = ["scripts/backlog-vault", "scripts/laws", "tools"];
/** The suites the hook's S225 lists named: e2e (and any unit added later) is the one change AC 1 allows. */
const named = (runs: string[]) => runs.filter((r) => [...PRODUCT, ...TOOLING].includes(r.split(" ")[0]!));

describe("S226 AC 1: one selection, shared by the commit hook and the precise gate", () =>
{
	let root: string;
	beforeAll(() =>
	{
		root = hookRepo();
	});
	afterAll(() =>
	{
		rmSync(root, {
			recursive: true,
			force: true,
		});
	});

	it("S226 AC 1: the hook's selection for the units its lists named is unchanged", () =>
	{
		// What the hook as S225 left it ran for each staged change (run on that hook first, then on the shared selection).
		const cases: [string[], string[]][] = [
			[["packages/domain/src/window.ts"], ["packages/domain related", "packages/ports related", "functions related", "web related"]],
			[["packages/mlb-api/src/parse.ts"], ["packages/mlb-api related", "packages/ports related", "functions related"]],
			[["web/src/components/Card.tsx"], ["web related"]],
			[["functions/src/services/ingest.test.ts"], ["functions related", "scripts/laws full suite"]],
			[["packages/domain/package.json"], ["packages/domain full suite", "scripts/laws full suite"]],
			[["web/vitest.config.ts"], ["web full suite", "scripts/laws full suite"]],
			[["packages/domain/README.md"], []],
			[["fixtures/game-1.json"], ["functions full suite"]],
			[["pnpm-lock.yaml"], [...PRODUCT, ...TOOLING].map((d) => `${d} full suite`)],
			[["tsconfig.base.json"], [...PRODUCT, ...TOOLING].map((d) => `${d} full suite`)],
			[["turbo.json"], TOOLING.map((d) => `${d} full suite`)],
			[["scripts/backlog-vault/probe.ts"], ["scripts/backlog-vault full suite", "scripts/laws full suite"]],
			[["scripts/laws/laws.test.ts"], ["scripts/laws full suite"]],
			[["tools/eslint-rules/x.js"], ["scripts/laws full suite", "tools full suite"]],
			[[".github/workflows/ci.yml"], ["scripts/laws full suite"]],
			[["changelog.d/S1.md"], ["scripts/laws full suite"]],
			[["scripts/audit.sh"], ["scripts/backlog-vault full suite", "scripts/laws full suite"]],
			[["README.md"], []],
		];
		for (const [files, want] of cases)
		{
			expect(named(hookRuns(root, files).runs), files.join(", ")).toEqual(want);
		}
		// How each kind runs: a product suite from its folder through Vitest's import graph, a tooling suite whole from the root.
		const { calls } = hookRuns(root, ["web/src/components/Card.tsx", "scripts/laws/laws.test.ts"]);
		expect(calls).toEqual(["web exec vitest related --run --passWithNoTests web/src/components/Card.tsx", ". exec vitest run --config scripts/laws/vitest.config.ts"]);
	});

	it("S226 AC 1: a staged e2e/ change runs e2e's related tests", () =>
	{
		expect(hookRuns(root, ["e2e/select-specs.ts"]).runs).toEqual(["e2e related"]);
		// e2e/package.json is also an input the law tests declare (law L16 reads every manifest).
		expect(hookRuns(root, ["e2e/package.json"]).runs).toEqual(["scripts/laws full suite", "e2e full suite"]);
	});
});

describe("S226 AC 1: a unit no list names", () =>
{
	it("S226 AC 1: a unit in pnpm-workspace.yaml that no list names runs its related tests", () =>
	{
		const root = hookRepo({
			...WORKSPACE,
			"packages/charts": {
				name: "@bt/charts",
				deps: ["@bt/domain"],
			},
		});
		try
		{
			expect(hookRuns(root, ["packages/charts/src/axis.ts"]).runs).toEqual(["packages/charts related"]);
			// Its dependency on domain is read from its manifest, so a domain change reaches it too.
			expect(hookRuns(root, ["packages/domain/src/window.ts"]).runs).toContain("packages/charts related");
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

describe("S226 AC 1: the workspace graph, read once", () =>
{
	it("S226 AC 1: the units and their dependents come from readUnits", () =>
	{
		// The workspace list and the manifests decide: a `packages/*` glob in name order, each unit's `workspace:`
		// dependencies (dependencies and devDependencies; a registry package is no edge), and the dependents followed
		// through them transitively.
		const root = realpathSync(mkdtempSync(join(tmpdir(), "bt-select-units-")));
		try
		{
			write(root, "pnpm-workspace.yaml", "packages:\n    - \"packages/*\"\n    - \"app\"\n    - \"scripts/backlog-vault\"\n    - \"missing\"\n");
			write(root, "packages/zeta/package.json", JSON.stringify({
				name: "@t/zeta",
				devDependencies: {
					"@t/alpha": "workspace:^",
				},
			}));
			write(root, "packages/alpha/package.json", JSON.stringify({
				name: "@t/alpha",
				dependencies: {
					yaml: "^2.0.0",
				},
			}));
			mkdirSync(join(root, "packages/no-manifest"));
			write(root, "app/package.json", JSON.stringify({
				name: "@t/app",
				dependencies: {
					"@t/zeta": "workspace:*",
				},
			}));
			write(root, "scripts/backlog-vault/package.json", JSON.stringify({
				name: "@bt/backlog-vault",
				dependencies: {
					"@t/alpha": "workspace:*",
				},
			}));
			const { units, turbo } = readWorkspaceAt(root);
			expect(units).toEqual([
				{
					name: "@t/alpha",
					dir: "packages/alpha",
					deps: [],
				},
				{
					name: "@t/zeta",
					dir: "packages/zeta",
					deps: ["@t/alpha"],
				},
				{
					name: "@t/app",
					dir: "app",
					deps: ["@t/zeta"],
				},
				{
					name: "@bt/backlog-vault",
					dir: "scripts/backlog-vault",
					deps: ["@t/alpha"],
				},
			]);
			expect(withDependents(units[0]!, units).map((u) => u.name)).toEqual(["@t/alpha", "@t/zeta", "@bt/backlog-vault", "@t/app"]);
			// A unit read without its dependencies (a hand-made one) depends on nothing.
			expect(withDependents(units[0]!, [units[0]!, {
				name: "@t/bare",
				dir: "bare",
			}]).map((u) => u.name)).toEqual(["@t/alpha"]);
			// An alpha source change: its own and its dependents' related tests, the tooling unit's whole suite.
			expect(selectTests(["packages/alpha/src/a.ts"], units, turbo).map((r) => `${r.unit.name} ${r.mode} ${r.files.join(",")}`)).toEqual([
				"@t/alpha related packages/alpha/src/a.ts",
				"@t/zeta related packages/alpha/src/a.ts",
				"@t/app related packages/alpha/src/a.ts",
				"@bt/backlog-vault full ",
			]);
			// Its manifest: its own whole suite, and the tooling unit that depends on it; the other dependents nothing.
			expect(selectTests(["packages/alpha/package.json"], units, turbo).map((r) => `${r.unit.name} ${r.mode}`)).toEqual(["@t/alpha full", "@bt/backlog-vault full"]);
			// A tooling unit with no Vitest config runs whole from its own folder; with one, from the root with it.
			const run = selectTests(["scripts/backlog-vault/x.ts"], units, turbo)[0]!;
			expect(testCommand(run, root)).toEqual({
				label: "scripts/backlog-vault",
				mode: "full suite",
				cwd: join(root, "scripts/backlog-vault"),
				args: ["vitest", "run"],
			});
			write(root, "scripts/backlog-vault/vitest.config.ts", "export default {};\n");
			expect(testCommand(run, root, ["--reporter=dot"]).args).toEqual(["vitest", "run", "--config", "scripts/backlog-vault/vitest.config.ts", "--reporter=dot"]);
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

/** The workspace under `root` as the hook reads it, with a turbo.json of no tasks. */
function readWorkspaceAt(root: string): ReturnType<typeof readWorkspace>
{
	write(root, "turbo.json", "{\"tasks\": {}}\n");
	return readWorkspace(root);
}
