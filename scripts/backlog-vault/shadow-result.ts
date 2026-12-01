/**
 * One shadow gate's result (S226 ACs 3–5) and how the records carry it: a line of the worktree's shadow log
 * (verify-shadow.ts), a `Shadow gate` row of a story's completion fragment (`scripts/audit.sh story`) and of a run
 * entry (runs.ts renderRunEntry, from the journal's `shadow` events, claims.ts), read back by ledger.ts for the
 * trial's report. Pure, and importing nothing of the backlog tool, so claims.ts, runs.ts and ledger.ts can all read it.
 *
 * The shadow gate runs the precise gate (verify-shadow.ts) beside the finishing gate's full graph; the full gate
 * alone decides (ADR-030 rule 8). A result is a **miss** when the full gate failed and the precise one passed (a change
 * the precise gate would have let through), and a **disagreement** when the precise gate failed and the full one
 * passed (the narrower check refused a change the full one accepted: a flaky test, or a check the full graph lacks).
 */

/** What the precise gate selected: its plan's mode, the units whose lint and type check ran, the root tasks, the test runs and the test files Vitest ran. */
export interface ShadowSelection
{
	mode: "none" | "all" | "narrow";
	units: string[];
	rootTasks: string[];
	/** One `<unit name> <full suite|related>` per test run (e.g. `@bt/functions related`). */
	tests: string[];
	testFiles: number;
}

/** One gate's two runs and what they say together (see the module comment). */
export interface ShadowResult
{
	/** The item the branch is named for (`story/S<N>` → S<N>, `bug/B<N>` → B<N>), or null on any other branch. */
	item: string | null;
	/** When the gate ended (ISO 8601). With the item, it names the result, so a result recorded twice counts once. */
	at: string;
	precise: {
		exit: number;
		ms: number;
		/**
		 * The parts that failed: `turbo` (lint, type checks, root tasks) or a test run's unit dir, followed by ` (timed out)`
		 * for a part killed at the precise gate's time limit, or ` (not run: …)` for one the limit left unstarted.
		 */
		failed: string[];
		selection: ShadowSelection;
	};
	full: {
		exit: number;
		ms: number;
		/** The full graph's failing tasks, each with the failing test files its log names; empty when it passed or none was recorded. */
		failed: string[];
	};
	miss: boolean;
	disagreement: boolean;
	/** On a miss, each failing task with what the precise gate did with it; on a disagreement, the precise gate's failed parts. */
	missed: string[];
	/**
	 * Only in a run entry's rows: the pull request the item opened in that run (its first `pr-open`, runs.ts
	 * summarizeRun), which is what counts it toward the trial's pull requests observed (verify-shadow.ts shadowReport).
	 * A gate never knows it, so the shadow log, a journal event and a completion fragment's rows carry none.
	 */
	pullRequest?: number;
}

/** The two flags from the two exits: a miss is full failed and precise passed; a disagreement the reverse. */
export function shadowFlags(preciseExit: number, fullExit: number): { miss: boolean;
	disagreement: boolean }
{
	return {
		miss: fullExit !== 0 && preciseExit === 0,
		disagreement: preciseExit !== 0 && fullExit === 0,
	};
}

const isStrings = (v: unknown): v is string[] => Array.isArray(v) && v.every((s) => typeof s === "string");
const isNumber = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** `value` as a {@link ShadowResult}, or undefined when any field is missing or of another type (a hand-edited record). */
export function parseShadowResult(value: unknown): ShadowResult | undefined
{
	const r = value as Partial<ShadowResult> | null;
	const p = r?.precise;
	const s = p?.selection;
	const f = r?.full;
	const ok = r !== null && typeof r === "object" && (r.item === null || typeof r.item === "string") && typeof r.at === "string"
		&& typeof p === "object" && p !== null && isNumber(p.exit) && isNumber(p.ms) && isStrings(p.failed)
		&& typeof s === "object" && s !== null && ["none", "all", "narrow"].includes(s.mode) && isStrings(s.units) && isStrings(s.rootTasks) && isStrings(s.tests) && isNumber(s.testFiles)
		&& typeof f === "object" && f !== null && isNumber(f.exit) && isNumber(f.ms) && isStrings(f.failed)
		&& typeof r.miss === "boolean" && typeof r.disagreement === "boolean" && isStrings(r.missed)
		&& (r.pullRequest === undefined || isNumber(r.pullRequest));
	return ok ? r as ShadowResult : undefined;
}

const seconds = (ms: number) => `${Math.round(ms / 1000)} s`;

/** A one-line reading of a result, as its row shows it before the record itself. */
export function shadowSummary(r: ShadowResult): string
{
	const s = r.precise.selection;
	const flag = r.miss ? `; **miss**: ${r.missed.join("; ") || "nothing recorded"}` : r.disagreement ? `; **disagreement**: the precise gate failed in ${r.missed.join(", ") || "an unrecorded part"}` : "";
	return `${r.at}: full gate exit ${r.full.exit} in ${seconds(r.full.ms)}, precise gate exit ${r.precise.exit} in ${seconds(r.precise.ms)} `
		+ `(lint and type checks in ${s.units.length} unit(s), ${s.rootTasks.length} root task(s), ${s.tests.length} test run(s), ${s.testFiles} test file(s))${flag}`;
}

/**
 * A result as one `| Shadow gate | … |` table row: the summary, then the record as JSON in a code span, its `|` and
 * backtick written as JSON escapes so neither breaks the row; {@link parseShadowRows} reads the JSON back.
 */
export function shadowRow(r: ShadowResult): string
{
	const json = JSON.stringify(r).replace(/\|/g, "\\u007c").replace(/`/g, "\\u0060");
	return `| Shadow gate | ${shadowSummary(r).replace(/\|/g, "\\|")} \`${json}\` |`;
}

/** Every result a Markdown text's `Shadow gate` rows hold, in order; a row whose record doesn't parse is skipped. */
export function parseShadowRows(text: string): ShadowResult[]
{
	const out: ShadowResult[] = [];
	for (const m of text.matchAll(/^\| Shadow gate \| .*`(\{.*\})` \|$/gm))
	{
		try
		{
			const r = parseShadowResult(JSON.parse(m[1]!));
			if (r) out.push(r);
		}
		catch { /* not a record audit.sh or runs.ts wrote */ }
	}
	return out;
}
