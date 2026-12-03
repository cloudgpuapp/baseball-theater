/**
 * S294 AC 6: the checkout and merge hooks (`.husky/post-checkout`, `.husky/post-merge`) rebuild the built backlog files
 * only when a backlog checkout is found, and otherwise say how to clone one. Since S294 the records live in the
 * backlog repository (owner, 2026-12-02: "Issues stay, records move (Recommended)"), found through BT_BACKLOG_DIR or
 * the main checkout's .backlog, so a product checkout without one has nothing to build, and the hook must not fail the
 * checkout or merge. Each hook runs in a fixture's product checkout with a `pnpm` on PATH that only records its
 * arguments, so the test proves what the hook decides, not what the build does (backlog-missing.test.ts covers that).
 */

import {
	chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync, symlinkSync,
} from "node:fs";
import { join } from "node:path";
import {
	afterEach, describe, expect, it,
} from "vitest";
import type { Layout } from "./backlog-layout-fixture.ts";
import {
	ROOT, runIn, separateLayout, writeIn,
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
