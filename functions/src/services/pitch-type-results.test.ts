/**
 * S230: BT's results by pitch type. Fixture game 823823 counted by hand (AC 1); the extractor version's raise (AC 2); the
 * per-game totals' statements against hand-worked rows (AC 3) and the cron step on a fake clock through the real gate
 * (AC 4), on the in-memory double and on PGlite with the committed migration (the same cases); the races; and the counted
 * cost against the estimate (AC 5).
 *
 * PGlite has one connection, so the statements of two "racing" runs execute one after the other there: the races below
 * prove the compare-and-set, the first run's `ON CONFLICT DO NOTHING` and the watermark guard only sequentially. Under
 * real concurrency they rest on READ COMMITTED's rule (S233's database review): an `UPDATE` or `ON CONFLICT` that meets
 * a row another transaction is changing waits for its lock, then re-evaluates its `WHERE` on the committed row, so the
 * loser writes nothing.
 */
import type {
	GameSnapshot, PitchTypeCounts, PlayerFactsRole, PlayerGameFacts, PlayerGamePitchTypeFacts,
} from "@bt/domain";
import {
	addDays, emptyPitchTypeCounts, PITCH_TYPE_COUNT_FIELDS, PITCH_TYPE_NONE, PLAYER_FACTS_EXTRACTOR_VERSION, playerGameFacts, playerGamePitchTypeFacts,
} from "@bt/domain";
import type {
	PitchTypeResultsRepository, PitchTypeWrite, PitchTypeWriteResult, PlayerFactsRepository,
} from "@bt/ports";
import { sql } from "drizzle-orm";
import {
	beforeAll, describe, expect, it,
} from "vitest";
import { FixtureMlbStatsClient } from "../adapters/fixtures/mlb.js";
import type { InMemoryGameStateRepository, InMemoryScheduleRepository } from "../adapters/memory/repos.js";
import {
	InMemoryGameRepository, InMemoryPitchTypeResultsRepository, InMemoryPlayerFactsRepository, memoryScheduleStores,
} from "../adapters/memory/repos.js";
import { migratedPglite } from "../adapters/postgres/migrate.js";
import type { PostgresDb } from "../adapters/postgres/repos.js";
import {
	pitchTypeCheckStatement, pitchTypeWriteStatement, PostgresGameRepository, PostgresGameStateRepository, PostgresPitchTypeResultsRepository, PostgresPlayerFactsRepository,
	PostgresScheduleRepository,
} from "../adapters/postgres/repos.js";
import type {
	GameRepository, GameStateRepository, ScheduleRepository,
} from "@bt/ports";
import { factsRow, storeFactsGame } from "../adapters/repository-contract.js";
import { contractGame } from "../adapters/storage-contract.js";
import {
	extractDuePlayerFacts, PLAYER_FACTS_CLAIM_LEASE_MS, playerFactsDueQuery,
} from "./player-facts.js";
import {
	PITCH_TYPE_CHECK_MAX_ROWS_READ, PITCH_TYPE_EXTRACTED_ROW_MAX_ENTRIES, PITCH_TYPE_IDLE_STATEMENTS, PITCH_TYPE_PASS_MAX_ROWS_READ, PITCH_TYPE_UNEXTRACTED_ROW_MAX_ENTRIES,
	readGamePitchTypes, runPitchTypeResults,
} from "./pitch-type-results.js";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** The stores S230 composes: the facts, the results by pitch type, and the games, state rows and days they read. */
export type PitchTypeStores = {
	playerFacts: PlayerFactsRepository;
	pitchTypes: PitchTypeResultsRepository;
	games: GameRepository;
	gameStates: GameStateRepository;
	schedules: ScheduleRepository;
};

function memoryStores(): PitchTypeStores
{
	const { schedules, gameStates } = memoryScheduleStores();
	const games = new InMemoryGameRepository(gameStates);
	const playerFacts = new InMemoryPlayerFactsRepository(games, gameStates, schedules);
	return {
		playerFacts,
		pitchTypes: new InMemoryPitchTypeResultsRepository(playerFacts, gameStates as InMemoryGameStateRepository, schedules as InMemoryScheduleRepository),
		games,
		gameStates,
		schedules,
	};
}

let pg: PostgresDb;
const TABLES = "games, game_states, schedule_days, player_game_facts, player_facts_games, player_facts_sweep, player_game_pitch_type_facts, game_pitch_type_totals, "
	+ "player_pitch_type_results, player_pitch_type_aggregations";

async function postgresStores(): Promise<PitchTypeStores>
{
	await pg.execute(sql.raw(`TRUNCATE ${TABLES}`));
	return {
		playerFacts: new PostgresPlayerFactsRepository(pg),
		pitchTypes: new PostgresPitchTypeResultsRepository(pg),
		games: new PostgresGameRepository(pg),
		gameStates: new PostgresGameStateRepository(pg),
		schedules: new PostgresScheduleRepository(pg),
	};
}

beforeAll(async () =>
{
	pg = (await migratedPglite()).db;
});

const ADAPTERS: [string, () => Promise<PitchTypeStores>][] = [["memory", async () => memoryStores()], ["postgres", postgresStores]];

/** 16:00 UTC on `date`: noon in New York, so `mlbToday` is `date`. */
function noon(date: string): number
{
	return Date.parse(`${date}T16:00:00.000Z`);
}

/** An instant as the stores keep it. */
function iso(at: number): string
{
	return new Date(at).toISOString();
}

/** One pitch-type entry of a hand-worked game: a player, his team, role, type and counts (pitches and any others). */
type Seen = {
	player: number;
	team: number;
	type: string;
	pitches: number;
	role?: PlayerFactsRole;
	counts?: Partial<PitchTypeCounts>;
};

/** A listed game: its id, teams and type (`R` unless said). */
type Listing = {
	gamePk: number;
	home: number;
	away: number;
	gameType?: string;
};

/**
 * A world of stores with the helpers the hand-worked cases use: list games on a day, write a game's state row on a
 * date, extract a game's facts (its S233 row per player and role, and its pitch-type rows) at an instant, and run the
 * daily pass or the today step directly, reading the state row as the check would.
 */
function world(stores: PitchTypeStores)
{
	const versions = new Map<number, number>();
	const stateVersions = new Map<number, number>();
	const days = new Map<string, Listing[]>();
	return {
		...stores,
		/** Lists `games` on `date` (replacing its listing), as a stored schedule day. */
		async list(date: string, games: Listing[]): Promise<void>
		{
			days.set(date, games);
			const version = (await stores.schedules.getByDate(date))?.version ?? 0;
			await stores.schedules.upsert({
				date,
				fetchedAt: "2026-01-01T00:00:00.000Z",
				windowMode: "cache",
				version: version + 1,
				lastChangedAt: "2026-01-01T00:00:00.000Z",
				games: games.map((game) => ({
					gamePk: game.gamePk,
					gameDate: `${date}T23:05:00Z`,
					officialDate: date,
					gameType: game.gameType ?? "R",
					teams: {
						home: {
							id: game.home,
							abbreviation: "HOM",
							name: "Home",
							teamName: "Home",
						},
						away: {
							id: game.away,
							abbreviation: "AWY",
							name: "Away",
							teamName: "Away",
						},
					},
					venue: null,
				})),
			} as never);
		},
		/** Writes `gamePk`'s state row on `date` (a newer version each time, so a move is taken). */
		async state(gamePk: number, date: string, code = "F"): Promise<void>
		{
			const version = (stateVersions.get(gamePk) ?? 0) + 1;
			stateVersions.set(gamePk, version);
			await stores.gameStates.write([{
				gamePk,
				source: "schedule",
				feedTime: null,
				officialDate: date,
				startTime: `${date}T23:05:00.000Z`,
				state: {
					status: {
						abstractGameState: code === "F" ? "Final" : "Live",
						codedGameState: code,
						detailedState: code === "F" ? "Final" : "In Progress",
					},
					linescore: null,
					live: null,
					version,
					lastChangedAt: `${date}T23:00:00.000Z`,
				},
			}]);
		},
		/** Lists and states a game on `date` in one go. */
		async game(date: string, listing: Listing): Promise<void>
		{
			await this.list(date, [...(days.get(date) ?? []).filter((game) => game.gamePk !== listing.gamePk), listing]);
			await this.state(listing.gamePk, date);
		},
		/** Extracts `gamePk` with its facts filed under `date`, at `at`: a facts row per player and role, a pitch-type row per entry. */
		async extract(gamePk: number, date: string, seen: Seen[], at: number): Promise<boolean>
		{
			const version = (versions.get(gamePk) ?? 0) + 1;
			versions.set(gamePk, version);
			const facts = new Map<string, PlayerGameFacts>();
			for (const entry of seen)
			{
				const role = entry.role ?? "batter";
				const key = `${entry.player}:${role}`;
				const row = facts.get(key) ?? {
					...factsRow(entry.player, 0, role),
					teamId: entry.team,
				};
				row.pitches += entry.pitches;
				facts.set(key, row);
			}
			return stores.playerFacts.replaceGameFacts({
				gamePk,
				season: Number(date.slice(0, 4)),
				officialDate: date,
				gameType: "R",
				homeTeamId: null,
				awayTeamId: null,
				statusCode: "F",
				version,
				extractorVersion: PLAYER_FACTS_EXTRACTOR_VERSION,
				at: iso(at),
				facts: [...facts.values()],
				pitchTypeFacts: seen.map((entry) => ({
					playerId: entry.player,
					role: entry.role ?? "batter",
					pitchType: entry.type,
					...emptyPitchTypeCounts(),
					...entry.counts,
					pitches: entry.pitches,
				})),
				rest: false,
			});
		},
		/** The daily pass (or the today step) for `season` as of `today`, at `at`, its watermark `at`, the state row read now. */
		async write(kind: "daily" | "today", today: string, at: number, extra: Partial<PitchTypeWrite> = {}): Promise<PitchTypeWriteResult>
		{
			const season = extra.season ?? Number(today.slice(0, 4));
			return stores.pitchTypes.write({
				kind,
				season,
				year: Number(today.slice(0, 4)),
				today,
				at: iso(at),
				watermark: iso(at),
				leaseAfter: iso(at - PLAYER_FACTS_CLAIM_LEASE_MS),
				read: await stores.pitchTypes.state(season, "current"),
				earlier: null,
				...extra,
			});
		},
		/** A game's row as player → `role:type` → pitches (only players listed; an empty object for a player with no entries). */
		async pitchesOf(gamePk: number): Promise<Record<number, Record<string, number>> | null>
		{
			const row = await stores.pitchTypes.gameTotals(gamePk);
			if (!row) return null;
			return Object.fromEntries(row.players.map((player) => [player.playerId,
				Object.fromEntries(player.entries.map((entry) => [`${entry.role}:${entry.pitchType}`, entry.pitches]))]));
		},
	};
}

