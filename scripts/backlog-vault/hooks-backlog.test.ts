/**
 * S294 AC 6: the checkout and merge hooks (`.husky/post-checkout`, `.husky/post-merge`) rebuild the built backlog files
 * only when a backlog checkout is found, and otherwise say how to clone one. Since S294 the records live in the
 * backlog repository (owner, 2026-12-02: "Issues stay, records move (Recommended)"), found through BT_BACKLOG_DIR or
 * the main checkout's .backlog, so a product checkout without one has nothing to build, and the hook must not fail the
 * checkout or merge. Each hook runs in a fixture's product checkout with a `pnpm` on PATH that only records its
 * arguments, so the test proves what the hook decides, not what the build does (backlog-missing.test.ts covers that).
 */

import { spawnSync } from "node:child_process";
import {
	chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync, symlinkSync,
} from "node:fs";
import { join } from "node:path";
import {
	afterEach, describe, expect, it,
} from "vitest";
import type { Layout } from "./backlog-layout-fixture.ts";
import {
	commitIn, gitIn, ROOT, runIn, separateLayout, writeIn,
} from "./backlog-layout-fixture.ts";

let layouts: Layout[] = [];
afterEach(() =>
{
	layouts.forEach((l) => l.cleanup());
	layouts = [];
});

/** A fixture with the hooks copied in: the layout, the log the recording `pnpm` writes, and the PATH that puts it first. */
interface Hooked
{
	layout: Layout;
	log: string;
	path: string;
}

/** A separate-layout fixture with the repository's hooks copied in and a recording `pnpm` first on PATH. */
function withHooks(): Hooked
{
	const layout = separateLayout();
	layouts.push(layout);
	mkdirSync(join(layout.product, ".husky"), {
		recursive: true,
	});
	for (const hook of ["post-checkout", "post-merge"])
	{
		copyFileSync(join(ROOT, ".husky", hook), join(layout.product, ".husky", hook));
	}
	const bin = join(layout.product, "..", "bin");
	const log = join(layout.product, "..", "pnpm.log");
	writeIn(bin, "pnpm", `#!/bin/sh\necho "$@" >> ${JSON.stringify(log)}\n`);
	chmodSync(join(bin, "pnpm"), 0o755);
	return {
		layout,
		log,
		path: `${bin}:${process.env.PATH ?? ""}`,
	};
}

describe("S294 AC 6: the hooks build only with a backlog checkout", () =>
{
	for (const hook of ["post-checkout", "post-merge"])
	{
		it(`S294 AC 6: ${hook} builds with a backlog checkout`, () =>
		{
			const {
				layout, log, path,
			} = withHooks();
			const ran = runIn(layout, "sh", [`.husky/${hook}`], {
				PATH: path,
			});
			expect(ran.status).toBe(0);
			expect(readFileSync(log, "utf8")).toContain("backlog:build --quiet");
			expect(ran.stderr).not.toContain("backlog:clone");
		});

		it(`S294 AC 6: ${hook} builds with the main checkout's .backlog and no BT_BACKLOG_DIR`, () =>
		{
			const {
				layout, log, path,
			} = withHooks();
			// What pnpm backlog:clone leaves: the backlog checkout at <main checkout>/.backlog (here a link to it).
			symlinkSync(layout.backlog!, join(layout.product, ".backlog"));
			const ran = runIn(layout, "sh", [`.husky/${hook}`], {
				PATH: path,
				BT_BACKLOG_DIR: undefined,
			});
			expect(ran.status).toBe(0);
			expect(readFileSync(log, "utf8")).toContain("backlog:build --quiet");
		});

		it(`S294 AC 6: ${hook} names backlog:clone without one`, () =>
		{
			const {
				layout, log, path,
			} = withHooks();
			// No BT_BACKLOG_DIR, no .backlog beside the product checkout and no records in its tree: no checkout is found.
			const ran = runIn(layout, "sh", [`.husky/${hook}`], {
				PATH: path,
				BT_BACKLOG_DIR: undefined,
			});
			expect(ran.status).toBe(0);
			expect(existsSync(log)).toBe(false);
			expect(ran.stderr).toContain("pnpm backlog:clone");
		});
	}
});

