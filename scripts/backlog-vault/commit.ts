/**
 * The one way a record reaches the backlog repository (S293 AC 8): `pnpm backlog:commit`. In the separate layout
 * (backlog-dir.ts) the records live in their own repository, written by direct commits with no pull request (owner,
 * 2026-12-02: "I think we should do the 2 repos thing. The backlog repo could be just direct commits."), so every
 * scripts/audit.sh writer ends by calling this, and never in today's layout, where records still ship in the product
 * commit with the code.
 *
 *   pnpm backlog:commit --message "<m>" [--no-push] [--lock-wait <ms>] -- <path>…   commit the named paths, then rebase, check and push
 *   pnpm backlog:commit                                          push every commit waiting (after --no-push ones)
 *   node scripts/backlog-vault/commit.ts guard                   the tool version guard alone (audit.sh, before writing)
 *
 * What it does, in order:
 * 1. Takes a lock in the backlog checkout's git directory, the way {@link withClaimsLock} locks (an atomic mkdir,
 *    claims.ts withDirLock), never `flock`, which macOS lacks, so two worktrees' writers never interleave.
 * 2. Adds only the paths it is named (relative to the backlog checkout, or absolute inside it), deletions included
 *    (`git add -A`: a folder names everything under it, so a run's pruned reports/ is staged as a deletion, S295),
 *    and commits them. A named path already gone from the working tree and the index, its deletion staged (as
 *    `git revert --no-commit` leaves a reverted record, #918), has nothing left to add and is committed as it is; one
 *    that no commit, index entry or file ever held is refused, naming it.
 * 3. Fetches origin's `main`, then runs `git rebase --autostash` onto it (so an uncommitted edit elsewhere in the
 *    shared checkout, a frame note half-written by hand, doesn't block every writer) holding the run state's claims
 *    lock (S295; claims.ts withRunsLock), so no claims.ts write lands between the stash and its apply; then the fast
 *    check (`cli.ts check --backlog-only`, AC 9) with the product checkout's own cli.ts.
 * 4. Pushes to origin's `main`, retrying a rejected push (someone pushed first) up to {@link PUSH_ATTEMPTS} times with
 *    a doubling backoff, each retry rebasing and checking again.
 *
 * With `--no-push` it stops after the commit (no rebase, check or push): the mode a run's events use (claims.ts, S295:
 * committed on every run event, pushed at its checkpoints). A later call without it pushes every commit waiting.
 * Offline (the fetch or the push can't reach origin) the commit stays local and it prints "N backlog commits
 * unpushed", exiting 0: the record is written, and the next call pushes it.
 *
 * A rebase conflict aborts the rebase and exits 1 naming the file, so the writer redoes its edit on the fresh file
 * (fragments are new files with unique names, so only a shared file such as a frame note can conflict). The checkout
 * is shared by every worktree, so a commit that can't be pushed must not stay in its way: when the conflicting commit
 * is the one this call made (the newest local commit, whatever sha a retry's rebase gave it), it is set aside on a
 * branch, `set-aside/<sha>`, and the checkout is reset to the commit before it (`git reset --keep`), so the next
 * writer's pull is clean and nothing is lost (`git -C <backlog> show set-aside/<sha>`). A failed fast check does the
 * same with this call's commit, unless the check fails without it too (the published records or an earlier waiting
 * commit), when the commit waits locally. An earlier waiting commit that conflicts is only named, with the command
 * that sets it aside.
 *
 * Tool version guard ({@link toolVersionProblem}): worktrees on different branches share one backlog checkout, so a
 * writer refuses when scripts/backlog-vault/ledger.ts or text-records.ts (the records' format) differ from the
 * last-fetched `origin/stage`'s: merge origin/stage into the branch, or set BT_BACKLOG_TOOL_DEV=1 on a branch that
 * changes those tools itself. A failed fetch compares with the last fetch, warning that it may be stale.
 */

