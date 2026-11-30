// @bt-targets: web, functions
/**
 * S268 AC 2 and AC 5: the Live room's win-probability chart and status card, side by side atop the pitch view's
 * two columns at medium and desktop (game-rooms A9, ## Rules, **The Live room**), are one height, the status
 * card's own (owner, 2026-11-29: "Cards at diamond height"), and each is as wide as its column. Measured on
 * `stubLiveGame`'s moment, which serves the play metrics the chart draws (the live fixture has none), at 768 and
 * 1200px; with Hide Scores on, the chart card that reads "Hidden with scores" keeps that height at 1200px. Hide
 * Scores is turned on as S202's design spec does: a dev sign-in, with the settings read answered
 * `hideScores: true`, so the shared dev account's settings are never written.
 *
 * The widths are set by the spec itself, so it runs in the mobile project only.
 */
import { expect, test } from "@playwright/test";
import type { Browser, Page } from "@playwright/test";
import { signInDev, stubLiveGame } from "../design/helpers.js";

/** The two cards' boxes and their columns' boxes, read once both cards are drawn. */
async function measure(page: Page): Promise<Record<"chart" | "status" | "left" | "right", { x: number;
	width: number;
	height: number }>>
{
	const box = async (testId: string) =>
	{
		const found = await page.getByTestId(testId).first().boundingBox();
		if (found === null) throw new Error(`${testId} is not drawn`);
		return found;
	};
	return {
		chart: await box("win-probability"),
		status: await box("live-status"),
		left: await box("pitch-view-left"),
		right: await box("pitch-view-right"),
	};
}

/**
 * The status card's natural height: its content's, plus its padding and border, so a card stretched past it by a
 * taller chart reads as a difference (the one height must be the status card's own, not the chart's).
 */
async function statusNaturalHeight(page: Page): Promise<number>
{
	return page.getByTestId("live-status").first().evaluate((card) =>
	{
		const style = getComputedStyle(card);
		const edges = ["paddingTop", "paddingBottom", "borderTopWidth", "borderBottomWidth"] as const;
		return card.firstElementChild!.getBoundingClientRect().height + edges.reduce((sum, edge) => sum + parseFloat(style[edge]), 0);
	});
}

/** The Live room at `width` on the stubbed live game, Hide Scores on when `hidden`; `use` runs once the cards are drawn. */
async function at(browser: Browser, width: number, hidden: boolean, use: (page: Page) => Promise<void>): Promise<void>
{
	const context = await browser.newContext({
		viewport: {
			width,
			height: 900,
		},
		reducedMotion: "reduce",
	});
	const page = await context.newPage();
	try
	{
		await stubLiveGame(page);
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
			await signInDev(page);
		}
		await page.goto("/game/823823/live");
		await page.getByTestId("win-probability").waitFor();
		await page.getByTestId("live-status").waitFor();
		if (hidden) await expect(page.getByTestId("win-probability")).toContainText("Hidden with scores");
		else await page.getByTestId("win-probability-line").waitFor();
		await page.evaluate(async () =>
		{
			await document.fonts.ready;
		});
		await use(page);
	}
	finally
	{
		await context.close();
	}
}

test("S268 AC 2 chart and status one height", async ({ browser }, testInfo) =>
{
	test.skip(testInfo.project.name !== "mobile", "the spec sets its own widths");
	for (const width of [768, 1200])
	{
		await at(browser, width, false, async (page) =>
		{
			const {
				chart, status, left, right,
			} = await measure(page);
			expect(Math.abs(chart.height - status.height), `at ${width}px the chart (${chart.height}) and the status card (${status.height}) are one height`).toBeLessThanOrEqual(1);
			expect(Math.abs(status.height - await statusNaturalHeight(page)), `at ${width}px the status card keeps its natural height`).toBeLessThanOrEqual(1);
			expect(Math.abs(chart.width - left.width), `at ${width}px the chart is as wide as the left column`).toBeLessThanOrEqual(1);
			expect(Math.abs(status.width - right.width), `at ${width}px the status card is as wide as the right column`).toBeLessThanOrEqual(1);
			// The chart's plot is drawn, not squeezed away: the line has room inside the card.
			const plot = (await page.getByTestId("win-probability-chart").boundingBox())!;
			expect(plot.height, `at ${width}px the plot has height`).toBeGreaterThan(8);
			expect(Math.abs(plot.x - chart.x - 13), `at ${width}px the plot starts inside the card's border and padding`).toBeLessThanOrEqual(1);
			expect(Math.abs(plot.width - (chart.width - 26)), `at ${width}px the plot runs the card's full width`).toBeLessThanOrEqual(1);
		});
	}
});

test("S268 AC 5 hidden chart keeps the height", async ({ browser }, testInfo) =>
{
	test.skip(testInfo.project.name !== "mobile", "the spec sets its own widths");
	await at(browser, 1200, true, async (page) =>
	{
		const { chart, status } = await measure(page);
		await expect(page.getByTestId("win-probability-value")).toHaveText("–");
		expect(Math.abs(chart.height - status.height), `the hidden chart (${chart.height}) and the status card (${status.height}) are one height`).toBeLessThanOrEqual(1);
		expect(Math.abs(status.height - await statusNaturalHeight(page)), "the status card keeps its natural height").toBeLessThanOrEqual(1);
	});
});
