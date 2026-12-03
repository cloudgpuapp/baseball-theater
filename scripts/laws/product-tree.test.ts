/**
 * The backlog tool's checks run on the product tree itself (S225, AC 2: a test that reads files outside
 * scripts/ to check a property of the product tree is a law test; owner, 2026-11-28: "Yes, their own unit
 * (Recommended)"). Each test moved here unchanged from the backlog tool's file named above its block,
 * under the same describe title, so its name is the one it had: the real backlog notes (frame note 00's
 * rules), FEATURES.md and INTENT.md, the real build graph and the pnpm commands the rules name. The tool's own
 * tests keep their fixtures and temporary repositories, so a change to the docs reruns these and replays those. S225's pre-PR review changed two bodies
 * and moved one more test in: the barrier tests expand directory entries against scopeRoot() (a pinned list
 * for the folders this task doesn't declare, so the live tree there is no longer checked), and
 * precommit.test.ts's check of the real repository's index joined runPrecommit's block.
 *
 * S294 moved the backlog's records (the text records, the ledger fragments, the frozen AUDIT.md, frame notes 01–06)
 * to the private repository jakelauer/baseball-theater-backlog, and the laws on them (L8, L9, L13) to its CI (owner,
 * 2026-12-02, asked whether L8, L9 and L13 may move to the backlog repository's CI, L13 be reworded and a new law
 * forbid records in the product tree: "Approve all three (Recommended)"). So the tests here that read the real
 * records changed: the barrier tests read the five stories' recorded scope_files from a fixture copied from those
 * records (product CI has no backlog checkout, the repository being private), and the checks whose point was the real
 * ledger's contents were removed, each with a note where it stood saying what checks it now.
 */
import { execFileSync } from "node:child_process";
import {
	copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
	afterAll, describe, expect, it,
} from "vitest";
import { assembleBacklog, buildFromNotes } from "../backlog-vault/assemble.ts";
import { dryRun } from "../backlog-vault/build-graph.ts";
import { claimBarrierFlags, normalizeEntries } from "../backlog-vault/claims.ts";
import { readNotes } from "../backlog-vault/notes-dir.ts";
import { parseBacklog } from "../backlog-vault/parse.ts";
import { BUILT_DOCS, RETIRED_BACKLOG } from "../backlog-vault/precommit.ts";
import { featureNames, pillarNames } from "../backlog-vault/source.ts";
import { renderNotes } from "../backlog-vault/vault.ts";
import {
	inputCovers, plan, readTurbo, readUnits, type Unit,
} from "../backlog-vault/verify-plan.ts";

/** The repository root (this file is scripts/laws/product-tree.test.ts). */
const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), "../..");
const ROOT = REPO_ROOT;
/**
 * The scope_files five stories' text records hold, as the barrier tests read them before S294 (`text-records.ts newest
 * S151`, and `text-records.ts body` on four named records), copied from the backlog repository into a fixture: the
 * records left the product tree, and records are never edited, so the copy can't go stale.
 */
const RECORDED_SCOPES = join(REPO_ROOT, "scripts/laws/fixtures/s224-recorded-scope-files.json");
const recordedScope = (id: string): string[] =>
	(JSON.parse(readFileSync(RECORDED_SCOPES, "utf8")) as { stories: Record<string, { scope_files: string[] }> }).stories[id]?.scope_files ?? [];

const temps: string[] = [];
const temp = (prefix: string) =>
{
	const dir = mkdtempSync(join(tmpdir(), prefix));
	temps.push(dir);
	return dir;
};
afterAll(() =>
{
	for (const dir of temps) rmSync(dir, {
		recursive: true,
		force: true,
	});
});

// From assemble.test.ts.
describe("assembleBacklog", () =>
{
	it("round trip: the real notes assemble and re-render byte-for-byte (they are canonical)", async () =>
	{
		const notes = await readNotes(join(import.meta.dirname, "../../docs/v3/backlog"));
		const built = buildFromNotes(notes);
		expect([...built.notes.keys()].filter((k) => built.notes.get(k) !== notes.get(k))).toEqual([]);
	});
});

