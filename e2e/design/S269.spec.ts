// @bt-targets: web, functions
/**
 * S269's design match (rule 22): shell-scoreboard A19's `scoreboard-card-height-mobile`, `-medium` and `-desktop`
 * (desktop at 1200px, owner 2026-10-28: "Capture at 1200px"): the scoreboard with a final, a live and a scheduled
 * card, each 126px tall, the live card's status on its R H E line and the scheduled card's start time and venue on
 * a final card's 14px status line with 8px under it. The Game-Row Slot is Win Probability, as A19's frames draw
 * it (A7's slot); the day is S108's, built from the fixtures by `serveScoreboardDay`.
 *
 * Expected differences, not judged (owner, 2026-10-28: "Judge only the story's own parts"): the frames' sample
 * games (NYY @ BOS final, LAD @ SD live, CHC @ MIL scheduled, Sep 21) versus the fixture's, and their lines and
 * chances; the scoreboard puts the live card first (B430), where the frames draw the final first; the date
 * selector and footer follow other amendments (A19 ## Frames); the header shows the signed-in account; the
 * footer's "Fetched … ago" is the real time. Judged: the cards' heights and where their status lines sit.
 */
import { test } from "@playwright/test";
import { serveScoreboardDay } from "./__tests__/scoreboard-day.js";
import { capture, hideDevControls } from "./helpers.js";

for (const frame of ["scoreboard-card-height-mobile", "scoreboard-card-height-medium", "scoreboard-card-height-desktop"])
{
	test(frame, async ({ page }, testInfo) =>
	{
		test.skip(!frame.endsWith(`-${testInfo.project.name}`), `${frame} is drawn at another pairing`);
		await serveScoreboardDay(page, {
			gameRowSlot: "winProbability",
			hideScores: false,
		});
		await hideDevControls(page);
		await capture(page, testInfo, frame);
	});
}
