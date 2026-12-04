ALTER TABLE `company` ADD `is_outreach_target` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `company` ADD `wikidata_id` text;--> statement-breakpoint
ALTER TABLE `company` ADD `contact_page_url` text;--> statement-breakpoint
ALTER TABLE `company` ADD `founded_year` integer;--> statement-breakpoint
ALTER TABLE `company` ADD `researched_at` text;--> statement-breakpoint
ALTER TABLE `company` ADD `contacts_checked_at` text;--> statement-breakpoint
ALTER TABLE `company` ADD `research_log` text;--> statement-breakpoint
ALTER TABLE `contact` ADD `kind` text DEFAULT 'person' NOT NULL;