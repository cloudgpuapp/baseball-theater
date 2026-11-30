/**
 * S203's one constructed game (AC 5): `fixtures/plays-823823.json` (CHC @ MIA, Final 6–5) with a run
 * moved onto a wild pitch during an at-bat, since no recorded feed holds an action (S266's
 * `AtBat.actions`; the design intake scanned every `fixtures/raw/live-*.json`). The RTL tests and the
 * design captures (`e2e/design/S203.spec.ts`) both import it by relative path, so it imports nothing
 * and declares the few fields it reads itself: `@bt/domain`'s `AtBat` fits it, and so does the parsed
 * JSON the e2e spec serves.
 *
 * The at-bat is `SCORING_ACTION_AT_BAT`, Ian Happ's two-run single in the top of the 3rd (CHC 1–0 to
 * 3–0, k = 2). Before its result it gains one action, a wild pitch whose score is the score before the
 * at-bat plus one for the batting side (CHC 2–0); its `result`, every other at-bat, and so every later
 * score and the line score, are unchanged. So the wild pitch's row reads 1 run and the single's k − 1 = 1.
 */

/** The fields of an at-bat this module reads: `@bt/domain`'s `AtBat` has them all. */
type ScoringActionAtBat = {
	about: {
		atBatIndex: number;
		halfInning: "top" | "bottom";
	};
	result: {
		awayScore: number | null;
		homeScore: number | null;
	};
	count: {
		outs: number;
	};
	matchup: {
		batter: {
			fullName: string;
		};
		pitcher: {
			fullName: string;
		};
	};
	pitches: readonly unknown[];
};

/** An action as S266 keeps it (`@bt/domain`'s `AtBatAction`, field for field). */
type ScoringAction = {
	index: number;
	actionPlayId: string | null;
	event: string;
	eventType: string;
	description: string;
	awayScore: number;
	homeScore: number;
	outs: number | null;
};

/** The at-bat whose run moves onto the wild pitch: Ian Happ's two-run single, top of the 3rd. */
export const SCORING_ACTION_AT_BAT = 21;

/**
 * `plays` with a wild-pitch run inserted during `SCORING_ACTION_AT_BAT`, before its result. Returns new
 * arrays and a new at-bat object for that one at-bat; `plays` itself is left as it was.
 */
export function withScoringAction<T extends ScoringActionAtBat>(plays: readonly T[]): T[]
{
	const at = plays.findIndex((play) => play.about.atBatIndex === SCORING_ACTION_AT_BAT);
	const atBat = plays[at];
	if (!atBat) throw new Error(`no at-bat ${SCORING_ACTION_AT_BAT} in these plays`);
	// The score before it: the latest earlier at-bat with one (0–0 before the game's first).
	// (A reverse find, not `findLast`: e2e's tsconfig, which checks this module too, stops at ES2022.)
	const before = [...plays.slice(0, at)].reverse().find((play) => play.result.awayScore !== null && play.result.homeScore !== null)?.result;
	const away = before?.awayScore ?? 0;
	const home = before?.homeScore ?? 0;
	const top = atBat.about.halfInning === "top";
	const action: ScoringAction = {
		// Between its last two pitches, as a wild pitch on a pitch before the one put in play.
		index: Math.max(atBat.pitches.length - 1, 0),
		actionPlayId: null,
		event: "Wild Pitch",
		eventType: "wild_pitch",
		description: `With ${atBat.matchup.batter.fullName} batting, wild pitch by ${atBat.matchup.pitcher.fullName}. Miguel Amaya scores.`,
		awayScore: top ? away + 1 : away,
		homeScore: top ? home : home + 1,
		outs: atBat.count.outs,
	};
	return plays.map((play, i) => (i === at ? {
		...play,
		actions: [action],
	} : play));
}
