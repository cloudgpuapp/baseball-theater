/**
 * S293 AC 5: `scripts/audit.sh landed S<N> --pr <n>` proves a story's shipped commit reached stage through a merged
 * pull request (its merge read through github-fake.ts behind a `gh` on PATH, no network), refuses a commit not on
 * stage, an unmerged pull request and a bug; the landed kind moves no count; and in the separate layout
 * `github.ts status S<N> done` refuses a story with no landed entry newer than its newest completion (in today's layout
 * too since S294 AC 6, status-landed.test.ts), while a bug's `status B<N> done` keeps its rule.
 */

import { chmodSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
	afterEach, describe, expect, it,
} from "vitest";
import { reviewDebtLine } from "./assemble.ts";
import type { Layout } from "./backlog-layout-fixture.ts";
import {
	commitIn, gitIn, inlineLayout, newestRecord, runIn, separateLayout, VAULT, writeIn,
} from "./backlog-layout-fixture.ts";
import { asOfLine, baselineHistory } from "./doc-index.ts";
import { FakeGithub } from "./github-fake.ts";
import { main as githubMain, mergedPullRequest } from "./github.ts";
import type { LedgerEntry } from "./ledger.ts";
import {
	parseFragment, readLedger, storiesDoneSince,
} from "./ledger.ts";
import { runRecordOf } from "./runs.ts";

let layouts: Layout[] = [];
afterEach(() =>
{
	layouts.forEach((l) => l.cleanup());
	layouts = [];
});
const one = (l: Layout): Layout =>
{
	layouts.push(l);
	return l;
};

/** A `gh` on PATH answering from a FakeGithub holding `pulls`; returns the PATH to run with. */
function fakeGh(l: Layout, pulls: Record<number, { state: string;
	merged: boolean;
	merge_commit_sha: string | null }>): string
{
	const bin = join(l.product, "../fake-gh");
	writeIn(bin, "shim.ts", `import { FakeGithub } from ${JSON.stringify(join(VAULT, "github-fake.ts"))};
const fake = new FakeGithub("o", "o", "o/r");
for (const [n, p] of Object.entries(${JSON.stringify(pulls)})) fake.pulls.set(Number(n), p);
process.stdout.write(fake.run(process.argv.slice(2)));
`);
	writeIn(bin, "gh", `#!/bin/sh\nexec node ${JSON.stringify(join(bin, "shim.ts"))} "$@"\n`);
	chmodSync(join(bin, "gh"), 0o755);
	return `${bin}:${process.env.PATH}`;
}

/** A shipped S9: its code committed on stage and a completion entry naming it, pushed to the backlog. */
function shipped(l: Layout, onStage = true): string
{
	gitIn(l.product, "remote", "add", "origin", "https://github.com/o/r.git");
	if (!onStage)
	{
		gitIn(l.product, "checkout", "-q", "-b", "story/S9");
	}
	writeIn(l.product, "s9.txt", "S9\n");
	const code = commitIn(l.product, "S9's code");
	if (!onStage)
	{
		gitIn(l.product, "checkout", "-q", "stage");
	}
	writeIn(l.records, "audit/2026-12-01/20261201T000000Z-S9-completed.md", `## 2026-12-01 — S9 completed\n\n| | |\n|---|---|\n| Captured (UTC) | \`2026-12-01T00:00:00Z\` |\n| Shipped in | \`${code}\` |\n`);
	commitIn(l.backlog!, "S9 done");
	gitIn(l.backlog!, "push", "-q", "origin", "main");
	return code;
}

const landed = (l: Layout, id: string, pr: string, path: string) => runIn(l, "bash", ["scripts/audit.sh", "landed", id, "--pr", pr], {
	PATH: path,
	BT_STAGE_REF: "stage",
});

