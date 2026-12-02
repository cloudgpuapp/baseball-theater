/**
 * S293 AC 2, 4 and 6: every git question about a record goes to the records' repository, a record names the product
 * commit it shipped in, and a pre-cut entry keeps its product commit through migration/anchors.tsv. Each runs the
 * real tools (copied into a temporary product checkout) against today's layout and the separate one
 * (backlog-layout-fixture.ts), with a bare repository for the backlog's origin and no network.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
	afterEach, describe, expect, it,
} from "vitest";
import { recordsInGit } from "./backlog-dir.ts";
import type { Layout } from "./backlog-layout-fixture.ts";
import {
	commitIn, cut, gitIn, inlineLayout, newestRecord, passingGrader, runIn, separateLayout, shellIn, storyBody, writeIn,
} from "./backlog-layout-fixture.ts";
import { ledgerBase } from "./ledger.ts";
import { readStageRecords } from "./live-check.ts";
import { renderRecord } from "./text-records.ts";

let layouts: Layout[] = [];
afterEach(() =>
{
	layouts.forEach((l) => l.cleanup());
	layouts = [];
});
const both = (): Layout[] =>
{
	layouts = [inlineLayout(), separateLayout()];
	return layouts;
};
const one = (l: Layout): Layout =>
{
	layouts.push(l);
	return l;
};

/** The records folder as the records' repository names it. */
const recDir = (l: Layout) => (l.kind === "inline" ? "docs/v3/audit" : "audit");
/** Commits the records' repository (and pushes the backlog's, so origin/main has it). */
function commitRecords(l: Layout, message: string): string
{
	const sha = commitIn(l.kind === "inline" ? l.product : l.backlog!, message);
	if (l.kind === "separate")
	{
		gitIn(l.backlog!, "push", "-q", "origin", "main");
	}
	return sha;
}

/** A text record fragment for `id`, written under the fixture's records folder; returns its path there. */
function record(l: Layout, kind: "create" | "edit" | "migration" | "snapshot", id: string, stamp: string, body: string, extra: Record<string, unknown> = {}): string
{
	const name = `audit/${stamp.slice(0, 10)}/${stamp.replace(/[-:]/g, "")}-${id}-${kind}.md`;
	writeIn(l.records, name, renderRecord({
		kind,
		id,
		date: stamp.slice(0, 10),
		stamp,
		head: "h",
		body,
		...(kind === "create" ? {
			title: "t",
			reason: "r",
		} : {}),
		...extra,
	} as Parameters<typeof renderRecord>[0]));
	return name;
}

/** A review entry written through audit.sh (so it carries what the layout's writers write). */
function review(l: Layout, kind: "review" | "parity" = "review"): void
{
	const r = runIn(l, "bash", ["scripts/audit.sh", kind, "--verdict", "continue", "--trigger", "t", "--findings", "query: next 3 → none"]);
	expect(r.status, r.stderr).toBe(0);
}

/** A completion fragment for `id` with the given `Shipped in` cell, written by hand (as a pre-cut or hand-made entry). */
function completion(l: Layout, id: string, stamp: string, shipped: string): string
{
	const name = `audit/${stamp.slice(0, 10)}/${stamp.replace(/[-:]/g, "")}-${id}-completed.md`;
	writeIn(l.records, name, `## ${stamp.slice(0, 10)} — ${id} completed\n\n| | |\n|---|---|\n| Entry | story completion |\n| Captured (UTC) | \`${stamp}\` |\n| Shipped in | ${shipped} |\n`);
	return name;
}

