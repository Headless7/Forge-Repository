CREATE TABLE "tier_list_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"list_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"tier_id" uuid,
	"position" double precision NOT NULL,
	"name" text DEFAULT '' NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"color" text,
	"image_key" text,
	"image_width" integer,
	"image_height" integer,
	"deleted_at" timestamp with time zone,
	"created_by_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tier_list_tiers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"list_id" uuid NOT NULL,
	"label" text DEFAULT '' NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"color" text NOT NULL,
	"position" double precision NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tier_lists" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"settings" jsonb DEFAULT '{"itemSize":"M","captions":"below","imageFit":"cover","labelWidth":"M"}'::jsonb NOT NULL,
	"edit_access" text DEFAULT 'TEAM' NOT NULL,
	"archived_at" timestamp with time zone,
	"archived_by_id" uuid,
	"created_by_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "tier_list_items" ADD CONSTRAINT "tier_list_items_list_id_tier_lists_id_fk" FOREIGN KEY ("list_id") REFERENCES "public"."tier_lists"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tier_list_items" ADD CONSTRAINT "tier_list_items_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tier_list_items" ADD CONSTRAINT "tier_list_items_tier_id_tier_list_tiers_id_fk" FOREIGN KEY ("tier_id") REFERENCES "public"."tier_list_tiers"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tier_list_items" ADD CONSTRAINT "tier_list_items_created_by_id_users_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tier_list_tiers" ADD CONSTRAINT "tier_list_tiers_list_id_tier_lists_id_fk" FOREIGN KEY ("list_id") REFERENCES "public"."tier_lists"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tier_lists" ADD CONSTRAINT "tier_lists_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tier_lists" ADD CONSTRAINT "tier_lists_archived_by_id_users_id_fk" FOREIGN KEY ("archived_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tier_lists" ADD CONSTRAINT "tier_lists_created_by_id_users_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "tier_list_items_list_idx" ON "tier_list_items" USING btree ("list_id","tier_id","position");--> statement-breakpoint
CREATE INDEX "tier_list_items_image_idx" ON "tier_list_items" USING btree ("image_key");--> statement-breakpoint
CREATE INDEX "tier_list_tiers_list_idx" ON "tier_list_tiers" USING btree ("list_id","position");--> statement-breakpoint
CREATE UNIQUE INDEX "tier_lists_project_slug_uq" ON "tier_lists" USING btree ("project_id","slug");--> statement-breakpoint
CREATE INDEX "tier_lists_project_idx" ON "tier_lists" USING btree ("project_id","updated_at");