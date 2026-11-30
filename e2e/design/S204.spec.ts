// @bt-targets: web, functions
/**
 * S204's design match (rule 22): game-rooms A9's pitch view, in `plays-atbat-{mobile,medium,desktop}` (the Plays
 * room's last at-bat opened, its replay over, no pitch chosen), `plays-atbat-pitch-{mobile,medium,desktop}` (the
 * same with a pitch chosen, the others dimmed), `live-newpitch-mobile` (the Live room on the default: the newest
 * pitch open) and `live-newpitch-kept-mobile` (the reader on pitch 3, an older one), desktop at 1200px (owner,
 * 2026-10-28: "Capture at 1200px"). Every one opens the side-and-top view first, since these frames draw it open.
 * Plays is the 823823 fixture game (CHC @ MIA, Final 6–5), whose last at-bat has three pitches, the third put in
 * play, so its chosen pitch is pitch 2, a foul (a strike not put in play), as the frames' pitch 3 is a called strike; Live is `stubLiveGame`'s moment
 * (S267: top 3rd, Gusto to Bregman, five pitches, pitch 5 the newest), its headshots a stand-in image. The kept
 * frame draws pitch 5 arriving while pitch 3 is open, which shows the same as pitch 3 opened with pitch 5 there
 * (the arrival itself is AC 7's RTL).
 *
 * Judged: the opened at-bat's pitch view, and Live's at mobile (owner, 2026-10-28: "Judge only the story's own
 * parts"). Not judged: the play rows (S203's), the `5TH INNING` heading (waived, A9-Q1), Live's medium and desktop
 * cards (S268's), the frames' sample game (NYY @ BOS) against the fixtures, and the known differences: the game's
 * top bar (B530, B528, design-waived 2026-11-25) and the footer's MLB credit (S253).
 */
import { test } from "@playwright/test";
import type { Page } from "@playwright/test";
import {
	capture, hideDevControls, openLastAtBat, stubLiveGame,
} from "./helpers.js";

/** Fonts loaded and the dev sign-in hidden, as every capture needs. */
async function settle(page: Page): Promise<void>
{
	await page.evaluate(async () =>
	{
		await document.fonts.ready;
	});
	await hideDevControls(page);
}

/** Opens the pitch view's side-and-top view and waits for its charts. */
async function openViews(page: Page): Promise<void>
{
	const view = page.getByTestId("pitch-view").first();
	await view.getByRole("button", {
		name: "Show side and top views",
	}).click();
	await view.getByRole("img", {
		name: /^Top-down view/,
	}).waitFor();
}

/** Taps pitch `n`'s row and waits for it to open. */
async function choose(page: Page, n: number): Promise<void>
{
	const row = page.getByTestId("pitch-row").filter({
		hasText: new RegExp(`^${n} · `),
	});
	await row.getByRole("button").click();
	await row.and(page.locator("[data-expanded=true]")).waitFor();
}

/** The Plays room with the last at-bat opened and its views opened; with `pitch`, that pitch chosen. */
async function plays(page: Page, pitch?: number): Promise<void>
{
	await page.goto("/game/823823/plays");
	// Returns once the opening replay is over, as the frames draw it (no ball in the air).
	await openLastAtBat(page);
	await openViews(page);
	if (pitch !== undefined) await choose(page, pitch);
	await page.evaluate(() => window.scrollTo(0, 0));
	await settle(page);
}

/** The Live room on the stubbed moment, headshots drawn and the views opened; with `pitch`, that pitch opened. */
async function live(page: Page, pitch?: number): Promise<void>
{
	await stubLiveGame(page);
	await page.goto("/game/823823/live");
	await page.getByTestId("card-pitcher").getByRole("img").waitFor();
	await page.waitForFunction(() => [...document.querySelectorAll<HTMLImageElement>("[data-testid=headshot] img")].every((i) => i.complete && i.naturalWidth > 0));
	await openViews(page);
	if (pitch !== undefined) await choose(page, pitch);
	await page.evaluate(() => window.scrollTo(0, 0));
	await settle(page);
}

for (const pairing of ["mobile", "medium", "desktop"] as const)
{
	test(`plays-atbat-${pairing}`, async ({ page }, testInfo) =>
	{
		test.skip(testInfo.project.name !== pairing, `plays-atbat-${pairing} is drawn at another pairing`);
		await plays(page);
		// The open at-bat must survive the whole-page photograph at medium and desktop (`capture`'s fitWindowToPage).
		await capture(page, testInfo, `plays-atbat-${pairing}`, {
			fitWindowToPage: true,
		});
	});

	test(`plays-atbat-pitch-${pairing}`, async ({ page }, testInfo) =>
	{
		test.skip(testInfo.project.name !== pairing, `plays-atbat-pitch-${pairing} is drawn at another pairing`);
		await plays(page, 2);
		await capture(page, testInfo, `plays-atbat-pitch-${pairing}`, {
			fitWindowToPage: true,
		});
	});
}

test("live-newpitch-mobile", async ({ page }, testInfo) =>
{
	test.skip(testInfo.project.name !== "mobile", "live-newpitch-mobile is drawn at mobile");
	await live(page);
	await capture(page, testInfo, "live-newpitch-mobile");
});

test("live-newpitch-kept-mobile", async ({ page }, testInfo) =>
{
	test.skip(testInfo.project.name !== "mobile", "live-newpitch-kept-mobile is drawn at mobile");
	await live(page, 3);
	await capture(page, testInfo, "live-newpitch-kept-mobile");
});
