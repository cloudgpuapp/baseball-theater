import { coverageConfigDefaults, defineConfig } from "vitest/config";

/**
 * The backlog tool's own tests (`@bt/backlog-vault#test`, ADR-030 rule 4 as amended by S225; owner,
 * 2026-11-28: "Yes, their own unit (Recommended)"): the ledger, text records, claims, run journal, debt
 * scripts, the local check's narrowing and stamp and the commit hook, each run against this unit's code,
 * the shell scripts beside it and temporary repositories, never the product tree. The tests that read
 * the product tree to check one of its properties are the law tests, `scripts/laws/` (`@bt/laws#test`);
 * turbo.json names every file outside this folder these tests read, so a product change replays them.
 */
export default defineConfig({
	test: {
		coverage: {
			// Files are matched by absolute path (allowExternal), so the pattern is absolute, and the default
			// exclude's dot-folder pattern is dropped: a worktree lives under .claude/worktrees/, so it would
			// exclude every file and report 0/0, which passes any floor. Since S225 the local check's narrowing,
			// ledger record and stamp live in this folder, so the include names no file outside it.
			allowExternal: true,
			include: [`${import.meta.dirname}/**/*.ts`],
			// The commit hook and the port waiter moved in with S225 from outside the floors' files (the hook's
			// main and the waiter run as processes), and review-debt-fixture.ts is a test helper S225's split made;
			// all three stay out. Since S226 the hook's test selection (test-selection.ts) and the shadow gate
			// (verify-shadow.ts) are measured like any module, so the floors from S226's measurement on include
			// them (rule 21's ratchet compares like with like from there).
			exclude: [...coverageConfigDefaults.exclude.filter((p) => p !== "**/[.]**"), "**/pre-commit-tests.ts", "**/wait-for-port.ts", "**/review-debt-fixture.ts"],
			// Floors (law L6; S168 made this a unit): the measured value rounded down, ratchet only.
			// Measured 2026-11-26: lines 76.53, branches 89.57, functions 88, statements 76.53; with verify-plan.ts
			// and verify-record.ts counted (S168 pre-PR review): lines 76.56, branches 89.62, functions 88.16.
			// Measured 2026-11-30, after S225 moved the law tests to scripts/laws/: lines 77.67, branches 89.05,
			// functions 88.61, statements 77.67; with review-debt-fixture.ts left out and the hook's suite picker
			// reading dependencies (S225's pre-PR review): lines 77.38, branches 89.03, functions 88.38,
			// statements 77.38. Measured 2026-11-30 with S226's shared test selection and shadow gate: lines 78.68,
			// branches 89.08, functions 89.21, statements 78.68; after its pre-PR review's fixes (the shadow's time
			// limit, unreadable summaries, the report's pull requests): lines 79.02, branches 89.22, functions 89.81,
			// statements 79.02.
			thresholds: {
				lines: 79,
				branches: 89,
				functions: 89,
				statements: 79,
			},
		},
		root: import.meta.dirname,
		include: ["*.test.ts"],
		// Each test yields to the event loop afterwards, so long synchronous git and script calls can't
		// starve the worker's progress messages (test-setup.ts).
		setupFiles: ["./test-setup.ts"],
		// These tests run git, audit.sh and the debt scripts in temporary repositories; on a shared CI
		// runner one such test took 7.3 s, past Vitest's 5 s default (#298's CI).
		testTimeout: 30_000,
		// Their setup hooks build the same temporary repositories, and `pnpm verify` runs this suite beside
		// every other unit's tests at once: check-at-commit.test.ts's beforeAll passed Vitest's 10 s
		// hook default alone and hit it under that load (2026-11-21).
		hookTimeout: 30_000,
	},
});
