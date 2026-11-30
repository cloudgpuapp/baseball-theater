/**
 * Law L19 (docs/v3/LAWS.md; S262; owner, 2026-11-28: "Yes, make it a law (Recommended)"): every request BT sends to an
 * MLB or Baseball Savant host goes through `withBtUserAgent`, so it says `BT_USER_AGENT`, and a refusal (401, 403, 451:
 * `REFUSAL_STATUSES`) is never retried or rerouted. S254 built both; its grader proves them only at S254's commit, so
 * this test holds every later commit to them, in two halves:
 *
 * - **No direct fetch outside the wrapper** (S262 AC 2): every non-test `.ts` file under `functions/src/` (where every MLB
 *   and Savant request is made: CLAUDE.md keeps `packages/*` free of I/O, and law P3 keeps the web app off MLB) is read
 *   as a syntax tree, and every use of the global `fetch` (a call, a use as a value, a shorthand `{ fetch }`, or `fetch`
 *   read off `globalThis`, `self` or `window`) must be the argument of `withBtUserAgent(` in the same expression, or sit
 *   in a file {@link NOT_MLB} names with the hosts it calls. The syntax tree, not a regular expression, decides what is
 *   code: a comment or a string is recognised where it starts, so the `//` in `"https://statsapi.mlb.com/"` can't hide a
 *   call later on its line, and an apostrophe in a comment can't open a string.
 * - **No retry or reroute of a refusal** (S262 AC 3): `PoliteFetch` (as the backfill builds it, inside the client),
 *   `HttpMlbStatsClient` through S254's per-method table (`test/mlb-request-table.ts`) and the recorder's two fetches
 *   are each answered every refusal status, and send no URL twice and no more requests than a plain 404 makes them.
 *
 * A new file that calls `fetch` directly must be placed, wrapped or listed with why, as S254's method table makes a new
 * client method be placed.
 */
