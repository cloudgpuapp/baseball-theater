/**
 * runs.ts (S158 ACs 2, 3, 5 and 7): summarizeRun against hand-built journals, what counts and what is
 * clean, the next run's concurrency from the run entries, and the turn-cap hits still due.
 */

import { spawnSync } from "node:child_process";
import {
	mkdirSync, mkdtempSync, rmSync, writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
	describe, expect, it,
} from "vitest";
import type { RunEvent, RunJournal } from "./claims.ts";
import type { LedgerEntry } from "./ledger.ts";
import { parseFragment } from "./ledger.ts";
import type { RunRecord } from "./runs.ts";
import {
	concurrencyFromRuns, endReviewProblems, formatReviewState, prePrFindingsByPr, renderProgress, renderRunEntry, REVIEW_CEILING_ITEMS, reviewBase, reviewState,
	runEvidence, runProgress, runRecordOf, summarizeRun, unlistedTurnCaps,
} from "./runs.ts";

const T0 = Date.parse("2026-11-21T00:00:00.000Z");
const MIN = 60_000;
/** An event `m` minutes into the run. */
const ev = (kind: string, m: number, extra: Partial<RunEvent> = {}): RunEvent => ({
	kind,
	...extra,
	at: new Date(T0 + m * MIN).toISOString(),
});
const item = (kind: string, id: string, m: number, extra: Partial<RunEvent> = {}) => ev(kind, m, {
	id,
	...extra,
});
const journal = (events: RunEvent[], c = 2): RunJournal => ({
	id: "R20261121T000000Z",
	n: 10,
	c,
	startedAt: new Date(T0).toISOString(),
	events,
});
/**
 * Summarize; every pull request the events open counts 0 findings unless `findings` names it (a null there is
 * unknown), so a test about something else isn't judged on unknown findings.
 */
const sum = (events: RunEvent[], opts: { c?: number;
	findings?: Record<number, number | null>;
	abandoned?: boolean } = {}) => summarizeRun(journal(events, opts.c ?? 2), {
	...Object.fromEntries(events.filter((e) => e.kind === "pr-open" && e.pr !== undefined).map((e) => [e.pr!, 0])),
	...opts.findings,
}, {
	abandoned: opts.abandoned ?? false,
});
/** The run judge's verdict (S224 AC 11), logged `m` minutes in. */
const verdict = (v: "clean" | "not-clean", m = 59, reason = "two at a time caused nothing: 0 conflicts, 0 duplicates") => ev("clean-verdict", m, {
	verdict: v,
	reason,
});
/** One item's whole life: start, its pull request, ready, merged. */
const life = (id: string, pr: number, start: number, ready: number, merged: number) => [
	item("item-start", id, start), item("pr-open", id, ready, {
		pr,
	}), item("ready", id, ready), item("merged", id, merged),
];
/** A counted run at C = 2: four items, two at a time, all merged within the hour. */
const countedRun = (extra: RunEvent[] = []) => [...life("S1", 1, 0, 20, 30), ...life("S2", 2, 5, 25, 35), ...life("S3", 3, 31, 40, 50), ...life("S4", 4, 36, 45, 55), ...extra]
	.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));

describe("prePrFindingsByPr (owner, 2026-11-26: \"Count pre-PR findings (Recommended)\")", () =>
{
	it("sums each item's findings events onto its pull request; a pull request whose item logged none is unknown (null), never 0", () =>
	{
		const events = [
			...countedRun(),
			item("findings", "S1", 15, {
				count: 2,
			}),
			item("findings", "S1", 18, {
				count: 1,
			}),
			item("findings", "S3", 38, {
				count: 0,
			}),
		];
		expect(prePrFindingsByPr(journal(events))).toEqual({
			1: 3,
			2: null,
			3: 0,
			4: null,
		});
		// Two of four unknown: the run is unmeasured, never an average of the two known.
		const s = sum(events, {
			findings: prePrFindingsByPr(journal(events)),
		});
		expect(s.findingsPerPr).toBeNull();
		expect(s.unknownFindingsPrs).toBe(2);
		expect(s.clean).toBe(false);
	});

	it("an item's findings go to its first pull request once (a later one of the same item is unknown), a pr-open logged twice is one pull request, and an item with no pull request in the run adds nothing", () =>
	{
		const events = [
			item("pr-open", "S1", 1, {
				pr: 7,
			}),
			item("findings", "S1", 2, {
				count: 4,
			}),
			item("pr-open", "S1", 3, {
				pr: 7,
			}),
			item("pr-open", "S1", 4, {
				pr: 9,
			}),
			item("findings", "S5", 5, {
				count: 6,
			}),
		];
		expect(prePrFindingsByPr(journal(events))).toEqual({
			7: 4,
			9: null,
		});
	});

	it("a pull request opened for an item an earlier run started (joined in step 0) has no findings here, and is left out of the measure: carried over, never unknown", () =>
	{
		const counts = ["S1", "S2", "S3", "S4"].map((id, i) => item("findings", id, 15, {
			count: i === 0 ? 1 : 0,
		}));
		const events = [...countedRun(), ...counts, item("pr-open", "S90", 56, {
			pr: 90,
		}), verdict("clean")];
		expect(prePrFindingsByPr(journal(events))[90]).toBeNull();
		expect(sum(events, {
			findings: prePrFindingsByPr(journal(events)),
		})).toMatchObject({
			prs: [1, 2, 3, 4, 90],
			findingsPerPr: 0.25,
			unknownFindingsPrs: 0,
			carriedOverPrs: 1,
			clean: true,
		});
	});

	it("nine items this run started, all with counts, plus four carried-over pull requests: measured over the nine", () =>
	{
		const nine = Array.from({
			length: 9,
		}, (_, i) => `S${i + 1}`);
		// Two at a time, five minutes apart, each merged ten minutes after it starts.
		const events = [
			...nine.flatMap((id, i) => [...life(id, i + 1, i * 5, i * 5 + 5, i * 5 + 10), item("findings", id, i * 5 + 4, {
				count: i === 0 ? 9 : 0,
			})]),
			...[91, 92, 93, 94].map((pr, i) => item("pr-open", `S${pr}`, 60 + i, {
				pr,
			})),
			verdict("clean", 70),
		].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
		const s = sum(events, {
			findings: prePrFindingsByPr(journal(events)),
		});
		expect(s).toMatchObject({
			itemsStarted: 9,
			findingsPerPr: 1,
			unknownFindingsPrs: 0,
			carriedOverPrs: 4,
			counted: true,
			clean: true,
		});
		expect(s.prs).toHaveLength(13);
		expect(renderRunEntry(s, {
			date: "2026-11-21",
			stamp: "20261121T000000Z",
			head: "x",
		})).toContain("| Carried-over pull requests (not measured) | 4 |");
	});

	it("one pull request known at 0 and twelve unknown: unmeasured, so it reads unknown (and with no verdict is not clean)", () =>
	{
		// Thirteen items this run started, so none is carried over.
		const thirteen = [...countedRun(), ...Array.from({
			length: 9,
		}, (_, i) => life(`S${10 + i}`, 10 + i, 56 + i * 2, 56 + i * 2, 57 + i * 2)).flat()].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
		const findings = prePrFindingsByPr(journal([...thirteen, item("findings", "S1", 15, {
			count: 0,
		})]));
		expect(Object.values(findings).filter((n) => n === null)).toHaveLength(12);
		const s = sum(thirteen, {
			findings,
		});
		expect(s).toMatchObject({
			counted: true,
			findingsPerPr: null,
			unknownFindingsPrs: 12,
			clean: false,
		});
	});

	it("a run whose findings are all unknown has no findings figure; its entry says unknown", () =>
	{
		const s = sum(countedRun(), {
			findings: prePrFindingsByPr(journal(countedRun())),
		});
		expect(s).toMatchObject({
			counted: true,
			findingsPerPr: null,
			unknownFindingsPrs: 4,
			clean: false,
		});
		const text = renderRunEntry(s, {
			date: "2026-11-21",
			stamp: "20261121T000000Z",
			head: "x",
		});
		expect(text).toContain("| Findings per pull request | unknown |");
		expect(text).toContain("| Pull requests with unknown findings | 4 |");
	});
});

