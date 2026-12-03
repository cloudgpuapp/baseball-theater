/**
 * The finishing gate's stamp (S222): what a passing full `pnpm verify` checked, so the commit that follows
 * it can skip rerunning the same tests (scripts/backlog-vault/pre-commit-tests.ts).
 *
 * What is hashed: a manifest of the working tree, one entry per file git lists as tracked or untracked and
 * not ignored (`git ls-files --cached --others --exclude-standard`) that exists on disk: its path, its mode
 * as git would record it (100644, 100755 for an executable, 120000 for a symlink) and the content hash
 * (SHA-256) of its bytes (a symlink's target). An edit, an added file and a deleted file each change the
 * manifest, and so the one SHA-256 hash taken over it. Staging doesn't: a file counts the same whether it is
 * in the index or not, so the tree the gate saw and the tree the commit stages compare equal.
 *
 * When it is written: scripts/verify.sh calls `begin` before a full run (`pnpm verify --all`, or `--full` /
 * BT_VERIFY_FULL=1) and `end` after it. `begin` removes any stamp and records the manifest; `end` writes the
 * stamp (the manifest, its hash, the mode and the time) only when the run exited 0 and the manifest taken
 * again matches the first, so a file changed while the gate ran, by anyone, leaves no stamp. A narrowed
 * `pnpm verify` never calls either, so it never writes or removes one, and a failed full run leaves none.
 * The stamp is `bt-verify-stamp.json` in the worktree's own git directory (`git rev-parse --absolute-git-dir`,
 * `.git/worktrees/<name>/` in a worktree), never a tracked or shared file, so one worktree's stamp never
 * reaches another.
 *
 * What difference the hook allows ({@link compareToStamp}): none, except the completion fragment of the item
 * the branch is named for (`story/S<N>`, `bug/B<N>`), added after the gate: a file under docs/v3/audit/ that
 * `isOwnRecord` (scripts/backlog-vault/claims.ts) names as the item's own record and whose kind is
 * `completed` (`<stamp>-<ID>-completed.md`), the one ledger fragment `scripts/audit.sh story` writes after its
 * gate (its snapshot comes before the gate, so it is in the stamp). Any other own record added later (an
 * edit or create text record, a design entry) was never read by the gate's backlog:check and text-record
 * tests, so it runs them. Added only, never changed or deleted, and on any other branch nothing.
 *
 * Why the skip is safe: the full graph the gate has just run holds every test the hook would select, run on
 * these same file contents. The one allowance is the completion fragment audit.sh writes from the gate's own
 * result, a new file of the item's own beside the entries the gate's backlog:check and ledger tests read;
 * the stamp itself can only match a tree identical to the one it checked, in its own worktree. CI still runs
 * the change, that fragment included, on its pull request, and every task fresh on `stage` (ADR-030).
 */
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import {
	existsSync, lstatSync, readFileSync, readlinkSync, rmSync, writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { isOwnRecord } from "./claims.ts";
import { isRunDirectly } from "./run-directly.ts";

/** One file of the working tree: path from the root, git-style mode, SHA-256 of its content. */
export interface ManifestEntry
{
	path: string;
	mode: string;
	hash: string;
}

/** Which full run wrote a stamp: `pnpm verify --all` (cache read) or `--full` / BT_VERIFY_FULL=1 (fresh). */
export type GateMode = "all" | "full";

/** What a passing full gate checked (see the module comment). */
export interface Stamp
{
	hash: string;
	mode: GateMode;
	time: string;
	manifest: ManifestEntry[];
}

/** The stamp's file name inside the worktree's git directory. */
export const STAMP_FILE = "bt-verify-stamp.json";

function git(root: string, args: string[]): string
{
	return execFileSync("git", args, {
		cwd: root,
		encoding: "utf8",
		stdio: ["ignore", "pipe", "pipe"],
		maxBuffer: 64 * 1024 * 1024,
	});
}

/**
 * The working tree's manifest, sorted by path. NUL-separated listing, so no path is quoted. A tracked file
 * deleted from disk is left out, exactly as if it were `git rm`ed, so both read as the same deletion.
 */
export function treeManifest(root: string): ManifestEntry[]
{
	const paths = [...new Set(git(root, ["ls-files", "-z", "--cached", "--others", "--exclude-standard"]).split("\0").filter(Boolean))].sort();
	const entries: ManifestEntry[] = [];
	for (const path of paths)
	{
		const full = join(root, path);
		let stat;
		try { stat = lstatSync(full); }
		catch { continue; }
		if (stat.isSymbolicLink())
		{
			entries.push({
				path,
				mode: "120000",
				hash: sha256(readlinkSync(full)),
			});
		}
		else if (stat.isFile())
		{
			entries.push({
				path,
				mode: (stat.mode & 0o111) !== 0 ? "100755" : "100644",
				hash: sha256(readFileSync(full)),
			});
		}
		else
		{
			// A gitlink (a nested repository) or other non-file: its presence is all a test could see here.
			entries.push({
				path,
				mode: "160000",
				hash: "",
			});
		}
	}
	return entries;
}

function sha256(data: string | Buffer): string
{
	return createHash("sha256").update(data).digest("hex");
}

/** The one hash over a manifest: one `<mode> <hash> <path>` line per entry, in order. */
export function manifestHash(manifest: ManifestEntry[]): string
{
	return sha256(manifest.map((e) => `${e.mode} ${e.hash} ${e.path}\n`).join(""));
}

/** Where this worktree's stamp lives: its own git directory, never the shared common one. */
export function stampPath(root: string): string
{
	return join(git(root, ["rev-parse", "--absolute-git-dir"]).trim(), STAMP_FILE);
}

/** The worktree's stamp, or undefined when there is none or it can't be read. */
export function readStamp(root: string): Stamp | undefined
{
	const path = stampPath(root);
	if (!existsSync(path)) return undefined;
	try
	{
		const stamp = JSON.parse(readFileSync(path, "utf8")) as Partial<Stamp>;
		// A stamp of another shape (hand-edited, an older format) is no stamp: the tests run.
		const valid = typeof stamp.hash === "string" && (stamp.mode === "all" || stamp.mode === "full") && typeof stamp.time === "string"
			&& Array.isArray(stamp.manifest) && stamp.manifest.every((e) => typeof e?.path === "string" && typeof e.mode === "string" && typeof e.hash === "string")
			&& manifestHash(stamp.manifest) === stamp.hash;
		return valid ? stamp as Stamp : undefined;
	}
	catch { return undefined; }
}

/** A full gate starts: removes any stamp and saves the tree's manifest to `startFile` for {@link endGate}. */
export function beginGate(root: string, startFile: string): void
{
	rmSync(stampPath(root), {
		force: true,
	});
	writeFileSync(startFile, JSON.stringify(treeManifest(root)));
}

/**
 * A full gate ended with `status`: writes the stamp when it passed and the tree still matches the manifest
 * {@link beginGate} saved; otherwise leaves none. Returns what it did, for verify.sh to print.
 */
export function endGate(root: string, startFile: string, mode: GateMode, status: number, now: Date = new Date()): string
{
	const path = stampPath(root);
	rmSync(path, {
		force: true,
	});
	if (status !== 0) return "no stamp: the run failed";
	let start: ManifestEntry[];
	try { start = JSON.parse(readFileSync(startFile, "utf8")) as ManifestEntry[]; }
	catch { return "no stamp: the start manifest is missing"; }
	const manifest = treeManifest(root);
	const hash = manifestHash(manifest);
	if (manifestHash(start) !== hash) return "no stamp: a file changed while the run ran";
	const stamp: Stamp = {
		hash,
		mode,
		time: now.toISOString(),
		manifest,
	};
	writeFileSync(path, `${JSON.stringify(stamp)}\n`);
	return `stamped ${hash.slice(0, 12)} (${mode})`;
}

/** The item a branch is named for (`story/S<N>` → S<N>, `bug/B<N>` → B<N>), or undefined. */
export function itemOfBranch(branch: string): string | undefined
{
	const m = /^(?:story\/(S[0-9]+)|bug\/(B[0-9]+))$/.exec(branch);
	return m ? m[1] ?? m[2] : undefined;
}

/**
 * Whether `current` is the stamped tree, allowing only `item`'s completion fragment added since under
 * docs/v3/audit/ (an own record, isOwnRecord, of kind `completed`). Returns the first difference that rules a
 * skip out, or the files allowed.
 */
export function compareToStamp(stamp: Stamp, current: ManifestEntry[], item: string | undefined): { match: true;
	allowed: string[] } | { match: false;
		reason: string }
{
	const before = new Map(stamp.manifest.map((e) => [e.path, e]));
	const now = new Map(current.map((e) => [e.path, e]));
	for (const [path, e] of before)
	{
		const c = now.get(path);
		if (!c) return {
			match: false,
			reason: `${path} was deleted`,
		};
		if (c.mode !== e.mode || c.hash !== e.hash) return {
			match: false,
			reason: `${path} changed`,
		};
	}
	const allowed: string[] = [];
	for (const path of now.keys())
	{
		if (before.has(path)) continue;
		if (item && path.startsWith("docs/v3/audit/") && isOwnRecord(item, path) && path.endsWith(`-${item}-completed.md`))
		{
			allowed.push(path);
			continue;
		}
		return {
			match: false,
			reason: `${path} was added`,
		};
	}
	return {
		match: true,
		allowed,
	};
}

/**
 * The hook's question: may it skip its tests? Reads the stamp, the tree's manifest and the branch. Returns
 * the line to print on a skip, or why not.
 */
export function stampSkip(root: string): { skip: true;
	line: string } | { skip: false;
		reason: string }
{
	let stamp: Stamp | undefined;
	let current: ManifestEntry[];
	try
	{
		stamp = readStamp(root);
		if (!stamp) return {
			skip: false,
			reason: "no finishing-gate stamp",
		};
		current = treeManifest(root);
	}
	catch (error)
	{
		// Anything unreadable means the tests run, never a skip.
		return {
			skip: false,
			reason: `the stamp could not be checked (${String(error)})`,
		};
	}
	let branch = "";
	try { branch = git(root, ["symbolic-ref", "--quiet", "--short", "HEAD"]).trim(); }
	catch { /* a detached HEAD is named for no item */ }
	const result = compareToStamp(stamp, current, itemOfBranch(branch));
	if (!result.match) return {
		skip: false,
		reason: result.reason,
	};
	const extra = result.allowed.length > 0 ? `, plus ${result.allowed.length} own completion fragment(s) added after it` : "";
	return {
		skip: true,
		line: `pre-commit tests: skipped, the working tree matches the passing finishing gate's stamp ${stamp.hash.slice(0, 12)} (pnpm verify ${stamp.mode === "full" ? "--full" : "--all"}, ${stamp.time})${extra}`,
	};
}

// `node scripts/backlog-vault/verify-stamp.ts begin <start file>` / `end <start file> <all|full> <exit status>`, from the
// repository root (scripts/verify.sh).
if (isRunDirectly(import.meta.url))
{
	const [command, startFile, ...rest] = process.argv.slice(2);
	const root = process.cwd();
	if (command === "begin" && startFile)
	{
		beginGate(root, startFile);
	}
	else if (command === "end" && startFile && (rest[0] === "all" || rest[0] === "full") && rest[1] !== undefined)
	{
		console.log(`pnpm verify: ${endGate(root, startFile, rest[0], Number(rest[1]))}`);
	}
	else
	{
		console.error("usage: node scripts/backlog-vault/verify-stamp.ts begin <start file> | end <start file> <all|full> <status>");
		process.exit(2);
	}
}
