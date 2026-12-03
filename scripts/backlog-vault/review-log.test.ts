/**
 * S294: frame note 00's review log lives in the backlog checkout as `frame/00 review log.md` (owner, 2026-12-02:
 * "Rules stay, log moves (Recommended)"), while the note's rules stay in the product tree. It has no `## ` heading of
 * its own, so if the build read it as a frame note it would fold it into frame note 00 (the frame is joined in file
 * order and split at `## ` headings) and write it back there, deleting the backlog's copy: which is what S293's tools
 * did to the cut, turning the backlog repository's first CI run red. vault.ts REVIEW_LOG_KEY keeps it out of the notes.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
	afterEach, describe, expect, it,
} from "vitest";
import type { Layout } from "./backlog-layout-fixture.ts";
import {
	RULES_NOTE, runIn, separateLayout,
} from "./backlog-layout-fixture.ts";
import { isNoteKey, REVIEW_LOG_KEY } from "./vault.ts";

let layouts: Layout[] = [];
afterEach(() =>
{
	layouts.forEach((l) => l.cleanup());
	layouts = [];
});

/** A review log as the cut left it: entries with no `## ` heading, starting at a **Last review:** line. */
const LOG = "**Last review:** 2026-12-02, verdict **`amended`**.\n\n- **Amended:** S1.\n\n**Earlier review:** 2026-12-01.\n";

describe("S294: frame note 00's review log in the backlog checkout", () =>
{
	it("is no note key", () =>
	{
		expect(isNoteKey(REVIEW_LOG_KEY)).toBe(false);
		expect(isNoteKey("frame/01 Current baseline.md")).toBe(true);
	});

	it("build and check leave it, and frame note 00, exactly as they were", () =>
	{
		const l = separateLayout({
			[REVIEW_LOG_KEY]: LOG,
		});
		layouts.push(l);
		const rules = join(l.product, "docs/v3/backlog/frame/00 Rules.md");
		const log = join(l.records, REVIEW_LOG_KEY);
		const built = runIn(l, "node", ["scripts/backlog-vault/cli.ts", "build"]);
		expect(built.status, built.stderr).toBe(0);
		expect(readFileSync(log, "utf8")).toBe(LOG);
		expect(readFileSync(rules, "utf8")).toBe(RULES_NOTE);
		const checked = runIn(l, "node", ["scripts/backlog-vault/cli.ts", "check"]);
		expect(checked.status, checked.stderr + checked.stdout).toBe(0);
	});
});
