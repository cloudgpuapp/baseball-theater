/**
 * S293 AC 1: the resolver's order (BT_BACKLOG_DIR, the main checkout's .backlog, today's docs/v3, none), a folder
 * without AUDIT.md passed over with one warning, a worktree finding the main checkout's .backlog, and the shell form
 * (scripts/lib/backlog-dir.sh) printing what the TypeScript form (backlog-dir.ts) answers, on each branch.
 */

import { spawnSync } from "node:child_process";
import {
	existsSync, mkdirSync, realpathSync, symlinkSync, writeFileSync,
} from "node:fs";
import { join } from "node:path";
import {
	afterEach, describe, expect, it,
} from "vitest";
import {
	backlogRemote, cloneBacklog, ledgerPathFor, main, mainCheckout, normalizeRemote, printPaths, pullBacklog, realLedgerPath, recordsInGit, recordsRepoOf, resolveBacklog,
	resolveForLedger, sameRepository, UsageError,
} from "./backlog-dir.ts";
import {
	commitIn, FROZEN, gitIn, ROOT, separateLayout, tmp, writeIn,
} from "./backlog-layout-fixture.ts";
import { commitBacklog } from "./commit.ts";
import { auditLedgerPath } from "./search.ts";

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
		// Run state isn't a record: with no backlog checkout it stays the container's own (S295).
		expect(r.runs).toBe(join(p, ".run"));
		expect(r.pending).toBe(join(p, ".pending"));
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
		// An early .backlog is pulled (K5); this one has no origin, so git's pull fails, naming it.
		expect(() => pullBacklog(p, {})).toThrow(/git -C .*\.backlog pull --rebase --quiet failed/);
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

/** `bash -c` with scripts/lib/backlog-dir.sh sourced, in `cwd`, with no backlog variable but those in `env`. */
function sh(cwd: string, script: string, env: Record<string, string | undefined> = {}, flags = "-c"): { out: string;
	err: string;
	status: number | null }
{
	const clean: Record<string, string | undefined> = {
		...process.env,
		...env,
	};
	for (const k of Object.keys(clean).filter((k) => (k.startsWith("BT_BACKLOG_") || k === "BT_AUDIT_LEDGER") && !(k in env)))
	{
		delete clean[k];
	}
	const r = spawnSync("bash", [flags, `. ${JSON.stringify(join(ROOT, "scripts/lib/backlog-dir.sh"))}; ${script}`], {
		cwd,
		encoding: "utf8",
		env: clean,
	});
	return {
		out: r.stdout.trim(),
		err: r.stderr.trim(),
		status: r.status,
	};
}

