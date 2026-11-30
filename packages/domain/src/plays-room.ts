/**
 * What the Plays room (S41; game-rooms `plays-*` frames) derives from a game's at-bats:
 * which inning it opens on, the game's row timeline (each at-bat, and each run that scored
 * during one as a row of its own, S203), an inning's two halves, the runs each row scored, the
 * scoring rows grouped by half-inning, and the score after each row. One implementation each
 * (ADR-025); the room only draws them.
 */
import type { AtBat, AtBatAction } from "./plays.js";

/**
 * The inning Plays opens on: the latest one with any at-bat to show (owner, 2026-10-14:
 * "By default, it should show the most recent inning that has any actual information to
 * show"). An inning the linescore has started but no at-bat has reached yet doesn't
 * count. `null` before the first at-bat.
 */
export function defaultPlaysInning(plays: readonly AtBat[]): number | null
{
	return plays.reduce<number | null>((latest, play) => Math.max(latest ?? 0, play.about.inning), null);
}

/**
 * One row of the Plays room (game-rooms A9, ## Rules, **Runs**): an at-bat, or an action that
 * happened during one (S266's `AtBat.actions`: a run scoring on a wild pitch, a passed ball, a steal
 * of home, a balk). An action row keeps its at-bat, whose half-inning, pitcher and pitch view it shares.
 */
export type TimelineRow =
	| { kind: "atBat";
		atBat: AtBat; }
	| { kind: "action";
		atBat: AtBat;
		action: AtBatAction; };

/**
 * A game's rows in game order: each at-bat, with each of its actions as a row of its own just before
 * it, in the order S266 keeps them (owner, 2026-11-29, A9-Q8: "Opens its at-bat (Recommended)", the
 * option reading "In the inning view it sits in game order, just before the at-bat it interrupted.").
 * A game stored before S266 has no `actions`, so it lists its at-bats alone.
 */
export function playRows(plays: readonly AtBat[]): TimelineRow[]
{
	return plays.flatMap((atBat): TimelineRow[] => [
		...(atBat.actions ?? []).map((action): TimelineRow => ({
			kind: "action",
			atBat,
			action,
		})),
		{
			kind: "atBat",
			atBat,
		},
	]);
}

/** The score after a row: an at-bat's `result` scores, or an action's own (S266 keeps only actions with both). */
export function rowScore(row: TimelineRow): { awayScore: number | null;
	homeScore: number | null }
{
	return row.kind === "action" ? row.action : row.atBat.result;
}

/**
 * How many runs `row` scored: the batting side's score after it less that side's score after the
 * previous row in `rows` (the game's timeline, `playRows`) whose score is known, or 0–0 before the
 * game's first. `null` when the row's own score is unknown (an at-bat MLB sent no score for; an action
 * always has one) or `row` isn't in `rows`. A row is found by the at-bat and action it shows, not by
 * identity, so a row from another `playRows` call on the same plays (`scoringRowsByHalfInning`'s) is
 * found in the room's own timeline. Never below 0. An at-bat still in progress
 * (`about.isComplete` false) is never the previous row for another, since its result's score can lag
 * the actions already kept in it. Measuring row against row, not at-bat against at-bat, counts a run
 * once whether it scored on an action or on the result: a wild-pitch run then a run-scoring single
 * reads 1 and 1, not 1 and 2 (S203; the 2026-11-29 design intake), and an action MLB marks scoring at
 * the score before it reads 0. So `about.isScoringPlay` never decides it.
 */
export function runsOnRow(rows: readonly TimelineRow[], row: TimelineRow): number | null
{
	const at = rows.findIndex((other) => other.atBat === row.atBat && (other.kind === "action" ? row.kind === "action" && other.action === row.action : row.kind === "atBat"));
	const own = rowScore(row);
	if (at < 0 || own.awayScore === null || own.homeScore === null) return null;
	let before = {
		awayScore: 0,
		homeScore: 0,
	};
	for (let i = at - 1; i >= 0; i--)
	{
		const previous = rows[i]!;
		if (previous.kind === "atBat" && !previous.atBat.about.isComplete) continue;
		const score = rowScore(previous);
		if (score.awayScore !== null && score.homeScore !== null)
		{
			before = {
				awayScore: score.awayScore,
				homeScore: score.homeScore,
			};
			break;
		}
	}
	const top = row.atBat.about.halfInning === "top";
	return Math.max(0, top ? own.awayScore - before.awayScore : own.homeScore - before.homeScore);
}

/** One half-inning of the Runs view: its inning, its half, the side batting in it, and its scoring rows in order. */
export type HalfInningRuns = {
	inning: number;
	half: AtBat["about"]["halfInning"];
	/** `away` for the top, `home` for the bottom. */
	side: "away" | "home";
	rows: TimelineRow[];
};

/**
 * The Runs view (game-rooms A9, `plays-scoring-grouped-*`): in game order, one group per half-inning
 * holding a row whose `runsOnRow` is above 0, each holding those rows in order. Replaces S41's
 * `scoringPlays`, which listed MLB's `about.isScoringPlay` at-bats and so listed an at-bat whose only
 * run came on an action during it (S203).
 */
export function scoringRowsByHalfInning(plays: readonly AtBat[]): HalfInningRuns[]
{
	const rows = playRows(plays);
	const groups: HalfInningRuns[] = [];
	for (const row of rows)
	{
		if ((runsOnRow(rows, row) ?? 0) <= 0) continue;
		const { inning, halfInning } = row.atBat.about;
		const last = groups.at(-1);
		if (last && last.inning === inning && last.half === halfInning) last.rows.push(row);
		else groups.push({
			inning,
			half: halfInning,
			side: halfInning === "top" ? "away" : "home",
			rows: [row],
		});
	}
	return groups;
}

/** One inning's rows (a `playRows` timeline's), top half and bottom half, each in game order. */
export function inningHalves(rows: readonly TimelineRow[], inning: number): { top: TimelineRow[];
	bottom: TimelineRow[] }
{
	const of = (half: AtBat["about"]["halfInning"]) => rows.filter((row) => row.atBat.about.inning === inning && row.atBat.about.halfInning === half);
	return {
		top: of("top"),
		bottom: of("bottom"),
	};
}

/**
 * The score after a play as the frames write it: the leading team then its score
 * first (`MIA 6–5`), or the bare score when tied (`2–2`). Takes a plain score pair (an at-bat's
 * `result`, or a row's `rowScore`), so an action row reuses it (S203). `null` when MLB didn't
 * record the score.
 */
export function scoreAfterLabel(score: { awayScore: number | null;
	homeScore: number | null }, away: string, home: string): string | null
{
	const { awayScore, homeScore } = score;
	if (awayScore === null || homeScore === null) return null;
	if (awayScore === homeScore) return `${awayScore}–${homeScore}`;
	return awayScore > homeScore ? `${away} ${awayScore}–${homeScore}` : `${home} ${homeScore}–${awayScore}`;
}
