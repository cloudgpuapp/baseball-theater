<!-- Written 2026-11-28 for S256 (which took in S257): which payment provider BT would move to from Patreon. Drafted before the owner chose a support model (docs/v3/SUPPORT-MODEL.md); the owner chose one membership (Model B) on 2026-11-29, and the By support model section, the recommendation and the provider question are written for it. The owner chose Polar on 2026-12-01 and replaced the optional tip with a superfan upgrade the same day; The choice: Polar and Written questions for Polar's support record both, and Polar's figures were rechecked that day. -->

# Which payment provider BT would move to from Patreon

Researched 2026-11-28 for S256. This is research, not financial, tax or legal advice. Prices change often, so recheck each one on its vendor's page before committing; every figure below names the page it came from and the day it was read, and a figure not on a vendor's page is marked as an estimate with why. Nothing here is fetched by code: the pages were read by hand once. Polar's fees, acceptable-use policy, account reviews and meter credits were read again on 2026-12-01, by the coordinator, after the owner chose Polar; those figures say so.

The owner asked for this comparison in these words: *"Compare the cut taken by patron to the ones that do the tax work for you"* (2026-11-28), after *"Actually... if it makes no difference that Patreon acts like a donation then I probably want to phase out Patreon in favor of Link, Stripe, or similar"* (same day).

## Summary

