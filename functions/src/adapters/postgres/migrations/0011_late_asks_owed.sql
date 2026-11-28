-- S260 AC 2: when a digest marked the game as owing its after-response asks (an ISO instant), null when it owes none; kept
-- outside the document, set and cleared only by its own statements, and found through the partial index on the marked rows.
ALTER TABLE "games" ADD COLUMN "late_asks_owed_at" text;--> statement-breakpoint
CREATE INDEX "games_late_asks_owed" ON "games" USING btree ("late_asks_owed_at") WHERE "games"."late_asks_owed_at" IS NOT NULL;