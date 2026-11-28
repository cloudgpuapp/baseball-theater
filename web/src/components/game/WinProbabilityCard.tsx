import { winProbabilitySeries } from "@bt/domain";
import {
	Box, Group, Paper, Text,
} from "@mantine/core";
import type { GamePayload } from "../../api/game.js";
import { HiddenValue } from "../HiddenValue.js";
import { SectionHeading } from "../SectionHeading.js";
import { WinProbabilityLine } from "./WinProbabilityLine.js";

/** The chart's drawing box; the SVG scales it to the card's width. */
const W = 300;
const H = 150;
/** Room under the plot for the inning labels. */
const AXIS = 18;
const PLOT = H - AXIS;

/**
 * The Live room's Win probability card (S106; game-rooms `live-medium` / `live-desktop`, hidden
 * as A5's `live-hidden-status-medium`): the home team's chance of winning after each at-bat
 * (`winProbabilitySeries`, S93's play metrics), drawn through `WinProbabilityLine`, the line the
 * scoreboard's Win Probability slot shares (S108) — the line with the area under it, a dashed
 * 50% line, the innings along the bottom, and the current value at the top right. With Hide Scores on it keeps its title and size and reads "–" and
 * "Hidden with scores": the line would give the score away. A game with no play metrics has no
 * card (`null`), so the room lays out as S64 built it.
 */
export function WinProbabilityCard({ game, scoresHidden }: { game: GamePayload;
	scoresHidden: boolean; })
{
	const series = winProbabilitySeries(game);
	if (series.currentPercent == null) return null;
	// Each inning's label sits under its first at-bat.
	// A label at either edge is anchored inward so it isn't cut off by the chart.
	const anchor = (labelX: number) => labelX < 8 ? "start" : labelX > W - 8 ? "end" : "middle";
	const innings = series.points.flatMap((p, i) => i === 0 || series.points[i - 1]!.inning !== p.inning ? [{
		inning: p.inning,
		index: i,
	}] : []);

	return (
		<Paper
			role="figure"
			aria-label="Win probability"
			data-testid="win-probability"
			radius="md"
			p={12}
			w={320}
			style={{
				border: "1px solid var(--bt-light)",
			}}
		>
			<Group justify="space-between" wrap="nowrap" mb={8}>
				<SectionHeading>Win probability ({game.teams.home.abbreviation})</SectionHeading>
				<Text fz={13} fw={700} c="var(--bt-accent)" data-testid="win-probability-value">
					{scoresHidden ? <HiddenValue kind="score" /> : `${series.currentPercent}%`}
				</Text>
			</Group>
			{scoresHidden ? (
				<Box h={H} style={{
					display: "flex",
					alignItems: "center",
					justifyContent: "center",
				}}
				>
					<Text fz={12} c="var(--bt-muted)">Hidden with scores</Text>
				</Box>
			) : (
				<WinProbabilityLine
					values={series.points.map((p) => p.home)}
					width={W}
					height={H}
					plotHeight={PLOT}
					label={`Home win probability by at-bat, now ${series.currentPercent}%`}
					testId="win-probability"
				>
					{(xAt) => innings.map((label) => (
						<text key={label.inning} x={xAt(label.index)} y={H - 4} fontSize={10} fill="var(--bt-muted)" textAnchor={anchor(xAt(label.index))} data-testid="win-probability-inning">
							{label.inning}
						</text>
					))}
				</WinProbabilityLine>
			)}
		</Paper>
	);
}