describe.each(ADAPTERS)("the per-game totals on %s (S230 AC 3)", (_label, open) =>
{
	it("S230 AC 3: a running total: facts on 04-01 of 10 and on 04-03 of 5 give a game on 04-05 15, never its own", async () =>
	{
		const w = world(await open());
		await w.game("2026-04-01", {
			gamePk: 1,
			home: 147,
			away: 111,
		});
		await w.game("2026-04-03", {
			gamePk: 2,
			home: 147,
			away: 111,
		});
		await w.game("2026-04-05", {
			gamePk: 3,
			home: 147,
			away: 111,
		});
		await w.extract(1, "2026-04-01", [{
			player: 7,
			team: 147,
			type: "FF",
			pitches: 10,
		}], noon("2026-04-01"));
		await w.extract(2, "2026-04-03", [{
			player: 7,
			team: 147,
			type: "FF",
			pitches: 5,
		}], noon("2026-04-03"));
		await w.extract(3, "2026-04-05", [{
			player: 7,
			team: 147,
			type: "FF",
			pitches: 99,
		}], noon("2026-04-05"));
		const result = await w.write("daily", "2026-04-05", noon("2026-04-05") + HOUR);
		expect(result).toMatchObject({
			written: true,
			from: "2026-01-01",
			rows: 3,
		});
		expect(await w.pitchesOf(1)).toEqual({
			7: {},
		});
		expect(await w.pitchesOf(2)).toEqual({
			7: {
				"batter:FF": 10,
			},
		});
		expect(await w.pitchesOf(3)).toEqual({
			7: {
				"batter:FF": 15,
			},
		});
		expect(await w.pitchTypes.gameTotals(3)).toMatchObject({
			season: 2026,
			officialDate: "2026-04-05",
			watermark: iso(noon("2026-04-05") + HOUR),
			computedAt: iso(noon("2026-04-05") + HOUR),
		});
	});

	it("S230 AC 3: every count is summed, per role and pitch type", async () =>
	{
		const w = world(await open());
		await w.game("2026-04-01", {
			gamePk: 1,
			home: 147,
			away: 111,
		});
		await w.game("2026-04-02", {
			gamePk: 2,
			home: 147,
			away: 111,
		});
		const counts = Object.fromEntries(PITCH_TYPE_COUNT_FIELDS.map((field, i) => [field, i + 1])) as PitchTypeCounts;
		await w.extract(1, "2026-04-01", [{
			player: 7,
			team: 147,
			type: "SL",
			pitches: counts.pitches,
			counts,
		}, {
			player: 7,
			team: 147,
			type: PITCH_TYPE_NONE,
			pitches: 0,
			counts: {
				plateAppearances: 1,
				walks: 1,
			},
		}, {
			player: 7,
			team: 147,
			type: "SL",
			role: "pitcher",
			pitches: 4,
		}], noon("2026-04-01"));
		await w.extract(2, "2026-04-02", [{
			player: 7,
			team: 147,
			type: "FF",
			pitches: 1,
		}], noon("2026-04-02"));
		await w.write("daily", "2026-04-02", noon("2026-04-02") + HOUR);
		const row = await w.pitchTypes.gameTotals(2);
		expect(row?.players).toEqual([{
			playerId: 7,
			entries: [{
				role: "batter",
				pitchType: "SL",
				...counts,
			}, {
				role: "batter",
				pitchType: PITCH_TYPE_NONE,
				...emptyPitchTypeCounts(),
				plateAppearances: 1,
				walks: 1,
			}, {
				role: "pitcher",
				pitchType: "SL",
				...emptyPitchTypeCounts(),
				pitches: 4,
			}],
		}]);
	});

	it("S230 AC 3: a doubleheader's second game doesn't count the first", async () =>
	{
		const w = world(await open());
		await w.game("2026-04-01", {
			gamePk: 1,
			home: 147,
			away: 111,
		});
		await w.game("2026-04-05", {
			gamePk: 2,
			home: 147,
			away: 111,
		});
		await w.game("2026-04-05", {
			gamePk: 3,
			home: 147,
			away: 111,
		});
		await w.extract(1, "2026-04-01", [{
			player: 7,
			team: 147,
			type: "CU",
			pitches: 3,
		}], noon("2026-04-01"));
		await w.extract(2, "2026-04-05", [{
			player: 7,
			team: 147,
			type: "CU",
			pitches: 4,
		}], noon("2026-04-05"));
		await w.extract(3, "2026-04-05", [{
			player: 7,
			team: 147,
			type: "CU",
			pitches: 6,
		}], noon("2026-04-05") + MINUTE);
		await w.write("daily", "2026-04-05", noon("2026-04-05") + HOUR);
		expect(await w.pitchesOf(2)).toEqual({
			7: {
				"batter:CU": 3,
			},
		});
		expect(await w.pitchesOf(3)).toEqual({
			7: {
				"batter:CU": 3,
			},
		});
	});

	it("S230 AC 3: a player changing team is absent from his new team's first game until it is extracted, then present", async () =>
	{
		const w = world(await open());
		await w.game("2026-04-01", {
			gamePk: 1,
			home: 147,
			away: 111,
		});
		await w.game("2026-04-03", {
			gamePk: 2,
			home: 200,
			away: 300,
		});
		await w.extract(1, "2026-04-01", [{
			player: 7,
			team: 147,
			type: "SI",
			pitches: 8,
		}, {
			player: 8,
			team: 111,
			type: "SI",
			pitches: 2,
		}], noon("2026-04-01"));
		// Player 9 last played for 200, so he is counted with it before game 2 is extracted.
		await w.game("2026-03-30", {
			gamePk: 0,
			home: 200,
			away: 300,
		});
		await w.extract(0, "2026-03-30", [{
			player: 9,
			team: 200,
			type: "SI",
			pitches: 1,
		}], noon("2026-03-30"));
		await w.write("daily", "2026-04-03", noon("2026-04-03"));
		expect(await w.pitchesOf(2)).toEqual({
			9: {
				"batter:SI": 1,
			},
		});
		// Traded to 200, he plays game 2 for it; once it is extracted its row is rewritten from its own players.
		await w.extract(2, "2026-04-03", [{
			player: 7,
			team: 200,
			type: "SI",
			pitches: 5,
		}, {
			player: 9,
			team: 200,
			type: "SI",
			pitches: 1,
		}], noon("2026-04-03") + 4 * HOUR);
		const result = await w.write("daily", "2026-04-04", noon("2026-04-04"));
		expect(result.from).toBe("2026-04-03");
		expect(await w.pitchesOf(2)).toEqual({
			7: {
				"batter:SI": 8,
			},
			9: {
				"batter:SI": 1,
			},
		});
	});

	it("S230 AC 3: a player's first game of the season holds him with empty totals", async () =>
	{
		const w = world(await open());
		await w.game("2026-03-26", {
			gamePk: 1,
			home: 147,
			away: 111,
		});
		await w.extract(1, "2026-03-26", [{
			player: 7,
			team: 147,
			type: "FF",
			pitches: 20,
		}, {
			player: 8,
			team: 111,
			type: "FF",
			pitches: 20,
			role: "pitcher",
		}], noon("2026-03-26"));
		await w.write("daily", "2026-03-26", noon("2026-03-26") + HOUR);
		expect((await w.pitchTypes.gameTotals(1))?.players).toEqual([{
			playerId: 7,
			entries: [],
		}, {
			playerId: 8,
			entries: [],
		}]);
	});

	it("S230 AC 3: a game listed on two days has one row, on its state row's date", async () =>
	{
		const w = world(await open());
		await w.list("2026-04-02", [{
			gamePk: 5,
			home: 147,
			away: 111,
		}]);
		await w.game("2026-04-04", {
			gamePk: 5,
			home: 147,
			away: 111,
		});
		await w.game("2026-04-01", {
			gamePk: 1,
			home: 147,
			away: 111,
		});
		await w.extract(1, "2026-04-01", [{
			player: 7,
			team: 147,
			type: "FF",
			pitches: 2,
		}], noon("2026-04-01"));
		const result = await w.write("daily", "2026-04-04", noon("2026-04-04"));
		expect(result.rows).toBe(2);
		expect((await w.pitchTypes.gameTotals(5))?.officialDate).toBe("2026-04-04");
	});

	it("S230 AC 3: a suspended and resumed game, its facts filed under a different date from its game_states date: one row on its resumed date; its facts count for games after the date they are filed under, never for its own row", async () =>
	{
		const w = world(await open());
		// Game 5 began on 04-02 (its facts are filed there) and was resumed on 04-04, its state row's date now.
		await w.list("2026-04-02", [{
			gamePk: 5,
			home: 147,
			away: 111,
		}]);
		await w.game("2026-04-04", {
			gamePk: 5,
			home: 147,
			away: 111,
		});
		await w.game("2026-04-03", {
			gamePk: 6,
			home: 147,
			away: 111,
		});
		await w.extract(5, "2026-04-02", [{
			player: 7,
			team: 147,
			type: "CH",
			pitches: 6,
		}], noon("2026-04-04"));
		await w.extract(6, "2026-04-03", [{
			player: 7,
			team: 147,
			type: "CH",
			pitches: 2,
		}], noon("2026-04-03"));
		await w.write("daily", "2026-04-04", noon("2026-04-04") + HOUR);
		expect(await w.pitchesOf(6)).toEqual({
			7: {
				"batter:CH": 6,
			},
		});
		expect(await w.pitchesOf(5)).toEqual({
			7: {
				"batter:CH": 2,
			},
		});
		expect((await w.pitchTypes.gameTotals(5))?.officialDate).toBe("2026-04-04");
	});

	it("S230 AC 3: a game postponed from 07-01 to 07-11: the check fires on 07-01 and the today step takes its row away; on 07-11 the check fires and its row is written there", async () =>
	{
		const w = world(await open());
		await w.game("2026-06-30", {
			gamePk: 1,
			home: 147,
			away: 111,
		});
		await w.extract(1, "2026-06-30", [{
			player: 7,
			team: 147,
			type: "FF",
			pitches: 3,
		}], noon("2026-06-30"));
		await w.list("2026-07-01", [{
			gamePk: 2,
			home: 147,
			away: 111,
		}]);
		await w.state(2, "2026-07-01", "S");
		await w.write("daily", "2026-07-01", noon("2026-07-01"));
		expect((await w.pitchTypes.gameTotals(2))?.officialDate).toBe("2026-07-01");
		const check = async (today: string) => (await w.pitchTypes.check({
			today,
			year: 2026,
			leaseAfter: iso(noon(today) - PLAYER_FACTS_CLAIM_LEASE_MS),
		})).todayDue;
		expect(await check("2026-07-01")).toBe(false);
		// Postponed: the 07-01 listing drops it, its state row moves to 07-11 and 07-11 lists it.
		await w.list("2026-07-01", []);
		await w.state(2, "2026-07-11", "S");
		await w.list("2026-07-11", [{
			gamePk: 2,
			home: 147,
			away: 111,
		}]);
		expect(await check("2026-07-01")).toBe(true);
		expect(await w.write("today", "2026-07-01", noon("2026-07-01") + HOUR)).toMatchObject({
			written: true,
			rows: 0,
			moved: 1,
		});
		expect(await w.pitchTypes.gameTotals(2)).toBeNull();
		expect(await check("2026-07-01")).toBe(false);
		expect(await check("2026-07-11")).toBe(true);
		expect(await w.write("today", "2026-07-11", noon("2026-07-11"))).toMatchObject({
			rows: 1,
			moved: 0,
		});
		expect(await w.pitchTypes.gameTotals(2)).toMatchObject({
			officialDate: "2026-07-11",
			players: [{
				playerId: 7,
				entries: [expect.objectContaining({
					pitchType: "FF",
					pitches: 3,
				})],
			}],
		});
		expect(await check("2026-07-11")).toBe(false);
	});

	it("S230 AC 3: a game whose row is on another date is rewritten for today; one moved past today loses its row", async () =>
	{
		const w = world(await open());
		await w.game("2026-07-01", {
			gamePk: 1,
			home: 147,
			away: 111,
		});
		await w.game("2026-07-01", {
			gamePk: 2,
			home: 147,
			away: 111,
		});
		await w.extract(1, "2026-07-01", [{
			player: 7,
			team: 147,
			type: "FF",
			pitches: 3,
		}], noon("2026-07-01") - 2 * HOUR);
		await w.write("daily", "2026-07-01", noon("2026-07-01"));
		expect((await w.pitchTypes.gameTotals(2))?.officialDate).toBe("2026-07-01");
		// Game 2 moves to 07-20, past today.
		await w.list("2026-07-01", [{
			gamePk: 1,
			home: 147,
			away: 111,
		}]);
		await w.state(2, "2026-07-20");
		const result = await w.write("today", "2026-07-01", noon("2026-07-01") + HOUR);
		expect(result).toMatchObject({
			rows: 1,
			moved: 1,
		});
		expect(await w.pitchTypes.gameTotals(2)).toBeNull();
		expect(await w.pitchTypes.gameTotals(1)).not.toBeNull();
	});

	it("S230 AC 3: a game listed with no state row has no row; a game that isn't regular season has none", async () =>
	{
		const w = world(await open());
		await w.list("2026-04-01", [{
			gamePk: 1,
			home: 147,
			away: 111,
		}, {
			gamePk: 2,
			home: 147,
			away: 111,
			gameType: "S",
		}]);
		await w.state(2, "2026-04-01");
		await w.game("2026-03-31", {
			gamePk: 3,
			home: 147,
			away: 111,
		});
		await w.extract(3, "2026-03-31", [{
			player: 7,
			team: 147,
			type: "FF",
			pitches: 1,
		}], noon("2026-03-31"));
		expect((await w.write("daily", "2026-04-01", noon("2026-04-01"))).rows).toBe(1);
		expect(await w.pitchTypes.gameTotals(1)).toBeNull();
		expect(await w.pitchTypes.gameTotals(2)).toBeNull();
	});

	it("S230 AC 3: an old date re-extracted: only the rows dated from it on are rewritten (counted)", async () =>
	{
		const w = world(await open());
		const dates = ["2026-05-01", "2026-05-02", "2026-05-03", "2026-05-04", "2026-05-05"];
		for (const [i, date] of dates.entries())
		{
			await w.game(date, {
				gamePk: 10 + i,
				home: 147,
				away: 111,
			});
			await w.extract(10 + i, date, [{
				player: 7,
				team: 147,
				type: "FF",
				pitches: 1,
			}], noon(date));
		}
		const first = noon("2026-05-05") + HOUR;
		await w.write("daily", "2026-05-05", first);
		// 05-03's game re-extracted with 4 pitches: the rows of 05-03, 05-04 and 05-05 are rewritten, the others kept.
		await w.extract(12, "2026-05-03", [{
			player: 7,
			team: 147,
			type: "FF",
			pitches: 4,
		}], first + HOUR);
		const second = first + 2 * HOUR;
		const result = await w.write("daily", "2026-05-05", second);
		expect(result).toMatchObject({
			from: "2026-05-03",
			rows: 3,
		});
		for (const gamePk of [10, 11]) expect((await w.pitchTypes.gameTotals(gamePk))?.computedAt).toBe(iso(first));
		for (const gamePk of [12, 13, 14]) expect((await w.pitchTypes.gameTotals(gamePk))?.computedAt).toBe(iso(second));
		expect(await w.pitchesOf(14)).toEqual({
			7: {
				"batter:FF": 1 + 1 + 4 + 1,
			},
		});
	});

	it("S230 AC 3: yesterday's late game extracted after today's rows: the check fires and the today step rewrites them", async () =>
	{
		const w = world(await open());
		await w.game("2026-05-01", {
			gamePk: 1,
			home: 147,
			away: 111,
		});
		await w.extract(1, "2026-05-01", [{
			player: 7,
			team: 147,
			type: "FF",
			pitches: 2,
		}], noon("2026-05-01"));
		await w.list("2026-05-02", [{
			gamePk: 2,
			home: 147,
			away: 111,
		}]);
		await w.state(2, "2026-05-02", "I");
		await w.game("2026-05-03", {
			gamePk: 3,
			home: 147,
			away: 111,
		});
		await w.state(3, "2026-05-03", "S");
		// 00:30 in New York on 05-03: the pass writes today's row while 05-02's game is still unextracted.
		const early = Date.parse("2026-05-03T04:30:00.000Z");
		await w.write("daily", "2026-05-03", early);
		expect(await w.pitchesOf(3)).toEqual({
			7: {
				"batter:FF": 2,
			},
		});
		const check = async () => (await w.pitchTypes.check({
			today: "2026-05-03",
			year: 2026,
			leaseAfter: iso(early),
		})).todayDue;
		expect(await check()).toBe(false);
		await w.extract(2, "2026-05-02", [{
			player: 7,
			team: 147,
			type: "FF",
			pitches: 5,
		}], early + 30 * MINUTE);
		expect(await check()).toBe(true);
		expect((await w.write("today", "2026-05-03", early + HOUR)).rows).toBe(1);
		expect(await w.pitchesOf(3)).toEqual({
			7: {
				"batter:FF": 7,
			},
		});
		expect(await check()).toBe(false);
		// Extracting today's own game never fires it.
		await w.extract(3, "2026-05-03", [{
			player: 7,
			team: 147,
			type: "FF",
			pitches: 1,
		}], early + 2 * HOUR);
		expect(await check()).toBe(false);
	});

	it("S230 AC 3: a generated season extracted in shuffled order, with a daily pass between, equals a from-scratch computation in every row", async () =>
	{
		const w = world(await open());
		// A seeded shuffle, so a failure reproduces.
		let seed = 230;
		const random = () =>
		{
			seed = (seed * 1103515245 + 12345) % 2147483648;
			return seed / 2147483648;
		};
		const types = ["FF", "SL", "CH", PITCH_TYPE_NONE];
		const games: { gamePk: number;
			date: string;
			seen: Seen[]; }[] = [];
		for (let d = 0; d < 12; d++)
		{
			const date = addDays("2026-04-01", d);
			for (const [g, [home, away]] of [[147, 111], [200, 300]].entries())
			{
				const gamePk = 100 + d * 2 + g;
				await w.game(date, {
					gamePk,
					home: home!,
					away: away!,
				});
				const seen: Seen[] = [];
				for (const team of [home!, away!])
				{
					for (let p = 0; p < 3; p++)
					{
						const player = team * 10 + p;
						for (const type of types) if (random() < 0.7) seen.push({
							player,
							team,
							type,
							pitches: 1 + Math.floor(random() * 5),
							role: p === 0 ? "pitcher" : "batter",
						});
					}
				}
				games.push({
					gamePk,
					date,
					seen,
				});
			}
		}
		const order = [...games].sort(() => random() - 0.5);
		const today = addDays("2026-04-01", 11);
		let at = noon(today) - DAY;
		for (const game of order.slice(0, 12)) await w.extract(game.gamePk, game.date, game.seen, at += MINUTE);
		await w.write("daily", today, at += MINUTE);
		for (const game of order.slice(12)) await w.extract(game.gamePk, game.date, game.seen, at += MINUTE);
		await w.write("daily", today, at += DAY);
		for (const game of games)
		{
			const expected: Record<number, Record<string, number>> = {};
			for (const player of new Set(game.seen.map((entry) => entry.player)))
			{
				expected[player] = {};
				for (const other of games)
				{
					if (other.date >= game.date) continue;
					for (const entry of other.seen.filter((seen) => seen.player === player))
					{
						const key = `${entry.role ?? "batter"}:${entry.type}`;
						expected[player]![key] = (expected[player]![key] ?? 0) + entry.pitches;
					}
				}
			}
			expect(await w.pitchesOf(game.gamePk), `game ${game.gamePk} on ${game.date}`).toEqual(expected);
		}
	});
});

