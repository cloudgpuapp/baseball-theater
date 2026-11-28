import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import {
	mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
	afterAll, describe, expect, it,
} from "vitest";

// `pnpm verify` runs its tests before `pnpm build`, so on a clean checkout there
// is no `web/dist` to measure. Instead this builds a stand-in tree whose entry
// chunk and hls.js chunk (S251, #500) match the committed `.size-limit.json`
// globs, and runs size-limit there with the repo's own config and plugins — only
// the budgets are changed, when a test changes them. It runs the exact command
// `pnpm size` runs, whose `--json` output names each asset.
const repo = join(import.meta.dirname, "..", "..");
const config = JSON.parse(readFileSync(join(repo, ".size-limit.json"), "utf8"));
const [bin, ...args] = JSON.parse(readFileSync(join(repo, "package.json"), "utf8")).scripts.size.split(" ");
const dir = mkdtempSync(join(tmpdir(), "bt-size-limit-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const assets = join(dir, "web", "dist", "assets");
mkdirSync(assets, { recursive: true });
// Random bytes don't compress, so ~6 KB stays ~6 KB gzipped.
writeFileSync(join(assets, "index-stand1n.js"), `export const blob = "${randomBytes(4096).toString("base64")}";\n`);
// The hls.js chunk's stand-in (Vite names it after `hls.js/light`'s file), as small.
writeFileSync(join(assets, "hls.light-stand1n.js"), `export const blob = "${randomBytes(4096).toString("base64")}";\n`);
symlinkSync(join(repo, "node_modules"), join(dir, "node_modules"), "dir");
writeFileSync(join(dir, "package.json"), readFileSync(join(repo, "package.json")));

/** Run size-limit in the stand-in tree with every entry's limit set to `limit`, or each at its committed limit when `limit` is undefined. */
function sizeLimit(limit)
{
	writeFileSync(join(dir, ".size-limit.json"), JSON.stringify(config.map((entry) => ({ ...entry, limit: limit ?? entry.limit }))));
	try
	{
		const stdout = execFileSync(join(repo, "node_modules", ".bin", bin), args, { cwd: dir, encoding: "utf8", stdio: "pipe" });
		return { status: 0, output: stdout };
	}
	catch (e)
	{
		const err = /** @type {{ status: number; stdout: string; stderr: string }} */ (e);
		return { status: err.status, output: `${err.stdout}${err.stderr}` };
	}
}

describe("size-limit budget (.size-limit.json)", () =>
{
	it("S251 AC 6: the entry chunk keeps its budget (210 KB since S108) first; the hls.js chunk has its own 120 KB after it, and both pass at their own limits", () =>
	{
		expect(config.map((entry) => entry.limit)).toEqual(["210 KB", "120 KB"]);
		expect(config.map((entry) => entry.path)).toEqual(["web/dist/assets/index-*.js", "web/dist/assets/hls.light-*.js"]);
		const { status, output } = sizeLimit();
		expect(status).toBe(0);
		// Each entry measured its own stand-in: neither glob reaches the other's chunk.
		for (const result of JSON.parse(output)) expect(result.size).toBeLessThan(10000);
	});

	it("exits nonzero and names the asset when the budget is lowered to 1 KB", () =>
	{
		const { status, output } = sizeLimit("1 KB");
		expect(status).not.toBe(0);
		const [result] = JSON.parse(output);
		expect(result).toMatchObject({ name: config[0].name, passed: false });
		expect(result.name).toContain("web/dist/assets/index-");
	});
});