describe("S293 AC 2: git questions go to the records' repository", () =>
{
	it("S293 AC 2: ledgerBase", () =>
	{
		for (const l of both())
		{
			review(l);
			const productHead = gitIn(l.product, "rev-parse", "--short", "HEAD");
			// Today's layout ships the entry in a product commit; the separate layout's writer committed it to the backlog itself.
			const recordsCommit = l.kind === "inline" ? commitRecords(l, "a review") : gitIn(l.backlog!, "rev-parse", "HEAD");
			const base = runIn(l, "node", ["scripts/backlog-vault/cli.ts", "ledger-base", "backlog"]).stdout.trim();
			const bases = runIn(l, "node", ["scripts/backlog-vault/cli.ts", "ledger-bases", "backlog"]).stdout.trim().split("\t");
			if (l.kind === "inline")
			{
				expect(base).toBe(recordsCommit.slice(0, base.length));
				expect(bases).toEqual([base, base]);
				expect(ledgerBase(l.product, "docs/v3/AUDIT.md", "backlog")).toBe(base);
			}
			else
			{
				// The product commit the review read, from its row; the records' commit from the backlog's history.
				expect(base).toBe(productHead);
				expect(recordsCommit.startsWith(bases[0]!)).toBe(true);
				expect(bases[1]).toBe(productHead);
				expect(ledgerBase(l.backlog!, "AUDIT.md", "backlog")).toBe(bases[0]);
				expect(runIn(l, "node", ["scripts/backlog-vault/cli.ts", "review-base", "backlog"]).stdout.trim()).toBe(`${productHead}+${bases[0]}`);
			}
		}
	});

	it("S293 AC 2: shipping_commit and story_tip", () =>
	{
		for (const l of both())
		{
			const head = gitIn(l.product, "rev-parse", "HEAD");
			completion(l, "S9", "2026-12-01T00:00:00Z", l.kind === "inline" ? "the commit that adds this entry" : `\`${head}\``);
			const added = commitRecords(l, "S9 done");
			const tip = shellIn(l, "story_tip S9").stdout.trim();
			expect(tip).toBe((l.kind === "inline" ? added : head).slice(0, tip.length));
			expect(tip.length).toBeGreaterThan(6);
			const ship = shellIn(l, ". scripts/lib/backlog-dir.sh; backlog_resolve; source scripts/lib/reverify.sh; shipping_commit \"$BT_BACKLOG_LEDGER\" S9").stdout.trim();
			expect(ship).toBe(tip);
		}
	});

	it("S293 AC 2: story_snapshot_file", () =>
	{
		for (const l of both())
		{
			const snap = record(l, "snapshot", "S9", "2026-12-01T00:00:01Z", storyBody("x"), {
				status: "done",
				record: "x",
			});
			const found = shellIn(l, "story_snapshot_file S9; story_snapshot_status S9").stdout.trim().split("\n");
			expect(found[0]).toBe(l.kind === "inline" ? `docs/v3/${snap}` : join(l.backlog!, snap));
			expect(found[1]).toBe("done");
		}
	});

	it("S293 AC 2: github.ts's fragment list", () =>
	{
		for (const l of both())
		{
			// A create record on the published ref only (stage today; the backlog's origin/main when separate).
			const name = record(l, "create", "S7", "2026-12-01T00:00:02Z", storyBody("seven"));
			commitRecords(l, "S7 created");
			const repo = l.kind === "inline" ? l.product : l.backlog!;
			const extra: Record<string, string> = {};
			if (l.kind === "inline")
			{
				gitIn(repo, "branch", "published");
				extra.BT_STAGE_REF = "published";
			}
			gitIn(repo, "reset", "-q", "--hard", "HEAD~1");
			expect(readFileSync(join(l.product, ".gitignore"), "utf8")).toContain("node_modules");
			const r = runIn(l, "node", ["scripts/backlog-vault/github.ts", "taken", "S7"], extra);
			expect(r.status, `${l.kind}: ${r.stderr}`).toBe(1);
			expect(r.stderr).toContain(name.split("/").at(-1)!.replace("-create.md", "").slice(0, 8));
		}
	});

	it("S293 AC 2: live-check.ts's records at a ref", () =>
	{
		for (const l of both())
		{
			record(l, "create", "S7", "2026-12-01T00:00:03Z", storyBody("seven"));
			commitRecords(l, "S7 created");
			const at = recordsInGit(l.product, {
				...l.env,
				...(l.kind === "inline" ? {
					BT_STAGE_REF: "HEAD",
				} : {}),
			});
			expect(at.dir).toBe(recDir(l));
			const recs = readStageRecords(at.git, at.ref, at.dir);
			expect(recs?.map((r) => `${r.id} ${r.kind} ${r.file}`)).toEqual(["S7 create 2026-12-01/20261201T000003Z-S7-create.md"]);
		}
	});

	it("S293 AC 2: audit.sh apply", () =>
	{
		for (const l of both())
		{
			record(l, "create", "S7", "2026-12-01T00:00:04Z", storyBody("seven"));
			const dirty = runIn(l, "bash", ["scripts/audit.sh", "apply"]);
			expect(dirty.status).toBe(2);
			expect(dirty.stderr).toContain(`apply needs a clean tree under ${recDir(l)}`);
			commitRecords(l, "S7 created");
			if (l.kind === "separate")
			{
				// A record committed but not pushed: the backlog checkout is ahead of origin/main.
				record(l, "edit", "S7", "2026-12-01T00:00:05Z", storyBody("seven again"));
				commitIn(l.backlog!, "unpushed");
				const ahead = runIn(l, "bash", ["scripts/audit.sh", "apply"]);
				expect(ahead.status).toBe(2);
				expect(ahead.stderr).toContain("apply runs on an up-to-date backlog checkout");
			}
			else
			{
				const offline = runIn(l, "bash", ["scripts/audit.sh", "apply"]);
				expect(offline.stderr).toContain("could not fetch origin");
			}
		}
	});

	it("S293 AC 2: audit.sh create", () =>
	{
		for (const l of both())
		{
			record(l, "create", "S7", "2026-12-01T00:00:06Z", storyBody("seven"));
			commitRecords(l, "S7 created");
			const repo = l.kind === "inline" ? l.product : l.backlog!;
			const extra: Record<string, string> = {};
			if (l.kind === "inline")
			{
				gitIn(repo, "branch", "published");
				extra.BT_STAGE_REF = "published";
			}
			gitIn(repo, "reset", "-q", "--hard", "HEAD~1");
			writeIn(l.product, "../body.md", storyBody("again"));
			const r = runIn(l, "bash", ["scripts/audit.sh", "create", "S7", "--title", "t", "--body-file", join(l.product, "../body.md"), "--reason", "r"], extra);
			expect(r.status, r.stderr).toBe(2);
			expect(r.stderr).toContain("S7 is taken");
		}
	});

	it("S293 AC 2: record_changes, story_changes and migrated_deletions", () =>
	{
		for (const l of both())
		{
			const base = commitRecords(l, "base");
			const created = record(l, "create", "S8", "2026-12-01T00:00:07Z", storyBody("eight"));
			record(l, "migration", "S9", "2026-12-01T00:00:08Z", storyBody("nine"), {
				issue: 9,
				base: "abc1234",
			});
			const notes = l.kind === "inline" ? "docs/v3/backlog/stories" : "stories";
			writeIn(l.kind === "inline" ? l.product : l.backlog!, `${notes}/todo/S5.md`, "---\nid: S5\npriority: 1\n---\n");
			commitRecords(l, "drift");
			const out = runIn(l, "bash", ["-c", `. scripts/lib/story-notes.sh; record_changes ${base}; migrated_deletions ${base}; story_changes ${base} HEAD ${notes}`]);
			expect(out.stdout.split("\n").filter(Boolean)).toEqual([
				`A\tS8\t${recDir(l)}/${created.slice("audit/".length)}`,
				"D\tS9\t",
				`A\tS5\t${notes}/todo/S5.md`,
			]);
		}
	});

	it("S293 AC 2: review-gate.sh", () =>
	{
		for (const l of both())
		{
			// A gh that only notes it was called: today's layout scans open pull requests for a pending review entry;
			// the separate one has no pull requests to scan.
			writeIn(l.product, "../bin/gh", `#!/bin/sh\ntouch ${JSON.stringify(join(l.product, "../gh-called"))}\nexit 1\n`);
			runIn(l, "chmod", ["+x", join(l.product, "../bin/gh")]);
			commitIn(l.product, "clean");
			const r = runIn(l, "bash", ["scripts/review-gate.sh", "prompt"], {
				PATH: `${join(l.product, "../bin")}:${process.env.PATH}`,
			});
			expect(r.stdout).toContain("Review debt is due");
			expect(runIn(l, "test", ["-e", join(l.product, "../gh-called")]).status).toBe(l.kind === "inline" ? 0 : 1);
		}
	});

	it("S293 AC 2: cli.ts reads the docs from the product checkout", () =>
	{
		for (const l of both())
		{
			const done = `${storyBody("nine")}\n**Baseline:** S9 shipped.\n`;
			record(l, "create", "S9", "2026-12-01T00:00:09Z", done);
			record(l, "snapshot", "S9", "2026-12-01T00:00:10Z", done, {
				status: "done",
				record: "x",
			});
			const missing = runIn(l, "node", ["scripts/backlog-vault/cli.ts", "check"]);
			expect(missing.stderr).toContain("S9");
			expect(missing.stderr).toContain("changelog");
			writeIn(l.product, "changelog.d/S9.md", "---\neffort: none\n---\n\n- Fans see S9. **Details:** S9.\n");
			const ok = runIn(l, "node", ["scripts/backlog-vault/cli.ts", "check"]);
			expect(ok.stderr).not.toContain("changelog");
		}
	});

	it("S293 AC 2: INDEX.md links into the backlog checkout and audit.jsonl is built there", () =>
	{
		const l = one(separateLayout());
		const built = runIn(l, "node", ["scripts/backlog-vault/cli.ts", "build"]);
		expect(built.status, built.stderr).toBe(0);
		const index = readFileSync(join(l.product, "docs/v3/INDEX.md"), "utf8");
		const rel = "../../../backlog";
		expect(index).toContain(`[01 Current baseline](<${rel}/frame/01 Current baseline.md>)`);
		expect(index).toContain("[00 Rules](<backlog/frame/00 Rules.md>)");
		expect(index).toContain(`[audit.jsonl](${rel}/audit.jsonl)`);
		expect(index).toContain(`[AUDIT.md](${rel}/AUDIT.md)`);
		expect(index).toContain("FEATURES.md");
		expect(runIn(l, "test", ["-f", join(l.backlog!, "audit.jsonl")]).status).toBe(0);
		expect(runIn(l, "test", ["-f", join(l.product, "docs/v3/audit.jsonl")]).status).toBe(1);
		// Today's layout keeps its links.
		const i = one(inlineLayout());
		expect(runIn(i, "node", ["scripts/backlog-vault/cli.ts", "build"]).status).toBe(0);
		const today = readFileSync(join(i.product, "docs/v3/INDEX.md"), "utf8");
		expect(today).toContain("[01 Current baseline](<backlog/frame/01 Current baseline.md>)");
		expect(today).toContain("[00 Rules](<backlog/frame/00 Rules.md>)");
		expect(today).toContain("[audit.jsonl](audit.jsonl)");
	});
});

