/**
 * The cron's pitch-type-results step and the pitch-types route's answer (S230 AC 3–6): BT's results by pitch type,
 * computed from the stored facts rather than downloaded from Savant (owner, 2026-11-28: "If we can compute it without
 * exorbitant cost, do that"), under the owner's cost rule ("For the computation ones though, I want to focus on
 * performance of the computation. I don't want to end up spending a ton on compute").
 *
 * For the current season (`servedSeason` over the seasons with pitch-type facts) each game has one row of its players'
 * totals before its date (owner, 2026-11-28: "Can we store the running totals with the game, not the player? Each game
 * could just have a running totals blob for the players in the game, which just requires one row per game"); an
 * earlier season's games get that season's full totals (owner, 2026-11-28: "Actually scratch that, use the season
 * total for earlier seasons with a callout at the top saying certain stats may be iffy"). Each run is the check and
 * S233's batch gate (two statements), and, only when due, one write: the daily pass or the today step.
 */
import type {
	GamePitchTypesResponse, PitchTypeAnswerKind, PitchTypeEntryResponse,
} from "@bt/domain";
import {
	mlbToday, PLAYER_FACTS_EXTRACTOR_VERSION, pitchTypeRates, servedSeason,
} from "@bt/domain";
import type {
	PitchTypeCheckReading, PitchTypePlayerTotals, PitchTypeResultsRepository, PitchTypeWriteResult, PlayerFactsRepository,
} from "@bt/ports";
import { factsBatchDue, PLAYER_FACTS_CLAIM_LEASE_MS } from "./player-facts.js";

/**
 * The most rows the check (statement 1) reads (S230 AC 5), at any season size: the two candidate seasons' state rows
 * (each season's `current` and `earlier`), the two seasons' facts lookups (each one's newest `extracted_at`) and the
 * sweep cursor, and, for at most 20 games on today's date, each read in `game_states`, `game_pitch_type_totals`,
 * `player_facts_games` and its `extracted_at` index range. The newest season's `max(season)` and today's schedule day
 * are one row each, inside the per-game margin.
 */
export const PITCH_TYPE_CHECK_MAX_ROWS_READ = 4 + 2 + 1 + 4 * 20;

/** What a write's rows read are held against (S230 AC 5), counted from its own plan and result. */
export type PitchTypePassRows = {
	/** The pitch-type fact rows of every season it reads. */
	factRows: number;
	written: number;
	deleted: number;
	/** The schedule-day, `game_states` and state rows of the dates it covers. */
	coveredRows: number;
};

/**
 * The most rows the daily pass, or the today step, reads (S230 AC 5): 1.5 × (the pitch-type fact rows of every season it
 * reads + the rows it writes + the rows it deletes + the schedule-day, `game_states` and state rows of the dates it
 * covers). The half over covers each fact row's date (`player_facts_games`) and the players' latest teams
 * (`player_game_facts`, read only when a listed game isn't extracted).
 */
export const PITCH_TYPE_PASS_MAX_ROWS_READ = (rows: PitchTypePassRows): number => 1.5 * (rows.factRows + rows.written + rows.deleted + rows.coveredRows);

/**
 * The most entries (player, role, pitch type) an extracted game's row may hold (S230 AC 5): 2× those of a generated
 * late-season row, the last game of a 162-game season whose 22 batters have 10 pitch types each and 10 pitchers 6
 * (`IN`, `PO`, `SC` and `none` counted among them).
 */
export const PITCH_TYPE_EXTRACTED_ROW_MAX_ENTRIES = 2 * (22 * 10 + 10 * 6);

/**
 * The most entries a not-yet-extracted game's row may hold (S230 AC 5): 2× those of the same generated season's row for
 * a game its two teams haven't played yet, their players 50 a side (25 batters with 10 pitch types, 25 pitchers with 6).
 */
export const PITCH_TYPE_UNEXTRACTED_ROW_MAX_ENTRIES = 2 * 2 * (25 * 10 + 25 * 6);

