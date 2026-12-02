/**
 * S293 AC 3: proof that, with no backlog checkout configured (today's layout), the changed backlog tools answer every
 * question exactly as the tools at the story's base commit did, so every shipped story's tip is unchanged.
 *
 *   node scripts/backlog-vault/layout-parity.ts --base <sha> [--repo <product checkout>]
 *
 * It makes two temporary worktrees of `--repo` (default: this file's checkout) at `<base>`: "base", holding that
 * commit's own checks.sh, reverify.sh, debt scripts and tools, and "changed", the same commit with the checkout's
 * current scripts/ and package.json copied over it (tracked and untracked files alike, deleted ones removed). Both
 * read the same records (the base commit's, in docs/v3/), and it compares:
 *   - for every story whose snapshot records `done`: story_tip, story_snapshot (its SHA-256),
 *     story_snapshot_file, story_snapshot_status and shipping_commit, each answer's every line and exit code, each set
 *     of helpers sourced from its own worktree and run in the base worktree;
 *   - story_own_changed_files and story_own_diff for a fixture branch it commits in the base worktree afterwards (two
 *     commits, a merge, a working-tree edit and an untracked file);
 *   - `cli.ts ledger-base` and `review-base` for each review kind;
 *   - `scripts/review-debt.sh --json`, `scripts/parity-debt.sh` (its text and exit code), `search.ts next 40` (it reads
 *     the main checkout's issue cache, so run `pnpm backlog:sync` first) and the audit.jsonl `cli.ts build` writes.
 * It prints one line per comparison (`same` or `DIFFERENT`, with both answers for a difference) and exits 0 only when
 * every answer is identical, 1 otherwise, 2 on a usage error.
 *
 * Dependencies (AC 3): each worktree gets them as `reverify_at` (scripts/lib/reverify.sh) does, `HUSKY=0 pnpm install
 * --frozen-lockfile --offline`, never online; when the base's pnpm-lock.yaml matches the checkout's, it links the
 * checkout's node_modules folders instead. Both worktrees are removed on every exit path.
 *
 * It is a command, not a standing test: a test reading the real ledger would be a law-unit test (ADR-030 rule 4),
 * which is the owner's to add, and after S294 moves the records there is nothing left to compare.
 */

