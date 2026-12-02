// @bt-targets: web, functions
/**
 * S285's design match (rule 22): shell-scoreboard A20 (ratified 2026-12-01): no page ends in a footer, A13's
 * Live strip alone at the page's bottom while a socket is open, the menu's More list and foot, the version
 * link's states, and the app's top bar always shown on phone and tablet game pages. Desktop at 1200px (owner,
 * 2026-10-28: "Capture at 1200px"), not the frames' 1008px.
 *
 * - `page-no-footer-*` and `-signed-out-*`: 2026-09-05's scoreboard from the cache (no socket), signed in or
 *   out, as S142's spec serves it.
 * - `page-no-footer-live-*`: a game's Plays room with its last at-bat open and its live socket open
 *   (`stubLiveGame`, the live fixture in its window), so the strip is the page's last row.
 * - `page-no-footer-live-short-*` and `menu-foot-*`: a short scoreboard with its live game alone (the live
 *   moment of game 823823) and its highlights left out (the digest answered empty), its day socket open; the
 *   strip ends at the window's bottom edge. `menu-foot-desktop` is the same page beside the rail (A20 seals the
 *   two desktop frames as one PNG); on mobile and medium the drawer is open over it.
 * - `menu-foot-version-current-*`: the change log page (one illustrative release, as S135's spec stubs it).
 * - `menu-foot-version-highlighted-*`: the after-update pointer raised through `btShowUpdated("v3.2.0")` (the
 *   dev build has no known release), held part-way on desktop as S135's spec holds it; on mobile and medium the
 *   drawer opened while it showed.
 * - `menu-more-*`: the menu with More collapsed (signed out) or opened (signed in, and signed out at mobile).
 * - `game-header-always-*`: game 823823's Live room, live, with the app's top bar above the game's own.
 *
 * Reduced motion is emulated, so the strip's dot holds still as the frames draw it, and the drawer opens with no
 * slide. A drawer frame is one screen (the frame's 390 × 844 or 768 × 900 is the pairing's window), so it is
 * photographed as the window stands; every other frame is the whole page.
 *
 * Judge only S285's parts (owner, 2026-10-28: "Judge only the story's own parts"): the menu (More, its list,
 * the separator), its foot (the version link and its states, the copyright line, the legal line), the page's
 * end (no footer; the strip where a socket is open, flush at the bottom on a short page) and, on the game
 * frames, the app's top bar above the game's. Expected differences: the version line's words (`dev
 * (<commit>)` locally against the frames' `v3.2.0 (c46e853)`), the year (the clock's, against the frames'
 * 2026), the days, games and highlights (the fixtures' Sep 5, 2026 against the frames' Sep 20–21), and the
 * pages under the menu, which are their own stories'.
 */
import { readFileSync } from "node:fs";
import type { Page, TestInfo } from "@playwright/test";
import { expect, test } from "@playwright/test";
import {
	capture, hideDevControls, openLastAtBat, signInDev, stubLiveGame,
} from "./helpers.js";

const SCHEDULE = JSON.parse(readFileSync(new URL("../../fixtures/schedule-2026-09-05.json", import.meta.url), "utf8"));
const MOMENTS = JSON.parse(readFileSync(new URL("../../fixtures/schedule-823823-moments.json", import.meta.url), "utf8"));
const DAY = "/games/2026-09-05";

/** One illustrative release for the change log page, as S135's spec stubs it. */
const RELEASE = {
	version: "v3.2.0",
	date: "2026-11-24",
	headline: [{
		title: "Pick any day from a calendar",
		sentence: "Jump to any date since 1901, with each day's game count shown under it.",
	}],
	items: [{
		kind: "feature",
		title: "Spring training standings",
		sentence: "Standings show spring training records, labeled, until opening day.",
	}],
	fixesAndPolish: "Smaller fixes to the scoreboard, game pages and sign-in.",
};

/** 2026-09-05's schedule from the cache: every game, no socket (`page-no-footer-*`). */
async function cachedDay(page: Page): Promise<void>
{
	await page.route(/\/api\/v1\/schedule\?/, (route) => route.fulfill({
		status: 200,
		contentType: "application/json",
		body: JSON.stringify({
			...SCHEDULE,
			fetchedAt: new Date().toISOString(),
			windowMode: "cache",
			version: 1,
			lastChangedAt: "2026-09-05T20:57:20.000Z",
		}),
	}));
}

