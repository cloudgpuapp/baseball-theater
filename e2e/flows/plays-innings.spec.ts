// @bt-targets: web, functions
/**
 * The Plays room's line score and docked inning picker, measured in the browser (S202; game-rooms A9,
 * ## Rules, **The line score** and **The inning picker**). jsdom does no layout, so the RTL tests check
 * the structure (sticky, `bottom: 0`, the column order) and this checks where things land:
 *
 * - AC 2: at 390 × 844 the strip stays at the screen's bottom while the plays scroll, and at the page's
 *   end rests at the page's end (no footer since S285, A20), never past it or over the last play; at 768 and 1200 the picker is a column
 *   left of the plays that stays in view on a short screen; the update notice, the after-update notice
 *   and the corner player float above the strip (owner, 2026-11-29, A9-Q7: "Above the strip (Recommended)").
 * - AC 3: in Plays and in Box, at every pairing, the line score fills its container, its innings and
 *   R · H · E are twelve equal columns, and its team column is 56px.
 *
 * Every scroll is checked to have happened (its `scrollY`), so a page too short to scroll fails rather
 * than passing on the unscrolled layout. The room shows the inning with the most plays, so the page is
 * as long as the fixture game allows.
 */
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

/** The test pattern S198's flow plays (a 20-second clip Chromium plays), served for every clip file. */
const CLIP = readFileSync(new URL("./clip.webm", import.meta.url));

type Box = { x: number;
	y: number;
	width: number;
	height: number; };

