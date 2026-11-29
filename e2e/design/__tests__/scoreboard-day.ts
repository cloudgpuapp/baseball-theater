/**
 * `serveScoreboardDay`, for S269's flow and design specs: a scoreboard day holding a final, a live and a scheduled
 * game. No fixture date holds all three phases (`schedule-2026-09-05.json` is all final, `schedule-2024-07-04.json`
 * a final and a live game), so the day is S108's, built from the fixtures as `e2e/design/S108.spec.ts` builds it.
 * Kept in this folder so e2e's unit-test coverage, which never runs browser code, leaves it out as it leaves out
 * the specs (Vitest's default coverage exclude: any `__tests__` folder).
 */
import { readFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import { signInDev } from "../helpers.js";

const read = (name: string) => JSON.parse(readFileSync(new URL(`../../../fixtures/${name}`, import.meta.url), "utf8"));
const SCHEDULE = read("schedule-2026-09-05.json");
const MOMENTS = read("schedule-823823-moments.json");
const METRICS = (read("game-823823.json").playMetrics.atBats as { atBatIndex: number;
	homeWinProbability: number | null; }[])
	.filter((m) => m.homeWinProbability !== null)
	.sort((a, b) => a.atBatIndex - b.atBatIndex);
/** The live moment has played this many at-bats; its Win Probability line is the measured ones among them. */
const PLAYED = (read("game-823823-live.json").plays as unknown[]).length;

/** S161's Win Probability line as the schedule serves it: the home team's chance after each measured at-bat, and the last. */
function line(atBats: typeof METRICS)
{
	const points = atBats.map((m) => m.homeWinProbability!);
	return {
		points,
		current: points.at(-1)!,
	};
}

/**
 * The day's three games by gamePk and the phase each shows: 823823 (CHC @ MIA) final, from
 * `fixtures/schedule-2026-09-05.json`; the same game's live moment (top 3rd) and its pre-game moment, from
 * `fixtures/schedule-823823-moments.json`, as gamePk 2 and 1. A spec finds each card by its gamePk
 * (`data-game-pk`), never by where the scoreboard's order put it.
 */
export const SCOREBOARD_DAY_GAMES = [
	{
		pk: 823823,
		phase: "final",
	},
	{
		pk: 2,
		phase: "live",
	},
	{
		pk: 1,
		phase: "pregame",
	},
] as const;

/** The Game-Row Slot settings these specs use: Status (the default), Win Probability (A7's slot, which A19's frames draw) and Room Menu. */
export type DaySlot = "status" | "winProbability" | "roomMenu";

/** The date the day is served on: the fixtures' own. */
export const SCOREBOARD_DAY_DATE = "2026-09-05";

const DAY = {
	...SCHEDULE,
	games: [
		{
			...SCHEDULE.games.find((g: { gamePk: number }) => g.gamePk === 823823),
			winProbability: line(METRICS),
		},
		{
			...MOMENTS.live,
			gamePk: 2,
			winProbability: line(METRICS.filter((m) => m.atBatIndex < PLAYED)),
		},
		{
			...MOMENTS.pregame,
			gamePk: 1,
			winProbability: null,
		},
	],
	windowMode: "active",
	version: 1,
	lastChangedAt: "2026-09-05T20:57:20.000Z",
};

/**
 * Signs in as the dev account and opens the scoreboard on the day above, with the account's settings answered as
 * Game-Row Slot `gameRowSlot` and Hide Scores `hideScores` (so no spec writes the shared dev account's settings),
 * then waits for the live card's slot (its count on Status, its line on Win Probability, its rooms on Room Menu), the masks with Hide
 * Scores on, and the fonts. Call on a fresh page, before any navigation.
 */
export async function serveScoreboardDay(page: Page, { gameRowSlot, hideScores }: { gameRowSlot: DaySlot;
	hideScores: boolean; }): Promise<void>
{
	await page.route(/\/api\/v1\/schedule\?/, (route) => route.fulfill({
		json: {
			...DAY,
			fetchedAt: new Date().toISOString(),
		},
	}));
	await page.route(/\/api\/v1\/me\/settings$/, (route) => route.fulfill({
		json: {
			favoriteTeamIds: [],
			opensFirst: "videos",
			gameRowSlot,
			collapseNonFavorites: false,
			hideScores,
			version: 1,
		},
	}));
	await signInDev(page, `/games/${SCOREBOARD_DAY_DATE}`);
	const occupant = gameRowSlot === "status" ? "count" : gameRowSlot;
	await page.locator(`[data-game-pk="2"] [data-occupant="${occupant}"]`).waitFor();
	await page.locator("[data-game-pk=\"1\"]").waitFor();
	if (hideScores) await page.locator("[data-game-pk=\"2\"] [data-testid=\"hidden-score\"]").first().waitFor();
	await page.evaluate(async () =>
	{
		await document.fonts.ready;
	});
}
