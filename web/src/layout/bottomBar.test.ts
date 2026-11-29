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
const scrollPadding = () => document.documentElement.style.getPropertyValue("scroll-padding-bottom");

/** A ResizeObserver stand-in that records what it observes and lets a test report a resize. */
class RecordingObserver
{
	static last: RecordingObserver | null = null;
	readonly targets: Element[] = [];
	constructor(readonly callback: () => void)
	{
		RecordingObserver.last = this;
	}

	observe(target: Element): void
	{
		this.targets.push(target);
	}

	unobserve(): void
	{}

	disconnect(): void
	{
		this.targets.length = 0;
	}
}

afterEach(() =>
{
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
});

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
		expect(scrollPadding()).toBe("52px");
		expect(heard).toHaveBeenCalledTimes(1);

		// At the page's end it rests above the footer, higher on the screen.
		box.top = window.innerHeight - 200;
		window.dispatchEvent(new Event("scroll"));
		expect(bottomBarClearance()).toBe(200);
		expect(cssVar()).toBe("200px");
		// The scroll padding is the bar's own band, not the footer under it at rest.
		expect(scrollPadding()).toBe("52px");
		expect(heard).toHaveBeenCalledTimes(2);

		// A scroll that doesn't move it tells nobody.
		window.dispatchEvent(new Event("scroll"));
		expect(heard).toHaveBeenCalledTimes(2);

		detach();
		expect(bottomBarClearance()).toBe(0);
		expect(cssVar()).toBe("");
		expect(scrollPadding()).toBe("");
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

	it("re-measures when its parent resizes with no scroll (an at-bat closing on a page shorter than the screen)", () =>
	{
		vi.stubGlobal("ResizeObserver", RecordingObserver);
		const parent = document.createElement("div");
		const box = {
			top: window.innerHeight - 300,
			height: 52,
		};
		const element = bar(box);
		parent.appendChild(element);
		const detach = bottomBar(element)!;
		const observer = RecordingObserver.last!;
		expect(observer.targets).toContain(parent);
		expect(bottomBarClearance()).toBe(300);
		// The open at-bat collapses: the panel shrinks, the bar moves down, and no scroll event fires.
		box.top = window.innerHeight - 200;
		observer.callback();
		expect(bottomBarClearance()).toBe(200);
		expect(cssVar()).toBe("200px");
		detach();
	});

	it("a change of the bar's height at the same reach (a new safe-area inset) still updates the scroll padding", () =>
	{
		const heard = vi.fn();
		const off = onBottomBar(heard);
		const box = {
			top: window.innerHeight - 52,
			height: 52,
		};
		const detach = bottomBar(bar(box))!;
		expect(scrollPadding()).toBe("52px");
		heard.mockClear();
		// Pinned at the bottom the reach is the height; here the bar rests higher with a taller band.
		box.top = window.innerHeight - 200;
		box.height = 52;
		window.dispatchEvent(new Event("scroll"));
		expect(scrollPadding()).toBe("52px");
		box.height = 86;
		window.dispatchEvent(new Event("scroll"));
		expect(bottomBarClearance()).toBe(200);
		expect(scrollPadding()).toBe("86px");
		// The reach didn't move this time, so the floating boxes aren't told.
		expect(heard).toHaveBeenCalledTimes(1);
		detach();
		off();
	});
});
