/**
 * `withWindowFitToPage`, behind `capture`'s `fitWindowToPage` in `../helpers.ts` (S204). Kept in this folder so
 * e2e's unit-test coverage, which never runs browser code, leaves it out as it leaves out the specs (Vitest's
 * default coverage exclude: any `__tests__` folder), as `live-stub.ts` is.
 *
 * Why it exists: for a whole page taller than the window, Chromium photographs beyond the window by laying the
 * page out at 1 × 1 for a moment, which at medium and desktop reads as the mobile pairing and back, so anything
 * the app keeps per layout starts over mid-photograph. Plays remounts its list when the layout goes from stacked
 * to split at 768px (accepted in S204's review, N3), so S204's captures came out with the at-bat they opened
 * closed. Making the window as tall as the page first, at its own width, means nothing is photographed beyond it.
 * Opt-in, not the default: a window that tall also stretches whatever is sized by the window's height (the player
 * modal's 90dvh, the calendar's 100dvh - 60px, the Videos filter drawer's 85dvh and 55dvh, the shell's 100vh),
 * which fixed overlays put beyond the guard below, so another story's frame of one would come out wrong.
 */
import type { Page } from "@playwright/test";

/** Runs `shoot` with the window as tall as the page (never shorter than it was), then puts the window back. */
export async function withWindowFitToPage(page: Page, frame: string, shoot: () => Promise<unknown>): Promise<void>
{
	const shown = page.viewportSize();
	if (shown === null)
	{
		await shoot();
		return;
	}
	try
	{
		const height = Math.max(shown.height, await page.evaluate(() => document.documentElement.scrollHeight));
		await page.setViewportSize({
			width: shown.width,
			height,
		});
		// The page must still fit, or the photograph would reach beyond the window after all.
		const grown = await page.evaluate(() => document.documentElement.scrollHeight);
		if (grown > height) throw new Error(`${frame}: the page grew to ${grown}px with the window made ${height}px tall`);
		await shoot();
	}
	finally
	{
		await page.setViewportSize(shown);
	}
}