/** The pinned tracked paths under the barrier tests' undeclared folders (the fixture's header says which and why). */
const SCOPE_PIN = join(REPO_ROOT, "scripts/laws/fixtures/s224-scope-tracked.txt");
const pinned = (): string[] => readFileSync(SCOPE_PIN, "utf8").split("\n").filter((l) => l !== "" && !l.startsWith("#"));
/** The `$TURBO_ROOT$/` inputs the law tests' task declares. */
const declaredInputs = (): string[] => (readTurbo(ROOT).tasks["@bt/laws#test"]?.inputs ?? []).filter((i) => i.startsWith("$TURBO_ROOT$/"));
let scopeRepo = "";
/**
 * A repository whose index holds what the barrier tests may read (S225's pre-PR review): the real tracked
 * paths an input of the law tests' task covers, read live, and the pinned paths under the folders it
 * doesn't declare, as empty files' entries, with each path's folders made on disk so a directory entry
 * normalizes. So a file added under web/src/ (say a nested package.json, a barrier path) never changes
 * these tests' answer, which their task's hash couldn't see: the live tree under the pinned folders is no
 * longer checked, only the rule on the paths as they were pinned.
 */
const scopeRoot = (): string =>
{
	if (scopeRepo) return scopeRepo;
	const dir = temp("barrier-scope-");
	const inputs = declaredInputs();
	const live = execFileSync("git", ["-c", "core.quotePath=false", "ls-files", "-z"], {
		cwd: REPO_ROOT,
		encoding: "utf8",
		maxBuffer: 64 * 1024 * 1024,
	}).split("\0").filter((f) => f !== "" && inputs.some((i) => inputCovers(i, f)));
	const paths = [...new Set([...live, ...pinned()])];
	execFileSync("git", ["init", "-q"], {
		cwd: dir,
	});
	const blob = execFileSync("git", ["hash-object", "-w", "--stdin"], {
		cwd: dir,
		input: "",
		encoding: "utf8",
	}).trim();
	execFileSync("git", ["update-index", "--add", "-z", "--index-info"], {
		cwd: dir,
		input: paths.map((p) => `100644 ${blob}\t${p}\0`).join(""),
	});
	for (const p of paths) mkdirSync(join(dir, dirname(p)), {
		recursive: true,
	});
	scopeRepo = dir;
	return dir;
};

// From claims.test.ts; the directory entries expand against scopeRoot() since S225's pre-PR review.
describe("barrier paths", () =>
{
	it("S224 AC 5: S151's recorded scope_files are not a barrier", () =>
	{
		// Its newest text record's fields block (as of S294's copy), decided against this repository's tracked files as scopeRoot() holds them (directory entries expand).
		const files = normalizeEntries(scopeRoot(), recordedScope("S151"));
		// It ran alone for these two, files only web builds with.
		expect(files).toEqual(expect.arrayContaining(["web/vite.config.ts", "web/tsconfig*.json", "web/src/", "packages/domain/"]));
		expect(claimBarrierFlags(scopeRoot(), files).some(Boolean)).toBe(false);
	});

	it("S224 AC 5: other stories' recorded scope_files keep the barriers they should", () =>
	{
		// Each story's text record as it was read for this test (records are never edited, so a later edit can't move it); the
		// fixture names each record's path in the backlog repository.
		const cases: [string, boolean][] = [
			["S222", true],
			["S223", true],
			["S204", false],
			["S269", false],
		];
		for (const [id, barrier] of cases)
		{
			const files = normalizeEntries(scopeRoot(), recordedScope(id));
			expect(files.length, id).toBeGreaterThan(3);
			expect(claimBarrierFlags(scopeRoot(), files).some(Boolean), id).toBe(barrier);
		}
	});

	it("S225: the pinned scope paths lie outside every input the law tests' task declares", () =>
	{
		// A pinned path the task declares would be read twice, once stale; the pin holds only what it can't read.
		const inputs = declaredInputs();
		const paths = pinned();
		expect(paths.length).toBeGreaterThan(400);
		expect(paths.filter((p) => inputs.some((i) => inputCovers(i, p)))).toEqual([]);
		expect(paths.some((p) => p.startsWith("web/src/"))).toBe(true);
	});
});

// From ledger.test.ts, and S156's pin of the base commit's parser: both read the real frozen AUDIT.md, which S294 moved
// to the backlog repository, so they were removed here (owner, 2026-12-02, asked whether L8, L9 and L13 may move to the
// backlog repository's CI: "Approve all three (Recommended)"). That CI's `cli.ts check` now parses the frozen ledger and
// every fragment and holds AUDIT.md to FROZEN_AUDIT_SHA256 (law L13), and its append-only step refuses any change to it.

