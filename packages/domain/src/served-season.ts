/**
 * Which season BT's daily player figures serve (S233 AC 8; for S230's, S234's and S237's routes): `today`'s year (a
 * `YYYY-MM-DD` from `mlbToday`, MLB's own day) once a table holds rows for it, else the year before. So on New Year's Day
 * the routes keep serving the season just ended, and they move to the new one the day its first facts are stored.
 */
export function servedSeason(today: string, seasonsWithRows: readonly number[]): number
{
	const year = Number(today.slice(0, 4));
	return seasonsWithRows.includes(year) ? year : year - 1;
}
