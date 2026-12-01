import {
	describe, expect, it,
} from "vitest";
import { entitlementsForTier, PATRON_TIERS } from "./entitlements.js";
import type { PlayerIds, StatsProvider } from "./player-links.js";
import {
	effectiveStatsProvider, gamePersonIds, mlbVideoPageUrl, PERSON_ID_MAX, playerHeadshotUrl, playerProfileUrl, STATS_PROVIDERS,
} from "./player-links.js";
import type { GameSnapshot } from "./types.js";

/**
 * Javier Assad (MLBAM 665871), who pitched in the 823823 fixture game: his ids as the Chadwick
 * register records them (`fixtures/chadwick-register-823823.csv`).
 */
const ASSAD: PlayerIds = {
	mlbam: 665871,
	fangraphs: "21741",
	bbref: "assadja01",
};

describe("playerProfileUrl (S209 AC 2)", () =>
{
	// Each expected URL was opened on the live site once (2026-11-27): MLB.com and Savant redirect to the
	// player's slugged page, Baseball-Reference answers his page; FanGraphs answers automated clients with
	// a bot check, so its expected value is its long-standing player-id address.
	it.each<[StatsProvider, string]>([
		["mlb", "https://www.mlb.com/player/665871"],
		["savant", "https://baseballsavant.mlb.com/savant-player/665871"],
		["fangraphs", "https://www.fangraphs.com/statss.aspx?playerid=21741"],
		["bbref", "https://www.baseball-reference.com/players/a/assadja01.shtml"],
	])("S209 AC 2: %s is built from ids alone", (provider, url) =>
	{
		expect(playerProfileUrl(provider, ASSAD)).toBe(url);
	});

	it("S209 AC 2: a player with no FanGraphs or Baseball-Reference id links to neither", () =>
	{
		const unknown = {
			...ASSAD,
			fangraphs: null,
			bbref: null,
		};
		expect(playerProfileUrl("fangraphs", unknown)).toBeNull();
		expect(playerProfileUrl("bbref", unknown)).toBeNull();
		expect(playerProfileUrl("mlb", unknown)).toBe("https://www.mlb.com/player/665871");
		expect(playerProfileUrl("savant", unknown)).toBe("https://baseballsavant.mlb.com/savant-player/665871");
	});

	it("S209 AC 2: no URL carries a name, so a renamed player's link still works", () =>
	{
		for (const provider of STATS_PROVIDERS) expect(playerProfileUrl(provider, ASSAD)).not.toMatch(/javier|assad-/i);
	});
});

describe("mlbVideoPageUrl (S253 AC 1)", () =>
{
	it("S253 AC 1: a real slug from the content feed is its clip's page on MLB.com", () =>
	{
		expect(mlbVideoPageUrl("conforto-clubs-cubs-200th-homer-in-close-win")).toBe("https://www.mlb.com/video/conforto-clubs-cubs-200th-homer-in-close-win");
		expect(mlbVideoPageUrl("abs-challenge-2026-09-05-9")).toBe("https://www.mlb.com/video/abs-challenge-2026-09-05-9");
	});

	it("S253 AC 1: an empty or missing slug has no page", () =>
	{
		expect(mlbVideoPageUrl("")).toBeNull();
		expect(mlbVideoPageUrl(undefined)).toBeNull();
		expect(mlbVideoPageUrl(null)).toBeNull();
	});

	it("S253 AC 1: a slug of hyphens alone, or one starting with a hyphen, names no clip, so it has no page", () =>
	{
		for (const slug of ["-", "---", "-clip"]) expect(mlbVideoPageUrl(slug), slug).toBeNull();
		expect(mlbVideoPageUrl("a-")).toBe("https://www.mlb.com/video/a-");
	});

	it("S253 AC 1: an uppercase slug is not MLB's form, so it has no page", () =>
	{
		expect(mlbVideoPageUrl("Conforto-Clubs")).toBeNull();
	});

	it("S253 AC 1: a slug with a / or ? would point elsewhere, so it has no page", () =>
	{
		expect(mlbVideoPageUrl("../news/other")).toBeNull();
		expect(mlbVideoPageUrl("a/b")).toBeNull();
		expect(mlbVideoPageUrl("clip?autoplay=1")).toBeNull();
	});

	it("S253 AC 1: any other character (a space, #, %, a dot, a non-ASCII letter) has no page", () =>
	{
		for (const slug of ["a b", "a#b", "a%2Fb", "a.b", "café", "a_b", " clip"]) expect(mlbVideoPageUrl(slug), slug).toBeNull();
	});
});

