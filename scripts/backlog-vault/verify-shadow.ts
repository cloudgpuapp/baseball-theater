/**
 * The precise gate, and the shadow run that tries it beside every finishing gate (S226; owner, 2026-11-28, asked
 * "Should I create the speed review's tooling stories T1–T7 in the backlog?": "Yes, all seven"; this is T5). It
 * gathers the evidence for a decision that is the owner's: whether the finishing gate (`pnpm verify --all`, ADR-030
 * rule 8; owner, 2026-11-26: "Full suite, cached") could check only what a change reaches. Until then
 * the full gate alone decides: the shadow's exit never reaches the gate's, its stamp or CI.
 *
 * **The precise gate**, for the change `pnpm verify` sees (every file that differs from the merge base with `stage`,
 * committed, uncommitted and untracked alike, verify-plan.ts changedFiles): the lint and type-check tasks a narrowed
 * `pnpm verify` runs for that change (verify-plan.ts plan's filters: the changed units, their dependents and the units
 * whose tasks declare a changed file), the root tasks (`dup:check`, `format:md`; `backlog:check` left the graph at S294), and only the test
 * files the commit hook's selection picks (test-selection.ts selectTests), run by Vitest with no coverage. Its turbo
 * tasks read the local cache but never write it (`--cache=local:r`), so running it first never makes the full gate
 * replay what it would have run. What it leaves to the full gate and CI: coverage floors (law L6), builds and the size
 * budget, functions' workerd suite, the orphan run of the law tests a narrowed `pnpm verify` adds for a file in no unit,
 * and any test that reads from disk a file no selection rule names. A miss the trial finds is that evidence. Its parts
 * share one time limit, 15 minutes unless `BT_VERIFY_SHADOW_TIMEOUT` names another in seconds: a part still running
 * then is killed and recorded as failed, timed out, so the full gate still starts; the killed child is `pnpm`, so
 * turbo, its tasks and any Vitest workers keep running as orphans until they finish (ioWith).
 *
 *   node scripts/backlog-vault/verify-shadow.ts precise     run it alone: prints its selection, exits nonzero when a part
 *                                                         fails (it queues for the verify lock unless it holds it)
 *   node scripts/backlog-vault/verify-shadow.ts report      where the trial stands, from the ledger (ledger.ts)
 *
 * **The shadow run** (scripts/verify.sh, only around a `--all` gate, never under GitHub Actions, off with
 * `BT_VERIFY_SHADOW=0`): `begin <file>` runs the precise gate, its output going to `bt-verify-shadow.log` in the
 * worktree's own git directory, and saves its result to `<file>`; the full graph runs; `end <file> <full exit> <full
 * start ms>` reads the full run's failing tasks from its Turborepo run summary, flags a miss or a disagreement
 * (shadow-result.ts), appends the result to `bt-verify-shadow.jsonl` in the same git directory (never a file of the
 * tree, so the S222 stamp's manifests match), and, under `/run-backlog` (a run open where backlog-dir.ts runState looks),
 * logs it as the item's `shadow` event (`claims.ts run event shadow <ID> --result <json>`). Both always exit 0 unless
 * called wrongly (exit 2): whatever fails once called rightly is said and passed over. It never calls `pnpm verify`
 * (a full one's `stamp_begin` would remove the gate's stamp): it runs Turborepo and Vitest itself, with
 * `BT_VERIFY_FULL` unset, inside the gate's hold on the verify lock
 * (`BT_VERIFY_LOCK_HELD`). `rows <ID>` prints the log's results for an item as `Shadow gate` rows, its failed gates'
 * first, for `scripts/audit.sh story`'s completion fragment, so a failed gate's result outlives the fix that follows.
 */
import {
	spawnSync, type SpawnSyncOptionsWithStringEncoding, type SpawnSyncReturns,
} from "node:child_process";
import {
	appendFileSync, existsSync, readdirSync, readFileSync, statSync, writeFileSync,
} from "node:fs";
import {
	dirname, join, resolve,
} from "node:path";
import { ledgerPathFor, runState } from "./backlog-dir.ts";
import { type LedgerEntry, readLedger } from "./ledger.ts";
import { isRunDirectly } from "./run-directly.ts";
import {
	parseShadowResult, shadowFlags, shadowRow, shadowSummary, type ShadowResult, type ShadowSelection,
} from "./shadow-result.ts";
import {
	readWorkspace, selectTests, testCommand, type TestRun, withDependents,
} from "./test-selection.ts";
import {
	changedFiles, plan, type TurboConfig, type Unit,
} from "./verify-plan.ts";
import { itemOfBranch } from "./verify-stamp.ts";

