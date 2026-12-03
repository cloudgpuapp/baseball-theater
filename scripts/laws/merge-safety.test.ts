/**
 * Law L13: story records are merge-safe. Since S294 the law reads "concurrent direct commits rebase cleanly; fragments
 * are append-only" (owner, 2026-12-02, asked whether L8, L9 and L13 may move to the backlog repository's CI (a
 * "backlog CI" step kind), L13 be reworded to that, and a new law forbid records in the product tree: "Approve all three
 * (Recommended)"). The records moved to the private repository jakelauer/baseball-theater-backlog, written by direct
 * commits with no pull request (owner, 2026-12-02: "I think we should do the 2 repos thing. The backlog repo could be
 * just direct commits."), and `pnpm backlog:commit` (commit.ts) rebases a writer's commit onto whatever reached the
 * backlog's `main` first. So two writers working at once must never conflict on what each story writes.
 *
 * The backlog repository's CI enforces the rest of the law on the real records: `cli.ts check` parses every fragment
 * and holds the frozen AUDIT.md to FROZEN_AUDIT_SHA256, and its "Records are append-only" step fails a push that
 * modifies, deletes or renames a fragment or AUDIT.md. Before S294 this file also pinned the product tree's AUDIT.md to
 * that hash and copied the real records into its throwaway repository; the product tree holds no records now (law
 * L20), so the pin is that CI's, and the records here are the fixture's own.
 *
 * What this proves, in the separate layout's fixture (backlog-layout-fixture.ts: a product checkout holding the real
 * tools, a backlog checkout and a bare repository for its origin, no network): three writers each clone the backlog at
 * one base and finish a story of the fixture's own (S8001–S8003, seeded with no design and no dependencies, #626) with
 * every record a finished story writes since S164: an `edit` text record adding its `**Baseline:**` line (rule 17), a
 * `create` for a new story of its own, a ship-time `snapshot` and a completion fragment written by the real
 * `scripts/audit.sh`, an edit to its own Current baseline row and a run entry (S158). Each writer is offline (its origin
 * unreachable), so commit.ts keeps its commits local, as two sessions' would be while neither has pushed. Then, in all
 * six orders, each writer's commits rebase onto the others' with no conflict, the records check passing after each,
 * and no fragment or the frozen ledger is modified, deleted or renamed (the CI's append-only diff). Child processes
 * get an environment built from scratch (no user git config, hooks or signing), so the developer's setup can't change
 * the result.
 */
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
	afterAll, beforeAll, describe, expect, it,
} from "vitest";
import {
	commitIn, gitIn, GIT_ENV, type Layout, passingGrader, runIn, separateLayout, writeIn,
} from "../backlog-vault/backlog-layout-fixture.ts";
import { readLedger } from "../backlog-vault/ledger.ts";
import { renderRunEntry, summarizeRun } from "../backlog-vault/runs.ts";
import { featureNames } from "../backlog-vault/source.ts";
import {
	parseFields, readRecords, renderFields, renderRecord,
} from "../backlog-vault/text-records.ts";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../..");
const BASELINE_NOTE = "frame/01 Current baseline.md";
/** The test's own stories: IDs far above any real story's, in a backlog of the fixture's own. */
const SEEDED = ["S8001", "S8002", "S8003"];
/** The new story each writer creates. */
const created = (id: string) => `S${9000 + Number(id.slice(1))}`;

let l: Layout;
let root: string;
/** The backlog's commit every writer starts from. */
let base: string;
/** A clone of the backlog's origin in which the writers' commits are rebased, one order at a time. */
let integ: string;

/** git in `cwd` with the fixture's identity, no hooks and no signing; its status and output, never throwing. */
function gitTry(cwd: string, ...args: string[]): { status: number | null;
	out: string }
{
	const r = spawnSync("git", ["-c", "core.hooksPath=/dev/null", "-c", "commit.gpgsign=false", ...args], {
		cwd,
		encoding: "utf8",
		env: {
			...process.env,
			...GIT_ENV,
		},
	});
	return {
		status: r.status,
		out: `${r.stdout}${r.stderr}`,
	};
}

/** The fixture's frame note 01: a Current baseline table with enough area rows for three writers two rows apart. */
function baselineNote(): string
{
	const rows = ["Web", "Functions", "Domain", "Ports", "MLB API", "Tools", "E2E"].map((a) => `| ${a} | as built |`);
	return ["## Current baseline", "", "| Area | State |", "| --- | --- |", ...rows, ""].join("\n");
}