describe("playerGamePitchTypeFacts on fixture game 823823 (S230 AC 1)", () =>
{
	let game: GameSnapshot;
	let rows: PlayerGamePitchTypeFacts[];

	beforeAll(async () =>
	{
		game = {
			...(await new FixtureMlbStatsClient().fetchGame(823823)).game,
			version: 1,
			lastChangedAt: "2025-09-06T03:00:00.000Z",
		};
		rows = playerGamePitchTypeFacts(game);
	});

	/** A player's rows in a role as `type` → counts, every count written out (zeros left out). */
	function counted(playerId: number, role: PlayerFactsRole): Record<string, Partial<PitchTypeCounts>>
	{
		return Object.fromEntries(rows.filter((row) => row.playerId === playerId && row.role === role).map((row) => [row.pitchType,
			Object.fromEntries(PITCH_TYPE_COUNT_FIELDS.filter((field) => row[field] !== 0).map((field) => [field, row[field]]))]));
	}

	/**
	 * Hand-counted from `fixtures/plays-823823.json` (the fixture client's plays for 823823). Michael Busch's at-bat 2
	 * (CH, SL, CH, CU to 2–2, then "Automatic Strike - Batter Timeout Violation") is a strikeout no pitch decided, so it is
	 * credited to PITCH_TYPE_NONE and is no put-away for the curveball; Alex Bregman's at-bat 20 ends on a hit-by-pitch
	 * four-seamer from 1–2 to 2–2, a real two-strike pitch.
	 */
	it("S230 AC 1: Michael Busch (batter) — his at-bat 2's strikeout is credited to PITCH_TYPE_NONE", () =>
	{
		const busch = counted(683737, "batter");
		expect(busch[PITCH_TYPE_NONE]).toEqual({
			plateAppearances: 1,
			atBats: 1,
			strikeouts: 1,
		});
		// The curveball thrown at 2–1 is no two-strike pitch and no put-away.
		expect(busch.CU).not.toHaveProperty("putAways");
	});

	it("S230 AC 1: three players hand-counted, every count", () =>
	{
		for (const [playerId, role, expected] of HAND_COUNTED) expect(counted(playerId, role), `${playerId} ${role}`).toEqual(expected);
	});

	it("S230 AC 1: for every player and role the sums over pitch types equal playerGameFacts' totals", () =>
	{
		const facts = playerGameFacts(game);
		expect(facts.length).toBeGreaterThan(20);
		for (const row of facts)
		{
			const ofPlayer = rows.filter((candidate) => candidate.playerId === row.playerId && candidate.role === row.role);
			const sum = (field: keyof PitchTypeCounts) => ofPlayer.reduce((total, candidate) => total + candidate[field], 0);
			expect({
				pitches: sum("pitches"),
				swings: sum("swings"),
				whiffs: sum("whiffs"),
				plateAppearances: sum("plateAppearances"),
				strikeouts: sum("strikeouts"),
				walks: sum("walks"),
				battedBalls: sum("battedBalls"),
				hardHitBalls: sum("hardHitBalls"),
			}, `${row.playerId} ${row.role}`).toEqual({
				pitches: row.pitches,
				swings: row.swings,
				whiffs: row.whiffs,
				plateAppearances: row.plateAppearances,
				strikeouts: row.strikeouts,
				walks: row.walks,
				battedBalls: row.battedBalls,
				hardHitBalls: row.hardHitBalls,
			});
		}
	});

	/**
	 * The estimate (AC 5) said 156 rows; the measure is 158: the 156 player, role and pitch-type keys of the pitches
	 * thrown, plus at-bat 2's strikeout credited to PITCH_TYPE_NONE, a row for Busch and one for his pitcher.
	 */
	it("S230 AC 1: 158 rows (22 batters, 10 pitchers, 339 pitches): 156 pitch-type keys and at-bat 2's two PITCH_TYPE_NONE rows", () =>
	{
		expect(rows).toHaveLength(158);
		expect(rows.filter((row) => row.pitchType === PITCH_TYPE_NONE).map((row) => [row.playerId, row.role, row.pitches])).toEqual([[683737, "batter", 0], [687473, "pitcher", 0]]);
		expect(new Set(rows.filter((row) => row.role === "batter").map((row) => row.playerId)).size).toBe(22);
		expect(new Set(rows.filter((row) => row.role === "pitcher").map((row) => row.playerId)).size).toBe(10);
		expect(rows.filter((row) => row.role === "pitcher").reduce((sum, row) => sum + row.pitches, 0)).toBe(339);
	});
});