describe("summarizeRun", () =>
{
	it("summary: a counted run's figures", () =>
	{
		const s = sum(countedRun([verdict("clean")]), {
			findings: {
				1: 1,
				3: 1,
			},
		});
		expect(s).toMatchObject({
			itemsStarted: 4,
			peak: 2,
			merged: 4,
			prs: [1, 2, 3, 4],
			findingsPerPr: 0.5,
			drain: 35 * MIN,
			counted: true,
			clean: true,
		});
		expect(s.items.find((i) => i.id === "S1")).toMatchObject({
			build: 20 * MIN,
			mergeWait: 10 * MIN,
			ownerWait: 0,
		});
	});

	it("summary: a resumed item is in flight again, and its owner wait runs park → resume", () =>
	{
		const s = sum([item("item-start", "S1", 0), item("park", "S1", 10), item("item-start", "S2", 12), item("resume", "S1", 40), item("ready", "S1", 50), item("merged", "S1", 60)]);
		expect(s.items.find((i) => i.id === "S1")).toMatchObject({
			build: 50 * MIN,
			ownerWait: 30 * MIN,
			stillParked: false,
		});
		expect(s.peak).toBe(2);
	});

	it("summary: a resume with no item-start is never in flight", () =>
	{
		expect(sum([item("resume", "S7", 0)]).peak).toBe(0);
	});

	it("summary: an interrupted-then-resumed run leaves the stopped span out of every duration", () =>
	{
		const s = sum([item("item-start", "S1", 0), ev("gate-open", 5), ev("interrupted", 10), ev("run-resume", 110), ev("gate-close", 115), item("ready", "S1", 120), item("merged", "S1", 130)]);
		expect(s.items[0]).toMatchObject({
			build: 20 * MIN,
			mergeWait: 10 * MIN,
		});
		expect(s.gate).toBe(10 * MIN);
	});

	it("summary: a barrier is started but never in the non-barrier peak", () =>
	{
		const s = sum([item("item-start", "S1", 0, {
			barrier: true,
		}), item("item-start", "S2", 1)]);
		expect(s.itemsStarted).toBe(2);
		expect(s.peak).toBe(1);
		expect(s.items.find((i) => i.id === "S1")?.barrier).toBe(true);
	});

	it("summary: an item parked to the end waits on the owner until the run's end, listed as still parked", () =>
	{
		const s = sum([item("item-start", "S1", 0), item("park", "S1", 10), item("item-start", "S2", 11), item("ready", "S2", 70), item("merged", "S2", 90)]);
		expect(s.items.find((i) => i.id === "S1")).toMatchObject({
			ownerWait: 80 * MIN,
			stillParked: true,
			build: null,
		});
	});

	it("summary: a run with no pull request has no findings figure and no drain", () =>
	{
		const s = sum([item("item-start", "S1", 0), item("held", "S1", 5)]);
		expect(s.findingsPerPr).toBeNull();
		expect(s.drain).toBeNull();
		expect(s.prs).toEqual([]);
	});

	it("summary: turn-cap hits in event order", () =>
	{
		const s = sum([item("item-start", "S1", 0), item("item-start", "S2", 1), item("turn-cap", "S1", 5), item("turn-cap", "S2", 6), item("turn-cap", "S1", 9)]);
		expect(s.turnCaps).toEqual([{
			id: "S1",
			at: new Date(T0 + 5 * MIN).toISOString(),
		}, {
			id: "S2",
			at: new Date(T0 + 6 * MIN).toISOString(),
		}, {
			id: "S1",
			at: new Date(T0 + 9 * MIN).toISOString(),
		}]);
	});
});

describe("in flight", () =>
{
	it("summary: park ends flight", () =>
	{
		expect(sum([item("item-start", "S1", 0), item("park", "S1", 10), item("item-start", "S2", 11)]).peak).toBe(1);
	});

	it("summary: held ends flight", () =>
	{
		expect(sum([item("item-start", "S1", 0), item("held", "S1", 10), item("item-start", "S2", 11)]).peak).toBe(1);
	});

	it("summary: items that finish after the run stops starting keep their real build and merge wait", () =>
	{
		// Stopping starts logs nothing (run-backlog step 6), so the last items' late finishes are active time.
		const s = sum(countedRun().map((e) => (e.id === "S4" && e.kind !== "item-start" ? {
			...e,
			at: new Date(Date.parse(e.at) + 60 * MIN).toISOString(),
		} : e)));
		expect(s.items.find((i) => i.id === "S4")).toMatchObject({
			build: 69 * MIN,
			mergeWait: 10 * MIN,
		});
	});
});