/** Two boxes overlap when they share any area. */
function overlap(a: Box, b: Box): boolean
{
	return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

/** The element's box, which must be laid out. */
async function box(locator: Locator): Promise<Box>
{
	const found = await locator.boundingBox();
	if (!found) throw new Error("not laid out");
	return found;
}

/** The inning picker. */
function picker(page: Page): Locator
{
	return page.getByRole("navigation", {
		name: "Inning picker",
	});
}

/** Opens the final game's Plays room on its inning with the most plays (the longest page), and returns its picker. */
async function openPlays(page: Page): Promise<Locator>
{
	await page.goto("/game/823823/plays");
	const nav = picker(page);
	await nav.waitFor();
	const items = nav.getByRole("button");
	let tallest = {
		label: "",
		height: 0,
	};
	for (const label of await items.allTextContents())
	{
		if (label === "Runs") continue;
		await nav.getByRole("button", {
			name: label,
			exact: true,
		}).click();
		const height = await page.evaluate(() => document.documentElement.scrollHeight);
		if (height > tallest.height) tallest = {
			label,
			height,
		};
	}
	await nav.getByRole("button", {
		name: tallest.label,
		exact: true,
	}).click();
	await expect(nav.getByRole("button", {
		name: tallest.label,
		exact: true,
	})).toHaveAttribute("aria-current", "true");
	await page.evaluate(() => window.scrollTo(0, 0));
	return nav;
}

/** The page's furthest scroll. */
async function maxScroll(page: Page): Promise<number>
{
	return page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
}

/**
 * Scrolls to `y` and asserts the page got there (within 1px: a fractional page height can leave the
 * furthest scroll a pixel short of `y`), returning `scrollY`.
 */
async function scrollTo(page: Page, y: number): Promise<number>
{
	await page.evaluate((top) => window.scrollTo(0, top), y);
	await expect.poll(async () => Math.abs(await page.evaluate(() => window.scrollY) - y)).toBeLessThanOrEqual(1);
	return page.evaluate(() => window.scrollY);
}

/** The play rows of the inning shown. */
function playRows(page: Page): Locator
{
	return page.locator("[id^=\"at-bat-\"]");
}

test("S202 AC 2 picker pinned at 390: scrolled part way down the plays, the strip's bottom is the screen's bottom", async ({ page }, testInfo) =>
{
	test.skip(testInfo.project.name !== "mobile", "the strip is the mobile picker");
	const strip = await openPlays(page);
	const max = await maxScroll(page);
	expect(max).toBeGreaterThan(200);
	const y = await scrollTo(page, Math.round(max / 2));
	expect(y).toBeGreaterThan(0);
	expect(y).toBeLessThan(max);
	const bar = await box(strip);
	expect(Math.abs(bar.y + bar.height - 844)).toBeLessThanOrEqual(1);
	// A nine-inning game's strip fits the screen, Runs included, as A9 draws it.
	const runs = await box(strip.getByRole("button", {
		name: "Runs",
	}));
	expect(runs.x + runs.width).toBeLessThanOrEqual(390);
	// It is drawn over the plays there, as A9's `plays-picker-pinned-mobile` draws it.
	const rows = await playRows(page).evaluateAll((elements) => elements.map((element) => element.getBoundingClientRect().bottom));
	expect(rows.some((bottom) => bottom > 844 - 1)).toBe(true);
});

for (const width of [360, 320])
{
	test(`S202 AC 2 nine-inning strip fits a ${width}px phone, Runs included`, async ({ page }, testInfo) =>
	{
		test.skip(testInfo.project.name !== "mobile", "the strip is the mobile picker");
		await page.setViewportSize({
			width,
			height: 844,
		});
		const strip = await openPlays(page);
		const runs = await box(strip.getByRole("button", {
			name: "Runs",
		}));
		expect(runs.x + runs.width).toBeLessThanOrEqual(width);
		// Nothing to scroll sideways: every item is on the strip.
		expect(await strip.getByRole("button", {
			name: "1",
			exact: true,
		}).evaluate((item) => item.parentElement!.scrollWidth - item.parentElement!.clientWidth)).toBeLessThanOrEqual(0);
	});
}

test("S202 AC 2 picker at rest at the page's end at 390: scrolled to the end, the strip rests at the room's end and below the last play", async ({ page }, testInfo) =>
{
	test.skip(testInfo.project.name !== "mobile", "the strip is the mobile picker");
	const strip = await openPlays(page);
	const max = await maxScroll(page);
	expect(max).toBeGreaterThan(0);
	await scrollTo(page, max);
	const bar = await box(strip);
	// At rest the sticky bar sits at the room's end, the bottom of `<main>`'s content box (its border box less its
	// bottom padding): no footer follows the room since S285 (A20), and the fixture game is final, so no strip either.
	const contentBottom = await page.getByRole("main").evaluate((main) => main.getBoundingClientRect().bottom - parseFloat(getComputedStyle(main).paddingBottom));
	expect(Math.abs(bar.y + bar.height - contentBottom)).toBeLessThanOrEqual(1);
	const last = await box(playRows(page).last());
	expect(last.y + last.height).toBeLessThanOrEqual(bar.y + 0.5);
});

test("S202 AC 2 picker column beside the plays: at 768 and 1200 the picker is a column left of the plays, apart from the first row", async ({ page }, testInfo) =>
{
	test.skip(testInfo.project.name === "mobile", "the column is the medium and desktop picker");
	const nav = await openPlays(page);
	const column = await box(nav);
	const first = await box(playRows(page).first());
	expect(column.x + column.width).toBeLessThanOrEqual(first.x + 0.5);
	expect(overlap(column, first)).toBe(false);
});

test("S202 AC 2 picker column stays in view: on a short 1200 × 500 screen, scrolled past where it starts, the picker's top is on screen", async ({ page }, testInfo) =>
{
	test.skip(testInfo.project.name !== "desktop", "measured once, at a short desktop screen");
	await page.setViewportSize({
		width: 1200,
		height: 500,
	});
	const nav = await openPlays(page);
	const start = (await box(nav)).y + await page.evaluate(() => window.scrollY);
	const max = await maxScroll(page);
	expect(max).toBeGreaterThan(start + 50);
	const y = await scrollTo(page, Math.min(max, Math.round(start + 200)));
	expect(y).toBeGreaterThan(start);
	expect(y).toBeGreaterThan(0);
	const top = (await box(nav)).y;
	expect(top).toBeGreaterThanOrEqual(0);
	expect(top).toBeLessThan(500);
});

/**
 * Checks `floating` sits above the strip, the plays scrolled part way (the strip pinned) and to the end (at
 * rest). `show`, when given, raises it after the first scroll, so a box with a time limit (the after-update
 * notice's 10 seconds) is measured soon after it appears.
 */
async function expectAboveStrip(page: Page, strip: Locator, floating: Locator, show?: () => Promise<void>): Promise<void>
{
	const max = await maxScroll(page);
	expect(max).toBeGreaterThan(0);
	for (const [index, y] of [Math.round(max / 2), max].entries())
	{
		await scrollTo(page, y);
		if (index === 0 && show) await show();
		await expect(floating).toBeVisible();
		await expect.poll(async () =>
		{
			const above = await box(floating);
			return above.y + above.height <= (await box(strip)).y + 0.5;
		}).toBe(true);
	}
}

// The update notice (shell-scoreboard A6, test id `notice-float`), raised through the app's development trigger.
test("S202 AC 2 floats above the strip: the update notice", async ({ page }, testInfo) =>
{
	test.skip(testInfo.project.name !== "mobile", "the strip is the mobile picker");
	const strip = await openPlays(page);
	await page.evaluate(() => (window as { btShowUpdate?: () => void }).btShowUpdate?.());
	await expectAboveStrip(page, strip, page.getByTestId("notice-float"));
});

// The after-update notice (shell-scoreboard A17), which a game page shows below desktop width.
test("S202 AC 2 floats above the strip: the after-update notice", async ({ page }, testInfo) =>
{
	test.skip(testInfo.project.name !== "mobile", "the strip is the mobile picker");
	const strip = await openPlays(page);
	await expectAboveStrip(page, strip, page.getByTestId("after-update-notice"), async () =>
	{
		await page.evaluate(() => (window as { btShowUpdated?: (release: string) => void }).btShowUpdated?.("v3.2.0"));
	});
});

test("S202 AC 2 floats above the strip: the corner player", async ({ page }, testInfo) =>
{
	test.skip(testInfo.project.name !== "mobile", "the strip is the mobile picker");
	// A clip in the corner: played in the Videos room, sent to the corner, carried to the Plays room.
	await page.route(/\.mp4(\?|$)/, (route) => route.fulfill({
		status: 200,
		contentType: "video/webm",
		body: CLIP,
	}));
	await page.route(/\.m3u8(\?|$)/, (route) => route.abort());
	await page.goto("/game/823823/videos");
	await page.getByRole("link", {
		name: /^Play Griffin Conine's two-run home run/,
	}).first().click();
	// Only a playing clip goes to the corner.
	await expect.poll(() => page.getByRole("dialog").locator("video").evaluate((element: HTMLVideoElement) => !element.paused), {
		timeout: 10_000,
	}).toBe(true);
	await page.getByRole("dialog").getByRole("button", {
		name: "Mini player",
	}).click();
	const corner = page.getByTestId("corner-player");
	await expect(corner).toBeVisible();
	await page.getByRole("tab", {
		name: "Plays",
	}).click();
	const strip = picker(page);
	await strip.waitFor();
	await expectAboveStrip(page, strip, corner);
});

/**
 * Checks the line score in `room`: the box as wide as its container, the table as wide as the box's
 * content (its width less its padding: an equal but narrow column rule fails here), the head cells
 * summing to that width, a 56px team column, then twelve equal columns.
 */
async function expectSpread(page: Page, room: "plays" | "box"): Promise<void>
{
	await page.goto(`/game/823823/${room}`);
	const table = page.getByRole("table", {
		name: "Linescore",
	});
	await table.waitFor();
	const measured = await table.evaluate((element) =>
	{
		const paper = element.parentElement!;
		const style = getComputedStyle(paper);
		const heads = [...element.querySelectorAll("thead th")].map((th) => th.getBoundingClientRect().width);
		return {
			width: paper.getBoundingClientRect().width,
			container: paper.parentElement!.getBoundingClientRect().width,
			content: paper.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight),
			table: element.getBoundingClientRect().width,
			heads,
		};
	});
	expect(Math.abs(measured.width - measured.container)).toBeLessThanOrEqual(1);
	expect(Math.abs(measured.table - measured.content)).toBeLessThanOrEqual(1);
	expect(Math.abs(measured.heads.reduce((sum, width) => sum + width, 0) - measured.content)).toBeLessThanOrEqual(1);
	const [team, ...columns] = measured.heads;
	expect(Math.abs(team! - 56)).toBeLessThanOrEqual(1);
	expect(columns).toHaveLength(12);
	expect(Math.max(...columns) - Math.min(...columns)).toBeLessThanOrEqual(1);
}

test("S202 AC 3 line score spread in Plays: as wide as the room, a 56px team column and twelve equal columns", async ({ page }) =>
{
	await expectSpread(page, "plays");
});

test("S202 AC 3 line score spread in Box: as wide as the room, a 56px team column and twelve equal columns", async ({ page }) =>
{
	await expectSpread(page, "box");
});
