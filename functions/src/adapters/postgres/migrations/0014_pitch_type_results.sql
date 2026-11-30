-- S230: BT's results by pitch type: per game, player, role and pitch type (`player_game_pitch_type_facts`, written in
-- S233's per-game statement, with a season index), the current season's totals before each game, one row a game
-- (`game_pitch_type_totals`, with a (season, official_date) index), an earlier season's full totals
-- (`player_pitch_type_results`) and the step's state per season and kind (`player_pitch_type_aggregations`); a format
-- CHECK on every instant column. Four new tables, nothing existing touched. MLB-derived figures; no user data.
CREATE TABLE "game_pitch_type_totals" (
	"game_pk" integer PRIMARY KEY NOT NULL,
	"season" integer NOT NULL,
	"official_date" text NOT NULL,
	"watermark" text NOT NULL,
	"computed_at" text NOT NULL,
	"totals" jsonb NOT NULL,
	CONSTRAINT "game_pitch_type_totals_watermark_instant" CHECK ("game_pitch_type_totals"."watermark" ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}[.][0-9]{3}Z$'),
	CONSTRAINT "game_pitch_type_totals_computed_at_instant" CHECK ("game_pitch_type_totals"."computed_at" ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}[.][0-9]{3}Z$')
);
--> statement-breakpoint
CREATE TABLE "player_game_pitch_type_facts" (
	"season" integer NOT NULL,
	"game_pk" integer NOT NULL,
	"player_id" integer NOT NULL,
	"role" text NOT NULL,
	"pitch_type" text NOT NULL,
	"pitches" integer NOT NULL,
	"swings" integer NOT NULL,
	"whiffs" integer NOT NULL,
	"batted_balls" integer NOT NULL,
	"hard_hit_balls" integer NOT NULL,
	"two_strike_pitches" integer NOT NULL,
	"put_aways" integer NOT NULL,
	"plate_appearances" integer NOT NULL,
	"at_bats" integer NOT NULL,
	"hits" integer NOT NULL,
	"total_bases" integer NOT NULL,
	"strikeouts" integer NOT NULL,
	"walks" integer NOT NULL,
	CONSTRAINT "player_game_pitch_type_facts_game_pk_player_id_role_pitch_type_pk" PRIMARY KEY("game_pk","player_id","role","pitch_type"),
	CONSTRAINT "player_game_pitch_type_facts_role" CHECK ("player_game_pitch_type_facts"."role" IN ('batter', 'pitcher'))
);
--> statement-breakpoint
CREATE TABLE "player_pitch_type_aggregations" (
	"season" integer NOT NULL,
	"kind" text NOT NULL,
	"watermark" text NOT NULL,
	"ran_at" text NOT NULL,
	"today_watermark" text,
	"today_date" text,
	"resume_date" text,
	"written_at" text NOT NULL,
	CONSTRAINT "player_pitch_type_aggregations_season_kind_pk" PRIMARY KEY("season","kind"),
	CONSTRAINT "player_pitch_type_aggregations_kind" CHECK ("player_pitch_type_aggregations"."kind" IN ('current', 'earlier')),
	CONSTRAINT "player_pitch_type_aggregations_watermark_instant" CHECK ("player_pitch_type_aggregations"."watermark" ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}[.][0-9]{3}Z$'),
	CONSTRAINT "player_pitch_type_aggregations_ran_at_instant" CHECK ("player_pitch_type_aggregations"."ran_at" ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}[.][0-9]{3}Z$'),
	CONSTRAINT "player_pitch_type_aggregations_today_watermark_instant" CHECK ("player_pitch_type_aggregations"."today_watermark" ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}[.][0-9]{3}Z$'),
	CONSTRAINT "player_pitch_type_aggregations_written_at_instant" CHECK ("player_pitch_type_aggregations"."written_at" ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}[.][0-9]{3}Z$')
);
--> statement-breakpoint
CREATE TABLE "player_pitch_type_results" (
	"season" integer NOT NULL,
	"player_id" integer NOT NULL,
	"role" text NOT NULL,
	"pitch_type" text NOT NULL,
	"pitches" integer NOT NULL,
	"swings" integer NOT NULL,
	"whiffs" integer NOT NULL,
	"batted_balls" integer NOT NULL,
	"hard_hit_balls" integer NOT NULL,
	"two_strike_pitches" integer NOT NULL,
	"put_aways" integer NOT NULL,
	"plate_appearances" integer NOT NULL,
	"at_bats" integer NOT NULL,
	"hits" integer NOT NULL,
	"total_bases" integer NOT NULL,
	"strikeouts" integer NOT NULL,
	"walks" integer NOT NULL,
	CONSTRAINT "player_pitch_type_results_season_player_id_role_pitch_type_pk" PRIMARY KEY("season","player_id","role","pitch_type"),
	CONSTRAINT "player_pitch_type_results_role" CHECK ("player_pitch_type_results"."role" IN ('batter', 'pitcher'))
);
--> statement-breakpoint
CREATE INDEX "game_pitch_type_totals_season_date" ON "game_pitch_type_totals" USING btree ("season","official_date");--> statement-breakpoint
CREATE INDEX "player_game_pitch_type_facts_season" ON "player_game_pitch_type_facts" USING btree ("season");