/** The root tasks every non-empty `pnpm verify` reaches (it always filters `//`), each replayed unless its inputs changed. */
export const ROOT_TASKS = ["dup:check", "format:md"];
/** Pull requests the trial observes before its result goes to the owner (S226 AC 5). */
export const TRIAL_SIZE = 20;
/** The shadow results, one JSON line each, in the worktree's own git directory. */
export const SHADOW_LOG = "bt-verify-shadow.jsonl";
/** The newest shadow run's precise-gate output, in the same directory. */
export const SHADOW_OUTPUT = "bt-verify-shadow.log";

/** What the precise gate runs for a change: the narrowed plan's mode and filters, the units linted and type-checked, the root tasks and the test runs. */
export interface PrecisePlan
{
	mode: "none" | "all" | "narrow";
	filters: string[];
	units: string[];
	rootTasks: string[];
	tests: TestRun[];
}

/**
 * The precise gate's plan for `changed` (see the module comment): nothing for no change; every unit's lint and type
 * check and the root tasks for a toolchain change (verify-plan.ts plan's `all`); else the units its filters reach
 * (`...<unit>` is the unit and its dependents) and the root tasks. The tests are the shared selection's either way.
 */
export function precisePlan(changed: string[], units: Unit[], turbo: TurboConfig): PrecisePlan
{
	const p = plan(turbo, units, changed, false);
	if (p.mode === "none") return {
		mode: "none",
		filters: [],
		units: [],
		rootTasks: [],
		tests: [],
	};
	const tests = selectTests(changed, units, turbo);
	if (p.mode === "all") return {
		mode: "all",
		filters: [],
		units: units.map((u) => u.name),
		rootTasks: ROOT_TASKS,
		tests,
	};
	const reached = new Set<string>();
	for (const f of p.filters)
	{
		const name = f.replace(/^\.\.\./, "");
		const unit = units.find((u) => u.name === name);
		if (!unit) continue;
		for (const u of f.startsWith("...") ? withDependents(unit, units) : [unit]) reached.add(u.name);
	}
	return {
		mode: "narrow",
		filters: p.filters,
		units: units.filter((u) => reached.has(u.name)).map((u) => u.name),
		// A narrowed plan always filters `//` (verify-plan.ts plan), so the root tasks are always in it.
		rootTasks: ROOT_TASKS,
		tests,
	};
}

/** The selection as a result records it: test runs as `<unit name> <full suite|related>`. */
export function selectionOf(p: PrecisePlan, testFiles: number): ShadowSelection
{
	return {
		mode: p.mode,
		units: p.units,
		rootTasks: p.rootTasks,
		tests: p.tests.map((t) => `${t.unit.name} ${t.mode === "full" ? "full suite" : "related"}`),
		testFiles,
	};
}

/** What the precise gate prints before it runs: the change, then what it selected and what it leaves out. */
export function describePlan(changed: number, p: PrecisePlan): string[]
{
	if (p.mode === "none") return [`precise gate: ${changed} changed file(s) against the merge base with stage; nothing to run`];
	return [
		`precise gate: ${changed} changed file(s) against the merge base with stage; mode ${p.mode}`,
		`precise gate: lint and typecheck in ${p.units.join(", ") || "no unit"}; root tasks ${p.rootTasks.join(", ")}`,
		`precise gate: tests ${p.tests.map((t) => `${t.unit.dir} (${t.mode === "full" ? "full suite" : `related to ${t.files.length} file(s)`})`).join(", ") || "none"}`,
		"precise gate: no coverage floors (law L6), build or size: the full gate and CI check those",
	];
}

/**
 * How the precise gate runs a command: its exit status and its output (stdout and stderr), or streamed with `inherit`.
 * Given `timeoutMs` (a positive whole number), a command still running then is killed and answers `timedOut`.
 */
export interface ShadowIo
{
	run(cmd: string, args: string[], opts: { cwd: string;
		env: NodeJS.ProcessEnv;
		inherit?: boolean;
		timeoutMs?: number }): { status: number;
		output: string;
		timedOut?: boolean };
	now(): number;
	log(line: string): void;
}