describe("what counts, and what is clean", () =>
{
	it("uncounted: a leftover's ready and merged never count toward this run", () =>
	{
		// Four items start, two at a time, and all park; S99, a previous run's pull request (step 0), merges.
		const s = sum([item("item-start", "S1", 0), item("item-start", "S2", 1), item("park", "S1", 5), item("park", "S2", 6),
			item("item-start", "S3", 7), item("item-start", "S4", 8), item("park", "S3", 9), item("park", "S4", 10),
			item("ready", "S99", 11), item("merged", "S99", 12)]);
		expect(s.peak).toBe(2);
		expect(s.merged).toBe(0);
		expect(s.drain).toBeNull();
		expect(s.counted).toBe(false);
	});

	it("uncounted: at C=2, an item that overlaps only a parked one", () =>
	{
		const s = sum([item("item-start", "S1", 0), item("park", "S1", 5), ...life("S2", 2, 6, 10, 15), ...life("S3", 3, 16, 20, 25), ...life("S4", 4, 26, 30, 35)]);
		expect(s.peak).toBe(1);
		expect(s.counted).toBe(false);
	});

	it("uncounted: 3 items started", () =>
	{
		const three = [...life("S1", 1, 0, 20, 30), ...life("S2", 2, 5, 25, 35), ...life("S3", 3, 31, 40, 50)].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
		expect(sum(three).counted).toBe(false);
	});

	it("uncounted: a non-barrier peak below C", () =>
	{
		const oneAtATime = [...life("S1", 1, 0, 10, 15), ...life("S2", 2, 16, 20, 25), ...life("S3", 3, 26, 30, 35), ...life("S4", 4, 36, 40, 45)];
		expect(sum(oneAtATime).peak).toBe(1);
		expect(sum(oneAtATime).counted).toBe(false);
	});

	it("uncounted: no pull request merged", () =>
	{
		expect(sum(countedRun().filter((e) => e.kind !== "merged")).counted).toBe(false);
	});

	it("uncounted: an abandoned run", () =>
	{
		const s = sum(countedRun(), {
			abandoned: true,
		});
		expect(s.counted).toBe(false);
		expect(s.clean).toBe(false);
	});

	it("S224 AC 11: a judged-clean counted run is clean", () =>
	{
		const s = sum(countedRun([verdict("clean")]));
		expect(s.counted).toBe(true);
		expect(s.clean).toBe(true);
	});

	it("S224 AC 11: judged not-clean is not clean", () =>
	{
		expect(sum(countedRun([verdict("not-clean")])).clean).toBe(false);
		// The newest verdict stands.
		expect(sum(countedRun([verdict("clean", 57), verdict("not-clean", 58)])).clean).toBe(false);
		expect(sum(countedRun([verdict("not-clean", 57), verdict("clean", 58)])).clean).toBe(true);
	});

	it("S224 AC 11: no verdict is not clean", () =>
	{
		const s = sum(countedRun());
		expect(s.counted).toBe(true);
		expect(s.verdict).toBeNull();
		expect(s.clean).toBe(false);
	});

	it("S224 AC 11: an uncounted run is never clean whatever the verdict", () =>
	{
		const three = [...life("S1", 1, 0, 20, 30), ...life("S2", 2, 5, 25, 35), ...life("S3", 3, 31, 40, 50), verdict("clean")].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
		expect(sum(three)).toMatchObject({
			counted: false,
			clean: false,
		});
		expect(sum(countedRun([verdict("clean")]), {
			abandoned: true,
		}).clean).toBe(false);
	});

	it("S224 AC 11: high pre-PR findings with a clean verdict and no tripwire is clean", () =>
	{
		// Twelve findings on one pull request, a conflict, a duplicate and a 3-hour drain: evidence for the judge, no longer conditions.
		const slow = countedRun([verdict("clean", 260), item("conflict", "S2", 34, {
			path: "docs/v3/backlog/frame/01 Current baseline.md",
		}), item("duplicate", "S3", 44)]).map((e) => (e.kind === "merged" && e.id === "S4" ? item("merged", "S4", 20 + 180) : e));
		const s = sum(slow, {
			findings: {
				1: 12,
			},
		});
		expect(s).toMatchObject({
			findingsPerPr: 3,
			conflicts: 1,
			duplicates: 1,
			drain: 180 * MIN,
			clean: true,
		});
	});

	it("S224 AC 10: a red stage, a revert or an escape turns a judged-clean run not clean", () =>
	{
		for (const kind of ["red-stage", "revert", "escape"])
		{
			const s = sum(countedRun([verdict("clean"), ev("tripwire", 58, {
				tripwire: kind as "red-stage",
				ref: "#812",
			})]));
			expect(s.tripwires, kind).toEqual([{
				kind,
				ref: "#812",
			}]);
			expect(s.clean, kind).toBe(false);
		}
		// One naming this run itself is this run's.
		expect(sum(countedRun([verdict("clean"), ev("tripwire", 58, {
			tripwire: "escape",
			ref: "#9",
			run: "R20261121T000000Z",
		})])).clean).toBe(false);
	});

	it("S224 AC 10: an escape logged during a later run turns the earlier run's record not clean", () =>
	{
		// The later run logs it with --run; it doesn't touch the later run's own clean, and its entry records it.
		const later = sum(countedRun([verdict("clean"), ev("tripwire", 58, {
			tripwire: "escape",
			ref: "#700",
			run: "R20261120T000000Z",
		})]));
		expect(later.clean).toBe(true);
		expect(later.lateTripwires).toEqual([{
			kind: "escape",
			ref: "#700",
			run: "R20261120T000000Z",
		}]);
		const text = renderRunEntry(later, {
			date: "2026-11-21",
			stamp: "20261121T000000Z",
			head: "x",
		});
		expect(text).toContain("| Tripwires for earlier runs | escape #700 (for R20261120T000000Z) |");
		// Read back as ledger.ts does: the earlier run's entry said clean, its record now isn't.
		const earlier: LedgerEntry = {
			kind: "run",
			run: "R20261120T000000Z",
			runC: 2,
			counted: true,
			clean: true,
			heading: "x",
		} as LedgerEntry;
		const laterEntry = {
			kind: "run",
			run: "R20261121T000000Z",
			runC: 2,
			counted: true,
			clean: true,
			lateTripwireRuns: ["R20261120T000000Z"],
			heading: "y",
		} as LedgerEntry;
		expect(runRecordOf(earlier, [earlier, laterEntry]).clean).toBe(false);
		expect(runRecordOf(earlier).clean).toBe(true);
		expect(runRecordOf(laterEntry, [earlier, laterEntry]).clean).toBe(true);
		// So two clean runs at 2 no longer raise C to 3.
		expect(concurrencyFromRuns([laterEntry, earlier].map((e) => runRecordOf(e, [earlier, laterEntry])))).toBe(2);
	});

	it("S224 AC 10: rendered entries read back through ledger.ts mark the earlier run's record not clean", () =>
	{
		// renderRunEntry -> parseFragment -> runRecordOf, as `audit.sh run` writes and runs.ts concurrency reads them.
		const entryOf = (events: RunEvent[], id: string, stamp: string) => parseFragment(renderRunEntry({
			...sum(countedRun(events)),
			id,
		}, {
			date: "2026-11-21",
			stamp,
			head: "x",
		}), `2026-11-21/${stamp}-${id}-run.md`);
		const earlier = entryOf([verdict("clean")], "R20261120T000000Z", "20261120T010000Z");
		// A hand-written journal's ref with a pipe and a line break still renders one row the parse reads.
		const later = entryOf([verdict("clean"), ev("tripwire", 58, {
			tripwire: "escape",
			ref: "#700 | see\nthe issue",
			run: "R20261120T000000Z",
		})], "R20261121T000000Z", "20261121T010000Z");
		expect(earlier.clean).toBe(true);
		expect(later.lateTripwireRuns).toEqual(["R20261120T000000Z"]);
		expect(runRecordOf(earlier, [earlier, later]).clean).toBe(false);
		expect(concurrencyFromRuns([later, earlier].map((e) => runRecordOf(e, [earlier, later])))).toBe(2);
	});

	it("S224 AC 11: the run entry records the verdict, its reason and the evidence", () =>
	{
		const s = sum(countedRun([verdict("not-clean", 59, "S2 and S3 | both waited\non one file"), item("claim-refused", "S3", 6), item("park", "S9", 52), item("held", "S9", 53),
			ev("tripwire", 58, {
				tripwire: "red-stage",
				ref: "run 123",
			})]));
		const text = renderRunEntry(s, {
			date: "2026-11-21",
			stamp: "20261121T000000Z",
			head: "x",
		});
		for (const row of ["| Judge's verdict | not-clean |", "| Judge's reason | S2 and S3 \\| both waited on one file |", "| Claims refused | 1 |", "| Parked | S9 |",
			"| Set aside | S9 |", "| Tripwires | red-stage run 123 |", "| Tripwires for earlier runs | none |", "| Record conflicts | 0 |", "| Clean | no |"])
		{
			expect(text, row).toContain(row);
		}
		expect(renderRunEntry(sum(countedRun()), {
			date: "d",
			stamp: "s",
			head: "h",
		})).toContain("| Judge's verdict | none |");
	});

	it("S224 AC 9: runEvidence pins the judge's input for a fixed journal", () =>
	{
		const events = countedRun([item("findings", "S1", 15, {
			count: 2,
		}), item("findings", "S2", 22, {
			count: 0,
		}), item("findings", "S3", 41, {
			count: 1,
		}), item("claim-refused", "S3", 6), item("conflict", "S2", 34, {
			path: "x.md",
		}), item("turn-cap", "S4", 50), item("park", "S4", 51), item("resume", "S4", 52), item("held", "S9", 53), ev("tripwire", 58, {
			tripwire: "revert",
			ref: "#3",
		}), item("pr-open", "S90", 56, {
			pr: 90,
		})]);
		const j = journal(events);
		expect(runEvidence(j, prePrFindingsByPr(j))).toEqual({
			run: "R20261121T000000Z",
			c: 2,
			peak: 2,
			itemsStarted: 4,
			merged: 4,
			conflicts: 1,
			claimsRefused: 1,
			duplicates: 0,
			turnCaps: [{
				id: "S4",
				at: new Date(T0 + 50 * MIN).toISOString(),
			}],
			parks: ["S4"],
			setAside: ["S9"],
			drainMinutes: 35,
			findingsByPr: {
				1: 2,
				2: 0,
				3: 1,
				4: "unknown",
			},
			findingsPerPr: null,
			unknownFindingsPrs: 1,
			carriedOverPrs: 1,
			tripwires: [{
				kind: "revert",
				ref: "#3",
			}],
		});
	});
});

