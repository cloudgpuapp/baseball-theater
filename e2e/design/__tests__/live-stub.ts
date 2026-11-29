/**
 * `stubLiveGame`, re-exported by `../helpers.ts` (S267 AC 6), where the specs import it from. Kept in this
 * folder so e2e's unit-test coverage, which never runs browser code, leaves it out as it leaves out the specs
 * (Vitest's default coverage exclude: any `__tests__` folder).
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Page } from "@playwright/test";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "../../..");

/** The live fixture (S63's mid-game moment: CHC @ MIA, top 3rd, Gusto to Bregman, five pitches so far). */
const LIVE_GAME = JSON.parse(readFileSync(join(REPO, "fixtures/game-823823-live.json"), "utf8")) as {
	plays: { matchup: { pitcher: { id: number } };
		pitches: unknown[]; }[];
};

/** The finished game's play metrics (S93), for the at-bats played by the live moment: the win-probability chart's line. */
const PLAY_METRICS = (JSON.parse(readFileSync(join(REPO, "fixtures/game-823823.json"), "utf8")) as {
	playMetrics: { atBats: { atBatIndex: number }[] };
}).playMetrics;

/** A stand-in headshot: a plain grey silhouette drawn for these specs, so no player's photo is committed or fetched. */
const HEADSHOT_PNG = join(REPO, "e2e/design/headshot.png");

/** Every `fullName` of the player with `id`, anywhere in `value` (a play's matchup, the box score), set to `name`. */
function renamePlayer(value: unknown, id: number, name: string): void
{
	if (Array.isArray(value))
	{
		for (const item of value) renamePlayer(item, id, name);
		return;
	}
	if (value === null || typeof value !== "object") return;
	const record = value as Record<string, unknown>;
	if (record.id === id && typeof record.fullName === "string") record.fullName = name;
	for (const child of Object.values(record)) renamePlayer(child, id, name);
}

/**
 * Serve game 823823 live, as the Live room's specs need it (S267 AC 6; S204 and S268 reuse it): the live
 * fixture's moment (an at-bat of five pitches, pitch 5 the newest) in its window, with S93's play metrics for
 * the at-bats played by then (the win-probability chart), answered on the game's GET and as the first message
 * of Playwright's stand-in for the live socket (`/api/v1/games/823823/live`), as S106's spec does; and every
 * headshot on MLB's image server answered with a local PNG, so no spec reaches MLB. With `pitcherName`, the
 * current pitcher is renamed in both the GET's body and the socket's message, so the stubbed name survives the
 * socket's first message. With `extraPitches`, that many copies of the current pitcher's earlier pitches (taken
 * in turn from his at-bats before the current one) are added to his first at-bat, in both the GET and the
 * socket, so his card's count runs to three digits on each side (S267's fit check: 300 reads about
 * "355 P (… S / … B)"); the current at-bat keeps its five pitches. Call before the first navigation.
 */
export async function stubLiveGame(page: Page, { pitcherName, extraPitches = 0 }: { pitcherName?: string;
	extraPitches?: number; } = {}): Promise<void>
{
	const served = () =>
	{
		const game = {
			...structuredClone(LIVE_GAME),
			playMetrics: {
				atBats: PLAY_METRICS.atBats.filter((m) => m.atBatIndex < LIVE_GAME.plays.length),
			},
			fetchedAt: new Date().toISOString(),
			windowMode: "active",
			version: 1,
			lastChangedAt: "2026-09-05T20:57:20.000Z",
		};
		const pitcherId = LIVE_GAME.plays.at(-1)?.matchup.pitcher.id;
		if (pitcherName !== undefined && pitcherId !== undefined) renamePlayer(game, pitcherId, pitcherName);
		const earlier = game.plays.slice(0, -1).filter((play) => play.matchup.pitcher.id === pitcherId);
		const thrown = earlier.flatMap((play) => play.pitches);
		if (extraPitches > 0 && earlier[0] && thrown.length > 0)
		{
			earlier[0].pitches.push(...Array.from({
				length: extraPitches,
			}, (_, i) => structuredClone(thrown[i % thrown.length])));
		}
		return game;
	};
	await page.route(/^https:\/\/img\.mlbstatic\.com\//, (route) => route.fulfill({
		status: 200,
		contentType: "image/png",
		path: HEADSHOT_PNG,
	}));
	await page.routeWebSocket(/\/api\/v1\/games\/823823\/live/, (socket) =>
	{
		socket.send(JSON.stringify(served()));
	});
	await page.route("**/api/v1/games/823823", (route) => route.fulfill({
		status: 200,
		contentType: "application/json",
		body: JSON.stringify(served()),
	}));
}