- **Patreon** (the baseline) takes a platform fee on top of card processing and handles sales tax and VAT on memberships itself. Its pricing page could not be read on 2026-11-28 (it answered every request with a bot check), so its row is the agent's estimate, to be checked; the owner assumes BT's page is on the legacy Pro plan (*"Assume it's pro"*, 2026-11-29).
- **Plain Stripe** (Billing for subscriptions, Stripe Tax to calculate tax) is, on a US card, the cheapest per payment at every price point but one (Patreon's legacy Lite plan, estimated, is a cent less at monthly $3); on an EU card, Paddle is cheaper on every annual price (by 2¢, 16¢ and 52¢ at $36, $60 and $120) and Lite at monthly $3. But BT is the merchant of record: it registers for, collects and files sales tax and VAT itself, and owes EU VAT from its first sale to an EU consumer.
- **Merchant-of-record services** (Paddle, Polar, Stripe Managed Payments) sell on BT's behalf and handle that tax, for a larger cut. Paddle's and Polar's 50¢ fixed fee is most of their cut at $3 and $5 and 43–50% of it at $10, so annual billing cuts their share most at the low prices (Paddle: 21.7% at monthly $3 to 6.4% at annual $36; 10.0% to 5.4% at $10). Stripe Managed Payments' cut leans more on its percentage (7.1% + 30¢ on a US-card subscription), so annual billing saves it less (US card: 17.1% to 7.9% at $3; 10.1% to 7.4% at $10).
- **The owner chose Polar** (2026-12-01: *"Mmk, then yes, go with Polar"*), after a payments analysis of the owner's own recommended it, and dropped the optional tip, which Polar's acceptable-use policy bans, for a superfan upgrade (*"Ditch the pure tip, but add a superfan upgrade which grants access to the Baseball Theater superfan Discord (and will grant AI credits if/when they exist - this should be documented with any related stories as well)"*; The choice: Polar). Moving payments off Patreon is the proposed ADR-019 amendment in `docs/v3/ARCHITECTURE.md`, for the owner to accept.
- **Link** is Stripe's saved-payment checkout, not a provider of its own; **Lemon Squeezy** now sells through Link, LLC, takes no new sign-ups and shuts down on March 31, 2027, pointing sellers to Stripe Managed Payments.

## Fees

What a supporter's payment costs BT, in US dollars, as the fee and as a share of the payment, for a US card and an EU card. Assumptions: BT charges in US dollars, so no provider converts currency (an EU card's bank converts, at the supporter's cost); tax is added on top of the price where it applies, so fees are shown on the price itself; one payment a period (a monthly $5 is twelve payments a year, an annual $60 one). Fees are rounded to the cent and shares to a tenth of a per cent, both half up from the unrounded fee. Patreon's rows are one per plan: BT's plan is not recorded anywhere in the repository, so it was asked of the owner separately, at the same pause as SUPPORT-MODEL's question, and is recorded on the story's own `**Owner answer (Patreon plan):**` line. Asked on 2026-11-29 *"which Patreon plan your creator page is on: Pro (8%), Premium (12%), Lite (5%), or the current 10% pricing."*, the owner answered *"Assume it's pro"*, so the Pro rows, and no others, are marked BT's plan: the owner's assumption, not read from the creator dashboard.

| Candidate | Card | One-off $3 | One-off $5 | One-off $10 | Monthly $3 | Monthly $5 | Monthly $10 | Annual $36 | Annual $60 | Annual $120 | Source | Read |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Patreon, current pricing (10%) | US | n/a | n/a | n/a | $0.55 (18.3%) | $0.95 (18.9%) | $1.59 (15.9%) | $4.94 (13.7%) | $8.04 (13.4%) | $15.78 (13.2%) | https://www.patreon.com/pricing | Estimate: the page answered with a bot check when tried on 2026-11-28; figures from the agent's knowledge, to be checked |
| Patreon, current pricing (10%) | EU | n/a | n/a | n/a | $0.55 (18.3%) | $0.95 (18.9%) | $1.59 (15.9%) | $4.94 (13.7%) | $8.04 (13.4%) | $15.78 (13.2%) | https://www.patreon.com/pricing | Estimate, as above (2026-11-28); a currency conversion fee may apply, not counted |
| Patreon, Lite (legacy, 5%) | US | n/a | n/a | n/a | $0.40 (13.3%) | $0.70 (13.9%) | $1.09 (10.9%) | $3.14 (8.7%) | $5.04 (8.4%) | $9.78 (8.2%) | https://www.patreon.com/pricing | Estimate, as above (2026-11-28) |
| Patreon, Lite (legacy, 5%) | EU | n/a | n/a | n/a | $0.40 (13.3%) | $0.70 (13.9%) | $1.09 (10.9%) | $3.14 (8.7%) | $5.04 (8.4%) | $9.78 (8.2%) | https://www.patreon.com/pricing | Estimate, as above (2026-11-28) |
| Patreon, Pro (legacy, 8%), BT's plan (the owner's assumption) | US | n/a | n/a | n/a | $0.49 (16.3%) | $0.85 (16.9%) | $1.39 (13.9%) | $4.22 (11.7%) | $6.84 (11.4%) | $13.38 (11.2%) | https://www.patreon.com/pricing | Estimate, as above (2026-11-28) |
| Patreon, Pro (legacy, 8%), BT's plan (the owner's assumption) | EU | n/a | n/a | n/a | $0.49 (16.3%) | $0.85 (16.9%) | $1.39 (13.9%) | $4.22 (11.7%) | $6.84 (11.4%) | $13.38 (11.2%) | https://www.patreon.com/pricing | Estimate, as above (2026-11-28) |
| Patreon, Premium (legacy, 12%) | US | n/a | n/a | n/a | $0.61 (20.3%) | $1.05 (20.9%) | $1.79 (17.9%) | $5.66 (15.7%) | $9.24 (15.4%) | $18.18 (15.2%) | https://www.patreon.com/pricing | Estimate, as above (2026-11-28) |
| Patreon, Premium (legacy, 12%) | EU | n/a | n/a | n/a | $0.61 (20.3%) | $1.05 (20.9%) | $1.79 (17.9%) | $5.66 (15.7%) | $9.24 (15.4%) | $18.18 (15.2%) | https://www.patreon.com/pricing | Estimate, as above (2026-11-28) |
| Stripe Billing + Stripe Tax | US | $0.39 (12.9%) | $0.45 (8.9%) | $0.59 (5.9%) | $0.41 (13.6%) | $0.48 (9.6%) | $0.66 (6.6%) | $1.60 (4.4%) | $2.46 (4.1%) | $4.62 (3.9%) | https://stripe.com/pricing | 2026-11-28 |
| Stripe Billing + Stripe Tax | EU | $0.45 (14.9%) | $0.55 (10.9%) | $0.79 (7.9%) | $0.47 (15.6%) | $0.58 (11.6%) | $0.86 (8.6%) | $2.32 (6.4%) | $3.66 (6.1%) | $7.02 (5.9%) | https://stripe.com/pricing | 2026-11-28 |
| Stripe Managed Payments | US | $0.49 (16.4%) | $0.62 (12.4%) | $0.94 (9.4%) | $0.51 (17.1%) | $0.66 (13.1%) | $1.01 (10.1%) | $2.86 (7.9%) | $4.56 (7.6%) | $8.82 (7.4%) | https://stripe.com/pricing | 2026-11-28 |
| Stripe Managed Payments | EU | $0.54 (17.9%) | $0.70 (13.9%) | $1.09 (10.9%) | $0.56 (18.6%) | $0.73 (14.6%) | $1.16 (11.6%) | $3.40 (9.4%) | $5.46 (9.1%) | $10.62 (8.9%) | https://stripe.com/pricing | 2026-11-28 |
| Paddle | US | $0.65 (21.7%) | $0.75 (15.0%) | $1.00 (10.0%) | $0.65 (21.7%) | $0.75 (15.0%) | $1.00 (10.0%) | $2.30 (6.4%) | $3.50 (5.8%) | $6.50 (5.4%) | https://www.paddle.com/pricing | 2026-11-28 |
| Paddle | EU | $0.65 (21.7%) | $0.75 (15.0%) | $1.00 (10.0%) | $0.65 (21.7%) | $0.75 (15.0%) | $1.00 (10.0%) | $2.30 (6.4%) | $3.50 (5.8%) | $6.50 (5.4%) | https://www.paddle.com/pricing | 2026-11-28 |
| Polar (Starter) | US | $0.65 (21.7%) | $0.75 (15.0%) | $1.00 (10.0%) | $0.65 (21.7%) | $0.75 (15.0%) | $1.00 (10.0%) | $2.30 (6.4%) | $3.50 (5.8%) | $6.50 (5.4%) | https://polar.sh/resources/pricing | 2026-11-28 |
| Polar (Starter) | EU | $0.70 (23.2%) | $0.83 (16.5%) | $1.15 (11.5%) | $0.70 (23.2%) | $0.83 (16.5%) | $1.15 (11.5%) | $2.84 (7.9%) | $4.40 (7.3%) | $8.30 (6.9%) | https://polar.sh/resources/pricing | 2026-11-28 |
| Polar (Pro, $20 a month) | US | $0.51 (17.1%) | $0.59 (11.8%) | $0.78 (7.8%) | $0.51 (17.1%) | $0.59 (11.8%) | $0.78 (7.8%) | $1.77 (4.9%) | $2.68 (4.5%) | $4.96 (4.1%) | https://polar.sh/docs/merchant-of-record/fees | 2026-12-01 (read by the coordinator); the $20 monthly plan fee is not in the per-payment figures |
| Polar (Pro, $20 a month) | EU | $0.56 (18.6%) | $0.67 (13.3%) | $0.93 (9.3%) | $0.56 (18.6%) | $0.67 (13.3%) | $0.93 (9.3%) | $2.31 (6.4%) | $3.58 (6.0%) | $6.76 (5.6%) | https://polar.sh/docs/merchant-of-record/fees | 2026-12-01 (read by the coordinator); plan fee as above |

