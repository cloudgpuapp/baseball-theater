/**
 * `pnpm db:seed` (S51): every committed fixture day (`fixtures/schedule-<date>.json`) ingested
 * into the database the way the cron would — the day, and each finished or in-window game —
 * so local dev opens on stored data, as deployed. Ingest stamps versions and the Postgres
 * adapter writes only what is newer (ADR-022), so seeding again adds no rows and changes
 * nothing that hasn't changed. S112's larger, git-ignored seed loads beside this one.
 *
 * S233 AC 9: with a player-facts store, the seed also extracts every seeded final game's player facts and records a
 * finished sweep pass at the current extractor version, so `pnpm dev`, whose `wrangler dev` runs no cron sweep, has
 * facts and an open batch gate (`factsBatchDue`).
 */
import {
	factsGameType, isFinalStatus, PLAYER_FACTS_EXTRACTOR_VERSION, playerGameFacts,
} from "@bt/domain";
import type { FixtureFiles } from "../adapters/fixtures/fixture-client.js";
import type { IngestDeps } from "./ingest.js";
import { ingestScheduleDay } from "./ingest.js";

const FIXTURE_DAY = /^schedule-(\d{4}-\d{2}-\d{2})\.json$/;

/** Ingests each committed fixture day through `deps` (whose MLB client serves the fixtures); returns the days, in order. */
export async function seedFromFixtures(deps: IngestDeps, files: FixtureFiles): Promise<string[]>
{
	const days = (await files.list()).map((name) => FIXTURE_DAY.exec(name)?.[1]).filter((day) => day !== undefined).sort();
	for (const day of days) await ingestScheduleDay(deps, day);
	await seedPlayerFacts(deps, days);
	return days;
}

/**
 * Extracts the player facts of every final game stored on `days` (S233 AC 9), as the cron's step would one at a time:
 * a regular-season game's facts, any other game recorded without them (its type from its stored schedule day,
 * `factsGameType`), and then records a finished sweep pass at `PLAYER_FACTS_EXTRACTOR_VERSION`. A game not yet final
 * is left for the cron, which extracts it once it ends. Nothing when `deps` has no player-facts store. Returns how many
 * games it extracted.
 */
export async function seedPlayerFacts(deps: Pick<IngestDeps, "schedules" | "games" | "playerFacts">, days: readonly string[], now = new Date()): Promise<number>
{
	const store = deps.playerFacts;
	if (!store) return 0;
	const at = now.toISOString();
	let extracted = 0;
	for (const day of days)
	{
		const listed = (await deps.schedules.getByDate(day))?.games ?? null;
		for (const game of await deps.games.listByDate(day))
		{
			if (!isFinalStatus(game.status.codedGameState)) continue;
			const gameType = factsGameType(game.gamePk, listed);
			await store.replaceGameFacts({
				gamePk: game.gamePk,
				season: Number(game.officialDate.slice(0, 4)),
				officialDate: game.officialDate,
				gameType,
				homeTeamId: game.teams.home.id,
				awayTeamId: game.teams.away.id,
				statusCode: game.status.codedGameState,
				version: game.version,
				extractorVersion: PLAYER_FACTS_EXTRACTOR_VERSION,
				at,
				facts: gameType === "R" ? playerGameFacts(game) : [],
				rest: gameType === null,
			});
			if (gameType === "R") extracted++;
		}
	}
	await store.finishPass(PLAYER_FACTS_EXTRACTOR_VERSION, at);
	return extracted;
}