/** The statements an idle run makes (S230 AC 5): the check and the gate; a due run makes one more. */
export const PITCH_TYPE_IDLE_STATEMENTS = 2;

export type PitchTypeResultsDeps = {
	pitchTypes: PitchTypeResultsRepository;
	/** S233's facts, for the batch gate (`factsBatchDue`). */
	playerFacts: Pick<PlayerFactsRepository, "gateReading">;
	now?: () => Date;
};

/** What one run did: which season it served, which write it made (none when idle) and that write's result. */
export type PitchTypeRunResult = {
	season: number;
	ran: "daily" | "today" | "none";
	statements: number;
	write?: PitchTypeWriteResult;
};

/** Whether S233's sweep has finished a pass at the current extractor version (the today step's precondition). */
function sweepFinished(reading: PitchTypeCheckReading): boolean
{
	return reading.passesFinished >= 1 && reading.passExtractorVersion === PLAYER_FACTS_EXTRACTOR_VERSION;
}

/**
 * One run of the pitch-type-results step (S230 AC 3–4): the check (statement 1), S233's gate for the current season with
 * its `current` state row (statement 2), then at most one write (statement 3):
 *
 * - **the daily pass** when the gate answers due (a season with no state row is due at once, once the sweep has finished
 *   a pass and no game is claimed): every kept game's row from the earliest date changed since the state row's
 *   watermark through today, and, when the current season is `mlbToday`'s year, the year before's full totals when its
 *   facts changed since its own state row (so a change to them in the off-season waits for the next current-season pass);
 * - else **the today step** when the check finds today's rows of the current season due, the season has run its first
 *   pass, and the sweep has finished a pass at the current extractor version: today's rows only.
 *
 * Every write uses the check's watermark (the current season's newest `extractedAt`) and the state rows it read, so a
 * run that lost a race, or that a claim made since holds back, changes nothing.
 */
export async function runPitchTypeResults(deps: PitchTypeResultsDeps): Promise<PitchTypeRunResult>
{
	const now = deps.now?.() ?? new Date();
	const today = mlbToday(now);
	const year = Number(today.slice(0, 4));
	const at = now.toISOString();
	const leaseAfter = new Date(now.getTime() - PLAYER_FACTS_CLAIM_LEASE_MS).toISOString();
	const reading = await deps.pitchTypes.check({
		today,
		year,
		leaseAfter,
	});
	const season = servedSeason(today, reading.newestFactsSeason === null ? [] : [reading.newestFactsSeason]);
	const state = reading.states.find((row) => row.season === season && row.kind === "current") ?? null;
	const gate = await factsBatchDue(deps.playerFacts, season, state && {
		watermark: state.watermark,
		ranAt: state.ranAt,
	}, now);
	const watermark = reading.newestExtractedAt[season] ?? null;
	const idle: PitchTypeRunResult = {
		season,
		ran: "none",
		statements: PITCH_TYPE_IDLE_STATEMENTS,
	};
	if (watermark === null) return idle;
	if (gate.due)
	{
		const earlierSeason = season === year ? year - 1 : null;
		const earlierWatermark = earlierSeason === null ? null : reading.newestExtractedAt[earlierSeason] ?? null;
		const earlierRead = reading.states.find((row) => row.season === earlierSeason && row.kind === "earlier") ?? null;
		const earlierDue = earlierSeason !== null && earlierWatermark !== null && (earlierRead === null || earlierWatermark > earlierRead.watermark);
		const write = await deps.pitchTypes.write({
			kind: "daily",
			season,
			year,
			today,
			at,
			watermark,
			leaseAfter,
			read: state,
			earlier: earlierDue ? {
				season: earlierSeason,
				watermark: earlierWatermark,
				read: earlierRead,
			} : null,
		});
		return {
			season,
			ran: "daily",
			statements: PITCH_TYPE_IDLE_STATEMENTS + 1,
			write,
		};
	}
	if (season === year && reading.todayDue && state !== null && sweepFinished(reading))
	{
		const write = await deps.pitchTypes.write({
			kind: "today",
			season,
			year,
			today,
			at,
			watermark,
			leaseAfter,
			read: state,
			earlier: null,
		});
		return {
			season,
			ran: "today",
			statements: PITCH_TYPE_IDLE_STATEMENTS + 1,
			write,
		};
	}
	return idle;
}

