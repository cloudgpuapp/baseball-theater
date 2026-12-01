// @bt-targets: web, functions
/**
 * S285 (shell-scoreboard A20, ratified 2026-12-01): no page ends in a footer, the menu gains a More list
 * that always starts collapsed, and the menu's foot holds the version link, the copyright line and the
 * legal links (owner, 2026-12-01: "Footer redesign. This is how I want it. … move the rest of the footer
 * content to the sidebar as shown here"; asked whether More remembers: "Always starts collapsed").
 *
 * AC 7, in the browser at each of the config's three pairings: More opens from collapsed and its
 * Changelog link opens the change log; and a page has no footer under it while the menu foot's
 * Attributions link opens the Attributions page. The menu is the rail at desktop and the drawer, opened
 * from the header's menu button, at mobile and medium.
 */
import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

/** The menu as the fan sees it at this pairing: the rail at desktop, the opened drawer below that. */
async function openMenu(page: Page, project: string): Promise<Locator>
{
	if (project === "desktop") return page.getByRole("navigation", {
		name: "Main",
	});
	await page.getByRole("button", {
		name: "Open navigation",
	}).click();
	const drawer = page.getByRole("dialog");
	await expect(drawer).toBeVisible();
	return drawer;
}

test("S285 AC 7 more starts collapsed and opens", async ({ page }, testInfo) =>
{
	await page.goto("/standings");
	const menu = await openMenu(page, testInfo.project.name);
	const more = menu.getByRole("button", {
		name: "More",
	});
	await expect(more).toHaveAttribute("aria-expanded", "false");
	await expect(menu.getByRole("link", {
		name: "About",
	})).toHaveCount(0);
	await more.click();
	await expect(more).toHaveAttribute("aria-expanded", "true");
	const changelog = menu.getByRole("link", {
		name: "Changelog",
		exact: true,
	});
	await expect(changelog).toBeVisible();
	await changelog.click();
	await expect(page).toHaveURL(/\/changelog$/);
	await expect(page.getByRole("heading", {
		level: 1,
		name: "Changelog",
	})).toBeVisible();
});

test("S285 AC 7 no footer and the menu foot links", async ({ page }, testInfo) =>
{
	await page.goto("/standings");
	await expect(page.getByRole("main")).toBeVisible();
	await expect(page.getByRole("heading", {
		level: 1,
	}).first()).toBeVisible();
	await expect(page.locator("footer")).toHaveCount(0);
	await expect(page.getByRole("contentinfo")).toHaveCount(0);
	const menu = await openMenu(page, testInfo.project.name);
	await menu.getByTestId("menu-foot").getByRole("link", {
		name: "Attributions",
	}).click();
	await expect(page).toHaveURL(/\/attributions$/);
	await expect(page.getByRole("heading", {
		level: 1,
		name: "Attributions",
	})).toBeVisible();
	await expect(page.locator("footer")).toHaveCount(0);
});
