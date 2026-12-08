CREATE TYPE "public"."audit_action" AS ENUM('create', 'update', 'delete', 'close');--> statement-breakpoint
CREATE TYPE "public"."dj_origin" AS ENUM('local', 'international');--> statement-breakpoint
CREATE TYPE "public"."event_type" AS ENUM('club_night', 'early_event', 'concert', 'other');--> statement-breakpoint
CREATE TYPE "public"."expense_group" AS ENUM('artist', 'staff', 'bar', 'other', 'fixed');--> statement-breakpoint
CREATE TYPE "public"."goal_metric" AS ENUM('paying_guests', 'contribution', 'full_result');--> statement-breakpoint
CREATE TYPE "public"."opening_day_status" AS ENUM('planned', 'closed');--> statement-breakpoint
CREATE TYPE "public"."revenue_source" AS ENUM('entrance', 'main_bar', 'backyard', 'wardrobe');--> statement-breakpoint
CREATE TYPE "public"."revenue_status" AS ENUM('registered', 'closed', 'missing');--> statement-breakpoint
CREATE TYPE "public"."role" AS ENUM('manager', 'shift_manager', 'booker');--> statement-breakpoint
CREATE TYPE "public"."special_condition" AS ENUM('school_holiday', 'public_holiday', 'private_event', 'other');--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "users_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"username" text NOT NULL,
	"display_name" text,
	"role" "role" NOT NULL,
	"password_hash" text NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"must_change_password" boolean DEFAULT true NOT NULL,
	"failed_login_attempts" integer DEFAULT 0 NOT NULL,
	"locked_until" timestamp with time zone,
	"last_login_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_username_format" CHECK ("users"."username" ~ '^[a-z0-9._-]{3,64}$'),
	CONSTRAINT "users_display_name_length" CHECK ("users"."display_name" IS NULL OR char_length("users"."display_name") <= 80),
	CONSTRAINT "users_failed_login_attempts" CHECK ("users"."failed_login_attempts" >= 0)
);
--> statement-breakpoint
CREATE TABLE "audit_log" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "audit_log_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL,
	"user_id" integer,
	"action" "audit_action" NOT NULL,
	"entity_type" text NOT NULL,
	"entity_id" text NOT NULL,
	"opening_day_date" date,
	"affects_month" date,
	"field" text,
	"old_value" jsonb,
	"new_value" jsonb
);
--> statement-breakpoint
CREATE TABLE "djs" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "djs_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"name" text NOT NULL,
	"origin" "dj_origin",
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "djs_name_length" CHECK (char_length("djs"."name") BETWEEN 1 AND 120)
);
--> statement-breakpoint
CREATE TABLE "event_djs" (
	"event_id" integer NOT NULL,
	"dj_id" integer NOT NULL,
	"position" smallint DEFAULT 0 NOT NULL,
	CONSTRAINT "event_djs_event_id_dj_id_pk" PRIMARY KEY("event_id","dj_id")
);
--> statement-breakpoint
CREATE TABLE "events" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "events_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"opening_day_id" integer NOT NULL,
	"name" text NOT NULL,
	"type" "event_type" DEFAULT 'club_night' NOT NULL,
	"genre" text,
	"organizer_id" integer,
	"position" smallint DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "events_name_length" CHECK (char_length("events"."name") BETWEEN 1 AND 120),
	CONSTRAINT "events_genre_length" CHECK ("events"."genre" IS NULL OR char_length("events"."genre") <= 60),
	CONSTRAINT "events_position" CHECK ("events"."position" >= 0)
);
--> statement-breakpoint
CREATE TABLE "opening_days" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "opening_days_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"date" date NOT NULL,
	"age_limit" smallint NOT NULL,
	"entrance_price_ore" bigint,
	"special_condition" "special_condition",
	"special_condition_note" text,
	"status" "opening_day_status" DEFAULT 'planned' NOT NULL,
	"closed_by" integer,
	"closed_at" timestamp with time zone,
	"created_by" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "opening_days_date_key" UNIQUE("date"),
	CONSTRAINT "opening_days_age_limit" CHECK ("opening_days"."age_limit" BETWEEN 16 AND 30),
	CONSTRAINT "opening_days_entrance_price" CHECK ("opening_days"."entrance_price_ore" IS NULL OR "opening_days"."entrance_price_ore" >= 0),
	CONSTRAINT "opening_days_special_condition_note_length" CHECK ("opening_days"."special_condition_note" IS NULL OR char_length("opening_days"."special_condition_note") <= 200),
	CONSTRAINT "opening_days_closed_consistent" CHECK (("opening_days"."status" = 'closed') = ("opening_days"."closed_at" IS NOT NULL))
);
--> statement-breakpoint
CREATE TABLE "organizers" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "organizers_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "organizers_name_length" CHECK (char_length("organizers"."name") BETWEEN 1 AND 120)
);
--> statement-breakpoint
CREATE TABLE "cash_counts" (
	"opening_day_id" integer PRIMARY KEY NOT NULL,
	"difference_ore" bigint,
	"float_start_ore" bigint,
	"cash_total_ore" bigint,
	"updated_by" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "cash_counts_float_start" CHECK ("cash_counts"."float_start_ore" IS NULL OR "cash_counts"."float_start_ore" >= 0),
	CONSTRAINT "cash_counts_cash_total" CHECK ("cash_counts"."cash_total_ore" IS NULL OR "cash_counts"."cash_total_ore" >= 0)
);
--> statement-breakpoint
CREATE TABLE "guest_counts" (
	"opening_day_id" integer PRIMARY KEY NOT NULL,
	"paying" integer,
	"guest_list" integer,
	"regular_plus_one" integer,
	"companions" integer,
	"updated_by" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "guest_counts_paying" CHECK ("guest_counts"."paying" IS NULL OR "guest_counts"."paying" >= 0),
	CONSTRAINT "guest_counts_guest_list" CHECK ("guest_counts"."guest_list" IS NULL OR "guest_counts"."guest_list" >= 0),
	CONSTRAINT "guest_counts_regular_plus_one" CHECK ("guest_counts"."regular_plus_one" IS NULL OR "guest_counts"."regular_plus_one" >= 0),
	CONSTRAINT "guest_counts_companions" CHECK ("guest_counts"."companions" IS NULL OR "guest_counts"."companions" >= 0)
);
--> statement-breakpoint
CREATE TABLE "night_reports" (
	"opening_day_id" integer PRIMARY KEY NOT NULL,
	"mood_score" smallint,
	"mood_comment" text,
	"narrative" text,
	"problems" text,
	"damages" text,
	"follow_up_notes" text,
	"updated_by" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "night_reports_mood_score" CHECK ("night_reports"."mood_score" IS NULL OR "night_reports"."mood_score" BETWEEN 1 AND 5),
	CONSTRAINT "night_reports_mood_comment_length" CHECK ("night_reports"."mood_comment" IS NULL OR char_length("night_reports"."mood_comment") <= 500),
	CONSTRAINT "night_reports_narrative_length" CHECK ("night_reports"."narrative" IS NULL OR char_length("night_reports"."narrative") <= 5000),
	CONSTRAINT "night_reports_problems_length" CHECK ("night_reports"."problems" IS NULL OR char_length("night_reports"."problems") <= 5000),
	CONSTRAINT "night_reports_damages_length" CHECK ("night_reports"."damages" IS NULL OR char_length("night_reports"."damages") <= 5000),
	CONSTRAINT "night_reports_follow_up_notes_length" CHECK ("night_reports"."follow_up_notes" IS NULL OR char_length("night_reports"."follow_up_notes") <= 5000)
);
--> statement-breakpoint
CREATE TABLE "revenues" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "revenues_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"opening_day_id" integer NOT NULL,
	"source" "revenue_source" NOT NULL,
	"status" "revenue_status" NOT NULL,
	"amount_ore" bigint,
	"missing_reason" text,
	"updated_by" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "revenues_opening_day_source_key" UNIQUE("opening_day_id","source"),
	CONSTRAINT "revenues_status_amount" CHECK (("revenues"."status" = 'registered' AND "revenues"."amount_ore" >= 0 AND "revenues"."missing_reason" IS NULL)
        OR ("revenues"."status" = 'closed' AND "revenues"."amount_ore" = 0 AND "revenues"."missing_reason" IS NULL)
        OR ("revenues"."status" = 'missing' AND "revenues"."amount_ore" IS NULL AND "revenues"."missing_reason" IS NOT NULL)),
	CONSTRAINT "revenues_missing_reason_length" CHECK ("revenues"."missing_reason" IS NULL OR char_length("revenues"."missing_reason") <= 200)
);
--> statement-breakpoint
CREATE TABLE "expense_categories" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "expense_categories_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"name" text NOT NULL,
	"group" "expense_group" NOT NULL,
	"is_hidden" boolean DEFAULT false NOT NULL,
	"is_system" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "expense_categories_name_length" CHECK (char_length("expense_categories"."name") BETWEEN 1 AND 60)
);
--> statement-breakpoint
CREATE TABLE "expenses" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "expenses_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"opening_day_id" integer NOT NULL,
	"category_id" integer NOT NULL,
	"amount_ore" bigint NOT NULL,
	"description" text,
	"dj_id" integer,
	"allocation_group_id" uuid,
	"created_by" integer NOT NULL,
	"updated_by" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "expenses_amount" CHECK ("expenses"."amount_ore" >= 0),
	CONSTRAINT "expenses_description_length" CHECK ("expenses"."description" IS NULL OR char_length("expenses"."description") <= 200)
);
--> statement-breakpoint
CREATE TABLE "fixed_costs" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "fixed_costs_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"month" date NOT NULL,
	"category_id" integer NOT NULL,
	"amount_ore" bigint NOT NULL,
	"note" text,
	"updated_by" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "fixed_costs_month_category_key" UNIQUE("month","category_id"),
	CONSTRAINT "fixed_costs_first_of_month" CHECK (EXTRACT(DAY FROM "fixed_costs"."month") = 1),
	CONSTRAINT "fixed_costs_amount" CHECK ("fixed_costs"."amount_ore" >= 0),
	CONSTRAINT "fixed_costs_note_length" CHECK ("fixed_costs"."note" IS NULL OR char_length("fixed_costs"."note") <= 200)
);
--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_djs" ADD CONSTRAINT "event_djs_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_djs" ADD CONSTRAINT "event_djs_dj_id_djs_id_fk" FOREIGN KEY ("dj_id") REFERENCES "public"."djs"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_opening_day_id_opening_days_id_fk" FOREIGN KEY ("opening_day_id") REFERENCES "public"."opening_days"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_organizer_id_organizers_id_fk" FOREIGN KEY ("organizer_id") REFERENCES "public"."organizers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "opening_days" ADD CONSTRAINT "opening_days_closed_by_users_id_fk" FOREIGN KEY ("closed_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "opening_days" ADD CONSTRAINT "opening_days_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cash_counts" ADD CONSTRAINT "cash_counts_opening_day_id_opening_days_id_fk" FOREIGN KEY ("opening_day_id") REFERENCES "public"."opening_days"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cash_counts" ADD CONSTRAINT "cash_counts_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "guest_counts" ADD CONSTRAINT "guest_counts_opening_day_id_opening_days_id_fk" FOREIGN KEY ("opening_day_id") REFERENCES "public"."opening_days"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "guest_counts" ADD CONSTRAINT "guest_counts_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "night_reports" ADD CONSTRAINT "night_reports_opening_day_id_opening_days_id_fk" FOREIGN KEY ("opening_day_id") REFERENCES "public"."opening_days"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "night_reports" ADD CONSTRAINT "night_reports_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "revenues" ADD CONSTRAINT "revenues_opening_day_id_opening_days_id_fk" FOREIGN KEY ("opening_day_id") REFERENCES "public"."opening_days"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "revenues" ADD CONSTRAINT "revenues_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_opening_day_id_opening_days_id_fk" FOREIGN KEY ("opening_day_id") REFERENCES "public"."opening_days"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_category_id_expense_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."expense_categories"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_dj_id_djs_id_fk" FOREIGN KEY ("dj_id") REFERENCES "public"."djs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fixed_costs" ADD CONSTRAINT "fixed_costs_category_id_expense_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."expense_categories"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fixed_costs" ADD CONSTRAINT "fixed_costs_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "sessions_user_id_idx" ON "sessions" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "users_username_lower_idx" ON "users" USING btree (lower("username"));--> statement-breakpoint
CREATE INDEX "audit_log_opening_day_date_idx" ON "audit_log" USING btree ("opening_day_date","occurred_at");--> statement-breakpoint
CREATE INDEX "audit_log_affects_month_idx" ON "audit_log" USING btree ("affects_month");--> statement-breakpoint
CREATE UNIQUE INDEX "djs_name_lower_idx" ON "djs" USING btree (lower("name"));--> statement-breakpoint
CREATE INDEX "event_djs_dj_id_idx" ON "event_djs" USING btree ("dj_id");--> statement-breakpoint
CREATE INDEX "events_opening_day_id_idx" ON "events" USING btree ("opening_day_id");--> statement-breakpoint
CREATE INDEX "events_organizer_id_idx" ON "events" USING btree ("organizer_id");--> statement-breakpoint
CREATE UNIQUE INDEX "organizers_name_lower_idx" ON "organizers" USING btree (lower("name"));--> statement-breakpoint
CREATE UNIQUE INDEX "expense_categories_name_lower_idx" ON "expense_categories" USING btree (lower("name"));--> statement-breakpoint
CREATE INDEX "expenses_opening_day_id_idx" ON "expenses" USING btree ("opening_day_id");--> statement-breakpoint
CREATE INDEX "expenses_category_id_idx" ON "expenses" USING btree ("category_id");