How each row is worked out:

- **Patreon** (estimate): its platform fee (10% for a page launched under current pricing; the legacy plans Lite 5%, Pro 8% and Premium 12%, as the agent recalls them), plus payment processing of 2.9% + $0.30 on a payment over $3 and 5% + $0.10 on $3 or less. Patreon is a membership: one-off tips are not a Patreon payment ("n/a"). Payout fees (by PayPal, Payoneer or bank transfer) and currency conversion are charged on top and are not counted. None of this could be read on Patreon's page on 2026-11-28, so every Patreon figure is to be checked; the owner's own Patreon creator dashboard shows the plan and the fees BT pays today.
- **Stripe Billing + Stripe Tax:** card processing "2.9% + 30¢" for a domestic card, "+ 1.5%" for an international card; Billing "0.7%" of Billing volume on subscriptions (one-off payments are not Billing volume); Stripe Tax "0.5%" per transaction for a no-code integration, or "$0.50" per transaction for an API integration, only where BT is registered to collect tax; the 0.5% is counted on the EU rows, since BT owes EU VAT from the first sale (Tax), and not on the US rows (no US state registration is needed until a state's threshold, an estimate of BT's sales). Which of the two Tax prices BT's Checkout integration pays is to be checked with Stripe: at $0.50 a payment, the EU $3 monthly row would cost about $0.95, not $0.47. Standard payouts are free. A dispute costs "$15.00".
- **Stripe Managed Payments:** "3.5%" per transaction on top of Payments fees, so card processing as above plus 3.5%. Subscriptions under Managed Payments are "Available with Billing", so Billing's 0.7% is counted on the monthly and annual columns (an estimate: the page doesn't say whether Billing is charged under Managed Payments).
- **Paddle:** "5% + 50¢ per Checkout transaction" on its pay-as-you-go plan, tax handling included; for products under $10 its page says to "contact us for bespoke pricing", so the $3, $5 and $10 columns may be lower by agreement. Currency conversion, chargeback and payout fees are not on the page.
- **Polar (Starter):** "5% + 50¢" per transaction, "+1.5% for international cards (non-US)", no separate subscription fee on Starter. Payouts cost 0.25% + 25¢ a payout, plus $2 on a payout made after 30 days without one (Polar's fees page, read by the coordinator on 2026-12-01; it supersedes the "$2 a month of active payouts" this document read on the pricing page on 2026-11-28), not counted per payment; disputes "$15 per dispute, regardless of outcome".
- **Polar (Pro):** Polar's fees page (https://polar.sh/docs/merchant-of-record/fees), as the coordinator read it on 2026-12-01: Starter is free at 5% + 50¢; Pro costs $20 a month at 3.8% + 40¢; Growth $100 a month at 3.6% + 35¢; Scale $400 a month at 3.4% + 30¢; each adds 1.5% on a non-US card and charges no subscription fee. A dispute costs $15. A payout costs 0.25% + 25¢, plus $2 on a payout made after 30 days without one, and a cross-border transfer 0–1.25% (the coordinator's reading of the page; none of these counted per payment). Pro saves 1.2% + 10¢ a payment against Starter, so its $20 pays for itself at about 147 payments a month at $3 ($441 of revenue), 125 at $5 ($625) or 91 at $10 ($909), all on US cards (the agent's arithmetic; the analysis gives the same $441–$909 range).

## Link and Lemon Squeezy

- **Link** is not a payment provider of its own: link.com (read 2026-11-28) calls it "A smarter way to pay", "Built by Stripe", a consumer wallet that lets a shopper "autofill your payment details" at "more than a million businesses"; its only business link goes to Stripe (`stripe.com/payments/link`). A business gets Link by using Stripe's checkout, and Stripe's pricing page (read 2026-11-28) lists no separate fee for it. So the owner's "Link" is Stripe's checkout, covered by the Stripe rows.
- **Lemon Squeezy** (https://www.lemonsqueezy.com/pricing, read 2026-11-28) still lists "5% + 50¢" per transaction, but its banner says it is "no longer accepting new sign-ups and will shut down on March 31, 2027", its footer reads "Sold through Link, LLC f/k/a Lemon Squeezy LLC", and its button reads "Start with Managed Payments", pointing to Stripe. It is not a candidate; Stripe Managed Payments is where it went.

## Tax

The European Commission's own pages on the One-Stop Shop (https://vat-one-stop-shop.ec.europa.eu/index_en and https://vat-one-stop-shop.ec.europa.eu/one-stop-shop/register-oss_en, both read 2026-11-28) say: the non-Union scheme is for a taxable person not established in the EU who "supplies services to non-taxable persons taking place in the EU", registering in any one Member State it chooses and declaring all its EU consumer sales there; the EUR 10 000 threshold lets supplies of telecommunications, broadcasting and electronic services "remain subject to VAT in the Member State where the taxable person is established", which a seller outside the EU doesn't have, and the pages give no threshold for the non-Union scheme. So, on the agent's reading of those pages, a seller outside the EU owes EU VAT on a digital service from its first sale to an EU consumer, declared through the One-Stop Shop. US sales tax is set state by state, each with its own threshold of sales into the state (not read for this document).

### Patreon

**Seller of record:** Patreon sells the membership to the patron; the note found that Patreon itself collects sales tax on a membership's benefits. (Patreon's own pages could not be read on 2026-11-28, so this is the note's finding and the agent's understanding, to be checked.)

**US sales tax:** Collected and remitted by Patreon where a membership is taxable, as above (to be checked).

**EU VAT:** Collected and remitted by Patreon on EU patrons' memberships (to be checked).

**What BT does:** Report its Patreon payouts as income; nothing for sales tax or VAT.

### Stripe Billing and Stripe Tax

**Seller of record:** BT. Stripe processes the card; BT is the seller (Stripe's Managed Payments comparison table lists "Your business" as merchant of record for its other products, https://docs.stripe.com/payments/managed-payments, read 2026-11-28).

**US sales tax:** BT registers in each state once it passes that state's threshold, collects and files; Stripe Tax calculates the tax at checkout and reports what was collected, for 0.5% per transaction where BT is registered. Whether a supporter's membership is taxable depends on the state and on what it unlocks (SUPPORT-MODEL: a membership with perks is a purchase).

**EU VAT:** BT registers for the One-Stop Shop's non-Union scheme in one Member State before its first EU sale, charges each EU consumer their country's VAT rate, and files the quarterly OSS return and pays; Stripe Tax calculates the rate but does not file.

**What BT does:** Registers (OSS, and US states as thresholds are passed), keeps the records, files and pays every return, and answers any audit. This is the work the owner asked to compare against services that do it.

### Paddle

**Seller of record:** Paddle: its pricing page (https://www.paddle.com/pricing, read 2026-11-28) says it acts as BT's merchant of record.

**US sales tax:** Paddle collects, files and remits: its pricing page says it handles tax collection, filing deadlines and returns.

**EU VAT:** Paddle collects, files and remits, under its own registrations.

**What BT does:** Nothing for sales tax or VAT; reports Paddle's payouts as income. Whether Paddle accepts a tip with nothing unlocked, or a supporters' membership, as a product it sells is to be checked with Paddle (the agent's understanding is that merchant-of-record services sell products, not donations).

### Polar

**Seller of record:** Polar: its pricing page (https://polar.sh/resources/pricing, read 2026-11-28) names Polar the merchant of record.

**US sales tax:** Polar's paid plans include "international tax compliance"; its page does not say in so many words that Polar files US sales tax, so it is to be checked on Polar's docs.

**EU VAT:** Polar's example shows Swedish VAT included in a payment, so Polar charges EU VAT; filing is part of its "international tax compliance" (to be checked, as above).

**What BT does:** Nothing for sales tax or VAT, if Polar files as its page implies; reports Polar's payouts as income. Which US states and Canadian regimes Polar is registered in, and whether it carries all the indirect-tax liability in writing, is the first of the written questions below (Written questions for Polar's support).

### Stripe Managed Payments

**Seller of record:** Stripe: the Managed Payments comparison table lists "Stripe" as merchant of record (https://docs.stripe.com/payments/managed-payments, read 2026-11-28).

**US sales tax:** Stripe handles "sales tax, VAT, and GST compliance in more than 80 countries" (same page).

**EU VAT:** Handled by Stripe, as above.

**What BT does:** Nothing for sales tax or VAT; assigns each product an eligible tax code. Eligibility is reviewed by Stripe: products must be "fully automated digital" products (https://docs.stripe.com/payments/managed-payments/eligibility, read 2026-11-28); a membership to BT's features fits a code such as "Website Information Services - Personal Use", but a tip with nothing unlocked is not a product and may not be eligible (to be checked with Stripe). US businesses are eligible.

## Running it

What each provider would mean for BT's servers and records. Under every provider BT applies a payment's event to the `entitlements` row only once and only if newer (ADR-022): none of these providers promises events in order, so the plan is the same for each: dedupe by the event's id, and on each event fetch the subscription's current state from the provider's API and write that, versioned by the provider's own updated time, so an older event arriving late can't undo a newer one. What BT keeps is labelled in the classification manifest (`functions/src/services/data-classification.ts`) under ADR-028's BT database: users row, as `entitlements` and `patreonUserId` are today.

### Patreon

**Support types:** Memberships, monthly or yearly; no one-off tip as a Patreon payment.

**Refunds and disputes:** Handled by Patreon (fees not read: its pages could not be read on 2026-11-28).

**Payouts:** Patreon pays out to PayPal, Payoneer or a bank, with a fee per payout by method (not read, to be checked).

**Customer portal:** Patreon's own membership pages; the patron manages and cancels there.

**Workers fit:** BT would call Patreon's HTTP API with `fetch` (OAuth tokens per ADR-004); there is no SDK to run.

**Webhooks:** Patreon signs its webhooks with HMAC-MD5 (`X-Patreon-Signature`, the agent's understanding, to be checked); standard Web Crypto has no MD5, but Workers' `crypto.subtle` adds MD5 as a digest, and BT's Worker already runs with `nodejs_compat` (`wrangler.jsonc`), so `node:crypto`'s `createHmac("md5", …)` can verify it; whether Workers' `crypto.subtle` also takes MD5 as an HMAC hash is to be checked.

**Event order:** No order promised (the agent's understanding); applied as the section's opening says (ADR-022).

**Test mode:** None as such; a test needs a second Patreon page and real pledges, or fixtures (ADR-013).

**Personal data:** The patron's Patreon user id (`patreonUserId`, already labelled) and OAuth refresh token, stored encrypted (ADR-004, ADR-019), and the tier.

### Stripe Billing and Stripe Tax

**Support types:** Both: Checkout takes one-off payments and Billing subscriptions, monthly or yearly.

**Refunds and disputes:** BT issues refunds itself (the processing fee is not returned, the agent's understanding); disputes cost "$15.00" each, and a second $15 to respond, refunded only if won (https://stripe.com/pricing, read 2026-11-28); BT answers each dispute.

**Payouts:** To BT's bank account; standard-schedule payouts are free, instant payouts 1.5% with a 50¢ minimum (same page); frequency is a rolling daily or weekly schedule BT sets (the agent's understanding).

**Customer portal:** Stripe Billing's hosted customer portal lets a supporter update a card or cancel (the agent's understanding, to be checked).

**Workers fit:** Stripe's Node library can run in a Worker with its fetch-based HTTP client (the agent's understanding), or BT calls Stripe's HTTP API with `fetch`, which needs nothing but the secret key.

**Webhooks:** The `Stripe-Signature` header carries a timestamp and `v1` HMAC-SHA256 signatures of `{timestamp}.{raw body}` (https://docs.stripe.com/webhooks, read 2026-11-28); Web Crypto's HMAC-SHA256 verifies it without Node's `crypto`, with a constant-time comparison and a tolerance on the timestamp.

**Event order:** "Stripe doesn't guarantee the delivery of events in the order that they're generated", and its docs say not to order by `created`; track event ids for duplicates and retrieve the object for its current state (same page), which is the section's plan (ADR-022).

**Test mode:** Sandboxes with test keys and test cards; the Stripe CLI forwards and triggers events locally.

**Personal data:** Stripe's customer id and subscription id, the subscription's status and period end; card details and the billing address stay at Stripe (BT never sees the card). As merchant of record BT also keeps each sale's tax evidence (the buyer's country) for its VAT records, which ADR-028's inventory would gain.

### Paddle

**Support types:** Subscriptions and one-off purchases of a product; whether a tip with nothing unlocked is allowed is to be checked (Tax).

**Refunds and disputes:** Paddle handles chargebacks as merchant of record (its pricing page lists chargebacks as handled, https://www.paddle.com/pricing, read 2026-11-28); refunds are requested through Paddle; no fee is on the page.

**Payouts:** Not on the pricing page; the agent understands Paddle pays out monthly above a minimum, to be checked.

**Customer portal:** Paddle offers a hosted portal where a buyer manages or cancels a subscription (the agent's understanding, to be checked).

**Workers fit:** BT calls Paddle's REST API with `fetch`; whether Paddle's Node SDK runs in a Worker is not checked, and isn't needed.

**Webhooks:** The `Paddle-Signature` header is `ts=…;h1=…`, an HMAC with SHA256 of the timestamp and the raw body joined by a colon (https://developer.paddle.com/webhooks/signature-verification, read 2026-11-28); Web Crypto verifies it.

**Event order:** The page doesn't promise order; it advises checking whether an event id was already processed, so the section's plan applies (ADR-022).

**Test mode:** A sandbox environment with its own keys (the agent's understanding, to be checked).

**Personal data:** Paddle's customer and subscription ids and the subscription's status; the buyer's card, address and tax evidence stay at Paddle as seller.

### Polar

**Support types:** Subscriptions and one-off products (the agent's understanding: Polar sells products and subscriptions; its pricing page names a subscription fee only for one plan). No tip with nothing unlocked: Polar's acceptable-use policy (effective 2026-10-01, read by the coordinator on 2026-12-01) bans "Donations, crowdfunding, community access, advertising, and sponsorship", and gives AI text tools a closer review; the same policy lists "Discord server access" under "Premium content & access" as acceptable (https://polar.sh/docs/merchant-of-record/acceptable-use), and Polar has a built-in Discord Invite benefit that adds the buyer to a Discord server with a role and removes it when access ends (https://polar.sh/docs/features/benefits/discord-access.md; both read by the coordinator on 2026-12-01); the owner replaced the tip with a superfan upgrade (The choice: Polar). Polar's meter credits (read by the coordinator on 2026-12-01) can roll over, can run monthly cycles on a yearly plan, and spend credits that don't roll over first.

**Refunds and disputes:** Disputes "$15 per dispute, regardless of outcome", deducted from BT's balance (https://polar.sh/resources/pricing, read 2026-11-28); refunds are not on the page. Polar's account reviews page (read by the coordinator on 2026-12-01) sets a 0.4% chargeback rate, past which its steps escalate from contacting the merchant up to blocking the account, and offboarding holds payouts for at least 120 days; what counts toward the rate is among the written questions below.

**Payouts:** Through Stripe, and "Polar does not add any extra fees or markup"; manual withdrawals let BT choose when (https://polar.sh/resources/pricing, read 2026-11-28); no minimum or schedule stated. A payout costs 0.25% + 25¢, plus $2 on a payout made after 30 days without one, and a cross-border transfer 0–1.25% (https://polar.sh/docs/merchant-of-record/fees, as the coordinator read it on 2026-12-01; it supersedes the "$2 a month of active payouts" read on the pricing page on 2026-11-28).

**Customer portal:** Polar offers a customer portal for subscriptions (the agent's understanding, to be checked).

**Workers fit:** BT calls Polar's HTTP API with `fetch`; its TypeScript SDK is fetch-based (the agent's understanding, to be checked).

**Webhooks:** A `customer.state_changed` event reports a customer's subscriptions and benefits as they stand, and that state can be looked up by BT's own id for the customer (external ID; both read by the coordinator on 2026-12-01). Standard Webhooks for secrets made on or after 8 September 2026: headers `webhook-id`, `webhook-timestamp` and `webhook-signature`, a base64 HMAC-SHA256 of `{webhook-id}.{webhook-timestamp}.{body}` prefixed `v1,` (https://polar.sh/docs/integrate/webhooks/delivery, read 2026-11-28); Web Crypto verifies it.

**Event order:** Polar holds an event while earlier ones for the endpoint are pending, but "Order isn't guaranteed"; `webhook-id` is the event id, the same on every retry and redelivery, for deduplicating (same page); the section's plan applies (ADR-022).

**Test mode:** A sandbox environment (the agent's understanding, to be checked).

**Personal data:** Polar's customer and subscription ids and status; the buyer's card and address stay at Polar and Stripe.

### Stripe Managed Payments

**Support types:** One-off payments through Checkout or Payment Links, and subscriptions "Available with Billing"; subscriptions can be created only through Checkout or Payment Links (https://docs.stripe.com/payments/managed-payments, read 2026-11-28). A tip with nothing unlocked may not be an eligible product (Tax).

**Refunds and disputes:** Stripe handles disputes as merchant of record, and "Stripe can issue refunds within 60 days of purchase in certain cases, including to help reduce chargebacks"; continued use requires "a low historical dispute rate" (https://docs.stripe.com/payments/managed-payments/eligibility, read 2026-11-28).

**Payouts:** As Stripe's (above), to the agent's understanding; not stated on the Managed Payments pages read.

**Customer portal:** Stripe offers "transaction-level customer support" as merchant of record (Managed Payments page), and Billing's customer portal for subscriptions (the agent's understanding).

**Workers fit:** As Stripe Billing's: Stripe's HTTP API with `fetch`.

**Webhooks:** As Stripe Billing's: `Stripe-Signature`, HMAC-SHA256, verified with Web Crypto.

**Event order:** As Stripe Billing's: no order promised; the section's plan applies (ADR-022).

**Test mode:** As Stripe Billing's: sandboxes and the Stripe CLI.

**Personal data:** As Stripe Billing's ids and status; the tax evidence stays with Stripe as seller.

## By support model

Which candidates fit each of SUPPORT-MODEL's three models. The owner chose **Model B: one membership**: asked in chat on 2026-11-29 *"S256, how supporters pay: one membership (my recommendation), no perks, or tiers."*, the owner answered *"One membership"* (SUPPORT-MODEL, The three models), that is one price, monthly or yearly, with an optional tip that unlocks nothing. So the provider must sell subscriptions whose state BT reads, and, for the tip, take a one-off payment that unlocks nothing. After choosing Polar, which bans a tip that unlocks nothing, the owner dropped the tip (2026-12-01): *"Ditch the pure tip, but add a superfan upgrade which grants access to the Baseball Theater superfan Discord (and will grant AI credits if/when they exist - this should be documented with any related stories as well)"*. So Model B, as built, is the one membership plus a superfan upgrade, each a product Polar sells, and the provider needs no tip at all.

- **Model A: no perks.** A tip-capable provider is enough, and BT needs no entitlement webhooks at all. Plain Stripe fits best (one-off and recurring payments, the lowest fees); the merchant-of-record services exist to sell products and may not take a gift with nothing unlocked (Paddle, Polar and Stripe Managed Payments, each to be checked); Patreon fits too, at its higher cut.
- **Model B: one membership.** Needs subscriptions whose state BT reads by webhook. Every candidate fits; the choice is between the lowest fee with BT filing tax itself (Stripe Billing + Stripe Tax) and a merchant of record that files it (Stripe Managed Payments, Paddle, Polar).
- **Model C: tiers.** As Model B, plus upgrades and downgrades between prices, which every candidate supports (the agent's understanding); the webhook plan's "fetch the current state" step covers a plan change too.

## The choice: Polar

The owner chose **Polar** on 2026-12-01: *"Mmk, then yes, go with Polar"* (in chat, after the provider question below; the story's own `**Owner answer (provider):**` line records how it was asked). It came after the owner had read a payments analysis of the owner's own, *"Payment Providers and AI Token Billing for an Independent Consumer Web App"* (as of 2026-11-30), which recommends *"Polar (polar.sh)—starting on its free Starter tier (5% + $0.50 US) and upgrading to Polar Pro ($20/mo + 3.8% + $0.40 US, 0% subscription surcharge)"* once monthly volume passes roughly $441–$909 on $3–$10 monthly plans, with Paddle as its runner-up, and after the coordinator had checked the analysis's key claims on Polar's own pages (the Polar figures above dated 2026-12-01).

- **Merchant of record:** Polar sells to the supporter in its own name and collects and files sales tax and VAT (Tax, above), so BT registers for and files none, as with Paddle and Stripe Managed Payments.
- **Plan:** Starter (5% + 50¢, no monthly fee) to begin with, then Pro ($20 a month, 3.8% + 40¢) once monthly revenue passes about $441–$909 (Fees). Against Patreon's Pro plan (BT's plan as the owner assumes it, estimated), on a US card Polar Starter costs more at a monthly $3 ($0.65 against $0.49) and less at every other monthly and yearly price ($0.75 against $0.85 at a monthly $5, $3.50 against $6.84 at a yearly $60); Polar Pro, per payment, likewise costs more only at a monthly $3 ($0.51 against $0.49; on an EU card $0.56) and less at every other price.
- **No pure tip.** Polar's acceptable-use policy bans donations (Running it). The owner's answer replaced the tip: *"Ditch the pure tip, but add a superfan upgrade which grants access to the Baseball Theater superfan Discord (and will grant AI credits if/when they exist - this should be documented with any related stories as well)"*. The owner went on to ask for Discord integration (sign-in or account linking, more than one sign-in method per account, a channel bot for members' permissions), which the coordinator records as stories of their own.
- **The superfan upgrade and Polar's policy.** The same policy bans selling "community access", but it also lists "Discord server access" under "Premium content & access" as acceptable (https://polar.sh/docs/merchant-of-record/acceptable-use), and Polar has a built-in Discord Invite benefit that adds the buyer to a Discord server with a role and removes it when access ends (https://polar.sh/docs/features/benefits/discord-access.md; both read by the coordinator on 2026-12-01) (Running it). So the superfan upgrade's Discord access is something Polar sells. What is left is narrow: the policy doesn't define "community access", so which product shape carries the superfan role is asked of Polar in writing below (question 9).
- **AI credits, if they ever exist:** BT keeps the balance in its own Postgres ledger, and Polar is only the checkout, tax and subscription rail (the coordinator's reading of the owner's *"ok, so about managing tokens internally - I assume Polar can do webhooks or something to tell you if the amount changed for some reason internally"*, 2026-12-01, not an explicit owner choice). Polar's `customer.state_changed` webhook and its lookup by BT's own id for the customer are how a change reaches that ledger (Running it).
- **Chargebacks:** a 0.4% rate, past which Polar escalates up to blocking the account, and at least 120 days of held payouts on offboarding (Running it). At BT's small prices a handful of disputes is a large share, so what counts toward the rate is asked in writing below.

## Written questions for Polar's support

To send to Polar's support in writing before payments are built. The first five are the analysis's own (its *"Open Questions for Provider Sales and Support Teams"*, Polar's part), as it wrote them, shortened; the rest come from the coordinator's fact-check and the owner's superfan answer.

1. **US and Canadian tax scope.** Which exact US states and Canadian tax regimes (federal GST/HST, and BC PST, Manitoba RST, Quebec QST and Saskatchewan PST) is Polar registered and remitting in, and will Polar confirm in writing that it carries all of the indirect-tax liability, even where it has not yet crossed a local nexus threshold?
2. **Product and AI pre-approval.** BT is a consumer baseball fan web app (no betting, no fantasy cash prizes) selling a monthly or yearly membership, a superfan upgrade and, if they are ever built, AI credits for text-based model queries. Will this pass Polar's automated and manual acceptable-use review without ongoing payout holds? (The analysis asked it of *"monthly/yearly memberships plus prepaid AI token packs"*.)
3. **Currency conversion.** Beyond the 1.5% on non-US cards and the payout fees, is any currency conversion fee charged, to BT or to the buyer, when a European buyer pays in euros for a product priced in US dollars?
4. **Partial refunds on meter credits.** If a supporter buys credits, uses some and is refunded the rest, can BT reverse only the unused credits through the API, or must it revoke the benefit and grant back what was used?
5. **Webhooks to a Cloudflare Worker.** Beyond turning off Cloudflare's Bot Fight Mode, are there webhook IP ranges to allow, or burst limits on `customer.state_changed` when credits are used often?
6. **The chargeback rate's floor.** How many payments, or how many disputes, must an account have before the 0.4% chargeback rate applies? At $3 and $5, one dispute among a few hundred payments is already past 0.4%.
7. **The rate's window.** Over what period is the chargeback rate measured (a calendar month, a rolling 30, 90 or 120 days, the account's lifetime)?
8. **Refunds BT issues.** Does a refund BT issues itself, before or after a dispute is opened, count toward the rate?
9. **Which product shape carries the superfan role.** The acceptable-use policy bans "community access" without defining it, and lists Discord server access under "Premium content & access" as acceptable. For a superfan upgrade that grants a role in BT's own Discord server through Polar's Discord Invite benefit (and later AI credits), does it matter whether it is sold as a second subscription plan, an add-on to the membership, or a one-off purchase, or while the Discord role is its only benefit?

## Recommendation

For the one membership the owner chose (Model B), **Stripe Managed Payments**: it does the tax work the owner asked about (Stripe is the seller of record, filing sales tax and VAT in more than 80 countries), is the same Stripe account and API as plain Stripe (so a later move to Stripe Billing + Stripe Tax is a setting and a tax registration, not a new integration), and its webhooks verify with Web Crypto in a Worker.

On cost, against Patreon's Pro plan (BT's plan as the owner assumes it, estimated), it is 2¢ dearer at a monthly $3 on a US card ($0.51 against $0.49) and 7¢ on an EU card ($0.56), and cheaper at every other monthly and yearly price: a monthly $5 costs $0.66 against $0.85, a yearly $60 $4.56 against $6.84 (US card). Against the other merchants of record it is cheaper only at small monthly prices: on a US card it costs less than Paddle and Polar on a one-off payment and on a monthly $3 or $5, about the same on a monthly $10 ($1.01 against $1.00), and more on every annual price ($2.86, $4.56 and $8.82 against Paddle's and Polar's $2.30, $3.50 and $6.50); on an EU card it costs less than Paddle only below $10 (and less than Polar on a one-off $10 too, $1.09 against $1.15). Its cut leans more on its percentage than theirs do, so annual billing saves it less (US card: 10.1% at monthly $10 to 7.4% at annual $120, against Paddle's 10.0% to 5.4%). So if most members would pay yearly, Paddle is the cheaper merchant of record, at the cost of a second company beside Stripe; and plain Stripe is cheaper still, if BT files its own tax. (This was the recommendation the owner was asked with; the owner chose Polar, The choice: Polar, above.)

The tip is the one part of Model B a merchant of record may refuse: Stripe Managed Payments sells only eligible "fully automated digital" products (Tax), and a tip that unlocks nothing may not be one (to be checked with Stripe, as with Paddle and Polar). If Stripe won't take it, BT can take the tip through plain Stripe Checkout on the same account, BT then being the seller of that payment (whether a tip that supplies nothing owes sales tax or VAT is a tax adviser's question, not this document's), or leave the tip out.

Accepted architecture changes with the choice either way. The owner's Model B retires v2's four tiers, which departs from ADR-004's product gates that *"carry v2"* (Backer → Pro → Star → Premium); moving payments off Patreon also departs from ADR-004 (payments *"Remain on Patreon"*) and ADR-019 (*"payments stay on Patreon"*) and changes ADR-022's *"Patreon webhooks"* dedupe line. So the proposed ADR-019 amendment this story drafts after the provider answer (AC 12) is needed whichever provider is chosen, naming the ADR-022 line only if payments leave Patreon; accepting it is the owner's decision.

## Question for the owner

Asked after the owner chose one membership (*"One membership"*, 2026-11-29).

**Which company should take members' payments for BT's one membership and its optional tip?**

BT will sell one membership, monthly or yearly, plus an optional tip that unlocks nothing. Each choice's fees are what it takes from a US-card payment at a monthly $3 / $5 / $10 and a yearly $36 / $60 / $120 (the Fees table above, read on the vendors' pages on 2026-11-28; Patreon's are estimates, since its page could not be read). An EU card costs more on choices 1, 2 and 4: 1.5% more of each payment (2% on choice 2, with Stripe Tax), or $1.80 more on a yearly $120 with choice 1. "Seller of record" means the company sells to the supporter in its own name and so registers for, collects and files US sales tax and EU VAT; otherwise BT does.

1. **Stripe Managed Payments (Recommended).** Stripe is the seller of record: it files US sales tax and EU VAT, and handles disputes; BT files nothing. It takes 3.5% on top of Stripe's card fee, plus 0.7% on subscriptions (estimated): monthly $0.51 / $0.66 / $1.01, yearly $2.86 / $4.56 / $8.82. Cheaper than Patreon's Pro plan from $5 a month up and on every yearly price, 2¢ dearer at $3 a month; cheaper than Paddle and Polar at $3 and $5 a month, level at $10, dearer on every yearly price. The same Stripe account and code as choice 2, so switching to it later is a setting plus tax registrations. Stripe must accept the membership as an eligible digital product, and may not take the tip, since it unlocks nothing: if not, the tip goes through plain Stripe on the same account, BT the seller of that payment, or is dropped.
2. **Stripe Billing + Stripe Tax.** The lowest fees: monthly $0.41 / $0.48 / $0.66, yearly $1.60 / $2.46 / $4.62. But BT is the seller of record: it registers for EU VAT (the One-Stop Shop) before its first EU sale and files a return every quarter, registers for US sales tax in each state once its sales there pass that state's threshold, and answers each dispute itself ($15 a dispute, and $15 more to contest it). Stripe Tax only works out the tax, for 0.5% of each payment where BT is registered (or $0.50 a payment, if BT's integration counts as an API one, to be checked). It takes the tip without trouble.
3. **Paddle.** Seller of record, filing the tax as in choice 1. 5% + 50¢ a payment: monthly $0.65 / $0.75 / $1.00, yearly $2.30 / $3.50 / $6.50, the cheapest seller of record on yearly prices (tied with Polar on a US card; cheapest on an EU card), dearer than choice 1 at $3 and $5 a month; it offers bespoke pricing under $10. A second company beside Stripe; whether it takes the tip is to be checked.
4. **Polar.** Seller of record (its page implies it files the tax; its US filing is to be checked). The same fees as Paddle on a US card, 1.5% more on an EU card (yearly $120: $8.30 against Paddle's $6.50), and payouts through Stripe at $2 a month plus 0.25% + 25¢ a payout. Whether it takes the tip is to be checked. (Left as asked; Polar's fees page, read on 2026-12-01, gives the payout fee as 0.25% + 25¢ plus $2 on a payout made after 30 days without one: Fees.)
5. **Stay on Patreon (the Pro plan, as you assumed).** No migration, and Patreon handles sales tax and VAT. An estimated 8% plus card fees: monthly $0.49 / $0.85 / $1.39, yearly $4.22 / $6.84 / $13.38, the dearest here from $5 a month up and on every yearly price, second cheapest at $3 a month. No one-off tip (the agent's understanding, to be checked: Patreon's page could not be read), and BT stays on the platform you said you probably want to phase out.

**Answered 2026-12-01:** *"Mmk, then yes, go with Polar"*, choice 4, after the owner's own payments analysis recommended Polar and the coordinator checked it (The choice: Polar). The optional tip the question names is gone: Polar bans it, and the owner replaced it with a superfan upgrade (*"Ditch the pure tip, but add a superfan upgrade which grants access to the Baseball Theater superfan Discord (and will grant AI credits if/when they exist - this should be documented with any related stories as well)"*).
