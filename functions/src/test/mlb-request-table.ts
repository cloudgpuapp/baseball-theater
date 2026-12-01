/**
 * S254's per-method table of `HttpMlbStatsClient`, shared by the client's own tests (`adapters/http/mlb.test.ts`) and
 * law L19's test (`adapters/http/user-agent-law.test.ts`, S262), which drives every method with each refusal: one table,
 * so a method added later is placed once and both tests reach it (ADR-025, law L7).
 */
import type { HttpMlbStatsClient } from "../adapters/http/mlb.js";

/** One request as the fake fetch saw it: its URL and headers. */
export type SentRequest = { url: string;
	headers: Headers };

/** A fake fetch answering `status` (an empty JSON body) to every request and keeping what each one sent. */
export function sentBy(status: number): { fetchImpl: typeof fetch;
	sent: SentRequest[] }
{
	const sent: SentRequest[] = [];
	return {
		sent,
		fetchImpl: async (input, init) =>
		{
			sent.push({
				url: String(input),
				headers: new Headers(init?.headers),
			});
			return new Response("{}", {
				status,
			});
		},
	};
}

/**
 * S254 AC 2: every request-making method of the client, with arguments that make it send at least one request. The
 * guard in `mlb.test.ts` fails when a method is in neither this table nor {@link NOT_REQUEST_METHODS}, so a method added
 * later must be placed.
 */
export const REQUEST_METHODS: Record<string, (mlb: HttpMlbStatsClient) => Promise<unknown>> = {
	fetchSchedule: (mlb) => mlb.fetchSchedule("2026-09-05"),
	fetchScheduleRange: (mlb) => mlb.fetchScheduleRange("2026-09-01", "2026-09-10"),
	fetchGame: (mlb) => mlb.fetchGame(823823),
	fetchGameFeed: (mlb) => mlb.fetchGameFeed(823823),
	fetchGameEditorial: (mlb) => mlb.fetchGameEditorial(823823),
	fetchStandings: (mlb) => mlb.fetchStandings("2026-09-05"),
	fetchFinalStandings: (mlb) => mlb.fetchFinalStandings(2025),
	fetchSpringStandings: (mlb) => mlb.fetchSpringStandings(2026, "2026-03-15"),
	fetchPlayers: (mlb) => mlb.fetchPlayers([660271, 592450]),
	fetchPlayerXrefs: (mlb) => mlb.fetchPlayerXrefs([660271]),
	searchHighlights: (mlb) => mlb.searchHighlights("walk-off", {
		teamId: 147,
	}),
	fetchGameTimestamps: (mlb) => mlb.fetchGameTimestamps(823823),
	fetchGameDiffPatch: (mlb) => mlb.fetchGameDiffPatch(823823, "20260905_230000", "20260905_231000"),
	fetchGameContent: (mlb) => mlb.fetchGameContent(823823),
	fetchGameGraphContent: (mlb) => mlb.fetchGameGraphContent(823823),
	fetchPlayMetrics: (mlb) => mlb.fetchPlayMetrics(823823),
	fetchPlayerOfTheGame: (mlb) => mlb.fetchPlayerOfTheGame(823823),
	fetchGameUniforms: (mlb) => mlb.fetchGameUniforms(823823),
	fetchGameRuleSettings: (mlb) => mlb.fetchGameRuleSettings(823823),
	fetchSavantGameFeed: (mlb) => mlb.fetchSavantGameFeed(823823),
	fetchVenueField: (mlb) => mlb.fetchVenueField(4169),
	fetchSeasonCalendar: (mlb) => mlb.fetchSeasonCalendar(2026),
};

/** The prototype's members that are not request-making methods of their own, each with why. */
export const NOT_REQUEST_METHODS: Record<string, string> = {
	constructor: "builds the client; sends nothing",
	standingsAt: "private helper: the three standings methods' one request, covered through them",
	fetchContent: "private helper: the content request fetchGame, fetchGameEditorial and fetchGameContent send, covered through them",
	getJson: "private helper: the one JSON sender every method above goes through",
};

/** Runs one table row, tolerating a rejection: the fake's empty body is refused by most parsers. */
export async function sendRow(row: (mlb: HttpMlbStatsClient) => Promise<unknown>, mlb: HttpMlbStatsClient): Promise<void>
{
	await row(mlb).catch(() => undefined);
}
