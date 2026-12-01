/**
 * S230 AC 1 and AC 6: `playerGamePitchTypeFacts` on hand-written at-bats (a walk with no pitch, an automatic ball mid
 * at-bat, a foul at two strikes, a missed bunt at two strikes, a pitch with no type, an automatic strike after the last
 * pitch) and `pitchTypeRates`' table of rates, their denominators and nulls. Fixture game 823823 is counted in
 * `functions/src/services/pitch-type-results.test.ts`, which reads the committed fixtures.
 */
import {
	describe, expect, it,
} from "vitest";
import {
	emptyPitchTypeCounts, NOT_PITCH_CHOICES, PITCH_TYPE_COUNT_FIELDS, PITCH_TYPE_NONE, pitchTypeRates, playerGamePitchTypeFacts,
} from "./pitch-type-facts.js";
import type { PitchTypeCounts, PlayerGamePitchTypeFacts } from "./pitch-type-facts.js";
import type { AtBat, PitchEvent } from "./plays.js";

/** A pitch with MLB's call `call`, its type, and the count MLB reports after it (`b`–`s`). */
function pitch(call: string, type: string | null, b: number, s: number, launchSpeed?: number): PitchEvent
{
	const isInPlay = ["X", "D", "E"].includes(call);
	const isBall = ["B", "*B", "H", "I", "P"].includes(call);
	return {
		pitchNumber: 1,
		playId: `${call}-${b}-${s}`,
		startTime: "2026-07-01T23:00:00Z",
		details: {
			call,
			callDescription: null,
			type,
			typeDescription: null,
			isBall,
			isStrike: !isInPlay && !isBall,
			isInPlay,
			ballColor: null,
		},
		count: {
			balls: b,
			strikes: s,
			outs: 0,
		},
		pitchData: null,
		hitData: launchSpeed === undefined ? null : {
			launchSpeed,
			launchAngle: 10,
			totalDistance: 200,
			trajectory: "line_drive",
			coordinates: {
				coordX: 0,
				coordY: 0,
			},
		},
	};
}

/** An at-bat of batter 1 against pitcher 2 ending in `eventType`, finished unless `complete` is false. */
function atBat(eventType: string, pitches: PitchEvent[], complete = true): AtBat
{
	return {
		about: {
			atBatIndex: 0,
			halfInning: "top",
			inning: 1,
			isComplete: complete,
			isScoringPlay: false,
		},
		result: {
			event: eventType,
			description: "",
			eventType,
			isOut: false,
			rbi: 0,
			awayScore: null,
			homeScore: null,
		},
		matchup: {
			batter: {
				id: 1,
				fullName: "Batter",
			},
			pitcher: {
				id: 2,
				fullName: "Pitcher",
			},
			batSide: "R",
			pitchHand: "R",
		},
		count: {
			balls: 0,
			strikes: 0,
			outs: 0,
		},
		pitches,
	};
}

/** The batter's row for `pitchType` (the pitcher's mirrors it), its counts only; zero counts when there is none. */
function batter(rows: PlayerGamePitchTypeFacts[], pitchType: string): PitchTypeCounts
{
	const found = rows.find((row) => row.role === "batter" && row.pitchType === pitchType);
	if (!found) return emptyPitchTypeCounts();
	const {
		playerId: _p, role: _r, pitchType: _t, ...counts
	} = found;
	return counts;
}

/** Counts at zero with `changed` set. */
function counts(changed: Partial<PitchTypeCounts>): PitchTypeCounts
{
	return {
		...emptyPitchTypeCounts(),
		...changed,
	};
}