/** The Current baseline's area rows (table rows after the header and its separator) in `backlog`, as line numbers. */
function areaRows(backlog: string): number[]
{
	const lines = readFileSync(join(backlog, BASELINE_NOTE), "utf8").split("\n");
	return lines.flatMap((line, i) => (/^\| /.test(line) && !/^\| (Area|---) \|/.test(line) ? [i] : []));
}

/** Append `marker` to line `index` of the Current baseline note in `backlog`. */
function editRow(backlog: string, index: number, marker: string): void
{
	const path = join(backlog, BASELINE_NOTE);
	const lines = readFileSync(path, "utf8").split("\n");
	lines[index] = lines[index]!.replace(/ \|$/, ` ${marker} |`);
	writeFileSync(path, lines.join("\n"));
}

/**
 * Writer `id` finishes its story in its own clone of the backlog at {@link base}, offline: every record a done story
 * writes, each committed by the real writer (audit.sh, or commit.ts for the row and the run entry), none pushed.
 * The completion fragment comes from the real audit.sh (`--no-verify`: the repo-wide verify is not what this test is
 * about), run against the one-check grader the product checkout holds for it.
 */
function finishAsWriter(id: string, row: number): string
{
	const w = join(root, `writer-${id}`);
	gitIn(root, "clone", "-q", l.remote!, w);
	// Offline: commit.ts can't reach origin, so it keeps each commit local and exits 0 (commit.ts's header).
	gitIn(w, "remote", "set-url", "origin", join(root, "offline.git"));
	const env = {
		BT_BACKLOG_DIR: w,
	};
	const ok = (r: { status: number | null;
		stdout: string;
		stderr: string }, what: string) => expect(r.status, `${id} ${what}: ${r.stdout}${r.stderr}`).toBe(0);
	const newest = readRecords(join(w, "audit")).filter((r) => r.id === id).at(-1)!;
	writeIn(root, `${id}.md`, newest.body.replace(/^(\*\*Impact:\*\*.*)$/m, `$1\n\n**Baseline:** ${id} finished in the merge-safety test; the baseline row it reaches says so.`));
	ok(runIn(l, "bash", ["scripts/audit.sh", "edit", id, "--body-file", join(root, `${id}.md`), "--reason", "its Baseline line"], env), "edit");
	writeIn(root, `${created(id)}.md`, `**Gap:** g\n\n**Source:** ${/^\*\*Source:\*\*.*$/m.exec(newest.body)![0].replace("**Source:** ", "")}\n\n${renderFields({
		priority: 500,
	})}`);
	ok(runIn(l, "bash", ["scripts/audit.sh", "create", created(id), "--title", "a new story", "--body-file", join(root, `${created(id)}.md`), "--reason", "merge-safety"], env), "create");
	editRow(w, row, `(${id} merge-safety)`);
	ok(runIn(l, process.execPath, ["scripts/backlog-vault/commit.ts", "--message", `${id}: its baseline row`, "--", BASELINE_NOTE], env), "row");
	// A run entry of the writer's own (S158), so run fragments rebase in any order too.
	const runId = `R20261121T${String(Number(id.slice(1)) % 1000000).padStart(6, "0")}Z`;
	const runPath = `audit/2026-11-21/${runId.slice(1)}-${runId}-run.md`;
	writeIn(w, runPath, renderRunEntry(summarizeRun({
		id: runId,
		n: 1,
		c: 2,
		startedAt: "2026-11-21T00:00:00.000Z",
		events: [],
	}, {}, {
		abandoned: false,
	}), {
		date: "2026-11-21",
		stamp: "2026-11-21T00:00:00Z",
		head: "`base`",
	}));
	ok(runIn(l, process.execPath, ["scripts/backlog-vault/commit.ts", "--message", `${id}: a run entry`, "--", runPath], env), "run entry");
	ok(runIn(l, process.execPath, ["scripts/backlog-vault/cli.ts", "build", "--quiet"], env), "build");
	ok(runIn(l, "bash", ["scripts/audit.sh", "story", id, "--no-verify"], env), "story");
	// Nothing was pushed: origin is still at the base, and every record is a local commit on the writer's main.
	expect(gitIn(l.remote!, "rev-parse", "main")).toBe(base);
	expect(gitIn(w, "status", "--porcelain", "--", "audit", "frame", "AUDIT.md")).toBe("");
	return w;
}

