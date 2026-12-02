/**
 * S293 AC 1: the resolver's order (BT_BACKLOG_DIR, the main checkout's .backlog, today's docs/v3, none), a folder
 * without AUDIT.md passed over with one warning, a worktree finding the main checkout's .backlog, and the shell form
 * (scripts/lib/backlog-dir.sh) printing what the TypeScript form (backlog-dir.ts) answers, on each branch.
 */

import { spawnSync } from "node:child_process";
import {
	existsSync, mkdirSync, writeFileSync,
} from "node:fs";
import { join } from "node:path";
import {
	afterEach, describe, expect, it,
} from "vitest";
import {
	backlogRemote, cloneBacklog, ledgerPathFor, main, mainCheckout, printPaths, pullBacklog, recordsInGit, recordsRepoOf, resolveBacklog, UsageError,
} from "./backlog-dir.ts";
import {
	commitIn, FROZEN, gitIn, ROOT, separateLayout, tmp, writeIn,
} from "./backlog-layout-fixture.ts";
import { commitBacklog } from "./commit.ts";

let cleanup: string[] = [];
afterEach(() =>
{
	for (const d of cleanup)
	{
		spawnSync("rm", ["-rf", d]);
	}
	cleanup = [];
});

/** A product repository (branch stage) with or without today's docs/v3/AUDIT.md. */
function product(withRecords: boolean): string
{
	const root = tmp("bt-dir-");
	cleanup.push(root);
	const p = join(root, "product");
	mkdirSync(p);
	gitIn(p, "init", "-q", "-b", "stage");
	writeIn(p, "README.md", "product\n");
	if (withRecords)
	{
		writeIn(p, "docs/v3/AUDIT.md", FROZEN);
	}
	commitIn(p, "base");
	return p;
}

/** A backlog folder holding AUDIT.md (a git checkout of its own) or only a README (before the cut). */
function backlogAt(dir: string, withAudit: boolean): string
{
	mkdirSync(dir, {
		recursive: true,
	});
	gitIn(dir, "init", "-q", "-b", "main");
	writeFileSync(join(dir, withAudit ? "AUDIT.md" : "README.md"), withAudit ? FROZEN : "backlog\n");
	commitIn(dir, "records");
	return dir;
}

/** The shell form's answer and warnings, run in `cwd`. */
function shell(cwd: string, env: Record<string, string | undefined> = {}): { out: string;
	err: string }
{
	const clean = {
		...process.env,
		...env,
	};
	for (const k of Object.keys(clean).filter((k) => k.startsWith("BT_BACKLOG_") || k === "BT_AUDIT_LEDGER"))
	{
		if (!(k in env))
		{
			delete clean[k];
		}
	}
	const r = spawnSync("bash", ["-c", `. ${JSON.stringify(join(ROOT, "scripts/lib/backlog-dir.sh"))}; backlog_resolve; backlog_print`], {
		cwd,
		encoding: "utf8",
		env: clean,
	});
	return {
		out: r.stdout.trim(),
		err: r.stderr.trim(),
	};
}