describe("playerHeadshotUrl (S267 AC 5)", () =>
{
	it("S267 AC 5: builds the player's headshot on MLB's image server from MLB's person id", () =>
	{
		// This address answered 200 with a JPEG on 2026-11-29 (Ryan Gusto, the live fixture's pitcher).
		expect(playerHeadshotUrl(687473)).toBe("https://img.mlbstatic.com/mlb-photos/image/upload/d_people:generic:headshot:67:current.png/w_120,q_auto:best/v1/people/687473/headshot/67/current");
		expect(playerHeadshotUrl(PERSON_ID_MAX)).toContain(`/people/${PERSON_ID_MAX}/headshot/`);
	});

	it("S267 AC 5: id 0, what mapAtBat writes for a player MLB left out, has no headshot", () =>
	{
		expect(playerHeadshotUrl(0)).toBeNull();
	});

	it("S267 AC 5: a negative id has no headshot", () =>
	{
		expect(playerHeadshotUrl(-1)).toBeNull();
		expect(playerHeadshotUrl(-687473)).toBeNull();
	});

	it("S267 AC 5: an id that isn't an integer (a fraction, NaN, Infinity, past the safe range) has no headshot", () =>
	{
		for (const id of [1.5, Number.NaN, Number.POSITIVE_INFINITY, Number.MAX_SAFE_INTEGER + 1]) expect(playerHeadshotUrl(id), String(id)).toBeNull();
	});
});

describe("effectiveStatsProvider (S209 AC 9)", () =>
{
	it.each(STATS_PROVIDERS)("S209 AC 9: a patron's saved %s is used", (provider) =>
	{
		expect(effectiveStatsProvider({
			statsProvider: provider,
		}, entitlementsForTier("Backer"))).toBe(provider);
	});

	it("S209 AC 9: without the entitlement (a lapsed pledge, signed out) it is MLB.com", () =>
	{
		expect(effectiveStatsProvider({
			statsProvider: "fangraphs",
		}, entitlementsForTier("none"))).toBe("mlb");
		expect(effectiveStatsProvider({
			statsProvider: "savant",
		}, null)).toBe("mlb");
		expect(effectiveStatsProvider({
			statsProvider: "bbref",
		}, {
			statsProviderChoice: false,
		})).toBe("mlb");
	});

	it("S209 AC 9: every patron tier may choose, none may not", () =>
	{
		for (const tier of PATRON_TIERS) expect(entitlementsForTier(tier).statsProviderChoice).toBe(tier !== "none");
	});
});

describe("gamePersonIds (S209 AC 3)", () =>
{
	it("S209 AC 3: every batter and pitcher of the plays and the box score, once, sorted", () =>
	{
		const play = (batter: number, pitcher: number) => ({
			matchup: {
				batter: {
					id: batter,
				},
				pitcher: {
					id: pitcher,
				},
			},
		});
		const game = {
			plays: [play(30, 10), play(31, 10)],
			boxscore: {
				teams: {
					away: {
						batting: [{
							id: 30,
						}, {
							id: 32,
						}],
						pitching: [{
							id: 11,
						}],
					},
					home: {
						batting: [{
							id: 40,
						}],
					},
				},
				info: [],
			},
		} as unknown as Pick<GameSnapshot, "plays" | "boxscore">;
		expect(gamePersonIds(game)).toEqual([10, 11, 30, 31, 32, 40]);
		expect(gamePersonIds({
			plays: [],
		})).toEqual([]);
	});
});
