/**
 * `GET /api/v1/games/:gamePk/pitch-types` (S230 AC 6) on the in-memory stores with synthetic rows: each kind of answer
 * (`before-game`, `full-season`, `unavailable`), its players and rates, `source: "bt"`, its caching, and an unknown or
 * malformed game id answered as `GET /api/v1/games/:gamePk` answers it. The route only reads what the cron stored
 * (`readGamePitchTypes`), so the rows are written here through the repository's own daily pass.
 */
import type { GamePitchTypesResponse, PitchTypeCounts } from "@bt/domain";
import {
	CACHE_LIFETIME_FLOOR_MS, emptyPitchTypeCounts, PLAYER_FACTS_EXTRACTOR_VERSION, pitchTypeRates,
} from "@bt/domain";
import {
	describe, expect, it,
} from "vitest";
import { createDevAccountData, createDevAuth } from "../adapters/fixtures/auth.js";
import { FixtureMlbStatsClient } from "../adapters/fixtures/mlb.js";
import {
	InMemoryGameProjectionRepository, InMemoryGameRepository, InMemoryPitchTypeResultsRepository, InMemoryPlayerFactsRepository, InMemorySettingsRepository, memoryScheduleStores,
} from "../adapters/memory/repos.js";
import { factsRow } from "../adapters/repository-contract.js";
import { handleApiRequest } from "./api.js";
import type { ApiContext } from "./api.js";
import { PITCH_TYPES_PENDING_CACHE_CONTROL, PLAYER_DAILY_FIGURES_CACHE_CONTROL } from "./cache-control.js";

/** 16:00 UTC on `date`: noon in New York. */
function noon(date: string): string
{
	return `${date}T16:00:00.000Z`;
}

/** A synthetic world: the stores, and helpers to list and state a game, extract its rows and run the daily pass. */
function stores(today: string)
{
	const { schedules, gameStates } = memoryScheduleStores();
	const games = new InMemoryGameRepository(gameStates);
	const playerFacts = new InMemoryPlayerFactsRepository(games, gameStates, schedules);
	const pitchTypes = new InMemoryPitchTypeResultsRepository(playerFacts, gameStates, schedules);
	let version = 0;
	return {
		schedules,
		gameStates,
		games,
		playerFacts,
		pitchTypes,
		/** Lists game `gamePk` alone on `date` with `gameType`, and writes its state row there. */
		async game(gamePk: number, date: string, gameType = "R", code = "F"): Promise<void>
		{
			const listed = (await schedules.getByDate(date))?.games ?? [];
			await schedules.upsert({
				date,
				fetchedAt: noon(date),
				windowMode: "cache",
				version: ++version,
				lastChangedAt: noon(date),
				games: [...listed.filter((game) => game.gamePk !== gamePk), {
					gamePk,
					gameDate: `${date}T23:05:00Z`,
					officialDate: date,
					gameType,
					teams: {
						home: {
							id: 147,
							abbreviation: "NYY",
							name: "Yankees",
							teamName: "Yankees",
						},
						away: {
							id: 111,
							abbreviation: "BOS",
							name: "Red Sox",
							teamName: "Red Sox",
						},
					},
					venue: null,
				}],
			} as never);
			await gameStates.write([{
				gamePk,
				source: "schedule",
				feedTime: null,
				officialDate: date,
				startTime: `${date}T23:05:00.000Z`,
				state: {
					status: {
						abstractGameState: code === "F" ? "Final" : "Preview",
						codedGameState: code,
						detailedState: code === "F" ? "Final" : "Scheduled",
					},
					linescore: null,
					live: null,
					version: ++version,
					lastChangedAt: noon(date),
				},
			}]);
		},
		/** Extracts game `gamePk` on `date`: each `[player, role, type, counts]` a pitch-type row. */
		async extract(gamePk: number, date: string, rows: [number, "batter" | "pitcher", string, Partial<PitchTypeCounts>][]): Promise<void>
		{
			await playerFacts.replaceGameFacts({
				gamePk,
				season: Number(date.slice(0, 4)),
				officialDate: date,
				gameType: "R",
				homeTeamId: 147,
				awayTeamId: 111,
				statusCode: "F",
				version: ++version,
				extractorVersion: PLAYER_FACTS_EXTRACTOR_VERSION,
				at: noon(date),
				facts: [...new Set(rows.map(([player, role]) => `${player}:${role}`))].map((key) =>
				{
					const [player, role] = key.split(":");
					return {
						...factsRow(Number(player), 1, role as "batter" | "pitcher"),
						teamId: 147,
					};
				}),
				pitchTypeFacts: rows.map(([playerId, role, pitchType, counts]) => ({
					playerId,
					role,
					pitchType,
					...emptyPitchTypeCounts(),
					...counts,
				})),
				rest: false,
			});
		},
		/** The daily pass of `season` at noon on `today`, with an earlier season's totals when given. */
		async pass(season: number, earlier?: number): Promise<void>
		{
			await pitchTypes.write({
				kind: "daily",
				season,
				year: Number(today.slice(0, 4)),
				today,
				at: noon(today),
				watermark: noon(today),
				leaseAfter: noon(today),
				read: await pitchTypes.state(season, "current"),
				earlier: earlier === undefined ? null : {
					season: earlier,
					watermark: noon(today),
					read: null,
				},
			});
		},
		context(): ApiContext
		{
			const auth = createDevAuth();
			const settings = new InMemorySettingsRepository();
			return {
				ingest: {
					mlb: new FixtureMlbStatsClient(),
					schedules,
					gameStates,
					games,
					projections: new InMemoryGameProjectionRepository(),
					playerFacts,
					pitchTypes,
					now: () => new Date(noon(today)),
				},
				auth,
				settings,
				account: createDevAccountData({
					users: auth.users,
					settings,
				}),
			};
		},
	};
}

