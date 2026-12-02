/**
 * B894 (#894): a push to `stage` whose build inputs are unchanged since staging's last deploy still
 * records a deployment to GitHub's `staging` environment, so the deployments page always shows the
 * latest `stage` commit (owner, 2026-12-02, asked how the deploy should show each push to `stage`:
 * "Record 'no changes' too (Recommended)"; "When a push changes nothing the app is built from, the
 * staging job still records a deployment saying 'no build changes since <commit>'"). Before it, the
 * skip left no trace there, so a day of docs and design merges looked like staging had stopped deploying.
 *
 * These tests read `.github/workflows/deploy.yml` and run the recording step's own script against a
 * stand-in `gh`, so the request bodies GitHub would get are checked, not just the step's text. The
 * record is made by the `staging-inputs` job, which names no environment and holds no secrets, so
 * nothing is installed, built or deployed and staging keeps serving the same Worker.
 */
import { spawnSync } from "node:child_process";
import {
	chmodSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync,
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
	environment?: unknown;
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

/** Runs the record step's script with a stand-in `gh` that answers the create call with id 4242, returning the calls it got. */
function runRecord(step: Step, served: string, sha: string): { status: number | null;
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
		"n=$(ls \"$GH_LOG\" | wc -l)",
		"printf '%s\\n' \"$@\" >\"$GH_LOG/$n.args\"",
		"cat >\"$GH_LOG/$n.body\"",
		"case \"$*\" in *\"/deployments/\"*) ;; *\"/deployments \"*) echo 4242 ;; esac",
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
		},
	});
	const calls = readdirSync(log).filter((name) => name.endsWith(".args")).sort().map((name) =>
	{
		const n = name.slice(0, -".args".length);
		return {
			args: readFileSync(join(log, name), "utf8").trimEnd().split("\n"),
			body: JSON.parse(readFileSync(join(log, `${n}.body`), "utf8") || "null") as unknown,
		};
	});
	return {
		status: result.status,
		stderr: result.stderr,
		calls,
	};
}

describe("deploy.yml records a staging deployment when a push has no build changes (#894)", () =>
{
	it("staging-inputs records one, only on the unchanged path, between writing the covers record and storing it (#894)", () =>
	{
		const step = recordStep();
		expect(step, "a staging-inputs step that records a deployment to the staging environment").toBeDefined();
		// Exactly the path that stores the covers record: never on a deploy (the staging job's environment
		// records that one), and never when staging already stands for a newer commit (an older run landing
		// late would make an older commit look newest).
		expect(step?.if).toBe(UNCHANGED);
		// Before the covers record is stored, so a failed record fails the run with nothing stored and a
		// re-run records both; once stored, a re-run finds staging standing for this commit and skips.
		const cover = decideSteps.findIndex((s) => /build-inputs\.ts cover /.test(s.run ?? ""));
		const store = decideSteps.findIndex((s) => /actions\/upload-artifact@v4/.test(s.uses ?? ""));
		expect(cover).toBeGreaterThan(-1);
		expect(decideSteps.indexOf(step!)).toBe(cover + 1);
		expect(store).toBe(cover + 2);
		expect(store).toBe(decideSteps.length - 1);
		// The token only on this step, the served commit from the served check, a failure failing the job.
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
		expect(calls.map((call) => call.args.slice(0, 4))).toEqual([
			["api", "-X", "POST", "repos/owner/repo/deployments"],
			["api", "-X", "POST", "repos/owner/repo/deployments/4242/statuses"],
		]);
		const description = `no build changes since ${served}`;
		// This run's commit, so the page shows the latest stage commit; the served commit in the
		// description and the payload, so a reader of the newest deployment still learns what is served.
		// No required contexts: this run's own checks are still going, and GitHub would refuse it.
		expect(calls[0]?.body).toEqual({
			ref: sha,
			environment: "staging",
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
			environment_url: "https://stage.baseball.theater",
			log_url: "https://github.com/owner/repo/actions/runs/77",
			description,
			auto_inactive: false,
		});
	});

	it("the staging job still runs only to deploy, so the unchanged path deploys nothing and records once (#894)", () =>
	{
		const staging = jobs.staging ?? {};
		expect(staging.if).toContain("((needs.staging-inputs.result == 'success' && needs.staging-inputs.outputs.deploy == 'true') || needs.staging-inputs.result == 'cancelled')");
		expect(decideSteps.some((step) => /wrangler deploy|pnpm install/.test(step.run ?? ""))).toBe(false);
	});
});
