/**
 * The one way a record reaches the backlog repository (S293 AC 8): `pnpm backlog:commit`. In the separate layout
 * (backlog-dir.ts) the records live in their own repository, written by direct commits with no pull request (owner,
 * 2026-12-02: "I think we should do the 2 repos thing. The backlog repo could be just direct commits."), so every
 * scripts/audit.sh writer ends by calling this, and never in today's layout, where records still ship in the product
 * commit with the code.
 *
 *   pnpm backlog:commit --message "<m>" [--no-push] -- <path>…   commit the named paths, then rebase, check and push
 *   pnpm backlog:commit                                          push every commit waiting (after --no-push ones)
 *   node scripts/backlog-vault/commit.ts guard                   the tool version guard alone (audit.sh, before writing)
 *
 * What it does, in order:
 * 1. Takes a lock in the backlog checkout's git directory, the way {@link withClaimsLock} locks (an atomic mkdir,
 *    claims.ts withDirLock), never `flock`, which macOS lacks, so two worktrees' writers never interleave.
 * 2. Adds only the paths it is named (relative to the backlog checkout, or absolute inside it), and commits them.
 * 3. Runs `git pull --rebase` from origin's `main`, then the fast check (`cli.ts check --backlog-only`, AC 9).
 * 4. Pushes to origin's `main`, retrying a rejected push (someone pushed first) up to {@link PUSH_ATTEMPTS} times with
 *    a doubling backoff, each retry rebasing and checking again.
 *
 * With `--no-push` it stops after the commit (no rebase, check or push): the mode S295's run events use. A later call
 * without it pushes every commit waiting. A rebase conflict aborts the rebase and exits 1 naming the file, so the
 * writer redoes its edit on the fresh file (fragments are new files with unique names, so only a shared file such as
 * a frame note can conflict). Offline (the fetch or the push can't reach origin) the commit stays local and it prints
 * "N backlog commits unpushed", exiting 0: the record is written, and the next call pushes it.
 *
 * Tool version guard ({@link toolVersionProblem}): worktrees on different branches share one backlog checkout, so a
 * writer refuses when scripts/backlog-vault/ledger.ts or text-records.ts (the records' format) differ from the
 * last-fetched `origin/stage`'s: merge origin/stage into the branch, or set BT_BACKLOG_TOOL_DEV=1 on a branch that
 * changes those tools itself. A failed fetch compares with the last fetch, warning that it may be stale.
 */

import { spawnSync } from "node:child_process";
import {
	isAbsolute, join, relative,
} from "node:path";
import { parseArgs } from "node:util";
import { resolveBacklog } from "./backlog-dir.ts";
import { withDirLock } from "./claims.ts";
import { isRunDirectly } from "./run-directly.ts";

/** How many times a rejected push is tried in all. */
export const PUSH_ATTEMPTS = 5;

/** The files whose version every worktree writing the shared backlog must agree on: the records' format. */
export const GUARDED_TOOLS = ["scripts/backlog-vault/ledger.ts", "scripts/backlog-vault/text-records.ts"];

/** A git run's outcome. */
interface GitResult
{
	status: number;
	stdout: string;
	stderr: string;
}

/** Runs git in `cwd` with hooks off (the backlog checkout has none; a global hooksPath must not run the product's). */
function git(cwd: string, args: string[]): GitResult
{
	const r = spawnSync("git", ["-c", "core.hooksPath=/dev/null", ...args], {
		cwd,
		encoding: "utf8",
	});
	// With an encoding, stdout and stderr are strings; a git killed by a signal has no status, which is a failure.
	return {
		status: r.status ?? 1,
		stdout: r.stdout.trim(),
		stderr: r.stderr.trim(),
	};
}

