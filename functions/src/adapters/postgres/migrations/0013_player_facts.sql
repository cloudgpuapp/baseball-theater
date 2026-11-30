-- S233: BT's own per-player game facts (`player_game_facts`, with a season index for one season's reads), the
-- player-facts step's record per game (`player_facts_games`, with the batch gate's two indexes) and its sweep cursor
-- (`player_facts_sweep`); a format CHECK on every instant column. Three new tables, nothing existing touched.
-- MLB-derived facts; no user data.
CREATE TABLE "player_facts_games" (
	"game_pk" integer PRIMARY KEY NOT NULL,
	"season" integer NOT NULL,
	"official_date" text NOT NULL,
	"game_type" text,
	"home_team_id" integer,
	"away_team_id" integer,
	"status_code" text,
	"extracted_version" integer,
	"extractor_version" integer,
	"extracted_at" text,
	"claimed_at" text,
	"tried_at" text,
	CONSTRAINT "player_facts_games_extracted_at_instant" CHECK ("player_facts_games"."extracted_at" ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}[.][0-9]{3}Z$'),
	CONSTRAINT "player_facts_games_claimed_at_instant" CHECK ("player_facts_games"."claimed_at" ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}[.][0-9]{3}Z$'),
	CONSTRAINT "player_facts_games_tried_at_instant" CHECK ("player_facts_games"."tried_at" ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}[.][0-9]{3}Z$')
);
--> statement-breakpoint
CREATE TABLE "player_facts_sweep" (
	"id" integer PRIMARY KEY NOT NULL,
	"sweep_date" text,
	"pass_extractor_version" integer NOT NULL,
	"passes_finished" integer DEFAULT 0 NOT NULL,
	"pass_started_at" text NOT NULL,
	"rest_until" text,
	CONSTRAINT "player_facts_sweep_one_row" CHECK ("player_facts_sweep"."id" = 1),
	CONSTRAINT "player_facts_sweep_pass_started_at_instant" CHECK ("player_facts_sweep"."pass_started_at" ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}[.][0-9]{3}Z$'),
	CONSTRAINT "player_facts_sweep_rest_until_instant" CHECK ("player_facts_sweep"."rest_until" ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}[.][0-9]{3}Z$')
);
--> statement-breakpoint
CREATE TABLE "player_game_facts" (
	"season" integer NOT NULL,
	"game_pk" integer NOT NULL,
	"player_id" integer NOT NULL,
	"role" text NOT NULL,
	"team_id" integer NOT NULL,
	"plate_appearances" integer NOT NULL,
	"strikeouts" integer NOT NULL,
	"walks" integer NOT NULL,
	"batted_balls" integer NOT NULL,
	"launch_speed_sum" double precision NOT NULL,
	"launch_speed_max" double precision,
	"hard_hit_balls" integer NOT NULL,
	"pitches" integer NOT NULL,
	"swings" integer NOT NULL,
	"whiffs" integer NOT NULL,
	"zone_pitches" integer NOT NULL,
	"out_of_zone_pitches" integer NOT NULL,
	"chases" integer NOT NULL,
	"tracked_swings" integer NOT NULL,
	"bat_speed_sum" double precision NOT NULL,
	"four_seam_pitches" integer NOT NULL,
	"four_seam_speed_sum" double precision NOT NULL,
	"four_seam_spin_pitches" integer NOT NULL,
	"four_seam_spin_sum" double precision NOT NULL,
	"curveball_spin_pitches" integer NOT NULL,
	"curveball_spin_sum" double precision NOT NULL,
	"extension_pitches" integer NOT NULL,
	"extension_sum" double precision NOT NULL,
	CONSTRAINT "player_game_facts_game_pk_player_id_role_pk" PRIMARY KEY("game_pk","player_id","role"),
	CONSTRAINT "player_game_facts_role" CHECK ("player_game_facts"."role" IN ('batter', 'pitcher'))
);
--> statement-breakpoint
CREATE INDEX "player_facts_games_season_extracted" ON "player_facts_games" USING btree ("season","extracted_at");--> statement-breakpoint
CREATE INDEX "player_facts_games_claimed" ON "player_facts_games" USING btree ("claimed_at") WHERE "player_facts_games"."claimed_at" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "player_game_facts_season" ON "player_game_facts" USING btree ("season");