// From precommit.test.ts. Its test that the commit hook refuses a changed or deleted frozen AUDIT.md was removed by
// S294 with the check itself: the product tree holds no AUDIT.md (law L20), so the hook no longer checks one (S294 AC 6;
// owner, 2026-12-02: "Approve all three (Recommended)"), and the backlog repository's CI keeps it append-only (law L13).
describe("runPrecommit", () =>
{
	// From precommit.test.ts (S225's pre-PR review): it reads the real repository's index, so it is a law test;
	// CI's docs job, which runs only these, then refuses a built doc force-added past the commit hook.
	it("the real repository tracks none of the built docs or the retired BACKLOG.md (works in a shallow clone)", () =>
	{
		const tracked = execFileSync("git", ["ls-files", "--", RETIRED_BACKLOG, ...BUILT_DOCS], {
			cwd: REPO_ROOT,
			encoding: "utf8",
		});
		expect(tracked).toBe("");
	});
});

// From search.test.ts.
describe("changedRows: FEATURES and INTENT as source.ts reads them (S163 AC 2)", () =>
{
	it("featureNames and pillarNames, rebuilt on the entries, read the real FEATURES.md and INTENT.md as S163's base did", () =>
	{
		const dir = temp("source-base-");
		// S163's base source.ts (9bebb01f), a committed fixture: `git show` fails in CI's depth-1 checkout.
		copyFileSync(join(REPO_ROOT, "scripts/backlog-vault/fixtures/s163-base/source.ts.txt"), join(dir, "source.ts"));
		const features = readFileSync(join(REPO_ROOT, "docs/v3/FEATURES.md"), "utf8");
		const intent = readFileSync(join(REPO_ROOT, "docs/v3/INTENT.md"), "utf8");
		// The base module runs in plain node (type stripping), outside the test's module graph.
		const then = JSON.parse(execFileSync(process.execPath, ["--input-type=module", "-e", [
			`const m = await import(${JSON.stringify(pathToFileURL(join(dir, "source.ts")).href)});`,
			"const fs = await import(\"node:fs\");",
			"const f = m.featureNames(fs.readFileSync(process.argv[1], \"utf8\"));",
			"console.log(JSON.stringify({ live: [...f.live], dropped: [...f.dropped], pillars: [...m.pillarNames(fs.readFileSync(process.argv[2], \"utf8\"))] }));",
		].join("\n"), join(REPO_ROOT, "docs/v3/FEATURES.md"), join(REPO_ROOT, "docs/v3/INTENT.md")], {
			encoding: "utf8",
		})) as { live: string[];
			dropped: string[];
			pillars: string[] };
		const now = featureNames(features);
		expect([...now.live]).toEqual(then.live);
		expect([...now.dropped]).toEqual(then.dropped);
		expect([...pillarNames(intent)]).toEqual(then.pillars);
		expect(now.live.size).toBeGreaterThan(10);
	});
});

