import {
	Anchor, List, Stack, Text, Title,
} from "@mantine/core";
import { Link } from "react-router-dom";
import type { LegalInline, LegalPageName } from "./legal/legalText.js";
import { LEGAL_TEXT, parseLegalText } from "./legal/legalText.js";

/**
 * A paragraph's or list item's runs (S253): its words, and each link drawn as an `Anchor` in the words'
 * own colour, always underlined, the form of the support address inside Your data's words in Settings
 * (without its medium weight), so a link reads as one in running text. An outside address opens in a new tab with `rel="noopener noreferrer"`, as the menu's
 * Support & Community link does (S285's More); a site path stays in the app through React Router's `Link`.
 */
function Inline({ parts }: { parts: readonly LegalInline[] })
{
	return parts.map((part, i) =>
	{
		if (part.kind === "text") return part.text;
		if (part.href.startsWith("/"))
		{
			return <Anchor key={i} component={Link} to={part.href} c="inherit" underline="always">{part.text}</Anchor>;
		}
		return <Anchor key={i} href={part.href} target="_blank" rel="noopener noreferrer" c="inherit" underline="always">{part.text}</Anchor>;
	});
}

/**
 * One of the menu's pages of words (since S285 its More list and foot, which took over the site
 * footer's links), laid out as the change log page is (S133's A9 frames; owner,
 * 2026-11-19, asked whether these pages get their own design: chose "Reuse change log layout
 * (Recommended)"): the page title in the Standings title style, then a column at most 640px wide,
 * each section's heading in the change log's release-heading style (SemiBold 20) and its words at
 * 14px, any link in them drawn by `Inline`. Static text, so there is no loading, empty or error
 * state, and no Live strip follows it. The Attributions page (S253), linked from the menu's foot
 * (S285), is laid out here too, as About, Privacy and Terms are: the owner chose no
 * design for it (2026-11-28: "S252 needs no design").
 */
export function LegalPage({ page }: { page: LegalPageName })
{
	const { title, blocks } = parseLegalText(LEGAL_TEXT[page]);
	return (
		<Stack gap="lg">
			<Title order={1}>{title}</Title>
			<Stack gap={14} maw={640} style={{
				overflowWrap: "anywhere",
			}}>
				{blocks.map((block, i) =>
				{
					if (block.kind === "heading")
					{
						return (
							<Title key={i} order={2} fz={20} fw={600} mt={i > 0 ? 14 : 0}>
								{block.text}
							</Title>
						);
					}
					if (block.kind === "list")
					{
						return (
							// Mantine's item wrapper is an inline-flex box beside an inside bullet, which sizes itself to
							// the whole item's width and so runs past the column by the bullet's width at 390px. A plain
							// inline box with the bullet hung outside (in the list's own 20px inset) wraps its words
							// inside the column, each wrapped line under the first one's words.
							<List key={i} fz={14} spacing={6} styles={{
								root: {
									listStylePosition: "outside",
									paddingInlineStart: 20,
								},
								item: {
									whiteSpace: "normal",
								},
								itemWrapper: {
									display: "inline",
								},
							}}>
								{block.items.map((item, j) => <List.Item key={j}><Inline parts={item} /></List.Item>)}
							</List>
						);
					}
					return <Text key={i} fz={14}><Inline parts={block.parts} /></Text>;
				})}
			</Stack>
		</Stack>
	);
}
