/**
 * S108 (pre-PR review): the Win Probability occupant is loaded the first time a row shows it, and that load
 * can fail (a deploy lands, or the connection drops, with the scoreboard open). A failed load must not take
 * the app down: the rows stay, each slot box stays empty, and the next mount of a row tries the load again.
 * An occupant that throws while drawing one row's odd data empties that row's box only.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { MantineProvider } from "@mantine/core";
import {
	act, cleanup, render, screen,
} from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import {
	afterEach, describe, expect, it, vi,
} from "vitest";
import type { ScheduleDayPayload } from "../../api/schedule.js";
import { GameRowSlot } from "./GameRowSlot.js";
import type { ScoreboardGame } from "./ScoreboardModule.js";

const loads = vi.fn();
/** The gamePk whose occupant throws while drawing, as odd data might make it. */
const BROKEN_PK = 1;

// The first load fails, as a dropped connection would; the next one arrives.
vi.mock("./SlotWinProbability.js", () =>
{
	loads();
	if (loads.mock.calls.length === 1) throw new Error("Failed to fetch dynamically imported module");
	return {
		SlotWinProbability: ({ game }: { game: ScoreboardGame }) =>
		{
			if (game.gamePk === BROKEN_PK) throw new Error("odd data");
			return <p data-testid="slot-win-probability">{game.gamePk}</p>;
		},
	};
});

const FIXTURES = join(dirname(fileURLToPath(import.meta.url)), "../../../../fixtures");
const SCHEDULE = JSON.parse(readFileSync(join(FIXTURES, "schedule-2026-09-05.json"), "utf8")) as ScheduleDayPayload;
const FINAL = SCHEDULE.games[0]!;

function withLine(game: ScoreboardGame, gamePk: number): ScoreboardGame
{
	return {
		...game,
		gamePk,
		winProbability: {
			points: [50, 30],
			current: 30,
		},
	};
}

function Rows({ pks }: { pks: number[] })
{
	return (
		<MantineProvider>
			<MemoryRouter>
				<p>scoreboard</p>
				{pks.map((pk) => <GameRowSlot key={pk} game={withLine(FINAL, pk)} setting="winProbability" />)}
			</MemoryRouter>
		</MantineProvider>
	);
}

async function flush()
{
	for (let i = 0; i < 5; i++) await act(async () => new Promise((resolve) => setTimeout(resolve, 0)));
}

afterEach(() =>
{
	cleanup();
	vi.restoreAllMocks();
});

describe("a failed load of the Win Probability occupant (S108)", () =>
{
	it("S108 AC 3 failed load: the rows stay with empty slot boxes, and the next mount retries the load", async () =>
	{
		vi.spyOn(console, "error").mockImplementation(() => undefined);
		const first = render(<Rows pks={[10, 11]} />);
		await flush();
		expect(loads).toHaveBeenCalledTimes(1);
		expect(screen.getByText("scoreboard")).toBeInTheDocument();
		const boxes = screen.getAllByTestId("game-row-slot");
		expect(boxes).toHaveLength(2);
		expect(boxes.map((box) => box.textContent)).toEqual(["", ""]);

		first.unmount();
		render(<Rows pks={[10, 11]} />);
		await flush();
		expect(loads).toHaveBeenCalledTimes(2);
		expect(screen.getAllByTestId("slot-win-probability").map((el) => el.textContent)).toEqual(["10", "11"]);

		// A row whose occupant throws while drawing empties its own box only; the loaded occupant is kept,
		// so the healthy row stays as it was and nothing loads again.
		cleanup();
		render(<Rows pks={[10, BROKEN_PK]} />);
		await flush();
		expect(screen.getByText("scoreboard")).toBeInTheDocument();
		expect(screen.getAllByTestId("game-row-slot").map((box) => box.textContent)).toEqual(["10", ""]);
		expect(loads).toHaveBeenCalledTimes(2);
	});
});