import { spawnSync } from "node:child_process";
import {
	copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import {
	dirname, join, resolve,
} from "node:path";
import { parseArgs } from "node:util";
import { isRunDirectly } from "./run-directly.ts";

/** One comparison: a name and each side's answer. */
export interface Comparison
{
	name: string;
	base: string;
	changed: string;
}

/** A command's answer as compared: its exit code and output. */
function ran(cmd: string, args: string[], cwd: string): string
{
	const r = spawnSync(cmd, args, {
		cwd,
		encoding: "utf8",
		maxBuffer: 256 * 1024 * 1024,
		env: {
			...process.env,
			HUSKY: "0",
		},
	});
	return `exit ${r.status}\n${r.stdout}${r.stderr}`;
}

/** git in `cwd`, its stdout trimmed; throws on failure. */
function git(cwd: string, args: string[]): string
{
	const r = spawnSync("git", ["-c", "core.hooksPath=/dev/null", "-c", "commit.gpgsign=false", ...args], {
		cwd,
		encoding: "utf8",
		maxBuffer: 256 * 1024 * 1024,
	});
	if (r.status !== 0)
	{
		throw new Error(`git ${args.join(" ")} in ${cwd}: ${r.stderr.trim()}`);
	}
	return r.stdout.trim();
}

/** Copies the checkout's scripts/ and package.json over the worktree `wt`: its tracked and untracked files, and removes the ones it no longer has. */
function copyTools(repo: string, wt: string): void
{
	const want = git(repo, ["ls-files", "-co", "--exclude-standard", "--", "scripts", "package.json"]).split("\n").filter((f) => f && existsSync(join(repo, f)));
	const wanted = new Set(want);
	for (const f of git(wt, ["ls-files", "--", "scripts"]).split("\n").filter(Boolean))
	{
		if (!wanted.has(f))
		{
			rmSync(join(wt, f), {
				force: true,
			});
		}
	}
	for (const f of want)
	{
		mkdirSync(dirname(join(wt, f)), {
			recursive: true,
		});
		copyFileSync(join(repo, f), join(wt, f));
	}
}

/**
 * Gives the worktree `wt` its dependencies: the checkout's node_modules folders linked when the base's lockfile
 * matches the checkout's (or neither has one), else an offline, frozen install, as reverify_at installs.
 */
function dependencies(repo: string, base: string, wt: string): string
{
	const same = spawnSync("git", ["diff", "--quiet", base, "--", "pnpm-lock.yaml"], {
		cwd: repo,
	}).status === 0;
	if (!same)
	{
		const r = spawnSync("pnpm", ["install", "--frozen-lockfile", "--offline"], {
			cwd: wt,
			encoding: "utf8",
			env: {
				...process.env,
				HUSKY: "0",
			},
		});
		return r.status === 0 ? "installed offline" : `pnpm install --offline failed: ${(r.stderr || r.stdout).trim().split("\n").slice(-3).join(" ")}`;
	}
	const dirs = ["", ...git(repo, ["ls-files", "--", "*package.json"]).split("\n").filter((f) => f.endsWith("package.json") && !f.includes("node_modules/")).map((f) => dirname(f))];
	let linked = 0;
	for (const d of new Set(dirs))
	{
		const from = join(repo, d, "node_modules");
		const to = join(wt, d, "node_modules");
		if (existsSync(from) && !existsSync(to) && existsSync(dirname(to)))
		{
			symlinkSync(realpathSync(from), to);
			linked++;
		}
	}
	return `linked ${linked} node_modules folder(s) (the lockfiles match)`;
}

/** The stories whose newest snapshot records `done`, read with the base worktree's own helper. */
function doneStories(wt: string): string[]
{
	const dir = join(wt, "docs/v3/audit");
	if (!existsSync(dir))
	{
		return [];
	}
	const ids = new Set<string>();
	for (const day of readdirSync(dir))
	{
		for (const f of readdirSync(join(dir, day)))
		{
			const m = /-(S\d+)-snapshot\.md$/.exec(f);
			if (m)
			{
				ids.add(m[1]!);
			}
		}
	}
	const sorted = [...ids].sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)));
	const out = ran("bash", ["-c", `source scripts/lib/checks.sh; for id in ${sorted.join(" ")}; do printf '%s %s\\n' "$id" "$(story_snapshot_status "$id")"; done`], wt);
	return out.split("\n").filter((l) => / done$/.test(l)).map((l) => l.split(" ")[0]!);
}

/**
 * The story helpers' answers for `ids`, with the helpers sourced from `lib`, run in the data worktree `data`. Each
 * answer is framed (`@@<TAB>id<TAB>helper<TAB>exit N`, its output, `@@end`), so every line of it and its exit code
 * are compared, not just its first line.
 */
function helperAnswers(lib: string, data: string, ids: string[]): Map<string, string>
{
	const script = `source ${JSON.stringify(join(lib, "checks.sh"))}
emit() { local id="$1" helper="$2" out rc; shift 2; out="$("$@" 2>&1)"; rc=$?; printf '@@\\t%s\\t%s\\texit %s\\n%s\\n@@end\\n' "$id" "$helper" "$rc" "$out"; }
snap() { story_snapshot "$1" | shasum -a 256 | cut -c1-16; return "\${PIPESTATUS[0]}"; }
ship() { (source ${JSON.stringify(join(lib, "reverify.sh"))}; shipping_commit docs/v3/AUDIT.md "$1"); }
for id in ${ids.join(" ")}; do
  emit "$id" story_tip story_tip "$id"
  emit "$id" story_snapshot_file story_snapshot_file "$id"
  emit "$id" story_snapshot snap "$id"
  emit "$id" story_snapshot_status story_snapshot_status "$id"
  emit "$id" shipping_commit ship "$id"
done
`;
	return parseAnswers(ran("bash", ["-c", script], data));
}

