/**
 * The finishing gate's stamp and the commit hook's skip (scripts/backlog-vault/verify-stamp.ts, S222). Each test builds a
 * temporary repository; the verify.sh and hook cases copy the real scripts into it, with a fake `pnpm` on
 * PATH standing in for Turborepo, so they prove the wiring, not just the functions.
 */
import { execFileSync, spawnSync } from "node:child_process";
import {
	chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, symlinkSync, unlinkSync, writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import {
	afterEach, describe, expect, it,
} from "vitest";
import {
	beginGate, compareToStamp, endGate, itemOfBranch, manifestHash, readStamp, stampPath, stampSkip, STAMP_FILE, treeManifest,
} from "./verify-stamp.ts";

const VAULT = import.meta.dirname;
const SCRIPTS = join(VAULT, "..");
const temps: string[] = [];

afterEach(() =>
{
	for (const t of temps.splice(0)) rmSync(t, {
		recursive: true,
		force: true,
	});
});

/** The environment for a child git or script: none of a hook's git variables, nor a CI run's verify switches. */
function cleanEnv(extra: Record<string, string> = {}): NodeJS.ProcessEnv
{
	const env: NodeJS.ProcessEnv = {
		...process.env,
		...extra,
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

/** A repository on `branch` with a tracked file, a tracked fragment of S9, and an ignored file. */
function repo(branch = "story/S9"): string
{
	const root = realpathSync(mkdtempSync(join(tmpdir(), "bt-stamp-")));
	temps.push(root);
	git(root, "init", "-q", "-b", branch);
	git(root, "config", "user.email", "t@example.com");
	git(root, "config", "user.name", "t");
	git(root, "config", "commit.gpgsign", "false");
	write(root, ".gitignore", "ignored.txt\n");
	write(root, "a.txt", "one\n");
	write(root, "docs/v3/audit/2026-11-28/20261128-100000-S9-snapshot.md", "snapshot\n");
	git(root, "add", "-A");
	git(root, "commit", "-q", "-m", "base");
	write(root, "ignored.txt", "never in the manifest\n");
	return root;
}

/** Stamps `root` as a passing `--all` gate would. */
function stamp(root: string): void
{
	const start = join(root, "..", `${root.split("/").pop()}.start`);
	temps.push(start);
	beginGate(root, start);
	endGate(root, start, "all", 0);
}

describe("S222 AC 1: the finishing gate's stamp", () =>
{
	it("S222 AC 1: a passing full run writes the stamp (manifest of path, mode and content hash, one hash over it, the mode, the time)", () =>
	{
		const root = repo();
		write(root, "untracked.txt", "new\n");
		const start = join(root, ".git", "start.json");
		beginGate(root, start);
		expect(endGate(root, start, "full", 0, new Date("2026-11-28T12:00:00Z"))).toMatch(/^stamped [0-9a-f]{12} \(full\)$/);
		const s = readStamp(root);
		expect(s).toBeDefined();
		expect(s?.mode).toBe("full");
		expect(s?.time).toBe("2026-11-28T12:00:00.000Z");
		expect(s?.hash).toBe(manifestHash(s?.manifest ?? []));
		expect(s?.manifest.map((e) => e.path)).toEqual([".gitignore", "a.txt", "docs/v3/audit/2026-11-28/20261128-100000-S9-snapshot.md", "untracked.txt"]);
		expect(s?.manifest.find((e) => e.path === "a.txt")).toEqual({
			path: "a.txt",
			mode: "100644",
			hash: "2c8b08da5ce60398e1f19af0e5dccc744df274b826abe585eaba68c525434806",
		});
	});

	it("S222 AC 1: an edit, an added file and a deleted file each change the manifest (and a mode change; ignored files never count)", () =>
	{
		const root = repo();
		const base = manifestHash(treeManifest(root));
		write(root, "ignored.txt", "changed, but ignored\n");
		expect(manifestHash(treeManifest(root))).toBe(base);
		git(root, "add", "-A");
		expect(manifestHash(treeManifest(root)), "staging changes nothing").toBe(base);

		write(root, "a.txt", "one!\n");
		expect(manifestHash(treeManifest(root))).not.toBe(base);
		write(root, "a.txt", "one\n");
		expect(manifestHash(treeManifest(root))).toBe(base);

		write(root, "b.txt", "added\n");
		expect(manifestHash(treeManifest(root))).not.toBe(base);
		unlinkSync(join(root, "b.txt"));

		unlinkSync(join(root, "a.txt"));
		const deleted = manifestHash(treeManifest(root));
		expect(deleted).not.toBe(base);
		git(root, "rm", "-q", "a.txt");
		expect(manifestHash(treeManifest(root)), "deleted on disk and git rm read the same").toBe(deleted);
		git(root, "checkout", "-q", "HEAD", "--", "a.txt");
		expect(manifestHash(treeManifest(root))).toBe(base);

		chmodSync(join(root, "a.txt"), 0o755);
		expect(treeManifest(root).find((e) => e.path === "a.txt")?.mode).toBe("100755");
		expect(manifestHash(treeManifest(root))).not.toBe(base);
	});

	it("S222 AC 1: a file changed between the gate's start and end leaves no stamp", () =>
	{
		const root = repo();
		stamp(root);
		expect(readStamp(root)).toBeDefined();
		const start = join(root, ".git", "start.json");
		beginGate(root, start);
		expect(readStamp(root), "a gate starting clears the old stamp").toBeUndefined();
		write(root, "a.txt", "edited mid-run\n");
		expect(endGate(root, start, "all", 0)).toBe("no stamp: a file changed while the run ran");
		expect(existsSync(stampPath(root))).toBe(false);
	});

	it("S222 AC 1: the stamp lives in the worktree's own git directory, never in the tree or another worktree", () =>
	{
		const root = repo();
		const wt = `${root}-wt`;
		temps.push(wt);
		git(root, "worktree", "add", "-q", "-b", "story/S10", wt);
		stamp(wt);
		expect(stampPath(wt)).toBe(join(root, ".git", "worktrees", wt.split("/").pop() ?? "", STAMP_FILE));
		expect(readStamp(wt)).toBeDefined();
		expect(readStamp(root), "the main checkout has none").toBeUndefined();
		expect(git(wt, "status", "--porcelain"), "the stamp is not a file of the tree").toBe("");
		stamp(root);
		expect(stampPath(root)).toBe(join(root, ".git", STAMP_FILE));
		expect(readStamp(wt), "the main checkout's stamp leaves the worktree's alone").toBeDefined();
	});

	it("S222 AC 1: a narrowed run never writes or removes a stamp", () =>
	{
		const root = verifyRepo();
		expect(runVerify(root, [], {
			FAKE_STATUS: "0",
		}).status).toBe(0);
		expect(existsSync(stampPath(root)), "a passing narrowed run writes none").toBe(false);
		expect(runVerify(root, ["--all"]).status).toBe(0);
		const before = readFileSync(stampPath(root), "utf8");
		const narrowed: Record<string, string>[] = [{
			FAKE_STATUS: "1",
		}, {
			FAKE_STATUS: "0",
		}, {
			FAKE_STATUS: "1",
			FAKE_PLAN_MODE: "all",
		}];
		for (const env of narrowed)
		{
			runVerify(root, [], env);
			expect(readFileSync(stampPath(root), "utf8"), `narrowed run ${JSON.stringify(env)}`).toBe(before);
		}
	});

	it("S222 AC 1: a failed full run writes none and removes the old stamp", () =>
	{
		const root = verifyRepo();
		expect(runVerify(root, ["--all"]).status).toBe(0);
		expect(existsSync(stampPath(root))).toBe(true);
		const failed = runVerify(root, ["--all"], {
			FAKE_STATUS: "3",
		});
		expect(failed.status).toBe(3);
		expect(failed.stdout).toContain("no stamp: the run failed");
		expect(existsSync(stampPath(root))).toBe(false);

		expect(runVerify(root, ["--all"]).status).toBe(0);
		const planFailed = runVerify(root, ["--all"], {
			FAKE_PLAN_FAIL: "1",
		});
		expect(planFailed.status, "a plan that fails is a failed full run").toBe(2);
		expect(planFailed.stdout).toContain("no stamp: the run failed");
		expect(existsSync(stampPath(root))).toBe(false);

		expect(runVerify(root, ["--full"]).status).toBe(0);
		expect(readStamp(root)?.mode).toBe("full");
		expect(runVerify(root, [], {
			BT_VERIFY_FULL: "1",
			FAKE_STATUS: "1",
		}).status).toBe(1);
		expect(existsSync(stampPath(root))).toBe(false);
	});

	it("S222 AC 1: verify.sh stamps after a passing --all, --full and BT_VERIFY_FULL=1 run, and not when a file changes while turbo runs", () =>
	{
		const root = verifyRepo();
		const all = runVerify(root, ["--all"]);
		expect(all.stdout).toMatch(/pnpm verify: stamped [0-9a-f]{12} \(all\)/);
		expect(readStamp(root)?.mode).toBe("all");
		expect(readStamp(root)?.hash).toBe(manifestHash(treeManifest(root)));
		expect(runVerify(root, [], {
			BT_VERIFY_FULL: "1",
		}).stdout).toMatch(/stamped [0-9a-f]{12} \(full\)/);
		const touched = runVerify(root, ["--all"], {
			FAKE_TOUCH: join(root, "a.txt"),
		});
		expect(touched.status).toBe(0);
		expect(touched.stdout).toContain("no stamp: a file changed while the run ran");
		expect(existsSync(stampPath(root))).toBe(false);
		const touchedFull = runVerify(root, ["--full"], {
			FAKE_TOUCH: join(root, "a.txt"),
		});
		expect(touchedFull.stdout).toContain("no stamp: a file changed while the run ran");
		expect(existsSync(stampPath(root)), "a --full run with a file changed under it writes none").toBe(false);
		expect(runVerify(root, [], {
			BT_VERIFY_ONLY: "@t/x",
		}).status).toBe(0);
		expect(existsSync(stampPath(root)), "a one-unit run writes none").toBe(false);
	});
});

describe("S222 AC 2: the commit hook skips only on the stamped tree", () =>
{
	it("S222 AC 2: the same tree skips, staged or not", () =>
	{
		const root = repo();
		write(root, "b.txt", "b\n");
		stamp(root);
		const r = stampSkip(root);
		expect(r.skip).toBe(true);
		git(root, "add", "-A");
		const staged = stampSkip(root);
		expect(staged.skip).toBe(true);
		expect(staged.skip && staged.line).toMatch(/^pre-commit tests: skipped, the working tree matches the passing finishing gate's stamp [0-9a-f]{12} \(pnpm verify --all, /);
	});

	it("S222 AC 2: one changed byte in a tracked file runs", () =>
	{
		const root = repo();
		stamp(root);
		write(root, "a.txt", "onf\n");
		expect(stampSkip(root)).toEqual({
			skip: false,
			reason: "a.txt changed",
		});
	});

	it("S222 AC 2: an added untracked file runs", () =>
	{
		const root = repo();
		stamp(root);
		write(root, "c.txt", "c\n");
		expect(stampSkip(root)).toEqual({
			skip: false,
			reason: "c.txt was added",
		});
	});

	it("S222 AC 2: a deleted file runs", () =>
	{
		const root = repo();
		stamp(root);
		git(root, "rm", "-q", "a.txt");
		expect(stampSkip(root)).toEqual({
			skip: false,
			reason: "a.txt was deleted",
		});
	});

	it("S222 AC 2: only the item's own added ledger fragment skips (not another item's, not its changelog fragment, not on another branch)", () =>
	{
		const root = repo();
		stamp(root);
		const own = "docs/v3/audit/2026-11-28/20261128-120000-S9-completed.md";
		write(root, own, "completed\n");
		const r = stampSkip(root);
		expect(r.skip).toBe(true);
		expect(r.skip && r.line).toContain("plus 1 own completion fragment(s) added after it");

		write(root, "docs/v3/audit/2026-11-28/20261128-120000-S10-completed.md", "another item's\n");
		expect(stampSkip(root)).toEqual({
			skip: false,
			reason: "docs/v3/audit/2026-11-28/20261128-120000-S10-completed.md was added",
		});
		unlinkSync(join(root, "docs/v3/audit/2026-11-28/20261128-120000-S10-completed.md"));
		write(root, "changelog.d/S9.md", "an own record, but not a ledger fragment\n");
		expect(stampSkip(root).skip).toBe(false);
		unlinkSync(join(root, "changelog.d/S9.md"));
		expect(stampSkip(root).skip).toBe(true);

		git(root, "checkout", "-q", "-b", "main");
		expect(stampSkip(root), "on a branch named for no item nothing is allowed").toEqual({
			skip: false,
			reason: `${own} was added`,
		});
		const bug = repo("bug/B42");
		stamp(bug);
		write(bug, "docs/v3/audit/2026-11-28/20261128-120000-B42-completed.md", "a bug's own\n");
		expect(stampSkip(bug).skip).toBe(true);
		expect(itemOfBranch("story/S9")).toBe("S9");
		expect(itemOfBranch("bug/B42")).toBe("B42");
		expect(itemOfBranch("story/B42")).toBeUndefined();
		expect(itemOfBranch("story/S9-wip")).toBeUndefined();
	});

	it("S222 AC 2: an own text record or other ledger kind added after the gate runs", () =>
	{
		// audit.sh story writes only the completion fragment after its gate; an edit or create record added
		// later was never seen by the gate's backlog:check or text-record chain tests, so it runs them.
		const root = repo();
		stamp(root);
		for (const kind of ["edit", "create", "snapshot", "design"])
		{
			const path = `docs/v3/audit/2026-11-28/20261128-130000-S9-${kind}.md`;
			write(root, path, `${kind}\n`);
			expect(stampSkip(root), kind).toEqual({
				skip: false,
				reason: `${path} was added`,
			});
			unlinkSync(join(root, path));
		}
		expect(stampSkip(root).skip).toBe(true);
	});

	it("S222 AC 2: a changed own fragment runs", () =>
	{
		const root = repo();
		stamp(root);
		write(root, "docs/v3/audit/2026-11-28/20261128-100000-S9-snapshot.md", "snapshot, changed\n");
		expect(stampSkip(root)).toEqual({
			skip: false,
			reason: "docs/v3/audit/2026-11-28/20261128-100000-S9-snapshot.md changed",
		});
	});

	it("S222 AC 2: no stamp runs, nor a stamp that doesn't hold together", () =>
	{
		const root = repo();
		expect(stampSkip(root)).toEqual({
			skip: false,
			reason: "no finishing-gate stamp",
		});
		stamp(root);
		const s = JSON.parse(readFileSync(stampPath(root), "utf8")) as { hash: string };
		writeFileSync(stampPath(root), JSON.stringify({
			...s,
			hash: "0".repeat(64),
		}));
		expect(stampSkip(root).skip).toBe(false);
		writeFileSync(stampPath(root), "not json");
		expect(stampSkip(root).skip).toBe(false);
		stamp(root);
		writeFileSync(stampPath(root), JSON.stringify({
			...(JSON.parse(readFileSync(stampPath(root), "utf8")) as object),
			mode: "partial",
		}));
		expect(readStamp(root), "a mode that is neither all nor full is no stamp").toBeUndefined();
		expect(stampSkip(root).skip).toBe(false);
	});

	it("S222 AC 2: a --full stamp names --full in the skip line", () =>
	{
		const root = repo();
		const start = join(root, "..", `${root.split("/").pop()}.start`);
		temps.push(start);
		beginGate(root, start);
		endGate(root, start, "full", 0);
		const r = stampSkip(root);
		expect(r.skip && r.line).toContain("(pnpm verify --full, ");
	});

	it("S222 AC 2: a narrowed run writes no stamp, so it runs", () =>
	{
		const root = verifyRepo();
		expect(runVerify(root, []).status).toBe(0);
		expect(stampSkip(root)).toEqual({
			skip: false,
			reason: "no finishing-gate stamp",
		});
	});

	it("S222 AC 2: the hook (scripts/pre-commit-tests.ts under git commit) skips on the stamped tree and runs its tests otherwise", () =>
	{
		const root = verifyRepo();
		for (const dir of ["packages/domain", "packages/mlb-api", "packages/ports", "functions", "web"]) write(root, `${dir}/package.json`, JSON.stringify({
			name: `@t/${dir.replace("/", "-")}`,
		}));
		// The hook as .husky/pre-commit runs it: the entry in scripts/ and the hook it calls in the backlog
		// tool's unit (S225), which reads turbo.json and the tooling units' manifests to pick its suites.
		copyFileSync(join(SCRIPTS, "pre-commit-tests.ts"), join(root, "scripts", "pre-commit-tests.ts"));
		copyFileSync(join(VAULT, "pre-commit-tests.ts"), join(root, "scripts", "backlog-vault", "pre-commit-tests.ts"));
		write(root, "turbo.json", "{\"tasks\": {}}\n");
		// Since S226 the hook reads the units from the workspace list (test-selection.ts, verify-plan.ts readUnits).
		write(root, "pnpm-workspace.yaml", "packages:\n    - \"packages/*\"\n    - \"functions\"\n    - \"web\"\n    - \"scripts/backlog-vault\"\n    - \"scripts/laws\"\n    - \"tools\"\n");
		write(root, "scripts/laws/package.json", "{\"name\": \"@t/laws\"}\n");
		write(root, "tools/package.json", "{\"name\": \"@t/tools\"}\n");
		write(root, ".hooks/pre-commit", "#!/bin/sh\nexec node scripts/pre-commit-tests.ts\n");
		chmodSync(join(root, ".hooks/pre-commit"), 0o755);
		git(root, "config", "core.hooksPath", ".hooks");
		write(root, "note.txt", "a change\n");
		expect(runVerify(root, ["--all"]).status).toBe(0);
		write(root, "docs/v3/audit/2026-11-28/20261128-120000-S9-completed.md", "completed\n");
		git(root, "add", "-A");
		const skipped = spawnSync("git", ["commit", "-q", "-m", "finished"], {
			cwd: root,
			encoding: "utf8",
			env: cleanEnv(),
		});
		// git sends a hook's output to stderr.
		expect(skipped.status, skipped.stderr).toBe(0);
		expect(skipped.stderr).toMatch(/^pre-commit tests: skipped, the working tree matches the passing finishing gate's stamp /m);

		write(root, "note.txt", "a later change\n");
		git(root, "add", "-A");
		const ran = spawnSync("git", ["commit", "-q", "-m", "later"], {
			cwd: root,
			encoding: "utf8",
			env: cleanEnv(),
		});
		expect(ran.status, ran.stderr).toBe(0);
		expect(ran.stderr).not.toContain("skipped");
		expect(ran.stderr).toContain("pre-commit tests: no staged file reaches a test");

		write(root, "note.txt", "one more\n");
		git(root, "add", "-A");
		const off = spawnSync("git", ["commit", "-q", "-m", "off"], {
			cwd: root,
			encoding: "utf8",
			env: cleanEnv({
				BT_SKIP_PRECOMMIT_TESTS: "1",
			}),
		});
		expect(off.stderr).toContain("pre-commit tests: skipped (BT_SKIP_PRECOMMIT_TESTS=1)");
	});
});

describe("endGate", () =>
{
	it("removes a stamp already there when the run failed, without beginGate", () =>
	{
		const root = repo();
		stamp(root);
		expect(existsSync(stampPath(root))).toBe(true);
		expect(endGate(root, join(root, "..", "no-such-start"), "all", 1)).toBe("no stamp: the run failed");
		expect(existsSync(stampPath(root))).toBe(false);
	});

	it("writes none when the start manifest is missing", () =>
	{
		const root = repo();
		expect(endGate(root, join(root, "..", "no-such-start"), "all", 0)).toBe("no stamp: the start manifest is missing");
		expect(existsSync(stampPath(root))).toBe(false);
	});
});

describe("compareToStamp", () =>
{
	it("reports the first difference against the stamp", () =>
	{
		const entry = {
			path: "x",
			mode: "100644",
			hash: "h",
		};
		const s = {
			hash: manifestHash([entry]),
			mode: "all" as const,
			time: "t",
			manifest: [entry],
		};
		expect(compareToStamp(s, [{
			...entry,
			mode: "100755",
		}], "S1")).toEqual({
			match: false,
			reason: "x changed",
		});
		expect(compareToStamp(s, [entry], undefined)).toEqual({
			match: true,
			allowed: [],
		});
	});
});

/**
 * A repository holding copies of scripts/verify.sh and scripts/backlog-vault/verify-stamp.ts, the rest of
 * the backlog tool linked in file by file (isOwnRecord and what it imports), a stub verify-plan.ts and a
 * fake `pnpm` that stands in for Turborepo: it exits FAKE_STATUS and, given FAKE_TOUCH, appends to that
 * file first (a file changed while the gate runs). The stamp is a copy, not a link, because a linked
 * module's import.meta resolves to the real file; the stub re-exports the real planner's functions, which
 * the commit hook imports, and answers verify.sh's CLI call itself.
 */
function verifyRepo(): string
{
	const root = repo();
	mkdirSync(join(root, "scripts", "backlog-vault"), {
		recursive: true,
	});
	copyFileSync(join(SCRIPTS, "verify.sh"), join(root, "scripts", "verify.sh"));
	copyFileSync(join(VAULT, "verify-stamp.ts"), join(root, "scripts", "backlog-vault", "verify-stamp.ts"));
	for (const f of readdirSync(VAULT)) if (!["verify-stamp.ts", "verify-plan.ts", "pre-commit-tests.ts"].includes(f)) symlinkSync(join(VAULT, f), join(root, "scripts", "backlog-vault", f));
	write(root, "scripts/backlog-vault/verify-plan.ts", [
		`export * from ${JSON.stringify(pathToFileURL(join(VAULT, "verify-plan.ts")).href)};`,
		"if (process.argv[1]?.endsWith(\"verify-plan.ts\"))",
		"{",
		"if (process.env.FAKE_PLAN_FAIL) process.exit(1);",
		"const all = process.argv.includes(\"--all\");",
		"console.log(all ? \"mode all\" : `mode ${process.env.FAKE_PLAN_MODE ?? \"narrow\"}`);",
		"console.log(\"filters --filter=//\");",
		"console.log(\"orphan 0\");",
		"console.log(\"changed 1\");",
		"}",
	].join("\n"));
	write(root, ".bin/pnpm", "#!/bin/sh\n[ -n \"$FAKE_TOUCH\" ] && echo changed >>\"$FAKE_TOUCH\"\nexit \"${FAKE_STATUS:-0}\"\n");
	chmodSync(join(root, ".bin/pnpm"), 0o755);
	write(root, ".gitignore", "ignored.txt\n.bin/\n");
	git(root, "add", "-A");
	git(root, "commit", "-q", "-m", "scripts");
	return root;
}

function runVerify(root: string, args: string[], env: Record<string, string> = {}): { status: number | null;
	stdout: string }
{
	const r = spawnSync("bash", ["scripts/verify.sh", ...args], {
		cwd: root,
		encoding: "utf8",
		env: cleanEnv({
			PATH: `${join(root, ".bin")}:${process.env.PATH ?? ""}`,
			...env,
		}),
	});
	return {
		status: r.status,
		stdout: `${r.stdout}${r.stderr}`,
	};
}
