/**
 * The rail's look, pinned to the Figma `nav-rail` values (S83): the active item
 * filled Primary with a Primary Light marker, inactive items with an invisible
 * marker at the same inset, 15px labels, an 11px Light version line; and A20's
 * More list and foot (S285), with the version line as the change log's link.
 */
import { MantineProvider } from "@mantine/core";
import { QueryClientProvider } from "@tanstack/react-query";
import {
	cleanup, fireEvent, render, screen, within,
} from "@testing-library/react";
import { MemoryRouter, useNavigate } from "react-router-dom";
import {
	afterEach, beforeEach, describe, expect, it, vi,
} from "vitest";
import { createQueryClient } from "../api/queryClient.js";
import { SessionProvider } from "../session/SessionProvider.js";
import { DEV_SIGN_IN_TOKEN } from "../session/session.js";
import { setSessionToken } from "../session/token.js";
import { stubMeApi } from "../test/meApi.js";
import { NavRail } from "./NavRail.js";
import { VERSION_LINE } from "./version.js";

function renderRail(path: string)
{
	render(
		<MantineProvider>
			<QueryClientProvider client={createQueryClient()}>
				<SessionProvider>
					<MemoryRouter initialEntries={[path]}>
						<NavRail />
					</MemoryRouter>
				</SessionProvider>
			</QueryClientProvider>
		</MantineProvider>,
	);
}

const item = (name: string) => screen.getByRole("link", {
	name,
});

beforeEach(() =>
{
	setSessionToken(null);
	stubMeApi();
});

afterEach(() =>
{
	cleanup();
	vi.unstubAllGlobals();
});

describe("NavRail active item (S83)", () =>
{
	it("fills the active item Primary with the Primary Light marker; an inactive item has no visible marker", () =>
	{
		renderRail("/standings");
		const active = item("Standings");
		expect(active).toHaveAttribute("aria-current", "page");
		expect(active.style.background).toBe("var(--bt-primary)");
		expect(within(active).getByTestId("nav-marker").style.background).toBe("var(--bt-primary-light)");

		const inactive = item("Scoreboard");
		expect(inactive).not.toHaveAttribute("aria-current");
		expect(inactive.style.background).toBe("transparent");
		expect(within(inactive).getByTestId("nav-marker").style.background).toBe("transparent");
	});
});