/** Every count of three players, hand-counted at-bat by at-bat from `fixtures/plays-823823.json` (zeros left out). */
const HAND_COUNTED: [number, PlayerFactsRole, Record<string, Partial<PitchTypeCounts>>][] = [
	// Michael Busch, batter. At-bat 2: CH C, SL B, CH B, CU C to 2–2, then an automatic strike (none). 19: CH C, CU X
	// (89.1). 38: CH B, FF C, FF F (1–2), CH B, FF F, CU F (2–2 each), CH D (103.2, a double). 53: SL E (62.5, a single).
	// 71: SI C, SL X (99.1).
	[683737, "batter", {
		CH: {
			pitches: 6,
			swings: 1,
			battedBalls: 1,
			hardHitBalls: 1,
			twoStrikePitches: 2,
			plateAppearances: 1,
			atBats: 1,
			hits: 1,
			totalBases: 2,
		},
		SL: {
			pitches: 3,
			swings: 2,
			battedBalls: 2,
			hardHitBalls: 1,
			plateAppearances: 2,
			atBats: 2,
			hits: 1,
			totalBases: 1,
		},
		CU: {
			pitches: 3,
			swings: 2,
			battedBalls: 1,
			twoStrikePitches: 1,
			plateAppearances: 1,
			atBats: 1,
		},
		FF: {
			pitches: 3,
			swings: 2,
			twoStrikePitches: 1,
		},
		SI: {
			pitches: 1,
		},
		[PITCH_TYPE_NONE]: {
			plateAppearances: 1,
			atBats: 1,
			strikeouts: 1,
		},
	}],
	// Alex Bregman, batter. 3: ST X (89.9, a double play). 20: FF B, FC F, ST F (1–2), FF F (1–2), FF H (2–2, hit by
	// pitch). 39: SI C, FF B, SI X (54.1). 54: SI B, FC C, FC F (1–2), FF T (1–3, a strikeout put away). 76: FF C, ST B,
	// SI B, SL B, SL C (3–2), FF F (3–2), FF B (4–2, a walk).
	[608324, "batter", {
		ST: {
			pitches: 3,
			swings: 2,
			battedBalls: 1,
			plateAppearances: 1,
			atBats: 1,
		},
		FF: {
			pitches: 8,
			swings: 3,
			whiffs: 1,
			twoStrikePitches: 5,
			putAways: 1,
			plateAppearances: 3,
			atBats: 1,
			strikeouts: 1,
			walks: 1,
		},
		FC: {
			pitches: 3,
			swings: 2,
		},
		SI: {
			pitches: 4,
			swings: 1,
			battedBalls: 1,
			plateAppearances: 1,
			atBats: 1,
		},
		SL: {
			pitches: 2,
		},
	}],
	// Ryan Rolison, pitcher. 68: SI B, SI C, SI B, SI X (77). 72: SL C, ST C (0–2), FF C (0–3, a strikeout put away).
	// 73: SL D (100.7, a double).
	[669020, "pitcher", {
		SI: {
			pitches: 4,
			swings: 1,
			battedBalls: 1,
			plateAppearances: 1,
			atBats: 1,
		},
		SL: {
			pitches: 2,
			swings: 1,
			battedBalls: 1,
			hardHitBalls: 1,
			plateAppearances: 1,
			atBats: 1,
			hits: 1,
			totalBases: 2,
		},
		ST: {
			pitches: 1,
		},
		FF: {
			pitches: 1,
			twoStrikePitches: 1,
			putAways: 1,
			plateAppearances: 1,
			atBats: 1,
			strikeouts: 1,
		},
	}],
];

/** `stores` with every repository call counted (one statement each), for the step's statement counts. */
function counted(stores: PitchTypeStores): PitchTypeStores & { statements: () => number;
	reset: () => void; }
{
	let statements = 0;
	const wrap = <T extends object>(target: T): T => new Proxy(target, {
		get(object, key, receiver)
		{
			const value = Reflect.get(object, key, receiver) as unknown;
			if (typeof value !== "function") return value;
			return (...args: unknown[]) =>
			{
				statements++;
				return (value as (...a: unknown[]) => unknown).apply(object, args);
			};
		},
	});
	return {
		...stores,
		playerFacts: wrap(stores.playerFacts),
		pitchTypes: wrap(stores.pitchTypes),
		statements: () => statements,
		reset: () =>
		{
			statements = 0;
		},
	};
}

/** One run of the step at `at` over `stores`, counting its statements. */
async function step(stores: ReturnType<typeof counted>, at: number): Promise<Awaited<ReturnType<typeof runPitchTypeResults>>>
{
	stores.reset();
	const result = await runPitchTypeResults({
		pitchTypes: stores.pitchTypes,
		playerFacts: stores.playerFacts,
		now: () => new Date(at),
	});
	expect(stores.statements()).toBe(result.statements);
	return result;
}

