// @bt-targets: web, functions
/**
 * S268's design match (rule 22): the Live room at medium and desktop, game-rooms A9's `live-newpitch-medium` and
 * `live-newpitch-desktop` (desktop captured at 1200px, owner 2026-10-28: "Capture at 1200px"), on `stubLiveGame`'s
 * moment (CHC @ MIA, top 3rd, Gusto to Bregman, five pitches, pitch 5 the newest and open), whose play metrics
 * draw the chart. The side-and-top view is left closed, its default, as these frames draw it.
 *
 * Judged: the win-probability chart atop the left column and the status card atop the right, one height, each as
 * wide as its column, and the columns they head (owner, 2026-10-28: "Judge only the story's own parts"). Known
 * differences, not judged: the frames' status card reads `Bot 7th · 1 Out`, which A5 repealed (the build reads
 * the inning alone, S268 AC 6); the frames' sample game (NYY @ BOS) versus the fixture; the game's top bar, which
 * the frames draw from the Figma header (B528 and B530, design-waived 2026-11-25); the footer's MLB credit (S253);
 * and at desktop the right column's width, since the frame's room is 768px beside the nav rail and the capture's
 * 960px (the left column stays 326px).
 */
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import {
	capture, hideDevControls, stubLiveGame,
} from "./helpers.js";

/**
 * Asserts the state the frames draw: the chart heading the left column (not a mobile remount, which draws none)
 * and the newest pitch, 5, open.
 */
async function expectFrameState(page: Page): Promise<void>
{
	await expect(page.getByTestId("pitch-view")).toHaveAttribute("data-layout", "split");
	await expect(page.locator("[data-testid=pitch-view-left] > :first-child")).toHaveAttribute("data-testid", "win-probability");
	await expect(page.getByTestId("pitch-row").filter({
		hasText: /^5 · /,
	}).and(page.locator("[data-expanded=true]"))).toBeVisible();
}

/** The Live room with both cards drawn, the newest pitch open, the headshots loaded and the fonts settled. */
async function live(page: Page): Promise<void>
{
	await stubLiveGame(page);
	await page.goto("/game/823823/live");
	await page.getByTestId("win-probability-line").waitFor();
	await page.getByTestId("live-status").waitFor();
	await page.getByTestId("card-pitcher").getByRole("img").waitFor();
	await page.waitForFunction(() => [...document.querySelectorAll<HTMLImageElement>("[data-testid=headshot] img")].every((i) => i.complete && i.naturalWidth > 0));
	await page.evaluate(async () =>
	{
		await document.fonts.ready;
	});
	await hideDevControls(page);
	await expectFrameState(page);
}

for (const pairing of ["medium", "desktop"] as const)
{
	test(`live-newpitch-${pairing}`, async ({ page }, testInfo) =>
	{
		test.skip(testInfo.project.name !== pairing, `live-newpitch-${pairing} is drawn at another pairing`);
		await live(page);
		// A full-page shot taller than the window lays the page out at 1 x 1 for a moment, the mobile pairing, which
		// remounts the pitch view and draws no chart; a window as tall as the page avoids it (`withWindowFitToPage`).
		await capture(page, testInfo, `live-newpitch-${pairing}`, {
			fitWindowToPage: true,
		});
		await expectFrameState(page);
	});
}
