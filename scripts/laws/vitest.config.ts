import { defineConfig } from "vitest/config";

/**
 * The law tests (`@bt/laws#test`, ADR-030 rule 4 as amended by S225; owner, 2026-11-28: "Yes, their own
 * unit (Recommended)"): every test that enforces a row of docs/v3/LAWS.md, or reads files outside
 * scripts/ to check a property of the product tree (the workflows, the docs and ledger, the units'
 * manifests and configs, functions/src). turbo.json names each file outside this folder they read, so a
 * change to one reruns them and a change to anything else replays them.
 *
 * No coverage run: the unit has no source of its own (its tests import the backlog tool's modules, whose
 * floors `@bt/backlog-vault#test` holds), so a floor here would measure nothing (law L6 holds for units
 * with code).
 */
export default defineConfig({
	test: {
		root: import.meta.dirname,
		include: ["*.test.ts"],
		// The backlog tool's yield after each test (test-setup.ts), for the same reason: long synchronous
		// git and Turborepo calls must not starve the worker's progress messages.
		setupFiles: ["../backlog-vault/test-setup.ts"],
		// These tests copy the tree, dry-run Turborepo and run git and the backlog CLI on real files; under
		// `pnpm verify`'s load they need what the backlog tool's tests get (its vitest.config.ts).
		testTimeout: 30_000,
		hookTimeout: 30_000,
	},
});
