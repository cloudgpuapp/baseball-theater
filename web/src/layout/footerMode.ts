import { useLayoutEffect } from "react";

/**
 * What the page under the shell tells it about the page's end (S142): `"live"`, A13's Live strip, while
 * the page's live WebSocket is open; `"plain"` and `"none"` draw nothing. Since S285 no page ends in a
 * footer (shell-scoreboard A20; owner, 2026-12-01: "Put it at the bottom as if the footer were still
 * there but 0 height"), so only the strip is left; the two quiet modes stay because the pages still say
 * which they mean: `"none"` on the account-deleted Settings page for good (standings-search-settings A5),
 * and on any page while it shows its loading state, so a strip never sits at the window's bottom under a
 * loading page (`<main>` fills the leftover height, B525) to be pushed down when taller content arrives, a
 * layout shift (CI's Lighthouse budget, CLS ≤ 0.1).
 */
export type FooterMode = "plain" | "live" | "none";

/** The setter `AppShellLayout` hands each page beside `variant` (`children(variant, setFooter)`). */
export type SetFooterMode = (mode: FooterMode) => void;

/**
 * A page's say over the shell's page end (S142; since S285 only the Live strip): sets `mode` while the
 * page is mounted and puts it back to `"plain"` when it unmounts, so the next page never inherits a
 * strip. `setFooter` is optional because a page rendered on its own (a test with no shell) has no
 * shell to tell. A layout effect, so a page never paints one frame with a strip it doesn't want. The
 * shell's `useState` setter is stable, so this runs again only when `mode` does.
 *
 * `null` is no say at all: a wrapper (the default day, the session gate) that only holds the strip
 * back while it waits passes `null` once it renders the page, since a parent's layout effect runs
 * after its child's and would otherwise overwrite the page's own mode.
 */
export function useFooterMode(setFooter: SetFooterMode | undefined, mode: FooterMode | null): void
{
	useLayoutEffect(() =>
	{
		if (!setFooter || mode === null) return;
		setFooter(mode);
		return () => setFooter("plain");
	}, [setFooter, mode]);
}