/** Asks for `path` against the world's context: its status, `Cache-Control` and body. */
async function ask(world: ReturnType<typeof stores>, path: string): Promise<{ status: number;
	cache: string | null;
	body: GamePitchTypesResponse; }>
{
	const response = await handleApiRequest(new Request(`http://localhost:8787${path}`), world.context());
	return {
		status: response.status,
		cache: response.headers.get("Cache-Control"),
		body: await response.json() as GamePitchTypesResponse,
	};
}

/**
 * Today 2027-04-10, the 2027 season served: 2026's games 100 and 101 extracted (100: batter 7's four-seamers and
 * sliders, pitcher 8's sliders; 101: batter 9) and 102 stated, never extracted; 2027's game 200 (04-09) extracted with
 * batter 7, 201 today and 202 tomorrow stated; 2025's game 300 stated; a spring game 400. Then 2027's daily pass, with
 * 2026's full totals.
 */
async function season2027()
{
	const world = stores("2027-04-10");
	await world.game(100, "2026-09-01");
	await world.extract(100, "2026-09-01", [[7, "batter", "FF", {
		pitches: 12,
		swings: 6,
		whiffs: 2,
		plateAppearances: 3,
		atBats: 3,
		hits: 1,
		totalBases: 2,
	}], [7, "batter", "SL", {
		pitches: 8,
		swings: 4,
		whiffs: 3,
		twoStrikePitches: 4,
		putAways: 1,
		plateAppearances: 1,
		atBats: 1,
		strikeouts: 1,
	}], [8, "pitcher", "SL", {
		pitches: 20,
	}]]);
	await world.game(101, "2026-09-02");
	await world.extract(101, "2026-09-02", [[9, "batter", "CU", {
		pitches: 2,
	}]]);
	await world.game(102, "2026-09-03");
	await world.game(200, "2027-04-09");
	await world.extract(200, "2027-04-09", [[7, "batter", "FF", {
		pitches: 5,
	}]]);
	await world.game(201, "2027-04-10", "R", "S");
	await world.game(202, "2027-04-11", "R", "S");
	await world.game(300, "2025-08-01");
	await world.game(400, "2027-03-01", "S");
	await world.pass(2027, 2026);
	return world;
}

