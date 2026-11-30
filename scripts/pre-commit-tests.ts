/**
 * The Husky pre-commit hook's entry (`.husky/pre-commit` runs `node scripts/pre-commit-tests.ts`). The
 * hook itself moved into the backlog tool's unit, scripts/backlog-vault/pre-commit-tests.ts, when S225
 * split scripts/ into units (ADR-030 rule 4; owner, 2026-11-28: "Yes, their own unit (Recommended)"),
 * since Turborepo does not support a unit nested inside another. `.husky/` lay outside S225's fence, so
 * this one-line entry stays until a rules change points the hook at the moved file and removes it.
 */
import { main } from "./backlog-vault/pre-commit-tests.ts";

process.exit(main());