describe("reviewState: the review tracker and its ceiling inside a run (run-backlog step 2)", () =>
{
	const score = (m: number, review: "backlog" | "parity", value: number, threshold: number, id?: string) => ev("review-score", m, {
		review,
		score: value,
		threshold,
		due: value >= threshold,
		reason: `focus at ${m}`,
		...(id ? {
			id,
		} : {}),
	});
	const merges = (n: number, from: number, prefix = "S") => Array.from({
		length: n,
	}, (_, k) => item("merged", `${prefix}${100 + k}`, from + k));

	it("not due with nothing scored, nothing merged and nothing changed", () =>
	{
		const s = reviewState(journal([]), "backlog", []);
		expect(s.due).toBe(false);
		expect(s.latest).toBeUndefined();
		expect(s.ceiling).toEqual([]);
	});

	it("the newest score for that review decides: due once it crosses its threshold, not due once a later score falls back", () =>
	{
		expect(reviewState(journal([score(1, "backlog", 8, 7, "S1")]), "backlog", []).due).toBe(true);
		expect(reviewState(journal([score(1, "backlog", 8, 7), score(2, "backlog", 3, 7)]), "backlog", []).due).toBe(false);
		// The other review's score is not this one's.
		expect(reviewState(journal([score(1, "parity", 9, 5)]), "backlog", []).due).toBe(false);
		expect(reviewState(journal([score(1, "parity", 9, 5)]), "parity", []).latest?.score).toBe(9);
	});

	it("a review-start clears the scores and merges before it, for that review only", () =>
	{
		const events = [score(1, "backlog", 9, 5), score(1, "parity", 9, 5), ...merges(REVIEW_CEILING_ITEMS, 2), ev("review-start", 20, {
			review: "backlog",
		})];
		const backlog = reviewState(journal(events), "backlog", []);
		expect(backlog.due).toBe(false);
		expect(backlog.merged).toEqual([]);
		const parity = reviewState(journal(events), "parity", []);
		expect(parity.due).toBe(true);
		expect(parity.ceiling[0]).toContain(`${REVIEW_CEILING_ITEMS} stories merged`);
	});

	it(`the ceiling forces the review at ${REVIEW_CEILING_ITEMS} merged items whatever the score, one short is not due; bugs never count`, () =>
	{
		expect(reviewState(journal([...merges(REVIEW_CEILING_ITEMS - 1, 1), score(30, "backlog", 0, 9)]), "backlog", []).due).toBe(false);
		expect(reviewState(journal([...merges(REVIEW_CEILING_ITEMS, 1), score(30, "backlog", 0, 9)]), "backlog", []).due).toBe(true);
		expect(reviewState(journal([...merges(REVIEW_CEILING_ITEMS - 1, 1), ...merges(5, 20, "B")]), "backlog", []).due).toBe(false);
		// Only stories count (owner, 2026-11-24: "Keep bugs out (Recommended)"); a fix item is tooling, which the rule ceiling covers.
		expect(reviewState(journal([...merges(REVIEW_CEILING_ITEMS - 1, 1), ...merges(3, 20, "F")]), "backlog", []).due).toBe(false);
		// One item merged twice (a follow-up) is one item.
		expect(reviewState(journal([...merges(REVIEW_CEILING_ITEMS - 1, 1), item("merged", "S100", 30)]), "backlog", []).merged).toHaveLength(REVIEW_CEILING_ITEMS - 1);
	});

	it("any rule, ADR or gate change the caller passes forces it, whatever the score", () =>
	{
		const s = reviewState(journal([score(1, "backlog", 1, 9)]), "backlog", ["CLAUDE.md"]);
		expect(s.due).toBe(true);
		expect(s.ceiling).toEqual(["CLAUDE.md changed"]);
	});

	it("formatReviewState says due or not, the newest score with its reason, and the ceiling's state", () =>
	{
		const text = formatReviewState("R1", reviewState(journal([item("merged", "S5", 1), score(2, "backlog", 4, 7, "S5")]), "backlog", ["docs/v3/LOOP.md"]));
		expect(text).toContain("inside run R1, the backlog review is due");
		expect(text).toContain("newest score is 4/10 against its threshold 7, after S5");
		expect(text).toContain("focus at 2");
		expect(text).toContain(`1 of ${REVIEW_CEILING_ITEMS} stories merged since it last ran in this run (S5)`);
		expect(text).toContain("ceiling reached: docs/v3/LOOP.md changed");
		expect(formatReviewState("R1", reviewState(journal([]), "parity", []))).toContain("doc parity review is not due");
	});
});

