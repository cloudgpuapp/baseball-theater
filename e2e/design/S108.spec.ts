// @bt-targets: web, functions
/**
 * S108's design match (rule 22): shell-scoreboard A7's `scoreboard-slot-winprob-mobile`,
 * `-medium`, `-desktop` (desktop at 1200px, owner 2026-10-28: "Capture at 1200px") and
 * `scoreboard-slot-winprob-hidden-mobile` — the scoreboard with the Game-Row Slot set to Win
 * Probability: a final row with the whole game's line, a live row with the line so far and
 * each team's chance, and a scheduled row with no slot box; the hidden frame has Hide Scores
 * on. The day is three games built from the recordings, each carrying S161's line as the
 * schedule serves it: 823823 (CHC @ MIA) final, with every at-bat S93 measured; the same
 * game's live moment (top 3rd, `schedule-823823-moments.json`) as gamePk 2, with the at-bats
 * played by then; and its pre-game moment as gamePk 1. Each row is found by its gamePk
 * (`data-game-pk`), never by where the scoreboard's order put it (issue #561).
 *
 * Expected differences, not judged (owner, 2026-10-28: "Judge only the story's own
 * parts"): the frames' sample games (NYY @ BOS final, LAD @ SD live, CHC @ MIL scheduled)
 * versus the fixture's, and their lines and chances; the scoreboard puts the live row first
 * (B430), where the frames draw the final first; the scheduled row, its probables and the
 * empty space where the box was are S171's (A16); the rows, header, date control, digest and
 * footer are other stories'; the header shows the signed-in account; the footer's "Fetched …
 * ago" is the real time.
 */
import { readFileSync } from "node:fs";
import { test } from "@playwright/test";
import type { Page } from "@playwright/test";
import {
	capture, hideDevControls, signInDev,
} from "./helpers.js";

const read = (name: string) => JSON.parse(readFileSync(new URL(`../../fixtures/${name}`, import.meta.url), "utf8"));
const SCHEDULE = read("schedule-2026-09-05.json");
const MOMENTS = read("schedule-823823-moments.json");
const METRICS = (read("game-823823.json").playMetrics.atBats as { atBatIndex: number;
	homeWinProbability: number | null; }[])
	.filter((m) => m.homeWinProbability !== null)
	.sort((a, b) => a.atBatIndex - b.atBatIndex);
/** The live moment has played this many at-bats; its line is the measured ones among them. */
const PLAYED = (read("game-823823-live.json").plays as unknown[]).length;

/** S161's line as the schedule serves it: the home team's chance after each measured at-bat, and the last. */
function line(atBats: typeof METRICS)
{
	const points = atBats.map((m) => m.homeWinProbability!);
	return {
		points,
		current: points.at(-1)!,
	};
}

const FINAL_PK = 823823;
const LIVE_PK = 2;
const SCHEDULED_PK = 1;

const DAY = {
	...SCHEDULE,
	games: [
		{
			...SCHEDULE.games.find((g: { gamePk: number }) => g.gamePk === FINAL_PK),
			winProbability: line(METRICS),
		},
		{
			...MOMENTS.live,
			gamePk: LIVE_PK,
			winProbability: line(METRICS.filter((m) => m.atBatIndex < PLAYED)),
		},
		{
			...MOMENTS.pregame,
			gamePk: SCHEDULED_PK,
			winProbability: null,
		},
	],
	fetchedAt: new Date().toISOString(),
	windowMode: "active",
	version: 1,
	lastChangedAt: "2026-09-05T20:57:20.000Z",
};

async function scoreboard(page: Page, hide: boolean): Promise<void>
{
	await page.route(/\/api\/v1\/schedule\?/, (route) => route.fulfill({
		status: 200,
		contentType: "application/json",
		body: JSON.stringify(DAY),
	}));
	await page.route(/\/api\/v1\/me\/settings$/, (route) => route.fulfill({
		status: 200,
		contentType: "application/json",
		body: JSON.stringify({
			favoriteTeamIds: [],
			opensFirst: "videos",
			gameRowSlot: "winProbability",
			collapseNonFavorites: false,
			hideScores: hide,
			version: 1,
		}),
	}));
	await signInDev(page, "/games/2026-09-05");
	for (const pk of [FINAL_PK, LIVE_PK])
	{
		await page.locator(`[data-game-pk="${pk}"] [data-occupant="winProbability"]`).waitFor();
	}
	await page.locator(`[data-game-pk="${SCHEDULED_PK}"]`).waitFor();
	if (hide) await page.locator(`[data-game-pk="${LIVE_PK}"] [data-testid="hidden-score"]`).first().waitFor();
	await page.evaluate(async () =>
	{
		await document.fonts.ready;
	});
	await hideDevControls(page);
}

const FRAMES: { frame: string;
	hide: boolean; }[] = [
	{
		frame: "scoreboard-slot-winprob-mobile",
		hide: false,
	},
	{
		frame: "scoreboard-slot-winprob-medium",
		hide: false,
	},
	{
		frame: "scoreboard-slot-winprob-desktop",
		hide: false,
	},
	{
		frame: "scoreboard-slot-winprob-hidden-mobile",
		hide: true,
	},
];

for (const { frame, hide } of FRAMES)
{
	test(frame, async ({ page }, testInfo) =>
	{
		test.skip(!frame.endsWith(`-${testInfo.project.name}`), `${frame} is drawn at another pairing`);
		await scoreboard(page, hide);
		await capture(page, testInfo, frame);
	});
}
