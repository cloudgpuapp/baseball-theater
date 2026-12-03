/**
 * Where a player's name links (S209): the four stats sites BT can open a player on, the one function
 * that builds each site's player-page URL, the one rule for which site a fan's links use, the roster
 * of a game (the players whose names a view links together), and the bounds of the profiles route.
 * Beside them sits the one function that builds a clip's page on MLB.com (S253, `mlbVideoPageUrl`),
 * so every `https://www.mlb.com/…` page BT links is built in this one file, and the one function that
 * builds a player's headshot on MLB's image server (S267, `playerHeadshotUrl`), an image the fan's
 * browser loads rather than a page BT links, so every headshot address is built here too.
 * ADR-025: every view, list and route calls these and only formats.
 */
import { PG_INTEGER_MAX } from "./api-routes.js";
import type { AccountSettings } from "./settings.js";
import type { Entitlements, GameSnapshot } from "./types.js";

/**
 * The stats sites a player's name can open, MLB.com first, the default (owner, 2026-11-23: "the
 * default should be MLB.com because that is the most likely to definitely work"). The others are a
 * patron's choice (`effectiveStatsProvider`).
 */
export const STATS_PROVIDERS = ["mlb", "fangraphs", "bbref", "savant"] as const;

export type StatsProvider = (typeof STATS_PROVIDERS)[number];

/**
 * A player's ids on the sites BT links to: MLB's own (MLBAM, which MLB.com and Baseball Savant key
 * their pages by), and FanGraphs' and Baseball-Reference's, each null when BT doesn't know it
 * (neither the Chadwick register nor MLB's cross-references has it for this player).
 */
export type PlayerIds = {
	mlbam: number;
	fangraphs: string | null;
	bbref: string | null;
};

/**
 * The player's page on `provider`, built from ids alone, never a name slug, so a renamed player's
 * link still works: MLB.com and Savant from MLBAM (each site redirects to its slugged page), FanGraphs
 * from its player id (its long-standing `statss.aspx?playerid=` address, which redirects to the
 * player's page), Baseball-Reference from its id (`/players/<first letter>/<id>.shtml`). Null when
 * the site's own id is unknown, so a caller falls back rather than linking nowhere.
 */
export function playerProfileUrl(provider: StatsProvider, ids: PlayerIds): string | null
{
	switch (provider)
	{
		case "mlb":
			return `https://www.mlb.com/player/${ids.mlbam}`;
		case "savant":
			return `https://baseballsavant.mlb.com/savant-player/${ids.mlbam}`;
		case "fangraphs":
			return ids.fangraphs ? `https://www.fangraphs.com/statss.aspx?playerid=${encodeURIComponent(ids.fangraphs)}` : null;
		case "bbref":
			return ids.bbref ? `https://www.baseball-reference.com/players/${encodeURIComponent(ids.bbref.charAt(0))}/${encodeURIComponent(ids.bbref)}.shtml` : null;
	}
}

/**
 * A clip's slug as MLB's content feed writes it: lowercase letters, digits and hyphens, nothing else, starting
 * with a letter or digit (a slug of hyphens alone names no clip).
 */
const MLB_VIDEO_SLUG = /^[a-z0-9][a-z0-9-]*$/;

/**
 * A clip's own page on MLB.com (S253), for the full player's MLB.com action: `https://www.mlb.com/video/<slug>`,
 * built from the slug MLB's content feed gives the clip (`ContentHighlightItem.slug`). The form was checked
 * before this was written: https://www.mlb.com/video/conforto-clubs-cubs-200th-homer-in-close-win, read on
 * 2026-11-29, answered 200 at that same address and showed that clip (its title "Conforto clubs Cubs' 200th
 * homer in close win | 09/05/2026", the clip `fixtures/raw/content-823823.json` records under that slug).
 * Null for a missing or empty slug, one starting with a hyphen, or any slug with a character outside
 * lowercase letters, digits and hyphens, so nothing from the feed is put into a URL unchecked (a `/`, `?` or `#` would point elsewhere),
 * and a clip with no page has no link rather than a wrong one. Like `playerProfileUrl`, it builds a page
 * address and nothing else; it sits here so the site's MLB.com addresses are built in one place.
 */
export function mlbVideoPageUrl(slug: string | null | undefined): string | null
{
	return typeof slug === "string" && MLB_VIDEO_SLUG.test(slug) ? `https://www.mlb.com/video/${slug}` : null;
}