describe("reviewBase and endReviewProblems: the ceiling's baseline and the end-of-run reviews", () =>
{
	const entry = (review: "backlog" | "parity", stamp: string, kind: LedgerEntry["kind"] = "review"): LedgerEntry => ({
		file: `audit/2026-11-21/${stamp}-${review}-${kind === "review" ? "review" : "skip"}.md`,
		date: "2026-11-21",
		kind,
		review,
	} as LedgerEntry);
	const start = (m: number, review: "backlog" | "parity", base?: string) => ev("review-start", m, {
		review,
		...(base ? {
			base,
		} : {}),
	});
	// Minute 60 is 01:00Z: stamps 20261121T010000Z.
	const merged = (id: string, m: number) => item("merged", id, m);

	it("reviewBase: nothing before the first start (or a start with no base); else the newest start's base, logged once a verdict is stamped after it", () =>
	{
		expect(reviewBase(journal([]), "backlog", [])).toBeUndefined();
		expect(reviewBase(journal([start(10, "backlog")]), "backlog", [])).toBeUndefined();
		const j = journal([start(10, "backlog", "aaa1111"), start(60, "backlog", "bbb2222"), start(70, "parity", "ccc3333")]);
		expect(reviewBase(j, "backlog", [])).toEqual({
			base: "bbb2222",
			logged: false,
		});
		// A verdict stamped before the start, a skip after it, or the other review's verdict: not logged.
		expect(reviewBase(j, "backlog", [entry("backlog", "20261121T005900Z"), entry("backlog", "20261121T020000Z", "skip"), entry("parity", "20261121T020000Z")])!.logged).toBe(false);
		expect(reviewBase(j, "backlog", [entry("backlog", "20261121T020000Z")])!.logged).toBe(true);
	});

	it("endReviewProblems: nothing to ask when no story merged (bugs only), else both reviews must start after the last story merge and log a verdict", () =>
	{
		expect(endReviewProblems(journal([merged("B5", 10)]), [])).toEqual([]);
		const j = journal([merged("S5", 10), merged("B6", 50), start(20, "backlog", "aaa1111"), start(20, "parity", "aaa1111")]);
		expect(endReviewProblems(j, [entry("backlog", "20261121T003000Z"), entry("parity", "20261121T003000Z")])).toEqual([]);
	});

	it("endReviewProblems: a review started before the last story merged doesn't count", () =>
	{
		const j = journal([start(5, "backlog", "aaa1111"), start(20, "parity", "aaa1111"), merged("S5", 10)]);
		const problems = endReviewProblems(j, [entry("backlog", "20261121T003000Z"), entry("parity", "20261121T003000Z")]);
		expect(problems).toHaveLength(1);
		expect(problems[0]).toContain("end-of-run backlog review has not started since S5 merged");
	});

	it("endReviewProblems: a skip entry, or a verdict stamped before the start, is no verdict", () =>
	{
		const j = journal([merged("S5", 10), start(20, "backlog", "aaa1111"), start(20, "parity", "aaa1111")]);
		const problems = endReviewProblems(j, [entry("backlog", "20261121T003000Z", "skip"), entry("parity", "20261121T001500Z")]);
		expect(problems).toHaveLength(2);
		expect(problems.join("\n")).toContain("backlog review started");
		expect(problems.join("\n")).toContain("doc parity review started");
	});
});

/** A `plan` event `m` minutes into the run, naming `items`. */
const plan = (m: number, ...items: string[]) => ev("plan", m, {
	items,
});
/** runProgress on a journal of `events`, its lists and figures only. */
const progress = (events: RunEvent[]) => runProgress(journal(events));

