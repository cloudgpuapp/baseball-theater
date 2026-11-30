/**
 * The Husky pre-commit test gate: a commit is refused unless the tests touched by its staged
 * files pass.
 *
 * "Touched" is Vitest's own import graph, not a separate build system. Workspace packages
 * export their TypeScript source (`"import": "./src/index.ts"`), so `vitest related` in a
 * package follows imports across package boundaries: a change to `packages/domain` reaches
 * the `functions` and `web` tests that import it, and a change to a `web` component runs only
 * the `web` tests that import it.
 *
 * Assumptions, and what falls back to a package's whole suite instead:
 * - Each package runs from its own folder (`pnpm exec`), so tools a package installs (e.g.
 *   `oasdiff` in `functions`) are on PATH, as under `pnpm test`.
 * - Only packages the change can reach run: the changed package plus its workspace dependents
 *   (read from each package.json's `@bt/*` dependencies).
 * - Files read from disk, not imported, are invisible to the graph: anything under `fixtures/`
 *   runs all of `functions`' tests. A package's own package.json or vitest config runs its
 *   whole suite; the root lockfile, package.json, tsconfig or vitest config runs every suite.
 * - The repo-tooling units outside the product packages run whole when a staged file reaches
 *   their test task (S225; owner, 2026-11-28, asked whether the law tests should move into a unit of
 *   their own: "Yes, their own unit (Recommended)"): the backlog tool's (`@bt/backlog-vault`), the law
 *   tests' (`@bt/laws`) and the tools' (`@bt/tools`), each when a staged file lies in its unit or is
 *   one its `test` task declares in turbo.json (the files its tests read, ADR-030 rule 6), or lies in a
 *   unit it depends on (the law tests import the tool's modules: the edge rule 5 hashes), or is a
 *   turbo.json global dependency. So a staged changelog or ledger fragment alone runs only the suites
 *   that read those files, and turbo.json is the one list of what each suite reads.
 * - Coverage thresholds and the workerd suite (`functions/vitest.workers.config.ts`) are left to
 *   `pnpm verify` and CI, to keep a commit fast.
 * - It tests the working tree, so unstaged edits to a staged file are tested too.
 *
 * `BT_SKIP_PRECOMMIT_TESTS=1` skips it (for a commit that must land red on purpose, say so in it).
 *
 * It also skips, printing one line naming the stamp, when the working tree is the one a passing finishing
 * gate just checked (S222): `pnpm verify --all` or `--full` leaves a stamp in the worktree's own git
 * directory, a manifest of every tracked and untracked, not ignored, file's path, mode and content hash
 * (scripts/backlog-vault/verify-stamp.ts, the one function that takes it, here and in the gate). The only difference
 * allowed is the completion fragment of the item the branch is named for (`story/S<N>`, `bug/B<N>`), added
 * since under docs/v3/audit/ (an own record, isOwnRecord, named `<stamp>-<ID>-completed.md`), the one
 * fragment `scripts/audit.sh story` writes after its gate. It is safe because the full graph the gate ran holds every test this hook would select, on the
 * same files; any other difference (an edit, an added or deleted file, a changed fragment, a frame note the
 * notes step rewrote, lint-staged's fixes) runs the tests below as before. Only this test step skips:
 * lint-staged and the notes step in .husky/pre-commit run first on every commit.
 */

import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { isRunDirectly } from "./run-directly.ts";
import {
	inputCovers, readTurbo, type TurboConfig,
} from "./verify-plan.ts";
import { stampSkip } from "./verify-stamp.ts";

const repoRoot = resolve(import.meta.dirname, "../..");

/** Workspace packages with tests, by folder. */
const packageDirs = ["packages/domain", "packages/mlb-api", "packages/ports", "functions", "web"];

/** Root files whose change can alter how any test resolves or runs. */
const runEverything = /^(package\.json|pnpm-lock\.yaml|pnpm-workspace\.yaml|tsconfig[^/]*\.json|vitest\.config\.ts)$/;

/**
 * A repo-tooling unit whose whole suite the hook runs: its package name, directory and Vitest config, and
 * the directories of the workspace units it depends on, directly or through another (`deps`).
 */