describe("the resolver's edges (S293 fix round)", () =>
{
	it("S293 AC 1: a folder inside the product repository is passed over", () =>
	{
		const p = product(true);
		// BT_BACKLOG_DIR naming the product's own docs/v3: today's layout, with one warning.
		const r = resolveBacklog(p, {
			BT_BACKLOG_DIR: "docs/v3",
		});
		expect(r.layout).toBe("inline");
		expect(r.git).toBe(".");
		expect(r.warnings).toEqual([`backlog: BT_BACKLOG_DIR (${join(p, "docs/v3")}) is the product's own repository (inside it, or another clone of it), so it is passed over (the records' repository is its own checkout)`]);
		const s = shell(p, {
			BT_BACKLOG_DIR: "docs/v3",
		});
		expect(s.out).toBe(printPaths(r));
		expect(s.err.split("\n")).toEqual(r.warnings);
		// A plain .backlog folder (no repository of its own) in the main checkout, seen from a worktree.
		const bare = product(false);
		writeIn(bare, ".backlog/AUDIT.md", FROZEN);
		const wt = join(bare, ".claude/worktrees/S1");
		gitIn(bare, "worktree", "add", "-q", "--detach", wt, "HEAD");
		const w = resolveBacklog(wt, {});
		expect(w.layout).toBe("none");
		expect(w.warnings[0]).toContain("is the product's own repository (inside it, or another clone of it)");
		expect(shell(wt).out).toBe(printPaths(w));
		expect(recordsRepoOf(join(bare, ".backlog/AUDIT.md"), wt)).toEqual({
			git: wt,
			separate: false,
		});
		expect(sameRepository(wt, bare)).toBe(true);
		// A folder outside git is never the same repository as another: a non-git backlog stays separate in both forms.
		const loose = tmp("bt-loose-");
		cleanup.push(loose);
		writeIn(loose, "records/AUDIT.md", FROZEN);
		writeIn(loose, "elsewhere/x", "x\n");
		expect(sameRepository(join(loose, "records"), join(loose, "elsewhere"))).toBe(false);
		const n = resolveBacklog(join(loose, "elsewhere"), {
			BT_BACKLOG_DIR: join(loose, "records"),
		});
		expect(n.layout).toBe("separate");
		expect(shell(join(loose, "elsewhere"), {
			BT_BACKLOG_DIR: join(loose, "records"),
		}).out).toBe(printPaths(n));
	});

	it("S293 AC 1: a symlinked .backlog resolves to its real path", () =>
	{
		const p = product(false);
		const real = backlogAt(join(p, "..", "real-backlog"), true);
		symlinkSync(real, join(p, ".backlog"));
		const r = resolveBacklog(p, {});
		expect(r.layout).toBe("separate");
		expect(r.dir).toBe(realpathSync(real));
		expect(recordsInGit(p, {}).dir).toBe("audit");
		expect(shell(p).out).toBe(printPaths(r));
		expect(sh(p, `backlog_resolve; backlog_rel "${real}/audit/x.md"`).out).toBe("audit/x.md");
	});

	it("S293 AC 1: in the separate layout the resolver exports BT_AUDIT_LEDGER", () =>
	{
		const p = product(false);
		const b = backlogAt(join(p, "..", "b"), true);
		expect(sh(p, "backlog_resolve; printenv BT_AUDIT_LEDGER", {
			BT_BACKLOG_DIR: b,
		}).out).toBe(join(b, "AUDIT.md"));
	});

	it("a relative BT_BACKLOG_DIR is exported absolute, so a child resolving from another folder finds the same backlog", () =>
	{
		const p = product(false);
		const b = backlogAt(join(p, "..", "b"), true);
		const elsewhere = product(false);
		const r = sh(p, `backlog_resolve; printenv BT_BACKLOG_DIR; cd ${JSON.stringify(elsewhere)} && bash -c '. ${join(ROOT, "scripts/lib/backlog-dir.sh")}; backlog_resolve; echo "$BT_BACKLOG_LAYOUT $BT_BACKLOG_ROOT"'`, {
			BT_BACKLOG_DIR: "../b",
		});
		expect(r.out.split("\n")).toEqual([b, `separate ${b}`]);
	});

	it("backlog_rel leaves a path as given with no records' repository, and a grader under set -e survives a backlog folder outside git", () =>
	{
		const p = product(false);
		expect(sh(p, "BT_BACKLOG_GIT=; backlog_rel /a/b/AUDIT.md").out).toBe("/a/b/AUDIT.md");
		const loose = tmp("bt-loose-");
		cleanup.push(loose);
		writeIn(loose, "AUDIT.md", FROZEN);
		const r = sh(p, "backlog_resolve; echo \"ok $BT_BACKLOG_LAYOUT\"", {
			BT_BACKLOG_DIR: loose,
		}, "-ec");
		expect(r.out).toBe("ok separate");
		expect(r.status).toBe(0);
		// The commit helper refuses such a folder by name rather than failing on its missing git directory.
		expect(() => commitBacklog({
			paths: [],
			productRoot: p,
			env: {
				BT_BACKLOG_DIR: loose,
			},
		})).toThrow(`the backlog folder ${loose} is not a git checkout, so records can't be committed there`);
	});

	it("S293 AC 1: another clone of the product is passed over, its origin named over SSH or HTTPS", () =>
	{
		for (const [productUrl, cloneUrl] of [["https://github.com/o/r.git", "git@github.com:o/r.git"], ["git@github.com:o/r.git", "https://github.com/o/r/"],
			["ssh://git@github.com/o/r", "https://github.com/o/r"], ["ssh://git@GitHub.com:22/O/R.git", "https://github.com/o/r"],
			// An scp-style path whose owner is a number keeps it: no port there (change review 3).
			["git@github.com:12345/repo.git", "https://github.com/12345/repo"]])
		{
			const p = product(true);
			gitIn(p, "remote", "add", "origin", productUrl!);
			const clone = join(p, "..", "another-clone");
			gitIn(p, "clone", "-q", p, clone);
			gitIn(clone, "remote", "set-url", "origin", cloneUrl!);
			const env = {
				BT_BACKLOG_DIR: join(clone, "docs/v3"),
			};
			const r = resolveBacklog(p, env);
			expect(r.layout, `${productUrl} ${cloneUrl}`).toBe("inline");
			expect(r.warnings[0]).toContain("is the product's own repository (inside it, or another clone of it)");
			expect(shell(p, env).out).toBe(printPaths(r));
		}
		expect(normalizeRemote("git@github.com:o/r.git")).toBe("github.com/o/r");
		expect(normalizeRemote("ssh://git@github.com/o/r")).toBe("github.com/o/r");
		expect(normalizeRemote("https://github.com/o/r-backlog.git")).toBe("github.com/o/r-backlog");
		// A port and letter case never make two names of one repository differ (COR-N5).
		expect(normalizeRemote("ssh://git@GitHub.com:22/O/R.git")).toBe("github.com/o/r");
		// Two numeric owners are two repositories, in both forms: a backlog checkout whose origin is the other one stays.
		expect(normalizeRemote("git@github.com:12345/repo.git")).toBe("github.com/12345/repo");
		expect(normalizeRemote("git@github.com:67890/repo")).not.toBe(normalizeRemote("git@github.com:12345/repo"));
		const p = product(true);
		gitIn(p, "remote", "add", "origin", "git@github.com:12345/repo.git");
		const b = backlogAt(join(p, "..", "numeric-backlog"), true);
		gitIn(b, "remote", "add", "origin", "git@github.com:67890/repo.git");
		const env = {
			BT_BACKLOG_DIR: b,
		};
		expect(resolveBacklog(p, env).layout).toBe("separate");
		expect(shell(p, env).out).toBe(printPaths(resolveBacklog(p, env)));
	});

	it("a ledger path takes its folder's real path, never its own link's (realLedgerPath; search.ts and cli.ts read it so)", () =>
	{
		const p = product(false);
		const real = backlogAt(join(p, "..", "real-backlog"), true);
		symlinkSync(real, join(p, "..", "linked-backlog"));
		expect(realLedgerPath(join(p, "..", "linked-backlog", "AUDIT.md"))).toBe(join(realpathSync(real), "AUDIT.md"));
		// An AUDIT.md that is itself a link stays in its folder (as audit.sh's pwd -P of the folder keeps it).
		writeIn(p, "../elsewhere/AUDIT.md", FROZEN);
		const folder = join(p, "..", "link-ledger");
		mkdirSync(folder);
		symlinkSync(join(p, "..", "elsewhere", "AUDIT.md"), join(folder, "AUDIT.md"));
		expect(realLedgerPath(join(folder, "AUDIT.md"))).toBe(join(realpathSync(folder), "AUDIT.md"));
		expect(realLedgerPath("/no/such/folder/AUDIT.md")).toBe("/no/such/folder/AUDIT.md");
		// search.ts reads its ledger through it.
		expect(auditLedgerPath({
			BT_AUDIT_LEDGER: join(p, "..", "linked-backlog", "AUDIT.md"),
		})).toBe(join(realpathSync(real), "AUDIT.md"));
		expect(auditLedgerPath({
			BT_AUDIT_LEDGER: join(folder, "AUDIT.md"),
		})).toBe(join(realpathSync(folder), "AUDIT.md"));
	});

	it("a BT_AUDIT_LEDGER outside the backlog checkout's top folder is read as today's layout (resolveForLedger = backlog_for_ledger)", () =>
	{
		const p = product(true);
		const b = backlogAt(join(p, "..", "b"), true);
		const copy = join(p, "..", "copy");
		writeIn(copy, "AUDIT.md", FROZEN);
		const env = {
			BT_BACKLOG_DIR: b,
			BT_AUDIT_LEDGER: join(copy, "AUDIT.md"),
		};
		expect(recordsInGit(p, env)).toEqual({
			git: p,
			ref: "origin/stage",
			dir: "docs/v3/audit",
		});
		expect(resolveForLedger(p, env).layout).toBe("inline");
		expect(sh(p, `backlog_resolve; backlog_for_ledger ${JSON.stringify(join(copy, "AUDIT.md"))}; backlog_print`, env).out).toBe(printPaths(resolveForLedger(p, env)));
		// A V item's ledger beside AUDIT.md keeps the separate layout too (T-N2).
		expect(resolveForLedger(p, {
			BT_BACKLOG_DIR: b,
			BT_AUDIT_LEDGER: join(b, "VAULT-MIGRATION-AUDIT.md"),
		}).layout).toBe("separate");
		// The checkout's own ledger keeps the separate layout.
		expect(resolveForLedger(p, {
			BT_BACKLOG_DIR: b,
			BT_AUDIT_LEDGER: join(b, "AUDIT.md"),
		}).layout).toBe("separate");
	});

	it("BT_STAGE_REF names only the product's stage; BT_BACKLOG_REF the backlog's published ref", () =>
	{
		const p = product(true);
		const b = backlogAt(join(p, "..", "b"), true);
		expect(recordsInGit(p, {
			BT_BACKLOG_DIR: b,
			BT_STAGE_REF: "refs/heads/p",
			BT_BACKLOG_REF: "refs/heads/b",
		}).ref).toBe("refs/heads/b");
		expect(recordsInGit(p, {
			BT_BACKLOG_DIR: b,
			BT_STAGE_REF: "refs/heads/p",
		}).ref).toBe("origin/main");
		expect(recordsInGit(p, {
			BT_STAGE_REF: "refs/heads/p",
			BT_BACKLOG_REF: "refs/heads/b",
		}).ref).toBe("refs/heads/p");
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
		// commit.ts for a folder with no records anywhere refuses, naming the clone step. It is pointed at `bare`, never at
		// this checkout, whose main checkout may hold a real .backlog since S294's cut.
		expect(() => commitBacklog({
			paths: [],
			productRoot: bare,
			env: {},
		})).toThrow(/no backlog checkout to commit to: .*pnpm backlog:clone/);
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
