/**
 * The docked bottom bar's reach (S202): measured from the screen's bottom to the bar's top, published
 * as `--bt-bottom-bar` and to listeners, re-measured on scroll, and cleared when the bar goes.
 */
import {
	afterEach, describe, expect, it, vi,
} from "vitest";
import {
	BOTTOM_BAR_VAR, bottomBar, bottomBarClearance, onBottomBar,
} from "./bottomBar.js";

/** A bar whose box sits from `top` to `top + height` on the screen. */
function bar(box: { top: number;
	height: number; }): HTMLElement
{
	const element = document.createElement("nav");
	element.getBoundingClientRect = () => ({
		top: box.top,
		bottom: box.top + box.height,
		height: box.height,
	}) as DOMRect;
	return element;
}

const cssVar = () => document.documentElement.style.getPropertyValue(BOTTOM_BAR_VAR);

afterEach(() => vi.restoreAllMocks());

describe("bottomBar (S202)", () =>
{
	it("publishes how far up the bar reaches, follows it as the page scrolls, and clears when it goes", () =>
	{
		const heard = vi.fn();
		const off = onBottomBar(heard);
		const box = {
			top: window.innerHeight - 52,
			height: 52,
		};
		const detach = bottomBar(bar(box))!;
		expect(bottomBarClearance()).toBe(52);
		expect(cssVar()).toBe("52px");
		expect(heard).toHaveBeenCalledTimes(1);

		// At the page's end it rests above the footer, higher on the screen.
		box.top = window.innerHeight - 200;
		window.dispatchEvent(new Event("scroll"));
		expect(bottomBarClearance()).toBe(200);
		expect(cssVar()).toBe("200px");
		expect(heard).toHaveBeenCalledTimes(2);

		// A scroll that doesn't move it tells nobody.
		window.dispatchEvent(new Event("scroll"));
		expect(heard).toHaveBeenCalledTimes(2);

		detach();
		expect(bottomBarClearance()).toBe(0);
		expect(cssVar()).toBe("");
		expect(heard).toHaveBeenCalledTimes(3);
		off();
	});

	it("a bar not laid out (a hidden tab) reaches nothing; a null ref does nothing", () =>
	{
		expect(bottomBar(null)).toBeUndefined();
		const detach = bottomBar(bar({
			top: 0,
			height: 0,
		}))!;
		expect(bottomBarClearance()).toBe(0);
		expect(cssVar()).toBe("");
		detach();
	});
});
