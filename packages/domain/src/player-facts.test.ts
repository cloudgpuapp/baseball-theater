import {
	describe, expect, it,
} from "vitest";
import { isSwing, isSwingingStrike } from "./pitch-outcome.js";
import {
	HARD_HIT_MIN_MPH, isAtBat, isBattedBall, isHardHit, isHit, isPlateAppearance, isStrikeout, isWalk, totalBases,
} from "./play-predicates.js";
import {
	CURVEBALL_CODES, factsGameTeams, factsGameType, playerGameFacts,
} from "./player-facts.js";
import type { PlayerGameFacts } from "./player-facts.js";
import type {
	AtBat, PitchData, PitchEvent,
} from "./plays.js";
import type { SavantPitch } from "./savant.js";
import { servedSeason } from "./served-season.js";
import { parsePersonIds, PERSON_ID_MAX } from "./player-links.js";
import { FINAL_STATUS_CODES, isFinalStatus } from "./window.js";

/** A pitch with `call`, MLB's in-play / strike flags derived from it, and the given measurements. */
function pitch(playId: string, call: string, extra: { pitchData?: Partial<PitchData> | null;
	launchSpeed?: number | null;
	type?: string; } = {}): PitchEvent
{
	const isInPlay = ["X", "D", "E"].includes(call);
	const isBall = ["B", "*B", "H", "I", "P", "V"].includes(call);
	return {
		pitchNumber: 1,
		playId,
		startTime: "2026-07-01T23:00:00Z",
		details: {
			call,
			callDescription: null,
			type: extra.type ?? "FF",
			typeDescription: null,
			isBall,
			isStrike: !isInPlay && !isBall,
			isInPlay,
			ballColor: null,
		},
		count: {
			balls: 0,
			strikes: 0,
			outs: 0,
		},
		pitchData: extra.pitchData === null ? null : {
			startSpeed: 95,
			endSpeed: 87,
			strikeZoneTop: 3.4,
			strikeZoneBottom: 1.6,
			zone: 5,
			plateTime: 0.4,
			extension: 6.5,
			coordinates: {} as PitchData["coordinates"],
			breaks: {
				breakAngle: 0,
				breakLength: 0,
				spinRate: 2300,
			},
			...extra.pitchData,
		},
		hitData: extra.launchSpeed === undefined || extra.launchSpeed === null ? null : {
			launchSpeed: extra.launchSpeed,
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

/** An at-bat of `batter` against `pitcher` ending in `eventType`. */
function atBat(index: number, eventType: string, pitches: PitchEvent[], extra: { half?: "top" | "bottom";
	batter?: number;
	pitcher?: number;
	complete?: boolean; } = {}): AtBat
{
	return {
		about: {
			atBatIndex: index,
			halfInning: extra.half ?? "top",
			inning: 1,
			isComplete: extra.complete ?? true,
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
				id: extra.batter ?? 1,
				fullName: "Batter",
			},
			pitcher: {
				id: extra.pitcher ?? 2,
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

const TEAMS = {
	away: {
		id: 10,
		abbreviation: "AWY",
		name: "Away",
		teamName: "Away",
	},
	home: {
		id: 20,
		abbreviation: "HOM",
		name: "Home",
		teamName: "Home",
	},
};

function factsOf(plays: AtBat[], savant?: SavantPitch[]): PlayerGameFacts[]
{
	return playerGameFacts({
		plays,
		teams: TEAMS,
		...savant && {
			savant,
		},
	});
}

describe("the shared play predicates (S233 AC 1)", () =>
{
	it("S233 AC 1: a plate appearance is a finished at-bat whose event isn't a runner's", () =>
	{
		expect(isPlateAppearance(atBat(0, "single", []))).toBe(true);
		expect(isPlateAppearance(atBat(0, "caught_stealing_3b", []))).toBe(false);
		expect(isPlateAppearance(atBat(0, "pickoff_1b", []))).toBe(false);
		expect(isPlateAppearance(atBat(0, "single", [], {
			complete: false,
		}))).toBe(false);
	});

	it("S233 AC 1: an at-bat leaves out walks, hit-by-pitch, sacrifices and catcher's interference", () =>
	{
		for (const event of ["walk", "intent_walk", "hit_by_pitch", "sac_fly", "sac_bunt", "sac_fly_double_play", "sac_bunt_double_play", "catcher_interf"])
		{
			expect(isAtBat(atBat(0, event, [])), event).toBe(false);
		}
		for (const event of ["single", "strikeout", "field_out", "grounded_into_double_play", "field_error"])
		{
			expect(isAtBat(atBat(0, event, [])), event).toBe(true);
		}
		expect(isAtBat(atBat(0, "caught_stealing_2b", []))).toBe(false);
	});

	it("S233 AC 1: strikeouts, walks (intentional ones too), hits and total bases", () =>
	{
		for (const event of ["strikeout", "strikeout_double_play", "strikeout_triple_play"]) expect(isStrikeout(atBat(0, event, []))).toBe(true);
		expect(isStrikeout(atBat(0, "field_out", []))).toBe(false);
		expect(isWalk(atBat(0, "walk", []))).toBe(true);
		expect(isWalk(atBat(0, "intent_walk", []))).toBe(true);
		expect(isWalk(atBat(0, "hit_by_pitch", []))).toBe(false);
		expect(["single", "double", "triple", "home_run", "field_out"].map((event) => totalBases(atBat(0, event, [])))).toEqual([1, 2, 3, 4, 0]);
		expect(["single", "double", "triple", "home_run", "field_error"].map((event) => isHit(atBat(0, event, [])))).toEqual([true, true, true, true, false]);
	});

	it("S233 AC 1: a swing is a swinging strike (a foul tip too), a foul, a foul bunt, a foul pitchout or a ball in play", () =>
	{
		for (const call of ["S", "W", "T", "M", "Q", "F", "L", "R", "X", "D", "E"]) expect(isSwing(pitch("p", call)), call).toBe(true);
		for (const call of ["C", "B", "*B", "H", "P", "V"]) expect(isSwing(pitch("p", call)), call).toBe(false);
		expect(isSwingingStrike(pitch("p", "T"))).toBe(true);
		expect(isSwingingStrike(pitch("p", "F"))).toBe(false);
	});

	it("S233 AC 1: a batted ball needs a launch speed; hard-hit is 95 mph and up, from the pitch's own launch speed", () =>
	{
		expect(HARD_HIT_MIN_MPH).toBe(95);
		expect(isBattedBall(pitch("p", "X", {
			launchSpeed: 80,
		}))).toBe(true);
		expect(isBattedBall(pitch("p", "X"))).toBe(false);
		expect(isBattedBall(pitch("p", "F", {
			launchSpeed: 80,
		}))).toBe(false);
		expect(isHardHit(pitch("p", "X", {
			launchSpeed: 95,
		}))).toBe(true);
		expect(isHardHit(pitch("p", "X", {
			launchSpeed: 94.9,
		}))).toBe(false);
	});
});

describe("playerGameFacts (S233 AC 2)", () =>
{
	it("S233 AC 2: a batted ball with no hitData counts as a swing and a pitch but no batted ball", () =>
	{
		const [batter, pitcher] = factsOf([atBat(0, "field_out", [pitch("a", "X")])]);
		expect(batter).toMatchObject({
			playerId: 1,
			role: "batter",
			teamId: 10,
			plateAppearances: 1,
			pitches: 1,
			swings: 1,
			battedBalls: 0,
			launchSpeedSum: 0,
			launchSpeedMax: null,
			hardHitBalls: 0,
		});
		expect(pitcher).toMatchObject({
			playerId: 2,
			role: "pitcher",
			teamId: 20,
			battedBalls: 0,
		});
	});

	it("S233 AC 2: a swing with no bat speed is no tracked swing, not a zero", () =>
	{
		const savant: SavantPitch[] = [{
			playId: "b",
			atBatIndex: 0,
			version: 1,
			batSpeed: 72,
		}];
		const [batter] = factsOf([atBat(0, "strikeout", [pitch("a", "F"), pitch("b", "F"), pitch("c", "S")])], savant);
		expect(batter).toMatchObject({
			swings: 3,
			whiffs: 1,
			trackedSwings: 1,
			batSpeedSum: 72,
			strikeouts: 1,
		});
	});

	it("S233 AC 2: a pitch with no zone counts in no zone figure", () =>
	{
		const [batter] = factsOf([atBat(0, "walk", [
			pitch("a", "B", {
				pitchData: {
					zone: null,
				},
			}),
			pitch("b", "S", {
				pitchData: {
					zone: 13,
				},
			}),
			pitch("c", "B", {
				pitchData: {
					zone: 12,
				},
			}),
			pitch("d", "C", {
				pitchData: {
					zone: 4,
				},
			}),
		])]);
		expect(batter).toMatchObject({
			pitches: 4,
			zonePitches: 3,
			outOfZonePitches: 2,
			chases: 1,
			walks: 1,
		});
	});

	it("S233 AC 2: a pitch with no pitchData adds to the counts but to no measurement", () =>
	{
		const [, pitcher] = factsOf([atBat(0, "single", [
			pitch("a", "B", {
				pitchData: null,
			}),
			pitch("b", "X", {
				launchSpeed: 101,
				type: "CU",
				pitchData: {
					startSpeed: 80,
					extension: 6,
					breaks: {
						breakAngle: 0,
						breakLength: 0,
						spinRate: 2800,
					},
				},
			}),
		])]);
		expect(pitcher).toMatchObject({
			pitches: 2,
			zonePitches: 1,
			fourSeamPitches: 0,
			curveballSpinPitches: 1,
			curveballSpinSum: 2800,
			extensionPitches: 1,
			extensionSum: 6,
			battedBalls: 1,
			hardHitBalls: 1,
			launchSpeedMax: 101,
		});
		expect(CURVEBALL_CODES.has("CU")).toBe(true);
	});

	it("S233 AC 2: the bottom half's batter plays for the home team; a play ending on a runner adds pitches but no plate appearance", () =>
	{
		const facts = factsOf([
			atBat(0, "caught_stealing_3b", [pitch("a", "B")], {
				half: "bottom",
				batter: 3,
				pitcher: 4,
			}),
			atBat(1, "home_run", [pitch("b", "X", {
				launchSpeed: 110,
			})], {
				half: "bottom",
				batter: 3,
				pitcher: 4,
			}),
		]);
		expect(facts.find((row) => row.role === "batter")).toMatchObject({
			playerId: 3,
			teamId: 20,
			pitches: 2,
			plateAppearances: 1,
			fourSeamPitches: 2,
			fourSeamSpeedSum: 190,
			fourSeamSpinPitches: 2,
		});
		expect(facts.find((row) => row.role === "pitcher")?.teamId).toBe(10);
	});
});

describe("bat speed only where Savant was pulled (S233 AC 3)", () =>
{
	it("S233 AC 3: a game without Savant's figures adds no tracked swings", () =>
	{
		const facts = factsOf([atBat(0, "single", [pitch("a", "F"), pitch("b", "X", {
			launchSpeed: 90,
		})])]);
		expect(facts.every((row) => row.trackedSwings === 0 && row.batSpeedSum === 0)).toBe(true);
		expect(facts[0]?.swings).toBe(2);
	});
});

describe("the game's type (S233 AC 5)", () =>
{
	it("S233 AC 5: own type, else R on a day with a regular-season game, else unknown", () =>
	{
		expect(factsGameType(1, [{
			gamePk: 1,
			gameType: "S",
		}])).toBe("S");
		expect(factsGameType(1, [{
			gamePk: 1,
			gameType: undefined,
		}, {
			gamePk: 2,
			gameType: "R",
		}])).toBe("R");
		expect(factsGameType(1, [{
			gamePk: 1,
			gameType: undefined,
		}])).toBeNull();
		expect(factsGameType(1, [{
			gamePk: 2,
			gameType: "R",
		}])).toBeNull();
		expect(factsGameType(1, null)).toBeNull();
	});

	it("S233 AC 5: a record's team ids come from the game's own listing; anything but an integer, or no listing, is null", () =>
	{
		expect(factsGameTeams(1, [{
			gamePk: 2,
			homeTeamId: 9,
			awayTeamId: 8,
		}, {
			gamePk: 1,
			homeTeamId: 147,
			awayTeamId: 111,
		}])).toEqual({
			homeTeamId: 147,
			awayTeamId: 111,
		});
		expect(factsGameTeams(1, [{
			gamePk: 1,
			homeTeamId: "119",
			awayTeamId: 119.5,
		}])).toEqual({
			homeTeamId: null,
			awayTeamId: null,
		});
		expect(factsGameTeams(1, [{
			gamePk: 2,
			homeTeamId: 147,
			awayTeamId: 111,
		}])).toEqual({
			homeTeamId: null,
			awayTeamId: null,
		});
		expect(factsGameTeams(1, null)).toEqual({
			homeTeamId: null,
			awayTeamId: null,
		});
	});

	it("S233 AC 5: FINAL_STATUS_CODES are exactly the codes isFinalStatus reads as final", () =>
	{
		expect([...FINAL_STATUS_CODES].sort()).toEqual(["C", "F", "O", "Q", "R"]);
		for (const code of FINAL_STATUS_CODES) expect(isFinalStatus(code)).toBe(true);
	});
});

describe("shared route pieces (S233 AC 8)", () =>
{
	it("S233 AC 8: servedSeason is today's year once it has rows, else the year before", () =>
	{
		expect(servedSeason("2027-01-01", [2026])).toBe(2026);
		expect(servedSeason("2026-12-31", [2025, 2026])).toBe(2026);
		expect(servedSeason("2027-04-01", [2026, 2027])).toBe(2027);
	});

	it("S233 AC 8: parsePersonIds reads the form, caps the count and drops ids past PERSON_ID_MAX", () =>
	{
		expect(parsePersonIds("1,2,3", 3)).toEqual([1, 2, 3]);
		expect(parsePersonIds("1,2,3", 2)).toBeNull();
		expect(parsePersonIds("", 3)).toBeNull();
		expect(parsePersonIds("1,,2", 3)).toBeNull();
		expect(parsePersonIds("-1", 3)).toBeNull();
		expect(parsePersonIds(`5,${PERSON_ID_MAX + 1},${PERSON_ID_MAX}`, 3)).toEqual([5, PERSON_ID_MAX]);
	});
});