describe("runProgress (S221 AC 1): how far a run has got through its plan", () =>
{
	it("S221 AC 1: an empty run has nothing planned, finished or next, and is at 0%", () =>
	{
		expect(progress([])).toEqual({
			planned: [],
			finished: [],
			inFlight: [],
			parked: [],
			setAside: [],
			next: [],
			total: 0,
			percent: 0,
		});
	});

	it("S221 AC 1: a run part-way through splits its plan into done, in flight and next, in planned order", () =>
	{
		const p = progress([plan(0, "S1", "S2", "S3", "S4"), item("item-start", "S2", 1), item("item-start", "S1", 2), item("pr-open", "S1", 3, {
			pr: 7,
		}), item("ready", "S1", 4), item("merged", "S1", 5), item("needs-lead", "S2", 6)]);
		expect(p).toMatchObject({
			planned: ["S1", "S2", "S3", "S4"],
			finished: ["S1"],
			inFlight: ["S2"],
			parked: [],
			next: ["S3", "S4"],
			total: 4,
			percent: 25,
		});
	});

	it("S221 AC 1: a park then resume moves the item back to in flight, and a parked item stays in the total", () =>
	{
		const parked = [plan(0, "S1", "S2"), item("item-start", "S1", 1), item("park", "S1", 2), item("item-start", "S2", 3), item("merged", "S2", 4)];
		expect(progress(parked)).toMatchObject({
			finished: ["S2"],
			inFlight: [],
			parked: ["S1"],
			total: 2,
			percent: 50,
		});
		expect(progress([...parked, item("resume", "S1", 5)])).toMatchObject({
			inFlight: ["S1"],
			parked: [],
			total: 2,
			percent: 50,
		});
	});

	// A parked design match is reviewed, its findings logged and its checkpoint's pull request opened after the park
	// (run-backlog step 4), so later item events must not move it back to in flight.
	it.each([
		["findings", [item("findings", "S1", 3, {
			count: 2,
		})]],
		["pr-open then ready", [item("pr-open", "S1", 3, {
			pr: 7,
		}), item("ready", "S1", 4)]],
		["needs-lead", [item("needs-lead", "S1", 3)]],
		["conflict", [item("conflict", "S1", 3, {
			path: "changelog.d/S1.md",
		})]],
		["turn-cap", [item("turn-cap", "S1", 3)]],
	])("S221 AC 1: a parked item stays parked through a later %s", (_, later) =>
	{
		expect(progress([plan(0, "S1", "S2"), item("item-start", "S1", 1), item("park", "S1", 2), ...later])).toMatchObject({
			inFlight: [],
			parked: ["S1"],
			next: ["S2"],
			total: 2,
			percent: 0,
		});
	});

	it("S221 AC 1: the live journal's parked items (S104, S151: park, findings, findings, pr-open) stay parked", () =>
	{
		// Each item's events in the order the live run's journal (.run/run.json, 2026-11-27) logged them, where `runs.ts progress` printed "now: S104, S151, S221".
		const events = [plan(0, "S104", "S151", "S221"), item("item-start", "S104", 1), item("claim", "S104", 2), item("item-start", "S151", 3),
			item("claim", "S151", 4), item("claim", "S151", 5), item("claim", "S151", 6), item("park", "S104", 7), item("park", "S151", 8),
			item("item-start", "S221", 9), item("claim", "S221", 10), item("findings", "S104", 11, {
				count: 3,
			}), item("findings", "S151", 12, {
				count: 2,
			}), item("findings", "S104", 13, {
				count: 0,
			}), item("findings", "S151", 14, {
				count: 0,
			}), item("pr-open", "S104", 15, {
				pr: 650,
			}), item("pr-open", "S151", 16, {
				pr: 651,
			}), item("findings", "S221", 17, {
				count: 2,
			})];
		const p = progress(events);
		expect(p).toMatchObject({
			inFlight: ["S221"],
			parked: ["S104", "S151"],
			total: 3,
			percent: 0,
		});
		const bar = renderProgress("R1", p);
		expect(bar).toContain("🔨 now: S221\n");
		expect(bar).toContain("⏸ parked: S104, S151\n");
	});

	it("S221 AC 1: a park ends on resume, item-start, merged or held, whatever came between", () =>
	{
		const parked = [plan(0, "S1"), item("item-start", "S1", 1), item("park", "S1", 2), item("findings", "S1", 3, {
			count: 1,
		})];
		expect(progress([...parked, item("resume", "S1", 4)])).toMatchObject({
			inFlight: ["S1"],
			parked: [],
		});
		expect(progress([...parked, item("item-start", "S1", 4)])).toMatchObject({
			inFlight: ["S1"],
			parked: [],
		});
		expect(progress([...parked, item("merged", "S1", 4)])).toMatchObject({
			finished: ["S1"],
			parked: [],
			percent: 100,
		});
		expect(progress([...parked, item("held", "S1", 4)])).toMatchObject({
			setAside: ["S1"],
			parked: [],
			total: 0,
		});
	});

	it("S221 AC 1: a held item is set aside and leaves the total, so the run reaches 100% once the rest merge", () =>
	{
		const p = progress([plan(0, "S1", "B9", "S2"), item("item-start", "B9", 1), item("held", "B9", 2), item("item-start", "S1", 3), item("merged", "S1", 4),
			item("item-start", "S2", 5), item("merged", "S2", 6)]);
		expect(p).toMatchObject({
			planned: ["S1", "B9", "S2"],
			finished: ["S1", "S2"],
			setAside: ["B9"],
			inFlight: [],
			total: 2,
			percent: 100,
		});
	});

	it("S221 AC 1: a turn-cap as the newest event is in flight, and a park logged after it parks the item", () =>
	{
		const capped = [plan(0, "S1", "S2"), item("item-start", "S1", 1), item("turn-cap", "S1", 2)];
		expect(progress(capped)).toMatchObject({
			inFlight: ["S1"],
			next: ["S2"],
		});
		expect(progress([...capped, item("park", "S1", 3)])).toMatchObject({
			inFlight: [],
			parked: ["S1"],
		});
	});

	it("S221 AC 1: a merged for an unplanned ID counts once in both planned and finished, so finished never exceeds planned", () =>
	{
		const p = progress([plan(0, "S1"), item("pr-open", "S9", 1, {
			pr: 9,
		}), item("ready", "S9", 2), item("merged", "S9", 3), item("merged", "S9", 4)]);
		expect(p).toMatchObject({
			planned: ["S1", "S9"],
			finished: ["S9"],
			next: ["S1"],
			total: 2,
			percent: 50,
		});
		expect(progress([item("merged", "S9", 1)])).toMatchObject({
			planned: ["S9"],
			finished: ["S9"],
			total: 1,
			percent: 100,
		});
	});

	it("S221 AC 1: an item added mid-run by a second plan event joins the total and the next list after the first plan's items", () =>
	{
		const p = progress([plan(0, "S1", "S2"), item("item-start", "S1", 1), item("merged", "S1", 2), plan(3, "B5", "S2"), item("item-start", "S2", 4)]);
		expect(p).toMatchObject({
			planned: ["S1", "S2", "B5"],
			finished: ["S1"],
			inFlight: ["S2"],
			next: ["B5"],
			total: 3,
			percent: 33,
		});
	});

	it("S221 AC 1: a review-score and a claim after an item's merged leave it finished (only item events set its state)", () =>
	{
		const p = progress([plan(0, "S1", "S2"), item("item-start", "S1", 1), item("resume", "S1", 2), item("claim", "S1", 3), item("merged", "S1", 4),
			item("review-score", "S1", 5, {
				review: "backlog",
				score: 3,
				threshold: 7,
				due: false,
				reason: "x",
			}), item("review-score", "S1", 6, {
				review: "parity",
				score: 1,
				threshold: 7,
				due: false,
				reason: "x",
			}), item("claim", "S1", 7), item("claim-refused", "S1", 8), item("review-start", "S1", 9, {
				review: "backlog",
				base: "abc1234",
			})]);
		expect(p).toMatchObject({
			planned: ["S1", "S2"],
			finished: ["S1"],
			inFlight: [],
			next: ["S2"],
			percent: 50,
		});
		// A claim alone names no planned item and starts nothing.
		expect(progress([plan(0, "S2"), item("claim", "S3", 1)])).toMatchObject({
			planned: ["S2"],
			next: ["S2"],
		});
	});

	it("S221 AC 1: a finished run, every planned item merged, is at 100% with nothing next", () =>
	{
		const p = progress([plan(0, "S1", "S2", "S3"), ...life("S1", 1, 1, 2, 3), ...life("S2", 2, 4, 5, 6), ...life("S3", 3, 7, 8, 9)]);
		expect(p).toMatchObject({
			finished: ["S1", "S2", "S3"],
			inFlight: [],
			next: [],
			total: 3,
			percent: 100,
		});
	});
});

