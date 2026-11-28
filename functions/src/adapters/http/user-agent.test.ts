import {
	afterEach, describe, expect, it, vi,
} from "vitest";
import { BT_USER_AGENT, withBtUserAgent } from "./user-agent.js";

type Sent = { url: string;
	headers: Headers };

/** A fake fetch answering `status` to every request and keeping what each one sent. */
function recording(status = 200): { fetchImpl: typeof fetch;
	sent: Sent[] }
{
	const sent: Sent[] = [];
	return {
		sent,
		fetchImpl: async (input, init) =>
		{
			sent.push({
				url: String(input instanceof Request ? input.url : input),
				headers: new Headers(init?.headers),
			});
			return new Response("{}", {
				status,
			});
		},
	};
}

afterEach(() =>
{
	vi.restoreAllMocks();
});

describe("withBtUserAgent (S254)", () =>
{
	it("S254 AC 1: sends BT's User-Agent and keeps the caller's headers given as an object", async () =>
	{
		const { fetchImpl, sent } = recording();
		await withBtUserAgent(fetchImpl)("https://statsapi.mlb.com/api/v1/seasons/2025?sportId=1", {
			headers: {
				"accept": "application/json",
				"x-client-name": "mlb",
			},
		});
		expect(sent).toHaveLength(1);
		expect(sent[0]!.headers.get("user-agent")).toBe(BT_USER_AGENT);
		expect(sent[0]!.headers.get("accept")).toBe("application/json");
		expect(sent[0]!.headers.get("x-client-name")).toBe("mlb");
	});

	it("S254 AC 1: keeps the caller's headers given as a Headers, and sends it with no headers at all", async () =>
	{
		const { fetchImpl, sent } = recording();
		const wrapped = withBtUserAgent(fetchImpl);
		const given = new Headers({
			"accept": "image/svg+xml",
			"content-type": "application/json",
		});
		await wrapped("https://baseballsavant.mlb.com/site-core/images/fields/4169.svg", {
			headers: given,
		});
		await wrapped("https://baseballsavant.mlb.com/gf?game_pk=823823");
		expect(sent.map((s) => s.headers.get("user-agent"))).toEqual([BT_USER_AGENT, BT_USER_AGENT]);
		expect(sent[0]!.headers.get("accept")).toBe("image/svg+xml");
		expect(sent[0]!.headers.get("content-type")).toBe("application/json");
		// The caller's own Headers object is not changed under it.
		expect(given.get("user-agent")).toBeNull();
	});

	it("S254 AC 1: sends one identity: a caller's own User-Agent is replaced, never sent beside or instead of BT's", async () =>
	{
		const { fetchImpl, sent } = recording();
		await withBtUserAgent(fetchImpl)("https://www.mlb.com/apps/player-of-the-game/game/json/winners/823823.json", {
			headers: [["User-Agent", "Something else"]],
		});
		expect(sent[0]!.headers.get("user-agent")).toBe(BT_USER_AGENT);
	});

	it("S254 AC 1: keeps a Request's own headers when no init headers are given", async () =>
	{
		const { fetchImpl, sent } = recording();
		await withBtUserAgent(fetchImpl)(new Request("https://statsapi.mlb.com/api/v1/sports", {
			headers: {
				accept: "application/json",
			},
		}));
		expect(sent[0]!.headers.get("accept")).toBe("application/json");
		expect(sent[0]!.headers.get("user-agent")).toBe(BT_USER_AGENT);
	});

	it.each([401, 403, 451])("S254 AC 3: answers a %i as it is, asking once, and logs one upstream-refused line", async (status) =>
	{
		const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
		const { fetchImpl, sent } = recording(status);
		const response = await withBtUserAgent(fetchImpl)("https://statsapi.mlb.com/api/v1/schedule?sportId=1&date=2025-09-28");
		expect(response.status).toBe(status);
		expect(sent).toHaveLength(1);
		expect(warn.mock.calls).toEqual([[{
			event: "upstream-refused",
			host: "statsapi.mlb.com",
			status,
			path: "/api/v1/schedule",
		}]]);
	});

	it("S254 AC 3: two refusals from one host through one wrapper log one line; one from each of two hosts log two", async () =>
	{
		const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
		const { fetchImpl } = recording(403);
		const wrapped = withBtUserAgent(fetchImpl);
		await wrapped("https://statsapi.mlb.com/api/v1/seasons/2025?sportId=1");
		await wrapped("https://statsapi.mlb.com/api/v1/standings?leagueId=103,104&season=2025");
		expect(warn).toHaveBeenCalledTimes(1);
		await wrapped("https://baseballsavant.mlb.com/gf?game_pk=823823");
		expect(warn).toHaveBeenCalledTimes(2);
		expect(warn.mock.calls.map(([line]) => (line as { host: string }).host)).toEqual(["statsapi.mlb.com", "baseballsavant.mlb.com"]);
	});

	it("S254 AC 3: each wrapper instance logs a host's refusal once of its own", async () =>
	{
		const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
		const { fetchImpl } = recording(451);
		await withBtUserAgent(fetchImpl)("https://statsapi.mlb.com/api/v1/sports");
		await withBtUserAgent(fetchImpl)("https://statsapi.mlb.com/api/v1/sports");
		expect(warn).toHaveBeenCalledTimes(2);
	});

	it("S254 AC 3: logs nothing for an answer that is not a refusal (200, 404, 429, 500)", async () =>
	{
		const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
		for (const status of [200, 404, 429, 500])
		{
			const { fetchImpl } = recording(status);
			const response = await withBtUserAgent(fetchImpl)("https://statsapi.mlb.com/api/v1/sports");
			expect(response.status).toBe(status);
		}
		expect(warn).not.toHaveBeenCalled();
	});
});