/**
 * A route's answer: its body and how long it may be kept: `settled` for one that can't change (the route sends
 * `PLAYER_DAILY_FIGURES_CACHE_CONTROL`), `pending` for one that may (`PITCH_TYPES_PENDING_CACHE_CONTROL`, the edge floor).
 */
export type PitchTypeAnswer = {
	body: GamePitchTypesResponse;
	lifetime: "settled" | "pending";
};

/** Each player's entries with their rates (`pitchTypeRates`, one role at a time, since usage reads the role's whole set). */
function withRates(players: readonly PitchTypePlayerTotals[]): GamePitchTypesResponse["players"]
{
	return players.map((player) =>
	{
		const entries: PitchTypeEntryResponse[] = [];
		for (const role of ["batter", "pitcher"] as const)
		{
			const ofRole = player.entries.filter((entry) => entry.role === role);
			const rates = pitchTypeRates(ofRole);
			ofRole.forEach((entry, i) => entries.push({
				...entry,
				rates: rates[i]!,
			}));
		}
		return {
			playerId: player.playerId,
			entries,
		};
	});
}

/**
 * A game's results by pitch type (S230 AC 6), or null when BT knows no such game (no state row, facts record or row):
 * the route answers that as `GET /api/v1/games/:gamePk` answers an unknown game. Decided in this order:
 *
 * - `before-game`: the game has a row (the current season's totals of its players before its date);
 * - `full-season`: a game of a season earlier than the served one, within S233's window, whose results by pitch type
 *   are stored: that season's totals for its players, which include the game shown and those after it;
 * - `unavailable`, with no players: anything else (no row yet, the next season before its first final game, a game of
 *   the year before never extracted, a game older than the window, a game that isn't regular season).
 *
 * Caching (the agent's reading): `settled`, an answer that can't change (`full-season`, a row dated before today, an
 * `unavailable` that is permanent: not regular season, or older than the window); `pending`, one that may still change
 * (a row dated today, an `unavailable` that may yet get a row).
 */
export async function readGamePitchTypes(repo: PitchTypeResultsRepository, gamePk: number, now: Date): Promise<PitchTypeAnswer | null>
{
	const reading = await repo.gameReading(gamePk);
	const date = reading.totals?.officialDate ?? reading.stateDate ?? reading.record?.officialDate ?? null;
	if (date === null) return null;
	const today = mlbToday(now);
	const year = Number(today.slice(0, 4));
	const season = Number(date.slice(0, 4));
	const answer = (kind: PitchTypeAnswerKind, players: GamePitchTypesResponse["players"], lifetime: PitchTypeAnswer["lifetime"], before: string | null = null): PitchTypeAnswer => ({
		body: {
			gamePk,
			source: "bt",
			kind,
			season,
			before,
			players,
		},
		lifetime,
	});
	if (reading.totals !== null)
	{
		return answer("before-game", withRates(reading.totals.players), reading.totals.officialDate < today ? "settled" : "pending",
			reading.totals.officialDate);
	}
	const served = servedSeason(today, reading.newestFactsSeason === null ? [] : [reading.newestFactsSeason]);
	const permanent = (reading.listedType !== null && reading.listedType !== "R") || season < year - 1;
	if (!permanent && season < served && reading.record?.extracted === true)
	{
		return answer("full-season", withRates(await repo.seasonTotals(season, gamePk)), "settled");
	}
	return answer("unavailable", [], permanent ? "settled" : "pending");
}