describe("renderProgress and runs.ts progress (S221 AC 2): one bar for the terminal and the app", () =>
{
	const CLI = join(dirname(fileURLToPath(import.meta.url)), "runs.ts");
	const fixed = [plan(0, "S1", "S2", "S3", "S4", "B9", "S5", "S6"), item("item-start", "S1", 1), item("merged", "S1", 2), item("review-score", "S1", 3, {
		review: "backlog",
		score: 2,
		threshold: 7,
		due: false,
		reason: "x",
	}), item("item-start", "S2", 4), item("merged", "S2", 5), item("item-start", "S3", 6), item("item-start", "S4", 7), item("park", "S4", 8),
	item("item-start", "B9", 9), item("held", "B9", 10)];

	it("S221 AC 2: runs.ts progress prints the exact bar for a fixed journal, with no ANSI codes", () =>
	{
		const dir = mkdtempSync(join(tmpdir(), "s221-progress-"));
		try
		{
			const path = join(dir, "run.json");
			writeFileSync(path, JSON.stringify(journal(fixed)));
			const r = spawnSync(process.execPath, [CLI, "progress", "--journal", path], {
				encoding: "utf8",
			});
			expect(r.status).toBe(0);
			// 7 planned less B9 set aside = 6; S1 and S2 merged: 2 / 6 is 33%, 6 of 20 cells.
			expect(r.stdout).toBe([
				"▶ run R20261121T000000Z",
				"██████░░░░░░░░░░░░░░  2 / 6 merged  33%",
				"✅ done: S1, S2",
				"🔨 now: S3",
				"⏸ parked: S4",
				"➖ set aside: B9",
				"⏳ next: S5, S6",
				"─".repeat(40),
				"",
			].join("\n"));
			expect(r.stdout).not.toContain("\x1b");
		}
		finally
		{
			rmSync(dir, {
				recursive: true,
				force: true,
			});
		}
	});

	it("S221 AC 2: a line for done, in flight, parked or set aside appears only when it has items; next says none when nothing is left", () =>
	{
		expect(renderProgress("R1", progress([plan(0, "S1", "S2")]))).toBe(["▶ run R1", `${"░".repeat(20)}  0 / 2 merged  0%`, "⏳ next: S1, S2", "─".repeat(40), ""].join("\n"));
		expect(renderProgress("R1", progress([item("merged", "S1", 1)]))).toBe(["▶ run R1", `${"█".repeat(20)}  1 / 1 merged  100%`, "✅ done: S1", "⏳ next: none", "─".repeat(40), ""].join("\n"));
		expect(renderProgress("R1", progress([]))).toBe(["▶ run R1", `${"░".repeat(20)}  0 / 0 merged  0%`, "⏳ next: none", "─".repeat(40), ""].join("\n"));
	});

	it("S221 AC 2: 2 of 3 merged rounds down to 66% and fills 13 of the 20 cells", () =>
	{
		const p = progress([plan(0, "S1", "S2", "S3"), item("merged", "S1", 1), item("merged", "S2", 2)]);
		expect(p.percent).toBe(66);
		expect(renderProgress("R1", p).split("\n")[1]).toBe(`${"█".repeat(13)}${"░".repeat(7)}  2 / 3 merged  66%`);
	});

	it("S221 AC 2: runs.ts progress with no readable journal exits 2", () =>
	{
		const r = spawnSync(process.execPath, [CLI, "progress", "--journal", join(tmpdir(), "s221-no-such-journal.json")], {
			encoding: "utf8",
		});
		expect(r.status).toBe(2);
	});
});

describe("concurrencyFromRuns (newest first)", () =>
{
	const run = (c: number, clean: boolean, counted = true): RunRecord => ({
		c,
		counted,
		clean,
		findingsPerPr: 0,
	});
	it("concurrency: no entries", () => expect(concurrencyFromRuns([])).toBe(2));
	it("concurrency: one clean at 2", () => expect(concurrencyFromRuns([run(2, true)])).toBe(2));
	it("concurrency: two clean at 2", () => expect(concurrencyFromRuns([run(2, true), run(2, true)])).toBe(3));
	it("concurrency: clean then unclean at 2", () => expect(concurrencyFromRuns([run(2, false), run(2, true)])).toBe(2));
	it("concurrency: two clean at 2 with an uncounted run between", () => expect(concurrencyFromRuns([run(2, true), run(3, false, false), run(2, true)])).toBe(3));
	it("concurrency: clean at 3", () => expect(concurrencyFromRuns([run(3, true), run(2, true), run(2, true)])).toBe(3));
	it("concurrency: unclean at 3", () => expect(concurrencyFromRuns([run(3, false), run(2, true), run(2, true)])).toBe(2));
	it("concurrency: unclean at 3 then one clean at 2", () => expect(concurrencyFromRuns([run(2, true), run(3, false), run(2, true)])).toBe(2));
	it("concurrency: unclean at 3 then two clean at 2", () => expect(concurrencyFromRuns([run(2, true), run(2, true), run(3, false)])).toBe(3));
});

describe("unlistedTurnCaps", () =>
{
	const hit = (id: string, at: string) => ({
		id,
		at,
	});
	const review = (hits: { id: string;
		at: string }[], kind: LedgerEntry["kind"] = "review"): LedgerEntry => ({
		line: 1,
		date: "2026-11-21",
		kind,
		review: "backlog",
		turnCaps: hits,
		heading: "",
	});

	it("drops listed hits, merges repeats, groups by item", () =>
	{
		const due = unlistedTurnCaps([hit("S1", "a"), hit("S1", "a"), hit("S2", "b"), hit("S1", "c")], [review([hit("S2", "b")])]);
		expect([...due]).toEqual([["S1", ["a", "c"]]]);
	});

	it("ignores a hit on a bug: a bug's turn cap is never drift", () =>
	{
		expect([...unlistedTurnCaps([hit("B300", "a"), hit("S1", "b")], [])]).toEqual([["S1", ["b"]]]);
	});

	it("never clears a hit through a skip or answers entry", () =>
	{
		expect([...unlistedTurnCaps([hit("S1", "a")], [review([hit("S1", "a")], "skip"), review([hit("S1", "a")], "answers")])]).toEqual([["S1", ["a"]]]);
	});
});