/**
 * B916 (#916): run through git, in a linked worktree, a hook inherits `GIT_DIR` (the worktree's git dir), and the
 * resolver's git calls on the backlog folder read the product's repository through it, so the main checkout's
 * .backlog was passed over and the hook never built. The tests above run the hook by hand, without git's hook
 * environment; these run it through a real `git checkout` and `git merge` in a worktree of the fixture's product.
 */
describe("B916: the hooks find the backlog checkout when git runs them", () =>
{
	/** The fixture with its hooks committed, the main checkout's .backlog, and a linked worktree whose hooks git runs. */
	function worktreeWithHooks(): Hooked & { worktree: string;
		env: Record<string, string | undefined> }
	{
		const hooked = withHooks();
		const { layout } = hooked;
		commitIn(layout.product, "hooks");
		symlinkSync(layout.backlog!, join(layout.product, ".backlog"));
		const worktree = join(layout.product, "..", "wt");
		gitIn(layout.product, "worktree", "add", "-q", "-b", "work", worktree);
		symlinkSync(join(ROOT, "node_modules"), join(worktree, "node_modules"));
		// Husky's runner in short: git runs this, which runs the checkout's own hook with `sh -e`.
		const hooks = join(layout.product, "..", "hooks");
		for (const hook of ["post-checkout", "post-merge"])
		{
			writeIn(hooks, hook, `#!/bin/sh\nexec sh -e .husky/${hook} "$@"\n`);
			chmodSync(join(hooks, hook), 0o755);
		}
		gitIn(layout.product, "config", "core.hooksPath", hooks);
		const env: Record<string, string | undefined> = {
			...layout.env,
			PATH: hooked.path,
		};
		// Only the main checkout's .backlog, as in a real checkout.
		delete env.BT_BACKLOG_DIR;
		return {
			...hooked,
			worktree,
			env,
		};
	}

	/** Runs git in `cwd` with the hooks on (gitIn turns them off). */
	function gitWithHooks(cwd: string, env: Record<string, string | undefined>, ...args: string[]): void
	{
		const r = spawnSync("git", args, {
			cwd,
			encoding: "utf8",
			env,
		});
		expect(r.status, r.stderr).toBe(0);
	}

	it("B916: post-checkout builds after a git checkout in a worktree (#916)", () =>
	{
		const {
			worktree, env, log,
		} = worktreeWithHooks();
		gitWithHooks(worktree, env, "checkout", "-q", "-b", "other");
		expect(existsSync(log) ? readFileSync(log, "utf8") : "").toContain("backlog:build --quiet");
	});

	it("B916: post-merge builds after a git merge in a worktree (#916)", () =>
	{
		const {
			worktree, env, log,
		} = worktreeWithHooks();
		gitIn(worktree, "branch", "side");
		gitIn(worktree, "checkout", "-q", "side");
		writeIn(worktree, "side.txt", "side\n");
		commitIn(worktree, "side");
		gitIn(worktree, "checkout", "-q", "work");
		gitWithHooks(worktree, env, "merge", "-q", "--ff-only", "side");
		expect(existsSync(log) ? readFileSync(log, "utf8") : "").toContain("backlog:build --quiet");
	});

	it("B916: both forms of the resolver find the backlog checkout with a hook's GIT_DIR set (#916)", () =>
	{
		const {
			layout, worktree, env,
		} = worktreeWithHooks();
		const hookEnv = {
			...env,
			GIT_DIR: gitIn(worktree, "rev-parse", "--path-format=absolute", "--git-dir"),
			GIT_WORK_TREE: worktree,
			GIT_INDEX_FILE: join(gitIn(worktree, "rev-parse", "--path-format=absolute", "--git-dir"), "index"),
		};
		const run = (cmd: string, args: string[]) => spawnSync(cmd, args, {
			cwd: worktree,
			encoding: "utf8",
			env: hookEnv,
		}).stdout;
		const ts = run("node", ["scripts/backlog-vault/backlog-dir.ts", "print"]);
		const sh = run("bash", ["-c", ". scripts/lib/backlog-dir.sh; backlog_resolve; backlog_print"]);
		expect(ts).toContain(`BT_BACKLOG_ROOT=${layout.backlog}`);
		expect(sh).toBe(ts);
	});
});