/** Every ordering of `items`. */
function permutations<T>(items: T[]): T[][]
{
	return items.length <= 1 ? [items] : items.flatMap((item, i) => permutations([...items.slice(0, i), ...items.slice(i + 1)]).map((rest) => [item, ...rest]));
}

/** The records check (`cli.ts check`, as the backlog repository's CI runs it) on the backlog checkout at `backlog`. */
function check(backlog: string): { status: number | null;
	out: string }
{
	const r = runIn(l, process.execPath, ["scripts/backlog-vault/cli.ts", "check", "--quiet"], {
		BT_BACKLOG_DIR: backlog,
	});
	return {
		status: r.status,
		out: `${r.stdout}${r.stderr}`,
	};
}

/** The backlog CI's append-only diff (check.yml, "Records are append-only"): fragments and AUDIT.md modified, deleted or renamed since `from`. */
const notAppendOnly = (from: string): string => gitIn(integ, "diff", "--name-status", "--diff-filter=MDR", `${from}..HEAD`, "--", "AUDIT.md", "audit/");

beforeAll(() =>
{
	const features = readFileSync(join(ROOT, "docs/v3/FEATURES.md"), "utf8");
	const feature = [...featureNames(features).live][0]!;
	const seeds: Record<string, string> = {
		[BASELINE_NOTE]: baselineNote(),
		// The backlog repository's own ignore line for the built index (pnpm backlog:build writes it there).
		".gitignore": "audit.jsonl\n",
	};
	for (const [i, id] of SEEDED.entries())
	{
		seeds[`audit/2000-01-01/20000101T00000${i}Z-${id}-create.md`] = renderRecord({
			kind: "create",
			id,
			date: "2000-01-01",
			stamp: `2000-01-01T00:00:0${i}Z`,
			head: "test",
			title: `merge-safety story ${id}`,
			reason: "merge-safety test data (#626)",
			body: `**Gap:** g\n\n**Impact:** Before ${id}, nothing. After it, the merge-safety test has a story to finish.\n\n**Source:** Feature: ${feature}\n\n${renderFields({
				priority: 500,
			})}`,
		});
	}
	l = separateLayout(seeds);
	root = dirname(l.product);
	// The product side of each story: the real FEATURES.md (rule 19's Source check), its grader and its changelog
	// fragment (rule 16; the records check asks for it once the story is done), and an origin a completion row can name.
	writeIn(l.product, "docs/v3/FEATURES.md", features);
	// The product's own ignore line for the built INDEX.md, which the writers' builds write there.
	writeIn(l.product, ".gitignore", `${readFileSync(join(l.product, ".gitignore"), "utf8")}docs/v3/INDEX.md\n`);
	for (const id of SEEDED)
	{
		passingGrader(l, id);
		writeIn(l.product, `changelog.d/${id}.md`, `---\neffort: none\ntitle: ${id} merge-safety entry\n---\n\n- **Before, the test had nothing. Now, ${id} has finished.** Details: **${id}** — the merge-safety test's story.\n`);
	}
	gitIn(l.product, "remote", "add", "origin", "https://github.com/o/r.git");
	commitIn(l.product, "the stories' code");
	base = gitIn(l.backlog!, "rev-parse", "HEAD");
	expect(gitIn(l.remote!, "rev-parse", "main")).toBe(base);
	const rows = areaRows(l.backlog!);
	// Rows two apart: git applies a change by line, so edits to adjacent rows conflict (tested below).
	const writers = SEEDED.map((id, i) => finishAsWriter(id, rows[i * 2]!));
	integ = join(root, "integ");
	gitIn(root, "clone", "-q", l.remote!, integ);
	for (const [i, id] of SEEDED.entries())
	{
		gitIn(integ, "fetch", "-q", writers[i]!, `main:writer-${id}`);
	}
	// Measured in S294's review: the setup takes about 25 s, the whole file 33.6 s alone and 46.3 s with two other
	// heavy files beside it on 4 cores; 180 s is about four times the loaded figure.
}, 180_000);

afterAll(() => l?.cleanup());

