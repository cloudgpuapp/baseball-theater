// @bt-targets: web, functions
/**
 * S267 AC 4: the pitcher and batter cards are always one height, even when their content differs (owner,
 * 2026-11-29: "The different card heights in the second one is a problem."), and each card's PITCHER /
 * BATTER band runs its full width (game-rooms A9's `matchup-cards`). At 390, 768 and 1200px (and 320, for the fit check), in Plays
 * (headshots off; the last at-bat of the fixture game opened) and in Live (headshots on, on
 * `stubLiveGame`'s moment), the pitcher's name is stubbed to one long enough to wrap: in Plays by this
 * spec's own route on the game's GET, in Live by `stubLiveGame`'s pitcher-name override, so the socket's
 * first message keeps it. Each width first measures the pitcher card with the real name, then with the
 * long one: the card must have grown (the name wrapped), and the two cards must then be within 1px of
 * each other's height. Every viewport loads in a fresh browser context, so no route carries over.
 *
 * The widths are set by the spec itself, so it runs in the mobile project only.
 */
import { expect, test } from "@playwright/test";
import type { Browser, Page } from "@playwright/test";
import { openLastAtBat, stubLiveGame } from "../design/helpers.js";

/**
 * AC 4's three widths, plus 320, a small-phone stress width, where a card beside its headshot leaves the
 * detail line about 59px: there a count's unbreakable parenthesis is wider than the space left, so the fit check
 * in `measure` can fail. At 390 even a three-digit count fits in the 94px left.
 */
const WIDTHS = [320, 390, 768, 1200] as const;

/** A pitcher's name long enough to wrap in either card at every width. */
const LONG_NAME = "Bartholomew Maximilian Montgomery-Fitzwilliam Worthington-Smythe III";

/** The open card row's measurements: each card's height, and each band's width against its card's. */
async function measure(page: Page): Promise<{ pitcher: number;
	batter: number;
	bands: { card: number;
		band: number }[]; }>
{
	const cards = page.getByTestId("matchup-cards").first();
	await cards.waitFor();
	const pitcher = (await cards.getByTestId("card-pitcher").boundingBox())!;
	const batter = (await cards.getByTestId("card-batter").boundingBox())!;
	const bands = [];
	for (const role of ["card-pitcher", "card-batter"])
	{
		const card = (await cards.getByTestId(role).boundingBox())!;
		const band = (await cards.getByTestId(role).getByTestId("card-band").boundingBox())!;
		bands.push({
			card: card.width,
			band: band.width,
		});
		expect(Math.abs(band.x - card.x), `${role}'s band starts at its card's left edge`).toBeLessThanOrEqual(1);
		// Nothing clips inside the card's overflow: hidden: the name and the detail line fit their own boxes and end inside the card.
		for (const part of ["card-name", "card-detail"])
		{
			const el = cards.getByTestId(role).getByTestId(part);
			const fits = await el.evaluate((node) => node.scrollWidth <= node.clientWidth);
			expect(fits, `${role}'s ${part} fits its box`).toBe(true);
			const box = (await el.boundingBox())!;
			expect(box.x + box.width, `${role}'s ${part} ends inside its card`).toBeLessThanOrEqual(card.x + card.width + 1);
		}
	}
	return {
		pitcher: pitcher.height,
		batter: batter.height,
		bands,
	};
}

/** A fresh page at `width`, made ready by `open`; closed after `use`. */
async function at<T>(browser: Browser, width: number, open: (page: Page) => Promise<void>, use: (page: Page) => Promise<T>): Promise<T>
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
		await open(page);
		return await use(page);
	}
	finally
	{
		await context.close();
	}
}