export interface ToolingSuite
{
	name: string;
	dir: string;
	config: string;
	deps: string[];
}

/** The repo-tooling units (ADR-030 rule 1) the hook runs whole, rather than through Vitest's import graph. */
const toolingDirs = [
	{
		dir: "scripts/backlog-vault",
		config: "vitest.config.ts",
	},
	{
		dir: "scripts/laws",
		config: "vitest.config.ts",
	},
	{
		dir: "tools",
		config: "vitest.config.js",
	},
];

/**
 * The repo-tooling suites, each with its package name and workspace dependencies read from the manifests
 * under `root`. A dependency is found among the units the hook knows (the product packages and these
 * suites), so only their manifests need exist, as in the stamp test's copy of the hook.
 */
export function toolingSuites(root: string): ToolingSuite[]
{
	const manifest = (dir: string) => JSON.parse(readFileSync(join(root, dir, "package.json"), "utf8")) as { name: string;
		dependencies?: Record<string, string>;
		devDependencies?: Record<string, string> };
	const known = [...packageDirs, ...toolingDirs.map((t) => t.dir)].filter((dir) => existsSync(join(root, dir, "package.json")));
	const dirOf = new Map(known.map((dir) => [manifest(dir).name, dir]));
	const manifestDeps = (dir: string): string[] =>
	{
		const pkg = manifest(dir);
		return Object.entries({
			...pkg.dependencies,
			...pkg.devDependencies,
		}).filter(([, v]) => v.startsWith("workspace:")).map(([n]) => dirOf.get(n)).filter((d): d is string => d !== undefined);
	};
	return toolingDirs.map((t) =>
	{
		const deps = manifestDeps(t.dir);
		for (let i = 0; i < deps.length; i++) for (const d of manifestDeps(deps[i]!)) if (!deps.includes(d)) deps.push(d);
		return {
			...t,
			name: manifest(t.dir).name,
			deps,
		};
	});
}

/**
 * The tooling suites a list of staged files reaches: a suite runs when a file lies in its unit or in a unit
 * it depends on (`deps`), is a root file that changes how any test runs ({@link runEverything}) or a
 * turbo.json global dependency, or is covered by an outside input its `test` task declares (`<name>#test`,
 * else the generic `test`).
 */
export function toolingSuitesFor(staged: string[], turbo: TurboConfig, suites: ToolingSuite[]): ToolingSuite[]
{
	return suites.filter((suite) =>
	{
		const inputs = (turbo.tasks[`${suite.name}#test`] ?? turbo.tasks.test)?.inputs ?? [];
		const outside = inputs.filter((i) => i.startsWith("$TURBO_ROOT$/"));
		return staged.some((file) => [suite.dir, ...suite.deps].some((d) => file.startsWith(`${d}/`)) || runEverything.test(file)
			|| (turbo.globalDependencies ?? []).some((g) => inputCovers(g, file))
			|| outside.some((i) => inputCovers(i, file)));
	});
}

/**
 * Git exports these to hooks, pointing at this repo's index and directory. Tests that make
 * their own temporary repos (the backlog tool's) would then read and write this repo's index,
 * so each suite runs without them, as it does under `pnpm verify`.
 */
const hookGitVariables = ["GIT_INDEX_FILE", "GIT_DIR", "GIT_WORK_TREE", "GIT_PREFIX", "GIT_OBJECT_DIRECTORY", "GIT_COMMON_DIR", "GIT_ALTERNATE_OBJECT_DIRECTORIES"];

/** Files Vitest can place in its import graph. */
const graphFile = /\.(ts|tsx|js|jsx|mjs|cjs|json)$/;

interface WorkspacePackage
{
	dir: string;
	name: string;
	deps: string[];
}

function readPackages(): WorkspacePackage[]
{
	return packageDirs.map((dir) =>
	{
		const json = JSON.parse(readFileSync(join(repoRoot, dir, "package.json"), "utf8")) as {
			name: string;
			dependencies?: Record<string, string>;
			devDependencies?: Record<string, string>;
		};
		const deps = Object.keys({
			...json.dependencies,
			...json.devDependencies,
		}).filter((name) => name.startsWith("@bt/"));
		return {
			dir,
			name: json.name,
			deps,
		};
	});
}

