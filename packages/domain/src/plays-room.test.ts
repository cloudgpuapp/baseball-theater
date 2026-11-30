import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
	describe, expect, it,
} from "vitest";
import type { AtBat, AtBatAction } from "./plays.js";
import type { TimelineRow } from "./plays-room.js";
import {
	defaultPlaysInning, inningHalves, playRows, rowScore, runsOnRow, scoreAfterLabel, scoringRowsByHalfInning,
} from "./plays-room.js";

const PLAYS: AtBat[] = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../../../fixtures/plays-823823.json"), "utf8"));

/** A bare at-bat in `inning` / `half`, scoring or not, with the score after it. */
function atBat(index: number, inning: number, half: "top" | "bottom", scoring = false, score: [number | null, number | null] = [null, null]): AtBat
{
	return {
		about: {
			atBatIndex: index,
			halfInning: half,
			inning,
			isComplete: true,
			isScoringPlay: scoring,
		},
		result: {
			event: "Single",
			description: "",
			eventType: "single",
			isOut: false,
			rbi: 0,
			awayScore: score[0],
			homeScore: score[1],
		},
		matchup: {
			batter: {
				id: 1,
				fullName: "A Batter",
			},
			pitcher: {
				id: 2,
				fullName: "A Pitcher",
			},
			batSide: "R",
			pitchHand: "R",
		},
		count: {
			balls: 0,
			strikes: 0,
			outs: 0,
		},
		pitches: [],
	};
}

describe("defaultPlaysInning (S41)", () =>
{
	it("is the latest inning with an at-bat: 9 in 823823", () =>
	{
		expect(defaultPlaysInning(PLAYS)).toBe(9);
	});

	it("a 10-inning game opens on the 10th", () =>
	{
		expect(defaultPlaysInning([atBat(0, 9, "bottom"), atBat(1, 10, "top")])).toBe(10);
	});

	it("an inning with no at-bats yet doesn't count: the last one with at-bats wins; none before the first", () =>
	{
		// The linescore may already show the 8th; no at-bat has reached it.
		expect(defaultPlaysInning([atBat(0, 6, "top"), atBat(1, 7, "bottom")])).toBe(7);
		expect(defaultPlaysInning([])).toBeNull();
	});
});

describe("inningHalves (S41)", () =>
{
	it("splits an inning's rows into its top and bottom, in batting order", () =>
	{
		const halves = inningHalves(playRows(PLAYS), 9);
		expect(halves.top.length).toBeGreaterThan(0);
		expect(halves.top.every((row) => row.atBat.about.inning === 9 && row.atBat.about.halfInning === "top")).toBe(true);
		expect(halves.bottom.every((row) => row.atBat.about.halfInning === "bottom")).toBe(true);
		expect(halves.top.map((row) => row.atBat.about.atBatIndex)).toEqual([...halves.top.map((row) => row.atBat.about.atBatIndex)].sort((a, b) => a - b));
	});
});

/** An action during an at-bat (S266's shape), with the score after it. */
function action(index: number, score: [number, number], event = "Wild Pitch"): AtBatAction
{
	return {
		index,
		actionPlayId: null,
		event,
		eventType: event.toLowerCase().replaceAll(" ", "_"),
		description: `${event}.`,
		awayScore: score[0],
		homeScore: score[1],
		outs: 1,
	};
}

/** `play` with `actions` kept during it. */
function withActions(play: AtBat, ...actions: AtBatAction[]): AtBat
{
	return {
		...play,
		actions,
	};
}

/** Each row's `runsOnRow` in the game's timeline, as `kind:atBatIndex=runs`. */
function runs(plays: AtBat[]): string[]
{
	const rows = playRows(plays);
	return rows.map((row) => `${row.kind === "action" ? `action:${row.action.index}` : "atBat"}:${row.atBat.about.atBatIndex}=${runsOnRow(rows, row)}`);
}

/** The Runs view as `<half> <inning> <side>: atBatIndex[/action index]…`. */
function groups(plays: AtBat[]): string[]
{
	const label = (row: TimelineRow) => (row.kind === "action" ? `${row.atBat.about.atBatIndex}/${row.action.index}` : String(row.atBat.about.atBatIndex));
	return scoringRowsByHalfInning(plays).map((group) => `${group.half} ${group.inning} ${group.side}: ${group.rows.map(label).join(" ")}`);
}

