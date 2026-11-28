/**
 * The paced pass that fills in what stored games are missing beside MLB's feed (S260 AC 4; owner, 2026-11-28, chose
 * "Missing extras repair": "repair stored games that are missing them (the backfill won't)"): the uniforms (S101), the rule
 * settings (S100), the player of the game (S99) and the play metrics (S93). The decisions are here, pure and table-tested;
 * the walk itself, its cursor and its asks are `repairStoredExtras` in `functions/src/services/extras-repair.ts`.
 */
import type { SourceStreak } from "./backfill.js";
import { isSourceGivenUp, recordSourceDay } from "./backfill.js";
import {
	askedExtraDue, PLAYER_OF_THE_GAME_GAME_TYPES, PLAYER_OF_THE_GAME_MIN_SEASON, playerOfTheGameExpected,
} from "./player-of-the-game.js";
import { isFinalStatus } from "./window.js";

/**
 * How long the pass's claim on a marked game holds (S260 AC 2) before another tick may claim it again: a tick that stops
 * between the ask and the clear leaves its game marked, so it is asked at most once more, after this. Also how old a digest's
 * mark must be before the pass may claim it, so the digest's own after-response work (at most the Worker's 30 s `waitUntil`)
 * has ended first and the two never ask the game together.
 */
export const LATE_ASKS_CLAIM_LEASE_MS = 5 * 60_000;

/** How long a tick's claim on the walk's cursor holds (S260 AC 4): a tick that stops before it moves the cursor frees it after this. */
export const EXTRAS_REPAIR_LEASE_MS = 5 * 60_000;

/** What the pass's scan reads of each stored game (S260 AC 4): its key, date and status, and which extras it holds, never its document. */
export type ExtrasHeld = {
	gamePk: number;
	officialDate: string;
	codedGameState: string;
	uniforms: boolean;
	ruleSettings: boolean;
	/** Whether the stored pick names the media's side and the fans' side (S99: MLB names them at different times). */
	pickMedia: boolean;
	pickFan: boolean;
	playMetrics: boolean;
};

/** What the pass may ask a game for: each extra it can be missing. */
export const EXTRAS_REPAIR_SOURCES = ["uniforms", "ruleSettings", "playerOfTheGame", "playMetrics"] as const;
export type ExtrasRepairSource = (typeof EXTRAS_REPAIR_SOURCES)[number];

/**
 * The sources the walk gives up after `GIVE_UP_AFTER_DAYS` days of games in a row with no answer (`recordSourceDay`, as the
 * backfill gives up its extra sources). The player of the game isn't one: MLB names one only from
 * `PLAYER_OF_THE_GAME_MIN_SEASON` on, so the walk stops asking it by date instead.
 */
export const EXTRAS_REPAIR_GIVE_UP_SOURCES = ["uniforms", "ruleSettings", "playMetrics"] as const;
export type ExtrasRepairGiveUpSource = (typeof EXTRAS_REPAIR_GIVE_UP_SOURCES)[number];

/**
 * The walk's state kept in its cursor row: each give-up source's counted stretches, and the day being walked with, per
 * source asked on it, whether any of its games got an answer. A day is counted (`recordSourceDay`) once the walk asks a game
 * of another day, or ends, so a day whose games span several ticks counts once, from all its answers.
 */
export type ExtrasRepairState = {
	sources: Partial<Record<ExtrasRepairGiveUpSource, SourceStreak>>;
	day?: { date: string;
		answered: Partial<Record<ExtrasRepairGiveUpSource, boolean>>; };
};

/** The season a game belongs to, as the pass reads it: its official date's year (a postseason game is played in its season's year). */
function seasonOf(officialDate: string): string
{
	return officialDate.slice(0, 4);
}

/**
 * What the pass asks MLB for one stored game (S260 AC 4): only what it is missing and could have.
 *
 * - The uniforms and rule settings while `askedExtraDue` says so of the stored game (none stored, and the game is over).
 * - The player of the game while `playerOfTheGameExpected` holds and a side is missing. The game type it needs is on the
 *   game's schedule day, not in its snapshot, so `gameType` is undefined until the caller has read it: then the pick is
 *   listed when some game type MLB picks for would make it expected, and the caller reads the day and asks again.
 * - The play metrics while none are stored and the game is over.
 *
 * `givenUp` says which sources the walk has given up at the game's date; a marked game's re-ask (AC 2) passes none.
 */
