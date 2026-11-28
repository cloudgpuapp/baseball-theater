import {
	describe, expect, it,
} from "vitest";
import { GIVE_UP_AFTER_DAYS } from "./backfill.js";
import type { ExtrasHeld, ExtrasRepairState } from "./extras-repair.js";
import {
	closeExtrasRepairDay, extrasRepairExhausted, extrasRepairGivenUp, extrasToAsk, noteExtrasRepairAnswers,
} from "./extras-repair.js";

const EMPTY: ExtrasHeld = {
	gamePk: 1,
	officialDate: "2025-06-01",
	codedGameState: "F",
	uniforms: false,
	ruleSettings: false,
	pickMedia: false,
	pickFan: false,
	playMetrics: false,
};
const WHOLE: ExtrasHeld = {
	...EMPTY,
	uniforms: true,
	ruleSettings: true,
	pickMedia: true,
	pickFan: true,
	playMetrics: true,
};

describe("extrasToAsk (S260 AC 4)", () =>
{
	it.each([
		["a final 2025 regular-season game missing everything asks all four", EMPTY, "R", ["uniforms", "ruleSettings", "playerOfTheGame", "playMetrics"]],
		["a game holding every extra asks nothing", WHOLE, "R", []],
		["a spring-training game is never asked its pick", EMPTY, "S", ["uniforms", "ruleSettings", "playMetrics"]],
		["a 2021 game is never asked its pick (MLB names none before 2024)", {
			...EMPTY,
			officialDate: "2021-06-15",
		}, undefined, ["uniforms", "ruleSettings", "playMetrics"]],
		["the pick is listed until the game type is read, when some type would make it expected", {
			...WHOLE,
			pickFan: false,
		}, undefined, ["playerOfTheGame"]],
		["a game whose type is unknown on its day is not asked its pick", {
			...WHOLE,
			pickFan: false,
		}, null, []],
		["a live game asks nothing: its own ingest owns it", {
			...EMPTY,
			codedGameState: "I",
		}, "R", []],
		["a postponed game asks nothing", {
			...EMPTY,
			codedGameState: "D",
		}, "R", []],
	] as const)("S260 AC 4 extrasToAsk: %s", (_name, held, gameType, asks) =>
	{
		expect(extrasToAsk(held, gameType)).toEqual(asks);
	});

	it("S260 AC 4 extrasToAsk: a source given up is not asked", () =>
	{
		expect(extrasToAsk(EMPTY, "R", (source) => source === "playMetrics")).toEqual(["uniforms", "ruleSettings", "playerOfTheGame"]);
	});
});

describe("the walk's give-up state (S260 AC 4)", () =>
{
	const FROM = "2026-11-29";

	it("S260 AC 4 a source is given up after GIVE_UP_AFTER_DAYS days of games in a row with no answer, counted once a day however many games", () =>
	{
		let state: ExtrasRepairState = {
			sources: {},
		};
		for (let i = 0; i < GIVE_UP_AFTER_DAYS; i++)
		{
			const date = `2025-05-${String(20 - i).padStart(2, "0")}`;
			// Two games a day: one answered nothing, the other too.
			state = noteExtrasRepairAnswers(state, date, {
				uniforms: false,
			}, FROM);
			state = noteExtrasRepairAnswers(state, date, {
				uniforms: false,
			}, FROM);
		}
		state = closeExtrasRepairDay(state, FROM);
		expect(extrasRepairGivenUp(state, "uniforms", "2025-05-07")).toBe(true);
		expect(extrasRepairGivenUp(state, "ruleSettings", "2025-05-07")).toBe(false);
	});

	it("S260 AC 4 a day with any answer resets the run", () =>
	{
		let state: ExtrasRepairState = {
			sources: {},
		};
		for (let i = 0; i < GIVE_UP_AFTER_DAYS; i++)
		{
			const date = `2025-05-${String(20 - i).padStart(2, "0")}`;
			state = noteExtrasRepairAnswers(state, date, {
				uniforms: false,
			}, FROM);
			state = noteExtrasRepairAnswers(state, date, {
				uniforms: i === 5,
			}, FROM);
		}
		state = closeExtrasRepairDay(state, FROM);
		expect(extrasRepairGivenUp(state, "uniforms", "2025-05-01")).toBe(false);
	});

	it("S260 AC 4 the walk is exhausted only below 2024 with every give-up source given up", () =>
	{
		const givenUp = {
			stretches: [{
				newest: "2023-06-01",
				oldest: "2023-05-01",
				streak: 14,
				newestStreak: 14,
				allFailed: true,
				givenUp: true,
			}],
		};
		const state: ExtrasRepairState = {
			sources: {
				uniforms: givenUp,
				ruleSettings: givenUp,
				playMetrics: givenUp,
			},
		};
		expect(extrasRepairExhausted(state, "2023-04-01")).toBe(true);
		expect(extrasRepairExhausted({
			sources: {
				uniforms: givenUp,
			},
		}, "2023-04-01")).toBe(false);
		expect(extrasRepairExhausted(state, "2024-04-01")).toBe(false);
	});

	it("S260 AC 4 the walk's exhaustion turns at the pick's first season: 2023-12-31 is below it, 2024-01-01 is not", () =>
	{
		// Every give-up source given up for both dates, so only the season decides.
		const givenUp = {
			stretches: [{
				newest: "2024-02-01",
				oldest: "2024-01-02",
				streak: 14,
				newestStreak: 14,
				allFailed: true,
				givenUp: true,
			}],
		};
		const state: ExtrasRepairState = {
			sources: {
				uniforms: givenUp,
				ruleSettings: givenUp,
				playMetrics: givenUp,
			},
		};
		expect(extrasRepairGivenUp(state, "uniforms", "2024-01-01")).toBe(true);
		expect(extrasRepairExhausted(state, "2023-12-31")).toBe(true);
		expect(extrasRepairExhausted(state, "2024-01-01")).toBe(false);
	});
});