describe.each(ADAPTERS)("the pitch-type-results step on %s, on a fake clock through the real gate (S230 AC 4)", (_label, open) =>
{
	/** A world whose 2026 season has game 1 (07-09) extracted at `t` − 1 hour, game 2 listed for 07-10, and a finished sweep pass. */
	async function ready(t: number)
	{
		const stores = counted(await open());
		const w = world(stores);
		await w.game("2026-07-09", {
			gamePk: 1,
			home: 147,
			away: 111,
		});
		await w.extract(1, "2026-07-09", [{
			player: 7,
			team: 147,
			type: "FF",
			pitches: 4,
		}], t - HOUR);
		await w.list("2026-07-10", [{
			gamePk: 2,
			home: 147,
			away: 111,
		}]);
		await w.state(2, "2026-07-10", "S");
		await stores.playerFacts.finishPass(PLAYER_FACTS_EXTRACTOR_VERSION, iso(t - HOUR));
		return {
			stores,
			w,
		};
	}

	it("S230 AC 4 idle: nothing stored, two statements and no write", async () =>
	{
		const stores = counted(await open());
		expect(await step(stores, noon("2026-07-10"))).toEqual({
			season: 2025,
			ran: "none",
			statements: 2,
		});
	});

	it("S230 AC 4: a season never run is due at once; within the day, none; facts changed and a day passed, one daily pass", async () =>
	{
		const t = noon("2026-07-10");
		const { stores, w } = await ready(t);
		const first = await step(stores, t);
		expect(first).toMatchObject({
			season: 2026,
			ran: "daily",
			statements: 3,
			write: {
				written: true,
				rows: 2,
			},
		});
		expect(await stores.pitchTypes.state(2026, "current")).toEqual({
			season: 2026,
			kind: "current",
			watermark: iso(t - HOUR),
			ranAt: iso(t),
			todayWatermark: iso(t - HOUR),
			todayDate: "2026-07-10",
		});
		expect((await step(stores, t + HOUR)).ran).toBe("none");
		// Today's own game extracted: no today step, and the pass waits a day.
		await w.state(2, "2026-07-10");
		await w.extract(2, "2026-07-10", [{
			player: 7,
			team: 147,
			type: "FF",
			pitches: 2,
		}], t + 2 * HOUR);
		expect((await step(stores, t + 3 * HOUR)).ran).toBe("none");
		expect((await step(stores, t + DAY - MINUTE)).ran).toBe("none");
		const next = await step(stores, t + DAY + MINUTE);
		expect(next).toMatchObject({
			ran: "daily",
			statements: 3,
			write: {
				from: "2026-07-10",
			},
		});
		expect((await step(stores, t + DAY + 2 * MINUTE)).ran).toBe("none");
	});

	it("S230 AC 4: a game claimed inside its lease delays the daily pass until the lease ends", async () =>
	{
		const t = noon("2026-07-10");
		const { stores, w } = await ready(t);
		await step(stores, t);
		await w.extract(1, "2026-07-09", [{
			player: 7,
			team: 147,
			type: "FF",
			pitches: 5,
		}], t + HOUR);
		// A final game of the season due for extraction, claimed by the player-facts step a minute before the next day's run.
		const due = t + DAY;
		await storeFactsGame(stores, contractGame, 9, "2026-07-11", {
			gameType: "R",
		});
		await stores.playerFacts.claimDueGames(playerFactsDueQuery(new Date(due)));
		expect((await stores.playerFacts.gameRecord(9))?.claimedAt).toBe(iso(due));
		// Inside the lease the gate holds the daily pass; the today step (game 9's day has no row yet) is tried and its
		// write holds back too, changing nothing.
		const state = await stores.pitchTypes.state(2026, "current");
		for (const at of [due + MINUTE, due + PLAYER_FACTS_CLAIM_LEASE_MS - MINUTE])
		{
			const held = await step(stores, at);
			expect(held.ran).toBe("today");
			expect(held.write?.written).toBe(false);
		}
		expect(await stores.pitchTypes.state(2026, "current")).toEqual(state);
		expect((await step(stores, due + PLAYER_FACTS_CLAIM_LEASE_MS + MINUTE)).ran).toBe("daily");
	});

	it("S230 AC 4: a new day with no rows for its games: one today step; then none", async () =>
	{
		const t = noon("2026-07-10");
		const { stores, w } = await ready(t);
		await step(stores, t);
		await w.list("2026-07-11", [{
			gamePk: 3,
			home: 147,
			away: 111,
		}]);
		await w.state(3, "2026-07-11", "S");
		// 08:00 in New York on 07-11, within a day of the pass.
		const morning = Date.parse("2026-07-11T12:00:00.000Z");
		expect(await step(stores, morning)).toMatchObject({
			ran: "today",
			statements: 3,
			write: {
				from: "2026-07-11",
				rows: 1,
			},
		});
		expect(await w.pitchesOf(3)).toEqual({
			7: {
				"batter:FF": 4,
			},
		});
		expect((await step(stores, morning + MINUTE)).ran).toBe("none");
	});

	it("S230 AC 4: a game the write can't cover (listed with no game_states row) never fires the today step", async () =>
	{
		const t = noon("2026-07-10");
		const { stores, w } = await ready(t);
		await step(stores, t);
		await w.list("2026-07-11", [{
			gamePk: 3,
			home: 147,
			away: 111,
		}]);
		for (let minute = 0; minute < 5; minute++) expect((await step(stores, Date.parse("2026-07-11T12:00:00.000Z") + minute * MINUTE)).ran).toBe("none");
	});

	it("S230 AC 4: Opening Day: until 2027's first final game is extracted the check is false every run; then one pass at once, 2026's totals written and its per-game rows deleted in it, its games before-game until then and full-season after", async () =>
	{
		const t = noon("2026-09-27");
		const stores = counted(await open());
		const w = world(stores);
		await w.game("2026-09-26", {
			gamePk: 1,
			home: 147,
			away: 111,
		});
		await w.game("2026-09-27", {
			gamePk: 2,
			home: 147,
			away: 111,
		});
		await w.extract(1, "2026-09-26", [{
			player: 7,
			team: 147,
			type: "SL",
			pitches: 3,
		}], t - 2 * HOUR);
		await w.extract(2, "2026-09-27", [{
			player: 7,
			team: 147,
			type: "SL",
			pitches: 4,
		}], t - HOUR);
		await stores.playerFacts.finishPass(PLAYER_FACTS_EXTRACTOR_VERSION, iso(t - HOUR));
		expect((await step(stores, t)).ran).toBe("daily");
		const answer = async (gamePk: number, at: number) => (await readGamePitchTypes(stores.pitchTypes, gamePk, new Date(at)))?.body;
		// Opening Day, 2027-03-26: its games listed and stated, none final.
		await w.list("2027-03-26", [{
			gamePk: 10,
			home: 147,
			away: 111,
		}]);
		await w.state(10, "2027-03-26", "S");
		for (const at of [noon("2027-03-26") - 3 * HOUR, noon("2027-03-26"), noon("2027-03-26") + 3 * HOUR])
		{
			const run = await step(stores, at);
			expect(run).toEqual({
				season: 2026,
				ran: "none",
				statements: 2,
			});
			expect((await stores.pitchTypes.check({
				today: "2027-03-26",
				year: 2027,
				leaseAfter: iso(at),
			})).todayDue).toBe(false);
		}
		expect(await answer(2, noon("2027-03-26"))).toMatchObject({
			kind: "before-game",
			season: 2026,
		});
		expect(await answer(10, noon("2027-03-26"))).toMatchObject({
			kind: "unavailable",
			players: [],
		});
		// The first final game of 2027 extracted: the season turns, and its first pass is due at once.
		await w.state(10, "2027-03-26");
		const extracted = noon("2027-03-26") + 4 * HOUR;
		await w.extract(10, "2027-03-26", [{
			player: 7,
			team: 147,
			type: "SL",
			pitches: 6,
		}], extracted);
		const turned = await step(stores, extracted + MINUTE);
		expect(turned).toMatchObject({
			season: 2027,
			ran: "daily",
			write: {
				written: true,
				rows: 1,
				otherSeasons: 2,
				earlierRows: 1,
			},
		});
		expect(await stores.pitchTypes.state(2026, "earlier")).toMatchObject({
			watermark: iso(t - HOUR),
		});
		expect(await stores.pitchTypes.gameTotals(2)).toBeNull();
		expect(await answer(2, extracted + 2 * MINUTE)).toMatchObject({
			kind: "full-season",
			season: 2026,
			players: [{
				playerId: 7,
				entries: [expect.objectContaining({
					role: "batter",
					pitchType: "SL",
					pitches: 7,
				})],
			}],
		});
		expect(await answer(10, extracted + 2 * MINUTE)).toMatchObject({
			kind: "before-game",
			season: 2027,
			players: [{
				playerId: 7,
				entries: [],
			}],
		});
	});
});

describe.each(ADAPTERS)("the season's edges in New York time on %s (S230 AC 4)", (_label, open) =>
{
	/** A world with a 2025 game and a 2026 game extracted, and a finished sweep pass. */
	async function twoSeasons()
	{
		const stores = counted(await open());
		const w = world(stores);
		await w.game("2025-09-28", {
			gamePk: 1,
			home: 147,
			away: 111,
		});
		await w.extract(1, "2025-09-28", [{
			player: 7,
			team: 147,
			type: "FF",
			pitches: 3,
		}], noon("2025-09-28"));
		await w.game("2026-09-27", {
			gamePk: 2,
			home: 147,
			away: 111,
		});
		await w.extract(2, "2026-09-27", [{
			player: 7,
			team: 147,
			type: "FF",
			pitches: 4,
		}], noon("2026-09-27"));
		await stores.playerFacts.finishPass(PLAYER_FACTS_EXTRACTOR_VERSION, iso(noon("2026-09-27")));
		return stores;
	}

	it("S230 AC 4: at 03:00 UTC on 2027-01-01 it is still 2026-12-31 in New York: 2026 is current, 2025 the earlier season, its facts kept and totalled", async () =>
	{
		const stores = await twoSeasons();
		const run = await step(stores, Date.parse("2027-01-01T03:00:00.000Z"));
		expect(run).toMatchObject({
			season: 2026,
			ran: "daily",
			write: {
				earlierRows: 1,
				retired: 0,
			},
		});
		expect(await stores.playerFacts.pitchTypeFactsOf(1)).toHaveLength(1);
		expect(await stores.pitchTypes.state(2025, "earlier")).not.toBeNull();
	});

	it("S230 AC 4: at 06:00 UTC on 2027-01-01 (01:00 in New York) 2026 stays current until 2027's first final game, and 2025, before the year before, is deleted", async () =>
	{
		const stores = await twoSeasons();
		const run = await step(stores, Date.parse("2027-01-01T06:00:00.000Z"));
		expect(run).toMatchObject({
			season: 2026,
			ran: "daily",
			write: {
				earlierRows: 0,
				retired: 1,
			},
		});
		expect(await stores.playerFacts.pitchTypeFactsOf(1)).toEqual([]);
		expect(await stores.playerFacts.pitchTypeFactsOf(2)).toHaveLength(1);
	});
});

