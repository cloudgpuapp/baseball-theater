/**
 * `pnpm db:seed` on PGlite (S51 AC 2): the committed fixture days land in Postgres, and seeding
 * a second time leaves every table's row count where it was.
 */
import {
	isFinalStatus, PLAYER_FACTS_EXTRACTOR_VERSION, playerGameFacts,
} from "@bt/domain";
import { sql } from "drizzle-orm";
import {
	describe, expect, it,
} from "vitest";
import {
	FIXTURES_ROOT, FixtureMlbStatsClient, nodeFixtureFiles,
} from "../adapters/fixtures/mlb.js";
import { migratedPglite } from "../adapters/postgres/migrate.js";
import type { PostgresDb } from "../adapters/postgres/repos.js";
import {
	PostgresGameProjectionRepository, PostgresGameStateRepository, PostgresGameRepository, PostgresPitchTypeResultsRepository, PostgresPlayerFactsRepository,
	PostgresScheduleRepository,
} from "../adapters/postgres/repos.js";
import { readGamePitchTypes } from "./pitch-type-results.js";
import { factsBatchDue } from "./player-facts.js";
import { seedFromFixtures } from "./seed.js";

const TABLES = ["schedule_days", "games", "game_projections"] as const;

async function counts(db: PostgresDb): Promise<Record<string, number>>
{
	const entries = await Promise.all(TABLES.map(async (table) =>
	{
		const result = await db.execute(sql.raw(`SELECT count(*)::int AS n FROM ${table}`));
		return [table, (result as unknown as { rows: { n: number }[] }).rows[0]!.n] as const;
	}));
	return Object.fromEntries(entries);
}

describe("seedFromFixtures (S51)", () =>
{
	it("seeds every fixture day, and seeding twice leaves the row counts unchanged", async () =>
	{
		const { db } = await migratedPglite();
		const deps = {
			mlb: new FixtureMlbStatsClient(),
			schedules: new PostgresScheduleRepository(db),
			games: new PostgresGameRepository(db),
			projections: new PostgresGameProjectionRepository(db),
			gameStates: new PostgresGameStateRepository(db),
		};
		const files = nodeFixtureFiles(FIXTURES_ROOT);

		const days = await seedFromFixtures(deps, files);
		expect(days).toContain("2024-07-04");
		expect(days).toContain("2026-09-05");
		const first = await counts(db);
		expect(first.schedule_days).toBe(days.length);
		expect(first.games).toBeGreaterThan(0);

		await seedFromFixtures(deps, files);
		expect(await counts(db)).toEqual(first);
	});

	it("S233 AC 9: extracts every seeded final game's player facts and records a finished pass, so the batch gate opens", async () =>
	{
		const { db } = await migratedPglite();
		const playerFacts = new PostgresPlayerFactsRepository(db);
		const games = new PostgresGameRepository(db);
		const deps = {
			mlb: new FixtureMlbStatsClient(),
			schedules: new PostgresScheduleRepository(db),
			games,
			projections: new PostgresGameProjectionRepository(db),
			gameStates: new PostgresGameStateRepository(db),
			playerFacts,
		};
		const days = await seedFromFixtures(deps, nodeFixtureFiles(FIXTURES_ROOT));
		const stored = (await Promise.all(days.map((day) => games.listByDate(day)))).flat();
		const finals = stored.filter((game) => isFinalStatus(game.status.codedGameState));
		expect(finals.length).toBeGreaterThan(0);
		for (const game of finals)
		{
			const record = await playerFacts.gameRecord(game.gamePk);
			expect(record, String(game.gamePk)).toMatchObject({
				extractedVersion: game.version,
				extractorVersion: PLAYER_FACTS_EXTRACTOR_VERSION,
			});
			if (record?.gameType === "R") expect(await playerFacts.factsOf(game.gamePk)).toHaveLength(playerGameFacts(game).length);
		}
		expect(finals.some((game) => game.gamePk === 823823)).toBe(true);
		expect((await playerFacts.factsOf(823823)).length).toBeGreaterThan(0);
		expect(await playerFacts.sweep()).toMatchObject({
			passExtractorVersion: PLAYER_FACTS_EXTRACTOR_VERSION,
			passesFinished: 1,
			restUntil: null,
		});
		const season = (await playerFacts.gameRecord(823823))!.season;
		expect((await factsBatchDue(playerFacts, season, null, new Date())).due).toBe(true);
	});

	it("S230 AC 7: runs the daily pass after the facts, taking the seeded games' season as the current one, so local dev has before-game rows", async () =>
	{
		const { db } = await migratedPglite();
		const games = new PostgresGameRepository(db);
		const pitchTypes = new PostgresPitchTypeResultsRepository(db);
		const playerFacts = new PostgresPlayerFactsRepository(db);
		const deps = {
			mlb: new FixtureMlbStatsClient(),
			schedules: new PostgresScheduleRepository(db),
			games,
			projections: new PostgresGameProjectionRepository(db),
			gameStates: new PostgresGameStateRepository(db),
			playerFacts,
			pitchTypes,
		};
		const days = await seedFromFixtures(deps, nodeFixtureFiles(FIXTURES_ROOT));
		const season = Number([...days].sort().at(-1)!.slice(0, 4));
		expect(await pitchTypes.state(season, "current")).toMatchObject({
			season,
			kind: "current",
		});
		expect((await playerFacts.pitchTypeFactsOf(823823)).length).toBeGreaterThan(0);
		const row = await pitchTypes.gameTotals(823823);
		expect(row).toMatchObject({
			season: 2026,
			officialDate: "2026-09-05",
		});
		const answer = await readGamePitchTypes(pitchTypes, 823823, new Date());
		expect(answer?.body.kind).toBe("before-game");
		expect(answer?.body.players.length).toBeGreaterThan(20);
		// Seeding again compares and sets the state row, as the cron does, and keeps the rows.
		await seedFromFixtures(deps, nodeFixtureFiles(FIXTURES_ROOT));
		expect(await pitchTypes.gameTotals(823823)).not.toBeNull();
	});
});
