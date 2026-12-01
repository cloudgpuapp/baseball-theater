/**
 * review-debt.sh and parity-debt.sh --json: the events behind a review's seed (S163 AC 3), the event kinds.
 * Part of review-debt.test.ts as S225 AC 6 split it; the shared repository and helpers are review-debt-fixture.ts.
 */
import {
	describe, expect, it,
} from "vitest";
import { LEDGER_MARKER } from "./ledger.ts";
import {
	renderFields, renderRecord, sha256,
} from "./text-records.ts";
import { spawnSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import {
	AMENDMENT, cache, commit, debt, git, move, note, RATIFIED, repo, type Report, report, reviewed, STORIES, TIMEOUT, useTempRepo, write,
} from "./review-debt-fixture.ts";

useTempRepo();

describe("review-debt.sh and parity-debt.sh --json: the events behind a review's seed (S163 AC 3)", () =>
{
	it("review-debt.sh: inserted, removed, reprioritized and ac-rewritten name the story", () =>
	{
		reviewed({
			[`${STORIES}/todo/S7.md`]: note("todo"),
			[`${STORIES}/todo/S8.md`]: note("todo").replace("id: S7", "id: S8"),
		});
		write(`${STORIES}/todo/S7.md`, note("todo", {
			ac: "1. It works twice.",
		}).replace("priority: 3", "priority: 4"));
		git("rm", "-q", `${STORIES}/todo/S8.md`);
		write(`${STORIES}/todo/S9.md`, note("todo").replace("id: S7", "id: S9"));
		commit("edits");
		const r = report("review-debt.sh", ["--in-flight", "S9"]);
		expect(r.due).toBe(true);
		expect(r.inFlight).toEqual(["S9"]);
		expect(r.events).toEqual(expect.arrayContaining([
			{
				kind: "reprioritized",
				id: "S7",
			},
			{
				kind: "ac-rewritten",
				id: "S7",
			},
			{
				kind: "removed",
				id: "S8",
			},
			{
				kind: "inserted",
				id: "S9",
			},
		]));
		expect(r.events).toHaveLength(4);
	}, TIMEOUT);

	it("a story closed not_planned since the base is a removed event (read from the issue cache), in both scripts", () =>
	{
		reviewed();
		const later = new Date(Date.now() + 60_000).toISOString();
		const closed = (number: number, title: string, reason: string, at: string) => ({
			number,
			title,
			state: "closed",
			state_reason: reason,
			labels: [{
				name: "story",
			}],
			user: {
				login: "o",
			},
			body: "",
			closed_at: at,
			// A later touch moves updated_at; the removed event reads closed_at.
			updated_at: new Date(Date.now() + 120_000).toISOString(),
		});
		cache([closed(7, "S7: dropped", "not_planned", later), closed(8, "S8: shipped", "completed", later), closed(9, "S9: dropped long ago", "not_planned", "2020-01-01T00:00:00Z")]);
		for (const script of ["review-debt.sh", "parity-debt.sh"])
		{
			const r = report(script);
			expect(r.events.filter((e) => e.kind === "removed"), script).toEqual([{
				kind: "removed",
				id: "S7",
			}]);
		}
	}, TIMEOUT);

	it("a note the migration deleted is not a removal, even under a sed that reads \\t as a literal t (BSD sed)", () =>
	{
		reviewed({
			[`${STORIES}/todo/S7.md`]: note("todo"),
		});
		git("rm", "-q", `${STORIES}/todo/S7.md`);
		write("docs/v3/audit/2026-11-21/20261121T000001Z-S7-migration.md", renderRecord({
			kind: "migration",
			id: "S7",
			date: "2026-11-21",
			stamp: "2026-11-21T00:00:01Z",
			head: "h",
			body: `**Gap:** a\n\n${renderFields({
				priority: 3,
			})}`,
			issue: 7,
			base: "abc1234",
		}));
		commit("the migration");
		// A sed on PATH that, like BSD sed, reads "\t" in a script as a plain "t".
		const bin = join(repo, ".bsd-sed");
		mkdirSync(bin);
		const realSed = spawnSync("bash", ["-c", "command -v sed"], {
			encoding: "utf8",
		}).stdout.trim();
		write(".bsd-sed/sed", `#!/usr/bin/env bash\nargs=()\nfor a in "$@"; do args+=("\${a//\\\\t/t}"); done\nexec ${realSed} "\${args[@]}"\n`);
		spawnSync("chmod", ["+x", join(bin, "sed")]);
		for (const script of ["review-debt.sh", "parity-debt.sh"])
		{
			const run = debt(script, ["--json"], {
				PATH: `${bin}:${process.env.PATH}`,
			});
			expect(run.status, run.stdout).toBe(0);
			const events = (JSON.parse(run.stdout) as Report).events;
			expect(events.filter((e) => e.kind === "removed"), script).toEqual([]);
		}
	}, TIMEOUT);

	it("a body line starting priority: outside the fields block isn't a re-prioritization (records read their fields block)", () =>
	{
		const text = (gap: string) => `**Gap:** ${gap}\n\n**Source:** Feature: X\n\n${renderFields({
			priority: 3,
		})}`;
		const fragment = (kind: "migration" | "edit", stamp: string, body: string, from?: string) => renderRecord({
			kind,
			id: "S7",
			date: "2026-11-21",
			stamp,
			head: "h",
			body,
			issue: 7,
			...(kind === "migration" ? {
				base: "abc1234",
			} : {}),
			...(from ? {
				from,
			} : {}),
		});
		reviewed({
			"docs/v3/audit/2026-11-21/20261121T000001Z-S7-migration.md": fragment("migration", "2026-11-21T00:00:01Z", text("a")),
		});
		write("docs/v3/audit/2026-11-21/20261121T000002Z-S7-edit.md", fragment("edit", "2026-11-21T00:00:02Z", text("a\npriority: 9 is a word here"), sha256(text("a"))));
		commit("an edit that keeps the priority");
		expect(report("review-debt.sh").events.filter((e) => e.kind === "reprioritized")).toEqual([]);
	}, TIMEOUT);

	it("no cache: removed events not counted, and the scripts say so", () =>
	{
		reviewed();
		for (const script of ["review-debt.sh", "parity-debt.sh"])
		{
			const run = debt(script, [], {
				BT_BACKLOG_CACHE: join(repo, "no-such-cache"),
			});
			expect(run.stdout, script).toContain("no cache: removed events not counted");
		}
	}, TIMEOUT);

	it("review-debt.sh: amendment, surface-ratified, adr-changed, package-added and verify-changed name their path", () =>
	{
		reviewed({
			"docs/v3/ARCHITECTURE.md": "# ADRs\n",
		});
		write(AMENDMENT, RATIFIED);
		write("docs/v3/visual/surface/RATIFIED.md", "Ratified.\n");
		write("docs/v3/ARCHITECTURE.md", "# ADRs\n\nADR-020 changed. ADR-012 too.\n");
		write("packages/new/package.json", "{}\n");
		write("package.json", "{\"type\":\"module\",\"scripts\":{\"verify\":\"y\"}}\n");
		commit("design and platform changes");
		const r = report("review-debt.sh");
		expect(r.due).toBe(true);
		expect(r.events).toEqual(expect.arrayContaining([
			{
				kind: "amendment",
				path: AMENDMENT,
			},
			{
				kind: "surface-ratified",
				path: "docs/v3/visual/surface/RATIFIED.md",
			},
			{
				kind: "adr-changed",
				path: "docs/v3/ARCHITECTURE.md",
				adrs: ["ADR-012", "ADR-020"],
			},
			{
				kind: "package-added",
				path: "packages/new",
			},
			{
				kind: "verify-changed",
				path: "package.json",
			},
		]));
	}, TIMEOUT);

	it("review-debt.sh: a change to verify:run alone, the gate behind the verify lock, is verify-changed", () =>
	{
		const pkg = (gate: string) => `{\n"type": "module",\n"scripts": {\n"verify": "scripts/with-verify-lock.sh pnpm verify:run",\n"verify:run": "${gate}"\n}\n}\n`;
		reviewed({
			"package.json": pkg("pnpm build && pnpm size"),
		});
		write("package.json", pkg("pnpm build"));
		commit("the gate drops a step");
		expect(report("review-debt.sh").events).toEqual(expect.arrayContaining([
			{
				kind: "verify-changed",
				path: "package.json",
			},
		]));
	}, TIMEOUT);

	it("review-debt.sh: a change to the gate's own script alone is verify-changed, naming that path", () =>
	{
		// Since ADR-030 the gate lives in scripts/verify.sh and verify-plan.ts, not in package.json's line.
		reviewed({
			"scripts/verify.sh": "turbo run lint test\n",
		});
		write("scripts/verify.sh", "turbo run lint\n");
		commit("the gate drops a task");
		expect(report("review-debt.sh").events).toEqual(expect.arrayContaining([
			{
				kind: "verify-changed",
				path: "scripts/verify.sh",
			},
		]));
	}, TIMEOUT);

	it("review-debt.sh: turbo.json is the gate changing only when its tasks, edges or global inputs change, never a task's inputs", () =>
	{
		const turboJson = (tasks: string, inputs: string) => `{\n// tasks\n"globalDependencies": ["pnpm-lock.yaml"],\n"tasks": {${tasks}"test": {"dependsOn": ["^typecheck"], "inputs": [${inputs}]}}}\n`;
		reviewed({
			"turbo.json": turboJson("", "\"$TURBO_DEFAULT$\""),
		});
		// A story adds a task input (ADR-030 rule 6): not drift.
		write("turbo.json", turboJson("", "\"$TURBO_DEFAULT$\", \"$TURBO_ROOT$/fixtures/**\""));
		commit("an input");
		expect(report("review-debt.sh").events.filter((e: { kind: string }) => e.kind === "verify-changed")).toEqual([]);
		// A new task changes what the gate runs: drift.
		write("turbo.json", turboJson("\"size\": {\"dependsOn\": [\"build\"]}, ", "\"$TURBO_DEFAULT$\", \"$TURBO_ROOT$/fixtures/**\""));
		commit("a task");
		expect(report("review-debt.sh").events).toEqual(expect.arrayContaining([
			{
				kind: "verify-changed",
				path: "turbo.json",
			},
		]));
	}, TIMEOUT);

	it("review-debt.sh and parity-debt.sh: count carries the done IDs", () =>
	{
		reviewed();
		write("docs/v3/AUDIT.md", `# Ledger\n\n${LEDGER_MARKER}\n\n## 2026-11-01 — backlog review (\`continue\`)\n\n## 2026-11-01 — doc parity review (\`continue\`)\n\n${
			[1, 2, 3, 4, 5, 6].map((n) => `## 2026-11-02 — S${n} completed\n`).join("\n")}`);
		commit("6 done");
		for (const script of ["review-debt.sh", "parity-debt.sh"])
		{
			const r = report(script);
			expect(r.done, script).toEqual(["S1", "S2", "S3", "S4", "S5", "S6"]);
			expect(r.events, script).toEqual([
				{
					kind: "count",
					done: ["S1", "S2", "S3", "S4", "S5", "S6"],
				},
			]);
		}
	}, TIMEOUT);

	it("parity-debt.sh: inserted, removed, source-changed, purpose-changed and doc-changed", () =>
	{
		reviewed({
			[`${STORIES}/todo/S7.md`]: note("todo"),
			[`${STORIES}/todo/S8.md`]: note("todo", {
				source: "Pillar: Fast — why. Approved by owner 2026-11-01: \"ok\"",
			}).replace("id: S7", "id: S8"),
			[`${STORIES}/todo/S5.md`]: note("todo").replace("id: S7", "id: S5"),
			"docs/v3/FEATURES.md": "# Features\n",
		});
		write(`${STORIES}/todo/S7.md`, note("todo", {
			source: "Feature: Scoreboard",
		}));
		write(`${STORIES}/todo/S8.md`, note("todo", {
			source: "Pillar: Fast — why. Approved by owner 2026-11-01: \"ok\"",
			ac: "1. Faster.",
		}).replace("id: S7", "id: S8"));
		git("rm", "-q", `${STORIES}/todo/S5.md`);
		write(`${STORIES}/todo/S9.md`, note("todo").replace("id: S7", "id: S9"));
		write("docs/v3/FEATURES.md", "# Features\n\n| **Scoreboard** | x |\n");
		commit("edits");
		const r = report("parity-debt.sh");
		expect(r.due).toBe(true);
		expect(r.events).toEqual(expect.arrayContaining([
			{
				kind: "doc-changed",
				path: "docs/v3/FEATURES.md",
			},
			{
				kind: "source-changed",
				id: "S7",
			},
			{
				kind: "purpose-changed",
				id: "S8",
			},
			{
				kind: "removed",
				id: "S5",
			},
			{
				kind: "inserted",
				id: "S9",
			},
		]));
		expect(r.events).toHaveLength(5);
	}, TIMEOUT);

	it.each(["review-debt.sh", "parity-debt.sh"])("%s: a note moved to another status folder with no other change gives no event", (script) =>
	{
		reviewed({
			[`${STORIES}/todo/S7.md`]: note("todo"),
		});
		move(`${STORIES}/todo/S7.md`, `${STORIES}/done/S7.md`);
		write(`${STORIES}/done/S7.md`, note("done"));
		commit("S7 done");
		const r = report(script);
		expect(r).toMatchObject({
			due: false,
			events: [],
		});
	}, TIMEOUT);

});
