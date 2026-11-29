// @bt-targets: web, functions
/**
 * S267's design match (rule 22): the pitcher and batter cards, game-rooms A9's `matchup-cards`, in each
 * pairing of `plays-atbat-*` (the Plays room with an at-bat open, headshots off) and `live-newpitch-*`
 * (the Live room, headshots on), desktop at 1200px (owner, 2026-10-28: "Capture at 1200px"). Plays opens
 * the 823823 fixture game's last at-bat (CHC @ MIA, Final 6–5); Live is `stubLiveGame`'s moment (top 3rd,
 * Gusto to Bregman, five pitches, pitch 5 the newest), its headshots a plain stand-in image.
 *
 * Judged: the two cards only (owner, 2026-10-28: "Judge only the story's own parts"): the PITCHER /
 * BATTER band, the name on its own line, the detail line and its count "55 P (35 S / 20 B)", the headshots
 * in Live, and the two cards' one height. The rest of each frame is expected to differ: the frames' sample
 * game (NYY @ BOS) versus the fixtures; the opened at-bat around the cards is today's build until S204
 * (one pitch view, which still selects the last pitch) and S268; the line score and inning picker are
 * S202's; the stand-in headshot stands for MLB's photo.
 */
import { test } from "@playwright/test";
import type { Page } from "@playwright/test";
import {
	capture, hideDevControls, openLastAtBat, stubLiveGame,
} from "./helpers.js";

async function settle(page: Page): Promise<void>
{
	await page.evaluate(async () =>
	{
		await document.fonts.ready;
	});
	await hideDevControls(page);
}

async function plays(page: Page): Promise<void>
{
	await page.goto("/game/823823/plays");
	await openLastAtBat(page);
	await settle(page);
}

async function live(page: Page, pairing: string): Promise<void>
{
	await stubLiveGame(page);
	await page.goto("/game/823823/live");
	const img = page.getByTestId("card-pitcher").getByRole("img");
	await img.waitFor();
	await page.waitForFunction(() => [...document.querySelectorAll<HTMLImageElement>("[data-testid=headshot] img")].every((i) => i.complete && i.naturalWidth > 0));
	// The win-probability chart is drawn at medium and desktop only.
	if (pairing !== "mobile") await page.getByTestId("win-probability").waitFor();
	await settle(page);
}

for (const pairing of ["mobile", "medium", "desktop"] as const)
{
	test(`plays-atbat-${pairing}`, async ({ page }, testInfo) =>
	{
		test.skip(testInfo.project.name !== pairing, `plays-atbat-${pairing} is drawn at another pairing`);
		await plays(page);
		await capture(page, testInfo, `plays-atbat-${pairing}`);
	});

	test(`live-newpitch-${pairing}`, async ({ page }, testInfo) =>
	{
		test.skip(testInfo.project.name !== pairing, `live-newpitch-${pairing} is drawn at another pairing`);
		await live(page, pairing);
		await capture(page, testInfo, `live-newpitch-${pairing}`);
	});
}