/** A short day: the live game alone, in its window with its day socket answered, and an empty digest. */
async function shortLiveDay(page: Page): Promise<void>
{
	const served = (version: number) => ({
		...SCHEDULE,
		games: [MOMENTS.live],
		fetchedAt: new Date().toISOString(),
		windowMode: "active",
		version,
		lastChangedAt: "2026-09-05T20:57:20.000Z",
	});
	await page.routeWebSocket(/\/api\/v1\/schedule\/live\?date=2026-09-05/, (socket) =>
	{
		socket.send(JSON.stringify(served(2)));
	});
	await page.route(/\/api\/v1\/schedule\?/, (route) => route.fulfill({
		status: 200,
		contentType: "application/json",
		body: JSON.stringify(served(1)),
	}));
	await page.route(/\/api\/v1\/digest\?/, (route) => route.fulfill({
		status: 200,
		contentType: "application/json",
		body: JSON.stringify({
			date: "2026-09-05",
			items: [],
			windowMode: "cache",
		}),
	}));
}

/** The full scoreboard day, signed in unless `signedOut`, with its highlights drawn. */
async function scoreboard(page: Page, signedOut: boolean): Promise<void>
{
	await cachedDay(page);
	if (signedOut) await page.goto(DAY);
	else await signInDev(page, DAY);
	await page.getByTestId("scoreboard-module").first().waitFor();
	await page.getByTestId("day-digest").getByTestId("video-card").first().waitFor();
}

/** The short live scoreboard, signed in unless `signedOut`, its strip drawn. */
async function shortScoreboard(page: Page, signedOut = false): Promise<void>
{
	await shortLiveDay(page);
	if (signedOut) await page.goto(DAY);
	else await signInDev(page, DAY);
	await page.getByTestId("scoreboard-module").first().waitFor();
	await page.getByTestId("footer-live-strip").waitFor();
}

/** The change log page with one release. */
async function changelog(page: Page): Promise<void>
{
	await page.route(/\/api\/v1\/releases(\?|$)/, (route) => route.fulfill({
		status: 200,
		contentType: "application/json",
		body: JSON.stringify({
			current: RELEASE,
			releases: [RELEASE],
		}),
	}));
	await signInDev(page, DAY);
	await page.goto("/changelog");
	await page.getByTestId("release").first().waitFor();
}

/** Game 823823 live, signed in on the scoreboard first (the game route used to draw no "Sign in"). */
async function liveGame(page: Page, room: string): Promise<void>
{
	await stubLiveGame(page);
	await signInDev(page, DAY);
	await page.goto(`/game/823823/${room}`);
	await page.getByTestId("game-topbar").waitFor();
	await page.getByTestId("footer-live-strip").waitFor();
}

/** Raises the after-update pointer as a load right after updating to v3.2.0 would. */
async function raisePointer(page: Page): Promise<void>
{
	await page.evaluate(() => (window as { btShowUpdated?: (release: string) => void }).btShowUpdated?.("v3.2.0"));
	await expect(page.getByTestId("after-update-pointer")).toBeVisible();
}

/** Holds the pointer's countdown a third of the way in and finishes every other transition (S135's spec). */
async function holdPointer(page: Page): Promise<void>
{
	await page.waitForTimeout(400);
	await page.evaluate(() =>
	{
		for (const animation of document.getAnimations())
		{
			if (animation.effect?.getTiming().iterations === Infinity) continue;
			const total = Number(animation.effect?.getTiming().duration) || 0;
			if (total >= 5000)
			{
				animation.pause();
				animation.currentTime = total / 3;
			}
			else animation.finish();
		}
	});
}

/** The menu as this pairing shows it: the rail at desktop; below that the drawer, opened from the header. */
async function openMenu(page: Page, pairing: string): Promise<void>
{
	if (pairing === "desktop") return;
	await page.getByRole("button", {
		name: "Open navigation",
	}).click();
	await page.getByRole("dialog").getByTestId("menu-foot").waitFor();
}