describe("S203: the row timeline, the runs on each row and the Runs view's groups (game-rooms A9)", () =>
{
	it("S203 AC 1 game order: each action is a row of its own just before its at-bat's row; a game without actions lists its at-bats", () =>
	{
		const plays = [atBat(0, 1, "top", false, [0, 0]), withActions(atBat(1, 1, "top", true, [1, 0]), action(2, [1, 0]), action(4, [1, 0], "Stolen Base Home")), atBat(2, 1, "bottom", false, [1, 0])];
		expect(playRows(plays).map((row) => (row.kind === "action" ? `${row.action.event}@${row.atBat.about.atBatIndex}` : `at-bat ${row.atBat.about.atBatIndex}`))).toEqual([
			"at-bat 0", "Wild Pitch@1", "Stolen Base Home@1", "at-bat 1", "at-bat 2",
		]);
		expect(playRows(PLAYS)).toHaveLength(PLAYS.length);
		expect(playRows(PLAYS).every((row) => row.kind === "atBat")).toBe(true);
	});

	it("S203 AC 1 two scoring plays in one half-inning: one group, both rows; 823823's runs as its line score has them", () =>
	{
		expect(groups([atBat(0, 2, "bottom", true, [0, 1]), atBat(1, 2, "bottom", false, [0, 1]), atBat(2, 2, "bottom", true, [0, 3])])).toEqual(["bottom 2 home: 0 2"]);
		expect(runs([atBat(0, 2, "bottom", true, [0, 1]), atBat(1, 2, "bottom", false, [0, 1]), atBat(2, 2, "bottom", true, [0, 3])])).toEqual(["atBat:0=1", "atBat:1=0", "atBat:2=2"]);
		// 823823 (CHC 6, MIA 5): every run counted once, in seven half-innings.
		const all = scoringRowsByHalfInning(PLAYS);
		expect(all.map((group) => `${group.half} ${group.inning}`)).toEqual(["top 3", "top 4", "bottom 4", "top 5", "bottom 5", "top 6", "bottom 7"]);
		const rows = playRows(PLAYS);
		const total = (side: "away" | "home") => all.filter((group) => group.side === side).flatMap((group) => group.rows).reduce((sum, row) => sum + runsOnRow(rows, row)!, 0);
		expect([total("away"), total("home")]).toEqual([6, 5]);
		expect(all[0]!.rows[0]!.atBat.matchup.batter.fullName).toBe("Michael Conforto");
	});

	it("S203 AC 1 scoreless half between two that scored: no group for it", () =>
	{
		expect(groups([atBat(0, 1, "top", true, [1, 0]), atBat(1, 1, "bottom", false, [1, 0]), atBat(2, 2, "top", true, [2, 0])])).toEqual(["top 1 away: 0", "top 2 away: 2"]);
	});

	it("S203 AC 1 extra-inning walk-off: the 10th's bottom is the last group, the home side's", () =>
	{
		const plays = [atBat(0, 9, "bottom", false, [3, 3]), atBat(1, 10, "top", false, [3, 3]), atBat(2, 10, "bottom", true, [3, 4])];
		expect(groups(plays).at(-1)).toBe("bottom 10 home: 2");
		expect(runs(plays).at(-1)).toBe("atBat:2=1");
	});

	it("S203 AC 1 no score: a row with no score is null and not listed", () =>
	{
		const plays = [atBat(0, 1, "top", true, [1, 0]), atBat(1, 1, "top", true, [null, null])];
		expect(runs(plays)).toEqual(["atBat:0=1", "atBat:1=null"]);
		expect(groups(plays)).toEqual(["top 1 away: 0"]);
	});

	it("S203 AC 1 first at-bat: the game's first row measures from 0–0", () =>
	{
		expect(runs([atBat(0, 1, "top", true, [2, 0])])).toEqual(["atBat:0=2"]);
		expect(groups([atBat(0, 1, "top", true, [2, 0])])).toEqual(["top 1 away: 0"]);
	});

	it("S203 AC 1 previous row with no score is skipped to the one before it", () =>
	{
		expect(runs([atBat(0, 1, "top", true, [1, 0]), atBat(1, 1, "top", false, [null, null]), atBat(2, 1, "top", true, [2, 0])])).toEqual(["atBat:0=1", "atBat:1=null", "atBat:2=1"]);
	});

	it("S203 AC 1 wild-pitch run then a scoreless result: the action row 1, the at-bat row 0 and not listed", () =>
	{
		const plays = [atBat(0, 3, "bottom", false, [0, 2]), withActions(atBat(1, 3, "bottom", false, [0, 3]), action(3, [0, 3]))];
		expect(runs(plays)).toEqual(["atBat:0=2", "action:3:1=1", "atBat:1=0"]);
		expect(groups(plays)).toEqual(["bottom 3 home: 0 1/3"]);
	});

	it("S203 AC 1 wild-pitch run then a scoring single: each 1, not 2 on the single", () =>
	{
		const plays = [atBat(0, 3, "top", false, [0, 0]), withActions(atBat(1, 3, "top", true, [2, 0]), action(2, [1, 0]))];
		expect(runs(plays)).toEqual(["atBat:0=0", "action:2:1=1", "atBat:1=1"]);
		expect(groups(plays)).toEqual(["top 3 away: 1/2 1"]);
	});

	it("S203 AC 1 two scoring actions in one at-bat: each 1, the at-bat 0", () =>
	{
		const plays = [withActions(atBat(0, 4, "top", false, [2, 0]), action(1, [1, 0]), action(3, [2, 0], "Stolen Base Home"))];
		expect(runs(plays)).toEqual(["action:1:0=1", "action:3:0=1", "atBat:0=0"]);
		expect(groups(plays)).toEqual(["top 4 away: 0/1 0/3"]);
	});

	it("S203 AC 1 action scoring two runs: 2", () =>
	{
		const plays = [atBat(0, 6, "bottom", false, [1, 1]), withActions(atBat(1, 6, "bottom", false, [1, 3]), action(2, [1, 3], "Passed Ball"))];
		expect(runs(plays)).toEqual(["atBat:0=1", "action:2:1=2", "atBat:1=0"]);
	});

	it("S203 AC 1 isScoringPlay at-bat whose only run came on an action is not listed", () =>
	{
		// MLB marks the at-bat scoring, though its result scored nothing: the run was the wild pitch's.
		const plays = [atBat(0, 3, "bottom", false, [0, 2]), withActions(atBat(1, 3, "bottom", true, [0, 3]), action(2, [0, 3]))];
		expect(groups(plays)).toEqual(["bottom 3 home: 0 1/2"]);
	});

	it("S203 AC 1 stored before S266 (no actions): a wild-pitch run lands in the next at-bat's scoreless strikeout, which reads 1", () =>
	{
		const strikeout = {
			...atBat(1, 3, "bottom", false, [0, 3]),
			result: {
				...atBat(1, 3, "bottom").result,
				event: "Strikeout",
				isOut: true,
				awayScore: 0,
				homeScore: 3,
			},
		};
		const plays = [atBat(0, 3, "bottom", true, [0, 2]), strikeout];
		expect(runs(plays)).toEqual(["atBat:0=2", "atBat:1=1"]);
		expect(groups(plays)).toEqual(["bottom 3 home: 0 1"]);
	});

	it("S203 AC 1 in progress: an at-bat whose score lags its action's is never below 0, and the next row measures from the action", () =>
	{
		const live = withActions({
			...atBat(1, 5, "top", false, [0, 0]),
			about: {
				...atBat(1, 5, "top").about,
				isComplete: false,
			},
		}, action(2, [1, 0]));
		// A row after it (a test's, never a live feed's) measures from the action, not the stale at-bat.
		const plays = [atBat(0, 5, "top", false, [0, 0]), live, atBat(2, 5, "top", true, [2, 0])];
		expect(runs(plays)).toEqual(["atBat:0=0", "action:2:1=1", "atBat:1=0", "atBat:2=1"]);
		expect(runs(plays.slice(0, 2)).at(-1)).toBe("atBat:1=0");
	});

	it("S203 AC 1 isScoringPlay action at the score before it reads 0 and is not listed", () =>
	{
		// S266 keeps an event MLB marks isScoringPlay even at the score before it (functions/src/mappers/live.test.ts).
		const plays = [atBat(0, 2, "top", false, [1, 0]), withActions(atBat(1, 2, "top", false, [1, 0]), action(2, [1, 0]))];
		expect(runs(plays)).toEqual(["atBat:0=1", "action:2:1=0", "atBat:1=0"]);
		expect(groups(plays)).toEqual(["top 2 away: 0"]);
	});

	it("S203 AC 1 B794: an action at its at-bat's own result score with the result's event counts the run once", () =>
	{
		// The walk-off wild pitch before a trailing event (#794): the action carries the at-bat's result score and event.
		const walkOff = withActions({
			...atBat(1, 9, "bottom", true, [3, 4]),
			result: {
				...atBat(1, 9, "bottom").result,
				event: "Wild Pitch",
				awayScore: 3,
				homeScore: 4,
			},
		}, action(4, [3, 4], "Wild Pitch"));
		const plays = [atBat(0, 9, "bottom", false, [3, 3]), walkOff];
		expect(runs(plays)).toEqual(["atBat:0=3", "action:4:1=1", "atBat:1=0"]);
		expect(groups(plays)).toEqual(["bottom 9 home: 0 1/4"]);
	});

	it("runsOnRow is null for a row not in the timeline; rowScore reads an action's own score", () =>
	{
		const plays = [withActions(atBat(0, 1, "top", false, [1, 0]), action(1, [1, 0]))];
		const rows = playRows(plays);
		expect(runsOnRow(rows.slice(1), rows[0]!)).toBeNull();
		expect(rowScore(rows[0]!)).toMatchObject({
			awayScore: 1,
			homeScore: 0,
		});
	});
});

describe("scoreAfterLabel (S41)", () =>
{
	it("names the leader first, leaves a tie bare, and is null without a score", () =>
	{
		expect(scoreAfterLabel(atBat(0, 2, "bottom", true, [0, 2]).result, "NYY", "BOS")).toBe("BOS 2–0");
		expect(scoreAfterLabel(atBat(0, 3, "top", true, [2, 2]).result, "NYY", "BOS")).toBe("2–2");
		expect(scoreAfterLabel(atBat(0, 3, "top", true, [null, 2]).result, "NYY", "BOS")).toBeNull();
		expect(scoreAfterLabel(action(1, [3, 5]), "NYY", "BOS")).toBe("BOS 5–3");
	});
});