describe("runs.ts concurrency (the CLI)", () =>
{
	const CLI = join(dirname(fileURLToPath(import.meta.url)), "runs.ts");
	/**
	 * A ledger holding one run entry per `[run ID, stamp, C, clean, earlier run]`, written as `audit.sh run` writes them;
	 * an earlier run ID there is an escape the entry records for that run (S224 AC 10).
	 */
	const concurrency = (runs: [string, string, number, boolean, string?][], ended: string[] = []) =>
	{
		const dir = mkdtempSync(join(tmpdir(), "s158-runs-"));
		try
		{
			mkdirSync(join(dir, ".run", "ended"), {
				recursive: true,
			});
			for (const id of ended)
			{
				writeFileSync(join(dir, ".run", "ended", `${id}.json`), JSON.stringify(journal([])));
			}
			writeFileSync(join(dir, "AUDIT.md"), "# Ledger\n\n<!-- entries below; newest last; appended by scripts/audit.sh -->\n");
			for (const [id, stamp, c, clean, lateFor] of runs)
			{
				const date = `${stamp.slice(0, 4)}-${stamp.slice(4, 6)}-${stamp.slice(6, 8)}`;
				mkdirSync(join(dir, "audit", date), {
					recursive: true,
				});
				const s = {
					...sum(countedRun(), {
						c,
					}),
					id,
					counted: true,
					clean,
					lateTripwires: lateFor ? [{
						kind: "escape" as const,
						ref: "#700",
						run: lateFor,
					}] : [],
				};
				writeFileSync(join(dir, "audit", date, `${stamp}-${id}-run.md`), renderRunEntry(s, {
					date,
					stamp,
					head: "x",
				}));
			}
			const r = spawnSync(process.execPath, [CLI, "concurrency", "--audit", join(dir, "AUDIT.md"), "--run-dir", join(dir, ".run")], {
				encoding: "utf8",
			});
			expect(r.status, r.stderr).toBe(0);
			return `${r.stdout.trim()}${r.stderr ? ` | ${r.stderr.trim()}` : ""}`;
		}
		finally
		{
			rmSync(dir, {
				recursive: true,
				force: true,
			});
		}
	};

	it("concurrency CLI reads the run entries newest first", () =>
	{
		expect(concurrency([["R20261101T000000Z", "20261101T010000Z", 2, true], ["R20261102T000000Z", "20261102T010000Z", 2, true], ["R20261103T000000Z", "20261103T010000Z", 3, false]])).toBe("2");
		expect(concurrency([["R20261101T000000Z", "20261101T010000Z", 3, false], ["R20261102T000000Z", "20261102T010000Z", 2, true], ["R20261103T000000Z", "20261103T010000Z", 2, true]])).toBe("3");
	});

	it("S224 AC 10: concurrency CLI stays at 2 when a later entry records a tripwire for an earlier clean run", () =>
	{
		expect(concurrency([["R20261101T000000Z", "20261101T010000Z", 2, true], ["R20261102T000000Z", "20261102T010000Z", 2, true]])).toBe("3");
		expect(concurrency([["R20261101T000000Z", "20261101T010000Z", 2, true], ["R20261102T000000Z", "20261102T010000Z", 2, true, "R20261101T000000Z"]])).toBe("2");
	});

	it("concurrency CLI prints 2 while an ended run has no entry in the tree, naming it", () =>
	{
		const twoClean: [string, string, number, boolean][] = [["R20261101T000000Z", "20261101T010000Z", 2, true], ["R20261102T000000Z", "20261102T010000Z", 2, true]];
		expect(concurrency(twoClean, ["R20261101T000000Z", "R20261102T000000Z"])).toBe("3");
		const out = concurrency(twoClean, ["R20261101T000000Z", "R20261102T000000Z", "R20261103T000000Z"]);
		expect(out.startsWith("2 | ")).toBe(true);
		expect(out).toContain("R20261103T000000Z");
	});

	it("concurrency CLI orders runs by when they started, so a run re-recorded later is still the oldest", () =>
	{
		// R…01's entry was re-recorded from its ended journal (audit.sh run --journal) after the two newer runs.
		expect(concurrency([["R20261102T000000Z", "20261102T010000Z", 2, true], ["R20261103T000000Z", "20261103T010000Z", 2, true], ["R20261101T000000Z", "20261104T010000Z", 3, false]])).toBe("3");
	});

	it("concurrency CLI reads a run recorded twice once, its newest entry standing", () =>
	{
		expect(concurrency([["R20261101T000000Z", "20261101T010000Z", 2, true], ["R20261102T000000Z", "20261102T010000Z", 2, false], ["R20261102T000000Z", "20261102T020000Z", 2, true]])).toBe("3");
	});
});

describe("runs.ts check-end and evidence (the CLI, S224 ACs 9 and 11)", () =>
{
	const CLI = join(dirname(fileURLToPath(import.meta.url)), "runs.ts");
	/** Run `runs.ts <cmd>` on a journal of `events` beside an empty ledger and run dir. */
	const runCli = (cmd: string, events: RunEvent[]) =>
	{
		const dir = mkdtempSync(join(tmpdir(), "s224-runs-"));
		try
		{
			mkdirSync(join(dir, ".run", "ended"), {
				recursive: true,
			});
			writeFileSync(join(dir, "AUDIT.md"), "# Ledger\n\n<!-- entries below; newest last; appended by scripts/audit.sh -->\n");
			writeFileSync(join(dir, "run.json"), JSON.stringify(journal(events)));
			return spawnSync(process.execPath, [CLI, cmd, "--journal", join(dir, "run.json"), "--audit", join(dir, "AUDIT.md"), "--run-dir", join(dir, ".run")], {
				encoding: "utf8",
			});
		}
		finally
		{
			rmSync(dir, {
				recursive: true,
				force: true,
			});
		}
	};

	it("S224 AC 11: check-end warns when no run judge's verdict is logged, and not once one is", () =>
	{
		expect(runCli("check-end", countedRun()).stderr).toContain("no run judge's verdict is logged, so the run is recorded not clean");
		expect(runCli("check-end", countedRun([verdict("clean")])).stderr).not.toContain("no run judge's verdict is logged");
	});

	it("S224 AC 11: check-end says unknown findings are evidence for the judge, not a reason the run is unclean", () =>
	{
		// countedRun logs no findings events, so all four pull requests read unknown.
		const err = runCli("check-end", countedRun([verdict("clean")])).stderr;
		expect(err).toContain("4 of 4 pull requests for items this run started have no recorded pre-PR findings");
		expect(err).toContain("unknown in the judge's evidence");
		expect(err).not.toContain("not clean");
	});

	it("S224 AC 9: evidence prints runEvidence of the journal, unknown findings named", () =>
	{
		const events = countedRun([item("findings", "S1", 15, {
			count: 2,
		})]);
		const r = runCli("evidence", events);
		expect(r.status, r.stderr).toBe(0);
		const printed = JSON.parse(r.stdout) as ReturnType<typeof runEvidence>;
		expect(printed).toEqual(runEvidence(journal(events), prePrFindingsByPr(journal(events))));
		expect(printed.findingsByPr).toEqual({
			1: 2,
			2: "unknown",
			3: "unknown",
			4: "unknown",
		});
	});
});