/** Opens More in the menu. */
async function openMore(page: Page): Promise<void>
{
	const more = page.getByRole("button", {
		name: "More",
	});
	await more.click();
	await expect(more).toHaveAttribute("aria-expanded", "true");
	await page.getByRole("link", {
		name: "About",
	}).waitFor();
}

/** Waits for the web fonts and every finite transition, hides the dev controls, then photographs `frame`. */
async function settle(page: Page, testInfo: TestInfo, frame: string, viewport: boolean): Promise<void>
{
	await page.evaluate(async () =>
	{
		await document.fonts.ready;
	});
	await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== "running" || a.effect?.getTiming().iterations === Infinity));
	// The dev control draws once the session is known; wait for it (as S135's spec does) so hiding it isn't too early.
	await page.getByRole("button", {
		name: /^Dev sign-(in|out)/,
	}).first().waitFor({
		timeout: 2000,
	}).catch(() => undefined);
	await hideDevControls(page);
	// The whole-page photograph resizes the window, and with the pointer up that remounts the control, undoing
	// `hideDevControls`' inline style; a stylesheet rule keeps it hidden. In the menu it is the only Mantine `Button`
	// (More is an `UnstyledButton`, the version and legal lines are links).
	await page.addStyleTag({
		content: "nav[aria-label=\"Main\"] .mantine-Button-root { visibility: hidden !important; }",
	});
	await capture(page, testInfo, frame, {
		viewport,
	});
}

/** Each frame: how to reach it, and whether it is one screen (a drawer frame) rather than the whole page. */
const FRAMES: [string, (page: Page) => Promise<void>, boolean][] = [];
for (const pairing of ["mobile", "medium", "desktop"])
{
	const drawer = pairing !== "desktop";
	FRAMES.push([`page-no-footer-${pairing}`, (page) => scoreboard(page, false), false]);
	FRAMES.push([`page-no-footer-signed-out-${pairing}`, (page) => scoreboard(page, true), false]);
	FRAMES.push([`page-no-footer-live-${pairing}`, async (page) =>
	{
		await liveGame(page, "plays");
		await openLastAtBat(page);
	}, false]);
	FRAMES.push([`page-no-footer-live-short-${pairing}`, (page) => shortScoreboard(page), false]);
	FRAMES.push([`menu-foot-${pairing}`, async (page) =>
	{
		await shortScoreboard(page);
		await openMenu(page, pairing);
	}, drawer]);
	FRAMES.push([`menu-foot-version-current-${pairing}`, async (page) =>
	{
		await changelog(page);
		await openMenu(page, pairing);
		await expect(page.getByTestId("version-line").last()).toHaveAttribute("aria-current", "page");
	}, drawer]);
	FRAMES.push([`menu-foot-version-highlighted-${pairing}`, async (page) =>
	{
		await scoreboard(page, false);
		await raisePointer(page);
		if (drawer)
		{
			await openMenu(page, pairing);
			await expect(page.getByTestId("after-update-pointer")).toHaveCount(0);
			await expect(page.getByRole("dialog").getByTestId("version-line")).toHaveAttribute("data-highlighted", "true");
		}
		else
		{
			await holdPointer(page);
		}
	}, drawer]);
	FRAMES.push([`menu-more-collapsed-${pairing}`, async (page) =>
	{
		await shortScoreboard(page, true);
		await openMenu(page, pairing);
	}, drawer]);
	FRAMES.push([`menu-more-expanded-${pairing}`, async (page) =>
	{
		await shortScoreboard(page);
		await openMenu(page, pairing);
		await openMore(page);
	}, drawer]);
}
FRAMES.push(["menu-more-expanded-signed-out-mobile", async (page) =>
{
	await shortScoreboard(page, true);
	await openMenu(page, "mobile");
	await openMore(page);
}, true]);
for (const pairing of ["mobile", "medium"])
{
	FRAMES.push([`game-header-always-${pairing}`, (page) => liveGame(page, "live"), false]);
}

for (const [frame, reach, viewport] of FRAMES)
{
	test(frame, async ({ page }, testInfo) =>
	{
		test.skip(!frame.endsWith(`-${testInfo.project.name}`), `${frame} is drawn at another pairing`);
		await page.emulateMedia({
			reducedMotion: "reduce",
		});
		await reach(page);
		await settle(page, testInfo, frame, viewport);
	});
}