/** The package a file belongs to, or undefined for a file outside every package. */
function owner(file: string, packages: WorkspacePackage[]): WorkspacePackage | undefined
{
	return packages.find((pkg) => file.startsWith(`${pkg.dir}/`));
}

/** `pkg` plus every package that depends on it, transitively. */
function withDependents(pkg: WorkspacePackage, packages: WorkspacePackage[]): Set<WorkspacePackage>
{
	const reached = new Set([pkg]);
	let grew = true;
	while (grew)
	{
		grew = false;
		for (const candidate of packages)
		{
			if (!reached.has(candidate) && candidate.deps.some((dep) => [...reached].some((r) => r.name === dep)))
			{
				reached.add(candidate);
				grew = true;
			}
		}
	}
	return reached;
}

/** Runs the hook: the stamp skip, then the tests the staged files reach (see the module comment). */
export function main(): number
{
	if (process.env.BT_SKIP_PRECOMMIT_TESTS === "1")
	{
		console.log("pre-commit tests: skipped (BT_SKIP_PRECOMMIT_TESTS=1)");
		return 0;
	}

	const stamped = stampSkip(repoRoot);
	if (stamped.skip)
	{
		console.log(stamped.line);
		return 0;
	}

	const staged = execFileSync("git", ["diff", "--cached", "--name-only", "--diff-filter=ACMR"], {
		cwd: repoRoot,
		encoding: "utf8",
	}).split("\n").filter(Boolean);

	const packages = readPackages();
	const full = new Set<WorkspacePackage>();
	const related = new Map<WorkspacePackage, string[]>();

	for (const file of staged)
	{
		if (runEverything.test(file))
		{
			packages.forEach((pkg) => full.add(pkg));
			continue;
		}
		if (file.startsWith("fixtures/"))
		{
			packages.filter((pkg) => pkg.dir === "functions").forEach((pkg) => full.add(pkg));
			continue;
		}
		const pkg = owner(file, packages);
		if (!pkg)
		{
			continue;
		}
		const local = file.slice(pkg.dir.length + 1);
		if (local === "package.json" || local.startsWith("vitest.config"))
		{
			full.add(pkg);
			continue;
		}
		if (!graphFile.test(file))
		{
			continue;
		}
		for (const reached of withDependents(pkg, packages))
		{
			related.set(reached, [...related.get(reached) ?? [], resolve(repoRoot, file)]);
		}
	}

	const runs: { label: string;
		cwd: string;
		mode: string;
		args: string[] }[] = packages.flatMap((pkg) =>
	{
		const cwd = join(repoRoot, pkg.dir);
		if (full.has(pkg))
		{
			return [{
				label: pkg.dir,
				cwd,
				mode: "full suite",
				args: ["vitest", "run"],
			}];
		}
		const files = related.get(pkg);
		return files ? [{
			label: pkg.dir,
			cwd,
			mode: "related",
			args: ["vitest", "related", "--run", "--passWithNoTests", ...files],
		}] : [];
	});
	for (const suite of toolingSuitesFor(staged, readTurbo(repoRoot), toolingSuites(repoRoot)))
	{
		runs.push({
			label: suite.dir,
			cwd: repoRoot,
			mode: "full suite",
			args: ["vitest", "run", "--config", `${suite.dir}/${suite.config}`],
		});
	}

	if (runs.length === 0)
	{
		console.log("pre-commit tests: no staged file reaches a test");
		return 0;
	}

	for (const {
		label, cwd, mode, args,
	} of runs)
	{
		console.log(`pre-commit tests: ${label} (${mode})`);
		const env = {
			...process.env,
		};
		hookGitVariables.forEach((name) => delete env[name]);
		const result = spawnSync("pnpm", ["exec", ...args], {
			cwd,
			env,
			stdio: "inherit",
		});
		if (result.status !== 0)
		{
			console.error(`\npre-commit tests failed in ${label}; commit refused. Fix them, or BT_SKIP_PRECOMMIT_TESTS=1 to land red on purpose.`);
			return result.status ?? 1;
		}
	}
	return 0;
}

if (isRunDirectly(import.meta.url))
{
	process.exit(main());
}