/** Blocks for `ms` milliseconds (the CLI is synchronous throughout, as claims.ts is). */
function sleepMs(ms: number): void
{
	Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

/** What a commit call did. */
export interface CommitResult
{
	/** The commit made, or undefined when the named paths held no change. */
	committed: string | undefined;
	/** Whether origin's main now has every local commit. */
	pushed: boolean;
	/** Commits still waiting to be pushed (offline, or `--no-push`). */
	unpushed: number;
	/** What happened, one line each, for the caller to print. */
	messages: string[];
}

/** Thrown for a refusal: a conflict, a failed check, a push that kept being rejected, or a guard. Exit 1. */
export class BacklogCommitError extends Error
{
	override name = "BacklogCommitError";
}

/** Options for {@link commitBacklog}; `env` carries the test seams below. */
export interface CommitOptions
{
	message?: string;
	paths: string[];
	noPush?: boolean;
	/** The product checkout (for the fast check's tools); default this file's. */
	productRoot?: string;
	env?: Record<string, string | undefined>;
}

/** Local commits origin's main doesn't have (all of them when it has no such ref yet). */
function unpushedCount(dir: string): number
{
	const r = git(dir, ["rev-list", "--count", "origin/main..HEAD"]);
	return r.status === 0 ? Number(r.stdout) : Number(git(dir, ["rev-list", "--count", "HEAD"]).stdout || 0);
}

/** Whether a failed fetch or push couldn't reach origin at all (as opposed to being refused by it). */
function unreachable(r: GitResult): boolean
{
	return /could not read from remote|does not appear to be a git repository|unable to access|could not resolve host|connection|network|timed out/i.test(r.stderr);
}

/**
 * Commits `paths` in the backlog checkout and pushes, as the module header says. The backlog checkout is the
 * resolver's for `productRoot` (backlog-dir.ts), which must be the separate layout: in today's layout records ship
 * with the code. The fast check runs this checkout's cli.ts on that backlog's ledger.
 */
export function commitBacklog(opts: CommitOptions): CommitResult
{
	const env = opts.env ?? process.env;
	const productRoot = opts.productRoot ?? join(import.meta.dirname, "../..");
	const layout = resolveBacklog(productRoot, env);
	if (layout.layout !== "separate")
	{
		throw new BacklogCommitError("the records are in the product tree (today's layout): they are committed with the code, not by backlog:commit");
	}
	const dir = layout.git!;
	return withDirLock(join(layout.gitDir!, "bt-backlog-commit.lock"), () =>
	{
		const messages: string[] = [];
		let committed: string | undefined;
		if (opts.paths.length > 0)
		{
			const rel = opts.paths.map((p) => (isAbsolute(p) ? relative(dir, p) : p));
			const add = git(dir, ["add", "--", ...rel]);
			if (add.status !== 0)
			{
				throw new BacklogCommitError(`git add failed in ${dir}: ${add.stderr}`);
			}
			if (git(dir, ["diff", "--cached", "--quiet", "--", ...rel]).status !== 0)
			{
				const c = git(dir, ["commit", "--quiet", "-m", opts.message ?? `records: ${rel.join(", ")}`, "--", ...rel]);
				if (c.status !== 0)
				{
					throw new BacklogCommitError(`git commit failed in ${dir}: ${c.stderr}`);
				}
				committed = git(dir, ["rev-parse", "--short", "HEAD"]).stdout;
				messages.push(`backlog: committed ${committed} (${rel.join(", ")})`);
			}
		}
		if (opts.noPush)
		{
			const unpushed = unpushedCount(dir);
			messages.push(`${unpushed} backlog commits unpushed`);
			return {
				committed,
				pushed: false,
				unpushed,
				messages,
			};
		}
		return {
			committed,
			...pushWithRetries(dir, productRoot, layout.ledger!, env, messages),
			messages,
		};
	}, 120_000);
}

/** Rebase, check and push, retrying a rejected push; offline leaves the commits local. */
function pushWithRetries(dir: string, productRoot: string, ledger: string, env: Record<string, string | undefined>, messages: string[]): { pushed: boolean;
	unpushed: number }
{
	const backoff = Number(env.BT_BACKLOG_PUSH_BACKOFF_MS ?? 1000);
	for (let attempt = 1; attempt <= PUSH_ATTEMPTS; attempt++)
	{
		const pull = git(dir, ["pull", "--rebase", "--quiet", "origin", "main"]);
		if (pull.status !== 0)
		{
			if (unreachable(pull))
			{
				return offline(dir, messages);
			}
			const conflicted = git(dir, ["diff", "--name-only", "--diff-filter=U"]).stdout.split("\n").filter(Boolean);
			git(dir, ["rebase", "--abort"]);
			throw new BacklogCommitError(conflicted.length > 0
				? `rebasing onto origin/main conflicts in ${conflicted.join(", ")}: the rebase was aborted; redo the edit on the fresh file (git -C ${dir} pull --rebase) and commit again`
				: `git pull --rebase failed in ${dir}: ${pull.stderr}`);
		}
		const check = spawnSync("node", [join(import.meta.dirname, "cli.ts"), "check", "--backlog-only", "--quiet", "--audit", ledger], {
			cwd: productRoot,
			encoding: "utf8",
			env: env as NodeJS.ProcessEnv,
		});
		if (check.status !== 0)
		{
			throw new BacklogCommitError(`the fast check failed, so nothing was pushed:\n${(check.stderr || check.stdout).trim()}`);
		}
		// A test seam: run before each push attempt, so a test can push a competing commit first.
		if (env.BT_BACKLOG_COMMIT_BEFORE_PUSH)
		{
			spawnSync("sh", ["-c", env.BT_BACKLOG_COMMIT_BEFORE_PUSH], {
				stdio: "ignore",
			});
		}
		const push = git(dir, ["push", "--quiet", "origin", "HEAD:main"]);
		if (push.status === 0)
		{
			git(dir, ["fetch", "--quiet", "origin", "main"]);
			messages.push("backlog: pushed to origin/main");
			return {
				pushed: true,
				unpushed: 0,
			};
		}
		if (unreachable(push))
		{
			return offline(dir, messages);
		}
		messages.push(`backlog: push ${attempt} of ${PUSH_ATTEMPTS} was rejected (${push.stderr.split("\n")[0]}); rebasing again`);
		if (attempt < PUSH_ATTEMPTS)
		{
			sleepMs(backoff * 2 ** (attempt - 1));
		}
	}
	throw new BacklogCommitError(`origin/main rejected the push ${PUSH_ATTEMPTS} times; the commits stay local (${unpushedCount(dir)} backlog commits unpushed): run pnpm backlog:commit again`);
}

/** The offline outcome: the commits stay local, and the count says how many wait. */
function offline(dir: string, messages: string[]): { pushed: boolean;
	unpushed: number }
{
	const unpushed = unpushedCount(dir);
	messages.push(`backlog: origin is unreachable, so the commits stay local; ${unpushed} backlog commits unpushed (pnpm backlog:commit pushes them)`);
	return {
		pushed: false,
		unpushed,
	};
}

/**
 * The tool version guard (S293 AC 8): why a writer in the product checkout `productRoot` must refuse, or undefined
 * when it may write. Fetches origin's `stage` first (`BT_STAGE_REF` names another ref, for tests, and skips the
 * fetch); a failed fetch warns through `warn` and compares with the last fetch. Each {@link GUARDED_TOOLS} file
 * must match that ref's, unless `BT_BACKLOG_TOOL_DEV=1` says this branch changes them itself.
 */
export function toolVersionProblem(productRoot: string, env: Record<string, string | undefined> = process.env,
	warn: (m: string) => void = (m) => console.error(m)): string | undefined
{
	if (env.BT_BACKLOG_TOOL_DEV === "1")
	{
		return undefined;
	}
	const ref = env.BT_STAGE_REF ?? "origin/stage";
	if (env.BT_STAGE_REF === undefined)
	{
		const fetched = git(productRoot, ["fetch", "--quiet", "--no-tags", "origin", "+refs/heads/stage:refs/remotes/origin/stage"]);
		if (fetched.status !== 0)
		{
			warn(`backlog: could not fetch origin/stage (${fetched.stderr.split("\n")[0]}), so the tools are compared with the last fetch, which may be stale`);
		}
	}
	if (git(productRoot, ["rev-parse", "--verify", "--quiet", `${ref}^{commit}`]).status !== 0)
	{
		return `there is no ${ref} to compare the backlog tools with (git fetch origin), so no record is written`;
	}
	for (const file of GUARDED_TOOLS)
	{
		if (git(productRoot, ["diff", "--quiet", ref, "--", file]).status !== 0)
		{
			return `${file} differs from ${ref}'s, and every worktree writes the one shared backlog: merge ${ref} into this branch `
				+ `(git merge ${ref}; a branch cut before an unrelated stage change to it is the usual case), or set BT_BACKLOG_TOOL_DEV=1 `
				+ "if this branch changes the backlog tools itself";
		}
	}
	return undefined;
}

/**
 * The CLI (this module's header): `guard`, or a commit of the named paths (none: push what waits). Returns the lines to
 * print; throws {@link BacklogCommitError} on a refusal (exit 1). Exported so its tests run in process.
 */
export function main(argv: string[], productRoot: string, env: Record<string, string | undefined> = process.env): string[]
{
	if (argv[0] === "guard")
	{
		const problem = toolVersionProblem(productRoot, env);
		if (problem !== undefined)
		{
			throw new BacklogCommitError(problem);
		}
		return [];
	}
	const { values, positionals } = parseArgs({
		args: argv,
		allowPositionals: true,
		options: {
			"message": {
				type: "string",
				short: "m",
			},
			"no-push": {
				type: "boolean",
				default: false,
			},
		},
	});
	return commitBacklog({
		...(values.message === undefined ? {} : {
			message: values.message,
		}),
		paths: positionals,
		noPush: values["no-push"],
		productRoot,
		env,
	}).messages;
}

if (isRunDirectly(import.meta.url))
{
	try
	{
		main(process.argv.slice(2), join(import.meta.dirname, "../..")).forEach((m) => console.log(m));
	}
	catch (error)
	{
		console.error(`backlog:commit: ${(error as Error).message}`);
		process.exitCode = 1;
	}
}
