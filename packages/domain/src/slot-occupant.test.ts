import {
	describe, expect, it,
} from "vitest";
import type { GamePhase } from "./game-phase.js";
import { GAME_ROW_SLOTS } from "./settings.js";
import type { GameRowSlot } from "./settings.js";
import type { SlotOccupant } from "./slot-occupant.js";
import {
	countShorthand, probableLine, slotOccupant,
} from "./slot-occupant.js";

/** A served line (S161): the home team's chance after two at-bats. */
const LINE = {
	points: [50, 41.2],
	current: 41.2,
};

describe("slotOccupant (S67)", () =>
{
	it.each([
		["status", "final", "pitchersOfRecord"],
		["status", "live", "count"],
		["status", "pregame", null],
		["roomMenu", "final", "roomMenu"],
		["roomMenu", "live", "roomMenu"],
		["roomMenu", "pregame", "roomMenu"],
	] as [GameRowSlot, GamePhase, SlotOccupant | null][])("S171 AC 1: slotOccupant: %s on a %s game → %s", (setting, phase, occupant) =>
	{
		// Status and Room Menu don't read the line: the same answer with and without one.
		expect(slotOccupant(setting, phase, LINE)).toBe(occupant);
		expect(slotOccupant(setting, phase, null)).toBe(occupant);
	});

	it.each([
		["status", "final", true, "pitchersOfRecord"],
		["status", "final", false, "pitchersOfRecord"],
		["status", "live", true, "count"],
		["status", "live", false, "count"],
		["status", "pregame", true, null],
		["status", "pregame", false, null],
		["roomMenu", "final", true, "roomMenu"],
		["roomMenu", "final", false, "roomMenu"],
		["roomMenu", "live", true, "roomMenu"],
		["roomMenu", "live", false, "roomMenu"],
		["roomMenu", "pregame", true, "roomMenu"],
		["roomMenu", "pregame", false, "roomMenu"],
		["winProbability", "final", true, "winProbability"],
		["winProbability", "final", false, "pitchersOfRecord"],
		["winProbability", "live", true, "winProbability"],
		["winProbability", "live", false, "count"],
		["winProbability", "pregame", true, null],
		["winProbability", "pregame", false, null],
	] as [GameRowSlot, GamePhase, boolean, SlotOccupant | null][])("S108 AC 2: slotOccupant: %s on a %s game, line %s → %s", (setting, phase, hasLine, occupant) =>
	{
		expect(slotOccupant(setting, phase, hasLine ? LINE : null)).toBe(occupant);
		// No line at all (a row cached before S161 has no key) is the same as a null one.
		if (!hasLine) expect(slotOccupant(setting, phase, undefined)).toBe(occupant);
	});

	it("S108 AC 2: the table covers every setting, phase and line; only Status and Win Probability before first pitch draw no box", () =>
	{
		const phases: GamePhase[] = ["pregame", "live", "final"];
		const empty = GAME_ROW_SLOTS.flatMap((setting) => phases.flatMap((phase) => [true, false]
			.filter((hasLine) => slotOccupant(setting, phase, hasLine ? LINE : null) === null)
			.map((hasLine) => `${setting}/${phase}/${hasLine}`)));
		expect(empty).toEqual(["status/pregame/true", "status/pregame/false", "winProbability/pregame/true", "winProbability/pregame/false"]);
	});
});

describe("probableLine (S67)", () =>
{
	it("W-L, ERA as the frame draws it", () =>
	{
		expect(probableLine({
			wins: 11,
			losses: 5,
			era: "3.12",
		})).toBe("11-5, 3.12");
	});

	it("leaves out what MLB didn't send; null when it sent nothing", () =>
	{
		expect(probableLine({
			wins: null,
			losses: null,
			era: "0.00",
		})).toBe("0.00");
		expect(probableLine({
			wins: 0,
			losses: 1,
			era: null,
		})).toBe("0-1");
		expect(probableLine({
			wins: null,
			losses: null,
			era: null,
		})).toBeNull();
	});
});

describe("countShorthand (S67)", () =>
{
	it("balls-strikes, then outs, as the frame writes it", () =>
	{
		expect(countShorthand({
			balls: 0,
			strikes: 2,
			outs: 2,
		})).toBe("0-2, 2 out");
		expect(countShorthand({
			balls: 3,
			strikes: 1,
			outs: null,
		})).toBe("3-1");
	});

	it("null until MLB sends a count", () =>
	{
		expect(countShorthand({
			balls: null,
			strikes: 0,
			outs: 1,
		})).toBeNull();
	});
});