// From vault.test.ts.
describe("renderNotes", () =>
{
	it("renders one note per story in the real backlog, plus frame notes", async () =>
	{
		const markdown = assembleBacklog(await readNotes(join(import.meta.dirname, "../../docs/v3/backlog")));
		const files = renderNotes(parseBacklog(markdown));
		const headings = markdown.match(/^### S\d+ —/gm) ?? [];

		expect([...files.keys()].filter((p) => p.startsWith("stories/"))).toHaveLength(headings.length);
		expect([...files.keys()].some((p) => p.startsWith("frame/00 "))).toBe(true);
		for (const [path, content] of files)
		{
			if (path.startsWith("stories/"))
			{
				expect(content).not.toMatch(/^### S\d+ —|^\*\*Status:\*\*/m);
			}
		}
	});
});

// From verify-plan.test.ts.
describe("plan: what a change runs", () =>
{
	it("on the real graph, a change to a unit others depend on runs their tests too", () =>
	{
		const real = readUnits(ROOT);
		const manifest = (dir: string): Record<string, string> =>
		{
			const pkg = JSON.parse(readFileSync(join(ROOT, dir, "package.json"), "utf8")) as { dependencies?: Record<string, string>;
				devDependencies?: Record<string, string> };
			return {
				...pkg.dependencies,
				...pkg.devDependencies,
			};
		};
		// The unit the most others name as a workspace dependency, and those that do.
		const dependents = (u: Unit): Unit[] => real.filter((o) => manifest(o.dir)[u.name]?.startsWith("workspace:"));
		const base = [...real].sort((a, b) => dependents(b).length - dependents(a).length)[0]!;
		expect(dependents(base).length).toBeGreaterThan(0);
		const p = plan(readTurbo(ROOT), real, [`${base.dir}/src/s168-probe.ts`], false);
		const ids = new Set(dryRun(ROOT, p.filters.map((f) => `--filter=${f}`)).map((t) => t.taskId));
		for (const d of dependents(base)) expect(ids, `${d.name} depends on ${base.name}`).toContain(`${d.name}#test`);
	}, 120_000);
});

// From review-debt.test.ts.
describe("every pnpm command the rules name exists", () =>
{
	/** pnpm's own commands, which need no root script. */
	const BUILT_INS = new Set(["install", "exec", "run", "dlx", "add", "remove", "update", "why", "list", "store"]);

	it("names only root package.json scripts or pnpm built-ins (CLAUDE.md, the skills, the agents, non-grader scripts/*.sh)", () =>
	{
		const scripts = Object.keys((JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")) as { scripts: Record<string, string> }).scripts);
		expect(scripts).toContain("review:debt");
		const dirFiles = (dir: string, keep: (name: string) => boolean, path: (name: string) => string) =>
			readdirSync(join(ROOT, dir)).filter(keep).map((n) => join(dir, path(n)));
		const files = [
			"CLAUDE.md",
			...dirFiles(".claude/skills", () => true, (n) => `${n}/SKILL.md`),
			...dirFiles(".claude/agents", (n) => n.endsWith(".md"), (n) => n),
			// Graders are frozen at their own commits, so they may name a command since renamed.
			...dirFiles("scripts", (n) => n.endsWith(".sh") && !n.startsWith("verify-"), (n) => n),
		].filter((f) => existsSync(join(ROOT, f)));
		const missing: string[] = [];
		for (const file of files)
		{
			const text = readFileSync(join(ROOT, file), "utf8");
			// A backticked `pnpm <name>`, or `pnpm <name>` starting a line (a shell comment's included).
			for (const m of [...text.matchAll(/`pnpm ([a-z][\w:.-]*)/g), ...text.matchAll(/^[\s#]*pnpm ([a-z][\w:.-]*)/gm)])
			{
				const name = m[1] ?? "";
				if (!scripts.includes(name) && !BUILT_INS.has(name))
				{
					missing.push(`${file}: pnpm ${name}`);
				}
			}
		}
		expect([...new Set(missing)]).toEqual([]);
	});

	it("S225: every directory the test above lists, and CLAUDE.md, is an input of its task, each directory whole", () =>
	{
		// The test above lists scripts/, .claude/skills/ and .claude/agents/, so a file added there is one it
		// reads: only `dir/**` (law L16 (c)'s one wildcard) puts a file added later in the task's hash. Naming
		// scripts/ whole also covers the graders' runner, which law L12 keeps from being named in turbo.json.
		const all = readTurbo(ROOT).tasks["@bt/laws#test"]?.inputs ?? [];
		const inputs = all.filter((i) => i.startsWith("$TURBO_ROOT$/"));
		const whole = (dir: string) => inputs.some((i) => i.endsWith("/**") && inputCovers(i, `${dir}/`));
		expect(["scripts", ".claude/skills", ".claude/agents"].filter((d) => !whole(d))).toEqual([]);
		expect(inputs.some((i) => inputCovers(i, "CLAUDE.md"))).toBe(true);
		// The `!` inputs after scripts/** (the git-ignored folders every run rewrites) may take back none of the
		// shell scripts the test above reads: each is a Turborepo glob, matched here as one (`**` any depth).
		const glob = (p: string) =>
		{
			const body = p.replace(/[.+^$(){}|[\]\\]/g, "\\$&").replace(/\*\*\//g, "<DIRS>").replace(/\*\*/g, "<ANY>")
				.replace(/\*/g, "[^/]*").replace(/<DIRS>/g, "(?:.*/)?").replace(/<ANY>/g, ".*");
			return new RegExp(`^${body}$`);
		};
		const negations = all.filter((i) => i.startsWith("!$TURBO_ROOT$/")).map((i) => glob(i.slice("!$TURBO_ROOT$/".length)));
		const shells = readdirSync(join(ROOT, "scripts")).filter((n) => n.endsWith(".sh")).map((n) => `scripts/${n}`);
		expect(shells.length).toBeGreaterThan(10);
		expect(shells.filter((f) => negations.some((n) => n.test(f)))).toEqual([]);
		expect(negations.some((n) => n.test("scripts/laws/.turbo/turbo-test.log"))).toBe(true);
	});
});
