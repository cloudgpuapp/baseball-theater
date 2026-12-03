/**
 * B917 (#917): `cli.ts check` reads each story's newest `done` snapshot, as checks.sh story_snapshot_file picks it
 * (newest by fragment file name), never an older one. Records reach the backlog repository before the story's pull
 * request merges, so a second `audit.sh story` run (a fix round, or a **Baseline:** line added late) leaves an older
 * snapshot behind; checking it too failed the check for good. It runs the real tool in a temporary separate layout
 * (backlog-layout-fixture.ts), with no network.
 */

import {
	afterEach, describe, expect, it,
} from "vitest";
import type { Layout } from "./backlog-layout-fixture.ts";
import {
	runIn, separateLayout, storyBody, writeIn,
} from "./backlog-layout-fixture.ts";
import { renderRecord } from "./text-records.ts";

let layout: Layout | undefined;
afterEach(() =>
{
	layout?.cleanup();
	layout = undefined;
});

/** S9's text record of `kind` captured at `stamp`, written into the backlog checkout's audit folder. */
function record(l: Layout, kind: "create" | "snapshot", stamp: string, body: string): void
{
	const extra = kind === "create" ? {
		title: "t",
		reason: "r",
	} : {
		status: "done",
		record: "x",
	};
	writeIn(l.backlog!, `audit/${stamp.slice(0, 10)}/${stamp.replace(/[-:]/g, "")}-S9-${kind}.md`, renderRecord({
		kind,
		id: "S9",
		date: stamp.slice(0, 10),
		stamp,
		head: "h",
		body,
		...extra,
	}));
}

describe("B917: the record check reads each story's newest done snapshot only", {
	// Runs git and the check in child processes; measured 2026-12-03 with 2 workers: alone 0.8 s, under the
	// whole `@bt/backlog-vault` run 1.8 s. 60 s leaves room for a slower machine, as backlog-edges.test.ts does.
	timeout: 60_000,
}, () =>
{
	it("an older snapshot without a Baseline line, superseded by a fix round's, is not a problem (#917)", () =>
	{
		const l = layout = separateLayout();
		const before = storyBody("nine");
		const after = `${before}\n**Baseline:** S9 shipped.\n`;
		const baseline = "S9 is `done` but its note has no **Baseline:** line";
		const check = () => runIn(l, "node", ["scripts/backlog-vault/cli.ts", "check"]).stderr;
		record(l, "create", "2026-12-02T00:00:01Z", before);
		// The first `audit.sh story` run, before the Baseline line was added; the second (a fix round's) carries it.
		record(l, "snapshot", "2026-12-02T00:00:02Z", before);
		record(l, "snapshot", "2026-12-02T00:00:03Z", after);
		expect(check()).not.toContain(baseline);
		// The newest snapshot still decides: a newer one without the line fails, whatever an older one held.
		record(l, "snapshot", "2026-12-02T00:00:04Z", before);
		expect(check()).toContain(baseline);
	});
});