export function extrasToAsk(held: ExtrasHeld, gameType: string | null | undefined, givenUp: (source: ExtrasRepairGiveUpSource) => boolean = () => false): ExtrasRepairSource[]
{
	const status = {
		codedGameState: held.codedGameState,
	};
	const season = seasonOf(held.officialDate);
	const asks: ExtrasRepairSource[] = [];
	for (const extra of ["uniforms", "ruleSettings"] as const)
	{
		const stored = {
			status,
			...held[extra] && {
				[extra]: {} as never,
			},
		};
		if (askedExtraDue(extra, stored, held.codedGameState) && !givenUp(extra)) asks.push(extra);
	}
	const types = gameType === undefined ? PLAYER_OF_THE_GAME_GAME_TYPES : [gameType ?? undefined];
	const pickExpected = types.some((type) => playerOfTheGameExpected({
		gameType: type,
		season,
		codedGameState: held.codedGameState,
	}));
	if (pickExpected && !(held.pickMedia && held.pickFan)) asks.push("playerOfTheGame");
	if (isFinalStatus(held.codedGameState) && !held.playMetrics && !givenUp("playMetrics")) asks.push("playMetrics");
	return asks;
}

/** Whether `source` is given up for games on `date` and older in the walk's `state`. */
export function extrasRepairGivenUp(state: ExtrasRepairState, source: ExtrasRepairGiveUpSource, date: string): boolean
{
	return isSourceGivenUp(state.sources[source], date);
}

/**
 * `state` with its pending day counted: each source asked on it recorded (`recordSourceDay`, failed when none of its asks
 * that day got an answer), `walkFrom` being the walk's start (its cutoff). The state as it is when no day is pending.
 */
export function closeExtrasRepairDay(state: ExtrasRepairState, walkFrom: string): ExtrasRepairState
{
	const day = state.day;
	if (!day) return state;
	const sources = {
		...state.sources,
	};
	for (const source of EXTRAS_REPAIR_GIVE_UP_SOURCES)
	{
		const answered = day.answered[source];
		if (answered === undefined) continue;
		sources[source] = recordSourceDay(sources[source] ?? {
			stretches: [],
		}, day.date, !answered, walkFrom);
	}
	return {
		sources,
	};
}

/**
 * `state` after the walk asked a game of `date` (S260 AC 4): `answered` says, per give-up source asked, whether MLB answered.
 * A game of a new day first closes the pending one ({@link closeExtrasRepairDay}); answers of the same day add up, a day
 * counting as answered for a source when any of its games got an answer.
 */
export function noteExtrasRepairAnswers(
	state: ExtrasRepairState,
	date: string,
	answered: Partial<Record<ExtrasRepairGiveUpSource, boolean>>,
	walkFrom: string,
): ExtrasRepairState
{
	const base = state.day && state.day.date !== date ? closeExtrasRepairDay(state, walkFrom) : state;
	const pending = base.day?.date === date ? base.day.answered : {};
	const merged: Partial<Record<ExtrasRepairGiveUpSource, boolean>> = {
		...pending,
	};
	for (const source of EXTRAS_REPAIR_GIVE_UP_SOURCES)
	{
		const value = answered[source];
		if (value !== undefined) merged[source] = (pending[source] ?? false) || value;
	}
	return {
		sources: base.sources,
		day: {
			date,
			answered: merged,
		},
	};
}

/**
 * Whether the walk has nothing left worth asking below `date` (S260 AC 4), short of reaching the oldest stored game: every
 * give-up source is given up there and `date` is before the player of the game's first season.
 */
export function extrasRepairExhausted(state: ExtrasRepairState, date: string): boolean
{
	return date < `${PLAYER_OF_THE_GAME_MIN_SEASON}-01-01` && EXTRAS_REPAIR_GIVE_UP_SOURCES.every((source) => extrasRepairGivenUp(state, source, date));
}
