// @bt-targets: web, functions
/**
 * S203's design match (rule 22): the Plays room's play rows and Runs view in the state and pairing of
 * each game-rooms A9 frame it builds, on S203 AC 5's constructed game: the 823823 fixture (CHC @ MIA,
 * Final 6–5) with a run moved onto a wild pitch during Ian Happ's single in the top of the 3rd
 * (`web/src/test/scoring-action.ts`, imported by relative path), served through `page.route` in place of
 * the API's plays, so the Runs view has an action row as the frames draw one:
 *
 * - `plays-innings-mobile` / `-medium` / `-desktop`: the whole page with the 5th inning chosen, every row
 *   closed and led by its outcome, MLB's description under it, the pitcher, pitch count, outs and score on
 *   its right;
 * - `plays-scoring-grouped-*`: **Runs** chosen, the scoring rows under half-inning headers naming the
 *   batting team, each with the runs it scored, the wild pitch its own row under `Top 3 · Chicago Cubs`;
 * - `…-hidden-*`: the same with Hide Scores on (the dev account signed in, its settings answered with
 *   `hideScores: true`, as S202's spec does): the runs and score read "–".
 *
 * Judge only S203's parts (owner, 2026-10-28: "Judge only the story's own parts"): the Runs view and the
 * play rows. Not judged: the line score and the picker (S202's), the `5TH INNING` heading the frames draw
 * (waived, A9-Q1: "Stay removed (Recommended)"; S203 AC 8), and the fixture game in place of the frames'
 * NYY @ BOS. The route lives here, not in `helpers.ts`, whose lines count against e2e's coverage floor.
 */
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { withScoringAction } from "../../web/src/test/scoring-action.ts";
import {
	capture, hideDevControls, signInDev,
} from "./helpers.js";

/** The constructed game's plays: the fixture's, parsed, with the wild-pitch run (S203 AC 5). */
const PLAYS = withScoringAction(JSON.parse(readFileSync(new URL("../../fixtures/plays-823823.json", import.meta.url), "utf8")));

/** Serves the game with the constructed plays in place of the API's. */
async function serveScoringAction(page: Page): Promise<void>
{
	await page.route(/\/api\/v1\/games\/823823(\?.*)?$/, async (route) =>
	{
		const response = await route.fetch();
		await route.fulfill({
			response,
			json: {
				...await response.json(),
				plays: PLAYS,
			},
		});
	});
}

/** Opens the Plays room on `view` (the 5th inning, or Runs), with Hide Scores on when `hidden`, scrolled to the top. */
async function room(page: Page, view: "5" | "Runs", hidden: boolean): Promise<void>
{
	await serveScoringAction(page);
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
	await nav.getByRole("button", {
		name: view,
		exact: true,
	}).click();
	await expect(nav.getByRole("button", {
		name: view,
		exact: true,
	})).toHaveAttribute("aria-current", "true");
	if (view === "Runs")
	{
		// The constructed game's action row is served: the wild pitch under Top 3.
		await page.getByText("Top 3 · Chicago Cubs").waitFor();
		await page.getByRole("button", {
			name: /Wild Pitch during Ian Happ's at-bat/,
		}).waitFor();
	}
	if (hidden) await page.getByTestId("hidden-score").first().waitFor();
	await page.evaluate(async () =>
	{
		await document.fonts.ready;
		window.scrollTo(0, 0);
	});
	await hideDevControls(page);
}

const FRAMES = ["plays-innings", "plays-innings-hidden", "plays-scoring-grouped", "plays-scoring-grouped-hidden"].flatMap((name) => ["mobile", "medium", "desktop"].map((pairing) => `${name}-${pairing}`));

for (const frame of FRAMES)
{
	test(frame, async ({ page }, testInfo) =>
	{
		test.skip(!frame.endsWith(`-${testInfo.project.name}`), `${frame} is drawn at another pairing`);
		await room(page, frame.startsWith("plays-scoring-grouped") ? "Runs" : "5", frame.includes("-hidden-"));
		await capture(page, testInfo, frame);
	});
}
