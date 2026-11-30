// @bt-targets: web, functions
/**
 * S202's design match (rule 22): the Plays room's line score and docked inning picker in the state and
 * pairing of each game-rooms A9 frame it builds, on the 823823 fixture (CHC @ MIA, Final 6–5) with the
 * 5th inning chosen, as the frames choose it:
 *
 * - `plays-innings-mobile` / `-medium` / `-desktop`: the whole page, the 5th's column marked in the line
 *   score, the picker docked (the strip resting above the footer at mobile, the column on the left wider);
 * - `plays-innings-hidden-*`: the same with Hide Scores on (the dev account signed in, its settings
 *   answered with `hideScores: true`, as S75's spec does);
 * - `plays-picker-pinned-mobile`: one 390 × 844 screen, scrolled so the 5th inning's second play row is
 *   the first row at the top of the screen, the strip pinned to the screen's bottom over the plays;
 * - `plays-picker-end-mobile`: one 390 × 844 screen scrolled to the end, the strip at rest above the footer;
 * - `box-mobile`: the Box room, judged for its line score alone against A9's `plays-innings-mobile`
 *   (`docs/v3/design-checks/S202/frames.json`), since Box's sealed frames predate A9's spacing.
 *
 * Judge only S202's parts (owner, 2026-10-28: "Judge only the story's own parts"): the line score and the
 * picker. Not judged: the play rows (S203 builds A9's), the `5TH INNING` heading (waived, A9-Q1: "Stay
 * removed (Recommended)"), the team column's `TEAM` (kept hidden, A9-Q2: "Stay removed (Recommended)"),
 * and the fixture game in place of the frames' NYY @ BOS.
 */
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import {
	capture, hideDevControls, signInDev,
} from "./helpers.js";

/** Opens the Plays room on the 5th inning, with Hide Scores on when `hidden`, scrolled to the top. */
async function fifth(page: Page, hidden: boolean): Promise<void>
{
	if (hidden)
	{
		await page.route(/\/api\/v1\/me\/settings$/, (route) => route.fulfill({
			status: 200,
			contentType: "application/json",
			body: JSON.stringify({
				favoriteTeamIds: [],
				opensFirst: "videos",
				gameRowSlot: "status",
				collapseNonFavorites: false,
				hideScores: true,
				videoPlayer: "dialog",
				version: 1,
			}),
		}));
		await signInDev(page, "/games/2026-09-05");
	}
	await page.goto("/game/823823/plays");
	const nav = page.getByRole("navigation", {
		name: "Inning picker",
	});
	await nav.waitFor();
	await page.getByRole("button", {
		name: "Inning 5",
	}).click();
	await expect(nav.getByRole("button", {
		name: "5",
		exact: true,
	})).toHaveAttribute("aria-current", "true");
	if (hidden) await page.getByTestId("hidden-score").first().waitFor();
	await page.evaluate(async () =>
	{
		await document.fonts.ready;
		window.scrollTo(0, 0);
	});
	await hideDevControls(page);
}

for (const frame of ["plays-innings-mobile", "plays-innings-medium", "plays-innings-desktop", "plays-innings-hidden-mobile", "plays-innings-hidden-medium", "plays-innings-hidden-desktop"])
{
	test(frame, async ({ page }, testInfo) =>
	{
		test.skip(!frame.endsWith(`-${testInfo.project.name}`), `${frame} is drawn at another pairing`);
		await fifth(page, frame.includes("-hidden-"));
		await capture(page, testInfo, frame);
	});
}

test("plays-picker-pinned-mobile", async ({ page }, testInfo) =>
{
	test.skip(testInfo.project.name !== "mobile", "drawn at mobile");
	await fifth(page, false);
	// Part way: the 5th inning's second play row at the top of the screen.
	await page.locator("[id^=\"at-bat-\"]").nth(1).evaluate((row) => row.scrollIntoView({
		block: "start",
	}));
	const [y, max] = await page.evaluate(() => [window.scrollY, document.documentElement.scrollHeight - window.innerHeight]);
	expect(y).toBeGreaterThan(0);
	expect(y).toBeLessThan(max!);
	await capture(page, testInfo, "plays-picker-pinned-mobile", {
		viewport: true,
	});
});

test("plays-picker-end-mobile", async ({ page }, testInfo) =>
{
	test.skip(testInfo.project.name !== "mobile", "drawn at mobile");
	await fifth(page, false);
	await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
	await expect.poll(() => page.evaluate(() => Math.round(window.scrollY + window.innerHeight) >= document.documentElement.scrollHeight - 1)).toBe(true);
	await capture(page, testInfo, "plays-picker-end-mobile", {
		viewport: true,
	});
});

test("box-mobile", async ({ page }, testInfo) =>
{
	test.skip(testInfo.project.name !== "mobile", "drawn at mobile");
	await page.goto("/game/823823/box");
	await page.getByRole("table", {
		name: "Linescore",
	}).waitFor();
	await page.evaluate(async () =>
	{
		await document.fonts.ready;
	});
	await hideDevControls(page);
	await capture(page, testInfo, "box-mobile");
});