describe("concurrent direct commits rebase cleanly; fragments are append-only (law L13)", () =>
{
	it("the fixture's three stories start open, with no design and no dependencies, so no gate stops them (#626)", () =>
	{
		// Picking real open stories counted a shipped one twice (#618), then ran out of picks once S100 shipped (#626);
		// since S294 the backlog here is the fixture's own, so no real story shipping changes the result.
		const records = readRecords(join(integ, "audit"));
		for (const id of SEEDED)
		{
			expect(records.some((r) => r.id === id && r.kind === "snapshot"), id).toBe(false);
			const fields = parseFields(records.filter((r) => r.id === id).at(-1)!.body, id);
			expect([fields.design, fields.depends_on]).toEqual([[], []]);
		}
	});

	it("three writers finish their stories from one base, each passing the records check on its own", () =>
	{
		for (const id of SEEDED)
		{
			gitIn(integ, "switch", "-q", `writer-${id}`);
			const c = check(integ);
			expect(c.status, c.out).toBe(0);
			expect(gitIn(integ, "merge-base", "HEAD", "main")).toBe(base);
			expect(notAppendOnly(base)).toBe("");
		}
		gitIn(integ, "switch", "-q", "main");
	});

	it.each(permutations([0, 1, 2]).map((order) => [order.join("")]))("rebases them in order %s with no conflict, the records check passing after each", (order) =>
	{
		const ids = [...order].map((i) => SEEDED[Number(i)]!);
		gitIn(integ, "switch", "-q", "-C", `order-${order}`, base);
		for (const id of ids)
		{
			// What commit.ts does when another writer pushed first: rebase this writer's commits onto the new tip.
			gitIn(integ, "switch", "-q", "-C", "rebasing", `writer-${id}`);
			const rebase = gitTry(integ, "rebase", `order-${order}`);
			if (rebase.status !== 0)
			{
				// Leave a clean tree so the other orders still report their own result.
				gitTry(integ, "rebase", "--abort");
			}
			expect(rebase.status, `rebasing ${id} onto ${ids.slice(0, ids.indexOf(id)).join(", ") || "the base"}: ${rebase.out}`).toBe(0);
			gitIn(integ, "switch", "-q", `order-${order}`);
			gitIn(integ, "merge", "-q", "--ff-only", "rebasing");
			const c = check(integ);
			expect(c.status, c.out).toBe(0);
		}
		// Every record of all three is there: snapshots done with their lines, fragments parsed by ledger.ts.
		const ledger = readLedger(join(integ, "AUDIT.md"));
		expect(ledger.filter((e) => e.kind === "completed" && ids.includes(e.story ?? "")).map((e) => e.story).sort()).toEqual([...ids].sort());
		expect(ledger.filter((e) => e.kind === "run")).toHaveLength(ids.length);
		const records = readRecords(join(integ, "audit"));
		for (const id of ids)
		{
			const snapshot = records.filter((r) => r.kind === "snapshot" && r.id === id).at(-1)!;
			expect(snapshot.status).toBe("done");
			expect(snapshot.body).toMatch(/^\*\*Baseline:\*\* /m);
			expect(records.some((r) => r.kind === "create" && r.id === created(id))).toBe(true);
			expect(readFileSync(join(integ, BASELINE_NOTE), "utf8")).toContain(`(${id} merge-safety)`);
		}
		// Records were only added: the frozen ledger and every fragment the base held are as they were.
		expect(notAppendOnly(base)).toBe("");
		gitIn(integ, "switch", "-q", "main");
	});

	it("the append-only diff names a fragment a commit modifies", () =>
	{
		gitIn(integ, "switch", "-q", "-C", "modify", "writer-" + SEEDED[0]!);
		const fragment = gitIn(integ, "ls-files", "--", "audit/2000-01-01").split("\n")[0]!;
		writeFileSync(join(integ, fragment), `${readFileSync(join(integ, fragment), "utf8")}\nedited\n`);
		gitIn(integ, "commit", "-q", "-am", "edit a fragment");
		expect(notAppendOnly(base)).toBe(`M\t${fragment}`);
		gitIn(integ, "switch", "-q", "main");
	});

	it("does conflict when two writers edit adjacent baseline rows (why rule 17's rows must not touch)", () =>
	{
		const rows = areaRows(integ);
		gitIn(integ, "switch", "-q", "-C", "adj-a", base);
		editRow(integ, rows[0]!, "(a)");
		gitIn(integ, "commit", "-q", "-am", "a");
		gitIn(integ, "switch", "-q", "-C", "adj-b", base);
		editRow(integ, rows[1]!, "(b)");
		gitIn(integ, "commit", "-q", "-am", "b");
		const rebase = gitTry(integ, "rebase", "adj-a");
		expect(rebase.status).not.toBe(0);
		gitTry(integ, "rebase", "--abort");
		gitIn(integ, "switch", "-q", "main");
	});
});
