/**
 * review-debt.sh and parity-debt.sh inside an open /run-backlog run: the review tracker and its ceiling decide.
 * Part of review-debt.test.ts as S225 AC 6 split it; the shared repository and helpers are review-debt-fixture.ts.
 */
import {
	describe, expect, it,
} from "vitest";

import {
	commit, debt, git, reviewed, useTempRepo, write,
} from "./review-debt-fixture.ts";

useTempRepo();

describe("review-debt.sh and parity-debt.sh inside an open /run-backlog run: the review tracker and its ceiling decide (owner, 2026-11-24)", () =>
{
	const journal = (events: Record<string, unknown>[]) => write(".run/run.json", JSON.stringify({
		id: "R20261124T090000Z",
		n: 10,
		c: 2,
		startedAt: "2026-11-24T09:00:00.000Z",
		events,
	}));
	const at = (m: number) => new Date(Date.parse("2026-11-24T09:00:00.000Z") + m * 60_000).toISOString();
	const score = (m: number, review: string, value: number, threshold: number) => ({
		kind: "review-score",
		review,
		score: value,
		threshold,
		due: value >= threshold,
		reason: `focus ${review} ${value}`,
		at: at(m),
	});
	const jsonDue = (script: string) => (JSON.parse(debt(script, ["--json"]).stdout) as { due: boolean }).due;

	it("with nothing scored and nothing changed, neither review is due, and both say they are inside the run", () =>
	{
		reviewed({
			".gitignore": "node_modules\n.run/\n",
		});
		journal([]);
		for (const script of ["review-debt.sh", "parity-debt.sh"])
		{
			const r = debt(script);
			expect(r.status, r.stdout).toBe(0);
			expect(r.stdout).toContain("inside run R20261124T090000Z");
			expect(r.stdout).toContain("has scored nothing");
		}
	});

	it("a drift event that would make the backlog review due outside a run is only weighed inside one", () =>
	{
		reviewed({
			".gitignore": "node_modules\n.run/\n",
		});
		write("packages/new/package.json", "{}\n");
		commit("a new workspace package");
		expect(debt().status).toBe(1);
		journal([]);
		const r = debt();
		expect(r.status, r.stdout).toBe(0);
		expect(r.stdout).toContain("what the review tracker weighs");
		expect(r.stdout).toContain("new workspace package: packages/new");
		expect(jsonDue("review-debt.sh")).toBe(false);
	});

	it("the tracker's newest score over its threshold makes that review due, and only that one; a later review-start clears it", () =>
	{
		reviewed({
			".gitignore": "node_modules\n.run/\n",
		});
		journal([score(1, "parity", 8, 6)]);
		const parity = debt("parity-debt.sh");
		expect(parity.status, parity.stdout).toBe(1);
		expect(parity.stdout).toContain("newest score is 8/10 against its threshold 6");
		expect(parity.stdout).toContain("focus parity 8");
		expect(jsonDue("parity-debt.sh")).toBe(true);
		expect(debt().status).toBe(0);
		expect(jsonDue("review-debt.sh")).toBe(false);
		journal([score(1, "parity", 8, 6), {
			kind: "review-start",
			review: "parity",
			at: at(2),
		}]);
		expect(debt("parity-debt.sh").status).toBe(0);
	});

	it("the ceiling: a rule change since the review last logged forces both, whatever the score", () =>
	{
		reviewed({
			".gitignore": "node_modules\n.run/\n",
			".claude/agents/x.md": "one\n",
		});
		write(".claude/agents/x.md", "two\n");
		commit("an agent definition changed");
		journal([score(1, "backlog", 0, 9), score(1, "parity", 0, 9)]);
		for (const script of ["review-debt.sh", "parity-debt.sh"])
		{
			const r = debt(script);
			expect(r.status, r.stdout).toBe(1);
			expect(r.stdout).toContain("ceiling reached: .claude/agents/x.md changed");
		}
	});

	it("the ceiling: frame note 00's review log (its Last review / Earlier review entries) changing alone forces neither review; a rule edit there forces both", () =>
	{
		// Every backlog review rewrites these entries, so counting them made each backlog review force another doc
		// parity review (owner, 2026-11-26: "Skip this one, fix it in S221's rules PR (Recommended)").
		const frame = "docs/v3/backlog/frame/00 Baseball Theater v3 — Checkable backlog.md";
		const note = (rule: string, log: string) =>
			`# Backlog\n\n1. ${rule}\n\n### Backlog reviews\n\n**Last review:** ${log}\n\n- **Amended:** S1.\n\n**Earlier review:** 2026-11-01.\n\n**Next review due:** by count.\n\n- a chore\n`;
		reviewed({
			".gitignore": "node_modules\n.run/\n",
			[frame]: note("Rule one.", "2026-11-02."),
		});
		write(frame, note("Rule one.", "2026-11-03, focused.\n\n- **Amended:** S2.\n\n**Earlier review:** 2026-11-02."));
		commit("a backlog review's log entry");
		journal([score(1, "backlog", 0, 9), score(1, "parity", 0, 9)]);
		for (const script of ["parity-debt.sh", "review-debt.sh"])
		{
			const r = debt(script);
			expect(r.status, r.stdout).toBe(0);
			expect(r.stdout).not.toContain("ceiling reached");
		}
		write(frame, note("Rule one, amended.", "2026-11-03, focused.\n\n- **Amended:** S2.\n\n**Earlier review:** 2026-11-02."));
		commit("a backlog rule changed");
		for (const script of ["parity-debt.sh", "review-debt.sh"])
		{
			const r = debt(script);
			expect(r.status, r.stdout).toBe(1);
			expect(r.stdout).toContain(`ceiling reached: ${frame} changed`);
		}
	});

	it("the ceiling: a frame note 00 without exactly one of each review-log marker counts whole, so even a log-only edit forces both", () =>
	{
		// Two `**Last review:**` lines (or none) leave the log's edges unknown; skipping anything could hide a rule edit.
		const frame = "docs/v3/backlog/frame/00 Baseball Theater v3 — Checkable backlog.md";
		const note = (log: string) =>
			`# Backlog\n\n1. Rule one.\n\n**Last review:** ${log}\n\n**Last review:** 2026-11-01.\n\n**Next review due:** by count.\n`;
		reviewed({
			".gitignore": "node_modules\n.run/\n",
			[frame]: note("2026-11-02."),
		});
		write(frame, note("2026-11-03."));
		commit("a review-log-only edit in a note with two Last review markers");
		journal([score(1, "backlog", 0, 9), score(1, "parity", 0, 9)]);
		for (const script of ["parity-debt.sh", "review-debt.sh"])
		{
			const r = debt(script);
			expect(r.status, r.stdout).toBe(1);
			expect(r.stdout).toContain(`ceiling reached: ${frame} changed`);
		}
	});

	it("the ceiling: pnpm verify itself changing forces it", () =>
	{
		reviewed({
			".gitignore": "node_modules\n.run/\n",
		});
		write("package.json", "{\"type\":\"module\",\"scripts\":{\"verify\":\"y\"}}\n");
		commit("the gate moved");
		journal([]);
		const r = debt("parity-debt.sh");
		expect(r.status, r.stdout).toBe(1);
		expect(r.stdout).toContain("ceiling reached: package.json (pnpm verify itself) changed");
	});

	it("the ceiling: ten stories merged since the run started force it; bugs don't count", () =>
	{
		reviewed({
			".gitignore": "node_modules\n.run/\n",
		});
		const merged = (prefix: string, n: number) => Array.from({
			length: n,
		}, (_, k) => ({
			kind: "merged",
			id: `${prefix}${k + 1}`,
			at: at(k + 1),
		}));
		journal([...merged("S", 9), ...merged("B", 4)]);
		expect(debt().status).toBe(0);
		journal(merged("S", 10));
		const r = debt();
		expect(r.status, r.stdout).toBe(1);
		expect(r.stdout).toContain("10 stories merged since the backlog review last ran in this run");
	});

	it("the baseline: rule changes count from the review's start base; a rules pull request merged between its start and its log still forces it, its own rule edits don't", () =>
	{
		reviewed({
			".gitignore": "node_modules\n.run/\n",
			"CLAUDE.md": "one\n",
			"docs/v3/LOOP.md": "one\n",
		});
		const start = git("rev-parse", "HEAD");
		journal([{
			kind: "review-start",
			review: "backlog",
			base: start,
			at: at(1),
		}]);
		expect(debt().status).toBe(0);
		// A rules pull request merges while the review runs.
		write("CLAUDE.md", "two\n");
		commit("a rules pull request");
		let r = debt();
		expect(r.status, r.stdout).toBe(1);
		expect(r.stdout).toContain("ceiling reached: CLAUDE.md changed");
		// The review's own pull request, branched from its start: an edit to LOOP.md and its verdict entry, stamped
		// after its start, merged after the rules pull request.
		git("checkout", "-q", "-b", "review", start);
		write("docs/v3/LOOP.md", "two\n");
		write("docs/v3/audit/2026-11-24/20261124T100000Z-backlog-review.md", "## 2026-11-24 — backlog review (`continue`)\n\n| | |\n|---|---|\n");
		commit("the review's own pull request");
		git("checkout", "-q", "main");
		git("merge", "-q", "--no-ff", "-m", "merge the review", "review");
		r = debt();
		expect(r.status, r.stdout).toBe(1);
		expect(r.stdout).toContain("ceiling reached: CLAUDE.md changed");
		expect(r.stdout).not.toContain("LOOP.md");
	});

	it("the baseline: before the review's first start, its own entry; a start base this checkout doesn't contain is no change", () =>
	{
		reviewed({
			".gitignore": "node_modules\n.run/\n",
			"CLAUDE.md": "one\n",
		});
		write("CLAUDE.md", "two\n");
		commit("a rules change after the last review");
		journal([]);
		expect(debt().status).toBe(1);
		journal([{
			kind: "review-start",
			review: "backlog",
			base: "0123456789abcdef0123456789abcdef01234567",
			at: at(1),
		}]);
		const r = debt();
		expect(r.status, r.stdout).toBe(0);
		expect(r.stdout).not.toContain("ceiling reached");
	});

	it("a journal that doesn't parse stops the script (exit 2), never a silent not-due", () =>
	{
		reviewed({
			".gitignore": "node_modules\n.run/\n",
		});
		write(".run/run.json", "{ not json");
		expect(debt().status).toBe(2);
		expect(debt("parity-debt.sh").status).toBe(2);
	});
});