/** The part of `spawnSync` the real io calls, so a test can stand in for it. */
export type SpawnFn = (cmd: string, args: string[], opts: SpawnSyncOptionsWithStringEncoding) => SpawnSyncReturns<string>;

/**
 * The real io over `spawn` (node's `spawnSync` unless a test passes another). A timeout kills the direct child with
 * SIGKILL: `spawnSync` then closes its ends of the child's pipes and waits only for that child, so a child that ignored
 * SIGTERM can't block it. The children stay in the gate's process group (never detached), so a Ctrl-C or a signal to
 * a worker's group still reaches them all. The killed child is `pnpm`: turbo, its tasks and any Vitest workers under it
 * keep running as orphans until they finish. The timeout only keeps the gate from waiting forever; stopping that tree
 * needs an asynchronous spawn that forwards signals, which the shadow doesn't do.
 */
export function ioWith(spawn: SpawnFn): ShadowIo
{
	return {
		run(cmd, args, opts)
		{
			const r = spawn(cmd, args, {
				cwd: opts.cwd,
				env: opts.env,
				encoding: "utf8",
				maxBuffer: 256 * 1024 * 1024,
				stdio: opts.inherit ? "inherit" : "pipe",
				...opts.timeoutMs !== undefined ? {
					timeout: opts.timeoutMs,
					killSignal: "SIGKILL" as const,
				} : {},
			});
			return {
				status: r.status ?? 1,
				output: `${r.stdout ?? ""}${r.stderr ?? ""}`,
				timedOut: (r.error as NodeJS.ErrnoException | undefined)?.code === "ETIMEDOUT",
			};
		},
		now: () => Date.now(),
		log: (line) => console.log(line),
	};
}

const realIo = ioWith(spawnSync);

/** The precise gate's default time limit: 15 minutes, all its parts together (a hang holds the shared verify lock that long). */
export const PRECISE_TIMEOUT_S = 900;

/** The precise gate's time limit in ms: `BT_VERIFY_SHADOW_TIMEOUT` (whole seconds, above 0), else {@link PRECISE_TIMEOUT_S}. */
export function preciseTimeoutMs(env: NodeJS.ProcessEnv): number
{
	const s = env.BT_VERIFY_SHADOW_TIMEOUT ?? "";
	return (/^\d+$/.test(s) && Number(s) > 0 ? Number(s) : PRECISE_TIMEOUT_S) * 1000;
}