import {
	mkdtemp, readdir, readFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import {
	afterEach, describe, expect, it, vi,
} from "vitest";
import { PoliteFetch } from "../../services/polite-fetch.js";
import type { Clock } from "../../services/polite-fetch.js";
import { recordEndpoints, recordSearch } from "../../services/recorder.js";
import {
	REQUEST_METHODS, sendRow, sentBy,
} from "../../test/mlb-request-table.js";
import type { SentRequest } from "../../test/mlb-request-table.js";
import {
	graphContentRequest, HttpMlbStatsClient, seasonsUrl,
} from "./mlb.js";
import { BT_USER_AGENT, REFUSAL_STATUSES } from "./user-agent.js";

/** `functions/src/`, whose files the law reads. */
const SRC = fileURLToPath(new URL("../..", import.meta.url));

/**
 * The files under `functions/src/` (paths from there) that use the global `fetch` directly and make no MLB or Savant
 * request with it, each with the hosts it calls and why. A file here that names an MLB or Savant host in a string fails
 * the law, so a listed file can't start calling MLB.
 */
export const NOT_MLB: Record<string, { hosts: string;
	why: string }> = {
	"services/polite-fetch.ts": {
		hosts: "MLB's, only through HttpMlbStatsClient",
		why: "the backfill hands its paced fetch to HttpMlbStatsClient as fetchImpl, which wraps it in withBtUserAgent (S254), so every request it sends already names BT",
	},
	"scripts/backfill.ts": {
		hosts: "Neon's API (console.neon.tech); MLB's only through HttpMlbStatsClient",
		why: "its global fetch goes to the backfill target check's Neon lookup; MLB is reached through PoliteFetch inside HttpMlbStatsClient, which wraps it",
	},
	"adapters/logto/admin.ts": {
		hosts: "Logto (the identity provider's token and management API)",
		why: "BT's own identity tenant, not MLB",
	},
	"adapters/logto/identity.ts": {
		hosts: "Logto (the identity provider's JWKS)",
		why: "BT's own identity tenant, not MLB",
	},
	"adapters/http/chadwick-register.ts": {
		hosts: "GitHub (the Chadwick Bureau register)",
		why: "the player ID register is published on GitHub, not by MLB",
	},
	"adapters/cloudflare/edge-cache-purger.ts": {
		hosts: "Cloudflare's API (api.cloudflare.com)",
		why: "purges BT's own edge cache",
	},
	"handlers/account-harness.ts": {
		hosts: "BT's own API, on localhost in tests",
		why: "a test harness asking the account routes it serves itself",
	},
	"scripts/deploy-cleanup-previews.ts": {
		hosts: "GitHub's API (api.github.com)",
		why: "reads a pull request's state to clean up its preview deployment",
	},
	"scripts/db-copy-baseball.ts": {
		hosts: "Neon's API (console.neon.tech)",
		why: "copies baseball data between BT's own database branches",
	},
	"scripts/deploy-apis.ts": {
		hosts: "Cloudflare's API and Neon's API",
		why: "hands the global fetch on, as a shorthand { fetch }, to the deploy bootstrap's Cloudflare and Neon clients",
	},
};

/** Where an MLB or Savant host shows in a string: MLB's own domain, its API and image hosts, and Baseball Savant. */
const MLB_HOST = /mlb\.com|mlbinfra\.com|mlbstatic\.com|baseballsavant/;

/** The global objects `fetch` can be read off: `globalThis` everywhere, `self` in Workers, `window` in a browser. */
const GLOBAL_OBJECTS = new Set(["globalThis", "self", "window"]);

/** One use of the global `fetch` in a file: its line, its code and whether `withBtUserAgent` wraps it. */
export type FetchUse = { line: number;
	code: string;
	wrapped: boolean };

/** Whether `node` lies inside a type (`typeof fetch`, `Parameters<typeof fetch>`), which names fetch but sends nothing. */
function inType(node: ts.Node): boolean
{
	for (let at: ts.Node | undefined = node.parent; at; at = at.parent)
	{
		if (at.kind >= ts.SyntaxKind.FirstTypeNode && at.kind <= ts.SyntaxKind.LastTypeNode) return true;
	}
	return false;
}

/**
 * Whether an identifier `fetch` refers to the global: not a name being declared (a `fetch(request)` handler, a `fetch:`
 * property, a parameter, a variable) or read off another object (`this.fetch`, `options.fetch`), and not inside a type.
 * A shorthand property `{ fetch }` is a use: it hands the global on.
 */
function isGlobalReference(node: ts.Identifier): boolean
{
	const parent = node.parent;
	if (ts.isShorthandPropertyAssignment(parent)) return true;
	if ("name" in parent && parent.name === node) return false;
	if ("propertyName" in parent && parent.propertyName === node) return false;
	// `typeof fetch === "function"` asks whether the global exists; it sends nothing.
	if (ts.isTypeOfExpression(parent) || ts.isQualifiedName(parent) || ts.isLabeledStatement(parent) || ts.isBreakOrContinueStatement(parent)) return false;
	return !inType(node);
}

/** `globalThis.fetch`, `self["fetch"]` and the like: `fetch` read off a global object by a dot or a literal bracket. */
function isGlobalMember(node: ts.Node): boolean
{
	if (ts.isPropertyAccessExpression(node)) return ts.isIdentifier(node.expression) && GLOBAL_OBJECTS.has(node.expression.text) && node.name.text === "fetch";
	if (ts.isElementAccessExpression(node))
	{
		const key = node.argumentExpression;
		return ts.isIdentifier(node.expression) && GLOBAL_OBJECTS.has(node.expression.text)
			&& (ts.isStringLiteral(key) || ts.isNoSubstitutionTemplateLiteral(key)) && key.text === "fetch";
	}
	return false;
}

/**
 * Whether `use` is (inside) an argument of a `withBtUserAgent(…)` call in the same expression: walking up from it reaches
 * that call through its argument before any block, so `withBtUserAgent((input, init) => fetch(input, init))` is wrapped
 * and a `fetch` in a function body (`{ return fetch(…); }`) or another statement is not.
 */
function isWrapped(use: ts.Node): boolean
{
	let child = use;
	for (let at: ts.Node | undefined = use.parent; at && !ts.isBlock(at) && !ts.isSourceFile(at); at = at.parent)
	{
		if (ts.isCallExpression(at) && ts.isIdentifier(at.expression) && at.expression.text === "withBtUserAgent" && at.arguments.some((a) => a === child)) return true;
		child = at;
	}
	return false;
}

/** Parses a file's text as TypeScript (`fileName` only picks TSX for a `.tsx`). */
function parse(fileName: string, text: string): ts.SourceFile
{
	return ts.createSourceFile(fileName, text, ts.ScriptTarget.Latest, true, fileName.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
}

/** Every use of the global `fetch` in a file's text, in one in-order walk of its syntax tree. */
export function fetchUses(fileName: string, text: string): FetchUse[]
{
	const file = parse(fileName, text);
	const uses: FetchUse[] = [];
	const visit = (node: ts.Node): void =>
	{
		if (isGlobalMember(node) || (ts.isIdentifier(node) && node.text === "fetch" && isGlobalReference(node)))
		{
			uses.push({
				line: file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1,
				code: node.getText(file),
				wrapped: isWrapped(node),
			});
			return;
		}
		ts.forEachChild(node, visit);
	};
	visit(file);
	return uses;
}

/** The string and template literal texts in a file that name an MLB or Savant host (comments are not literals). */
export function mlbHostsNamed(fileName: string, text: string): string[]
{
	const found: string[] = [];
	const visit = (node: ts.Node): void =>
	{
		if (ts.isStringLiteralLike(node) || ts.isTemplateLiteralToken(node))
		{
			if (MLB_HOST.test(node.text)) found.push(node.text);
		}
		ts.forEachChild(node, visit);
	};
	visit(parse(fileName, text));
	return found;
}

/**
 * What breaks law L19's first half in one file (`file` a path from `functions/src/`): each unwrapped use of the global
 * `fetch` in a file `notMlb` doesn't list, and, in a listed file, each string naming an MLB or Savant host.
 */
export function lawBreaks(file: string, text: string, notMlb: Record<string, unknown> = NOT_MLB): string[]
{
	if (file in notMlb) return mlbHostsNamed(file, text).map((host) => `${file}: listed in NOT_MLB but names an MLB or Savant host, "${host}"`);
	return fetchUses(file, text)
		.filter((use) => !use.wrapped)
		.map((use) => `${file}:${use.line}: ${use.code} is the global fetch outside withBtUserAgent, in a file NOT_MLB doesn't list`);
}

/** Every non-test `.ts` file under `functions/src/`, as paths from there with `/` separators. */
async function sourceFiles(dir = SRC): Promise<string[]>
{
	const entries = await readdir(dir, {
		withFileTypes: true,
	});
	const nested = await Promise.all(entries.map(async (entry) =>
	{
		const full = path.join(dir, entry.name);
		if (entry.isDirectory()) return sourceFiles(full);
		return entry.name.endsWith(".ts") && !entry.name.endsWith(".test.ts") ? [path.relative(SRC, full).split(path.sep).join("/")] : [];
	}));
	return nested.flat().sort();
}

describe("law L19: no direct fetch to MLB outside withBtUserAgent (S262 AC 2)", () =>
{
	it("S262 AC 2: no non-test file under functions/src/ uses the global fetch outside withBtUserAgent unless NOT_MLB lists it, and no listed file names an MLB or Savant host", async () =>
	{
		const files = await sourceFiles();
		expect(files.length).toBeGreaterThan(100);
		const breaks: string[] = [];
		for (const file of files) breaks.push(...lawBreaks(file, await readFile(path.join(SRC, file), "utf8")));
		expect(breaks).toEqual([]);
	});

	it("S262 AC 2: every NOT_MLB entry is a file that still uses the global fetch, with its hosts and why", async () =>
	{
		for (const [file, entry] of Object.entries(NOT_MLB))
		{
			const uses = fetchUses(file, await readFile(path.join(SRC, file), "utf8"));
			expect(uses.length, file).toBeGreaterThan(0);
			expect(entry.hosts.length, file).toBeGreaterThan(0);
			expect(entry.why.length, file).toBeGreaterThan(0);
		}
	});

	it("S262 AC 2: the files that call MLB wrap every use (HttpMlbStatsClient, the recorder, the User-Agent check)", async () =>
	{
		for (const file of ["adapters/http/mlb.ts", "services/recorder.ts", "scripts/check-user-agent.ts"])
		{
			const uses = fetchUses(file, await readFile(path.join(SRC, file), "utf8"));
			expect(file in NOT_MLB, file).toBe(false);
			expect(uses.length, file).toBeGreaterThan(0);
			expect(uses.every((use) => use.wrapped), file).toBe(true);
		}
	});

	it.each([
		["a call", "fetch(\"https://statsapi.mlb.com/api/v1/sports\");"],
		["a use as a value", "const options: { fetch?: typeof fetch } = {};\n(options.fetch ?? fetch)(\"https://statsapi.mlb.com/api/v1/sports\");"],
		["globalThis.fetch", "globalThis.fetch(\"https://statsapi.mlb.com/api/v1/sports\");"],
		["self.fetch", "self.fetch(\"https://statsapi.mlb.com/api/v1/sports\");"],
		["window.fetch", "window.fetch(\"https://statsapi.mlb.com/api/v1/sports\");"],
		["globalThis[\"fetch\"]", "globalThis[\"fetch\"](\"https://statsapi.mlb.com/api/v1/sports\");"],
		["self[\"fetch\"]", "self[\"fetch\"](\"https://statsapi.mlb.com/api/v1/sports\");"],
		["a shorthand property handed on", "declare function send(o: object): void;\nsend({ fetch });"],
		["a value kept under another name", "const send = fetch;\nsend(\"https://statsapi.mlb.com/api/v1/sports\");"],
		["a call inside a template's expression", 'const s = `${await fetch("https://statsapi.mlb.com/api/v1/sports")}`;'],
		["a string's // on the same line", "const u = \"https://statsapi.mlb.com/api/v1/sports\"; fetch(u)"],
		["a comment's apostrophe before a call", "// don't fetch(x)\nfetch(\"https://statsapi.mlb.com/api/v1/sports\");"],
		["a fetch in a function body passed to the wrapper", "declare function withBtUserAgent(f: typeof fetch): typeof fetch;\nwithBtUserAgent(async (input, init) =>\n{\n\treturn fetch(\"https://statsapi.mlb.com/api/v1/sports\");\n});"],
	])("S262 AC 2: a planted %s in an unlisted file breaks the law", (_case, text) =>
	{
		expect(lawBreaks("services/planted.ts", text)).not.toEqual([]);
	});

	it.each([
		["the request inside the wrapper", "const send = withBtUserAgent((input, init) => fetch(input, init));\nawait send(\"https://statsapi.mlb.com/api/v1/sports\");"],
		["the default the client builds", "this.fetchImpl = withBtUserAgent(options.fetchImpl ?? ((input, init) => fetch(input, init)));"],
		["a Durable Object's handler", "export class Hub\n{\n\tfetch(request: Request): Promise<Response>\n\t{\n\t\treturn Promise.resolve(new Response(request.url));\n\t}\n}"],
		["an option's type", "export type Options = { fetch?: typeof fetch };"],
		["a member read off another object", "declare const options: { fetch: typeof fetch };\noptions.fetch(\"https://statsapi.mlb.com/api/v1/sports\");\nclass A\n{\n\tfetch = options.fetch;\n\tgo(): Promise<Response>\n\t{\n\t\treturn this.fetch(\"https://statsapi.mlb.com/api/v1/sports\");\n\t}\n}"],
		["a commented-out call", "// fetch(\"https://statsapi.mlb.com/\")"],
		["a comment's apostrophe alone", "// don't fetch(x)"],
		["a job name", "const scope = { job: \"fetch\" };"],
		["a template's text", "const id = 1;\nconst label = `fetch ${id}`;"],
		["a runtime typeof check", "export const hasFetch = typeof fetch === \"function\";"],
		["fetch in parameter types", "function f(input: Parameters<typeof fetch>[0]): void\n{\n\tvoid input;\n}"],
	])("S262 AC 2: %s in an unlisted file keeps the law", (_case, text) =>
	{
		expect(lawBreaks("services/planted.ts", text)).toEqual([]);
	});

	it("S262 AC 2: a listed file that names an MLB or Savant host breaks the law, and one that doesn't keeps it", () =>
	{
		expect(lawBreaks("services/polite-fetch.ts", "fetch(\"https://baseballsavant.mlb.com/gf?game_pk=1\");")).toEqual([
			"services/polite-fetch.ts: listed in NOT_MLB but names an MLB or Savant host, \"https://baseballsavant.mlb.com/gf?game_pk=1\"",
		]);
		expect(lawBreaks("services/polite-fetch.ts", "const host = `bdfed.stitch.mlbinfra.com/${1}`;")).not.toEqual([]);
		expect(lawBreaks("services/polite-fetch.ts", "fetch(\"https://api.github.com/repos\");\n// statsapi.mlb.com is reached only through the client")).toEqual([]);
	});

	it("S262 AC 2: a break names the file, its line and the code", () =>
	{
		expect(lawBreaks("services/planted.ts", "const a = 1;\nvoid a;\nself[\"fetch\"](\"https://statsapi.mlb.com/api/v1/sports\");")).toEqual([
			"services/planted.ts:3: self[\"fetch\"] is the global fetch outside withBtUserAgent, in a file NOT_MLB doesn't list",
		]);
	});
});

/** A fake fetch answering `statuses` in turn (the last one from then on) and keeping each request, as `sentBy` does. */
function answering(...statuses: number[]): { fetchImpl: typeof fetch;
	sent: SentRequest[] }
{
	const sent: SentRequest[] = [];
	return {
		sent,
		fetchImpl: async (input, init) =>
		{
			sent.push({
				url: String(input),
				headers: new Headers(init?.headers),
			});
			return new Response("{}", {
				status: statuses[Math.min(sent.length, statuses.length) - 1],
			});
		},
	};
}

/**
 * The law's second half for one sender: answered a refusal, it asked no URL twice and no more requests than the same
 * call answered a plain 404, every one naming BT. Throws (an `expect` failure) otherwise.
 */
function expectNoRetry(refused: SentRequest[], plain: SentRequest[], label: string): void
{
	const urls = refused.map((request) => request.url);
	expect(urls.length, label).toBeGreaterThan(0);
	expect(new Set(urls).size, `${label}: a URL asked twice`).toBe(urls.length);
	expect(urls.length, `${label}: more requests than a 404 makes`).toBeLessThanOrEqual(plain.length);
	for (const request of refused) expect(request.headers.get("user-agent"), label).toBe(BT_USER_AGENT);
}

/** A clock whose sleeps pass at once, so a back-off costs no real time. */
function instantClock(): Clock
{
	let t = 0;
	return {
		now: () => t,
		sleep: async (ms) =>
		{
			t += ms;
		},
	};
}

/** The client as the backfill builds it: `PoliteFetch`'s paced fetch inside `HttpMlbStatsClient`, over `fetchImpl`. */
function politeClient(fetchImpl: typeof fetch): HttpMlbStatsClient
{
	const polite = new PoliteFetch({
		today: "2026-09-05",
		fetchImpl,
		clock: instantClock(),
	});
	return new HttpMlbStatsClient({
		fetchImpl: polite.fetch,
	});
}

/** Each recorder call, sent through `fetchImpl` into a new temporary folder (refused or not, its rejection is expected). */
const RECORDER_CALLS: Record<string, (fetchImpl: typeof fetch) => Promise<unknown>> = {
	recordEndpoints: async (fetchImpl) => recordEndpoints([
		{
			name: "graphql-content-1",
			...graphContentRequest(1),
		},
		{
			name: "seasons-2027",
			url: seasonsUrl(2027),
		},
	], await mkdtemp(path.join(tmpdir(), "bt-l19-")), {
		fetchImpl,
	}),
	recordSearch: async (fetchImpl) => recordSearch("walk-off", await mkdtemp(path.join(tmpdir(), "bt-l19-search-")), {
		fetchImpl,
	}),
};

describe("law L19: a refusal is never retried or rerouted (S262 AC 3)", () =>
{
	afterEach(() =>
	{
		vi.restoreAllMocks();
	});

	const refusals = [...REFUSAL_STATUSES];

	it("S262 AC 3: the refusals are 401, 403 and 451", () =>
	{
		expect(refusals.sort()).toEqual([401, 403, 451]);
	});

	it.each(refusals)("S262 AC 3: PoliteFetch, as the backfill builds it, answers a %i after one request", async (status) =>
	{
		vi.spyOn(console, "warn").mockImplementation(() => undefined);
		const plain = answering(404);
		await sendRow(REQUEST_METHODS.fetchSchedule!, politeClient(plain.fetchImpl));
		const refused = answering(status);
		await sendRow(REQUEST_METHODS.fetchSchedule!, politeClient(refused.fetchImpl));
		expect(refused.sent).toHaveLength(1);
		expectNoRetry(refused.sent, plain.sent, `PoliteFetch ${status}`);
	});

	it("S262 AC 3: PoliteFetch's 429 control row does retry, and the check sees it", async () =>
	{
		const plain = answering(404);
		await sendRow(REQUEST_METHODS.fetchSchedule!, politeClient(plain.fetchImpl));
		const throttled = answering(429, 200);
		await sendRow(REQUEST_METHODS.fetchSchedule!, politeClient(throttled.fetchImpl));
		expect(throttled.sent).toHaveLength(2);
		expect(() => expectNoRetry(throttled.sent, plain.sent, "PoliteFetch 429")).toThrow();
	});

	it.each(refusals)("S262 AC 3: every HttpMlbStatsClient method in S254's table, answered a %i, asks no URL twice and nothing a 404 doesn't", async (status) =>
	{
		vi.spyOn(console, "warn").mockImplementation(() => undefined);
		for (const [name, row] of Object.entries(REQUEST_METHODS))
		{
			const plain = sentBy(404);
			await sendRow(row, new HttpMlbStatsClient({
				fetchImpl: plain.fetchImpl,
			}));
			const refused = sentBy(status);
			await sendRow(row, new HttpMlbStatsClient({
				fetchImpl: refused.fetchImpl,
			}));
			expectNoRetry(refused.sent, plain.sent, `${name} ${status}`);
		}
	});

	it.each(refusals)("S262 AC 3: the recorder's two fetches (recordEndpoints, recordSearch), answered a %i, ask once and stop", async (status) =>
	{
		vi.spyOn(console, "warn").mockImplementation(() => undefined);
		for (const [name, call] of Object.entries(RECORDER_CALLS))
		{
			const plain = sentBy(404);
			await call(plain.fetchImpl).catch(() => undefined);
			const refused = sentBy(status);
			await expect(call(refused.fetchImpl), name).rejects.toThrow(String(status));
			expect(refused.sent, name).toHaveLength(1);
			expectNoRetry(refused.sent, plain.sent, `${name} ${status}`);
		}
	});

	it("S262 AC 3: control: the check fails on a fetch that retries a 403 once", async () =>
	{
		vi.spyOn(console, "warn").mockImplementation(() => undefined);
		const retrying = (fetchImpl: typeof fetch): typeof fetch => async (input, init) =>
		{
			const response = await fetchImpl(input, init);
			return response.status === 403 ? fetchImpl(input, init) : response;
		};
		const plain = sentBy(404);
		await sendRow(REQUEST_METHODS.fetchSchedule!, new HttpMlbStatsClient({
			fetchImpl: retrying(plain.fetchImpl),
		}));
		const refused = sentBy(403);
		await sendRow(REQUEST_METHODS.fetchSchedule!, new HttpMlbStatsClient({
			fetchImpl: retrying(refused.fetchImpl),
		}));
		expect(refused.sent).toHaveLength(2);
		expect(() => expectNoRetry(refused.sent, plain.sent, "retrying 403")).toThrow();
	});
});
