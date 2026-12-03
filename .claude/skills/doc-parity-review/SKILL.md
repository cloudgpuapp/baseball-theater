---
name: doc-parity-review
description: Check that the product docs (INTENT, FEATURES) still describe what the backlog and shipped code are — every story's **Source:** is honest, open questions reach the owner, and no doc has become a relic of an old plan. Use when `pnpm parity:debt` says a review is due, before starting the next story, or when asked whether the docs still match the plan.
---

# Doc parity review

A [backlog review](../backlog-review/SKILL.md) asks whether the **plan** still holds against the repo. This review asks whether the **docs that justify the plan** still say what is being built. INTENT and FEATURES are the source of truth for future sessions, so a doc that drifts from the backlog is worse than no doc: the next agent will trust it.

Rule 19 (frame note `docs/v3/backlog/frame/00 Baseball Theater v3 — Checkable backlog.md`) is the contract. Every story's `**Source:**` line cites, in order of preference, a **feature** in FEATURES, an owner-approved **pillar** in INTENT, or an **open** question for the owner. `pnpm backlog:check` already proves each citation _resolves_. This review checks that it is _honest_.

## When it is due

`pnpm parity:debt` exits 1 and says why when, since the product commit the last parity review or the owner's answers to it read (the entry's `Product commit`, since S294):

- a product doc changed (INTENT, ORIGIN, FEATURES, VISUAL-DESIGN, ARCHITECTURE),
- a story was added (a `create` record) or removed (closed `not_planned`),
- a story's `**Source:**` line changed,
- a **pillar-cited** story's Gap, Impact or acceptance criteria changed (the approval may no longer cover it), or
- **6** stories went `done` (doubled from 3 by the owner, 2026-10-21; any single change above still makes it due).

Other story-text edits don't count: a feature citation is checked against FEATURES, not the story text, and a pillar story's scope list, goal-line paths, work items or notes don't change what it is for (owner, 2026-10-23).

Do not start a story while it is due. Run it with **fresh context** (a separate agent or session; as a subagent, the `doc-parity-reviewer` agent type, which loads this skill). An agent that wrote a story will defend its citation.

