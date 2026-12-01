/**
 * The bar a page docks at the screen's bottom (S202: the Plays room's inning picker strip at mobile,
 * game-rooms A9), and how far up it reaches, so the boxes that float at the screen's bottom right
 * (the update notice, the after-update notice, the corner player) sit above it rather than over it
 * (owner, 2026-11-29, A9-Q7: "Above the strip (Recommended)").
 *
 * The bar is `position: sticky` in the page's content, not fixed: while the page scrolls it stays at
 * the screen's bottom edge, and at the page's end it comes to rest above the Live strip (the footer until
 * S285), higher up, or at the page's end where there is none. So its
 * reach is measured, not assumed: the distance from the screen's bottom to its top, re-measured as the
 * page scrolls, as the window or the bar resizes, and as the bar's parent resizes (an at-bat opening or
 * closing on a page shorter than the screen moves the bar with no scroll, and the shell's minimum
 * height keeps the body from resizing then). It is published three ways: as the CSS variable
 * `--bt-bottom-bar` on the document (unset when no bar shows), which the notices' fixed `bottom` reads
 * with no script of their own; as the document's `scroll-padding-bottom` (the bar's own height), so an
 * element scrolled into view (keyboard focus) clears the bar; and through `bottomBarClearance` / `onBottomBar` for the corner
 * player, which already measures what it floats above. Only one bar shows at a time (one page at a time).
 */

/** The CSS variable the floating boxes read: how far up from the screen's bottom the bar reaches. */
export const BOTTOM_BAR_VAR = "--bt-bottom-bar";

let clearance = 0;
/** The scroll padding last published: the bar's own height, at most its reach. */
let padding = 0;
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

/**
 * Records the bar's reach and height and tells the CSS variable, the scroll padding and the listeners,
 * when either changed. The scroll padding is the bar's own band (its height, at most its reach): at rest
 * above the Live strip the reach also spans the strip, which the bar doesn't cover.
 */
function publish(next: number, height: number): void
{
	const band = Math.min(next, height);
	if (next === clearance && band === padding) return;
	const moved = next !== clearance;
	clearance = next;
	padding = band;
	const root = document.documentElement.style;
	if (next > 0) root.setProperty(BOTTOM_BAR_VAR, `${next}px`);
	else root.removeProperty(BOTTOM_BAR_VAR);
	if (band > 0) root.setProperty("scroll-padding-bottom", `${band}px`);
	else root.removeProperty("scroll-padding-bottom");
	if (moved) for (const listen of listeners) listen();
}

/**
 * The callback ref the docked bar carries. While attached it measures the bar on every scroll, every
 * resize of the window, the bar or its parent (a sticky bar moves only then) and publishes its reach;
 * detached, the reach is 0 again.
 */
export function bottomBar(element: HTMLElement | null): (() => void) | undefined
{
	if (!element) return undefined;
	const measure = () =>
	{
		const box = element.getBoundingClientRect();
		// A bar that isn't laid out (a hidden tab) or has scrolled wholly off the screen reaches nothing.
		const shown = box.height > 0 && box.bottom > 0 && box.top < window.innerHeight;
		publish(shown ? Math.round(window.innerHeight - box.top) : 0, shown ? Math.round(box.height) : 0);
	};
	const sizes = new ResizeObserver(measure);
	sizes.observe(element);
	if (element.parentElement) sizes.observe(element.parentElement);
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
		publish(0, 0);
	};
}