describe("the resolver", () =>
{
	it("S293 AC 1: BT_BACKLOG_DIR holding AUDIT.md comes first", () =>
	{
		const p = product(true);
		const b = backlogAt(join(p, "..", "elsewhere"), true);
		writeIn(p, "../product/.backlog/AUDIT.md", FROZEN);
		const r = resolveBacklog(p, {
			BT_BACKLOG_DIR: b,
		});
		expect(r.layout).toBe("separate");
		expect(r.dir).toBe(b);
		expect(r.ledger).toBe(join(b, "AUDIT.md"));
		expect(r.records).toBe(join(b, "audit"));
		expect(r.frame).toBe(join(b, "frame"));
		expect(r.git).toBe(b);
		expect(r.gitDir).toBe(join(b, ".git"));
		expect(r.mainRef).toBe("origin/main");
		expect(r.runs).toBe(join(b, "runs"));
		expect(r.pending).toBe(join(b, "pending"));
		expect(r.warnings).toEqual([]);
		expect(ledgerPathFor(p, {
			BT_BACKLOG_DIR: b,
		})).toBe(join(b, "AUDIT.md"));
		// An explicit BT_AUDIT_LEDGER (a test's or a copy's) still wins for readers.
		expect(ledgerPathFor(p, {
			BT_BACKLOG_DIR: b,
			BT_AUDIT_LEDGER: "/x/AUDIT.md",
		})).toBe("/x/AUDIT.md");
		expect(recordsInGit(p, {
			BT_BACKLOG_DIR: b,
		})).toEqual({
			git: b,
			ref: "origin/main",
			dir: "audit",
		});
	});

	it("S293 AC 1: the main checkout's .backlog comes next", () =>
	{
		const p = product(true);
		const b = backlogAt(join(p, ".backlog"), true);
		const r = resolveBacklog(p, {});
		expect(r.layout).toBe("separate");
		expect(r.dir).toBe(b);
		expect(r.git).toBe(b);
	});

	it("S293 AC 1: today's docs/v3 comes third", () =>
	{
		const p = product(true);
		const r = resolveBacklog(join(p, "docs"), {});
		expect(r).toMatchObject({
			layout: "inline",
			dir: "docs/v3",
			ledger: "docs/v3/AUDIT.md",
			records: "docs/v3/audit",
			frame: "docs/v3/backlog/frame",
			notes: "docs/v3/backlog",
			git: ".",
			mainRef: "origin/stage",
			index: "docs/v3/audit.jsonl",
			runs: join(p, ".run"),
			pending: join(p, ".pending"),
		});
		expect(ledgerPathFor(p, {})).toBe("docs/v3/AUDIT.md");
		expect(recordsInGit(p, {})).toEqual({
			git: p,
			ref: "origin/stage",
			dir: "docs/v3/audit",
		});
		expect(recordsInGit(p, {
			BT_STAGE_REF: "refs/heads/x",
		}).ref).toBe("refs/heads/x");
	});

	it("S293 AC 1: none when no records are found", () =>
	{
		const p = product(false);
		const r = resolveBacklog(p, {});
		expect(r.layout).toBe("none");
		expect(r.ledger).toBeUndefined();
		expect(r.warnings).toEqual([]);
		expect(() => pullBacklog(p, {})).toThrow(/pnpm backlog:clone/);
	});

	it("S293 AC 1: a BT_BACKLOG_DIR or .backlog without AUDIT.md is passed over with one warning", () =>
	{
		const p = product(true);
		const early = backlogAt(join(p, "..", "early"), false);
		backlogAt(join(p, ".backlog"), false);
		const r = resolveBacklog(p, {
			BT_BACKLOG_DIR: early,
		});
		expect(r.layout).toBe("inline");
		expect(r.warnings).toHaveLength(2);
		expect(r.warnings[0]).toContain(`BT_BACKLOG_DIR (${early}) holds no AUDIT.md`);
		expect(r.warnings[1]).toContain(`the main checkout's .backlog (${join(p, ".backlog")}) holds no AUDIT.md`);
		// The shell form warns once per folder too, and lands on the same layout.
		const s = shell(p, {
			BT_BACKLOG_DIR: early,
		});
		expect(s.err.split("\n")).toEqual(r.warnings);
		expect(s.out).toBe(printPaths(r));
		expect(() => pullBacklog(p, {})).toThrow(/today's layout/);
	});

	it("S293 AC 1: a worktree finds the main checkout's .backlog", () =>
	{
		const p = product(false);
		const b = backlogAt(join(p, ".backlog"), true);
		const wt = join(p, ".claude/worktrees/S1");
		gitIn(p, "worktree", "add", "-q", "--detach", wt, "HEAD");
		const r = resolveBacklog(wt, {});
		expect(r.layout).toBe("separate");
		expect(r.dir).toBe(b);
		expect(shell(wt).out).toBe(printPaths(r));
	});

	it("S293 AC 1: the shell form agrees with the TypeScript form", () =>
	{
		const p = product(true);
		const b = backlogAt(join(p, "..", "b"), true);
		const bare = product(false);
		const cases: [string, Record<string, string>][] = [
			[p, {
				BT_BACKLOG_DIR: b,
			}],
			[p, {}],
			[join(p, "docs/v3"), {}],
			[bare, {}],
		];
		for (const [cwd, env] of cases)
		{
			const ts = resolveBacklog(cwd, env);
			expect(shell(cwd, env).out, `${cwd} ${JSON.stringify(env)}`).toBe(printPaths(ts));
		}
		// And the CLI prints the same lines.
		const cli = spawnSync("node", [join(ROOT, "scripts/backlog-vault/backlog-dir.ts"), "print"], {
			cwd: p,
			encoding: "utf8",
			env: {
				...process.env,
				BT_BACKLOG_DIR: b,
			},
		});
		expect(cli.stdout.trim()).toBe(printPaths(resolveBacklog(p, {
			BT_BACKLOG_DIR: b,
		})));
	});
});

describe("backlog:clone's remote", () =>
{
	it("is the product origin's name with -backlog, or BT_BACKLOG_REMOTE", () =>
	{
		const p = product(true);
		gitIn(p, "remote", "add", "origin", "https://github.com/o/baseball-theater.git");
		expect(backlogRemote(p, {})).toBe("https://github.com/o/baseball-theater-backlog.git");
		gitIn(p, "remote", "set-url", "origin", "https://github.com/o/baseball-theater");
		expect(backlogRemote(p, {})).toBe("https://github.com/o/baseball-theater-backlog");
		expect(backlogRemote(p, {
			BT_BACKLOG_REMOTE: "/x.git",
		})).toBe("/x.git");
		expect(() => backlogRemote(product(true), {})).toThrow(/no origin remote/);
	});

	it("clones once AUDIT.md is on main, and refuses a checkout that already exists", () =>
	{
		const p = product(false);
		const src = backlogAt(join(p, "..", "src"), true);
		expect(cloneBacklog(p, {
			BT_BACKLOG_REMOTE: src,
		})).toContain(join(p, ".backlog"));
		expect(resolveBacklog(p, {}).layout).toBe("separate");
		expect(() => cloneBacklog(p, {
			BT_BACKLOG_REMOTE: src,
		})).toThrow(/already exists/);
	});
});

describe("the CLI, in process", () =>
{
	it("prints the paths and their warnings, an anchor, and refuses an unknown command", () =>
	{
		const p = product(true);
		const b = backlogAt(join(p, "..", "b"), true);
		writeIn(b, "migration/anchors.tsv", "# fragment\tproduct commit\n\naudit/x.md\tabc1234\n");
		const env = {
			BT_BACKLOG_DIR: b,
		};
		expect(main(["print"], p, env)).toBe(printPaths(resolveBacklog(p, env)));
		expect(main(["anchor", "audit/x.md"], p, env)).toBe("abc1234");
		expect(main(["anchor", "audit/missing.md"], p, env)).toBe("");
		expect(main(["anchor", "audit/x.md"], p, {})).toBe("");
		const warnings: string[] = [];
		main(["print"], p, {
			BT_BACKLOG_DIR: join(p, "..", "nothing-here"),
		}, (w) => warnings.push(w));
		expect(warnings).toHaveLength(1);
		expect(() => main(["pull"], p, {})).toThrow(/today's layout/);
		expect(() => main(["nope"], p, {})).toThrow(UsageError);
	});

	it("names the records' repository a ledger sits in", () =>
	{
		const p = product(true);
		const b = backlogAt(join(p, "..", "b"), true);
		expect(recordsRepoOf(join(p, "docs/v3/AUDIT.md"), p)).toEqual({
			git: p,
			separate: false,
		});
		expect(recordsRepoOf(join(b, "AUDIT.md"), p)).toEqual({
			git: b,
			separate: true,
		});
		expect(recordsRepoOf("/no/such/dir/AUDIT.md", p)).toEqual({
			git: p,
			separate: false,
		});
	});
});

describe("backlog:clone and backlog:pull, end to end", () =>
{
	it("a clone that git refuses leaves nothing behind; a pull rebases the checkout and rebuilds the index", () =>
	{
		const p = product(false);
		expect(() => cloneBacklog(p, {
			BT_BACKLOG_REMOTE: join(p, "..", "no-such.git"),
		})).toThrow(/git clone .* failed/);
		expect(existsSync(join(p, ".backlog"))).toBe(false);
		const l = separateLayout();
		try
		{
			const other = join(l.product, "../other");
			gitIn(l.product, "clone", "-q", l.remote!, other);
			writeIn(other, "frame/02 Stories.md", "## Stories\n\nThem.\n");
			commitIn(other, "another writer");
			gitIn(other, "push", "-q", "origin", "main");
			expect(pullBacklog(l.product, l.env)).toContain("pulled");
			expect(existsSync(join(l.backlog!, "frame/02 Stories.md"))).toBe(true);
			expect(existsSync(join(l.backlog!, "audit.jsonl"))).toBe(true);
		}
		finally
		{
			l.cleanup();
		}
	});
});

describe("outside any git checkout, and the defaults", () =>
{
	it("a folder outside git is its own main checkout and has no records; the reader's ledger falls back to today's path", () =>
	{
		const bare = tmp("bt-nogit-");
		cleanup.push(bare);
		expect(mainCheckout(bare)).toBe(bare);
		expect(resolveBacklog(bare, {}).layout).toBe("none");
		expect(ledgerPathFor(bare, {})).toBe("docs/v3/AUDIT.md");
		expect(recordsRepoOf(join(bare, "AUDIT.md"), bare)).toEqual({
			git: bare,
			separate: false,
		});
		// commit.ts with no options reads this checkout, whose records are in today's layout (or none): it refuses.
		expect(() => commitBacklog({
			paths: [],
		})).toThrow(/committed with the code/);
	});

	it("the CLI's clone", () =>
	{
		const p = product(false);
		const src = backlogAt(join(p, "..", "src"), true);
		expect(main(["clone"], p, {
			BT_BACKLOG_REMOTE: src,
		})).toContain("cloned");
	});
});
