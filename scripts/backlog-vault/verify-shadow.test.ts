/**
 * The precise gate and the shadow run beside the finishing gate (S226 ACs 2–5, scripts/backlog-vault/verify-shadow.ts).
 * The selection cases run on the repository's turbo.json (a global dependency every task reads) and the workspace's
 * units as their manifests declare them; the gate cases copy the real verify.sh (and audit.sh) into a temporary
 * repository with a fake `pnpm` on PATH standing in for Turborepo and Vitest, so they prove the wiring and the stamp's
 * safety, not just the functions.
 */
import {
	execFileSync, spawnSync, type SpawnSyncOptionsWithStringEncoding, type SpawnSyncReturns,
} from "node:child_process";
import {
	appendFileSync, chmodSync, copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, symlinkSync, unlinkSync,
	utimesSync, writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import {
	afterEach, describe, expect, it, vi,
} from "vitest";
import {
	makeRunEvent, RunError, type RunJournal,
} from "./claims.ts";
import { parseFragment, readLedger } from "./ledger.ts";
import {
	renderRunEntry, runProgress, summarizeRun,
} from "./runs.ts";
import {
	parseShadowResult, parseShadowRows, shadowFlags, shadowRow, shadowSummary, type ShadowResult,
} from "./shadow-result.ts";
import { type Unit, readTurbo } from "./verify-plan.ts";
import {
	countTestFiles, describePlan, failingTestFiles, fullFailures, gitDir, ioWith, main, missedBy, precisePlan, preciseEnv, preciseTimeoutMs, readShadowLog, ROOT_TASKS, runPrecise,
	selectionOf, SHADOW_LOG, shadowBegin, shadowEnd, shadowReport, shadowResult, shadowRows, type ShadowIo,
} from "./verify-shadow.ts";
import { stampPath, stampSkip } from "./verify-stamp.ts";

const VAULT = import.meta.dirname;
const SCRIPTS = join(VAULT, "..");
const ROOT = join(SCRIPTS, "..");
const temps: string[] = [];

afterEach(() =>
{
	for (const t of temps.splice(0)) rmSync(t, {
		recursive: true,
		force: true,
	});
});

/** The workspace's units, as their manifests declare them (name, folder, workspace dependencies). */
const UNITS: Unit[] = [
	["@bt/domain", "packages/domain", []],
	["@bt/mlb-api", "packages/mlb-api", []],
	["@bt/ports", "packages/ports", ["@bt/domain", "@bt/mlb-api"]],
	["@bt/functions", "functions", ["@bt/domain", "@bt/mlb-api", "@bt/ports"]],
	["@bt/web", "web", ["@bt/domain"]],
	["@bt/backlog-vault", "scripts/backlog-vault", []],
	["@bt/laws", "scripts/laws", ["@bt/backlog-vault"]],
	["@bt/tools", "tools", []],
	["@bt/e2e", "e2e", []],
].map(([name, dir, deps]) => ({
	name: name as string,
	dir: dir as string,
	deps: deps as string[],
}));
const TURBO = readTurbo(ROOT);
const testsOf = (changed: string[]) => selectionOf(precisePlan(changed, UNITS, TURBO), 0).tests;

function cleanEnv(extra: Record<string, string> = {}): NodeJS.ProcessEnv
{
	const env: NodeJS.ProcessEnv = {
		...process.env,
	};
	for (const k of Object.keys(env)) if (k.startsWith("GIT_") || k.startsWith("BT_VERIFY_") || k === "BT_SKIP_PRECOMMIT_TESTS" || k === "GITHUB_ACTIONS") delete env[k];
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

/** A fake io: each command answers `status(cmd, args)` with `output`, and the clock moves 1 s a call. */
function fakeIo(status: (args: string[]) => number = () => 0, output = " Test Files  2 passed (2)\n"): ShadowIo & { calls: string[];
	lines: string[] }
{
	let t = 0;
	const calls: string[] = [];
	const lines: string[] = [];
	return {
		calls,
		lines,
		run: (cmd, args) =>
		{
			calls.push(`${cmd} ${args.join(" ")}`);
			return {
				status: status(args),
				output,
			};
		},
		now: () => (t += 1000),
		log: (line) => lines.push(line),
	};
}

/** A result, its fields overridable. */
function result(over: Partial<ShadowResult> = {}): ShadowResult
{
	return {
		item: "S9",
		at: "2026-11-30T10:00:00.000Z",
		precise: {
			exit: 0,
			ms: 40_000,
			failed: [],
			selection: {
				mode: "narrow",
				units: ["@bt/web"],
				rootTasks: ROOT_TASKS,
				tests: ["@bt/web related"],
				testFiles: 3,
			},
		},
		full: {
			exit: 0,
			ms: 300_000,
			failed: [],
		},
		miss: false,
		disagreement: false,
		missed: [],
		...over,
	};
}

describe("S226 AC 2: the precise gate's selection", () =>
{
	it("S226 AC 2: a test-file-only change runs that file's related tests and the narrowed lint and type checks", () =>
	{
		const p = precisePlan(["web/src/components/Card.test.tsx"], UNITS, TURBO);
		expect(p.mode).toBe("narrow");
		expect(p.units).toEqual(["@bt/web"]);
		expect(p.rootTasks).toEqual(ROOT_TASKS);
		expect(p.tests.map((t) => [t.unit.name, t.mode, t.files])).toEqual([["@bt/web", "related", ["web/src/components/Card.test.tsx"]]]);
	});

	it("S226 AC 2: a service change runs the related functions tests (and the law tests that read functions/src/)", () =>
	{
		const p = precisePlan(["functions/src/services/ingest.ts"], UNITS, TURBO);
		expect(p.units).toEqual(["@bt/functions", "@bt/laws"]);
		expect(testsOf(["functions/src/services/ingest.ts"])).toEqual(["@bt/functions related", "@bt/laws full suite"]);
	});

	it("S226 AC 2: a web component change runs only web's related tests", () =>
	{
		expect(precisePlan(["web/src/components/Card.tsx"], UNITS, TURBO).units).toEqual(["@bt/web"]);
		expect(testsOf(["web/src/components/Card.tsx"])).toEqual(["@bt/web related"]);
	});

	it("S226 AC 2: a fixtures/ change runs the whole functions suite", () =>
	{
		const p = precisePlan(["fixtures/game-745804.json"], UNITS, TURBO);
		// Lint and type checks of every unit whose test task reads fixtures (verify-plan.ts plan); tests: functions whole.
		expect(p.units).toEqual(["@bt/domain", "@bt/mlb-api", "@bt/functions", "@bt/web"]);
		expect(testsOf(["fixtures/game-745804.json"])).toEqual(["@bt/functions full suite"]);
	});

	it("S226 AC 2: a root toolchain change runs everything", () =>
	{
		const p = precisePlan(["pnpm-lock.yaml"], UNITS, TURBO);
		expect(p.mode).toBe("all");
		expect(p.units).toEqual(UNITS.map((u) => u.name));
		expect(testsOf(["pnpm-lock.yaml"])).toEqual(UNITS.map((u) => `${u.name} full suite`));
		expect(precisePlan([], UNITS, TURBO).mode).toBe("none");
		expect(describePlan(0, precisePlan([], UNITS, TURBO))).toEqual(["precise gate: 0 changed file(s) against the merge base with stage; nothing to run"]);
	});

	it("S226 AC 2: the precise gate prints what it selected and exits nonzero when a part fails", () =>
	{
		// In-process: every part runs, each failure is named, the test files Vitest reports are counted.
		const p = precisePlan(["web/src/components/Card.tsx", "scripts/backlog-vault/claims.ts"], UNITS, TURBO);
		const io = fakeIo((args) => (args.includes("related") || args.includes("turbo") ? 1 : 0));
		const out: string[] = [];
		const r = runPrecise("/repo", p, {
			BT_VERIFY_FULL: "1",
			BT_VITEST_MAX_WORKERS: "50%",
		}, io, (t) => out.push(t));
		// The fake clock moves 1 s a reading: the start, one before each of the four parts, the end.
		expect(r).toEqual({
			exit: 1,
			ms: 5000,
			failed: ["turbo", "web"],
			testFiles: 6,
		});
		expect(io.calls[0]).toContain("pnpm exec turbo run lint typecheck backlog:check dup:check format:md --filter=//");
		expect(io.calls[0]).toContain("--cache=local:r ");
		// web's related tests, then the backlog tool's suite (the change lies in it) and the law tests' (they depend on it
		// and read scripts/), each whole (no Vitest config under /repo, so each from its own folder).
		expect(io.calls.slice(1)).toEqual([
			"pnpm exec vitest related --run --passWithNoTests --reporter=dot --maxWorkers=50% /repo/web/src/components/Card.tsx",
			"pnpm exec vitest run --reporter=dot --maxWorkers=50%",
			"pnpm exec vitest run --reporter=dot --maxWorkers=50%",
		]);
		expect(preciseEnv({
			BT_VERIFY_FULL: "1",
			A: "b",
		})).toEqual({
			A: "b",
		});
		expect(countTestFiles("\u001b[2m Test Files \u001b[22m 1 failed | 3 passed (4)\n Test Files  2 passed (2)\n")).toBe(6);

		// As a command, in a repository of its own: it prints its selection and exits 1 when a test run fails.
		const root = shadowRepo();
		const cli = spawnSync("node", ["scripts/backlog-vault/verify-shadow.ts", "precise", "--in-lock"], {
			cwd: root,
			encoding: "utf8",
			env: fakeEnv(root, {
				FAKE_PRECISE_TESTS: "1",
			}),
		});
		expect(cli.status, cli.stderr).toBe(1);
		expect(cli.stdout).toContain("precise gate: 1 changed file(s) against the merge base with stage; mode narrow");
		expect(cli.stdout).toContain("precise gate: lint and typecheck in @t/pkg; root tasks backlog:check, dup:check, format:md");
		expect(cli.stdout).toContain("precise gate: tests pkg (related to 1 file(s))");
		expect(cli.stdout).toContain("precise gate: failed (pkg)");
		expect(spawnSync("node", ["scripts/backlog-vault/verify-shadow.ts", "precise", "--in-lock"], {
			cwd: root,
			encoding: "utf8",
			env: fakeEnv(root),
		}).status).toBe(0);
		// With no `stage` to narrow against it says so and exits 2, never a pass.
		const lone = realpathSync(mkdtempSync(join(tmpdir(), "bt-shadow-nobase-")));
		temps.push(lone);
		git(lone, "init", "-q", "-b", "story/S1");
		const nobase = spawnSync("node", [join(VAULT, "verify-shadow.ts"), "precise", "--in-lock"], {
			cwd: lone,
			encoding: "utf8",
			env: fakeEnv(lone),
		});
		expect([nobase.status, nobase.stdout.trim()]).toEqual([2, "precise gate: no merge base with stage to narrow against (fetch origin/stage, or name BT_VERIFY_BASE)"]);
	});
});

describe("S226 AC 3: shadow mode at the finishing gate", () =>
{
	it("S226 AC 3: miss and disagreement flags, from fixed results", () =>
	{
		expect(shadowFlags(0, 1)).toEqual({
			miss: true,
			disagreement: false,
		});
		expect(shadowFlags(1, 0)).toEqual({
			miss: false,
			disagreement: true,
		});
		expect(shadowFlags(0, 0)).toEqual({
			miss: false,
			disagreement: false,
		});
		expect(shadowFlags(1, 1)).toEqual({
			miss: false,
			disagreement: false,
		});
		const selection = result().precise.selection;
		const precise = {
			exit: 0,
			ms: 1,
			failed: [],
			selection: {
				...selection,
				tests: ["@bt/web related", "@bt/laws full suite"],
			},
		};
		const miss = shadowResult("S9", "t", precise, {
			exit: 1,
			ms: 2,
			failures: [{
				task: "@bt/web#test",
				files: ["src/a.test.tsx"],
			}, {
				task: "@bt/functions#test",
				files: [],
			}, {
				task: "@bt/laws#test",
				files: [],
			}, {
				task: "@bt/domain#lint",
				files: [],
			}, {
				task: "@bt/web#typecheck",
				files: [],
			}, {
				task: "//#format:md",
				files: [],
			}, {
				task: "@bt/web#build",
				files: [],
			}],
		});
		expect(miss.miss).toBe(true);
		expect(miss.full.failed[0]).toBe("@bt/web#test (src/a.test.tsx)");
		expect(miss.missed).toEqual([
			"@bt/web#test: related tests only (failing: src/a.test.tsx)",
			"@bt/functions#test: not selected",
			"@bt/laws#test: whole suite ran, without coverage floors",
			"@bt/domain#lint: not selected",
			"@bt/web#typecheck: selected",
			"//#format:md: selected",
			"@bt/web#build: not in the precise gate",
		]);
		expect(missedBy([], selection)).toEqual(["the full gate's failing tasks were not recorded (no readable Turborepo run summary)"]);
		expect(missedBy([{
			task: "//#dup:check",
			files: [],
		}], {
			...selection,
			rootTasks: [],
		})).toEqual(["//#dup:check: not selected"]);
		const disagreement = shadowResult(null, "t", {
			...precise,
			exit: 1,
			failed: ["turbo"],
		}, {
			exit: 0,
			ms: 2,
			failures: [],
		});
		expect([disagreement.disagreement, disagreement.missed]).toEqual([true, ["turbo"]]);
		expect(failingTestFiles(" FAIL  src/a.test.ts > adds\n\u001b[31m FAIL \u001b[39m src/a.test.ts > b\n FAIL  lib/x.spec.tsx\n")).toEqual(["src/a.test.ts", "lib/x.spec.tsx"]);
	});

	it("S226 AC 3: a passing full gate with the shadow run on leaves a stamp the hook's skip matches", () =>
	{
		const root = shadowRepo();
		const run = runVerify(root, ["--all"]);
		expect(run.status, run.stdout).toBe(0);
		expect(run.stdout).toMatch(/pnpm verify: shadow gate \(the precise gate, S226\) exit 0 in \d+ s/);
		expect(run.stdout).toMatch(/pnpm verify: stamped [0-9a-f]{12} \(all\)/);
		expect(stampSkip(root).skip).toBe(true);
		const [r] = readShadowLog(root);
		expect(r).toMatchObject({
			item: "S9",
			precise: {
				exit: 0,
				failed: [],
				selection: {
					mode: "narrow",
					units: ["@t/pkg"],
					rootTasks: ROOT_TASKS,
					tests: ["@t/pkg related"],
					testFiles: 2,
				},
			},
			full: {
				exit: 0,
				failed: [],
			},
			miss: false,
			disagreement: false,
		});
		expect(git(root, "status", "--porcelain"), "the shadow writes nothing in the tree").toBe("");
	});

	it("S226 AC 3: a failing precise gate beside a passing full one leaves the stamp", () =>
	{
		const root = shadowRepo();
		const run = runVerify(root, ["--all"], {
			FAKE_PRECISE_TESTS: "1",
			FAKE_PRECISE_TURBO: "1",
		});
		expect(run.status, run.stdout).toBe(0);
		expect(stampSkip(root).skip).toBe(true);
		expect(readShadowLog(root).at(-1)).toMatchObject({
			disagreement: true,
			miss: false,
			missed: ["turbo", "pkg"],
		});
	});

	it("S226 AC 3: a hanging precise gate is stopped at its time limit, and the full gate still runs and decides", () =>
	{
		const root = shadowRepo();
		const started = Date.now();
		// On a shadow with no time limit this run would block until the spawn's own 20 s timeout (status null).
		const run = runVerify(root, ["--all"], {
			FAKE_PRECISE_HANG: "1",
			BT_VERIFY_SHADOW_TIMEOUT: "2",
		}, 20_000);
		expect(run.status, run.stdout).toBe(0);
		expect(Date.now() - started).toBeLessThan(20_000);
		expect(stampSkip(root).skip).toBe(true);
		expect(readShadowLog(root)).toMatchObject([{
			precise: {
				exit: 1,
				failed: ["turbo (timed out)", "pkg (not run: the precise gate's 2 s ran out)"],
			},
			full: {
				exit: 0,
			},
			disagreement: true,
			missed: ["turbo (timed out)", "pkg (not run: the precise gate's 2 s ran out)"],
		}]);
	});

	it("S226 AC 3: a shadow run started with BT_VERIFY_FULL=1 leaves the stamp", () =>
	{
		const root = shadowRepo();
		expect(runVerify(root, ["--all"]).status).toBe(0);
		expect(stampSkip(root).skip).toBe(true);
		// The shadow's own commands never see BT_VERIFY_FULL, so none could start a full pnpm verify (whose stamp_begin
		// removes the stamp), and the stamp the gate wrote still matches.
		const seen = join(root, "..", `${root.split("/").pop()}.env`);
		temps.push(seen);
		const out = join(root, "..", `${root.split("/").pop()}.out`);
		temps.push(out);
		const begin = spawnSync("node", ["scripts/backlog-vault/verify-shadow.ts", "begin", out], {
			cwd: root,
			encoding: "utf8",
			env: fakeEnv(root, {
				BT_VERIFY_FULL: "1",
				FAKE_ENV_LOG: seen,
			}),
		});
		expect(begin.status, begin.stderr).toBe(0);
		expect(readFileSync(seen, "utf8").split("\n").filter(Boolean)).toEqual(["turbo BT_VERIFY_FULL=", "vitest BT_VERIFY_FULL="]);
		expect(stampSkip(root).skip).toBe(true);
		// A gate whose environment holds BT_VERIFY_FULL=1 is the fresh full run: no shadow beside it, and it stamps.
		const before = readShadowLog(root).length;
		const full = runVerify(root, ["--all"], {
			BT_VERIFY_FULL: "1",
		});
		expect(full.stdout).toMatch(/stamped [0-9a-f]{12} \(full\)/);
		expect(readShadowLog(root)).toHaveLength(before);
		expect(stampSkip(root).skip).toBe(true);
	});

	it("S226 AC 3: a shadow stand-in that writes a tracked file leaves no stamp the hook's skip matches", () =>
	{
		const root = shadowRepo();
		unlinkSync(join(root, "scripts/backlog-vault/verify-shadow.ts"));
		write(root, "scripts/backlog-vault/verify-shadow.ts", "import { appendFileSync } from \"node:fs\";\nif (process.argv[2] === \"begin\") appendFileSync(\"a.txt\", \"the shadow wrote this\\n\");\n");
		git(root, "add", "-A");
		git(root, "commit", "-q", "-m", "a shadow that breaks the rule");
		const run = runVerify(root, ["--all"]);
		expect(run.status, run.stdout).toBe(0);
		expect(run.stdout).toContain("no stamp: a file changed while the run ran");
		expect(existsSync(stampPath(root))).toBe(false);
		expect(stampSkip(root).skip).toBe(false);
	});

	it("S226 AC 3: BT_VERIFY_SHADOW=0 turns the shadow run off", () =>
	{
		const root = shadowRepo();
		const run = runVerify(root, ["--all"], {
			BT_VERIFY_SHADOW: "0",
		});
		expect(run.status).toBe(0);
		expect(run.stdout).toContain("pnpm verify: shadow gate off (BT_VERIFY_SHADOW=0)");
		expect(readShadowLog(root)).toEqual([]);
		expect(stampSkip(root).skip).toBe(true);
		// Nor does a narrowed run, or one under GitHub Actions, run it.
		expect(runVerify(root, []).stdout).not.toContain("shadow gate");
		const ci = runVerify(root, ["--all"], {
			GITHUB_ACTIONS: "true",
		});
		expect(ci.stdout).not.toContain("shadow gate");
		expect(readShadowLog(root)).toEqual([]);
	});
});

describe("S226 AC 4: every shadow result is kept", () =>
{
	it("S226 AC 4: each gate appends its result to the log in the worktree's git directory, a failed gate's included", () =>
	{
		const root = shadowRepo();
		expect(runVerify(root, ["--all"]).status).toBe(0);
		const failed = runVerify(root, ["--all"], {
			FAKE_STATUS: "1",
			FAKE_SUMMARY: "1",
		});
		expect(failed.status).toBe(1);
		expect(failed.stdout).toContain("**miss**");
		const log = readFileSync(join(root, ".git", SHADOW_LOG), "utf8").split("\n").filter(Boolean);
		expect(log).toHaveLength(2);
		expect(readShadowLog(root)[1]).toMatchObject({
			miss: true,
			full: {
				exit: 1,
				failed: ["@t/pkg#test (src/a.test.ts)"],
			},
			missed: ["@t/pkg#test: related tests only (failing: src/a.test.ts)"],
		});
		expect(git(root, "status", "--porcelain")).toBe("");

		// In a linked worktree the log is that worktree's own (.git/worktrees/<name>/), never the main checkout's.
		const wt = join(root, "..", `${root.split("/").pop()}-wt`);
		temps.push(wt);
		git(root, "worktree", "add", "-q", "-b", "bug/B12", wt);
		cpSync(join(root, ".bin"), join(wt, ".bin"), {
			recursive: true,
		});
		expect(runVerify(wt, ["--all"]).status).toBe(0);
		expect(gitDir(wt)).toBe(join(root, ".git", "worktrees", wt.split("/").pop()!));
		expect(readShadowLog(wt).map((r) => r.item)).toEqual(["B12"]);
		expect(readShadowLog(root)).toHaveLength(2);

		// In-process, the two halves: no merge base records nothing; a passing pair records a plain result.
		const io = fakeIo();
		const out = join(wt, "..", `${wt.split("/").pop()}.out`);
		temps.push(out);
		shadowBegin(wt, out, {}, io);
		expect(shadowEnd(wt, out, 0, 0, {}, io)).toMatchObject({
			item: "B12",
			miss: false,
			disagreement: false,
		});
		const lone = realpathSync(mkdtempSync(join(tmpdir(), "bt-shadow-lone-")));
		temps.push(lone);
		git(lone, "init", "-q", "-b", "story/S1");
		shadowBegin(lone, out, {}, io);
		expect(io.lines).toContain("pnpm verify: shadow gate skipped: no merge base with stage to narrow against");
		expect(shadowEnd(lone, out, 1, 0, {}, io)).toBeUndefined();
		expect(readShadowLog(lone)).toEqual([]);
	});

	it("S226 AC 4: a failed gate whose run summary can't be read still records its result", () =>
	{
		const root = shadowRepo();
		const failed = runVerify(root, ["--all"], {
			FAKE_STATUS: "1",
			FAKE_SUMMARY: "corrupt",
		});
		expect(failed.status).toBe(1);
		expect(failed.stdout).not.toContain("was not recorded");
		expect(readShadowLog(root)).toMatchObject([{
			miss: true,
			full: {
				exit: 1,
				failed: [],
			},
			missed: ["the full gate's failing tasks were not recorded (no readable Turborepo run summary)"],
		}]);
	});

	it("S226 AC 4: the shadow run event, logged under /run-backlog", () =>
	{
		const r = result();
		expect(makeRunEvent("shadow", {
			id: "S9",
			result: JSON.stringify(r),
		}, "2026-11-30T10:00:01Z")).toEqual({
			kind: "shadow",
			id: "S9",
			shadow: r,
			at: "2026-11-30T10:00:01Z",
		});
		const refused = (kind: string, input: Parameters<typeof makeRunEvent>[1]) => () => makeRunEvent(kind, input, "t");
		expect(refused("shadow", {
			id: "S9",
		})).toThrow(RunError);
		expect(refused("shadow", {
			id: "S10",
			result: JSON.stringify(r),
		})).toThrow("a shadow gate's result for S10");
		expect(refused("shadow", {
			id: "S9",
			result: "{",
		})).toThrow(RunError);
		expect(refused("shadow", {
			id: "S9",
			result: JSON.stringify(r),
			count: "1",
		})).toThrow("shadow takes only --result (not --count)");
		expect(refused("merged", {
			id: "S9",
			result: JSON.stringify(r),
		})).toThrow("merged takes no --result (only shadow does)");
		expect(refused("shadow", {
			result: JSON.stringify(r),
		})).toThrow("shadow needs an item ID");

		// The gate logs it itself when a run is open in the main checkout's .run/.
		const root = shadowRepo();
		write(root, ".run/run.json", JSON.stringify({
			id: "R20261130T090000Z",
			n: 1,
			c: 2,
			startedAt: "2026-11-30T09:00:00.000Z",
			events: [],
		}));
		expect(runVerify(root, ["--all"]).status).toBe(0);
		const journal = JSON.parse(readFileSync(join(root, ".run/run.json"), "utf8")) as RunJournal;
		expect(journal.events.map((e) => [e.kind, e.id, e.shadow?.item])).toEqual([["shadow", "S9", "S9"]]);
		expect(journal.events[0]!.shadow).toEqual(readShadowLog(root)[0]);

		// From a linked worktree the run is found in the main checkout's .run/ (the git common directory's parent).
		const wt = join(root, "..", `${root.split("/").pop()}-wt`);
		temps.push(wt);
		git(root, "worktree", "add", "-q", "-b", "bug/B12", wt);
		cpSync(join(root, ".bin"), join(wt, ".bin"), {
			recursive: true,
		});
		expect(runVerify(wt, ["--all"]).status).toBe(0);
		const after = JSON.parse(readFileSync(join(root, ".run/run.json"), "utf8")) as RunJournal;
		expect(after.events.map((e) => [e.kind, e.id, e.shadow?.item])).toEqual([["shadow", "S9", "S9"], ["shadow", "B12", "B12"]]);
		expect(after.events[1]!.shadow).toEqual(readShadowLog(wt)[0]);
		expect(existsSync(join(wt, ".run"))).toBe(false);
	});

	it("S226 AC 4: the run entry's Shadow gate rows", () =>
	{
		const a = result({
			at: "2026-11-30T10:00:00.000Z",
		});
		const b = result({
			item: "B12",
			at: "2026-11-30T11:00:00.000Z",
			precise: {
				...result().precise,
				exit: 1,
				failed: ["web"],
			},
			disagreement: true,
			missed: ["web"],
		});
		const journal: RunJournal = {
			id: "R20261130T090000Z",
			n: 2,
			c: 2,
			startedAt: "2026-11-30T09:00:00.000Z",
			events: [
				{
					kind: "item-start",
					id: "S9",
					at: "2026-11-30T09:01:00.000Z",
				},
				{
					kind: "shadow",
					id: "S9",
					shadow: a,
					at: "2026-11-30T10:00:01.000Z",
				},
				{
					kind: "shadow",
					id: "B12",
					// A pull request the event claims is never taken: only the run's own pr-open gives one.
					shadow: {
						...b,
						pullRequest: 1,
					},
					at: "2026-11-30T11:00:01.000Z",
				},
			],
		};
		// S9 opened a pull request in the run, so its result carries it (counting S9 toward the trial); B12 opened none.
		const withPr: RunJournal = {
			...journal,
			events: [...journal.events, {
				kind: "pr-open",
				id: "S9",
				pr: 900,
				at: "2026-11-30T10:30:00.000Z",
			}],
		};
		const summary = summarizeRun(withPr, {}, {
			abandoned: false,
		});
		const aPr = {
			...a,
			pullRequest: 900,
		};
		expect(summary.shadows).toEqual([aPr, b]);
		expect(parseShadowResult(aPr)).toEqual(aPr);
		expect(parseShadowResult({
			...a,
			pullRequest: "900",
		})).toBeUndefined();
		// A shadow records a gate, not a step: it neither plans the bug nor moves the story's state.
		expect(runProgress(journal)).toMatchObject({
			planned: ["S9"],
			inFlight: ["S9"],
		});
		const entry = renderRunEntry(summary, {
			date: "2026-11-30",
			stamp: "2026-11-30T12:00:00Z",
			head: "`abc1234`",
		});
		expect(entry).toContain(`${shadowRow(aPr)}\n${shadowRow(b)}\n`);
		expect(entry).toContain("**disagreement**: the precise gate failed in web");
		expect(parseFragment(entry, "audit/2026-11-30/20261130T120000Z-R20261130T090000Z-run.md").shadowGates).toEqual([aPr, b]);
		// A row's record survives a `|` or a backtick in a file name, and a row that isn't one is skipped.
		const odd = result({
			missed: ["@bt/web#test: not selected (failing: a|b`c.test.ts)"],
			miss: true,
			full: {
				exit: 1,
				ms: 1,
				failed: [],
			},
		});
		expect(parseShadowRows(`${shadowRow(odd)}\n| Shadow gate | x \`{"item":1}\` |\n| Shadow gate | y \`{x}\` |`)).toEqual([odd]);
		expect(parseShadowResult(null)).toBeUndefined();
	});

	it("S226 AC 4: a failed gate followed by a passing one leaves both results in the passing gate's fragment", () =>
	{
		const root = auditRepo();
		const failedGate = result({
			item: "S900",
			at: "2026-11-30T10:00:00.000Z",
			full: {
				exit: 1,
				ms: 300_000,
				failed: ["@bt/web#test"],
			},
			miss: true,
			missed: ["@bt/web#test: related tests only"],
		});
		const passingGate = result({
			item: "S900",
			at: "2026-11-30T11:00:00.000Z",
		});
		const env = auditEnv(root);
		const first = audit(root, env, failedGate, "1");
		expect(first.status, first.stderr).toBe(1);
		// The failed run's fragment is removed before the gate runs again, as a worker does after its fixes.
		for (const f of fragments(root)) rmSync(join(root, "ledger", "audit", f));
		const second = audit(root, env, passingGate, "0");
		expect(second.status, second.stderr).toBe(0);
		const [fragment] = fragments(root);
		const text = readFileSync(join(root, "ledger", "audit", fragment!), "utf8");
		expect(parseShadowRows(text)).toEqual([failedGate, passingGate]);
		expect(parseFragment(text, `audit/${fragment}`).shadowGates).toEqual([failedGate, passingGate]);
		// Its rows sit in the entry's table, after the gate's own rows, failed first.
		expect(text.indexOf("| `pnpm verify` | exit `0`")).toBeLessThan(text.indexOf(shadowRow(failedGate)));
		expect(shadowRows([passingGate, failedGate, result({
			item: "S1",
		})], "S900")).toBe(`${shadowRow(failedGate)}\n${shadowRow(passingGate)}`);
	});
});

describe("verify-shadow.ts, in process", () =>
{
	it("reads the full graph's failing tasks from the newest run summary written since the gate started", () =>
	{
		const root = realpathSync(mkdtempSync(join(tmpdir(), "bt-shadow-runs-")));
		temps.push(root);
		expect(fullFailures(root, 0)).toEqual([]);
		write(root, ".turbo/runs/old.json", JSON.stringify({
			tasks: [{
				taskId: "@t/old#test",
				execution: {
					exitCode: 1,
				},
			}],
		}));
		const since = Date.now() + 60_000;
		expect(fullFailures(root, since), "no summary since the gate started").toEqual([]);
		write(root, "web/.turbo/turbo-test.log", " FAIL  src/a.test.tsx > b\n");
		write(root, ".turbo/runs/new.json", JSON.stringify({
			tasks: [
				{
					taskId: "@t/web#test",
					logFile: "web/.turbo/turbo-test.log",
					execution: {
						exitCode: 1,
					},
				},
				{
					taskId: "@t/web#lint",
					logFile: "web/.turbo/missing.log",
					execution: {
						exitCode: 2,
					},
				},
				{
					taskId: "@t/web#build",
					execution: {
						exitCode: null,
					},
				},
				{
					taskId: "@t/web#typecheck",
					execution: {
						exitCode: 0,
					},
				},
				{
					taskId: "@t/web#size",
				},
				{
					taskId: "@t/web#build",
					execution: {
						exitCode: 3,
					},
				},
			],
		}));
		utimesSync(join(root, ".turbo/runs/new.json"), new Date(since + 1000), new Date(since + 1000));
		expect(fullFailures(root, since)).toEqual([{
			task: "@t/web#test",
			files: ["src/a.test.tsx"],
		}, {
			task: "@t/web#lint",
			files: [],
		}, {
			task: "@t/web#build",
			files: [],
		}]);
		write(root, ".turbo/runs/empty.json", "{}");
		utimesSync(join(root, ".turbo/runs/empty.json"), new Date(since + 2000), new Date(since + 2000));
		expect(fullFailures(root, since)).toEqual([]);
		// A summary gone between the listing and its stat (a dangling link here) is passed over.
		symlinkSync(join(root, "nowhere.json"), join(root, ".turbo/runs/gone.json"));
		expect(fullFailures(root, since)).toEqual([]);
		// A newest summary cut short, or a runs "folder" that is a file, leaves the failures unrecorded, never a throw.
		write(root, ".turbo/runs/cut.json", "{\"tasks\":[");
		utimesSync(join(root, ".turbo/runs/cut.json"), new Date(since + 3000), new Date(since + 3000));
		expect(fullFailures(root, since)).toBeUndefined();
		const flat = realpathSync(mkdtempSync(join(tmpdir(), "bt-shadow-runsfile-")));
		temps.push(flat);
		write(flat, ".turbo/runs", "not a folder");
		expect(fullFailures(flat, 0)).toBeUndefined();
	});

	it("stops the precise gate at its time limit: the part that ran past it timed out, the rest not run", () =>
	{
		// Turbo, then web's related tests, the backlog tool's suite and the law tests' (see AC 2's in-process case).
		const p = precisePlan(["web/src/components/Card.tsx", "scripts/backlog-vault/claims.ts"], UNITS, TURBO);
		let t = 0;
		const timeouts: (number | undefined)[] = [];
		const clocked = (turbo: { ms: number;
			timedOut: boolean }): ShadowIo => ({
			run: (_cmd, args, opts) =>
			{
				timeouts.push(opts.timeoutMs);
				const isTurbo = args.includes("turbo");
				t += isTurbo ? turbo.ms : 1000;
				return {
					status: isTurbo && turbo.timedOut ? 1 : 0,
					output: isTurbo ? "" : " Test Files  1 passed (1)\n",
					timedOut: isTurbo && turbo.timedOut,
				};
			},
			now: () => t,
			log: () => undefined,
		});
		// Turbo hangs to the limit: it timed out, and at now === deadline nothing else starts (a 0 timeout would mean none).
		expect(runPrecise("/repo", p, {
			BT_VERIFY_SHADOW_TIMEOUT: "5",
		}, clocked({
			ms: 5000,
			timedOut: true,
		}), () => undefined)).toEqual({
			exit: 1,
			ms: 5000,
			failed: ["turbo (timed out)", "web (not run: the precise gate's 5 s ran out)", "scripts/backlog-vault (not run: the precise gate's 5 s ran out)", "scripts/laws (not run: the precise gate's 5 s ran out)"],
			testFiles: 0,
		});
		expect(timeouts).toEqual([5000]);
		// Within the limit each part gets what is left of it, a positive whole number of ms.
		t = 0;
		timeouts.length = 0;
		expect(runPrecise("/repo", p, {
			BT_VERIFY_SHADOW_TIMEOUT: "5",
		}, clocked({
			ms: 1500.5,
			timedOut: false,
		}), () => undefined)).toMatchObject({
			exit: 0,
			failed: [],
			testFiles: 3,
		});
		expect(timeouts).toEqual([5000, 3500, 2500, 1500]);
		expect([undefined, "", "0", "x", "-3", "1.5"].map((v) => preciseTimeoutMs(v === undefined ? {} : {
			BT_VERIFY_SHADOW_TIMEOUT: v,
		}))).toEqual(Array(6).fill(900_000));
		expect(preciseTimeoutMs({
			BT_VERIFY_SHADOW_TIMEOUT: "7",
		})).toBe(7000);
	});

	it("runs its commands through spawnSync, killing one at its timeout", () =>
	{
		const seen: SpawnSyncOptionsWithStringEncoding[] = [];
		const answering = (answer: Partial<SpawnSyncReturns<string>>) => ioWith((_cmd, _args, opts) =>
		{
			seen.push(opts);
			return answer as SpawnSyncReturns<string>;
		});
		const killed = answering({
			status: null,
			signal: "SIGKILL",
			stdout: "partial",
			stderr: "",
			error: Object.assign(new Error("spawnSync pnpm ETIMEDOUT"), {
				code: "ETIMEDOUT",
			}),
		});
		expect(killed.run("pnpm", ["exec", "turbo"], {
			cwd: "/r",
			env: {},
			timeoutMs: 1000,
		})).toEqual({
			status: 1,
			output: "partial",
			timedOut: true,
		});
		expect(seen[0]).toMatchObject({
			cwd: "/r",
			stdio: "pipe",
			timeout: 1000,
			killSignal: "SIGKILL",
		});
		const plain = answering({
			status: 3,
		});
		expect(plain.run("bash", ["lock"], {
			cwd: "/r",
			env: {},
			inherit: true,
		})).toEqual({
			status: 3,
			output: "",
			timedOut: false,
		});
		expect(seen[1]!.stdio).toBe("inherit");
		expect(seen[1]).not.toHaveProperty("timeout");
		expect(seen[1]).not.toHaveProperty("killSignal");
		expect(Math.abs(plain.now() - Date.now())).toBeLessThan(1000);
		const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
		plain.log("a line");
		expect(log).toHaveBeenCalledWith("a line");
		log.mockRestore();
	});

	it("never fails the gate once called rightly: what goes wrong is said, and begin and end exit 0", () =>
	{
		const dir = realpathSync(mkdtempSync(join(tmpdir(), "bt-shadow-throws-")));
		temps.push(dir);
		write(dir, "bad.json", "{");
		const io = fakeIo();
		expect(main(["end", join(dir, "bad.json"), "1", "0"], io)).toBe(0);
		expect(main(["begin", join(dir, "missing", "out")], io)).toBe(0);
		expect(io.lines[0]).toBe("pnpm verify: the shadow gate's record could not be read; nothing recorded");
		expect(io.lines[1]).toMatch(/^pnpm verify: the shadow gate failed \(ENOENT[^)]*\); the full gate alone decides$/);
		// A wrong call still exits 2.
		expect(main(["end", join(dir, "bad.json"), "x", "0"], io)).toBe(2);
		expect(io.lines).toHaveLength(2);
		// A log it can't append to is said; the result is still returned (and its event still logged).
		const root = shadowRepo();
		const out = join(root, "..", `${root.split("/").pop()}.out`);
		temps.push(out);
		shadowBegin(root, out, {}, fakeIo());
		mkdirSync(join(gitDir(root), SHADOW_LOG));
		const blocked = fakeIo();
		expect(shadowEnd(root, out, 0, 0, {}, blocked)?.item).toBe("S9");
		expect(blocked.lines[0]).toMatch(/^pnpm verify: the shadow result was not written to bt-verify-shadow\.jsonl: EISDIR/);
		expect(blocked.lines[1]).toMatch(/^pnpm verify: shadow gate recorded: /);
	});

	it("run alone, the precise gate queues for the verify lock, and not when the gate already holds it", () =>
	{
		const root = shadowRepo();
		const argv = join(root, "..", `${root.split("/").pop()}.argv`);
		temps.push(argv);
		write(root, "scripts/with-verify-lock.sh", `#!/usr/bin/env bash\nprintf '%s\\n' "$*" >>${JSON.stringify(argv)}\nexec "$@"\n`);
		git(root, "add", "-A");
		git(root, "commit", "-q", "-m", "a lock stand-in");
		const precise = (extra: Record<string, string>) => spawnSync("node", ["scripts/backlog-vault/verify-shadow.ts", "precise"], {
			cwd: root,
			encoding: "utf8",
			env: fakeEnv(root, extra),
		});
		const queued = precise({});
		expect(queued.status, queued.stderr).toBe(0);
		expect(queued.stdout).toContain("precise gate: passed");
		expect(readFileSync(argv, "utf8")).toBe(`node ${join(VAULT, "verify-shadow.ts")} precise --in-lock\n`);
		const held = precise({
			BT_VERIFY_LOCK_HELD: "1",
		});
		expect(held.status, held.stderr).toBe(0);
		expect(held.stdout).toContain("precise gate: passed");
		expect(readFileSync(argv, "utf8").split("\n").filter(Boolean)).toHaveLength(1);
	});

	it("logs the item's shadow event when a run is open, and says so when the journal refuses it", () =>
	{
		const root = shadowRepo();
		const out = join(root, "..", `${root.split("/").pop()}.out`);
		temps.push(out);
		expect(shadowEnd(root, `${out}.missing`, 0, 0, {}, fakeIo())).toBeUndefined();
		shadowBegin(root, out, {}, fakeIo());
		write(root, ".run/run.json", "{}");
		const io = fakeIo(() => 1, "run S9 is interrupted");
		const r = shadowEnd(root, out, 1, 0, {}, io);
		expect(r?.miss).toBe(true);
		expect(r?.missed).toEqual(["the full gate's failing tasks were not recorded (no readable Turborepo run summary)"]);
		expect(io.calls).toHaveLength(1);
		expect(io.calls[0]).toMatch(/^node \S+claims\.ts run event shadow S9 --root \S+ --result \{/);
		expect(io.lines.at(-1)).toBe("pnpm verify: the shadow event was not logged in the run journal: run S9 is interrupted");
		// A line of the log that isn't a result is skipped.
		appendFileSync(join(gitDir(root), SHADOW_LOG), "not json\n{\"item\":1}\n");
		expect(readShadowLog(root)).toHaveLength(1);
		// The summary of a miss or a disagreement with nothing recorded still reads.
		expect(shadowSummary(result({
			miss: true,
		}))).toContain("**miss**: nothing recorded");
		expect(shadowSummary(result({
			disagreement: true,
		}))).toContain("**disagreement**: the precise gate failed in an unrecorded part");
		const none = precisePlan(["README.md"], UNITS, {
			tasks: {},
		});
		expect(describePlan(1, none).slice(1, 3)).toEqual(["precise gate: lint and typecheck in no unit; root tasks backlog:check, dup:check, format:md", "precise gate: tests none"]);
		expect(describePlan(1, precisePlan(["fixtures/a.json"], UNITS, TURBO))[2]).toBe("precise gate: tests functions (full suite)");
		// On a branch named for no item the result has none, and no event is logged.
		git(root, "checkout", "-q", "stage");
		shadowBegin(root, out, {}, fakeIo());
		const plain = fakeIo();
		expect(shadowEnd(root, out, 0, 0, {}, plain)?.item).toBeNull();
		expect(plain.calls).toEqual([]);
	});

	it("refuses its commands called wrongly", () =>
	{
		const io = fakeIo();
		expect(main(["begin"], io)).toBe(2);
		expect(main(["end", "f", "x", "1"], io)).toBe(2);
		expect(main(["rows", "S0"], io)).toBe(0);
		expect(io.lines).toEqual([]);
	});
});

describe("S226 AC 5: the trial's report", () =>
{
	it("S226 AC 5: the report's output for a fixed ledger, whose only miss is on an item's failed first gate", () =>
	{
		const dir = realpathSync(mkdtempSync(join(tmpdir(), "bt-shadow-report-")));
		temps.push(dir);
		write(dir, "AUDIT.md", "# Ledger\n\n<!-- entries below; newest last; appended by scripts/audit.sh -->\n");
		const s9Failed = result({
			at: "2026-11-30T10:00:00.000Z",
			full: {
				exit: 1,
				ms: 320_000,
				failed: ["@bt/web#test (src/Card.test.tsx)"],
			},
			miss: true,
			missed: ["@bt/web#test: related tests only (failing: src/Card.test.tsx)"],
		});
		const s9Passed = result({
			at: "2026-11-30T11:00:00.000Z",
			precise: {
				...result().precise,
				ms: 50_000,
			},
			full: {
				exit: 0,
				ms: 310_000,
				failed: [],
			},
		});
		const s10 = result({
			item: "S10",
			at: "2026-11-30T12:00:00.000Z",
			precise: {
				...result().precise,
				ms: 20_000,
			},
			full: {
				exit: 0,
				ms: 200_000,
				failed: [],
			},
		});
		const b12 = result({
			item: "B12",
			at: "2026-11-30T13:00:00.000Z",
			precise: {
				...result().precise,
				exit: 1,
				ms: 60_000,
				failed: ["turbo"],
			},
			full: {
				exit: 0,
				ms: 400_000,
				failed: [],
			},
			disagreement: true,
			missed: ["turbo"],
		});
		const b13 = result({
			item: "B13",
			at: "2026-11-30T13:30:00.000Z",
			precise: {
				...result().precise,
				ms: 30_000,
			},
			full: {
				exit: 0,
				ms: 250_000,
				failed: [],
			},
		});
		const completed = (id: string, stamp: string, rows: ShadowResult[]) => write(dir, `audit/2026-11-30/${stamp}-${id}-completed.md`, [
			`## 2026-11-30 — ${id} completed`,
			"",
			"| | |",
			"|---|---|",
			"| Entry | story completion |",
			...rows.map(shadowRow),
			"",
			"<details><summary>Grader output</summary>",
			"",
			"| Shadow gate | quoted output, never read `{}` |",
			"</details>",
			"",
		].join("\n"));
		completed("S9", "20261130T110500Z", [s9Failed, s9Passed]);
		completed("S10", "20261130T120500Z", [s10]);
		// S9 again after a fix round (both of its results again), and the run entry naming S10's and the bug's.
		completed("S9", "20261130T121000Z", [s9Failed, s9Passed]);
		write(dir, "audit/2026-11-30/20261130T140000Z-R20261130T090000Z-run.md", renderRunEntry(summarizeRun({
			id: "R20261130T090000Z",
			n: 2,
			c: 2,
			startedAt: "2026-11-30T09:00:00.000Z",
			// S10 and B12 opened pull requests in the run; B13 (a passing gate, then parked) opened none.
			events: [
				...[s10, b12, b13].map((r) => ({
					kind: "shadow",
					id: r.item!,
					shadow: r,
					at: r.at,
				})),
				{
					kind: "pr-open",
					id: "S10",
					pr: 901,
					at: "2026-11-30T12:01:00.000Z",
				},
				{
					kind: "pr-open",
					id: "B12",
					pr: 902,
					at: "2026-11-30T13:01:00.000Z",
				},
			],
		}, {}, {
			abandoned: false,
		}), {
			date: "2026-11-30",
			stamp: "2026-11-30T14:00:00Z",
			head: "`abc1234`",
		}));
		const report = [
			"Shadow trial: 3 of 20 pull requests observed, 1 miss, 1 disagreement",
			"Misses (the full gate failed, the precise gate passed):",
			"- S9, gate at 2026-11-30T10:00:00.000Z (full gate exit 1): @bt/web#test: related tests only (failing: src/Card.test.tsx)",
			"Disagreements (the precise gate failed, the full gate passed):",
			"- B12, gate at 2026-11-30T13:00:00.000Z (full gate exit 0): turbo",
			"Median time over 5 gates: full gate 310 s, precise gate 40 s (the precise gate's tests always run, while the full gate replays every task whose inputs an earlier run already passed, so the two partly measure the cache)",
		].join("\n");
		expect(shadowReport(readLedger(join(dir, "AUDIT.md")))).toBe(report);
		const io = fakeIo();
		expect(main(["report", "--ledger", join(dir, "AUDIT.md")], io)).toBe(0);
		expect(io.lines).toEqual([report]);
		expect(shadowReport([])).toBe([
			"Shadow trial: 0 of 20 pull requests observed, 0 misses, 0 disagreements",
			"Misses (the full gate failed, the precise gate passed): none",
			"Disagreements (the precise gate failed, the full gate passed): none",
			"Median time: no gate recorded yet",
		].join("\n"));
		// Twenty items with a pull request completes the trial: the line says to put it to the owner. Twenty whose run
		// entry names no pull request count toward none.
		const twenty = (pr: boolean) => shadowReport([{
			line: 1,
			date: "2026-11-30",
			kind: "run",
			heading: "",
			shadowGates: Array.from({
				length: 20,
			}, (_, i) => result({
				item: `S${i + 1}`,
				...pr ? {
					pullRequest: 100 + i,
				} : {},
			})),
		}]).split("\n")[0];
		expect(twenty(true)).toBe("Shadow trial: 20 of 20 pull requests observed, 0 misses, 0 disagreements; complete: put it to the owner (adopt the precise gate, an ADR-030 rule 8 change, or keep the full gate)");
		expect(twenty(false)).toBe("Shadow trial: 0 of 20 pull requests observed, 0 misses, 0 disagreements");
		expect(main(["rows"], io)).toBe(2);
		expect(main(["nonsense"], io)).toBe(2);
	});
});

/** The environment for a command in a {@link shadowRepo}: the fake `pnpm` first on PATH, no verify or CI switches. */
function fakeEnv(root: string, extra: Record<string, string> = {}): NodeJS.ProcessEnv
{
	return cleanEnv({
		PATH: `${join(root, ".bin")}:${process.env.PATH ?? ""}`,
		...extra,
	});
}

/**
 * A repository with a `stage` branch and `story/S9` cut from it with one change in its one unit (`pkg`, `@t/pkg`):
 * the real verify.sh, the backlog tool linked in file by file (a linked module resolves its imports from the real
 * folder, and verify-shadow.ts and verify-stamp.ts take the repository from the working directory), a stub
 * verify-plan.ts for verify.sh's own call (the real one's command line reads the real repository), and a fake `pnpm`.
 * The fake answers the precise gate's turbo (`--cache=local:r`) with FAKE_PRECISE_TURBO (or sleeps a minute given
 * FAKE_PRECISE_HANG), its Vitest runs with a "2 test files" summary and FAKE_PRECISE_TESTS, logging BT_VERIFY_FULL to
 * FAKE_ENV_LOG; the full graph with FAKE_STATUS, first writing a Turborepo run summary of a failed `@t/pkg#test` given
 * FAKE_SUMMARY and `--summarize` (a truncated one given FAKE_SUMMARY=corrupt).
 */
function shadowRepo(): string
{
	const root = realpathSync(mkdtempSync(join(tmpdir(), "bt-shadow-")));
	temps.push(root);
	git(root, "init", "-q", "-b", "stage");
	git(root, "config", "user.email", "t@example.com");
	git(root, "config", "user.name", "t");
	git(root, "config", "commit.gpgsign", "false");
	write(root, ".gitignore", "ignored.txt\n.bin/\n.turbo/\n.run/\n");
	write(root, "a.txt", "one\n");
	write(root, "pnpm-workspace.yaml", "packages:\n    - \"pkg\"\n");
	write(root, "pkg/package.json", JSON.stringify({
		name: "@t/pkg",
	}));
	write(root, "turbo.json", "{\"tasks\": {}}\n");
	mkdirSync(join(root, "scripts", "backlog-vault"), {
		recursive: true,
	});
	copyFileSync(join(SCRIPTS, "verify.sh"), join(root, "scripts", "verify.sh"));
	for (const f of readdirSync(VAULT)) if (f !== "verify-plan.ts" && f !== "package.json") symlinkSync(join(VAULT, f), join(root, "scripts", "backlog-vault", f));
	write(root, "scripts/backlog-vault/verify-plan.ts", [
		`export * from ${JSON.stringify(pathToFileURL(join(VAULT, "verify-plan.ts")).href)};`,
		"if (process.argv[1]?.endsWith(\"verify-plan.ts\"))",
		"{",
		"console.log(process.argv.includes(\"--all\") ? \"mode all\" : \"mode narrow\");",
		"console.log(\"filters --filter=//\");",
		"console.log(\"orphan 0\");",
		"console.log(\"changed 1\");",
		"}",
	].join("\n"));
	write(root, ".bin/pnpm", [
		"#!/bin/sh",
		"case \" $* \" in",
		"\t*\" --cache=local:r \"*) [ -n \"$FAKE_PRECISE_HANG\" ] && exec sleep 60; [ -n \"$FAKE_ENV_LOG\" ] && echo \"turbo BT_VERIFY_FULL=${BT_VERIFY_FULL:-}\" >>\"$FAKE_ENV_LOG\"; exit \"${FAKE_PRECISE_TURBO:-0}\" ;;",
		"\t*\" exec vitest \"*) [ -n \"$FAKE_ENV_LOG\" ] && echo \"vitest BT_VERIFY_FULL=${BT_VERIFY_FULL:-}\" >>\"$FAKE_ENV_LOG\"; echo \" Test Files  2 passed (2)\"; exit \"${FAKE_PRECISE_TESTS:-0}\" ;;",
		"esac",
		"if [ -n \"$FAKE_SUMMARY\" ]; then",
		"\tcase \" $* \" in *\" --summarize \"*)",
		"\t\tmkdir -p .turbo/runs pkg/.turbo",
		"\t\tprintf ' FAIL  src/a.test.ts > adds\\n' >pkg/.turbo/turbo-test.log",
		"\t\tif [ \"$FAKE_SUMMARY\" = corrupt ]; then printf '%s' '{\"tasks\":[' >.turbo/runs/run.json; else",
		"\t\tprintf '%s' '{\"tasks\":[{\"taskId\":\"@t/pkg#test\",\"logFile\":\"pkg/.turbo/turbo-test.log\",\"execution\":{\"exitCode\":1}},{\"taskId\":\"@t/pkg#lint\",\"execution\":{\"exitCode\":0}}]}' >.turbo/runs/run.json; fi ;;",
		"\tesac",
		"fi",
		"exit \"${FAKE_STATUS:-0}\"",
		"",
	].join("\n"));
	chmodSync(join(root, ".bin/pnpm"), 0o755);
	git(root, "add", "-A");
	git(root, "commit", "-q", "-m", "base");
	git(root, "checkout", "-q", "-b", "story/S9");
	write(root, "pkg/src/a.ts", "export const a = 1;\n");
	git(root, "add", "-A");
	git(root, "commit", "-q", "-m", "a change");
	return root;
}

/** Runs the copied verify.sh in `root`; `timeout` (ms) stops a run that would block the test (status null). */
function runVerify(root: string, args: string[], env: Record<string, string> = {}, timeout?: number): { status: number | null;
	stdout: string }
{
	const r = spawnSync("bash", ["scripts/verify.sh", ...args], {
		cwd: root,
		encoding: "utf8",
		env: fakeEnv(root, env),
		timeout,
	});
	return {
		status: r.status,
		stdout: `${r.stdout}${r.stderr}`,
	};
}

/**
 * A repository on `story/S900` holding copies of audit.sh and its lib/, the backlog tool linked in, a stub
 * verify-record.ts (the real one reads the real repository's Turborepo runs), a passing grader, a story note and an
 * empty ledger, and a fake `pnpm` whose `verify --all` appends FAKE_RESULT's line to the worktree's shadow log, as
 * the gate's shadow run would, and exits FAKE_STATUS.
 */
function auditRepo(): string
{
	const root = realpathSync(mkdtempSync(join(tmpdir(), "bt-shadow-audit-")));
	temps.push(root);
	git(root, "init", "-q", "-b", "story/S900");
	git(root, "config", "user.email", "t@example.com");
	git(root, "config", "user.name", "t");
	git(root, "config", "commit.gpgsign", "false");
	mkdirSync(join(root, "scripts", "backlog-vault"), {
		recursive: true,
	});
	copyFileSync(join(SCRIPTS, "audit.sh"), join(root, "scripts", "audit.sh"));
	cpSync(join(SCRIPTS, "lib"), join(root, "scripts", "lib"), {
		recursive: true,
	});
	for (const f of readdirSync(VAULT)) if (f !== "verify-record.ts" && f !== "package.json") symlinkSync(join(VAULT, f), join(root, "scripts", "backlog-vault", f));
	write(root, "scripts/backlog-vault/verify-record.ts", "console.log(\"| Gate: tasks that ran | none |\");\n");
	write(root, "ledger/AUDIT.md", "# Ledger\n\n<!-- entries below; newest last; appended by scripts/audit.sh -->\n");
	write(root, "stories/S900.md", "---\nid: S900\ntitle: Test story\ndesign: []\n---\n\nBody.\n");
	write(root, "graders/verify-S900.sh", "#!/usr/bin/env bash\necho 'check 1 PASS: works'\necho '--- verify-S900: 1/1 checks passed ---'\n");
	chmodSync(join(root, "graders/verify-S900.sh"), 0o755);
	write(root, ".bin/pnpm", "#!/bin/sh\n[ \"$1 $2\" = \"verify --all\" ] && cat \"$FAKE_RESULT\" >>\"$(git rev-parse --absolute-git-dir)/bt-verify-shadow.jsonl\"\nexit \"${FAKE_STATUS:-0}\"\n");
	chmodSync(join(root, ".bin/pnpm"), 0o755);
	write(root, ".gitignore", ".bin/\n");
	git(root, "add", "-A");
	git(root, "commit", "-q", "-m", "base");
	return root;
}

function auditEnv(root: string): Record<string, string>
{
	return {
		BT_AUDIT_LEDGER: join(root, "ledger", "AUDIT.md"),
		BT_AUDIT_STORIES: join(root, "stories"),
		BT_AUDIT_GRADERS: join(root, "graders"),
	};
}

function audit(root: string, env: Record<string, string>, gate: ShadowResult, status: string): SpawnSyncReturns<string>
{
	const line = join(root, "..", `${root.split("/").pop()}.result`);
	temps.push(line);
	writeFileSync(line, `${JSON.stringify(gate)}\n`);
	return spawnSync("bash", ["scripts/audit.sh", "story", "S900"], {
		cwd: root,
		encoding: "utf8",
		env: fakeEnv(root, {
			...env,
			FAKE_RESULT: line,
			FAKE_STATUS: status,
		}),
	});
}

/** The completion fragments audit.sh wrote, relative to the ledger's fragment folder. */
function fragments(root: string): string[]
{
	const dir = join(root, "ledger", "audit");
	return existsSync(dir) ? readdirSync(dir).flatMap((d) => readdirSync(join(dir, d)).filter((f) => f.endsWith("-completed.md")).map((f) => `${d}/${f}`)) : [];
}