describe("NavRail Figma values (S83)", () =>
{
	it("Figma: 44px rows, 8px radius, 12/16 padding, a 4x20 marker 12px before a 15px label; active SemiBold", () =>
	{
		renderRail("/games/2024-07-04");
		const active = item("Scoreboard");
		expect(active.style.height).toBe("44px");
		expect(active.style.borderRadius).toBe("8px");
		expect(active.style.padding).toBe("12px 16px");
		expect(active.style.gap).toBe("12px");
		const marker = within(active).getByTestId("nav-marker");
		expect(marker.style.width).toBe("4px");
		expect(marker.style.height).toBe("20px");
		const label = within(active).getByText("Scoreboard");
		expect(label.style.fontSize).toMatch(/15px|calc\(0\.9375rem/);
		expect(label.style.fontWeight).toBe("600");
		expect(within(item("Search")).getByText("Search").style.fontWeight).toBe("400");
	});

	it("Figma: the version line is 11px Light, not dimmed", () =>
	{
		renderRail("/games/2024-07-04");
		const words = within(screen.getByTestId("version-line")).getByText(VERSION_LINE);
		expect(words.style.fontSize).toMatch(/11px|calc\(0\.6875rem/);
		expect(words.style.color).toBe("var(--bt-light)");
	});
});

/** The menu's foot (A20 `menu-foot`): its three lines, in order. */
function foot()
{
	return screen.getByTestId("menu-foot");
}

/** The foot's links and pipes in order, as `[kind, words]` pairs ("link" or "pipe"). */
function legalLine(): [string, string][]
{
	const line = within(foot()).getByTestId("menu-foot-legal");
	return [...line.children].map((el) => [el.tagName === "A" ? "link" : el.getAttribute("aria-hidden") === "true" ? "pipe" : "other", el.textContent ?? ""]);
}

describe("NavRail's foot (S285 AC 2)", () =>
{
	afterEach(() =>
	{
		vi.useRealTimers();
	});

	for (const who of ["signed out", "signed in"])
	{
		it(`S285 AC 2 ${who}: the foot is the version link, then '© {year} Baseball Theater', then the legal line, centred, last in the rail`, async () =>
		{
			vi.useFakeTimers({
				toFake: ["Date"],
			});
			vi.setSystemTime(new Date("2026-07-04T18:00:00Z"));
			if (who === "signed in") setSessionToken(DEV_SIGN_IN_TOKEN);
			renderRail("/standings");
			if (who === "signed in") await screen.findByRole("link", {
				name: "Settings",
			});
			const lines = [...foot().children];
			expect(lines).toHaveLength(3);
			expect(lines[0]).toContainElement(screen.getByTestId("version-line"));
			expect(lines[1]).toHaveTextContent(/^© 2026 Baseball Theater$/);
			expect(lines[2]).toBe(within(foot()).getByTestId("menu-foot-legal"));
			expect(foot().style.getPropertyValue("--stack-align")).toBe("center");
			// Last in the rail: nothing after it.
			expect(foot().nextElementSibling).toBeNull();
			expect(foot().parentElement!.nextElementSibling).toBeNull();
			// Nothing in it is a heading.
			expect(within(foot()).queryAllByRole("heading")).toEqual([]);
		});

		it(`S285 AC 2 ${who}: the legal line is Attributions | Privacy | Terms of Use, each a link to its page, the pipes hidden from screen readers, no Your Data`, async () =>
		{
			if (who === "signed in") setSessionToken(DEV_SIGN_IN_TOKEN);
			renderRail("/standings");
			if (who === "signed in") await screen.findByRole("link", {
				name: "Settings",
			});
			expect(legalLine()).toEqual([
				["link", "Attributions"],
				["pipe", "|"],
				["link", "Privacy"],
				["pipe", "|"],
				["link", "Terms of Use"],
			]);
			const links = within(within(foot()).getByTestId("menu-foot-legal")).getAllByRole("link");
			expect(links.map((a) => [a.textContent, a.getAttribute("href"), a.getAttribute("target")])).toEqual([
				["Attributions", "/attributions", null],
				["Privacy", "/privacy", null],
				["Terms of Use", "/terms", null],
			]);
			expect(within(foot()).queryByRole("link", {
				name: /your data/i,
			})).toBeNull();
		});
	}
});

/** More's button, and the links its list holds while it is open. */
const more = () => screen.getByRole("button", {
	name: "More",
});
const moreLinks = () => within(document.getElementById(more().getAttribute("aria-controls") ?? "")!).queryAllByRole("link");

describe("NavRail's More list (S285 AC 3)", () =>
{
	it("S285 AC 3: More is a button named More, aria-expanded false and aria-controls naming its list, and starts with none of its links shown", () =>
	{
		renderRail("/standings");
		expect(more()).toHaveAttribute("aria-expanded", "false");
		const list = document.getElementById(more().getAttribute("aria-controls") ?? "");
		expect(list).not.toBeNull();
		expect(moreLinks()).toEqual([]);
		for (const name of ["About", "Support & Community", "Changelog", "Your Data"]) expect(screen.queryByRole("link", {
			name,
		})).toBeNull();
	});

	it("S285 AC 3 signed in: pressing More shows About, Support & Community, Changelog and Your Data in order, each to its place; pressing again hides them", async () =>
	{
		setSessionToken(DEV_SIGN_IN_TOKEN);
		renderRail("/standings");
		await screen.findByRole("link", {
			name: "Settings",
		});
		fireEvent.click(more());
		expect(more()).toHaveAttribute("aria-expanded", "true");
		expect(moreLinks().map((a) => [a.textContent, a.getAttribute("href"), a.getAttribute("target"), a.getAttribute("rel")])).toEqual([
			["About", "/about", null, null],
			["Support & Community", "https://www.reddit.com/r/BaseballTheater/", "_blank", "noopener noreferrer"],
			["Changelog", "/changelog", null, null],
			["Your Data", "/settings", null, null],
		]);
		fireEvent.click(more());
		expect(more()).toHaveAttribute("aria-expanded", "false");
		expect(moreLinks()).toEqual([]);
	});

	it("S285 AC 3 signed out: More holds About, Support & Community and Changelog, no Your Data", () =>
	{
		renderRail("/standings");
		fireEvent.click(more());
		expect(moreLinks().map((a) => a.textContent)).toEqual(["About", "Support & Community", "Changelog"]);
	});

	it("S285 AC 3: More sits after a separator, under the nav list, above the foot", () =>
	{
		renderRail("/standings");
		const section = more().parentElement!;
		expect(section.style.borderTop).toBe("1px solid var(--bt-hairline)");
		const nav = screen.getAllByRole("list")[0]!;
		expect(nav.compareDocumentPosition(more()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
		expect(more().compareDocumentPosition(foot()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
	});

	it("S285 AC 3: left expanded, unmounting and rendering again starts it collapsed", () =>
	{
		renderRail("/standings");
		fireEvent.click(more());
		expect(more()).toHaveAttribute("aria-expanded", "true");
		cleanup();
		renderRail("/standings");
		expect(more()).toHaveAttribute("aria-expanded", "false");
		expect(moreLinks()).toEqual([]);
	});

	it("S285 AC 3: toggling More writes nothing to storage", () =>
	{
		const setItem = vi.spyOn(Storage.prototype, "setItem");
		try
		{
			renderRail("/standings");
			setItem.mockClear();
			fireEvent.click(more());
			fireEvent.click(more());
			fireEvent.click(more());
			expect(setItem).not.toHaveBeenCalled();
		}
		finally
		{
			setItem.mockRestore();
		}
	});
});

describe("NavRail's version link (S285 AC 4)", () =>
{
	const version = () => screen.getByTestId("version-line");

	it("S285 AC 4: the version line is a link to /changelog, its name starting with its visible words, plain on /standings", () =>
	{
		renderRail("/standings");
		const link = screen.getByRole("link", {
			name: new RegExp(`^${VERSION_LINE.replace(/[()]/g, "\\$&")}`),
		});
		expect(link).toBe(version());
		expect(link).toHaveTextContent(new RegExp(`^${VERSION_LINE.replace(/[()]/g, "\\$&")}$`));
		expect(link).toHaveAttribute("href", "/changelog");
		expect(link).not.toHaveAttribute("aria-current");
		expect(link.style.background).toBe("transparent");
		expect(within(link).getByText(VERSION_LINE).style.fontWeight).toBe("400");
	});

	for (const path of ["/changelog", "/changelog?x=1", "/changelog/", "/Changelog"])
	{
		it(`S285 AC 4: current on ${path} (Primary fill, SemiBold, aria-current="page") with no nav item marked active`, () =>
		{
			renderRail(path);
			const link = version();
			expect(link).toHaveAttribute("aria-current", "page");
			expect(link.style.background).toBe("var(--bt-primary)");
			expect(within(link).getByText(VERSION_LINE).style.fontWeight).toBe("600");
			const current = screen.getAllByRole("link").filter((a) => a.getAttribute("aria-current") === "page");
			expect(current).toEqual([link]);
			for (const marker of screen.getAllByTestId("nav-marker")) expect(marker.style.background).toBe("transparent");
		});
	}

	it("S285 AC 4: highlighted (Raised current fill, Primary Light edge and words) when the drawer was opened while the pointer showed", () =>
	{
		render(
			<MantineProvider>
				<QueryClientProvider client={createQueryClient()}>
					<SessionProvider>
						<MemoryRouter initialEntries={["/standings"]}>
							<NavRail highlight />
						</MemoryRouter>
					</SessionProvider>
				</QueryClientProvider>
			</MantineProvider>,
		);
		const link = version();
		expect(link).toHaveAttribute("data-highlighted", "true");
		expect(link.style.background).toBe("var(--bt-raised-current)");
		expect(link.style.border).toBe("1px solid var(--bt-primary-light)");
	});

	it("S285 AC 4: no link named Changelog outside More, signed out or in; it is only in More once opened", async () =>
	{
		for (const signedIn of [false, true])
		{
			if (signedIn) setSessionToken(DEV_SIGN_IN_TOKEN);
			renderRail("/standings");
			if (signedIn) await screen.findByRole("link", {
				name: "Settings",
			});
			expect(screen.queryAllByRole("link", {
				name: /changelog/i,
			}).filter((a) => a !== version())).toEqual([]);
			fireEvent.click(more());
			const all = screen.getAllByRole("link", {
				name: /^changelog$/i,
			});
			expect(all).toHaveLength(1);
			expect(moreLinks()).toContain(all[0]);
			cleanup();
		}
	});
});

/** Links that move the router, so a test can change the path the rail is on without a click inside it. */
function Go()
{
	const navigate = useNavigate();
	return (
		<>
			<button type="button" onClick={() => void navigate("/search")}>go search</button>
			<button type="button" onClick={() => void navigate("/standings")}>go standings</button>
		</>
	);
}

function renderRailWithGo(path: string)
{
	render(
		<MantineProvider>
			<QueryClientProvider client={createQueryClient()}>
				<SessionProvider>
					<MemoryRouter initialEntries={[path]}>
						<NavRail />
						<Go />
					</MemoryRouter>
				</SessionProvider>
			</QueryClientProvider>
		</MantineProvider>,
	);
}

describe("NavRail's More on a new page (S285 AC 3)", () =>
{
	it("S285 AC 3: More left open collapses when the rail moves to another page", () =>
	{
		renderRailWithGo("/standings");
		fireEvent.click(more());
		expect(more()).toHaveAttribute("aria-expanded", "true");
		fireEvent.click(screen.getByRole("button", {
			name: "go search",
		}));
		expect(more()).toHaveAttribute("aria-expanded", "false");
		expect(moreLinks()).toEqual([]);
	});

	it("S285 AC 3: opened at /standings, then /search, then back at /standings: still collapsed (nothing remembers it)", () =>
	{
		renderRailWithGo("/standings");
		fireEvent.click(more());
		fireEvent.click(screen.getByRole("button", {
			name: "go search",
		}));
		fireEvent.click(screen.getByRole("button", {
			name: "go standings",
		}));
		expect(more()).toHaveAttribute("aria-expanded", "false");
	});

	it("S285 AC 3: in the rail, following About from the open list leaves focus on the More button, not the page", () =>
	{
		renderRailWithGo("/standings");
		fireEvent.click(more());
		const about = screen.getByRole("link", {
			name: "About",
		});
		about.focus();
		fireEvent.click(about);
		expect(more()).toHaveAttribute("aria-expanded", "false");
		expect(document.activeElement).toBe(more());
	});

	it("S285 AC 3: following a nav item (Search) keeps focus on it, not on More", () =>
	{
		renderRailWithGo("/standings");
		fireEvent.click(more());
		const search = item("Search");
		search.focus();
		fireEvent.click(search);
		expect(document.activeElement).toBe(item("Search"));
	});
});
