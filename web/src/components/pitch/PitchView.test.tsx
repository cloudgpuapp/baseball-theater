/**
 * S204 AC 4: game-rooms A9's pitch view, its structure at each pairing. `Layout=Stacked` at mobile: cards, zone,
 * links, the side-and-top view, then the pitch list, with no label. `Layout=Split` at medium and desktop: the
 * cards, zone, links and side-and-top view in a left column 326px wide, and the list on the right under
 * `PITCHES · newest first`. jsdom does no layout, so the widths and heights the browser lays out are measured by
 * `e2e/flows/pitch-view.spec.ts`; this reads the order and the columns. Then Plays' host of it, `AtBatViewer`, on an
 * at-bat with nothing to replay.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { AtBat } from "@bt/domain";
import { MantineProvider } from "@mantine/core";
import {
	cleanup, fireEvent, render, screen, within,
} from "@testing-library/react";
import {
	afterEach, describe, expect, it, vi,
} from "vitest";
import { AtBatViewer } from "./AtBatViewer.js";
import { PitchView } from "./PitchView.js";

const PLAYS: AtBat[] = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../../../../fixtures/plays-823823.json"), "utf8"));
const AT_BAT = PLAYS.find((play) => play.pitches.filter((pitch) => pitch.pitchData).length >= 3)!;

afterEach(cleanup);

/** The pitch view at `variant`, no pitch chosen, its side-and-top view opened. */
function opened(variant: "mobile" | "medium" | "desktop"): HTMLElement
{
	render(<MantineProvider><PitchView plays={PLAYS} atBat={AT_BAT} variant={variant} chosen={null} onChoose={() => undefined} /></MantineProvider>);
	fireEvent.click(screen.getByRole("button", {
		name: "Show side and top views",
	}));
	return screen.getByTestId("pitch-view");
}

/** The pieces of the pitch view found inside `root`, in document order, each named by what it is. */
function order(root: HTMLElement): string[]
{
	const found: [string, Element | null][] = [
		["cards", within(root).queryByTestId("matchup-cards")],
		["zone", within(root).queryByTestId("catcher-view")],
		["links", within(root).queryByRole("button", {
			name: "Animate pitch",
		})],
		["views", within(root).queryByRole("img", {
			name: /^Side view/,
		})],
		["list", within(root).queryByRole("list", {
			name: "Pitch sequence",
		})],
	];
	const pieces = found.filter((piece): piece is [string, Element] => piece[1] !== null);
	return pieces.sort(([, a], [, b]) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1)).map(([name]) => name);
}

describe("S204: the pitch view's layout (game-rooms A9)", () =>
{
	it("S204 AC 4 stacked: at mobile, cards, zone, links, the side-and-top view, then the list, in one column with no label", () =>
	{
		const root = opened("mobile");
		expect(root).toHaveAttribute("data-layout", "stacked");
		expect(order(root)).toEqual(["cards", "zone", "links", "views", "list"]);
		expect(within(root).queryByTestId("pitch-view-left")).toBeNull();
		expect(root).not.toHaveTextContent(/PITCHES/);
	});

	for (const variant of ["medium", "desktop"] as const)
	{
		it(`S204 AC 4 split ${variant}: the cards, zone, links and side-and-top view in a 326px left column; the list on the right under PITCHES · newest first`, () =>
		{
			const root = opened(variant);
			expect(root).toHaveAttribute("data-layout", "split");
			const left = within(root).getByTestId("pitch-view-left");
			const right = within(root).getByTestId("pitch-view-right");
			expect(left.style.width).toBe("326px");
			expect(left.style.flex).toBe("0 0 326px");
			expect([...root.children]).toEqual([left, right]);
			expect(order(left)).toEqual(["cards", "zone", "links", "views"]);
			expect(order(right)).toEqual(["list"]);
			expect(right.firstElementChild).toHaveTextContent(/^PITCHES · newest first$/);
		});
	}
});

describe("the pitch view's zone dots (S204)", () =>
{
	it("a dot toggles its pitch as a row does: tapping the chosen pitch's dot closes it, another's chooses that one", () =>
	{
		const [first, second] = AT_BAT.pitches.filter((pitch) => pitch.pitchData);
		const onChoose = vi.fn();
		render(<MantineProvider><PitchView plays={PLAYS} atBat={AT_BAT} variant="mobile" chosen={first!.pitchNumber} onChoose={onChoose} /></MantineProvider>);
		fireEvent.click(screen.getByRole("button", {
			name: `Pitch ${first!.pitchNumber}`,
		}));
		expect(onChoose).toHaveBeenLastCalledWith(null);
		fireEvent.click(screen.getByRole("button", {
			name: `Pitch ${second!.pitchNumber}`,
		}));
		expect(onChoose).toHaveBeenLastCalledWith(second!.pitchNumber);
	});
});

describe("AtBatViewer (S204)", () =>
{
	it("an at-bat with no tracked pitch is settled as soon as it opens: with nothing to replay, data-replayed turns true", () =>
	{
		const untracked: AtBat = {
			...AT_BAT,
			pitches: AT_BAT.pitches.map((pitch) => ({
				...pitch,
				pitchData: null,
				hitData: null,
			})),
		};
		const viewer = (autoplay: number) => <MantineProvider><AtBatViewer plays={PLAYS} atBat={untracked} variant="mobile" autoplay={autoplay} /></MantineProvider>;
		const { rerender } = render(viewer(0));
		expect(screen.getByTestId("at-bat-viewer")).toHaveAttribute("data-replayed", "false");
		rerender(viewer(1));
		expect(screen.getByTestId("at-bat-viewer")).toHaveAttribute("data-replayed", "true");
	});
});
