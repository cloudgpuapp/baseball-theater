// @bt-targets: web, functions
/**
 * S269 AC 1: every scoreboard game card, final, live and scheduled, is one height, 126px (shell-scoreboard
 * A19 ## Heights; owner, 2026-11-29, on the scheduled card: "Make it 126px too"). The day is S108's, built from
 * the fixtures by `serveScoreboardDay` (`e2e/design/__tests__/scoreboard-day.ts`, which says why no single fixture
 * date serves): game 823823 final from `fixtures/schedule-2026-09-05.json`, and its live and pre-game moments from
 * `fixtures/schedule-823823-moments.json`. Each width is measured with the Game-Row Slot on Status (the default),
 * on Win Probability (A7's slot, which A19's frames draw) and on Room Menu (four rooms on a live or final card), and each card is found by its gamePk and must show
 * its phase (`data-phase`: "final", "live", "pregame").
 *
 * At 390, 768 and 1200px, with Hide Scores off and then on, the three cards' boxes must be within 1px of each
 * other and of 126px. A delayed start whose reason wraps is left out of the comparison: its row grows on
 * purpose, the venue dropping to a line of its own below (`ScoreboardModule.tsx`'s `StatusLine`; owner,
 * 2026-11-23: "Its own line below (Recommended)"), so this day holds none.
 *
 * The widths are set by the spec itself, so it runs in the mobile project only; each width loads in a fresh
 * browser context, so no route carries over.
 */
import { expect, test } from "@playwright/test";
import type { Browser } from "@playwright/test";
import { SCOREBOARD_DAY_GAMES, serveScoreboardDay } from "../design/__tests__/scoreboard-day.js";
import type { DaySlot } from "../design/__tests__/scoreboard-day.js";

/** AC 1's widths: the mobile, medium and desktop pairings (desktop at 1200px, owner 2026-10-28: "Capture at 1200px"). */
const WIDTHS = [390, 768, 1200] as const;

/** The Game-Row Slot settings measured. */
const SLOTS: DaySlot[] = ["status", "winProbability", "roomMenu"];

/** A19's card height, in px. */
const CARD_HEIGHT = 126;

/** The scoreboard's three cards at `width`, with Game-Row Slot `slot` and Hide Scores `hide`: each card's height by its phase. */
async function heights(browser: Browser, width: number, slot: DaySlot, hide: boolean): Promise<Record<string, number>>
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
		await serveScoreboardDay(page, {
			gameRowSlot: slot,
			hideScores: hide,
		});
		const out: Record<string, number> = {};
		for (const { pk, phase } of SCOREBOARD_DAY_GAMES)
		{
			const card = page.locator(`[data-testid="scoreboard-module"][data-game-pk="${pk}"]`);
			await expect(card, `game ${pk} shows as ${phase}`).toHaveAttribute("data-phase", phase);
			out[phase] = (await card.boundingBox())!.height;
		}
		return out;
	}
	finally
	{
		await context.close();
	}
}

/** At `width`, with every slot, every card within 1px of 126px and of the others. */
async function expectOneHeight(browser: Browser, width: number, hide: boolean): Promise<void>
{
	for (const slot of SLOTS)
	{
		const measured = await heights(browser, width, slot, hide);
		const at = `at ${width}px with the ${slot} slot: ${JSON.stringify(measured)}`;
		// Recorded on the test, so a run's report carries every slot's heights, passing or not.
		test.info().annotations.push({
			type: "heights",
			description: at,
		});
		const values = Object.values(measured);
		expect.soft(values, `three cards measured ${at}`).toHaveLength(3);
		expect.soft(Math.max(...values) - Math.min(...values), `the cards are one height ${at}`).toBeLessThanOrEqual(1);
		for (const [phase, height] of Object.entries(measured))
		{
			expect.soft(Math.abs(height - CARD_HEIGHT), `the ${phase} card is ${CARD_HEIGHT}px tall ${at}`).toBeLessThanOrEqual(1);
		}
	}
}

/*
 * Each width is its own test (B831, #831): one test over all three widths opened nine pages and came near or past
 * its 30s limit on loaded runners (the Hide Scores test timed out on a pull request's run). Three pages per test
 * keeps every check and leaves the limit far off; each describe keeps its old title, so `--grep` still finds it.
 */
for (const [title, hide] of [["S269 AC 1 cards one height", false], ["S269 AC 1 cards one height with Hide Scores", true]] as const)
{
	test.describe(title, () =>
	{
		for (const width of WIDTHS)
		{
			test(`at ${width}px`, async ({ browser }, testInfo) =>
			{
				test.skip(testInfo.project.name !== "mobile", "the spec sets its own widths");
				await expectOneHeight(browser, width, hide);
			});
		}
	});
}