/** The framed answers {@link helperAnswers} prints, by `<helper> <id>`: the output's lines as printed, and a nonzero exit code after it. */
export function parseAnswers(out: string): Map<string, string>
{
	const answers = new Map<string, string>();
	let open: { key: string;
		exit: string;
		lines: string[] } | undefined;
	for (const line of out.split("\n"))
	{
		const head = /^@@\t([^\t]*)\t([^\t]*)\texit (\d+)$/.exec(line);
		if (head)
		{
			open = {
				key: `${head[2]} ${head[1]}`,
				exit: head[3]!,
				lines: [],
			};
		}
		else if (line === "@@end" && open)
		{
			// Lines joined as they were printed (a two-line answer never equals a one-line one with a space).
			answers.set(open.key, `${open.lines.join("\n").trim()}${open.exit === "0" ? "" : ` [exit ${open.exit}]`}`);
			open = undefined;
		}
		else if (open)
		{
			open.lines.push(line);
		}
	}
	return answers;
}

/** A fixture branch in `data` for the own-commit helpers: two commits, a merge from a side branch, an edit and an untracked file. */
function fixtureBranch(data: string): string
{
	const base = git(data, ["rev-parse", "HEAD"]);
	const who = ["-c", "user.name=parity", "-c", "user.email=parity@example.com"];
	git(data, ["checkout", "-q", "-b", "layout-parity-side"]);
	writeIn(data, "layout-parity-side.txt", "side\n");
	git(data, [...who, "add", "-A"]);
	git(data, [...who, "commit", "-q", "-m", "side"]);
	git(data, ["checkout", "-q", "-b", "layout-parity-fixture", base]);
	writeIn(data, "layout-parity-a.txt", "a\n");
	git(data, [...who, "add", "-A"]);
	git(data, [...who, "commit", "-q", "-m", "a"]);
	git(data, [...who, "merge", "-q", "--no-edit", "layout-parity-side"]);
	writeIn(data, "layout-parity-b.txt", "b\n");
	git(data, [...who, "add", "-A"]);
	git(data, [...who, "commit", "-q", "-m", "b"]);
	writeIn(data, "layout-parity-a.txt", "a, edited\n");
	writeIn(data, "layout-parity-untracked.txt", "untracked\n");
	return base;
}

/** Writes `text` at `path` under `dir`. */
function writeIn(dir: string, path: string, text: string): void
{
	mkdirSync(dirname(join(dir, path)), {
		recursive: true,
	});
	writeFileSync(join(dir, path), text);
}

