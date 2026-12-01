/**
 * The footer's pages of words (S154): each page shows exactly its committed text, read straight from
 * `legal/<page>.md` (its raw bytes, not through the page's parser), so a page that drops, adds or rewords a
 * sentence fails. S253 added the Attributions page, and links (`[text](url)`) for it and the About page's
 * credit to the Chadwick Bureau Register. S283 added the Attributions page's Photos section, which
 * thanks MLB for the player photos in the Live room.
 */
import { MantineProvider } from "@mantine/core";
import {
	cleanup, fireEvent, render, screen, within,
} from "@testing-library/react";
import {
	MemoryRouter, Route, Routes,
} from "react-router-dom";
import {
	afterEach, describe, expect, it,
} from "vitest";
import { AppRoutes } from "../routes.js";
import { LegalPage } from "./LegalPage.js";
import type { LegalPageName } from "./legal/legalText.js";
import { LEGAL_TEXT, parseLegalText } from "./legal/legalText.js";

const PAGES: LegalPageName[] = ["about", "attributions", "privacy", "terms"];

/** The committed file's words in order, its Markdown markers and link targets dropped and its spaces collapsed. */
function committedWords(page: LegalPageName): string
{
	return LEGAL_TEXT[page].split("\n").map((line) => line.trim().replace(/^(#{1,2}|-) /, "")).join(" ").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/\s+/g, " ").trim();
}

/** The app's routes at `path`, as a visitor opening it sees them (the page loads as its own chunk). */
function renderRoute(path: string)
{
	return render(
		<MantineProvider>
			<MemoryRouter initialEntries={[path]}>
				<AppRoutes variant="mobile" setFooter={() => undefined} />
			</MemoryRouter>
		</MantineProvider>,
	);
}

/** The page's words in order: its headings, paragraphs and list items, each block's text joined by a space. */
function renderedWords(container: HTMLElement): string
{
	return [...container.querySelectorAll("h1, h2, p, li")].map((el) => el.textContent ?? "").join(" ").replace(/\s+/g, " ").trim();
}

afterEach(() => cleanup());

describe("LegalPage (S154)", () =>
{
	for (const page of PAGES)
	{
		it(`S154 AC 2 ${page}: the page shows its committed text, word for word, and nothing else`, () =>
		{
			const { container } = render(
				<MantineProvider>
					<MemoryRouter>
						<LegalPage page={page} />
					</MemoryRouter>
				</MantineProvider>,
			);
			expect(renderedWords(container)).toBe(committedWords(page));
			expect(container.querySelectorAll("h1")).toHaveLength(1);
		});
	}

	it("parseLegalText reads a title, headings, wrapped paragraphs and wrapped list items", () =>
	{
		expect(parseLegalText("# T\r\n\nOne\ntwo.\n\n## H\n- a\n  more\n- b\n\nEnd.\n")).toEqual({
			title: "T",
			blocks: [
				{
					kind: "paragraph",
					parts: [text("One two.")],
				},
				{
					kind: "heading",
					text: "H",
				},
				{
					kind: "list",
					items: [[text("a more")], [text("b")]],
				},
				{
					kind: "paragraph",
					parts: [text("End.")],
				},
			],
		});
	});

	it("parseLegalText ends a paragraph at a heading or a list with no blank line between", () =>
	{
		expect(parseLegalText("# T\nP\n## H\nQ\n- i\n").blocks).toEqual([
			{
				kind: "paragraph",
				parts: [text("P")],
			},
			{
				kind: "heading",
				text: "H",
			},
			{
				kind: "paragraph",
				parts: [text("Q")],
			},
			{
				kind: "list",
				items: [[text("i")]],
			},
		]);
	});
});

/** A run of plain words, as `parseLegalText` gives it. */
function text(words: string)
{
	return {
		kind: "text" as const,
		text: words,
	};
}

/** A link run, as `parseLegalText` gives it. */
function link(words: string, href: string)
{
	return {
		kind: "link" as const,
		text: words,
		href,
	};
}

const REGISTER = "https://github.com/chadwickbureau/register";
const LICENCE = "http://opendatacommons.org/licenses/by/1.0/";

describe("the legal pages' one link form (S253 AC 6)", () =>
{
	it("S253 AC 6: a [text](url) in a paragraph is a link, the words around it text", () =>
	{
		expect(parseLegalText("# T\nSee [the register](https://github.com/chadwickbureau/register) here.\n").blocks).toEqual([{
			kind: "paragraph",
			parts: [text("See "), link("the register", REGISTER), text(" here.")],
		}]);
	});

	it("S253 AC 6: a link in a list item, and a site path, are links too", () =>
	{
		expect(parseLegalText("# T\n- The [About page](/about)\n- [x](http://example.test/a)\n").blocks).toEqual([{
			kind: "list",
			items: [[text("The "), link("About page", "/about")], [link("x", "http://example.test/a")]],
		}]);
	});

	it("S253 AC 6: two links in one line are each a link", () =>
	{
		expect(parseLegalText(`# T\nFrom the [A](${REGISTER}), under the [B](${LICENCE}).\n`).blocks).toEqual([{
			kind: "paragraph",
			parts: [text("From the "), link("A", REGISTER), text(", under the "), link("B", LICENCE), text(".")],
		}]);
	});

	it("S253 AC 6: a javascript:, mailto:, relative or //host target is not a link: its Markdown stays as plain text", () =>
	{
		for (const target of ["javascript:alert(1)", "javascript:void", "mailto:a@b.test", "about", "//evil.test/x", "/\\evil.test/x", "ftp://x.test"])
		{
			const line = `Go [here](${target}) now.`;
			expect(parseLegalText(`# T\n${line}\n`).blocks, target).toEqual([{
				kind: "paragraph",
				parts: [text(line)],
			}]);
		}
		// A safe link beside an unsafe one is still a link.
		expect(parseLegalText(`# T\n[a](javascript:x) and [b](${REGISTER})\n`).blocks).toEqual([{
			kind: "paragraph",
			parts: [text("[a](javascript:x) and "), link("b", REGISTER)],
		}]);
	});

	it("S253 AC 6: an unclosed bracket or parenthesis stays as plain text", () =>
	{
		for (const line of [`An [unclosed link(${REGISTER})`, `An [unclosed](${REGISTER}`, "A [bracket] alone", `A [](${REGISTER}) with no words`])
		{
			expect(parseLegalText(`# T\n${line}\n`).blocks, line).toEqual([{
				kind: "paragraph",
				parts: [text(line)],
			}]);
		}
	});

	it("S253 AC 6: drawn, an outside link opens in a new tab with noopener noreferrer, and a site path stays in the app", () =>
	{
		const { container } = render(
			<MantineProvider>
				<MemoryRouter>
					<LegalPage page="about" />
				</MemoryRouter>
			</MantineProvider>,
		);
		for (const a of container.querySelectorAll("a"))
		{
			expect(a).toHaveAttribute("target", "_blank");
			expect(a).toHaveAttribute("rel", "noopener noreferrer");
		}
		cleanup();
		// No committed page links a site path yet, so one page's words stand in for a moment, restored after.
		const pages = LEGAL_TEXT as Record<LegalPageName, string>;
		const committed = pages.terms;
		pages.terms = "# Terms\n\nRead the [About page](/about) first.\n";
		try
		{
			render(
				<MantineProvider>
					<MemoryRouter initialEntries={["/terms"]}>
						<Routes>
							<Route path="/terms" element={<LegalPage page="terms" />} />
							<Route path="/about" element={<h1>About landed</h1>} />
						</Routes>
					</MemoryRouter>
				</MantineProvider>,
			);
			const about = screen.getByRole("link", {
				name: "About page",
			});
			expect(about).toHaveAttribute("href", "/about");
			expect(about).not.toHaveAttribute("target");
			expect(about).not.toHaveAttribute("rel");
			fireEvent.click(about);
			// React Router's Link: the app moves to the page itself, with no load of a new document.
			expect(screen.getByRole("heading", {
				name: "About landed",
			})).toBeInTheDocument();
		}
		finally
		{
			pages.terms = committed;
		}
	});

	it("S253 AC 6: /about shows the register's credit, word for word, in 'Where the data comes from', with both links", async () =>
	{
		renderRoute("/about");
		await screen.findByRole("heading", {
			name: "About",
			level: 1,
		});
		const credit = screen.getByText((_, el) => el?.tagName === "P" && el.textContent === "Player ids that link to other stats sites come from the Chadwick Bureau Register, used under the Open Data Commons Attribution License.");
		// In its section: the paragraph after "Where the data comes from"'s first one, before "Get in touch".
		const heading = screen.getByRole("heading", {
			name: "Where the data comes from",
		});
		expect(heading.compareDocumentPosition(credit) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
		expect(credit.compareDocumentPosition(screen.getByRole("heading", {
			name: "Get in touch",
		})) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
		const register = within(credit).getByRole("link", {
			name: "Chadwick Bureau Register",
		});
		expect(register).toHaveAttribute("href", REGISTER);
		expect(register).toHaveAttribute("target", "_blank");
		expect(register).toHaveAttribute("rel", "noopener noreferrer");
		const licence = within(credit).getByRole("link", {
			name: "Open Data Commons Attribution License",
		});
		expect(licence).toHaveAttribute("href", LICENCE);
		expect(licence).toHaveAttribute("target", "_blank");
		expect(licence).toHaveAttribute("rel", "noopener noreferrer");
		expect(within(credit).getAllByRole("link")).toHaveLength(2);
	});
});

describe("the Attributions page (S253 AC 4)", () =>
{
	it("S253 AC 4: /attributions shows the owner's approved words, and nothing else", async () =>
	{
		const { container } = renderRoute("/attributions");
		await screen.findByRole("heading", {
			name: "Attributions",
			level: 1,
		});
		const words = (selector: string) => [...container.querySelectorAll(selector)].map((el) => el.textContent);
		expect(words("h1")).toEqual(["Attributions"]);
		expect(words("h2")).toEqual(["Video", "Photos", "Data"]);
		expect(words("p")).toEqual(["Baseball Theater wouldn't exist without the generosity of others, and we're grateful to:"]);
		expect(words("li")).toEqual([
			"MLB Advanced Media (MLBAM), for its excellent video offerings. The highlights and game videos BT plays come straight from MLB's own servers, and the full player links each clip's page on MLB.com where MLB has one.",
			"MLB, for the player photos in the Live room, which load straight from MLB's own image servers.",
			"MLB, for its Stats API, which MLB could have locked down but has graciously kept open: schedules, scores, standings, box scores and play-by-play.",
			"Baseball Savant, for its remarkable Statcast measurements of every pitch and batted ball.",
			"The Chadwick Bureau, for the Chadwick Bureau Register, the player ids that link BT to other stats sites, shared under the Open Data Commons Attribution License.",
		]);
		expect(words("h3, h4, h5, h6")).toEqual([]);
		const links = [...container.querySelectorAll("a")].map((a) => [a.textContent, a.getAttribute("href"), a.getAttribute("target"), a.getAttribute("rel")]);
		expect(links).toEqual([
			["Chadwick Bureau Register", REGISTER, "_blank", "noopener noreferrer"],
			["Open Data Commons Attribution License", LICENCE, "_blank", "noopener noreferrer"],
		]);
		// Both links sit in the Chadwick Bureau's list item.
		const chadwick = container.querySelectorAll("li")[4]!;
		expect(within(chadwick as HTMLElement).getAllByRole("link")).toHaveLength(2);
	});
});
