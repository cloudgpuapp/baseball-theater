import type { ReactNode } from "react";

/**
 * Where the value at `index` of `count` falls across a line `width` wide: the first at 0, the last at `width`, a
 * single value in the middle. The line's own x, exported so a caller drawing labels outside the SVG (the Live
 * room's card, in percent) places them where the line puts its points.
 */
// eslint-disable-next-line react-refresh/only-export-components -- shared with the card, which draws labels outside the line; Fast Refresh just reloads this module
export function winProbabilityX(index: number, count: number, width: number): number
{
	return count === 1 ? width / 2 : (index / (count - 1)) * width;
}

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
 * With `fill` the SVG has no size of its own: it stretches to its box's width and height, its drawing with it
 * (`preserveAspectRatio="none"`), the line and the 50% line keeping their stroke widths, so a card sized by its
 * slot draws the plot at its full size (game-rooms A9's `split-visuals` constraint edit, S268). Text drawn as
 * `children` would stretch with it, so a filling caller draws its labels outside (`winProbabilityX`).
 */
export function WinProbabilityLine({
	values, width, height, plotHeight = height, label, testId, fill = false, children,
}: {
	values: readonly number[];
	width: number;
	height: number;
	plotHeight?: number;
	/** The chart's accessible name. */
	label: string;
	testId: string;
	/** Stretch to the box's width and height rather than keep the drawing's shape. */
	fill?: boolean;
	/** Drawn inside the SVG after the line, given where each value's x falls. */
	children?: (xAt: (index: number) => number) => ReactNode;
})
{
	const n = values.length;
	const x = (i: number) => winProbabilityX(i, n, width);
	const y = (value: number) => plotHeight - (value / 100) * plotHeight;
	const line = values.map((value, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(value).toFixed(1)}`).join(" ");
	const area = `${line} L${x(n - 1).toFixed(1)},${plotHeight} L${x(0).toFixed(1)},${plotHeight} Z`;
	return (
		<svg
			viewBox={`0 0 ${width} ${height}`}
			width="100%"
			{...fill && {
				height: "100%",
				preserveAspectRatio: "none",
				style: {
					display: "block",
				},
			}}
			role="img"
			aria-label={label}
			data-testid={`${testId}-chart`}
		>
			<path d={area} fill="var(--bt-accent)" fillOpacity={0.12} data-testid={`${testId}-area`} />
			<line x1={0} x2={width} y1={y(50)} y2={y(50)} stroke="var(--bt-light)" strokeWidth={1} strokeDasharray="3 3" vectorEffect={fill ? "non-scaling-stroke" : undefined} data-testid={`${testId}-midline`} />
			<path d={line} fill="none" stroke="var(--bt-accent)" strokeWidth={2} strokeLinejoin="round" vectorEffect={fill ? "non-scaling-stroke" : undefined} data-testid={`${testId}-line`} data-points={n} />
			{children?.(x)}
		</svg>
	);
}