describe("playerGamePitchTypeFacts on hand-written at-bats (S230 AC 1)", () =>
{
	it("S230 AC 1: a walk with no pitch (an automatic intentional walk) is credited to PITCH_TYPE_NONE", () =>
	{
		const rows = playerGamePitchTypeFacts({
			plays: [atBat("intent_walk", [])],
		});
		expect(PITCH_TYPE_NONE).toBe("none");
		expect(rows.map((row) => [row.role, row.pitchType])).toEqual([["batter", "none"], ["pitcher", "none"]]);
		expect(batter(rows, PITCH_TYPE_NONE)).toEqual(counts({
			plateAppearances: 1,
			walks: 1,
		}));
	});

	it("S230 AC 1: an automatic ball mid at-bat leaves the next pitch's count before it unknown, so it is no two-strike pitch", () =>
	{
		// 0–1, 0–2, then an automatic ball (not a pitch: 1–2), then a slider reported 2–2: 0–2 and a ball can't give 2–2.
		const rows = playerGamePitchTypeFacts({
			plays: [atBat("strikeout", [pitch("C", "FF", 0, 1), pitch("S", "FF", 0, 2), pitch("B", "SL", 2, 2), pitch("S", "CU", 2, 3)])],
		});
		expect(batter(rows, "SL")).toEqual(counts({
			pitches: 1,
		}));
		// The curveball's count before it, 2–2, is the slider's, and a swinging strike gives its own 2–3: a put-away.
		expect(batter(rows, "CU")).toEqual(counts({
			pitches: 1,
			swings: 1,
			whiffs: 1,
			twoStrikePitches: 1,
			putAways: 1,
			plateAppearances: 1,
			atBats: 1,
			strikeouts: 1,
		}));
	});

	it("S230 AC 1: a foul at two strikes changes no count and is a two-strike pitch; the next pitch's count before it is known", () =>
	{
		const rows = playerGamePitchTypeFacts({
			plays: [atBat("single", [pitch("C", "FF", 0, 1), pitch("F", "FF", 0, 2), pitch("F", "SL", 0, 2), pitch("X", "CH", 0, 2, 101)])],
		});
		expect(batter(rows, "SL")).toEqual(counts({
			pitches: 1,
			swings: 1,
			twoStrikePitches: 1,
		}));
		expect(batter(rows, "CH")).toEqual(counts({
			pitches: 1,
			swings: 1,
			battedBalls: 1,
			hardHitBalls: 1,
			twoStrikePitches: 1,
			plateAppearances: 1,
			atBats: 1,
			hits: 1,
			totalBases: 1,
		}));
		expect(batter(rows, "FF")).toEqual(counts({
			pitches: 2,
			swings: 1,
		}));
	});

	it("S230 AC 1: a missed bunt at two strikes is the third strike, credited to its type as a put-away", () =>
	{
		const rows = playerGamePitchTypeFacts({
			plays: [atBat("strikeout", [pitch("C", "SI", 0, 1), pitch("L", "SI", 0, 2), pitch("M", "SI", 0, 3)])],
		});
		expect(batter(rows, "SI")).toEqual(counts({
			pitches: 3,
			swings: 2,
			whiffs: 1,
			twoStrikePitches: 1,
			putAways: 1,
			plateAppearances: 1,
			atBats: 1,
			strikeouts: 1,
		}));
	});

	it("S230 AC 1: a foul bunt at two strikes is the third strike too", () =>
	{
		const rows = playerGamePitchTypeFacts({
			plays: [atBat("strikeout", [pitch("C", "SI", 0, 1), pitch("C", "SI", 0, 2), pitch("L", "FC", 0, 3)])],
		});
		expect(batter(rows, "FC")).toMatchObject({
			twoStrikePitches: 1,
			putAways: 1,
			strikeouts: 1,
		});
	});

	it("S230 AC 1: a pitch with no type is counted under PITCH_TYPE_NONE, and decides its plate appearance there", () =>
	{
		const rows = playerGamePitchTypeFacts({
			plays: [atBat("walk", [pitch("B", "FF", 1, 0), pitch("B", null, 2, 0), pitch("B", "", 3, 0), pitch("B", null, 4, 0)])],
		});
		expect(batter(rows, "FF")).toEqual(counts({
			pitches: 1,
		}));
		expect(batter(rows, PITCH_TYPE_NONE)).toEqual(counts({
			pitches: 3,
			plateAppearances: 1,
			walks: 1,
		}));
	});

	it("S230 AC 1: a strikeout on an automatic strike after the last pitch (823823's at-bat 2) is credited to PITCH_TYPE_NONE", () =>
	{
		// 823823's at-bat 2 in miniature: CH, SL, CH, CU to 2–2, then "Automatic Strike - Batter Timeout Violation".
		const rows = playerGamePitchTypeFacts({
			plays: [atBat("strikeout", [pitch("C", "CH", 0, 1), pitch("B", "SL", 1, 1), pitch("B", "CH", 2, 1), pitch("C", "CU", 2, 2)])],
		});
		expect(batter(rows, "CU")).toEqual(counts({
			pitches: 1,
		}));
		expect(batter(rows, PITCH_TYPE_NONE)).toEqual(counts({
			plateAppearances: 1,
			atBats: 1,
			strikeouts: 1,
		}));
	});

	it("S230 AC 1: a strikeout on an automatic strike after a real two-strike pitch: that pitch is a two-strike pitch but no put-away, and the strikeout is PITCH_TYPE_NONE's", () =>
	{
		// 0–1, 0–2, a slider fouled off at 0–2 (still 0–2), then an automatic strike: the at-bat's last pitch never reached three strikes.
		const rows = playerGamePitchTypeFacts({
			plays: [atBat("strikeout", [pitch("C", "FF", 0, 1), pitch("C", "FF", 0, 2), pitch("F", "SL", 0, 2)])],
		});
		expect(batter(rows, "SL")).toEqual(counts({
			pitches: 1,
			swings: 1,
			twoStrikePitches: 1,
		}));
		expect(batter(rows, PITCH_TYPE_NONE)).toEqual(counts({
			plateAppearances: 1,
			atBats: 1,
			strikeouts: 1,
		}));
	});

	it("S230 AC 1: a walk on an automatic ball after three balls is credited to PITCH_TYPE_NONE, not to the third ball's type", () =>
	{
		const rows = playerGamePitchTypeFacts({
			plays: [atBat("walk", [pitch("B", "FF", 1, 0), pitch("B", "SL", 2, 0), pitch("B", "CU", 3, 0)])],
		});
		expect(batter(rows, "CU")).toEqual(counts({
			pitches: 1,
		}));
		expect(batter(rows, PITCH_TYPE_NONE)).toEqual(counts({
			plateAppearances: 1,
			walks: 1,
		}));
	});

	it("S230 AC 1: a hit-by-pitch adds a ball and is credited to its pitch; a pitch of an at-bat that ends in no plate appearance (caught stealing) counts, its result never", () =>
	{
		const rows = playerGamePitchTypeFacts({
			plays: [atBat("hit_by_pitch", [pitch("F", "FF", 0, 1), pitch("C", "FF", 0, 2), pitch("H", "SI", 1, 2)]), atBat("caught_stealing_2b", [pitch("B", "SL", 1, 0)], true)],
		});
		expect(batter(rows, "SI")).toEqual(counts({
			pitches: 1,
			twoStrikePitches: 1,
			plateAppearances: 1,
		}));
		expect(batter(rows, "SL")).toEqual(counts({
			pitches: 1,
		}));
	});

	it("S230 AC 1: each pitch counts on both sides; batters first", () =>
	{
		const rows = playerGamePitchTypeFacts({
			plays: [atBat("single", [pitch("X", "FF", 0, 0, 90)])],
		});
		expect(rows.map((row) => [row.playerId, row.role, row.pitchType])).toEqual([[1, "batter", "FF"], [2, "pitcher", "FF"]]);
		const {
			playerId: _a, role: _b, ...pitched
		} = rows[1]!;
		const {
			playerId: _c, role: _d, ...seen
		} = rows[0]!;
		expect(pitched).toEqual(seen);
	});

	it("S230 AC 1: the count fields are listed once, in a fixed order", () =>
	{
		expect(PITCH_TYPE_COUNT_FIELDS).toEqual(Object.keys(emptyPitchTypeCounts()));
	});
});

