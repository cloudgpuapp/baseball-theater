/**
 * S293 AC 10: with no records found (no BT_BACKLOG_DIR or .backlog holding AUDIT.md, and no docs/v3/AUDIT.md),
 * readers warn and writers refuse: `pnpm backlog:build` writes an INDEX listing only the docs and saying so,
 * `pnpm backlog:search` exits 3 with "run pnpm backlog:clone", every audit.sh writer refuses; and
 * `pnpm backlog:clone` refuses while the backlog repository's main holds no AUDIT.md (before S294's cut).
 */

import {
	existsSync, readFileSync, rmSync,
} from "node:fs";
import { join } from "node:path";
import {
	afterEach, describe, expect, it,
} from "vitest";
import type { Layout } from "./backlog-layout-fixture.ts";
import {
	commitIn, gitIn, runIn, separateLayout, tmp, writeIn,
} from "./backlog-layout-fixture.ts";

let layouts: Layout[] = [];
/** Other temporary folders a test made, removed with the layouts. */
let extra: string[] = [];
afterEach(() =>
{
	layouts.forEach((l) => l.cleanup());
	layouts = [];
	extra.forEach((d) => rmSync(d, {
		recursive: true,
		force: true,
	}));
	extra = [];
});
/** A product checkout with the tools and docs but no records anywhere. */
const nowhere = (): Layout =>
{
	const l = separateLayout();
	layouts.push(l);
	delete l.env.BT_BACKLOG_DIR;
	return l;
};

describe("S293 AC 10: a missing backlog checkout", () =>
{

	it("S293 AC 10: backlog:build writes an INDEX that lists only the docs and says so", () =>
	{
		const l = nowhere();
		const r = runIn(l, "node", ["scripts/backlog-vault/cli.ts", "build"]);
		expect(r.status, r.stderr).toBe(0);
		expect(r.stderr).toContain("so INDEX.md lists only the docs and no audit.jsonl is built");
		expect(r.stderr).toContain("run pnpm backlog:clone");
		const index = readFileSync(join(l.product, "docs/v3/INDEX.md"), "utf8");
		expect(index).toContain("**No backlog records:** none found");
		expect(index).toContain("This index lists only the docs.");
		expect(index).toContain("FEATURES.md");
		expect(existsSync(join(l.product, "docs/v3/audit.jsonl"))).toBe(false);
	});

	it("S293 AC 10: backlog:search exits 3 with run pnpm backlog:clone", () =>
	{
		const l = nowhere();
		const r = runIn(l, "node", ["scripts/backlog-vault/search.ts", "next", "3"]);
		expect(r.status).toBe(3);
		expect(r.stderr).toContain("run pnpm backlog:clone");
	});

	it("S293 AC 10: audit.sh writers refuse", () =>
	{
		const l = nowhere();
		writeIn(l.product, "../body.md", "x\n");
		for (const args of [["review", "--verdict", "continue", "--trigger", "t", "--findings", "query: x"], ["create", "S7", "--title", "t", "--body-file", join(l.product, "../body.md"), "--reason", "r"],
			["skip", "backlog", "--answers", "no"], ["landed", "S7", "--pr", "1"]])
		{
			const r = runIn(l, "bash", ["scripts/audit.sh", ...args]);
			expect(r.status, args[0]).toBe(2);
			expect(r.stderr, args[0]).toContain("so nothing is written: run pnpm backlog:clone");
		}
		expect(gitIn(l.product, "status", "--porcelain")).toBe("");
	});

	it("S293 AC 10: backlog:clone refuses while the backlog repository's main holds no AUDIT.md", () =>
	{
		const l = nowhere();
		const early = tmp("bt-early-");
		extra.push(early);
		const src = join(early, "early");
		gitIn(l.product, "init", "-q", "-b", "main", src);
		writeIn(src, "README.md", "the backlog, before the cut\n");
		commitIn(src, "readme");
		const r = runIn(l, "node", ["scripts/backlog-vault/backlog-dir.ts", "clone"], {
			BT_BACKLOG_REMOTE: src,
		});
		expect(r.status).toBe(1);
		expect(r.stderr).toContain("main holds no AUDIT.md yet (the records move there in S294's cut), so nothing was cloned");
		expect(existsSync(join(l.product, ".backlog"))).toBe(false);
		// Once it holds AUDIT.md, it clones, and the tools find it.
		writeIn(src, "AUDIT.md", readFileSync(join(l.backlog!, "AUDIT.md"), "utf8"));
		commitIn(src, "the cut");
		expect(runIn(l, "node", ["scripts/backlog-vault/backlog-dir.ts", "clone"], {
			BT_BACKLOG_REMOTE: src,
		}).status).toBe(0);
		expect(runIn(l, "node", ["scripts/backlog-vault/backlog-dir.ts", "print"]).stdout).toContain(`BT_BACKLOG_ROOT=${join(l.product, ".backlog")}`);
	});
});
