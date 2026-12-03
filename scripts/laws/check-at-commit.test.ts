/**
 * `pnpm backlog:check` is reproducible at any commit (S164 AC 2): it reads the tree and the ledger's
 * fragments only, never the issue cache or GitHub. A throwaway backlog repository gets two commits: a
 * story's records, then a later one that records a migration while a note is still there (which the
 * check refuses). Run in a worktree at the older commit, with a cache that holds a later `done` story
 * and `gh` broken, the check gives the verdict it gives there with no cache.
 *
 * Since S294 the records live in the private backlog repository, jakelauer/baseball-theater-backlog, whose own CI runs
 * this check (owner, 2026-12-02, asked whether L8, L9 and L13 may move to the backlog repository's CI: "Approve all
 * three (Recommended)"), so the throwaway pair is the separate layout's fixture (backlog-layout-fixture.ts): a product
 * checkout holding the tools and frame note 00's rules, and a backlog checkout found through BT_BACKLOG_DIR. Before
 * S294 the older commit was this checkout's own records (`git archive HEAD docs/v3`), which the product tree no
 * longer holds (law L20); what the test proves, a verdict that depends only on the commit checked, is unchanged.
 */
import {
	chmodSync, mkdirSync, readFileSync, writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
	afterAll, beforeAll, describe, expect, it,
} from "vitest";
import {
	commitIn, gitIn, type Layout, runIn, separateLayout, storyBody, writeIn,
} from "../backlog-vault/backlog-layout-fixture.ts";
import { featureNames } from "../backlog-vault/source.ts";
import { renderFields, renderRecord } from "../backlog-vault/text-records.ts";

let l: Layout;
let dir = "";

/**
 * `pnpm backlog:check` on the backlog checkout at `wt`, with the given environment additions: the fixture product
 * checkout's copy of cli.ts, which finds the records through BT_BACKLOG_DIR and the docs (FEATURES.md, INTENT.md,
 * frame note 00) in its own tree, as the backlog repository's CI runs it.
 */
function check(wt: string, extra: Record<string, string>): { status: number | null;
	out: string }
{
	const r = runIn(l, process.execPath, ["scripts/backlog-vault/cli.ts", "check", "--quiet"], {
		BT_BACKLOG_DIR: wt,
		...extra,
	});
	return {
		status: r.status,
		out: `${r.stdout}${r.stderr}`,
	};
}

beforeAll(() =>
{
	const features = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../../docs/v3/FEATURES.md"), "utf8");
	const feature = [...featureNames(features).live][0]!;
	// The older commit: one story's create record, in the fixture's backlog checkout beside its frozen ledger.
	l = separateLayout({
		"audit/2026-01-01/20260101T000000Z-S7-create.md": renderRecord({
			kind: "create",
			id: "S7",
			date: "2026-01-01",
			stamp: "2026-01-01T00:00:00Z",
			head: "h",
			title: "t",
			reason: "r",
			body: storyBody("seven").replace("Feature: Standings", `Feature: ${feature}`),
		}),
	});
	dir = dirname(l.product);
	// The real FEATURES.md, so the story's **Source:** cites a live feature as a real story's does (rule 19).
	writeIn(l.product, "docs/v3/FEATURES.md", features);
	commitIn(l.product, "the real FEATURES.md");
	// A migration record for an item of its own, and a bug note left beside it: refused whether or not HEAD is migrated.
	writeIn(l.backlog!, "audit/2030-01-01/20300101T000000Z-B99999-migration.md", renderRecord({
		kind: "migration",
		id: "B99999",
		date: "2030-01-01",
		stamp: "2030-01-01T00:00:00Z",
		head: "abc",
		body: renderFields({
			priority: 1,
		}),
		issue: 99999,
		base: "abc",
	}));
	writeIn(l.backlog!, "bugs/todo/B99999.md", "---\nid: B99999\nissue: 99999\ntitle: a bug\npriority: 1\nstatus: todo\n---\n\nhttps://example.test/issues/99999\n");
	commitIn(l.backlog!, "later: a migration record with the notes still there");
});
afterAll(() => l.cleanup());

describe("backlog:check at a commit (AC 2)", () =>
{
	it("gives the older commit's own verdict while the cache holds a later done story and gh is broken", () =>
	{
		const older = gitIn(l.backlog!, "rev-parse", "HEAD~1");
		const wt = join(dir, "wt");
		gitIn(l.backlog!, "worktree", "add", "-q", "--detach", wt, older);
		const cache = join(dir, "later-cache");
		mkdirSync(cache);
		writeFileSync(join(cache, "issues.json"), JSON.stringify({
			repo: "o/r",
			trusted: ["o"],
			syncedAt: "2030-01-01T00:00:00Z",
			issues: [{
				number: 9,
				title: "S9999: from the future",
				state: "closed",
				state_reason: "completed",
				labels: [{
					name: "story",
				}, {
					name: "status:done",
				}],
				user: {
					login: "o",
				},
				body: "no fields block",
			}],
		}));
		const bin = join(dir, "bin");
		mkdirSync(bin);
		writeFileSync(join(bin, "gh"), "#!/bin/sh\nexit 1\n");
		chmodSync(join(bin, "gh"), 0o755);
		const withCache = check(wt, {
			BT_BACKLOG_CACHE: cache,
			PATH: `${bin}:${process.env.PATH}`,
			GH_TOKEN: "",
		});
		const without = check(wt, {
			BT_BACKLOG_CACHE: join(dir, "none"),
		});
		expect(without.status, without.out).toBe(0);
		expect(withCache).toEqual(without);
	});

	it("and the later commit gets its own verdict: a migration record with notes left is refused", () =>
	{
		const later = check(l.backlog!, {
			BT_BACKLOG_CACHE: join(dir, "none"),
		});
		expect(later.status).toBe(1);
		expect(later.out).toMatch(/no note belongs/);
	});
});