describe.each(ADAPTERS)("races on %s (S230 AC 4)", (_label, open) =>
{
	/** A world with two games (04-01 extracted, 04-02 listed) and the season's first pass already run at 04-02 noon. */
	async function base()
	{
		const w = world(await open());
		await w.game("2026-04-01", {
			gamePk: 1,
			home: 147,
			away: 111,
		});
		await w.game("2026-04-02", {
			gamePk: 2,
			home: 147,
			away: 111,
		});
		await w.extract(1, "2026-04-01", [{
			player: 7,
			team: 147,
			type: "FF",
			pitches: 2,
		}], noon("2026-04-01"));
		return w;
	}

	it("S230 AC 4: a game claimed between the check and the write: the write holds back with its state row unchanged, and the next run writes", async () =>
	{
		const w = await base();
		await w.write("daily", "2026-04-02", noon("2026-04-02"));
		const before = await w.pitchTypes.state(2026, "current");
		await w.extract(1, "2026-04-01", [{
			player: 7,
			team: 147,
			type: "FF",
			pitches: 3,
		}], noon("2026-04-02") + HOUR);
		const at = noon("2026-04-03") + MINUTE;
		const read = await w.pitchTypes.check({
			today: "2026-04-03",
			year: 2026,
			leaseAfter: iso(at - PLAYER_FACTS_CLAIM_LEASE_MS),
		});
		await storeFactsGame(w, contractGame, 9, "2026-04-03", {
			gameType: "R",
		});
		await w.playerFacts.claimDueGames(playerFactsDueQuery(new Date(at)));
		const held = await w.write("daily", "2026-04-03", at, {
			watermark: read.newestExtractedAt[2026]!,
		});
		expect(held).toMatchObject({
			written: false,
			rows: 0,
		});
		expect(await w.pitchTypes.state(2026, "current")).toEqual(before);
		const later = at + PLAYER_FACTS_CLAIM_LEASE_MS + MINUTE;
		expect((await w.write("daily", "2026-04-03", later)).written).toBe(true);
	});

	it("S230 AC 4: two first runs for a season racing: one writes, the other changes nothing", async () =>
	{
		const w = await base();
		const write = (at: number): PitchTypeWrite => ({
			kind: "daily",
			season: 2026,
			year: 2026,
			today: "2026-04-02",
			at: iso(at),
			watermark: iso(at),
			leaseAfter: iso(at - PLAYER_FACTS_CLAIM_LEASE_MS),
			read: null,
			earlier: null,
		});
		const results = await Promise.all([w.pitchTypes.write(write(noon("2026-04-02"))), w.pitchTypes.write(write(noon("2026-04-02") + 1000))]);
		expect(results.map((result) => result.written).sort()).toEqual([false, true]);
		const loser = results.find((result) => !result.written)!;
		expect(loser).toMatchObject({
			rows: 0,
			moved: 0,
			otherSeasons: 0,
		});
		const winner = results.indexOf(results.find((result) => result.written)!);
		expect((await w.pitchTypes.state(2026, "current"))?.ranAt).toBe(iso(noon("2026-04-02") + winner * 1000));
	});

	it("S230 AC 4: two write statements built from the same check: the second writes nothing", async () =>
	{
		const w = await base();
		await w.write("daily", "2026-04-02", noon("2026-04-02"));
		const read = await w.pitchTypes.state(2026, "current");
		const at = noon("2026-04-03");
		const write = (kind: "daily" | "today"): PitchTypeWrite => ({
			kind,
			season: 2026,
			year: 2026,
			today: "2026-04-03",
			at: iso(at),
			watermark: iso(at),
			leaseAfter: iso(at - PLAYER_FACTS_CLAIM_LEASE_MS),
			read,
			earlier: null,
		});
		expect((await w.pitchTypes.write(write("daily"))).written).toBe(true);
		expect(await w.pitchTypes.write(write("daily"))).toMatchObject({
			written: false,
			rows: 0,
		});
		expect((await w.pitchTypes.write(write("today"))).written).toBe(false);
	});

	it("S230 AC 4: an upsert from an older watermark after a newer one keeps the newer row", async () =>
	{
		const w = await base();
		const newer = noon("2026-04-02") + HOUR;
		await w.write("daily", "2026-04-02", noon("2026-04-02"), {
			watermark: iso(newer),
		});
		const older = await w.write("today", "2026-04-02", noon("2026-04-02") + 2 * HOUR, {
			watermark: iso(noon("2026-04-02")),
		});
		expect(older).toMatchObject({
			written: true,
			rows: 0,
		});
		expect((await w.pitchTypes.gameTotals(2))?.watermark).toBe(iso(newer));
	});

	it("S230 AC 4: the retention deletes: the daily pass removes the pitch-type facts, totals and state rows of seasons before the year before", async () =>
	{
		const w = world(await open());
		await w.game("2024-09-01", {
			gamePk: 1,
			home: 147,
			away: 111,
		});
		await w.extract(1, "2024-09-01", [{
			player: 7,
			team: 147,
			type: "FF",
			pitches: 2,
		}], noon("2024-09-01"));
		await w.game("2025-09-01", {
			gamePk: 2,
			home: 147,
			away: 111,
		});
		await w.extract(2, "2025-09-01", [{
			player: 7,
			team: 147,
			type: "FF",
			pitches: 3,
		}], noon("2025-09-01"));
		// In 2025: 2025 current, 2024's totals as the earlier season.
		const at2025 = noon("2025-09-02");
		await w.write("daily", "2025-09-02", at2025, {
			earlier: {
				season: 2024,
				watermark: iso(noon("2024-09-01")),
				read: null,
			},
		});
		expect(await w.pitchTypes.state(2024, "earlier")).not.toBeNull();
		expect((await w.playerFacts.pitchTypeFactsOf(1)).length).toBe(1);
		// In 2026, with 2025 still current (before 2026's first final game): 2024 is before the year before.
		const at2026 = noon("2026-02-01");
		await w.extract(2, "2025-09-01", [{
			player: 7,
			team: 147,
			type: "FF",
			pitches: 4,
		}], at2026 - HOUR);
		const result = await w.write("daily", "2026-02-01", at2026, {
			season: 2025,
		});
		expect(result).toMatchObject({
			written: true,
			retired: 3,
		});
		expect(await w.playerFacts.pitchTypeFactsOf(1)).toEqual([]);
		expect(await w.pitchTypes.state(2024, "earlier")).toBeNull();
		expect(await w.pitchTypes.seasonTotals(2024, 2)).toEqual([{
			playerId: 7,
			entries: [],
		}]);
		expect((await w.playerFacts.pitchTypeFactsOf(2)).length).toBe(1);
	});
});

describe.each(ADAPTERS)("the extractor version's raise on %s (S230 AC 2)", (_label, open) =>
{
	it("S230 AC 2: a game extracted before the raise gets its pitch-type rows on the new pass, and the daily pass waits for it", async () =>
	{
		const stores = counted(await open());
		const t = noon("2026-07-10");
		const game = await storeFactsGame(stores, contractGame, 501, "2026-07-01", {
			gameType: "R",
		});
		// As the step stored it at extractor version 1, before S230: facts, no results by pitch type, a finished pass.
		await stores.playerFacts.replaceGameFacts({
			gamePk: 501,
			season: 2026,
			officialDate: "2026-07-01",
			gameType: "R",
			homeTeamId: game.teams.home.id,
			awayTeamId: game.teams.away.id,
			statusCode: "F",
			version: game.version,
			extractorVersion: 1,
			at: iso(t - DAY),
			facts: playerGameFacts(game),
			pitchTypeFacts: [],
			rest: false,
		});
		await stores.playerFacts.finishPass(1, iso(t - DAY));
		expect(PLAYER_FACTS_EXTRACTOR_VERSION).toBe(2);
		expect(await stores.playerFacts.pitchTypeFactsOf(501)).toEqual([]);
		let at = t;
		let extracted = false;
		for (let i = 0; i < 900; i++, at += MINUTE)
		{
			await extractDuePlayerFacts({
				playerFacts: stores.playerFacts,
				games: stores.games,
				now: () => new Date(at),
			});
			const sweep = await stores.playerFacts.sweep();
			if ((await stores.playerFacts.pitchTypeFactsOf(501)).length > 0) extracted = true;
			if (sweep?.passExtractorVersion === 2 && sweep.passesFinished >= 1) break;
			// Until the new pass ends, the gate holds the daily pass back.
			expect((await step(stores, at + 1000)).ran, `run at ${iso(at)}`).toBe("none");
		}
		expect(extracted).toBe(true);
		expect(await stores.playerFacts.pitchTypeFactsOf(501)).toHaveLength(playerGamePitchTypeFacts(game).length);
		expect((await stores.playerFacts.gameRecord(501))?.extractorVersion).toBe(2);
		expect((await step(stores, at + MINUTE)).ran).toBe("daily");
	});
});

