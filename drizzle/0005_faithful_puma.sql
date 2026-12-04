ALTER TABLE `company` ADD `job_search_url` text;--> statement-breakpoint
ALTER TABLE `company` ADD `recruitment_platform` text;--> statement-breakpoint
ALTER TABLE `company` ADD `integration_method` text;--> statement-breakpoint
ALTER TABLE `company` ADD `priority` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `company` ADD `is_enabled` integer DEFAULT true NOT NULL;