**It runs beside the items in flight, never pausing them** (S156; owner, 2026-11-20, asked "Should backlog and doc parity reviews run in parallel with in-flight items? …": _"Run them in parallel (Recommended)"_). `pnpm parity:debt` reads the in-flight items from the claims in the backlog checkout (the open run's `runs/<run id>/claims/`, else `runs/between/claims/`, S295; or `--in-flight <IDs>`) and prints the `done` count and the in-flight count. While items are in flight, edit only the text of items not in flight (not claimed in `runs/<run id>/claims/`, or `runs/between/claims/` outside a run): record each `**Source:**` edit with `scripts/audit.sh edit <ID> --review …`, which refuses a claimed item (exit 1, S165) before anything is written or pushed, so no later check is needed; report what an in-flight item needs as a finding instead. A finding on an in-flight item's `**Source:**` line goes to the overseer, who hands it to that item's worker before it ships; a `blocked` verdict stops new dispatches only, and in-flight items finish; log the IDs with `scripts/audit.sh parity … --in-flight <IDs>`. Inside a `/run-backlog` run a review the review tracker or its ceiling made due is **focused** (owner, 2026-11-24: "it inserts it into the plan with an explanation of the reasoning and focus of the review(s)"): its brief carries the tracker's reason and focus, and it reviews that focus plus the next 3 items, not a full sweep; the review at the run's end is full (`.claude/skills/run-backlog/SKILL.md` step 2, "Reviews inside a run").

## Write scope: this is what prevents thrash

You may edit **only**:

- `docs/v3/FEATURES.md` and `docs/v3/INTENT.md`, in the product repository, through a pull request into `stage`
- the `**Source:**` line of a story's text, through `scripts/audit.sh edit` (pushed to the backlog repository as it is written, and applied with `scripts/audit.sh apply`), except items in flight (below)
- the ledger (a new fragment under `audit/<date>/` in the backlog checkout), via `scripts/audit.sh parity` only

And only to **record a decision the owner has already made**: their words in this session, a story they asked for, or a commit or ledger entry that records their call. Cite it in the finding. Never write product intent yourself.

Never touch story text, priorities, statuses, ACs, ADRs (`ARCHITECTURE.md`), ratified designs, `ORIGIN.md` (frozen except to correct the historical record), or anything in `pnpm verify`. Those are backlog-review or owner territory. Because of these limits, a parity review can never cause a backlog-review drift event.

## The checks

Each check produces findings or cited evidence, never a bare "looks fine". First, the seed (S163):

```bash
pnpm backlog:search seed parity --since "$(node scripts/backlog-vault/cli.ts review-base parity)"
```

Read what it lists and what further `pnpm backlog:search` queries reach; copy every `query:` line into the findings (`scripts/audit.sh parity` requires one).

### 1. Citation honesty

Scope: the seeded stories, the next 3 `todo` among them.

- **Feature citations.** Read the cited FEATURES row or theme next to the story's Gap and Impact. Does the feature actually describe what the story delivers, or does the story just sit near it? A story citing a broad theme (e.g. "Robust core") for something specific is a finding.
- **Pillar citations.** Is there really no feature that applies? A pillar where a feature fits usually means FEATURES is missing something. Does the `Approved by owner` quote match a real owner decision? Look for it in the session, the commit, or the ledger. Has the story been re-scoped since that date (`git log -p` on the note)? If so, the approval no longer covers it, so set the line back to `Open:` and ask again.
- **Open questions.** List every `Open:` story. Each one goes to the owner.

### 2. Doc reflects reality

Scope: only the FEATURES and INTENT rows changed since the base and the rows cited by stories `done` since it.

- Does FEATURES describe what those `done` stories actually shipped? Look for carry/cut verdicts, "TBD"s, and open product questions that the backlog has since settled.
- Does any FEATURES or INTENT statement contradict a story, or another doc (VISUAL-DESIGN, ARCHITECTURE)? Name both sides.
- Is any FEATURES entry now a relic: a theme nothing serves, or one the owner has walked back?

### 3. Coverage for the backlog review

Among rows added or changed since the base, and features you added, find ones no story serves (`pnpm backlog:search cites "<row>"`). Do **not** write stories for them. Put them in the ledger entry under **For the next backlog review**; the next backlog review must answer each one.

## Verdict

| Verdict    | Meaning                                                                                                           | Then                                            |
| ---------- | ----------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| `continue` | Every citation checked holds, and the docs match                                                                  | Log it, proceed                                 |
| `amended`  | Docs or `**Source:**` lines updated to record decisions the owner already made                                    | Docs merge first, then edits and entry, proceed |
| `blocked`  | An `Open:` story is next up, an approval is void, or doc and backlog conflict and no recorded decision settles it | Log it, **stop and ask the owner**              |

When asking, batch the questions. For each story the question is: should we do this, and why? Is there a feature you have in mind that FEATURES doesn't describe? Offer the concrete choices: describe the feature (FEATURES gets it in the owner's words, and the story cites it), approve the proposed pillar (the `Approved by owner` line quotes them), or drop the story.

## Log it, after the docs merge

```bash
scripts/audit.sh parity \
  --trigger "S40 inserted; FEATURES.md changed" \
  --since "S23, S21" \
  --verdict amended \
  --findings -   # stdin; include a "For the next backlog review" list when there is one
```

**A product change a record cites merges first** (S294: the records live in the backlog repository, `jakelauer/baseball-theater-backlog`, and the backlog CI's cross-repository Source check reads `stage`). So, in order: (1) the review's FEATURES and INTENT edits go up as one pull request into `stage`, reviewed as any rule or doc change is (`docs/v3/LOOP.md` §7 step 2), and merge; (2) from a checkout at a product HEAD containing that merge (the main checkout's `stage`, fast-forwarded), the review's `**Source:**` edits are recorded (`scripts/audit.sh edit`, each pushed as it is written) and the entry is logged with `scripts/audit.sh parity`, which pushes it through `pnpm backlog:commit` and names that HEAD as its `Product commit`; (3) the coordinator runs `scripts/audit.sh apply`. A review that edits neither doc skips (1). A parity review whose FEATURES or INTENT pull request is open has run: nothing re-runs it, and it waits for that merge, then pushes its entry; the coordinator resumes that `doc-parity-reviewer` (SendMessage) once the pull request merges. `pnpm parity:debt` measures product drift from the entry's `Product commit`, so the review's own doc edits, already in it, never count as new drift, and the review never triggers itself.

If the verdict was `blocked`, applying the owner's answers is part of finishing this review, not new drift. Log it the same way, once any doc edits the answers make have merged:

```bash
scripts/audit.sh answers parity --review <date of this review> --answers -   # quote the owner, then what was applied
```

Anything beyond what the owner answered is new drift and waits for the next review.
