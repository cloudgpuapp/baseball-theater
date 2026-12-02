/**
 * B894 (#894): a code push to `stage` whose verify passes and whose build inputs are unchanged since
 * staging's last deploy still records a deployment to GitHub's `staging` environment, so the deployments
 * page shows the newest code push to `stage` whose verify passed, not only the newest deploy (owner,
 * 2026-12-02, asked how the deploy should show each push to `stage`, chose "Record 'no changes' too
 * (Recommended)", the option that records a deployment saying "no build changes since <commit>" when a
 * push changes nothing the app is built from). A docs-only push (owner, 2026-12-02: "Code pushes only
 * (Recommended)"), or one whose verify fails or times out, records nothing; neither does a run whose
 * `staging-inputs` job fails at any step (its record call included), and when runs race the `staging`
 * job's own environment records them instead (#898). Before it, the skip left no trace there, so a day of
 * docs and design merges looked like staging had stopped deploying.
 *
 * These tests read `.github/workflows/deploy.yml` and run the recording step's own script against a
 * stand-in `gh`, so the request bodies GitHub would get are checked, not just the step's text. The
 * record is made by the `staging-inputs` job, which names no environment and holds no secrets, so
 * nothing is installed, built or deployed and staging keeps serving the same Worker.
 */
import { spawnSync } from "node:child_process";
import {
	chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
	afterEach, describe, expect, it,
} from "vitest";
import { parse as parseYaml } from "yaml";

const DEPLOY_YML = fileURLToPath(new URL("../../.github/workflows/deploy.yml", import.meta.url));

/** A deploy.yml step, as far as these tests read it. */
interface Step
{
	name?: string;
	uses?: string;
	if?: string;
	run?: string;
	shell?: string;
	env?: Record<string, string>;
}

/** A deploy.yml job, as far as these tests read it. */
interface Job
{
	if?: string;
	environment?: string | { name?: string;
		url?: string; };
	permissions?: Record<string, string>;
	steps?: Step[];
}

const jobs = (parseYaml(readFileSync(DEPLOY_YML, "utf8")) as { jobs: Record<string, Job> }).jobs;
const decide = jobs["staging-inputs"] ?? {};
const decideSteps = decide.steps ?? [];

/** The path on which staging-inputs finds the inputs unchanged and stores the `covers` record. */
const UNCHANGED = "steps.served.outputs.deploy == 'true' && steps.inputs.outputs.build == 'false'";

/** The step that records the no-change deployment: the one that calls GitHub's deployments API. */
function recordStep(): Step | undefined
{
	return decideSteps.find((step) => /repos\/\$GITHUB_REPOSITORY\/deployments/.test(step.run ?? ""));
}

const dirs: string[] = [];
afterEach(() =>
{
	for (const dir of dirs.splice(0)) rmSync(dir, {
		recursive: true,
		force: true,
	});
});

/** One call the stand-in `gh` received: its arguments and the body it read on stdin. */
interface Call
{
	args: string[];
	body: unknown;
}

/**
 * Runs the record step's script with a stand-in `gh` that behaves like gh where the step relies on it:
 * it reads a request body from stdin only after `--input -` (real gh otherwise sends none), answers with
 * the whole JSON object unless `--jq` picks from it (the create call's answer has id 4242), and fails with
 * an HTTP 500 on the call numbered `fail` (0 the create, 1 the status). Returns the calls it got.
 */
function runRecord(step: Step, served: string, sha: string, fail?: number): { status: number | null;
	stdout: string;
	stderr: string;
	calls: Call[]; }
{
	const dir = mkdtempSync(join(tmpdir(), "staging-deployment-"));
	dirs.push(dir);
	const bin = join(dir, "bin");
	const log = join(dir, "log");
	mkdirSync(bin);
	mkdirSync(log);
	writeFileSync(join(bin, "gh"), [
		"#!/bin/bash",
		"set -u",
		// Arithmetic expansion drops the spaces some `wc -l` (macOS's) pad the count with.
		"n=$(( $(find \"$GH_LOG\" -name '*.args' | wc -l) ))",
		"printf '%s\\n' \"$@\" >\"$GH_LOG/$n.args\"",
		"input='' filter='' prev=''",
		"for arg in \"$@\"; do",
		"\tif [ \"$prev\" = --input ]; then input=\"$arg\"; fi",
		"\tif [ \"$prev\" = --jq ]; then filter=\"$arg\"; fi",
		"\tprev=\"$arg\"",
		"done",
		"if [ \"$input\" = - ]; then cat >\"$GH_LOG/$n.body\"; fi",
		"if [ \"$n\" = \"${GH_FAIL:-}\" ]; then echo 'HTTP 500: Server Error' >&2; exit 1; fi",
		"case \"$*\" in",
		"\t*/statuses*) answer='{\"id\":1,\"state\":\"success\"}' ;;",
		"\t*) answer='{\"id\":4242,\"url\":\"https://api.github.com/repos/owner/repo/deployments/4242\"}' ;;",
		"esac",
		"if [ -n \"$filter\" ]; then printf '%s' \"$answer\" | jq -r \"$filter\"; else printf '%s\\n' \"$answer\"; fi",
		"",
	].join("\n"));
	chmodSync(join(bin, "gh"), 0o755);
	const result = spawnSync("bash", ["-c", step.run ?? ""], {
		encoding: "utf8",
		env: {
			PATH: `${bin}:${process.env.PATH ?? "/usr/bin:/bin"}`,
			HOME: process.env.HOME ?? "/tmp",
			GH_LOG: log,
			GH_TOKEN: "token",
			SERVED: served,
			GITHUB_SHA: sha,
			GITHUB_REPOSITORY: "owner/repo",
			GITHUB_SERVER_URL: "https://github.com",
			GITHUB_RUN_ID: "77",
			GH_FAIL: fail === undefined ? "" : String(fail),
		},
	});
	const calls = readdirSync(log).filter((name) => name.endsWith(".args")).sort().map((name) =>
	{
		const body = join(log, `${name.slice(0, -".args".length)}.body`);
		return {
			args: readFileSync(join(log, name), "utf8").trimEnd().split("\n"),
			// No body file: the call sent no body (no `--input -`).
			body: existsSync(body) ? JSON.parse(readFileSync(body, "utf8") || "null") as unknown : null,
		};
	});
	return {
		status: result.status,
		stdout: result.stdout,
		stderr: result.stderr,
		calls,
	};
}

