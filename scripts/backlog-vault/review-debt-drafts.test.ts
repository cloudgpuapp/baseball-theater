/**
 * review-debt.sh: drafts and Source-link-only edits never make a design intake due, and the done and in-flight counts (S156 AC 13).
 * Part of review-debt.test.ts as S225 AC 6 split it; the shared repository and helpers are review-debt-fixture.ts.
 */
import {
	describe, expect, it,
} from "vitest";
import { LEDGER_MARKER } from "./ledger.ts";

import { spawnSync } from "node:child_process";
import { join } from "node:path";
import {
	AMENDMENT, commit, debt, DOUBT, DRAFT, DRAFT_MENTIONING, git, RATIFIED, repo, reviewed, TIMEOUT, useTempRepo, write,
} from "./review-debt-fixture.ts";

useTempRepo();

describe("review-debt.sh: drafts and Source-link-only edits never make a design intake due", () =>
{
	it("a draft amendment added after the review: not due", () =>
	{
		reviewed();
		write(AMENDMENT, DRAFT);
		commit("draft");
		const run = debt();
		expect(run.status, run.stdout).toBe(0);
		expect(run.stdout).toContain("not due");
	}, TIMEOUT);

	it("a ratified amendment added: intake due", () =>
	{
		reviewed();
		write(AMENDMENT, RATIFIED);
		commit("ratified");
		const run = debt();
		expect(run.status, run.stdout).toBe(1);
		expect(run.stdout).toContain("design intake review is due");
		expect(run.stdout).toContain("A2.md added or changed");
	}, TIMEOUT);

	it("a draft then ratified: intake due", () =>
	{
		reviewed();
		write(AMENDMENT, DRAFT);
		commit("draft");
		write(AMENDMENT, RATIFIED);
		commit("ratify");
		const run = debt();
		expect(run.status, run.stdout).toBe(1);
		expect(run.stdout).toContain("design intake review is due");
	}, TIMEOUT);

	it("a draft that says \"ratified by\" in a sentence is still a draft: not due", () =>
	{
		reviewed();
		write(AMENDMENT, DRAFT_MENTIONING);
		commit("draft");
		const run = debt();
		expect(run.status, run.stdout).toBe(0);
	}, TIMEOUT);

	it("a draft marker with a real \"Ratified by:\" line counts as ratified: intake due", () =>
	{
		reviewed();
		write(AMENDMENT, DOUBT);
		commit("doubt");
		const run = debt();
		expect(run.status, run.stdout).toBe(1);
		expect(run.stdout).toContain("design intake review is due");
	}, TIMEOUT);

	it("a draft deleted after the review: not due", () =>
	{
		reviewed({
			[AMENDMENT]: DRAFT,
		});
		git("rm", "-q", AMENDMENT);
		commit("drop the draft");
		const run = debt();
		expect(run.status, run.stdout).toBe(0);
	}, TIMEOUT);

	it("a ratified amendment deleted after the review: intake due", () =>
	{
		reviewed({
			[AMENDMENT]: RATIFIED,
		});
		git("rm", "-q", AMENDMENT);
		commit("drop the amendment");
		const run = debt();
		expect(run.status, run.stdout).toBe(1);
		expect(run.stdout).toContain("design intake review is due");
	}, TIMEOUT);

	it("a ratified amendment whose only change is its Source: link: not due", () =>
	{
		reviewed({
			[AMENDMENT]: `${RATIFIED}\nSource: https://www.figma.com/design/f\n`,
		});
		write(AMENDMENT, `${RATIFIED}\nSource: https://www.figma.com/design/f?node-id=1-2\n`);
		commit("link only");
		const run = debt();
		expect(run.status, run.stdout).toBe(0);
		expect(run.stdout).toContain("not due");
	}, TIMEOUT);

	it("a ratified amendment whose Source: link and another line change: intake due", () =>
	{
		reviewed({
			[AMENDMENT]: `${RATIFIED}\nSource: https://www.figma.com/design/f\n`,
		});
		write(AMENDMENT, `${RATIFIED}\nSource: https://www.figma.com/design/f?node-id=1-2\nThe bar is gold.\n`);
		commit("link and a rule");
		const run = debt();
		expect(run.status, run.stdout).toBe(1);
		expect(run.stdout).toContain("A2.md added or changed");
	}, TIMEOUT);

	it("a ratified amendment whose Source: line names a different frame: intake due", () =>
	{
		reviewed({
			[AMENDMENT]: `${RATIFIED}\nSource: https://www.figma.com/design/f — frames \`a-mobile\` and \`a-desktop\`\n`,
		});
		write(AMENDMENT, `${RATIFIED}\nSource: https://www.figma.com/design/f — frames \`a-mobile\`, \`a-medium\` and \`a-desktop\`\n`);
		commit("another frame");
		const run = debt();
		expect(run.status, run.stdout).toBe(1);
		expect(run.stdout).toContain("A2.md added or changed");
	}, TIMEOUT);

	it("a ratified amendment whose Source: link changes and a line starting \"-- \" goes: intake due", () =>
	{
		reviewed({
			[AMENDMENT]: `${RATIFIED}\nSource: https://www.figma.com/design/f\n-- the bar is gold\n`,
		});
		write(AMENDMENT, `${RATIFIED}\nSource: https://www.figma.com/design/f?node-id=1-2\n`);
		commit("link and a dash line");
		const run = debt();
		expect(run.status, run.stdout).toBe(1);
		expect(run.stdout).toContain("A2.md added or changed");
	}, TIMEOUT);

	it("a ratified amendment added holding only a Source: line: intake due", () =>
	{
		reviewed();
		write(AMENDMENT, "Source: https://www.figma.com/design/f\n");
		commit("source only, new");
		const run = debt();
		expect(run.status, run.stdout).toBe(1);
		expect(run.stdout).toContain("A2.md added or changed");
	}, TIMEOUT);

	it("a surface's RATIFIED.md added: intake due", () =>
	{
		reviewed();
		write("docs/v3/visual/surface/RATIFIED.md", "Ratified.\n");
		commit("ratify the surface");
		const run = debt();
		expect(run.status, run.stdout).toBe(1);
		expect(run.stdout).toContain("RATIFIED.md added or changed");
	}, TIMEOUT);
});