/** Every comparison of `repo`'s tools against `base`'s, as the module header lists them. */
export function compareLayouts(repo: string, base: string, log: (line: string) => void = () => undefined): Comparison[]
{
	const root = mkdtempSync(join(tmpdir(), "layout-parity-"));
	const a = join(root, "base");
	const b = join(root, "changed");
	const comparisons: Comparison[] = [];
	const compare = (name: string, x: string, y: string) => comparisons.push({
		name,
		base: x,
		changed: y,
	});
	spawnSync("git", ["branch", "-D", "layout-parity-side", "layout-parity-fixture"], {
		cwd: repo,
		stdio: "ignore",
	});
	try
	{
		git(repo, ["worktree", "add", "-q", "--detach", a, base]);
		git(repo, ["worktree", "add", "-q", "--detach", b, base]);
		copyTools(repo, b);
		log(`base worktree: ${dependencies(repo, base, a)}`);
		log(`changed worktree: ${dependencies(repo, base, b)}`);
		const ids = doneStories(a);
		log(`${ids.length} stories whose snapshot records done`);
		const before = helperAnswers(join(a, "scripts/lib"), a, ids);
		const after = helperAnswers(join(b, "scripts/lib"), a, ids);
		for (const key of new Set([...before.keys(), ...after.keys()]))
		{
			compare(key, before.get(key) ?? "(none)", after.get(key) ?? "(none)");
		}
		for (const kind of ["backlog", "parity"])
		{
			for (const cmd of ["ledger-base", "review-base"])
			{
				compare(`cli.ts ${cmd} ${kind}`, ran("node", ["scripts/backlog-vault/cli.ts", cmd, kind], a), ran("node", ["scripts/backlog-vault/cli.ts", cmd, kind], b));
			}
		}
		compare("review-debt.sh --json", ran("bash", ["scripts/review-debt.sh", "--json"], a), ran("bash", ["scripts/review-debt.sh", "--json"], b));
		compare("parity-debt.sh", ran("bash", ["scripts/parity-debt.sh"], a), ran("bash", ["scripts/parity-debt.sh"], b));
		compare("backlog:search next 40", ran("node", ["scripts/backlog-vault/search.ts", "next", "40"], a), ran("node", ["scripts/backlog-vault/search.ts", "next", "40"], b));
		const index = (wt: string, name: string) =>
		{
			const out = join(root, `${name}.jsonl`);
			const r = ran("node", ["scripts/backlog-vault/cli.ts", "build", "--quiet", "--index", out], wt);
			return existsSync(out) ? readFileSync(out, "utf8") : r;
		};
		compare("audit.jsonl", index(a, "base"), index(b, "changed"));
		// Last, since it commits in the base worktree: the own-commit helpers on a fixture branch there.
		const from = fixtureBranch(a);
		for (const [name, call] of [["story_own_changed_files", `story_own_changed_files S0 ${from} .`], ["story_own_diff", `story_own_diff S0 ${from} --stat`],
			["story_own_diff (patch)", `story_own_diff S0 ${from}`]] as const)
		{
			const at = (lib: string) => ran("bash", ["-c", `source ${JSON.stringify(join(lib, "checks.sh"))}; ${call}`], a);
			compare(`${name} (fixture branch)`, at(join(a, "scripts/lib")), at(join(b, "scripts/lib")));
		}
	}
	finally
	{
		for (const wt of [a, b])
		{
			spawnSync("git", ["worktree", "remove", "--force", wt], {
				cwd: repo,
			});
		}
		rmSync(root, {
			recursive: true,
			force: true,
		});
		spawnSync("git", ["worktree", "prune"], {
			cwd: repo,
		});
		spawnSync("git", ["branch", "-D", "layout-parity-side", "layout-parity-fixture"], {
			cwd: repo,
			stdio: "ignore",
		});
	}
	return comparisons;
}

/**
 * The CLI: `--base <sha> [--repo <dir>]` (default repo: this file's checkout). Returns the exit code (0 only when every
 * answer is identical, 1 otherwise or on an error, 2 on a usage error) and prints through `print`. Exported so its
 * tests run in process.
 */
export function main(argv: string[], print: (line: string) => void = (l) => console.log(l)): number
{
	const { values } = parseArgs({
		args: argv,
		options: {
			base: {
				type: "string",
			},
			repo: {
				type: "string",
				default: join(import.meta.dirname, "../.."),
			},
		},
	});
	if (!values.base)
	{
		print("usage: layout-parity.ts --base <sha> [--repo <product checkout>]");
		return 2;
	}
	try
	{
		const all = compareLayouts(resolve(values.repo), values.base, (l) => print(`layout-parity: ${l}`));
		const different = all.filter((c) => c.base !== c.changed);
		for (const c of all)
		{
			print(`${c.base === c.changed ? "same" : "DIFFERENT"}\t${c.name}`);
			if (c.base !== c.changed)
			{
				print(`  base:    ${JSON.stringify(c.base)}\n  changed: ${JSON.stringify(c.changed)}`);
			}
		}
		print(`layout-parity: ${all.length - different.length} of ${all.length} answers identical`);
		return different.length === 0 && all.length > 0 ? 0 : 1;
	}
	catch (error)
	{
		print(`layout-parity: ${(error as Error).message}`);
		return 1;
	}
}

if (isRunDirectly(import.meta.url))
{
	process.exitCode = main(process.argv.slice(2));
}