describe("pitchTypeRates (S230 AC 6)", () =>
{
	const entry = (pitchType: string, changed: Partial<PitchTypeCounts>) => ({
		pitchType,
		...counts(changed),
	});

	it("S230 AC 6: each rate over its denominator, usage over the pitch choices only", () =>
	{
		const [ff, sl, none, intent, pitchout] = pitchTypeRates([
			entry("FF", {
				pitches: 60,
				swings: 30,
				whiffs: 6,
				battedBalls: 10,
				hardHitBalls: 4,
				twoStrikePitches: 20,
				putAways: 5,
				plateAppearances: 16,
				atBats: 14,
				hits: 4,
				totalBases: 7,
				strikeouts: 5,
				walks: 2,
			}),
			entry("SL", {
				pitches: 40,
				swings: 20,
				whiffs: 10,
				twoStrikePitches: 10,
				putAways: 4,
				plateAppearances: 8,
				atBats: 8,
				strikeouts: 4,
			}),
			entry(PITCH_TYPE_NONE, {
				pitches: 3,
				plateAppearances: 1,
				walks: 1,
			}),
			entry("IN", {
				pitches: 4,
			}),
			entry("PO", {
				pitches: 1,
			}),
		]);
		expect(ff).toEqual({
			usage: 0.6,
			battingAverage: 4 / 14,
			slugging: 7 / 14,
			whiffRate: 0.2,
			strikeoutRate: 5 / 16,
			putAwayRate: 0.25,
			hardHitRate: 0.4,
		});
		expect(sl).toMatchObject({
			usage: 0.4,
			battingAverage: 0,
			slugging: 0,
			whiffRate: 0.5,
			strikeoutRate: 0.5,
			putAwayRate: 0.4,
			hardHitRate: null,
		});
		for (const notChosen of [none, intent, pitchout]) expect(notChosen!.usage).toBeNull();
		expect(none).toMatchObject({
			battingAverage: null,
			slugging: null,
			whiffRate: null,
			strikeoutRate: 0,
			putAwayRate: null,
			hardHitRate: null,
		});
		expect([...NOT_PITCH_CHOICES].sort()).toEqual(["IN", "PO", "none"]);
	});

	it("S230 AC 6: every rate is null when its denominator is 0, usage too when no pitch is a choice", () =>
	{
		expect(pitchTypeRates([entry(PITCH_TYPE_NONE, {}), entry("FF", {})])).toEqual([{
			usage: null,
			battingAverage: null,
			slugging: null,
			whiffRate: null,
			strikeoutRate: null,
			putAwayRate: null,
			hardHitRate: null,
		}, {
			usage: null,
			battingAverage: null,
			slugging: null,
			whiffRate: null,
			strikeoutRate: null,
			putAwayRate: null,
			hardHitRate: null,
		}]);
	});
});
