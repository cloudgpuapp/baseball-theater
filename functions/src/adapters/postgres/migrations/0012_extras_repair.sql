-- S260 AC 4: the extras repair walk's cursor, one row made by the first tick: where the walk goes on, whether it has ended, its
-- give-up counts and until when a tick holds it. MLB-derived bookkeeping; no user data.
CREATE TABLE "extras_repair" (
	"id" integer PRIMARY KEY NOT NULL,
	"before_date" text,
	"before_game_pk" integer,
	"done" boolean DEFAULT false NOT NULL,
	"state" jsonb DEFAULT '{"sources":{}}'::jsonb NOT NULL,
	"lease_until" text,
	CONSTRAINT "extras_repair_one_row" CHECK ("extras_repair"."id" = 1)
);
