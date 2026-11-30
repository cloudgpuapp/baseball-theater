// @bt-targets: web, functions
/**
 * S204 AC 4: game-rooms A9's split pitch view, measured in the browser (jsdom does no layout; the RTL tests in
 * `web/src/components/pitch/PitchView.test.tsx` check its structure). At 768 and 1200px, the fixture game's last
 * at-bat opened in Plays and its side-and-top view opened, as A9's `plays-atbat-medium` / `-desktop` draw it: the
 * left column (cards, zone, links, the side-and-top view) is 326px wide, the zone's width, within 1px; and the
 * at-bat's pitch view is as tall with pitch 2 chosen as with none (A9: "the box is tall enough for the left side
 * with the views open, so choosing a pitch doesn't change its height"). Pitch 2 is a foul, a strike not put in
 * play, as A9's `plays-atbat-pitch-*` frames choose a called strike (their pitch 3); a pitch put in play adds S64's
 * batted-ball arc under the views, which A9's frames don't draw.
 *
 * The widths are set by the spec itself, so it runs in the mobile project only.
 */
import { expect, test } from "@playwright/test";
import type { Browser } from "@playwright/test";
import { openLastAtBat } from "../design/helpers.js";

/** AC 4's two split pairings. */
const WIDTHS = [768, 1200] as const;

/** Measures the open at-bat's pitch view at `width`: its left column's width and its height before and after choosing pitch 2. */
async function measure(browser: Browser, width: number): Promise<{ left: number;
	before: number;
	after: number; }>
{
	const context = await browser.newContext({
		viewport: {
			width,
			height: 900,
		},
	});
	const page = await context.newPage();
	try
	{
		await page.goto("/game/823823/plays");
		await openLastAtBat(page);
		// The opening replay over, so nothing still moving changes the measurements: `openLastAtBat` waits it out for
		// every caller, the design captures among them. Read once, without waiting, so a helper that returned
		// early fails here.
		const replayDone = await page.getByTestId("at-bat-viewer").getAttribute("data-replayed");
		expect(replayDone, "openLastAtBat returned only once the opening replay had ended").toBe("true");
		const view = page.getByTestId("pitch-view");
		await expect(view).toHaveAttribute("data-layout", "split");
		await view.getByRole("button", {
			name: "Show side and top views",
		}).click();
		await view.getByRole("img", {
			name: /^Top-down view/,
		}).waitFor();
		const left = (await view.getByTestId("pitch-view-left").boundingBox())!.width;
		const before = (await view.boundingBox())!.height;
		const row = view.getByTestId("pitch-row").filter({
			hasText: /^2 · /,
		});
		await row.getByRole("button").click();
		await expect(row).toHaveAttribute("data-expanded", "true");
		const after = (await view.boundingBox())!.height;
		return {
			left,
			before,
			after,
		};
	}
	finally
	{
		await context.close();
	}
}

test("S204 AC 4 split layout keeps its height", async ({ browser }, testInfo) =>
{
	test.skip(testInfo.project.name !== "mobile", "the spec sets its own widths");
	for (const width of WIDTHS)
	{
		const {
			left, before, after,
		} = await measure(browser, width);
		expect(Math.abs(left - 326), `at ${width}px the left column is the zone's 326px`).toBeLessThanOrEqual(1);
		expect(Math.abs(after - before), `at ${width}px choosing a pitch keeps the at-bat's height (${before} → ${after})`).toBeLessThanOrEqual(1);
	}
});
