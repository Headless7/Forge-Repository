ALTER TABLE "forum_items" ADD COLUMN "archived_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "forum_items" ADD COLUMN "kept" boolean DEFAULT false NOT NULL;