describe("S293 AC 5: audit.sh landed", () =>
{
	it("S293 AC 5: landed writes an entry naming the pull request and its merge commit", () =>
	{
		const l = one(separateLayout());
		// The code on its own branch, merged into stage with a merge commit, as a pull request merges it.
		const code = shipped(l, false);
		gitIn(l.product, "merge", "-q", "--no-ff", "-m", "Merge pull request #12", "story/S9");
		const merge = gitIn(l.product, "rev-parse", "HEAD");
		expect(merge).not.toBe(code);
		const path = fakeGh(l, {
			12: {
				state: "closed",
				merged: true,
				merge_commit_sha: merge,
			},
		});
		const r = landed(l, "S9", "12", path);
		expect(r.status, r.stderr).toBe(0);
		const file = newestRecord(l, "S9", "landed")!;
		const text = readFileSync(join(l.backlog!, file), "utf8");
		expect(text).toContain(`| Shipped in | \`${code}\` |`);
		expect(text).toContain("| Pull request | #12 |");
		expect(text).toContain(`| Merge commit | \`${merge}\` |`);
		expect(text).toContain("| Product repo | o/r |");
		const entry = parseFragment(text, file);
		expect(entry).toMatchObject({
			kind: "landed",
			story: "S9",
			pullRequest: 12,
		});
		expect(gitIn(l.remote!, "log", "-1", "--format=%s", "main")).toBe("S9: landed (#12)");
	});

	it("S293 AC 5: landed refuses a commit not on stage", () =>
	{
		const l = one(separateLayout());
		shipped(l, false);
		const r = landed(l, "S9", "12", fakeGh(l, {
			12: {
				state: "closed",
				merged: true,
				merge_commit_sha: "a".repeat(40),
			},
		}));
		expect(r.status).toBe(1);
		expect(r.stderr).toContain("is not on stage: it hasn't landed");
		expect(newestRecord(l, "S9", "landed")).toBeUndefined();
	});

	it("S293 AC 5: landed refuses a pull request whose merge commit lacks the shipped commit", () =>
	{
		const l = one(separateLayout());
		const base = gitIn(l.product, "rev-parse", "HEAD");
		shipped(l);
		// #13 merged, but at the product's base commit, from before S9's code.
		const r = landed(l, "S9", "13", fakeGh(l, {
			13: {
				state: "closed",
				merged: true,
				merge_commit_sha: base,
			},
		}));
		expect(r.status, r.stderr).toBe(1);
		expect(r.stderr).toContain(`#13's merge commit ${base} doesn't contain S9's shipped commit`);
		expect(newestRecord(l, "S9", "landed")).toBeUndefined();
	});

	it("S293 AC 5: landed refuses an unmerged pull request", () =>
	{
		const l = one(separateLayout());
		shipped(l);
		const r = landed(l, "S9", "12", fakeGh(l, {
			12: {
				state: "open",
				merged: false,
				merge_commit_sha: null,
			},
		}));
		expect(r.status).toBe(1);
		expect(r.stderr).toContain("pull request #12 is not merged (it is open)");
		expect(newestRecord(l, "S9", "landed")).toBeUndefined();
	});

	it("S293 AC 5: landed refuses a bug", () =>
	{
		const l = one(separateLayout());
		const r = landed(l, "B12", "12", fakeGh(l, {}));
		expect(r.status).toBe(2);
		expect(r.stderr).toContain("B12 is a bug: a bug has no completion entry");
	});
});

describe("S293 AC 5: counts", () =>
{
	const e = (kind: LedgerEntry["kind"], story: string | undefined, line: number, extra: Partial<LedgerEntry> = {}): LedgerEntry => ({
		line,
		date: "2026-12-01",
		kind,
		heading: `## 2026-12-01 — ${story ?? "backlog review"} ${kind}`,
		...(story ? {
			story,
		} : {}),
		...extra,
	});

	it("S293 AC 5: the landed kind moves no count, As of line or run summary", () =>
	{
		const run = e("run", undefined, 5, {
			run: "R20261201T000000Z",
			runC: 2,
			counted: true,
			clean: true,
			findingsPerPr: 0,
			turnCaps: [],
		});
		const without = [e("review", undefined, 1, {
			review: "backlog",
			verdict: "continue",
		}), e("completed", "S1", 2), e("completed", "S2", 3), run];
		// Each landed entry is placed where counting it as a completion would change an answer: S3 has no completion since
		// the review (the count would grow), and S1 lands after S2's completion (the As of line and the history's order
		// would move to S1).
		const withLanded = [...without.slice(0, 3), e("landed", "S3", 4, {
			pullRequest: 7,
		}), e("landed", "S1", 5, {
			pullRequest: 8,
		}), run];
		const texts = [{
			id: "S1",
			body: "**Baseline:** one.",
		}, {
			id: "S2",
			body: "**Baseline:** two.",
		}, {
			id: "S3",
			body: "**Baseline:** three.",
		}];
		const ledger = (entries: LedgerEntry[]) => ({
			entries,
			head: "abc1234",
		});
		expect(storiesDoneSince(withLanded, "backlog")).toEqual(storiesDoneSince(without, "backlog"));
		expect(storiesDoneSince(withLanded, "parity")).toEqual(storiesDoneSince(without, "parity"));
		expect(asOfLine(texts, ledger(withLanded))).toBe(asOfLine(texts, ledger(without)));
		expect(baselineHistory(texts, ledger(withLanded))).toEqual(baselineHistory(texts, ledger(without)));
		expect(reviewDebtLine(withLanded)).toBe(reviewDebtLine(without));
		expect(runRecordOf(run, withLanded)).toEqual(runRecordOf(run, without));
	});
});