import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import {
	isAbsolute, join, relative,
} from "node:path";
import { parseArgs } from "node:util";
import { NO_BACKLOG_MESSAGE, resolveBacklog } from "./backlog-dir.ts";
import { withDirLock, withRunsLock } from "./claims.ts";
import { isRunDirectly } from "./run-directly.ts";

/** How long a writer waits for the commit lock by default: an audit.sh writer can wait out another's push. */
export const COMMIT_LOCK_WAIT_MS = 120_000;
/**
 * How long the rebase waits for the run state's claims lock (S295): claims.ts holds it only for a quick write, so a
 * longer wait means a stuck holder, which the refusal names.
 */
export const RUNS_LOCK_WAIT_MS = 30_000;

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

/**
 * Runs git in `cwd` with hooks off (the backlog checkout has none; a global hooksPath must not run the product's), in
 * `env`: the caller's environment (CommitOptions.env, toolVersionProblem's), so what a caller sets for git (an identity,
 * GIT_CONFIG_GLOBAL) reaches every git this helper runs, as it reaches the fast check.
 */
function git(cwd: string, env: Record<string, string | undefined>, args: string[]): GitResult
{
	const r = spawnSync("git", ["-c", "core.hooksPath=/dev/null", ...args], {
		cwd,
		encoding: "utf8",
		env: env as NodeJS.ProcessEnv,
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
	/** Where a note that must not wait for the outcome goes at once (an edit moved to the stash); default stderr. */
	warn?: (m: string) => void;
	/** How long to wait for the commit lock ({@link COMMIT_LOCK_WAIT_MS} by default; claims.ts's run-state commits wait less). */
	lockWaitMs?: number;
	/** How long the rebase waits for the run state's claims lock ({@link RUNS_LOCK_WAIT_MS} by default; tests shorten it). */
	runsLockWaitMs?: number;
}

/** Local commits origin's main doesn't have (all of them when it has no such ref yet). */
function unpushedCount(dir: string, env: Record<string, string | undefined>): number
{
	const r = git(dir, env, ["rev-list", "--count", "origin/main..HEAD"]);
	return r.status === 0 ? Number(r.stdout) : Number(git(dir, env, ["rev-list", "--count", "HEAD"]).stdout || 0);
}

/**
 * The stash entry an autostash made at `tip` is (`stash@{<n>}`, the newest whose first parent is `tip`), or undefined:
 * another process's stash, pushed since, may sit above it.
 */
function autostashEntry(dir: string, env: Record<string, string | undefined>, tip: string): string | undefined
{
	const parents = git(dir, env, ["stash", "list", "--format=%P"]).stdout.split("\n");
	const n = parents.findIndex((p) => p.split(" ")[0] === tip);
	return n < 0 ? undefined : `stash@{${n}}`;
}

/** Whether a failed fetch or push couldn't reach origin at all (as opposed to being refused by it). */
function unreachable(r: GitResult): boolean
{
	return /could not read from remote|does not appear to be a git repository|unable to access|could not resolve host|connection|network|timed out/i.test(r.stderr);
}

/**
 * Commits `paths` in the backlog checkout and pushes, as the module header says. The backlog checkout is the
 * resolver's for `productRoot` (backlog-dir.ts), which must be the separate layout: in today's layout records ship
 * with the code. The fast check runs `productRoot`'s own cli.ts (fastCheck) on that backlog's ledger.
 */
export function commitBacklog(opts: CommitOptions): CommitResult
{
	const env = opts.env ?? process.env;
	const productRoot = opts.productRoot ?? join(import.meta.dirname, "../..");
	const layout = resolveBacklog(productRoot, env);
	if (layout.layout === "none")
	{
		throw new BacklogCommitError(`no backlog checkout to commit to: ${NO_BACKLOG_MESSAGE}`);
	}
	if (layout.layout !== "separate")
	{
		throw new BacklogCommitError("the records are in the product tree (today's layout, before S294's cut): they are committed with the code, not by backlog:commit");
	}
	if (layout.gitDir === undefined)
	{
		throw new BacklogCommitError(`the backlog folder ${layout.dir} is not a git checkout, so records can't be committed there: point BT_BACKLOG_DIR at a git checkout of the backlog repository, or unset it (pnpm backlog:clone makes .backlog)`);
	}
	const dir = layout.git!;
	// Held across the pull and push too: two writers rebasing in one working tree would break each other. An interrupted
	// writer's lock (Ctrl-C skips Node's finally) is refused at once, naming the command to remove it.
	return withDirLock(join(layout.gitDir, "bt-backlog-commit.lock"), () =>
	{
		const messages: string[] = [];
		let committed: string | undefined;
		let ours = false;
		if (opts.paths.length > 0)
		{
			const rel = opts.paths.map((p) => (isAbsolute(p) ? relative(dir, p) : p));
			// What git would refuse ("pathspec did not match") is decided from the repository's state, never its message:
			// a path neither on disk nor in the index has nothing to add, and is fine only when HEAD holds it (its
			// deletion is staged already, #918).
			const toAdd = rel.filter((p) => existsSync(join(dir, p)) || git(dir, env, ["ls-files", "--", p]).stdout !== "");
			const unknown = rel.filter((p) => !toAdd.includes(p) && git(dir, env, ["ls-tree", "-r", "--name-only", "HEAD", "--", p]).stdout === "");
			if (unknown.length > 0)
			{
				throw new BacklogCommitError(`no file, index entry or commit in ${dir} holds ${unknown.join(", ")}, so there is nothing to commit for it`);
			}
			const add = toAdd.length === 0 ? undefined : git(dir, env, ["add", "-A", "--", ...toAdd]);
			if (add !== undefined && add.status !== 0)
			{
				throw new BacklogCommitError(`git add failed in ${dir}: ${add.stderr}`);
			}
			// The commit's pathspec keeps only paths the index or HEAD knows: a folder on disk holding nothing git tracks (an
			// emptied runs/between/claims/, say) adds without complaint but makes `git commit -- <it>` refuse ("pathspec did
			// not match"), and it has nothing to commit anyway. Decided from the repository's state, never git's message.
			const known = rel.filter((p) => git(dir, env, ["ls-files", "--", p]).stdout !== "" || git(dir, env, ["ls-tree", "-r", "--name-only", "HEAD", "--", p]).stdout !== "");
			if (known.length > 0 && git(dir, env, ["diff", "--cached", "--quiet", "--", ...known]).status !== 0)
			{
				const c = git(dir, env, ["commit", "--quiet", "-m", opts.message ?? `records: ${rel.join(", ")}`, "--", ...known]);
				if (c.status !== 0)
				{
					throw new BacklogCommitError(`git commit failed in ${dir}: ${c.stderr}`);
				}
				committed = git(dir, env, ["rev-parse", "--short", "HEAD"]).stdout;
				ours = true;
				messages.push(`backlog: committed ${committed} (${rel.join(", ")})`);
			}
		}
		if (opts.noPush)
		{
			const unpushed = unpushedCount(dir, env);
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
			...pushWithRetries(dir, productRoot, layout.ledger!, env, messages, ours, opts.warn ?? ((m) => console.error(m)), layout.runs,
				opts.runsLockWaitMs ?? RUNS_LOCK_WAIT_MS),
			messages,
		};
	}, {
		waitMs: opts.lockWaitMs ?? COMMIT_LOCK_WAIT_MS,
		tool: "pnpm backlog:commit",
		failWhenHolderDead: true,
	});
}

/** Runs the fast check (`cli.ts check --backlog-only`) on `ledger` with the product checkout's own cli.ts; its output, or undefined when it passes. */
function fastCheck(productRoot: string, ledger: string, env: Record<string, string | undefined>): string | undefined
{
	// The product checkout's cli.ts (this file's own in production; a test fixture's copy, with its own frozen ledger's hash).
	const own = join(productRoot, "scripts/backlog-vault/cli.ts");
	const check = spawnSync("node", [existsSync(own) ? own : join(import.meta.dirname, "cli.ts"), "check", "--backlog-only", "--quiet", "--audit", ledger], {
		cwd: productRoot,
		encoding: "utf8",
		env: env as NodeJS.ProcessEnv,
	});
	return check.status === 0 ? undefined : (check.stderr || check.stdout).trim();
}

/**
 * Puts HEAD (this call's commit) on `set-aside/<sha>` and resets the checkout to the commit before it, because of
 * `why` (a rebase conflict, a failed fast check); returns the branch and how to bring the commit's files back. When git
 * refuses either step it throws saying `why` and what is true: the commit is still HEAD (a local edit to one of its
 * files blocks `reset --keep`), so nothing was set aside, and the branch it made is deleted again, so a later run's
 * printed `git branch set-aside/<sha>` works. `detail` (the fast check's output) ends such an error, so it isn't lost.
 */
function setAside(dir: string, env: Record<string, string | undefined>, why: string, detail = ""): { branch: string;
	back: string }
{
	const tail = detail === "" ? "" : `:\n${detail}`;
	const branch = `set-aside/${git(dir, env, ["rev-parse", "--short", "HEAD"]).stdout}`;
	const files = git(dir, env, ["show", "--name-only", "--format=", "HEAD"]).stdout.split("\n").filter(Boolean);
	const made = git(dir, env, ["branch", "--force", branch, "HEAD"]);
	if (made.status !== 0)
	{
		throw new BacklogCommitError(`${why}, but your commit could not be set aside (git branch ${branch}: ${made.stderr}); it is still HEAD in ${dir}, so nothing was pushed: `
			+ `fix the cause and run pnpm backlog:commit${tail}`);
	}
	const reset = git(dir, env, ["reset", "--quiet", "--keep", "HEAD~1"]);
	if (reset.status !== 0)
	{
		git(dir, env, ["branch", "--quiet", "-D", branch]);
		throw new BacklogCommitError(`${why}, but your commit could not be set aside: git reset --keep refused (${reset.stderr.split("\n")[0]}), so it is still HEAD in ${dir} `
			+ `and nothing was pushed; move the uncommitted edit to ${files.join(", ")} aside, then run pnpm backlog:commit${tail}`);
	}
	return {
		branch,
		back: `to bring it back: git -C ${dir} checkout ${branch} -- ${files.map((f) => JSON.stringify(f)).join(" ")}; or fix the cause and run the writer (audit.sh) again`,
	};
}

/**
 * Rebase, check and push, retrying a rejected push; offline leaves the commits local. `ours`: this call made the
 * newest local commit, which a conflict or a failed check sets aside (the module header).
 */
function pushWithRetries(dir: string, productRoot: string, ledger: string, env: Record<string, string | undefined>, messages: string[], ours: boolean,
	warn: (m: string) => void, runs: string, runsLockWaitMs: number): { pushed: boolean;
	unpushed: number }
{
	const backoff = Number(env.BT_BACKLOG_PUSH_BACKOFF_MS ?? 1000);
	for (let attempt = 1; attempt <= PUSH_ATTEMPTS; attempt++)
	{
		// This call's commit is always the newest local one: the tip before each rebase, whatever sha the last one gave it.
		const tip = git(dir, env, ["rev-parse", "HEAD"]).stdout;
		// Fetched outside the claims lock (it may wait on the network), rebased under it (S295): the autostash below stashes
		// every tracked file with an edit, and a run's state (run.json, findings.md, claims, pending/needs-input.md) is
		// written by claims.ts and by agents outside this helper's lock; a write landing between the stash and its apply
		// would make the apply fail and leave that write only in the stash. Under the claims lock claims.ts writes
		// nothing. No deadlock: this helper takes the commit lock, then the claims lock; claims.ts takes the claims lock
		// and releases it before it runs this helper (commitRunState, pushRunState), so it never holds the claims lock
		// while waiting for the commit lock. An agent's plain write to findings.md or a report takes no lock: such a file
		// is the coordinator's own in practice (it appends findings between steps), so the rebase rarely meets one, and
		// if it does the warning below names the stash entry holding it.
		const fetched = git(dir, env, ["fetch", "--quiet", "origin", "main"]);
		if (fetched.status !== 0)
		{
			if (unreachable(fetched))
			{
				return offline(dir, env, messages);
			}
			throw new BacklogCommitError(`git fetch origin main failed in ${dir}: ${fetched.stderr}`);
		}
		withRunsLock(runs, () =>
		{
			const stashBefore = git(dir, env, ["rev-parse", "--verify", "--quiet", "refs/stash"]).stdout;
			const pull = git(dir, env, ["rebase", "--autostash", "--quiet", "origin/main"]);
			if (pull.status !== 0)
			{
				const conflicted = git(dir, env, ["diff", "--name-only", "--diff-filter=U"]).stdout.split("\n").filter(Boolean);
				const stopped = git(dir, env, ["rev-parse", "--verify", "--quiet", "REBASE_HEAD"]).stdout;
				git(dir, env, ["rebase", "--abort"]);
				if (conflicted.length === 0)
				{
					throw new BacklogCommitError(`git rebase --autostash onto origin/main (under the run state's claims lock) failed in ${dir}: ${pull.stderr}`);
				}
				if (stopped === "")
				{
					// Unmerged files with no rebase of ours stopped on them: the checkout was left mid-merge (an earlier stash
					// pop, say). The commit is made and waits; the push needs the files resolved first.
					throw new BacklogCommitError(`the backlog checkout has unmerged files, ${conflicted.join(", ")}, so nothing was pushed: resolve them (git -C ${dir} reset --merge; `
						+ `if they came from a stash pop, the edit may be in git -C ${dir} stash list), then run pnpm backlog:commit, which pushes the commit waiting`);
				}
				if (ours && stopped === tip)
				{
					const aside = setAside(dir, env, `rebasing onto origin/main conflicts in ${conflicted.join(", ")}`);
					throw new BacklogCommitError(`rebasing onto origin/main conflicts in ${conflicted.join(", ")}: the rebase was aborted, and your commit was set aside `
						+ `as ${aside.branch}, leaving the checkout as it was before it; run pnpm backlog:pull, redo the edit on the fresh file and commit again (${aside.back})`);
				}
				const short = stopped.slice(0, 7);
				const subject = git(dir, env, ["log", "-1", "--format=%s", stopped]).stdout;
				throw new BacklogCommitError(`rebasing onto origin/main conflicts in ${conflicted.join(", ")}: the rebase was aborted; an earlier unpushed commit, ${short} `
					+ `("${subject}"), conflicts, so nothing was pushed${ours ? " and your commit waits behind it" : ""}: keep it and take it out of the line with `
					+ `git -C ${dir} branch set-aside/${short} ${stopped} && git -C ${dir} rebase --onto ${stopped}^ ${stopped}, redo its edit on the fresh file, then run pnpm backlog:commit, `
					+ "which pushes what waits");
			}
			// Whether the autostash could not be put back is read from the checkout's state, never from git's message, whose
			// wording changed between versions (2.43: "Applying autostash resulted in conflicts."; 2.56: "Your local changes
			// are stashed, however applying them resulted in conflicts."). The stash is shared by every process using this
			// checkout, so it decides nothing destructive:
			// - unmerged files after a pull that succeeded can only be the autostash's (git refuses to pull over unmerged
			//   files), so they, and only they, lead to the reset below;
			// - a stash entry made during the pull whose first parent is this attempt's tip looks like a kept autostash, but
			//   on a pull that rebased nothing another process's `git stash push` looks the same, so it only warns, naming
			//   the entry; nothing is reset.
			const unmergedAfterPull = git(dir, env, ["diff", "--name-only", "--diff-filter=U"]).stdout.split("\n").filter(Boolean);
			const stashAfter = git(dir, env, ["rev-parse", "--verify", "--quiet", "refs/stash"]).stdout;
			const autostashKept = stashAfter !== "" && stashAfter !== stashBefore && git(dir, env, ["rev-parse", "--verify", "--quiet", "refs/stash^1"]).stdout === tip;
			const entry = unmergedAfterPull.length > 0 || autostashKept ? autostashEntry(dir, env, tip) : undefined;
			const stashed = entry === undefined ? [] : git(dir, env, ["stash", "show", "--name-only", entry]).stdout.split("\n").filter(Boolean);
			const where = entry === undefined ? `its stash (git -C ${dir} stash list)` : `its stash, ${entry} (git -C ${dir} stash show -p ${entry})`;
			const files = stashed.length > 0 ? ` (${stashed.join(", ")})` : "";
			if (unmergedAfterPull.length > 0)
			{
				// The stash's edits conflicted with what came in: git left files unmerged (with markers every reader would read,
				// or, for a file the other side deleted, not in HEAD at all) and the stash's other edits applied and staged.
				// `reset --merge` puts every file back to HEAD, so the autostash, which git keeps, is the only copy of those
				// edits. Assumed safe here: an unmerged file proves the autostash was applied over this tree, and it had just
				// taken every dirty tracked change. Since S295 writers also edit tracked files (a run's journal, findings.md,
				// claims), but claims.ts makes none of those edits while the rebase holds the claims lock, so what the reset
				// puts back to HEAD was in the stash, not written after it.
				const reset = git(dir, env, ["reset", "--quiet", "--merge"]);
				if (reset.status !== 0)
				{
					const unmerged = git(dir, env, ["diff", "--name-only", "--diff-filter=U"]).stdout.split("\n").filter(Boolean);
					throw new BacklogCommitError(`the backlog checkout is left with unmerged files, ${unmerged.join(", ")}, after putting back stashed edits (${reset.stderr.split("\n")[0]}): `
						+ `resolve them (git -C ${dir} reset --merge), the edits being in git -C ${dir} stash list, then run pnpm backlog:commit, which pushes the commit waiting`);
				}
				// Printed at once (not with the outcome's messages, so it is said once), since the call may still fail later.
				warn(`backlog: uncommitted edits in ${dir}${files} could not be put back after the rebase, so those files hold `
					+ `the committed text (or are gone, where the other side deleted them); the edits are now only in ${where}`);
			}
			else if (autostashKept)
			{
				// Never reset here: the entry may be another process's, and what the working tree holds may be its edits.
				warn(`backlog: uncommitted edits in ${dir}${files} may not have been put back after the rebase: they are safe in ${where}, and the working tree may `
					+ "hold part of them; nothing was reset");
			}
		}, runsLockWaitMs);
		const failed = fastCheck(productRoot, ledger, env);
		if (failed !== undefined)
		{
			if (!ours)
			{
				throw new BacklogCommitError(`the fast check failed, so nothing was pushed:\n${failed}`);
			}
			const aside = setAside(dir, env, "the fast check failed with your commit", failed);
			if (fastCheck(productRoot, ledger, env) === undefined)
			{
				throw new BacklogCommitError(`the fast check failed with your commit, so nothing was pushed and it was set aside as ${aside.branch}; `
					+ `fix the record and commit again (${aside.back}):\n${failed}`);
			}
			// Put it back: it isn't the cause. The branch goes only once the reset has worked, so the commit always has a ref.
			const back = git(dir, env, ["reset", "--quiet", "--keep", aside.branch]);
			if (back.status !== 0)
			{
				const touched = git(dir, env, ["show", "--name-only", "--format=", aside.branch]).stdout.split("\n").filter(Boolean);
				throw new BacklogCommitError(`the fast check fails without your commit too, so nothing was pushed, and your commit is kept as ${aside.branch} `
					+ `(putting it back as HEAD failed: ${back.stderr.split("\n")[0]}): move the uncommitted edit to ${touched.join(", ")} aside, then `
					+ `git -C ${dir} reset --keep ${aside.branch}; fix the records the check names below, then run pnpm backlog:commit:\n${failed}`);
			}
			git(dir, env, ["branch", "--quiet", "-D", aside.branch]);
			throw new BacklogCommitError("the fast check fails without your commit too (the published records or an earlier unpushed commit), so nothing was pushed "
				+ `and your commit waits locally: fix the records the check names below (git -C ${dir} log origin/main..HEAD lists what waits), then run pnpm backlog:commit, `
				+ `which pushes it:\n${failed}`);
		}
		// A test seam: run before each push attempt, so a test can push a competing commit first.
		if (env.BT_BACKLOG_COMMIT_BEFORE_PUSH)
		{
			spawnSync("sh", ["-c", env.BT_BACKLOG_COMMIT_BEFORE_PUSH], {
				stdio: "ignore",
			});
		}
		const push = git(dir, env, ["push", "--quiet", "origin", "HEAD:main"]);
		if (push.status === 0)
		{
			git(dir, env, ["fetch", "--quiet", "origin", "main"]);
			messages.push("backlog: pushed to origin/main");
			return {
				pushed: true,
				unpushed: 0,
			};
		}
		if (unreachable(push))
		{
			return offline(dir, env, messages);
		}
		messages.push(`backlog: push ${attempt} of ${PUSH_ATTEMPTS} was rejected (${push.stderr.split("\n")[0]}); rebasing again`);
		if (attempt < PUSH_ATTEMPTS)
		{
			sleepMs(backoff * 2 ** (attempt - 1));
		}
	}
	throw new BacklogCommitError(`origin/main rejected the push ${PUSH_ATTEMPTS} times; the commits stay local (${unpushedCount(dir, env)} backlog commits unpushed): run pnpm backlog:commit again`);
}

/** The offline outcome: the commits stay local, and the count says how many wait. */
function offline(dir: string, env: Record<string, string | undefined>, messages: string[]): { pushed: boolean;
	unpushed: number }
{
	const unpushed = unpushedCount(dir, env);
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
		const fetched = git(productRoot, env, ["fetch", "--quiet", "--no-tags", "origin", "+refs/heads/stage:refs/remotes/origin/stage"]);
		if (fetched.status !== 0)
		{
			warn(`backlog: could not fetch origin/stage (${fetched.stderr.split("\n")[0]}), so the tools are compared with the last fetch, which may be stale`);
		}
	}
	if (git(productRoot, env, ["rev-parse", "--verify", "--quiet", `${ref}^{commit}`]).status !== 0)
	{
		return `there is no ${ref} to compare the backlog tools with (git fetch origin), so no record is written`;
	}
	for (const file of GUARDED_TOOLS)
	{
		if (git(productRoot, env, ["diff", "--quiet", ref, "--", file]).status !== 0)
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
			"lock-wait": {
				type: "string",
			},
		},
	});
	// `--lock-wait <ms>`: claims.ts's run-state commits wait less than a writer for the commit lock (S295).
	// Digits only: Number("") is 0, so an empty value would mean no wait at all.
	const wait = values["lock-wait"] === undefined ? undefined : Number(values["lock-wait"]);
	if (wait !== undefined && !/^[0-9]+$/.test(values["lock-wait"]!))
	{
		throw new BacklogCommitError(`--lock-wait takes milliseconds, a whole number, not '${values["lock-wait"]}'`);
	}
	return commitBacklog({
		...(values.message === undefined ? {} : {
			message: values.message,
		}),
		paths: positionals,
		noPush: values["no-push"],
		...(wait === undefined ? {} : {
			lockWaitMs: wait,
		}),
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