/** The environment the precise gate's commands get: the caller's, without `BT_VERIFY_FULL` (a full `pnpm verify` switch). */
export function preciseEnv(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv
{
	const out = {
		...env,
	};
	delete out.BT_VERIFY_FULL;
	return out;
}

// eslint-disable-next-line no-control-regex -- Vitest colours its summary when it thinks it has a terminal.
const ANSI = /\u001b\[[0-9;]*m/g;

/** The test files Vitest reports it ran: the sum of every `Test Files … (<n>)` summary in its output. */
export function countTestFiles(output: string): number
{
	return [...output.replace(ANSI, "").matchAll(/Test Files\s[^\n]*?\((\d+)\)/g)].reduce((n, m) => n + Number(m[1]), 0);
}

/**
 * Runs the precise gate's plan under `root`: one `turbo run lint typecheck <root tasks>` with the plan's filters,
 * reading the cache but never writing it, then each test run's Vitest command (dot reporter, no coverage). Every part
 * runs, so a result names all that failed. `out` takes each command's output. All the parts share one time limit
 * ({@link preciseTimeoutMs}): a part still running at it is killed and recorded as `<part> (timed out)`, and a part
 * reached after it is not started and is recorded as `<part> (not run: …)`, so a hang never keeps the full gate from
 * starting (see {@link ioWith} for what a kill leaves running).
 */
export function runPrecise(root: string, p: PrecisePlan, env: NodeJS.ProcessEnv, io: ShadowIo, out: (text: string) => void): { exit: number;
	ms: number;
	failed: string[];
	testFiles: number }
{
	const start = io.now();
	const limit = preciseTimeoutMs(env);
	const deadline = start + limit;
	const failed: string[] = [];
	let testFiles = 0;
	const childEnv = preciseEnv(env);
	/** Runs one part within what is left of the limit and returns its output, or records it not run (undefined). */
	const part = (label: string, args: string[], cwd: string): string | undefined =>
	{
		// spawnSync reads a timeout of 0 as none, so a part never starts with nothing left.
		const left = Math.ceil(deadline - io.now());
		if (left <= 0)
		{
			failed.push(`${label} (not run: the precise gate's ${limit / 1000} s ran out)`);
			return undefined;
		}
		const r = io.run("pnpm", args, {
			cwd,
			env: childEnv,
			timeoutMs: left,
		});
		out(r.output);
		if (r.timedOut) failed.push(`${label} (timed out)`);
		else if (r.status !== 0) failed.push(label);
		return r.output;
	};
	if (p.mode !== "none")
	{
		const args = ["exec", "turbo", "run", "lint", "typecheck", ...ROOT_TASKS, ...p.filters.map((f) => `--filter=${f}`), "--cache=local:r", "--concurrency=50%", "--output-logs=errors-only"];
		out(`precise gate: turbo run lint typecheck ${ROOT_TASKS.join(" ")}${p.filters.map((f) => ` --filter=${f}`).join("")}\n`);
		part("turbo", args, root);
	}
	const workers = env.BT_VITEST_MAX_WORKERS ? [`--maxWorkers=${env.BT_VITEST_MAX_WORKERS}`] : [];
	for (const run of p.tests)
	{
		const c = testCommand(run, root, ["--reporter=dot", ...workers]);
		out(`precise gate: ${c.label} (${c.mode})\n`);
		testFiles += countTestFiles(part(c.label, ["exec", ...c.args], c.cwd) ?? "");
	}
	return {
		exit: failed.length > 0 ? 1 : 0,
		ms: io.now() - start,
		failed,
		testFiles,
	};
}

function git(root: string, args: string[]): string
{
	return spawnSync("git", args, {
		cwd: root,
		encoding: "utf8",
	}).stdout.trim();
}

/** The worktree's own git directory (`.git/worktrees/<name>/` in a worktree), where the stamp and the shadow log live. */
export function gitDir(root: string): string
{
	return git(root, ["rev-parse", "--absolute-git-dir"]);
}

/** What `begin` saves for `end`: the precise gate's exit, time, failed parts and selection. */
interface PreciseRecord
{
	exit: number;
	ms: number;
	failed: string[];
	selection: ShadowSelection;
}

/**
 * The shadow's first half (verify.sh, before the full graph): runs the precise gate on the change, its output to the
 * git directory's {@link SHADOW_OUTPUT}, and saves its record to `outFile`. With no merge base to compare against it
 * saves nothing, and `end` records nothing.
 */
export function shadowBegin(root: string, outFile: string, env: NodeJS.ProcessEnv, io: ShadowIo): void
{
	writeFileSync(outFile, "");
	let changed: string[];
	try
	{
		changed = changedFiles(root);
	}
	catch
	{
		io.log("pnpm verify: shadow gate skipped: no merge base with stage to narrow against");
		return;
	}
	const { units, turbo } = readWorkspace(root);
	const p = precisePlan(changed, units, turbo);
	const output = join(gitDir(root), SHADOW_OUTPUT);
	writeFileSync(output, `${describePlan(changed.length, p).join("\n")}\n`);
	const r = runPrecise(root, p, env, io, (text) => appendFileSync(output, text));
	const record: PreciseRecord = {
		exit: r.exit,
		ms: r.ms,
		failed: r.failed,
		selection: selectionOf(p, r.testFiles),
	};
	writeFileSync(outFile, JSON.stringify(record));
	io.log(`pnpm verify: shadow gate (the precise gate, S226) exit ${r.exit} in ${Math.round(r.ms / 1000)} s; its output is ${output}; the full gate alone decides`);
}

/** One failing task of the full graph: its ID and the failing test files its log names. */
export interface FullFailure
{
	task: string;
	files: string[];
}

/** The test files a Vitest log reports failing (`FAIL <file>`), in order, once each. */
export function failingTestFiles(log: string): string[]
{
	return [...new Set([...log.replace(ANSI, "").matchAll(/\bFAIL\s+(\S+\.(?:test|spec)\.[cm]?[jt]sx?)\b/g)].map((m) => m[1]!))];
}

/**
 * The full graph's failing tasks, from the newest Turborepo run summary (`.turbo/runs/*.json`) written since `since`
 * (epoch ms): each task whose exit code is nonzero, with the failing test files its log names. Empty with no summary;
 * undefined when the folder or the newest summary can't be read (a truncated file, a summary removed while it looked),
 * so a failed gate's result is still recorded (AC 4), with its failing tasks not recorded. A summary that vanishes
 * between the listing and its `stat` is passed over.
 */
export function fullFailures(root: string, since: number): FullFailure[] | undefined
{
	const dir = join(root, ".turbo", "runs");
	if (!existsSync(dir)) return [];
	try
	{
		const times = readdirSync(dir).filter((f) => f.endsWith(".json")).flatMap((f) =>
		{
			try
			{
				return [{
					path: join(dir, f),
					ms: statSync(join(dir, f)).mtimeMs,
				}];
			}
			catch { return []; }
		});
		const newest = times.filter((t) => t.ms >= since).sort((a, b) => b.ms - a.ms)[0];
		if (!newest) return [];
		const summary = JSON.parse(readFileSync(newest.path, "utf8")) as { tasks?: { taskId: string;
			logFile?: string;
			execution?: { exitCode?: number | null } }[] };
		return (summary.tasks ?? []).filter((t) => typeof t.execution?.exitCode === "number" && t.execution.exitCode !== 0).map((t) =>
		{
			const log = t.logFile ? join(root, t.logFile) : "";
			return {
				task: t.taskId,
				files: log && existsSync(log) ? failingTestFiles(readFileSync(log, "utf8")) : [],
			};
		});
	}
	catch
	{
		return undefined;
	}
}

/**
 * On a miss, each failing task of the full graph with what the precise gate did with it: a test task's unit not
 * selected, run as related tests only, or run whole with no coverage floors; a lint, type-check or root task selected
 * or not; any other task (build, size) not in the precise gate. Its failing test files follow.
 */
export function missedBy(failures: FullFailure[], selection: ShadowSelection): string[]
{
	if (failures.length === 0) return ["the full gate's failing tasks were not recorded (no readable Turborepo run summary)"];
	return failures.map(({ task, files }) =>
	{
		const at = task.lastIndexOf("#");
		const unit = task.slice(0, at);
		const name = task.slice(at + 1);
		let what: string;
		if (name === "test")
		{
			what = selection.tests.includes(`${unit} full suite`) ? "whole suite ran, without coverage floors" : selection.tests.includes(`${unit} related`) ? "related tests only" : "not selected";
		}
		else if (name === "lint" || name === "typecheck")
		{
			what = selection.units.includes(unit) ? "selected" : "not selected";
		}
		else if (unit === "//")
		{
			what = selection.rootTasks.includes(name) ? "selected" : "not selected";
		}
		else
		{
			what = "not in the precise gate";
		}
		return `${task}: ${what}${files.length > 0 ? ` (failing: ${files.join(", ")})` : ""}`;
	});
}

/** A result from the precise record and the full run (see shadow-result.ts for the flags). */
export function shadowResult(item: string | null, at: string, precise: PreciseRecord, full: { exit: number;
	ms: number;
	failures: FullFailure[] }): ShadowResult
{
	const flags = shadowFlags(precise.exit, full.exit);
	return {
		item,
		at,
		precise,
		full: {
			exit: full.exit,
			ms: full.ms,
			failed: full.failures.map((f) => (f.files.length > 0 ? `${f.task} (${f.files.join(", ")})` : f.task)),
		},
		...flags,
		missed: flags.miss ? missedBy(full.failures, precise.selection) : flags.disagreement ? precise.failed : [],
	};
}

/** Every result in the worktree's shadow log, oldest first; a line that isn't one is skipped. */
export function readShadowLog(root: string): ShadowResult[]
{
	const path = join(gitDir(root), SHADOW_LOG);
	if (!existsSync(path)) return [];
	return readFileSync(path, "utf8").split("\n").filter(Boolean).flatMap((line) =>
	{
		try
		{
			const r = parseShadowResult(JSON.parse(line));
			return r ? [r] : [];
		}
		catch { return []; }
	});
}

/**
 * The shadow's second half (verify.sh, after the full graph): builds the result from `begin`'s record and the full
 * run's exit and time, appends it to the git directory's {@link SHADOW_LOG}, and logs the item's `shadow` event when a
 * `/run-backlog` run is open in the main checkout. Returns the result, or undefined when `begin` saved none or its
 * record can't be read. A log it can't append to is said and passed over: the journal event still carries the result.
 */
export function shadowEnd(root: string, outFile: string, fullExit: number, fullStart: number, env: NodeJS.ProcessEnv, io: ShadowIo): ShadowResult | undefined
{
	const saved = existsSync(outFile) ? readFileSync(outFile, "utf8") : "";
	if (!saved) return undefined;
	let precise: PreciseRecord;
	try
	{
		precise = JSON.parse(saved) as PreciseRecord;
	}
	catch
	{
		io.log("pnpm verify: the shadow gate's record could not be read; nothing recorded");
		return undefined;
	}
	const now = io.now();
	const result = shadowResult(itemOfBranch(git(root, ["symbolic-ref", "--quiet", "--short", "HEAD"])) ?? null, new Date(now).toISOString(), precise, {
		exit: fullExit,
		ms: now - fullStart,
		failures: fullExit === 0 ? [] : fullFailures(root, fullStart) ?? [],
	});
	try
	{
		appendFileSync(join(gitDir(root), SHADOW_LOG), `${JSON.stringify(result)}\n`);
	}
	catch (e)
	{
		io.log(`pnpm verify: the shadow result was not written to ${SHADOW_LOG}: ${(e as Error).message}`);
	}
	io.log(`pnpm verify: shadow gate recorded: ${shadowSummary(result)}`);
	const main = dirname(git(root, ["rev-parse", "--path-format=absolute", "--git-common-dir"]));
	if (result.item && runState(main, env).journal !== undefined)
	{
		const r = io.run("node", [join(import.meta.dirname, "claims.ts"), "run", "event", "shadow", result.item, "--root", main, "--result", JSON.stringify(result)], {
			cwd: root,
			env: preciseEnv(env),
		});
		if (r.status !== 0) io.log(`pnpm verify: the shadow event was not logged in the run journal: ${r.output.trim()}`);
	}
	return result;
}

/** The `Shadow gate` rows for `item` from the worktree's log: its failed gates' first, each group oldest first. */
export function shadowRows(results: ShadowResult[], item: string): string
{
	const own = results.filter((r) => r.item === item);
	return [...own.filter((r) => r.full.exit !== 0), ...own.filter((r) => r.full.exit === 0)].map(shadowRow).join("\n");
}

/** The median of a non-empty list. */
const median = (values: number[]): number =>
{
	const s = [...values].sort((a, b) => a - b);
	const mid = Math.floor(s.length / 2);
	return s.length % 2 === 1 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
};

/**
 * Where the trial stands, from the ledger's `Shadow gate` rows (story completion fragments and run entries alike):
 * the pull requests observed, each miss and disagreement from any of an item's gates (a failed one's included), and the
 * median time of each gate over every result. A result recorded in both a story's fragment and its run's entry, or in
 * two of its fragments, counts once (its item and time).
 *
 * An item counts once toward the pull requests observed (each item lands as one pull request), and only once the
 * ledger shows it reached one: a story completion fragment (`audit.sh story` writes it in the commit that becomes the
 * story's pull request, and step 6 reads `stage` after the run's pull requests merge), or a run entry's result its run
 * marked `pullRequest` (runs.ts summarizeRun, from the item's `pr-open`). So an item parked or held after its gates
 * counts toward none, though its misses and times are reported; and a bug whose gate ran in one run but whose
 * `pr-open` was logged in a later one isn't counted (that run's entry has no result for it), a known undercount.
 * The first line is the trial's, which run-backlog's step 6 prints.
 */
export function shadowReport(entries: LedgerEntry[]): string
{
	const seen = new Map<string, ShadowResult>();
	const observed = new Set<string | null>();
	// Rows are written only for an item's gates (audit.sh's for its story, a journal event for its item), so each has one.
	for (const e of entries)
	{
		for (const r of e.shadowGates ?? [])
		{
			seen.set(`${r.item}@${r.at}`, r);
			if (e.kind === "completed" || (e.kind === "run" && r.pullRequest !== undefined)) observed.add(r.item);
		}
	}
	const results = [...seen.values()].sort((a, b) => a.at.localeCompare(b.at));
	const misses = results.filter((r) => r.miss);
	const disagreements = results.filter((r) => r.disagreement);
	const plural = (n: number, word: string, many: string) => `${n} ${n === 1 ? word : many}`;
	// A miss always names what failed (missedBy), and a disagreement the precise gate's failed parts.
	const line = (r: ShadowResult) => `- ${r.item}, gate at ${r.at} (full gate exit ${r.full.exit}): ${r.missed.join("; ")}`;
	const complete = observed.size >= TRIAL_SIZE;
	return [
		`Shadow trial: ${observed.size} of ${TRIAL_SIZE} pull requests observed, ${plural(misses.length, "miss", "misses")}, ${plural(disagreements.length, "disagreement", "disagreements")}${complete ? "; complete: put it to the owner (adopt the precise gate, an ADR-030 rule 8 change, or keep the full gate)" : ""}`,
		`Misses (the full gate failed, the precise gate passed):${misses.length === 0 ? " none" : ""}`,
		...misses.map(line),
		`Disagreements (the precise gate failed, the full gate passed):${disagreements.length === 0 ? " none" : ""}`,
		...disagreements.map(line),
		results.length === 0
			? "Median time: no gate recorded yet"
			: `Median time over ${plural(results.length, "gate", "gates")}: full gate ${Math.round(median(results.map((r) => r.full.ms)) / 1000)} s, precise gate ${Math.round(median(results.map((r) => r.precise.ms)) / 1000)} s `
				+ "(the precise gate's tests always run, while the full gate replays every task whose inputs an earlier run already passed, so the two partly measure the cache)",
	].join("\n");
}

/** The CLI (see the module comment). Returns the exit code. */
export function main(argv: string[], io: ShadowIo = realIo, env: NodeJS.ProcessEnv = process.env): number
{
	const [command, ...rest] = argv;
	const root = git(process.cwd(), ["rev-parse", "--show-toplevel"]) || process.cwd();
	switch (command)
	{
		case "precise":
		{
			// Alone, it queues for the verify lock like `pnpm verify`; inside the gate it already holds it.
			const lock = join(root, "scripts", "with-verify-lock.sh");
			if (!env.BT_VERIFY_LOCK_HELD && !rest.includes("--in-lock") && existsSync(lock))
			{
				return io.run("bash", [lock, "node", join(import.meta.dirname, "verify-shadow.ts"), "precise", "--in-lock"], {
					cwd: root,
					env,
					inherit: true,
				}).status;
			}
			let changed: string[];
			try
			{
				changed = changedFiles(root);
			}
			catch
			{
				io.log("precise gate: no merge base with stage to narrow against (fetch origin/stage, or name BT_VERIFY_BASE)");
				return 2;
			}
			const { units, turbo } = readWorkspace(root);
			const p = precisePlan(changed, units, turbo);
			describePlan(changed.length, p).forEach((l) => io.log(l));
			const r = runPrecise(root, p, env, io, (text) => process.stdout.write(text));
			io.log(`precise gate: ${r.exit === 0 ? "passed" : `failed (${r.failed.join(", ")})`} in ${Math.round(r.ms / 1000)} s, ${r.testFiles} test file(s)`);
			return r.exit;
		}
		case "begin":
		case "end":
		{
			// A wrong call exits 2 (usage, below); anything that throws once called rightly is said and exits 0, so the
			// shadow never fails the gate (verify.sh) and the full gate alone decides.
			const [file, exit, start] = rest;
			if (!file || (command === "end" && (!/^\d+$/.test(exit ?? "") || !/^\d+$/.test(start ?? "")))) break;
			try
			{
				if (command === "begin") shadowBegin(root, file, env, io);
				else shadowEnd(root, file, Number(exit), Number(start), env, io);
			}
			catch (e)
			{
				io.log(`pnpm verify: the shadow gate failed (${(e as Error).message}); the full gate alone decides`);
			}
			return 0;
		}
		case "rows":
		{
			const rows = rest[0] ? shadowRows(readShadowLog(root), rest[0]) : "";
			if (rows) io.log(rows);
			return rest[0] ? 0 : 2;
		}
		case "report":
		{
			// The resolver's ledger (S293): the backlog checkout's since S294's cut moved the records out of this tree.
			const i = rest.indexOf("--ledger");
			io.log(shadowReport(readLedger(i === -1 ? resolve(root, ledgerPathFor(root)) : rest[i + 1] ?? "")));
			return 0;
		}
	}
	console.error("usage: verify-shadow.ts precise | report [--ledger <AUDIT.md>] | begin <file> | end <file> <full exit> <full start ms> | rows <ID>");
	return 2;
}

if (isRunDirectly(import.meta.url))
{
	process.exit(main(process.argv.slice(2)));
}
