// @bt-targets: web, functions
/**
 * S20's design match (rule 22): the scoreboard after a live refresh, in the frames it keeps
 * current — shell-scoreboard `scoreboard-mobile`, `-medium` and `-desktop` (desktop at
 * 1200px, owner 2026-10-28). The day is S66's (SF @ NYM final, 823823 CHC @ MIA in progress
 * and before first pitch), served `active`. The schedule answer has the live game 1–0. Since
 * S149 an `active` day takes its updates over the day's socket (`GET /api/v1/schedule/live?date=`),
 * not a second schedule answer (B613, #613), so Playwright's WebSocket stand-in answers that route
 * (Vite's dev proxy doesn't carry WebSockets, as in S149's spec): once 1–0 is drawn it pushes the
 * day with 3–2 as a newer version, and the capture waits for 3–2, so each frame shows the pushed
 * scores without a reload.
 *
 * Judge only S20's parts (owner, 2026-10-28: "Judge only the story's own parts"): the
 * scoreboard as drawn, carrying the refreshed scores. Expected differences are earlier
 * stories' (the frames' sample day, names and lines versus the fixture games; the module
 * is S66's and the game-row slot S67's, both matched) and later ones' (the "Best of …
 * highlights" digest, S71; the Win Probability slot occupant on live and final games,
 * S108). The footer's "Fetched … ago" is the real time.
 */
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import type { WebSocketRoute } from "@playwright/test";
import { capture, hideDevControls } from "./helpers.js";

const read = (name: string) => JSON.parse(readFileSync(new URL(`../../fixtures/${name}`, import.meta.url), "utf8"));
const SCHEDULE = read("schedule-2026-09-05.json");
const MOMENTS = read("schedule-823823-moments.json");

/** The day with the live game at `away`–`home`, as `version`. */
function day(away: number, home: number, version: number)
{
	const { linescore } = MOMENTS.live;
	return {
		...SCHEDULE,
		games: [SCHEDULE.games[0], {
			...MOMENTS.live,
			linescore: {
				...linescore,
				teams: {
					away: {
						...linescore.teams.away,
						runs: away,
					},
					home: {
						...linescore.teams.home,
						runs: home,
					},
				},
			},
		}, {
			...MOMENTS.pregame,
			gamePk: 1,
		}],
		fetchedAt: new Date().toISOString(),
		windowMode: "active",
		version,
		lastChangedAt: "2026-09-05T20:57:20.000Z",
	};
}

for (const frame of ["scoreboard-mobile", "scoreboard-medium", "scoreboard-desktop"])
{
	test(frame, async ({ page }, testInfo) =>
	{
		test.skip(!frame.endsWith(`-${testInfo.project.name}`), `${frame} is drawn at another pairing`);
		// The day's socket, once the scoreboard opens it (it does for an `active` day, S149).
		let opened: (socket: WebSocketRoute) => void = () => undefined;
		const socket = new Promise<WebSocketRoute>((resolve) =>
		{
			opened = resolve;
		});
		await page.routeWebSocket(/\/api\/v1\/schedule\/live\?date=2026-09-05/, (ws) => opened(ws));
		// Every schedule answer is 1–0 as version 1, so a refetch can't stand in for the push.
		await page.route(/\/api\/v1\/schedule\?/, (route) => route.fulfill({
			status: 200,
			contentType: "application/json",
			body: JSON.stringify(day(1, 0, 1)),
		}));
		await page.goto("/games/2026-09-05");
		// The live game by its id: the scoreboard's order (favorites, live, then by start time) decides where it sits (S218).
		const live = page.locator('[data-testid="scoreboard-module"][data-game-pk="823823"]');
		await expect(live.getByTestId("runs")).toHaveText(["1", "0"]);
		(await socket).send(JSON.stringify(day(3, 2, 2)));
		await expect(live.getByTestId("runs")).toHaveText(["3", "2"]);
		await page.evaluate(async () =>
		{
			await document.fonts.ready;
		});
		await hideDevControls(page);
		await capture(page, testInfo, frame);
	});
}