/**
 * A player's headshot on MLB's image server (S267; game-rooms A9's matchup cards, shown in the Live room): the
 * address MLB.com's own player pages load, keyed by MLB's person id (MLBAM), 120px wide (three times the cards'
 * 40px circle), with MLB's generic silhouette as the server's fallback for a player it has no photo of. The form
 * was checked when this was written: the address for 687473 (Ryan Gusto, the live fixture's pitcher) answered
 * 200 with a JPEG on 2026-11-29. BT builds it itself (owner, 2026-11-29, A9-Q9: "Browser loads MLB's
 * (Recommended)", whose caveat read "if MLB changes it, only the fallback catches it"), so `pnpm mlb:scan-drift`
 * can't see it change; the cards hide an image that fails to load. Null for an id it can't use: 0 (what
 * `mapAtBat` writes when MLB leaves the pitcher or batter out), a negative number or one that isn't an integer,
 * as `mlbVideoPageUrl` gives none for a slug it can't use, so a card with no usable id draws no image.
 */
export function playerHeadshotUrl(personId: number): string | null
{
	return Number.isSafeInteger(personId) && personId > 0
		? `https://img.mlbstatic.com/mlb-photos/image/upload/d_people:generic:headshot:67:current.png/w_120,q_auto:best/v1/people/${personId}/headshot/67/current`
		: null;
}

/**
 * Which site a fan's player links open (S209 AC 9): their saved `statsProvider` when their account
 * may choose one (`statsProviderChoice`, any active pledge), else MLB.com. A lapsed pledge keeps its
 * saved choice but links to MLB.com; a signed-out visitor (no entitlements) gets MLB.com.
 */
export function effectiveStatsProvider(
	settings: Pick<AccountSettings, "statsProvider">,
	entitlements: Pick<Entitlements, "statsProviderChoice"> | null | undefined,
): StatsProvider
{
	return entitlements?.statsProviderChoice === true ? settings.statsProvider : "mlb";
}

/**
 * The largest MLB person id BT stores or asks about (S209 AC 3): Postgres's `integer` maximum ({@link PG_INTEGER_MAX}),
 * the type of `player_ids.person_id`. The register's reader skips a row past it, the repositories never query one, and
 * the profiles route leaves one out, so an id that can't be stored is "no row", never a database error.
 */
export const PERSON_ID_MAX = PG_INTEGER_MAX;

/** How many players one `GET /api/v1/players/profiles` asks about at most (S209 AC 3); more is a 400. */
export const PLAYER_PROFILES_MAX_IDS = 100;

/**
 * The form of `GET /api/v1/players/profiles`'s `personIds` (S209 AC 3): comma-separated digit strings of 1 to 16
 * digits, no sign, no empty part. A 16-digit id may round when cast (`Number("9999999999999999")` is 1e16), but any
 * id over ten digits lands past `PERSON_ID_MAX` either way, so it answers "no row"; a longer one is a 400. The route tests the
 * whole value against it and the OpenAPI spec publishes it as the parameter's `pattern`, so the two never disagree;
 * the count (`PLAYER_PROFILES_MAX_IDS`) is checked beside it.
 */
export const PERSON_IDS_PATTERN = "^\\d{1,16}(,\\d{1,16})*$";

const PERSON_IDS = new RegExp(PERSON_IDS_PATTERN);

/**
 * A route's `personIds` value as ids (S233 AC 8; taken out of the profiles route, which calls it, so S234's and S237's
 * routes read the parameter the same way): null when the value isn't in {@link PERSON_IDS_PATTERN}'s form or names more
 * than `max` ids (the route answers 400), else the ids in the order given, an id past {@link PERSON_ID_MAX} dropped,
 * as the profiles repository drops one, since no stored row can have it.
 */
export function parsePersonIds(value: string, max: number): number[] | null
{
	const parts = value.split(",");
	if (parts.length > max || !PERSON_IDS.test(value)) return null;
	return parts.map(Number).filter((id) => id <= PERSON_ID_MAX);
}

/**
 * Every player a game names, sorted and without repeats (S209 AC 10): each play's batter and pitcher and
 * each box score batter and pitcher. The name links shown together pass it as their `roster`, so they ask
 * the profiles route for the game's players in one request rather than one each.
 */
export function gamePersonIds(game: Pick<GameSnapshot, "boxscore"> & { plays: readonly Pick<GameSnapshot["plays"][number], "matchup">[] }): number[]
{
	const ids = new Set<number>();
	for (const play of game.plays)
	{
		ids.add(play.matchup.batter.id);
		ids.add(play.matchup.pitcher.id);
	}
	for (const team of [game.boxscore?.teams.away, game.boxscore?.teams.home])
	{
		for (const batter of team?.batting ?? []) ids.add(batter.id);
		for (const pitcher of team?.pitching ?? []) ids.add(pitcher.id);
	}
	return [...ids].sort((a, b) => a - b);
}