describe("S293 AC 5: github.ts status done", () =>
{
	/** What github.ts says once past the landed check: the fixture's empty issue cache holds no issue to change. */
	const PASSED = "no trusted issue carries";
	/** github.ts's CLI in the fixture's product checkout, with its environment; returns the error it threw. */
	const status = (l: Layout, id: string): Error | undefined =>
	{
		try
		{
			githubMain(["status", id, "done"], () => "", l.product, l.env);
			return undefined;
		}
		catch (error)
		{
			return error as Error;
		}
	};
	const completionAndMaybeLanded = (l: Layout, withLanded: boolean) =>
	{
		writeIn(l.records, "audit/2026-12-01/20261201T000000Z-S9-completed.md", "## 2026-12-01 — S9 completed\n\n| Captured (UTC) | `2026-12-01T00:00:00Z` |\n");
		if (withLanded)
		{
			writeIn(l.records, "audit/2026-12-01/20261201T000100Z-S9-landed.md", "## 2026-12-01 — S9 landed\n\n| Pull request | #12 |\n");
		}
	};

	it("S293 AC 5: status S<N> done refuses without a landed entry", () =>
	{
		const l = one(separateLayout());
		completionAndMaybeLanded(l, false);
		expect(status(l, "S9")?.message).toContain("S9 has no landed entry newer than its newest completion entry");
		// A newer completion (a fix round) needs a newer landed entry again.
		completionAndMaybeLanded(l, true);
		expect(status(l, "S9")?.message).toContain(PASSED);
		writeIn(l.records, "audit/2026-12-01/20261201T000200Z-S9-completed.md", "## 2026-12-01 — S9 completed\n\n| Captured (UTC) | `2026-12-01T00:02:00Z` |\n");
		expect(readLedger(join(l.records, "AUDIT.md")).map((x) => x.kind)).toEqual(["completed", "landed", "completed"]);
		expect(status(l, "S9")?.message).toContain("no landed entry newer");
		// Since S294 AC 6 today's layout asks for one too (status-landed.test.ts): a story is done in every layout only
		// once it has landed.
		const i = one(inlineLayout());
		completionAndMaybeLanded(i, false);
		expect(status(i, "S9")?.message).toContain("S9 has no landed entry newer than its newest completion entry");
	});

	it("S293 AC 5: status B<N> done needs no landed entry", () =>
	{
		const l = one(separateLayout());
		expect(status(l, "B12")?.message).toContain(PASSED);
	});
});

describe("S293 AC 5: the merge lookup, in process", () =>
{
	it("reads a merged pull request's merge commit through REST, and refuses an unmerged or missing one", () =>
	{
		const fake = new FakeGithub("o", "o", "o/r");
		fake.pulls.set(12, {
			state: "closed",
			merged: true,
			merge_commit_sha: "f".repeat(40),
		});
		fake.pulls.set(13, {
			state: "closed",
			merged: false,
			merge_commit_sha: null,
		});
		expect(mergedPullRequest({
			run: fake.run,
		}, 12)).toBe("f".repeat(40));
		expect(githubMain(["merged-pr", "12"], fake.run)).toBe("f".repeat(40));
		expect(() => mergedPullRequest({
			run: fake.run,
		}, 13)).toThrow("pull request #13 is not merged (it is closed)");
		expect(() => mergedPullRequest({
			run: fake.run,
		}, 14)).toThrow();
		expect(() => githubMain(["merged-pr", "x"], fake.run)).toThrow("merged-pr <number>");
		expect(fake.calls.map((c) => c.path)).toContain("repos/{owner}/{repo}/pulls/12");
	});
});
