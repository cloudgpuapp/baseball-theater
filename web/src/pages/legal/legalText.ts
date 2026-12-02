import about from "./about.md?raw";
import attributions from "./attributions.md?raw";
import privacy from "./privacy.md?raw";
import terms from "./terms.md?raw";

/**
 * The four pages of words the menu links (S154, S253; since S285, shell-scoreboard A20, the menu's
 * foot and More list, which took over those links): About from More, and the Attributions,
 * Privacy and Terms of Use pages from the foot's legal line. The Attributions page names the sources
 * BT's video, the Live room's player photos (S283) and its data come from. Each page's text is committed beside this file as `<page>.md`, and a page is served only
 * once the owner has approved its words (S154 AC 2; the owner approved the Attributions page's on
 * 2026-11-28: "Approve these exact words", and its Photos section on 2026-12-01: "Approve as
 * drafted"), so changing a page's words is a change to that file alone.
 */
export const LEGAL_TEXT = {
	about,
	attributions,
	privacy,
	terms,
} as const;

export type LegalPageName = keyof typeof LEGAL_TEXT;

/**
 * A run of a paragraph's or list item's words: plain text, or a link (S253) with its words and its
 * target, an outside `https://` / `http://` address or a site path starting with `/`.
 */
export type LegalInline =
	| { kind: "text";
		text: string }
	| { kind: "link";
		text: string;
		href: string };

/** One block of a page: a section heading, a paragraph, or a list of items, each item its runs. */
export type LegalBlock =
	| { kind: "heading";
		text: string }
	| { kind: "paragraph";
		parts: LegalInline[] }
	| { kind: "list";
		items: LegalInline[][] };

/** Markdown's `[text](target)`: words with no bracket or line break, a target with no space or parenthesis. */
const LINK = /\[([^[\]\n]+)\]\(([^()\s]+)\)/g;

/**
 * Whether a link's target may be followed (S253): an outside `https://` or `http://` address, or a site
 * path (`/about`), never a protocol-relative `//host` or `/\host` one (browsers read a backslash after the
 * first slash as a second slash, so it would leave the site). Anything else (`javascript:`, `mailto:`, a
 * relative path) is not a link here, so its Markdown stays on the page as the plain text it is.
 */
function isLegalHref(href: string): boolean
{
	return /^https?:\/\//.test(href) || /^\/(?![/\\])/.test(href);
}

/** A paragraph's or list item's words as runs: each `[text](target)` with a followable target a link, the rest text. */
function legalInline(text: string): LegalInline[]
{
	const parts: LegalInline[] = [];
	let plain = "";
	let at = 0;
	for (const match of text.matchAll(LINK))
	{
		const [whole, words, href] = match;
		if (!isLegalHref(href!)) continue;
		plain += text.slice(at, match.index);
		if (plain) parts.push({
			kind: "text",
			text: plain,
		});
		plain = "";
		parts.push({
			kind: "link",
			text: words!,
			href: href!,
		});
		at = match.index + whole.length;
	}
	plain += text.slice(at);
	if (plain) parts.push({
		kind: "text",
		text: plain,
	});
	return parts;
}

/**
 * Reads a page's committed text, which uses only the little Markdown it needs: the first line is
 * `# <title>`, a `## <heading>` line starts a section, a `- <item>` line is a list item, and a
 * blank line ends a paragraph or list. Inside a paragraph or a list item, Markdown's `[text](url)`
 * is a link (S253, for the About page's credit to the Chadwick Bureau Register and the Attributions
 * page), its target an `https://` or `http://` address or a site path starting with `/`; any other
 * target, or an unclosed bracket, stays as the plain text it is. Nothing else is Markdown here (no
 * emphasis), so what the file says is exactly what the page shows, links' words included. A
 * paragraph's wrapped lines join with a space.
 */
export function parseLegalText(source: string): { title: string;
	blocks: LegalBlock[]; }
{
	const lines = source.replace(/\r\n/g, "\n").split("\n");
	let title = "";
	const blocks: LegalBlock[] = [];
	// The block being built, as its raw words: a paragraph's lines or a list's items, until a blank line or a
	// heading; its links are read once it closes, so a link's words may wrap onto the next line.
	let open: { kind: "paragraph";
		text: string; } | { kind: "list";
			items: string[]; } | null = null;
	const close = () =>
	{
		if (open?.kind === "paragraph") blocks.push({
			kind: "paragraph",
			parts: legalInline(open.text),
		});
		else if (open?.kind === "list") blocks.push({
			kind: "list",
			items: open.items.map(legalInline),
		});
		open = null;
	};
	for (const raw of lines)
	{
		const line = raw.trim();
		if (line === "")
		{
			close();
		}
		else if (line.startsWith("## "))
		{
			close();
			blocks.push({
				kind: "heading",
				text: line.slice(3),
			});
		}
		else if (line.startsWith("# "))
		{
			close();
			title = line.slice(2);
		}
		else if (line.startsWith("- "))
		{
			if (open?.kind !== "list")
			{
				close();
				open = {
					kind: "list",
					items: [],
				};
			}
			open.items.push(line.slice(2));
		}
		else if (open?.kind === "paragraph")
		{
			open.text += ` ${line}`;
		}
		else if (open?.kind === "list")
		{
			// A list item's wrapped line continues that item.
			const last = open.items.length - 1;
			open.items[last] = `${open.items[last]} ${line}`;
		}
		else
		{
			open = {
				kind: "paragraph",
				text: line,
			};
		}
	}
	close();
	return {
		title,
		blocks,
	};
}