describe("cost, counted against the estimate (S230 AC 5)", () =>
{
	/** Rows each plan node read from `tables` (its rows out plus those its filters removed, times its loops), summed: S233 AC 6's count. */
	function rowsRead(plan: Record<string, unknown>, tables: readonly string[]): number
	{
		const relation = plan["Relation Name"] as string | undefined;
		const own = relation !== undefined && tables.includes(relation)
			? ((plan["Actual Rows"] as number) + ((plan["Rows Removed by Filter"] as number | undefined) ?? 0) + ((plan["Rows Removed by Index Recheck"] as number | undefined) ?? 0))
				* ((plan["Actual Loops"] as number | undefined) ?? 1)
			: 0;
		return own + ((plan.Plans as Record<string, unknown>[] | undefined) ?? []).reduce((sum, child) => sum + rowsRead(child, tables), 0);
	}

	/** Every index a plan's nodes scan. */
	function indexes(plan: Record<string, unknown>): string[]
	{
		const own = plan["Index Name"] as string | undefined;
		return [...own ? [own] : [], ...((plan.Plans as Record<string, unknown>[] | undefined) ?? []).flatMap(indexes)];
	}

	async function explain(statement: ReturnType<typeof sql>): Promise<Record<string, unknown>>
	{
		const result = await pg.execute(sql`EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) ${statement}`) as unknown as { rows: Record<string, unknown>[] };
		const cell = Object.values(result.rows[0]!)[0];
		return ((typeof cell === "string" ? JSON.parse(cell) : cell) as { Plan: Record<string, unknown> }[])[0]!.Plan;
	}

	async function count(query: string): Promise<number>
	{
		const result = await pg.execute(sql.raw(query)) as unknown as { rows: { n: number }[] };
		return Number(result.rows[0]!.n);
	}

	/** A `player_game_facts` row's 23 counts and sums after its team: one plate appearance and 10 pitches, the rest zero (no launch speed). */
	const FACTS_ROW_COUNTS = "1, 0, 0, 0, 0, NULL, 0, 10, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0";

	/** Every table the statements read. */
	const READ_TABLES = ["player_game_pitch_type_facts", "player_facts_games", "player_game_facts", "player_facts_sweep", "schedule_days", "game_states",
		"game_pitch_type_totals", "player_pitch_type_results", "player_pitch_type_aggregations"];

	const NOW = new Date(noon("2026-09-30"));
	const TODAY = "2026-09-30";
	const YESTERDAY = "2026-09-29";
	/** The state row's watermark: before yesterday's games were extracted. */
	const WATERMARK = iso(noon(YESTERDAY) - HOUR);
	const PLAYERS_PER_GAME = 4;
	const TYPES_PER_PLAYER = 6;

	/**
	 * A generated database of `dates` dates up to today, built as S233 AC 6's (13 and 14 games a date alternately, 2,430
	 * games over 180 dates), each game listed on its schedule day with two teams and its state row final, every game
	 * before yesterday extracted long ago and yesterday's just now (today's listed, not yet final): per game, two players
	 * a side with S233's facts row and 6 pitch types each; each game before today with a per-game row; the current
	 * season's state row at a watermark before yesterday's extractions; a finished sweep; then `ANALYZE`.
	 */
	async function generated(dates: number): Promise<void>
	{
		await pg.execute(sql.raw(`TRUNCATE ${TABLES}`));
		const zeros = "0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0";
		await pg.execute(sql.raw("CREATE TEMP TABLE IF NOT EXISTS gen_games (game_pk integer, day text, home integer, away integer, i integer)"));
		await pg.execute(sql.raw("TRUNCATE gen_games"));
		await pg.execute(sql.raw(`INSERT INTO gen_games
			SELECT i * 100 + j, to_char('${TODAY}'::date - i, 'YYYY-MM-DD'), 2 * j, 2 * j + 1, i FROM generate_series(0, ${dates - 1}) i, generate_series(1, 13 + (i % 2)) j`));
		await pg.execute(sql.raw(`INSERT INTO schedule_days (date, version, served_base, document)
			SELECT day, 1, 0, jsonb_build_object('date', day, 'games', jsonb_agg(jsonb_build_object('gamePk', game_pk, 'gameType', 'R',
				'teams', jsonb_build_object('home', jsonb_build_object('id', home), 'away', jsonb_build_object('id', away)))))
			FROM gen_games GROUP BY day`));
		await pg.execute(sql.raw(`INSERT INTO game_states (game_pk, version, source, official_date, document)
			SELECT game_pk, 1, 'schedule', day, jsonb_build_object('status', jsonb_build_object('codedGameState', CASE WHEN i = 0 THEN 'S' ELSE 'F' END)) FROM gen_games`));
		await pg.execute(sql.raw(`INSERT INTO player_facts_games (game_pk, season, official_date, game_type, status_code, extracted_version, extractor_version, extracted_at)
			SELECT game_pk, substr(day, 1, 4)::integer, day, 'R', 'F', 1, ${PLAYER_FACTS_EXTRACTOR_VERSION},
				CASE WHEN i = 1 THEN '${iso(noon(YESTERDAY) + 8 * HOUR)}' ELSE to_char(('${TODAY}'::date - i)::timestamp + interval '20 hours', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') END
			FROM gen_games WHERE i > 0`));
		// The season before, as production always keeps it: one extracted game of 2025's, so both sizes hold two seasons.
		await pg.execute(sql.raw(`INSERT INTO player_facts_games (game_pk, season, official_date, game_type, status_code, extracted_version, extractor_version, extracted_at)
			VALUES (1, 2025, '2025-09-28', 'R', 'F', 1, ${PLAYER_FACTS_EXTRACTOR_VERSION}, '2025-09-29T03:00:00.000Z') ON CONFLICT DO NOTHING`));
		await pg.execute(sql.raw(`INSERT INTO player_game_facts
			SELECT substr(g.day, 1, 4)::integer, g.game_pk, t.team * 1000 + k, 'batter', t.team, ${FACTS_ROW_COUNTS}
			FROM gen_games g, LATERAL (VALUES (g.home), (g.away)) t(team), generate_series(0, ${PLAYERS_PER_GAME / 2 - 1}) k WHERE g.i > 0`));
		await pg.execute(sql.raw(`INSERT INTO player_game_pitch_type_facts
			SELECT substr(g.day, 1, 4)::integer, g.game_pk, t.team * 1000 + k, 'batter', 'T' || p, ${zeros}
			FROM gen_games g, LATERAL (VALUES (g.home), (g.away)) t(team), generate_series(0, ${PLAYERS_PER_GAME / 2 - 1}) k, generate_series(1, ${TYPES_PER_PLAYER}) p WHERE g.i > 0`));
		await pg.execute(sql.raw("UPDATE player_game_pitch_type_facts SET pitches = 1, plate_appearances = 1"));
		await pg.execute(sql.raw(`INSERT INTO game_pitch_type_totals (game_pk, season, official_date, watermark, computed_at, totals)
			SELECT game_pk, substr(day, 1, 4)::integer, day, '${WATERMARK}', '${WATERMARK}', '{}'::jsonb FROM gen_games WHERE i > 1`));
		await pg.execute(sql.raw(`INSERT INTO player_pitch_type_aggregations (season, kind, watermark, ran_at, today_watermark, today_date)
			VALUES (2026, 'current', '${WATERMARK}', '${iso(noon(YESTERDAY) - HOUR)}', '${WATERMARK}', '${YESTERDAY}')`));
		await pg.execute(sql`INSERT INTO player_facts_sweep (id, sweep_date, pass_extractor_version, passes_finished, pass_started_at, rest_until)
			VALUES (1, NULL, ${PLAYER_FACTS_EXTRACTOR_VERSION}, 1, ${NOW.toISOString()}, NULL)`);
		expect(await count("SELECT count(*)::integer AS n FROM gen_games")).toBe(Math.floor(dates / 2) * 27);
		await pg.execute(sql`ANALYZE`);
	}

	const query = {
		today: TODAY,
		year: 2026,
		leaseAfter: iso(NOW.getTime() - PLAYER_FACTS_CLAIM_LEASE_MS),
	};

	/** The daily pass or the today step as the step would build it now, from the state row as stored. */
	async function writeAt(kind: "daily" | "today", at: number): Promise<PitchTypeWrite>
	{
		return {
			kind,
			season: 2026,
			year: 2026,
			today: TODAY,
			at: iso(at),
			watermark: iso(noon(YESTERDAY) + 8 * HOUR),
			leaseAfter: iso(at - PLAYER_FACTS_CLAIM_LEASE_MS),
			read: await new PostgresPitchTypeResultsRepository(pg).state(2026, "current"),
			earlier: null,
		};
	}

	it("S230 AC 5: the check reads the same rows at 2,430 and 4,860 games, through the season indexes, within PITCH_TYPE_CHECK_MAX_ROWS_READ", async () =>
	{
		expect(PITCH_TYPE_CHECK_MAX_ROWS_READ).toBe(4 + 2 + 1 + 4 * 20);
		const reads: number[] = [];
		for (const dates of [180, 360])
		{
			await generated(dates);
			const started = performance.now();
			const plan = await explain(pitchTypeCheckStatement(query));
			const ms = performance.now() - started;
			expect(indexes(plan)).toEqual(expect.arrayContaining(["player_game_pitch_type_facts_season", "player_facts_games_season_extracted", "game_pitch_type_totals_season_date"]));
			const read = rowsRead(plan, READ_TABLES);
			console.info(`S230 AC 5: the check over ${dates} dates (${Math.floor(dates / 2) * 27} games): ${read} rows read, ${ms.toFixed(1)} ms`);
			reads.push(read);
		}
		expect(reads[0]).toBe(reads[1]);
		expect(reads[0]).toBeLessThanOrEqual(PITCH_TYPE_CHECK_MAX_ROWS_READ);
		expect(reads[0]).toBeGreaterThan(0);
	});

	it("S230 AC 5: an ordinary day's daily pass and a today step, at 2,430 and 4,860 games: rows written within the dates covered, rows read within PITCH_TYPE_PASS_MAX_ROWS_READ", async () =>
	{
		for (const dates of [180, 360])
		{
			await generated(dates);
			const factRows = await count("SELECT count(*)::integer AS n FROM player_game_pitch_type_facts WHERE season = 2026");
			const otherRows = await count("SELECT count(*)::integer AS n FROM game_pitch_type_totals WHERE season <> 2026");
			const covered = (await count(`SELECT count(*)::integer AS n FROM gen_games WHERE day >= '${YESTERDAY}'`)) + 2 + 1;
			const kept = await count(`SELECT count(*)::integer AS n FROM gen_games WHERE day >= '${YESTERDAY}'`);
			const at = noon(TODAY);
			const started = performance.now();
			const plan = await explain(pitchTypeWriteStatement(await writeAt("daily", at)));
			const ms = performance.now() - started;
			const written = await count(`SELECT count(*)::integer AS n FROM game_pitch_type_totals WHERE computed_at = '${iso(at)}'`);
			const read = rowsRead(plan, READ_TABLES);
			const ceiling = PITCH_TYPE_PASS_MAX_ROWS_READ({
				factRows,
				written,
				deleted: otherRows,
				coveredRows: covered,
			});
			console.info(`S230 AC 5: the daily pass over ${dates} dates: ${written} rows written (from ${YESTERDAY}), ${otherRows} other seasons' rows deleted, ${read} rows read of ${ceiling} allowed (${factRows} fact rows), ${ms.toFixed(1)} ms`);
			expect(written).toBe(kept);
			expect(await count("SELECT count(*)::integer AS n FROM game_pitch_type_totals WHERE season <> 2026")).toBe(0);
			expect(read).toBeLessThanOrEqual(ceiling);
			// The today step, from the state row the pass left: today's games only.
			const todays = await count(`SELECT count(*)::integer AS n FROM gen_games WHERE day = '${TODAY}'`);
			const later = at + HOUR;
			const todayPlan = await explain(pitchTypeWriteStatement({
				...await writeAt("today", later),
				watermark: iso(at),
			}));
			const todayWritten = await count(`SELECT count(*)::integer AS n FROM game_pitch_type_totals WHERE computed_at = '${iso(later)}'`);
			const todayRead = rowsRead(todayPlan, READ_TABLES);
			const todayCeiling = PITCH_TYPE_PASS_MAX_ROWS_READ({
				factRows,
				written: todayWritten,
				deleted: 0,
				coveredRows: todays + 1 + 1,
			});
			console.info(`S230 AC 5: the today step over ${dates} dates: ${todayWritten} rows written, ${todayRead} rows read of ${todayCeiling} allowed`);
			expect(todayWritten).toBe(todays);
			expect(todayRead).toBeLessThanOrEqual(todayCeiling);
		}
	});

	it("S230 AC 5: the pass's ceiling is 1.5 × its fact rows, rows written, rows deleted and covered rows", () =>
	{
		expect(PITCH_TYPE_PASS_MAX_ROWS_READ({
			factRows: 100,
			written: 10,
			deleted: 4,
			coveredRows: 6,
		})).toBe(180);
	});

	it("S230 AC 5: a season's first daily pass at 2,430 games writes every kept game's row, its rows read within PITCH_TYPE_PASS_MAX_ROWS_READ", async () =>
	{
		await generated(180);
		await pg.execute(sql.raw("TRUNCATE player_pitch_type_aggregations, game_pitch_type_totals"));
		const factRows = await count("SELECT count(*)::integer AS n FROM player_game_pitch_type_facts WHERE season = 2026");
		const games = await count("SELECT count(*)::integer AS n FROM gen_games");
		const at = noon(TODAY);
		const started = performance.now();
		const plan = await explain(pitchTypeWriteStatement({
			...await writeAt("daily", at),
			read: null,
		}));
		const ms = performance.now() - started;
		const written = await count(`SELECT count(*)::integer AS n FROM game_pitch_type_totals WHERE computed_at = '${iso(at)}'`);
		const read = rowsRead(plan, READ_TABLES);
		const ceiling = PITCH_TYPE_PASS_MAX_ROWS_READ({
			factRows,
			written,
			deleted: 0,
			coveredRows: 2 * games + 180 + 1,
		});
		const bytes = await count("SELECT pg_total_relation_size('game_pitch_type_totals')::integer AS n");
		console.info(`S230 AC 5: a first daily pass over 180 dates: ${written} rows written, ${read} rows read of ${ceiling} allowed, ${ms.toFixed(1)} ms; game_pitch_type_totals ${bytes} bytes`);
		expect(written).toBe(games);
		expect(read).toBeLessThanOrEqual(ceiling);
	});

	it("S230 AC 5: fact rows per game on every committed fixture game, at no more than 2 × 160", async () =>
	{
		const client = new FixtureMlbStatsClient();
		for (const gamePk of [744834, 745001, 776836, 776854, 776897, 777861, 823823])
		{
			const { game } = await client.fetchGame(gamePk);
			const rows = playerGamePitchTypeFacts(game).length;
			console.info(`S230 AC 5: fixture game ${gamePk}: ${rows} pitch-type fact rows`);
			expect(rows).toBeLessThanOrEqual(2 * 160);
		}
	});

	/**
	 * A generated season for two teams, 162 games a day apart, each side's 25 batters (10 pitch types each, `IN`, `PO`,
	 * `SC` and `none` among them) and 25 pitchers (6 each) taking turns, 11 batters and 5 pitchers a side a game, so by the
	 * end every player has played and has every key; a 163rd game listed today, not yet final.
	 */
	async function lateSeason(): Promise<{ last: number;
		next: number;
		today: string; }>
	{
		await pg.execute(sql.raw(`TRUNCATE ${TABLES}`));
		const start = "2026-04-01";
		const today = addDays(start, 162);
		const batterTypes = "ARRAY['FF','SI','FC','SL','CU','CH','IN','PO','SC','none']";
		const pitcherTypes = "ARRAY['FF','SI','SL','CU','CH','none']";
		await pg.execute(sql.raw("CREATE TEMP TABLE IF NOT EXISTS late_games (game_pk integer, day text, g integer)"));
		await pg.execute(sql.raw("TRUNCATE late_games"));
		await pg.execute(sql.raw(`INSERT INTO late_games SELECT 5000 + g, to_char('${start}'::date + g, 'YYYY-MM-DD'), g FROM generate_series(0, 162) g`));
		await pg.execute(sql.raw(`INSERT INTO schedule_days (date, version, served_base, document)
			SELECT day, 1, 0, jsonb_build_object('date', day, 'games', jsonb_build_array(jsonb_build_object('gamePk', game_pk, 'gameType', 'R',
				'teams', jsonb_build_object('home', jsonb_build_object('id', 1), 'away', jsonb_build_object('id', 2))))) FROM late_games`));
		await pg.execute(sql.raw(`INSERT INTO game_states (game_pk, version, source, official_date, document)
			SELECT game_pk, 1, 'schedule', day, jsonb_build_object('status', jsonb_build_object('codedGameState', 'F')) FROM late_games`));
		await pg.execute(sql.raw(`INSERT INTO player_facts_games (game_pk, season, official_date, game_type, status_code, extracted_version, extractor_version, extracted_at)
			SELECT game_pk, 2026, day, 'R', 'F', 1, ${PLAYER_FACTS_EXTRACTOR_VERSION}, '${iso(noon(today) - HOUR)}' FROM late_games WHERE g < 162`));
		await pg.execute(sql.raw("CREATE TEMP TABLE IF NOT EXISTS late_players (game_pk integer, player integer, team integer, role text)"));
		await pg.execute(sql.raw("TRUNCATE late_players"));
		await pg.execute(sql.raw(`INSERT INTO late_players
			SELECT l.game_pk, team * 1000 + (l.g * 11 + k) % 25, team, 'batter' FROM late_games l, generate_series(1, 2) team, generate_series(0, 10) k WHERE l.g < 162
			UNION ALL
			SELECT l.game_pk, team * 1000 + 100 + (l.g * 5 + k) % 25, team, 'pitcher' FROM late_games l, generate_series(1, 2) team, generate_series(0, 4) k WHERE l.g < 162`));
		await pg.execute(sql.raw(`INSERT INTO player_game_facts
			SELECT 2026, game_pk, player, role, team, ${FACTS_ROW_COUNTS} FROM late_players`));
		await pg.execute(sql.raw(`INSERT INTO player_game_pitch_type_facts
			SELECT 2026, p.game_pk, p.player, p.role, t, 1, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0
			FROM late_players p, LATERAL unnest(CASE WHEN p.role = 'batter' THEN ${batterTypes} ELSE ${pitcherTypes} END) t`));
		await pg.execute(sql`ANALYZE`);
		return {
			last: 5000 + 161,
			next: 5000 + 162,
			today,
		};
	}

	it("S230 AC 5: a late-season row's entries, extracted and not yet extracted, within PITCH_TYPE_EXTRACTED_ROW_MAX_ENTRIES and PITCH_TYPE_UNEXTRACTED_ROW_MAX_ENTRIES", async () =>
	{
		expect(PITCH_TYPE_EXTRACTED_ROW_MAX_ENTRIES).toBe(2 * 280);
		expect(PITCH_TYPE_UNEXTRACTED_ROW_MAX_ENTRIES).toBe(2 * 800);
		const {
			last, next, today,
		} = await lateSeason();
		const repo = new PostgresPitchTypeResultsRepository(pg);
		const at = noon(today);
		const result = await repo.write({
			kind: "daily",
			season: 2026,
			year: 2026,
			today,
			at: iso(at),
			watermark: iso(at),
			leaseAfter: iso(at),
			read: null,
			earlier: null,
		});
		expect(result.rows).toBe(163);
		const entries = async (gamePk: number) => ((await repo.gameTotals(gamePk))?.players ?? []).reduce((sum, player) => sum + player.entries.length, 0);
		const extracted = await entries(last);
		const unextracted = await entries(next);
		const bytes = async (gamePk: number) => count(`SELECT octet_length(totals::text)::integer AS n FROM game_pitch_type_totals WHERE game_pk = ${gamePk}`);
		console.info(`S230 AC 5: the generated season's last game holds ${extracted} entries (${await bytes(last)} bytes as JSON text), today's unextracted game ${unextracted} (${await bytes(next)} bytes)`);
		expect(extracted).toBe(22 * 10 + 10 * 6);
		expect(unextracted).toBe(2 * (25 * 10 + 25 * 6));
		expect(extracted).toBeLessThanOrEqual(PITCH_TYPE_EXTRACTED_ROW_MAX_ENTRIES);
		expect(unextracted).toBeLessThanOrEqual(PITCH_TYPE_UNEXTRACTED_ROW_MAX_ENTRIES);
	});

	it("S230 AC 5: an idle run is 2 statements (the check, and the gate within FACTS_BATCH_GATE_MAX_ROWS_READ), a due run 3", async () =>
	{
		expect(PITCH_TYPE_IDLE_STATEMENTS).toBe(2);
		const stores = counted(await postgresStores());
		expect((await step(stores, noon("2026-07-10"))).statements).toBe(2);
		const w = world(stores);
		await w.game("2026-07-09", {
			gamePk: 1,
			home: 147,
			away: 111,
		});
		await w.extract(1, "2026-07-09", [{
			player: 7,
			team: 147,
			type: "FF",
			pitches: 1,
		}], noon("2026-07-09"));
		await stores.playerFacts.finishPass(PLAYER_FACTS_EXTRACTOR_VERSION, iso(noon("2026-07-09")));
		expect(await step(stores, noon("2026-07-10"))).toMatchObject({
			ran: "daily",
			statements: 3,
		});
		expect((await step(stores, noon("2026-07-10") + MINUTE)).statements).toBe(2);
	});

	it("S230 AC 5: extraction with the sibling table makes the same statements and document reads a run as S233's alone (1 + 2k, k documents)", async () =>
	{
		const stores = await postgresStores();
		for (let i = 0; i < 3; i++) await storeFactsGame(stores, contractGame, 1300 + i, "2026-07-09", {
			gameType: "R",
		});
		let statements = 0;
		let documents = 0;
		const playerFacts = new Proxy(stores.playerFacts, {
			get(target, key, receiver)
			{
				const value = Reflect.get(target, key, receiver) as unknown;
				if (typeof value !== "function") return value;
				return (...args: unknown[]) =>
				{
					statements++;
					return (value as (...a: unknown[]) => unknown).apply(target, args);
				};
			},
		});
		const result = await extractDuePlayerFacts({
			playerFacts,
			games: {
				getByPk: (gamePk: number) =>
				{
					statements++;
					documents++;
					return stores.games.getByPk(gamePk);
				},
			},
			now: () => new Date(noon("2026-07-10")),
		});
		expect(result.games.map((game) => game.outcome)).toEqual(["extracted", "extracted", "extracted"]);
		expect([statements, documents]).toEqual([1 + 2 * 3, 3]);
		for (let i = 0; i < 3; i++) expect((await stores.playerFacts.pitchTypeFactsOf(1300 + i)).length).toBeGreaterThan(0);
	});
});
