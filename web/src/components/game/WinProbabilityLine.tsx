import type { ReactNode } from "react";

/**
 * The one drawing of a win-probability line (S106's, shared since S108; ADR-025): the line,
 * the area under it and a dashed 50% line, as one SVG with no charting library. `values` are
 * chances in percent (0–100), one per at-bat in game order, drawn rising as they grow; the
 * caller decides whose chance that is (the Live room's card draws the home team's, the
 * scoreboard's Win Probability slot the away team's, A7). The SVG is `width` × `height` in
 * its own units and scales to its box's width; the plot takes the top `plotHeight` of it, so
 * a caller can keep room underneath for labels it draws as `children` (the card's innings),
 * placed with `xAt`. A single value sits in the middle. `testId` prefixes each part's
 * `data-testid` (`-chart`, `-area`, `-midline`, `-line`), so each caller's tests find their own.
 */
export function WinProbabilityLine({
	values, width, height, plotHeight = height, label, testId, children,
}: {
	values: readonly number[];
	width: number;
	height: number;
	plotHeight?: number;
	/** The chart's accessible name. */
	label: string;
	testId: string;
	/** Drawn inside the SVG after the line, given where each value's x falls. */
	children?: (xAt: (index: number) => number) => ReactNode;
})
{
	const n = values.length;
	const x = (i: number) => n === 1 ? width / 2 : (i / (n - 1)) * width;
	const y = (value: number) => plotHeight - (value / 100) * plotHeight;
	const line = values.map((value, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(value).toFixed(1)}`).join(" ");
	const area = `${line} L${x(n - 1).toFixed(1)},${plotHeight} L${x(0).toFixed(1)},${plotHeight} Z`;
	return (
		<svg viewBox={`0 0 ${width} ${height}`} width="100%" role="img" aria-label={label} data-testid={`${testId}-chart`}>
			<path d={area} fill="var(--bt-accent)" fillOpacity={0.12} data-testid={`${testId}-area`} />
			<line x1={0} x2={width} y1={y(50)} y2={y(50)} stroke="var(--bt-light)" strokeWidth={1} strokeDasharray="3 3" data-testid={`${testId}-midline`} />
			<path d={line} fill="none" stroke="var(--bt-accent)" strokeWidth={2} strokeLinejoin="round" data-testid={`${testId}-line`} data-points={n} />
			{children?.(x)}
		</svg>
	);
}
