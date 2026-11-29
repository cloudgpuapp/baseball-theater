/**
 * The bar a page docks at the screen's bottom (S202: the Plays room's inning picker strip at mobile,
 * game-rooms A9), and how far up it reaches, so the boxes that float at the screen's bottom right
 * (the update notice, the after-update notice, the corner player) sit above it rather than over it
 * (owner, 2026-11-29, A9-Q7: "Above the strip (Recommended)").
 *
 * The bar is `position: sticky` in the page's content, not fixed: while the page scrolls it stays at
 * the screen's bottom edge, and at the page's end it comes to rest above the footer, higher up. So its
 * reach is measured, not assumed: the distance from the screen's bottom to its top, re-measured as the
 * page scrolls or the window or the bar resizes. It is published two ways: as the CSS variable
 * `--bt-bottom-bar` on the document (`0px` when no bar shows), which the notices' fixed `bottom` reads
 * with no script of their own, and through `bottomBarClearance` / `onBottomBar` for the corner player,
 * which already measures what it floats above. Only one bar shows at a time (one page at a time).
 */

/** The CSS variable the floating boxes read: how far up from the screen's bottom the bar reaches. */
export const BOTTOM_BAR_VAR = "--bt-bottom-bar";

let clearance = 0;
const listeners = new Set<() => void>();

/** How far up from the screen's bottom the docked bar reaches, in px; 0 when none shows. */
export function bottomBarClearance(): number
{
	return clearance;
}

/** Calls `listen` whenever the bar's reach changes (it comes, goes, moves or resizes). Returns an unsubscribe. */
export function onBottomBar(listen: () => void): () => void
{
	listeners.add(listen);
	return () =>
	{
		listeners.delete(listen);
	};
}

/** Records the bar's reach and tells the CSS variable and the listeners, when it changed. */
function publish(next: number): void
{
	if (next === clearance) return;
	clearance = next;
	if (next > 0) document.documentElement.style.setProperty(BOTTOM_BAR_VAR, `${next}px`);
	else document.documentElement.style.removeProperty(BOTTOM_BAR_VAR);
	for (const listen of listeners) listen();
}

/**
 * The callback ref the docked bar carries. While attached it measures the bar on every scroll and
 * resize (a sticky bar moves only then) and publishes its reach; detached, the reach is 0 again.
 */
export function bottomBar(element: HTMLElement | null): (() => void) | undefined
{
	if (!element) return undefined;
	const measure = () =>
	{
		const box = element.getBoundingClientRect();
		// A bar that isn't laid out (a hidden tab) or has scrolled wholly off the screen reaches nothing.
		const shown = box.height > 0 && box.bottom > 0 && box.top < window.innerHeight;
		publish(shown ? Math.round(window.innerHeight - box.top) : 0);
	};
	const sizes = new ResizeObserver(measure);
	sizes.observe(element);
	window.addEventListener("scroll", measure, {
		passive: true,
	});
	window.addEventListener("resize", measure);
	measure();
	return () =>
	{
		sizes.disconnect();
		window.removeEventListener("scroll", measure);
		window.removeEventListener("resize", measure);
		publish(0);
	};
}