describe("deploy.yml records a staging deployment when a push has no build changes (#894)", () =>
{
	it("staging-inputs records one, only on the unchanged path, after storing the covers record, as the job's last step (#894)", () =>
	{
		const step = recordStep();
		expect(step, "a staging-inputs step that records a deployment to the staging environment").toBeDefined();
		// Exactly the path that stores the covers record: never on a deploy (the staging job's environment
		// records that one), and never when staging already stands for a newer commit (an older run landing
		// late would make an older commit look newest).
		expect(step?.if).toBe(UNCHANGED);
		// After the covers record is stored, so a failed record still leaves it: an older run queued behind
		// finds staging standing for this commit and never deploys over it (a re-run finds the same, skips
		// this step and adds no record). A failed store skips this step, and a re-run does both once.
		const cover = decideSteps.findIndex((s) => /build-inputs\.ts cover /.test(s.run ?? ""));
		const store = decideSteps.findIndex((s) => /actions\/upload-artifact@v4/.test(s.uses ?? ""));
		expect(cover).toBeGreaterThan(-1);
		expect(store).toBe(cover + 1);
		expect(decideSteps.indexOf(step!)).toBe(store + 1);
		expect(decideSteps.indexOf(step!)).toBe(decideSteps.length - 1);
		// This step's env is exactly the token and the served commit from the served check; a failure fails the job.
		expect(step?.env).toEqual({
			GH_TOKEN: "${{ github.token }}",
			SERVED: "${{ steps.served.outputs.served }}",
		});
		expect(step?.shell).toBe("bash");
		expect(step?.run).toContain("set -euo pipefail");
		expect(step?.run).not.toMatch(/\|\| true|\$\{\{/);
	});

	it("the job may write deployments, and still names no environment and reads no secret (#894)", () =>
	{
		expect(decide.permissions?.deployments).toBe("write");
		expect(decide.environment).toBeUndefined();
		expect(JSON.stringify(decide)).not.toContain("secrets.");
	});

	it("the record is a deployment of this commit to staging, saying no build changes since the served commit, at staging's address (#894)", () =>
	{
		const step = recordStep();
		expect(step, "a staging-inputs step that records a deployment to the staging environment").toBeDefined();
		const served = "a".repeat(40);
		const sha = "b".repeat(40);
		const {
			status, stderr, calls,
		} = runRecord(step!, served, sha);
		expect(status, stderr).toBe(0);
		// Every argument: each body goes on stdin (`--input -`), and the status goes to the id the create returned.
		expect(calls.map((call) => call.args)).toEqual([
			["api", "-X", "POST", "repos/owner/repo/deployments", "--input", "-", "--jq", ".id"],
			["api", "-X", "POST", "repos/owner/repo/deployments/4242/statuses", "--input", "-"],
		]);
		// The environment and address the staging job deploys to.
		const environment = jobs.staging?.environment;
		const name = typeof environment === "string" ? environment : environment?.name;
		const url = typeof environment === "string" ? undefined : environment?.url;
		expect(name).toBeDefined();
		expect(url).toBeDefined();
		const description = `no build changes since ${served}`;
		// This run's commit, so the page shows the latest stage commit; the served commit in the
		// description and the payload, so a reader of the newest deployment still learns what is served.
		// No required contexts: this run's own checks are still going, and GitHub would refuse it.
		expect(calls[0]?.body).toEqual({
			ref: sha,
			environment: name,
			description,
			auto_merge: false,
			required_contexts: [],
			payload: {
				served,
			},
			production_environment: false,
			transient_environment: false,
		});
		// Staging's address; the deploy that built what staging serves stays active.
		expect(calls[1]?.body).toEqual({
			state: "success",
			environment_url: url,
			log_url: "https://github.com/owner/repo/actions/runs/77",
			description,
			auto_inactive: false,
		});
	});

	it("a failed GitHub call fails the step, and a failed create makes no status call (#894)", () =>
	{
		const step = recordStep();
		expect(step, "a staging-inputs step that records a deployment to the staging environment").toBeDefined();
		const created = runRecord(step!, "a".repeat(40), "b".repeat(40), 0);
		expect(created.status, created.stdout).not.toBe(0);
		expect(created.calls).toHaveLength(1);
		const statused = runRecord(step!, "a".repeat(40), "b".repeat(40), 1);
		expect(statused.status, statused.stdout).not.toBe(0);
		expect(statused.calls).toHaveLength(2);
		expect(statused.stdout).not.toContain("recorded staging deployment");
	});
});