describe("GET /api/v1/games/:gamePk/pitch-types (S230 AC 6)", () =>
{
	it("S230 AC 6: a current-season game with a row dated before today: before-game, its players' totals before its date with their rates, kept a day", async () =>
	{
		const world = await season2027();
		const {
			status, cache, body,
		} = await ask(world, "/api/v1/games/200/pitch-types");
		expect(status).toBe(200);
		expect(cache).toBe(PLAYER_DAILY_FIGURES_CACHE_CONTROL);
		// Batter 7's 2027 games before 04-09: none (2026's are another season).
		expect(body).toEqual({
			gamePk: 200,
			source: "bt",
			kind: "before-game",
			season: 2027,
			before: "2027-04-09",
			players: [{
				playerId: 7,
				entries: [],
			}],
		});
	});

	it("S230 AC 6: a game dated today: before-game, its numbers counted from the games before it, cached no longer than the edge floor", async () =>
	{
		const world = await season2027();
		const {
			status, cache, body,
		} = await ask(world, "/api/v1/games/201/pitch-types");
		expect(status).toBe(200);
		expect(cache).toBe(PITCH_TYPES_PENDING_CACHE_CONTROL);
		expect(PITCH_TYPES_PENDING_CACHE_CONTROL).toBe(`public, max-age=${CACHE_LIFETIME_FLOOR_MS / 1000}, s-maxage=${CACHE_LIFETIME_FLOOR_MS / 1000}`);
		expect(body.kind).toBe("before-game");
		expect(body.before).toBe("2027-04-10");
		expect(body.players).toEqual([{
			playerId: 7,
			entries: [{
				role: "batter",
				pitchType: "FF",
				...emptyPitchTypeCounts(),
				pitches: 5,
				rates: pitchTypeRates([{
					...emptyPitchTypeCounts(),
					pitchType: "FF",
					pitches: 5,
				}])[0],
			}],
		}]);
		expect(body.players[0]!.entries[0]!.rates.usage).toBe(1);
	});

	it("S230 AC 6: a current-season game with no row yet: unavailable, no players, cached no longer than the floor", async () =>
	{
		const world = await season2027();
		const {
			status, cache, body,
		} = await ask(world, "/api/v1/games/202/pitch-types");
		expect(status).toBe(200);
		expect(cache).toBe(PITCH_TYPES_PENDING_CACHE_CONTROL);
		expect(body).toEqual({
			gamePk: 202,
			source: "bt",
			kind: "unavailable",
			season: 2027,
			before: null,
			players: [],
		});
	});

	it("S230 AC 6: an earlier-season game: full-season, that season's totals for its players only, with every count beside its rates, kept a day", async () =>
	{
		const world = await season2027();
		const {
			status, cache, body,
		} = await ask(world, "/api/v1/games/100/pitch-types");
		expect(status).toBe(200);
		expect(cache).toBe(PLAYER_DAILY_FIGURES_CACHE_CONTROL);
		expect(body.kind).toBe("full-season");
		expect(body.season).toBe(2026);
		expect(body.players.map((player) => player.playerId)).toEqual([7, 8]);
		const seven = body.players[0]!.entries;
		expect(seven.map((entry) => [entry.role, entry.pitchType, entry.pitches])).toEqual([["batter", "FF", 12], ["batter", "SL", 8]]);
		expect(seven[1]).toMatchObject({
			swings: 4,
			whiffs: 3,
			twoStrikePitches: 4,
			putAways: 1,
			plateAppearances: 1,
			atBats: 1,
			strikeouts: 1,
			rates: {
				usage: 0.4,
				battingAverage: 0,
				slugging: 0,
				whiffRate: 0.75,
				strikeoutRate: 1,
				putAwayRate: 0.25,
				hardHitRate: null,
			},
		});
		expect(seven[0]!.rates).toMatchObject({
			usage: 0.6,
			battingAverage: 1 / 3,
			slugging: 2 / 3,
		});
	});

	it("S230 AC 6: a game of the year before never extracted: unavailable, which may still change", async () =>
	{
		const world = await season2027();
		const { cache, body } = await ask(world, "/api/v1/games/102/pitch-types");
		expect(body.kind).toBe("unavailable");
		expect(cache).toBe(PITCH_TYPES_PENDING_CACHE_CONTROL);
	});

	it("S230 AC 6: a game older than S233's seasons, and a spring-training game: unavailable for good, kept a day", async () =>
	{
		const world = await season2027();
		for (const gamePk of [300, 400])
		{
			const {
				status, cache, body,
			} = await ask(world, `/api/v1/games/${gamePk}/pitch-types`);
			expect(status, String(gamePk)).toBe(200);
			expect(body.kind).toBe("unavailable");
			expect(body.players).toEqual([]);
			expect(cache, String(gamePk)).toBe(PLAYER_DAILY_FIGURES_CACHE_CONTROL);
		}
	});

	it("S230 AC 6: Opening Day: a game of the season after the served one is unavailable, told apart from the served season's games, which still answer before-game", async () =>
	{
		const world = stores("2027-03-26");
		await world.game(100, "2026-09-01");
		await world.extract(100, "2026-09-01", [[7, "batter", "FF", {
			pitches: 12,
		}]]);
		await world.game(101, "2026-09-02");
		await world.pass(2026);
		await world.game(500, "2027-03-26", "R", "S");
		const next = await ask(world, "/api/v1/games/500/pitch-types");
		expect(next.body).toMatchObject({
			kind: "unavailable",
			season: 2027,
			players: [],
		});
		expect(next.cache).toBe(PITCH_TYPES_PENDING_CACHE_CONTROL);
		expect((await ask(world, "/api/v1/games/101/pitch-types")).body).toMatchObject({
			kind: "before-game",
			season: 2026,
			players: [{
				playerId: 7,
			}],
		});
	});

	it("S230 AC 6: an unknown and a malformed gamePk answer as GET /api/v1/games/:gamePk does", async () =>
	{
		const world = await season2027();
		for (const id of ["999999", "abc", "12x", "99999999999"])
		{
			const game = await handleApiRequest(new Request(`http://localhost:8787/api/v1/games/${id}`), world.context());
			const pitchTypes = await handleApiRequest(new Request(`http://localhost:8787/api/v1/games/${id}/pitch-types`), world.context());
			expect(pitchTypes.status, id).toBe(game.status);
			expect(pitchTypes.status, id).toBe(404);
			expect(await pitchTypes.json(), id).toEqual(await game.json());
		}
	});
});