/** Checks one width: the long name wrapped (the card grew), the cards one height, each band full bleed. */
function expectOneHeight(width: number, real: Awaited<ReturnType<typeof measure>>, long: Awaited<ReturnType<typeof measure>>): void
{
	expect(long.pitcher, `at ${width}px the long name wraps, so the pitcher card is taller than with the real name`).toBeGreaterThan(real.pitcher + 4);
	expect(Math.abs(long.pitcher - long.batter), `at ${width}px the two cards are one height`).toBeLessThanOrEqual(1);
	expect(Math.abs(real.pitcher - real.batter), `at ${width}px with the real name the cards are one height`).toBeLessThanOrEqual(1);
	for (const { card, band } of [...real.bands, ...long.bands]) expect(Math.abs(card - band), `at ${width}px each band is as wide as its card`).toBeLessThanOrEqual(1);
}

/** The Plays room with the fixture game's last at-bat open; with `name`, that at-bat's pitcher renamed on the game's GET. */
function openPlays(name?: string): (page: Page) => Promise<void>
{
	return async (page) =>
	{
		if (name !== undefined)
		{
			await page.route("**/api/v1/games/823823", async (route) =>
			{
				const response = await route.fetch();
				const game = await response.json() as { plays: { matchup: { pitcher: { id: number;
					fullName: string } } }[] };
				const id = game.plays.at(-1)!.matchup.pitcher.id;
				for (const play of game.plays) if (play.matchup.pitcher.id === id) play.matchup.pitcher.fullName = name;
				await route.fulfill({
					response,
					json: game,
				});
			});
		}
		await page.goto("/game/823823/plays");
		// The cards' heights don't depend on the opening replay, so this doesn't wait it out (eight openings across the four widths' tests).
		await openLastAtBat(page, {
			waitForReplay: false,
		});
		if (name !== undefined) await expect(page.getByTestId("card-pitcher").first()).toContainText(name);
	};
}

/**
 * The Live room on `stubLiveGame`'s moment, headshots on and drawn; with `name`, the pitcher renamed. Its pitcher
 * has thrown 300 more pitches, so his count runs to three digits on each side, the widest the detail line gets
 * beside the headshot, which `measure` checks ends inside the card.
 */
function openLive(name?: string): (page: Page) => Promise<void>
{
	return async (page) =>
	{
		await stubLiveGame(page, {
			extraPitches: 300,
			...(name === undefined ? {} : {
				pitcherName: name,
			}),
		});
		await page.goto("/game/823823/live");
		const pitcher = page.getByTestId("card-pitcher");
		await expect(pitcher.getByRole("img")).toBeVisible();
		await expect.poll(() => pitcher.getByRole("img").evaluate((img) => (img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
		if (name !== undefined) await expect(pitcher).toContainText(name);
		await expect(pitcher.getByTestId("card-detail"), "the count runs to three digits on each side").toHaveText(/\(\d{3}\sS\s\/\s\d{3}\sB\)/);
	};
}

/*
 * Each width is its own test (B831, #831): one test per room over all four widths opened eight pages and came
 * near or past its 30s limit on loaded runners (the Plays test timed out on a pull request's run). Two pages per
 * test keeps every check and leaves the limit far off; each room's describe keeps its old title, so `--grep` still finds it.
 */
test.describe("S267 AC 4 cards one height in Plays", () =>
{
	for (const width of WIDTHS)
	{
		test(`at ${width}px`, async ({ browser }, testInfo) =>
		{
			test.skip(testInfo.project.name !== "mobile", "the spec sets its own widths");
			const real = await at(browser, width, openPlays(), measure);
			const long = await at(browser, width, openPlays(LONG_NAME), measure);
			expectOneHeight(width, real, long);
		});
	}
});

test.describe("S267 AC 4 cards one height in Live", () =>
{
	for (const width of WIDTHS)
	{
		test(`at ${width}px`, async ({ browser }, testInfo) =>
		{
			test.skip(testInfo.project.name !== "mobile", "the spec sets its own widths");
			const real = await at(browser, width, openLive(), measure);
			const long = await at(browser, width, openLive(LONG_NAME), measure);
			expectOneHeight(width, real, long);
		});
	}
});
