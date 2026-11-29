/**
 * The boxed-inning linescore (S2) beyond the final game the Box room tests use: no
 * linescore yet, and a game in progress whose later innings are empty boxes.
 */
import { MantineProvider } from "@mantine/core";
import {
	cleanup, render, screen, within,
} from "@testing-library/react";
import {
	afterEach, describe, expect, it,
} from "vitest";
import type { GamePayload } from "../../api/game.js";
import { Linescore } from "./Linescore.js";

afterEach(cleanup);

function rows(linescore: GamePayload["linescore"]): HTMLElement[]
{
	render(
		<MantineProvider>
			<Linescore linescore={linescore} away="NYM" home="WSH" />
		</MantineProvider>,
	);
	return screen.getAllByTestId("linescore-row");
}

describe("Linescore (S2)", () =>
{
	it("with no linescore: nine empty boxes per team and blank totals", () =>
	{
		const [away] = rows(null);
		const cells = within(away!).getAllByTestId("inning-cell");
		expect(cells).toHaveLength(9);
		expect(cells.every((c) => c.textContent === "")).toBe(true);
		expect([...away!.querySelectorAll("td")].slice(-2).map((td) => td.textContent)).toEqual(["", ""]);
	});

	it("in progress: innings not reached are empty boxes; R sums the boxes", () =>
	{
		const [away, home] = rows({
			currentInning: 2,
			inningState: "Bottom",
			isTopInning: false,
			outs: 1,
			balls: 0,
			strikes: 0,
			teams: {
				away: {
					runs: 1,
					hits: 2,
					errors: 0,
				},
				home: {
					runs: 0,
					hits: 0,
					errors: 1,
				},
			},
			innings: [
				{
					num: 1,
					away: {
						runs: 1,
					},
					home: {
						runs: 0,
					},
				},
				{
					num: 2,
					away: {
						runs: 0,
					},
					home: {
						runs: null,
					},
				},
			],
		});
		expect(within(away!).getAllByTestId("inning-cell").map((c) => c.textContent)).toEqual(["1", "0", "", "", "", "", "", "", ""]);
		expect(within(home!).getAllByTestId("inning-cell")[1]).toHaveTextContent(/^$/);
		expect([...away!.querySelectorAll("td")].slice(-3).map((td) => td.textContent)).toEqual(["1", "2", "0"]);
	});
	it("S202 AC 4 team column: its header shows no \"Team\" text but still names the column for screen readers (#433; kept over A9's TEAM, A9-Q2)", () =>
	{
		rows(null);
		const header = screen.getByRole("columnheader", {
			name: "Team",
		});
		expect(within(header).getByText("Team").className).toMatch(/VisuallyHidden/);
		expect(screen.queryByText("TEAM")).toBeNull();
	});

	it("S202 AC 3 11 innings: the box still scrolls sideways, and every inning column keeps a nine-inning game's width rule", () =>
	{
		const widths = (innings: number) =>
		{
			const { container } = render(
				<MantineProvider>
					<Linescore
						linescore={{
							currentInning: innings,
							inningState: "End",
							isTopInning: false,
							outs: 3,
							balls: 0,
							strikes: 0,
							teams: {
								away: {
									runs: 0,
									hits: 0,
									errors: 0,
								},
								home: {
									runs: 0,
									hits: 0,
									errors: 0,
								},
							},
							innings: Array.from({
								length: innings,
							}, (_, i) => ({
								num: i + 1,
								away: {
									runs: 0,
								},
								home: {
									runs: 0,
								},
							})),
						}}
						away="NYM"
						home="WSH"
					/>
				</MantineProvider>,
			);
			const table = within(container).getByRole("table", {
				name: "Linescore",
			});
			expect(table.parentElement!.style.overflowX).toBe("auto");
			expect(table.style.tableLayout).toBe("fixed");
			const columns = within(container).getAllByTestId("linescore-column").map((col) => col.style.width);
			cleanup();
			return columns;
		};
		const nine = widths(9);
		const eleven = widths(11);
		// Innings, then R, H and E: twelve columns, and fourteen with two extra innings, all one rule.
		expect(nine).toHaveLength(12);
		expect(eleven).toHaveLength(14);
		expect(nine[0]).toMatch(/cqw/);
		expect(new Set([...nine, ...eleven])).toEqual(new Set([nine[0]]));
	});

	it("S202 AC 3 Box's use: without onChoose no inning is a control and no column is marked", () =>
	{
		rows(null);
		expect(screen.queryAllByRole("button")).toHaveLength(0);
		expect(document.querySelectorAll("[aria-current], [data-selected]")).toHaveLength(0);
	});
});
