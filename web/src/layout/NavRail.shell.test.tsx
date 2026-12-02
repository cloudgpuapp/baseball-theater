/**
 * The menu's foot and More list in the real shell and routes (S285; shell-scoreboard A20), moved here
 * with what the site footer's shell test (S142, S154) checked once the footer went: no page ends in a
 * footer, a page that settles leaves nothing after `<main>`, the game page's open socket draws A13's Live
 * strip through the render prop's setter and it goes with the page, and every link the menu took over
 * from the footer opens a page a route serves. `serveApp` answers every page's requests from the
 * fixtures.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { MantineProvider } from "@mantine/core";
import { QueryClientProvider } from "@tanstack/react-query";
import {
	act, cleanup, render, screen, waitFor, within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
	MemoryRouter, useLocation, useNavigate,
} from "react-router-dom";
import {
	afterEach, beforeEach, describe, expect, it, vi,
} from "vitest";
import { createQueryClient } from "../api/queryClient.js";
import { AppRoutes } from "../routes.js";
import { DEV_SIGN_IN_TOKEN } from "../session/session.js";
import { SessionProvider } from "../session/SessionProvider.js";
import { setSessionToken } from "../session/token.js";
import { jsonResponse } from "../test/jsonResponse.js";
import { stubMeApi } from "../test/meApi.js";
import { AppShellLayout } from "./AppShellLayout.js";

const FIXTURES = join(dirname(fileURLToPath(import.meta.url)), "../../../fixtures");

/** `fixtures/game-823823-live.json` as BT serves it in its window, so the game page opens its socket. */
function liveGame(): unknown
{
	return {
		...JSON.parse(readFileSync(join(FIXTURES, "game-823823-live.json"), "utf8")),
		highlights: [],
		fetchedAt: "2026-09-05T20:57:20.000Z",
		windowMode: "active",
		version: 1,
	};
}

/** A fixture file, parsed. */
function read(name: string): Record<string, unknown>
{
	return JSON.parse(readFileSync(join(FIXTURES, name), "utf8")) as Record<string, unknown>;
}

const SERVED = {
	fetchedAt: "2026-09-05T20:57:20.000Z",
	windowMode: "cache",
	version: 1,
	lastChangedAt: "2026-09-05T20:57:20.000Z",
};

/**
 * Answers the API the way each page needs to settle: the session (`stubMeApi`), 2026-09-05's
 * schedule with an empty digest, games 744834 (final) and 823823 (live, in its window),
 * Standings, and an empty change log. Anything else stays pending.
 */
function serveApp(): void
{
	const me = stubMeApi();
	vi.stubGlobal("fetch", vi.fn((request: Request) =>
	{
		const path = new URL(request.url).pathname;
		if (path === "/api/v1/schedule") return Promise.resolve(jsonResponse({
			...read("schedule-2026-09-05.json"),
			...SERVED,
		}));
		if (path === "/api/v1/digest") return Promise.resolve(jsonResponse({
			date: "2026-09-05",
			items: [],
			windowMode: "cache",
		}));
		if (path === "/api/v1/games/744834") return Promise.resolve(jsonResponse({
			...read("game-744834.json"),
			...SERVED,
		}));
		if (path === "/api/v1/games/823823") return Promise.resolve(jsonResponse(liveGame()));
		if (path === "/api/v1/standings") return Promise.resolve(jsonResponse(read("standings-2026-09-05.json")));
		if (path === "/api/v1/releases") return Promise.resolve(jsonResponse({
			current: null,
			releases: [],
		}));
		return me(request);
	}));
}

/** The browser WebSocket, stood in: the test opens it by hand. */
class FakeWebSocket
{
	static opened: FakeWebSocket[] = [];
	onopen: ((event: unknown) => void) | null = null;
	onmessage: ((event: { data: unknown }) => void) | null = null;
	onclose: ((event: unknown) => void) | null = null;
	readonly close = vi.fn();

	constructor(readonly url: string)
	{
		FakeWebSocket.opened.push(this);
	}
}

/** Shows the router's path, and lets a test move it as a link would. */
function Path()
{
	const navigate = useNavigate();
	return (
		<>
			<output aria-label="path">{useLocation().pathname}</output>
			<button type="button" onClick={() => void navigate("/standings")}>to standings</button>
		</>
	);
}

function renderApp(path: string)
{
	return render(
		<MantineProvider>
			<QueryClientProvider client={createQueryClient()}>
				<SessionProvider>
					<MemoryRouter initialEntries={[path]}>
						<AppShellLayout>
							{(variant, setFooter) => <AppRoutes variant={variant} setFooter={setFooter} />}
						</AppShellLayout>
						<Path />
					</MemoryRouter>
				</SessionProvider>
			</QueryClientProvider>
		</MantineProvider>,
	);
}

/** Opens the drawer (the test's viewport is a phone's) and returns it. */
async function openDrawer(): Promise<HTMLElement>
{
	await userEvent.click(screen.getByRole("button", {
		name: "Open navigation",
	}));
	return screen.findByRole("dialog");
}

/** Nothing after `<main>`: no footer, no `contentinfo`, and no strip unless `strip`. */
function pageEnd(strip: boolean): void
{
	expect(screen.queryByRole("contentinfo")).toBeNull();
	expect(document.querySelector("footer")).toBeNull();
	const after = screen.getByRole("main").nextElementSibling;
	if (strip) expect(after).toBe(screen.getByTestId("footer-live-strip"));
	else expect(after).toBeNull();
}

