/**
 * Law L20 (S294 AC 7): no backlog record lies in the product tree. The records (the text records and ledger
 * fragments under docs/v3/audit/, the frozen docs/v3/AUDIT.md and docs/v3/VAULT-MIGRATION-AUDIT.md, and frame notes
 * 01–06) moved to the private backlog repository, jakelauer/baseball-theater-backlog (owner, 2026-12-02: "I think we
 * should do the 2 repos thing. The backlog repo could be just direct commits."; asked whether the records committed so
 * far may stay in the public product repository's history: "Yes, private from now on (Recommended)"). Asked whether
 * L8, L9 and L13 may move to the backlog repository's CI, L13 be reworded, and a new law forbid records in the
 * product tree, the owner chose "Approve all three (Recommended)". This is that new law: a record written here by a
 * tool that still resolved today's layout, or copied in by hand, would be published in the public repository again.
 *
 * Frame note 00 keeps its rules at its path in the product tree (only its review log moved), so only notes 01–06 are
 * records. docs/v3/audit.jsonl and docs/v3/INDEX.md are built, git-ignored files, not records, and are not matched.
 */
import { spawnSync } from "node:child_process";
import {
	existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
	afterEach, describe, expect, it,
} from "vitest";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../..");

/** Whether a product-relative path (forward slashes) is a backlog record's: the paths S294 moved out. */
export function isRecordPath(path: string): boolean
{
	return /^docs\/v3\/audit\//.test(path)
		|| path === "docs/v3/AUDIT.md"
		|| path === "docs/v3/VAULT-MIGRATION-AUDIT.md"
		|| /^docs\/v3\/backlog\/frame\/0[1-6]/.test(path);
}

/** Every file under `dir` (absolute), as paths relative to `root`; nothing when `dir` is missing. */
function filesUnder(root: string, dir: string): string[]
{
	if (!existsSync(join(root, dir)))
	{
		return [];
	}
	return readdirSync(join(root, dir), {
		recursive: true,
		withFileTypes: true,
	}).filter((e) => !e.isDirectory()).map((e) => join(e.parentPath, e.name).slice(root.length + 1).split("\\").join("/"));
}

/**
 * The record paths in the product tree at `root`, sorted and once each. Two places are read, so a record is caught
 * however it got there:
 *
 * - git's index (`git ls-files`), which is what the next commit holds: a tracked record, or one staged for adding.
 *   The index, not HEAD, so a commit that deletes the records passes before it is made (its deletions are staged)
 *   and a committed record not deleted since is still in the index. Outside git this part finds nothing.
 * - the working tree on disk: an untracked record (written by a tool, never added) and an ignored one alike, which
 *   the index can't see. Only the record folders are walked, never the whole tree.
 */
export function recordPathsIn(root: string): string[]
{
	const indexed = spawnSync("git", ["-c", "core.quotePath=false", "ls-files", "-z", "--", "docs/v3"], {
		cwd: root,
		encoding: "utf8",
		maxBuffer: 64 * 1024 * 1024,
	});
	const tracked = indexed.status === 0 ? indexed.stdout.split("\0").filter((p) => p !== "") : [];
	const frame = "docs/v3/backlog/frame";
	const onDisk = [
		...filesUnder(root, "docs/v3/audit"),
		...["docs/v3/AUDIT.md", "docs/v3/VAULT-MIGRATION-AUDIT.md"].filter((p) => existsSync(join(root, p))),
		...(existsSync(join(root, frame)) ? readdirSync(join(root, frame)).map((n) => `${frame}/${n}`) : []),
	];
	return [...new Set([...tracked, ...onDisk].filter(isRecordPath))].sort();
}

const temps: string[] = [];
afterEach(() =>
{
	for (const dir of temps.splice(0)) rmSync(dir, {
		recursive: true,
		force: true,
	});
});

/** A temporary product tree: a git repository holding frame note 00 (the rules, which stay) and the built index. */
function fixtureTree(): string
{
	const dir = mkdtempSync(join(tmpdir(), "records-out-"));
	temps.push(dir);
	spawnSync("git", ["init", "-q"], {
		cwd: dir,
	});
	const write = (path: string) =>
	{
		mkdirSync(dirname(join(dir, path)), {
			recursive: true,
		});
		writeFileSync(join(dir, path), "x\n");
	};
	write("docs/v3/backlog/frame/00 Baseball Theater v3 — Checkable backlog.md");
	write("docs/v3/audit.jsonl");
	write("docs/v3/LAWS.md");
	return dir;
}

describe("law L20: the backlog's records stay out of the product tree (S294 AC 7)", () =>
{
	it("L20: no record path in the product tree (the git index and the working tree)", () =>
	{
		expect(recordPathsIn(ROOT)).toEqual([]);
	});

	it("L20: a fixture tree holding a record fails, untracked or staged, and a frame note 01 too", () =>
	{
		const tree = fixtureTree();
		// Frame note 00, the built audit.jsonl and the other docs are not records.
		expect(recordPathsIn(tree)).toEqual([]);
		const fragment = "docs/v3/audit/2026-01-01/x-S1-completed.md";
		mkdirSync(join(tree, "docs/v3/audit/2026-01-01"), {
			recursive: true,
		});
		writeFileSync(join(tree, fragment), "## 2026-01-01 — S1 completed\n");
		// Untracked: found on disk.
		expect(recordPathsIn(tree)).toEqual([fragment]);
		// Staged, then gone from disk: found in the index.
		spawnSync("git", ["add", "--", fragment], {
			cwd: tree,
		});
		rmSync(join(tree, fragment));
		expect(recordPathsIn(tree)).toEqual([fragment]);
		const note = "docs/v3/backlog/frame/01 Current baseline.md";
		writeFileSync(join(tree, note), "## Current baseline\n");
		writeFileSync(join(tree, "docs/v3/AUDIT.md"), "# Ledger\n");
		writeFileSync(join(tree, "docs/v3/VAULT-MIGRATION-AUDIT.md"), "# Migration\n");
		expect(recordPathsIn(tree)).toEqual([fragment, "docs/v3/AUDIT.md", "docs/v3/VAULT-MIGRATION-AUDIT.md", note].sort());
	});

	it("L20: the check matches only the moved paths", () =>
	{
		expect(["docs/v3/audit/x.md", "docs/v3/AUDIT.md", "docs/v3/VAULT-MIGRATION-AUDIT.md", "docs/v3/backlog/frame/06 Baseline history.md"].every(isRecordPath)).toBe(true);
		expect(["docs/v3/audit.jsonl", "docs/v3/INDEX.md", "docs/v3/backlog/frame/00 Baseball Theater v3 — Checkable backlog.md", "docs/v3/backlog/frame/07 x.md",
			"scripts/laws/fixtures/audit/x.md"].some(isRecordPath)).toBe(false);
	});
});