/** A story note as `pnpm backlog:build` writes it, enough for the debt scripts' checks. */

describe("review-debt.sh and parity-debt.sh: the done and in-flight counts (S156 AC 13)", () =>
{
	/** A ledger with `n` stories completed since the reviews `reviewed()` logs. */
	function completed(n: number): void
	{
		const lines = Array.from({
			length: n,
		}, (_, i) => `## 2026-11-0${i + 2} — S${i + 1} completed\n`).join("");
		write("docs/v3/AUDIT.md", `# Ledger\n\n${LEDGER_MARKER}\n\n## 2026-11-01 — backlog review (\`continue\`)\n\n## 2026-11-01 — doc parity review (\`continue\`)\n\n${lines}`);
		commit(`${n} done`);
	}

	it("5 done and 2 in flight (--in-flight): reports both, and that a review is due at the next done", () =>
	{
		reviewed();
		completed(5);
		for (const script of ["review-debt.sh", "parity-debt.sh"])
		{
			const run = debt(script, ["--in-flight", "S201,S202"]);
			expect(run.stdout, script).toMatch(/5 of 6 stories done since the last (backlog|doc parity) review; 2 in flight \(S201, S202\)\./);
			expect(run.stdout, script).toContain("A review is due at the next `done`; it starts beside the in-flight items");
		}
	}, TIMEOUT);

	it("reads the in-flight items from the run's .run/claims/<ID>.json files when no --in-flight is given", () =>
	{
		reviewed();
		write(".gitignore", "node_modules\n.run/\n");
		write(".run/claims/S41.json", "{}\n");
		write(".run/claims/S300.json", "{}\n");
		write(".run/claims/notes.txt", "not a claim\n");
		commit("ignore .run");
		const run = debt();
		expect(run.status, run.stdout).toBe(0);
		expect(run.stdout).toContain("0 of 6 stories done since the last backlog review; 2 in flight (S41, S300).");
		// An explicit empty --in-flight says none are, whatever the claim files hold.
		expect(debt("review-debt.sh", ["--in-flight", ""]).stdout).toContain("; 0 in flight.");
	}, TIMEOUT);

	it("6 done is due by count and still prints the counts", () =>
	{
		reviewed();
		completed(6);
		const run = debt("review-debt.sh", ["--in-flight", "S201"]);
		expect(run.status, run.stdout).toBe(1);
		expect(run.stdout).toContain("6 stories done since (S1, S2, S3, S4, S5, S6)");
		expect(run.stdout).toContain("6 of 6 stories done since the last backlog review; 1 in flight (S201).");
	}, TIMEOUT);

	it("--in-flight with no value exits 2 at once instead of looping", () =>
	{
		reviewed();
		for (const script of ["review-debt.sh", "parity-debt.sh"])
		{
			const run = spawnSync("bash", [join(repo, "scripts", script), "--in-flight"], {
				cwd: repo,
				encoding: "utf8",
				timeout: 10_000,
			});
			expect(run.signal, script).toBeNull();
			expect(run.status, script).toBe(2);
			expect(run.stderr, script).toContain("usage:");
		}
	}, TIMEOUT);
});

/** A debt script's `--json` report (S163 AC 3). */
