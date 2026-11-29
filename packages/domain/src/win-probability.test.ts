import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
	describe, expect, it,
} from "vitest";
import type { AtBat } from "./plays.js";
import type { AtBatMetrics, GamePlayMetrics } from "./types.js";
import {
	hasWinProbabilityLine, scoreboardWinProbability, slotWinProbability, winProbabilitySeries,
} from "./win-probability.js";

const fixture = (name: string) => JSON.parse(readFileSync(fileURLToPath(new URL(`../../../fixtures/${name}`, import.meta.url)), "utf8"));
const game823823 = {
	plays: fixture("plays-823823.json") as AtBat[],
	playMetrics: (fixture("game-823823.json") as { playMetrics: GamePlayMetrics }).playMetrics,
};

const atBat = (atBatIndex: number, inning: number) => ({
	about: {
		atBatIndex,
		inning,
	},
}) as unknown as AtBat;
const metric = (atBatIndex: number, home: number | null) => ({
	atBatIndex,
	homeWinProbability: home,
}) as AtBatMetrics;

describe("winProbabilitySeries (S106)", () =>
{
	it("S106 AC 1: on 823823 one point per measured at-bat, in order, each with its inning, ending at the final result", () =>
	{
		const series = winProbabilitySeries(game823823);
		expect(series.points).toHaveLength(game823823.playMetrics.atBats.length);
		expect(series.points).toHaveLength(85);
		const indexes = series.points.map((p) => p.atBatIndex);
		expect(indexes).toEqual([...indexes].sort((a, b) => a - b));
		const innings = new Map(game823823.plays.map((a) => [a.about.atBatIndex, a.about.inning]));
		for (const p of series.points) expect(p.inning).toBe(innings.get(p.atBatIndex));
		expect([0, 100]).toContain(series.current);
		expect(series.current).toBe(series.points.at(-1)?.home);
	});

	it("S106 AC 1: metrics out of order come back in game order; unmeasured at-bats are skipped, not drawn at 0", () =>
	{
		const series = winProbabilitySeries({
			plays: [atBat(0, 1), atBat(1, 1), atBat(2, 2)],
			playMetrics: {
				atBats: [metric(2, 61.5), metric(0, 48), metric(1, null)],
			},
		});
		expect(series.points).toEqual([{
			atBatIndex: 0,
			inning: 1,
			home: 48,
		}, {
			atBatIndex: 2,
			inning: 2,
			home: 61.5,
		}]);
		expect(series.current).toBe(61.5);
		expect(series.currentPercent).toBe(62);
	});

	it("S106 AC 1: a game with no play metrics has no points and no current value", () =>
	{
		expect(winProbabilitySeries({
			plays: game823823.plays,
		})).toEqual({
			points: [],
			current: null,
			currentPercent: null,
		});
	});
});

describe("scoreboardWinProbability (S161)", () =>
{
	it("S161 AC 1 final game: every measured at-bat's home chance in order, unrounded, and its last value", () =>
	{
		const line = scoreboardWinProbability(game823823);
		const measured = [...game823823.playMetrics.atBats]
			.filter((m) => m.homeWinProbability != null)
			.sort((a, b) => a.atBatIndex - b.atBatIndex)
			.map((m) => m.homeWinProbability as number);
		expect(measured.length).toBeGreaterThan(10);
		expect(line).toEqual({
			points: measured,
			current: measured.at(-1),
		});
		expect(line!.points).toEqual(winProbabilitySeries(game823823).points.map((p) => p.home));
	});

	it("S161 AC 1 live first half: the same game cut to its first half carries the line so far", () =>
	{
		const half = Math.floor(game823823.plays.length / 2);
		const cutoff = game823823.plays[half - 1]!.about.atBatIndex;
		const live = {
			plays: game823823.plays.slice(0, half),
			playMetrics: {
				...game823823.playMetrics,
				atBats: game823823.playMetrics.atBats.filter((m) => m.atBatIndex <= cutoff),
			},
		};
		const line = scoreboardWinProbability(live);
		const whole = scoreboardWinProbability(game823823)!;
		expect(line).not.toBeNull();
		expect(line!.points.length).toBeLessThan(whole.points.length);
		expect(line!.points).toEqual(whole.points.slice(0, line!.points.length));
		expect(line!.current).toBe(line!.points.at(-1));
	});

	it("S161 AC 1 no play metrics: a game with none, or none measured, has no line", () =>
	{
		expect(scoreboardWinProbability({
			plays: game823823.plays,
		})).toBeNull();
		expect(scoreboardWinProbability({
			plays: [atBat(0, 1)],
			playMetrics: {
				...game823823.playMetrics,
				atBats: [metric(0, null)],
			},
		})).toBeNull();
	});
});

describe("slotWinProbability (S108)", () =>
{
	it("S108 AC 3 absent: no line (null, or a row cached before S161 with no key) gives null, so the slot shows Status", () =>
	{
		expect(slotWinProbability(undefined)).toBeNull();
		expect(slotWinProbability(null)).toBeNull();
		expect(hasWinProbabilityLine(undefined)).toBe(false);
		expect(hasWinProbabilityLine(null)).toBe(false);
		// An empty line (never written, but not trusted) has nothing to draw either.
		expect(hasWinProbabilityLine({
			points: [],
			current: 50,
		})).toBe(false);
		expect(slotWinProbability({
			points: [],
			current: 50,
		})).toBeNull();
		expect(hasWinProbabilityLine({
			points: [50],
			current: 50,
		})).toBe(true);
	});

	it("S108 AC 3 823823: the final game's line flipped to the away team's chance, labels adding to 100", () =>
	{
		const line = scoreboardWinProbability(game823823)!;
		const slot = slotWinProbability(line)!;
		expect(slot.points).toEqual(line.points.map((home) => 100 - home));
		expect(slot.home).toBe(Math.round(line.current));
		expect(slot.away).toBe(100 - slot.home);
		expect(slot.away + slot.home).toBe(100);
		// Literal, so a rounding that differs from Math.round can't hide behind the mirror above.
		expect(slot.home).toBe(0);
		expect(slot.away).toBe(100);
		expect(slot.points).toHaveLength(85);
	});

	it("S108 AC 3 49.4: a home chance of 49.4 rounds down, reading 51 and 49", () =>
	{
		const slot = slotWinProbability({
			points: [49.4],
			current: 49.4,
		})!;
		expect(slot.home).toBe(49);
		expect(slot.away).toBe(51);
	});

	it("S108 AC 3 49.5: a home chance of 49.5 reads 50 and 50, never 51 and 50", () =>
	{
		const slot = slotWinProbability({
			points: [60, 49.5],
			current: 49.5,
		})!;
		expect(slot.home).toBe(50);
		expect(slot.away).toBe(50);
		expect(slot.points).toEqual([40, 50.5]);
	});

	it("S108 AC 3 one point: a line of one at-bat is still a line", () =>
	{
		expect(slotWinProbability({
			points: [22],
			current: 22,
		})).toEqual({
			points: [78],
			away: 78,
			home: 22,
		});
	});
});