beforeEach(() =>
{
	setSessionToken(null);
	serveApp();
	FakeWebSocket.opened = [];
	vi.stubGlobal("WebSocket", FakeWebSocket);
});

afterEach(() =>
{
	cleanup();
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});
describe("no footer, in the real routes (S285 AC 1)", () =>
{
	for (const [page, heading] of [["about", "About"], ["privacy", "Privacy policy"], ["terms", "Terms of use"], ["attributions", "Attributions"]] as const)
	{
		it(`S285 AC 1 ${page}: /${page} renders its heading in <main>, and nothing follows <main>`, async () =>
		{
			renderApp(`/${page}`);
			expect(await screen.findByRole("heading", {
				level: 1,
				name: heading,
			})).toBeInTheDocument();
			expect(screen.getByRole("main")).toContainElement(screen.getByRole("heading", {
				level: 1,
			}));
			pageEnd(false);
		});
	}

	it("S285 AC 1 change log: once the notes are in, nothing follows <main>", async () =>
	{
		renderApp("/changelog");
		expect(await screen.findByText("No release notes yet.")).toBeInTheDocument();
		pageEnd(false);
	});

	it("S285 AC 1 Settings: signed in, nothing follows <main> on Settings", async () =>
	{
		setSessionToken(DEV_SIGN_IN_TOKEN);
		renderApp("/settings");
		expect(await screen.findByRole("heading", {
			name: /settings/i,
		})).toBeInTheDocument();
		pageEnd(false);
	});

	it("S285 AC 1 deleted page: the account-deleted Settings page has nothing after <main> (A5)", async () =>
	{
		vi.stubGlobal("fetch", vi.fn(async (request: Request) => new URL(request.url).pathname === "/api/v1/me"
			? jsonResponse({
				error: "account_deleted",
			}, 401)
			: new Promise<Response>(() => undefined)));
		renderApp("/settings");
		expect(await screen.findByText("Your account and your data are deleted.")).toBeInTheDocument();
		pageEnd(false);
	});

	it("S285 AC 1 state channel: a live game page with its socket open ends in the strip; it goes when the socket closes, and on to Standings", async () =>
	{
		renderApp("/game/823823/live");
		// The lazy game chunk and the game's fetch come first, so this waits longer than the default second.
		await waitFor(() => expect(FakeWebSocket.opened).toHaveLength(1), {
			timeout: 5000,
		});
		expect(screen.queryByTestId("footer-live-strip")).toBeNull();
		await act(async () => FakeWebSocket.opened[0]!.onopen?.({}));
		expect(await screen.findByTestId("footer-live-strip")).toHaveTextContent("Live Data · Active");
		pageEnd(true);
		await act(async () => FakeWebSocket.opened[0]!.onclose?.({}));
		expect(screen.queryByTestId("footer-live-strip")).toBeNull();
		await act(async () => FakeWebSocket.opened[0]!.onopen?.({}));
		await userEvent.click(screen.getByRole("button", {
			name: "to standings",
		}));
		await waitFor(() => expect(screen.getByLabelText("path")).toHaveTextContent(/^\/standings$/));
		expect(screen.queryByTestId("footer-live-strip")).toBeNull();
	});
});

describe("the menu's links open served pages (S285 AC 2, AC 3, AC 4)", () =>
{
	it("S285 AC 2: the foot's Attributions, Privacy and Terms of Use each open their own page", async () =>
	{
		renderApp("/standings");
		for (const [name, path, heading] of [["Attributions", "/attributions", "Attributions"], ["Privacy", "/privacy", "Privacy policy"], ["Terms of Use", "/terms", "Terms of use"]] as const)
		{
			const drawer = await openDrawer();
			await userEvent.click(within(within(drawer).getByTestId("menu-foot")).getByRole("link", {
				name,
			}));
			expect(await screen.findByRole("heading", {
				level: 1,
				name: heading,
			})).toBeInTheDocument();
			expect(screen.getByLabelText("path")).toHaveTextContent(new RegExp(`^${path}$`));
			await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
		}
	});

	it("S285 AC 4: the version link opens the change log page", async () =>
	{
		renderApp("/standings");
		const drawer = await openDrawer();
		await userEvent.click(within(drawer).getByTestId("version-line"));
		expect(await screen.findByRole("heading", {
			level: 1,
			name: "Changelog",
		})).toBeInTheDocument();
		expect(screen.getByLabelText("path")).toHaveTextContent(/^\/changelog$/);
	});

	it("S285 AC 3: signed in, More's About, Changelog and Your Data each open a page a route serves, not a catch-all", async () =>
	{
		setSessionToken(DEV_SIGN_IN_TOKEN);
		serveApp();
		renderApp("/standings");
		for (const [name, path, heading] of [["About", "/about", /^About$/], ["Changelog", "/changelog", /^Changelog$/], ["Your Data", "/settings", /settings/i]] as const)
		{
			const drawer = await openDrawer();
			await userEvent.click(within(drawer).getByRole("button", {
				name: "More",
			}));
			await userEvent.click(within(drawer).getByRole("link", {
				name,
			}));
			expect(await screen.findByRole("heading", {
				name: heading,
			})).toBeInTheDocument();
			expect(screen.getByLabelText("path")).toHaveTextContent(new RegExp(`^${path}$`));
			await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
		}
	});
});