describe("S293 AC 4: explicit rows", () =>
{
	const story = (l: Layout, extra: Record<string, string | undefined> = {}) => runIn(l, "bash", ["scripts/audit.sh", "story", "S9", "--no-verify"], extra);
	const ready = (l: Layout) =>
	{
		passingGrader(l, "S9");
		gitIn(l.product, "remote", "add", "origin", "https://github.com/o/r.git");
		return commitIn(l.product, "S9's code");
	};

	it("S293 AC 4: audit.sh story refuses a dirty product tree", () =>
	{
		const l = one(separateLayout());
		ready(l);
		writeIn(l.product, "wip.txt", "uncommitted\n");
		const r = story(l);
		expect(r.status).toBe(2);
		expect(r.stderr).toContain("the product tree is dirty: commit S9's code first");
		expect(newestRecord(l, "S9", "completed")).toBeUndefined();
	});

	it("S293 AC 4: the completion entry names its product commit", () =>
	{
		const l = one(separateLayout());
		const code = ready(l);
		const r = story(l);
		expect(r.status, r.stderr).toBe(0);
		const entry = readFileSync(join(l.backlog!, newestRecord(l, "S9", "completed")!), "utf8");
		expect(entry).toContain(`| Shipped in | \`${code}\` |`);
		expect(entry).toContain("| Branch | `stage` |");
		expect(entry).toContain("| Product repo | o/r |");
		// Committed and pushed to the backlog's origin, not left in the product tree.
		expect(gitIn(l.remote!, "log", "--format=%s", "-1", "main")).toBe("S9: completion entry");
		expect(gitIn(l.product, "status", "--porcelain")).toBe("");
		expect(code.startsWith(shellIn(l, "story_tip S9").stdout.trim())).toBe(true);
	});

	it("S293 AC 4: a fix round's newer entry wins", () =>
	{
		const l = one(separateLayout());
		ready(l);
		expect(story(l).status).toBe(0);
		writeIn(l.product, "fix.txt", "the fix\n");
		const fix = commitIn(l.product, "S9's fix round");
		expect(story(l).status).toBe(0);
		const tip = shellIn(l, "story_tip S9").stdout.trim();
		expect(tip.length).toBeGreaterThan(6);
		expect(fix.startsWith(tip)).toBe(true);
	});

	it("S293 AC 4: review, parity and answers entries carry the product commit", () =>
	{
		const l = one(separateLayout());
		const head = gitIn(l.product, "rev-parse", "HEAD");
		review(l, "review");
		review(l, "parity");
		const today = new Date().toISOString().slice(0, 10);
		const answers = runIn(l, "bash", ["scripts/audit.sh", "answers", "backlog", "--review", today, "--answers", "owner: yes"]);
		expect(answers.status, answers.stderr).toBe(0);
		const skip = runIn(l, "bash", ["scripts/audit.sh", "skip", "parity", "--answers", "owner: no"]);
		expect(skip.status, skip.stderr).toBe(0);
		for (const [id, kind] of [["backlog", "review"], ["parity", "review"], ["backlog", "answers"], ["parity", "skip"]] as const)
		{
			expect(readFileSync(join(l.backlog!, newestRecord(l, id, kind)!), "utf8"), `${id} ${kind}`).toContain(`| Product commit | \`${head}\` |`);
		}
	});

	it("S293 AC 4: shipping_commit reads Shipped in, then anchors", () =>
	{
		const l = one(separateLayout());
		const a = gitIn(l.product, "rev-parse", "HEAD");
		writeIn(l.product, "b.txt", "b\n");
		const b = commitIn(l.product, "b");
		const frag = completion(l, "S9", "2026-12-01T00:00:00Z", "the commit that adds this entry");
		writeIn(l.backlog!, "migration/anchors.tsv", `${frag}\t${a}\n`);
		const ship = () => shellIn(l, "story_tip S9").stdout.trim();
		expect(ship()).toBe(gitIn(l.product, "rev-parse", "--short", a));
		completion(l, "S9", "2026-12-01T00:00:00Z", `\`${b}\``);
		expect(ship()).toBe(gitIn(l.product, "rev-parse", "--short", b));
	});

	it("S293 AC 4: shipping_commit refuses an entry with neither", () =>
	{
		const l = one(separateLayout());
		const frag = completion(l, "S9", "2026-12-01T00:00:00Z", "the commit that adds this entry");
		const r = shellIn(l, ". scripts/lib/backlog-dir.sh; backlog_resolve; source scripts/lib/reverify.sh; shipping_commit \"$BT_BACKLOG_LEDGER\" S9");
		expect(r.status).toBe(1);
		expect(r.stdout).toBe("");
		expect(r.stderr).toContain(`${join(l.backlog!, frag)} names no Shipped in commit and has no anchor`);
		// A frozen ledger's entry, too.
		writeIn(l.backlog!, "AUDIT.md", `${readFileSync(join(l.backlog!, "AUDIT.md"), "utf8")}\n## 2026-10-01 — S3 completed\n\n| Captured (UTC) | \`2026-10-01T00:00:00Z\` |\n`);
		const frozen = shellIn(l, ". scripts/lib/backlog-dir.sh; backlog_resolve; source scripts/lib/reverify.sh; shipping_commit \"$BT_BACKLOG_LEDGER\" S3");
		expect(frozen.status).toBe(1);
		expect(frozen.stderr).toContain("S3's entry in");
		writeIn(l.backlog!, "migration/anchors.tsv", `AUDIT.md#2026-10-01T00:00:00Z\t${gitIn(l.product, "rev-parse", "HEAD")}\n`);
		expect(shellIn(l, ". scripts/lib/backlog-dir.sh; backlog_resolve; source scripts/lib/reverify.sh; shipping_commit \"$BT_BACKLOG_LEDGER\" S3").stdout.trim()).toBe(gitIn(l.product, "rev-parse", "--short", "HEAD"));
	});

	it("S293 AC 4: today's layout writes as before", () =>
	{
		const l = one(inlineLayout());
		ready(l);
		expect(story(l).status).toBe(0);
		review(l);
		const entry = readFileSync(join(l.records, newestRecord(l, "S9", "completed")!), "utf8");
		expect(entry).toContain("| Shipped in | the commit that adds this entry |");
		expect(entry).not.toContain("| Branch |");
		expect(entry).not.toContain("| Product repo |");
		expect(readFileSync(join(l.records, newestRecord(l, "backlog", "review")!), "utf8")).not.toContain("| Product commit |");
		// Nothing was committed for it: the entries ship in the product commit with the code.
		expect(gitIn(l.product, "status", "--porcelain")).toContain("docs/v3/audit/");
	});
});

describe("S293 AC 6: anchors", () =>
{
	it("S293 AC 6: a pre-cut story's tip and review's base resolve through anchors.tsv", () =>
	{
		const inline = one(inlineLayout());
		writeIn(inline.product, "code.txt", "S9\n");
		completion(inline, "S9", "2026-12-01T00:00:00Z", "the commit that adds this entry");
		commitIn(inline.product, "S9 ships");
		review(inline);
		commitIn(inline.product, "a review");
		const before = {
			tip: shellIn(inline, "story_tip S9").stdout.trim(),
			base: runIn(inline, "node", ["scripts/backlog-vault/cli.ts", "ledger-base", "backlog"]).stdout.trim(),
		};
		expect(before.tip).not.toBe("");
		expect(before.base).not.toBe("");
		const separate = cut(inline);
		expect(readFileSync(join(separate.backlog!, "migration/anchors.tsv"), "utf8")).toContain("audit/2026-12-01/20261201T000000Z-S9-completed.md\t");
		expect({
			tip: shellIn(separate, "story_tip S9").stdout.trim(),
			base: runIn(separate, "node", ["scripts/backlog-vault/cli.ts", "ledger-base", "backlog"]).stdout.trim(),
		}).toEqual(before);
	});
});
