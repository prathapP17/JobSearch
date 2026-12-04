ALTER TABLE `company_career_page` ADD `status_detail` text;--> statement-breakpoint
ALTER TABLE `company_career_page` ADD `job_count` integer;--> statement-breakpoint
ALTER TABLE `company_career_page` ADD `is_enabled` integer DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE `job` ADD `is_remote` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `job` ADD `remote_restrictions` text;--> statement-breakpoint
ALTER TABLE `job` ADD `department` text;--> statement-breakpoint
ALTER TABLE `job` ADD `posted_at_field` text;--> statement-breakpoint
ALTER TABLE `job` ADD `sponsorship_evidence` text;--> statement-breakpoint
ALTER TABLE `job_source_record` ADD `unit_key` text;--> statement-breakpoint
ALTER TABLE `job_source_record` ADD `last_seen_at` text;--> statement-breakpoint
ALTER TABLE `job_source_record` ADD `removed_at` text;--> statement-breakpoint
CREATE INDEX `jsr_unit_idx` ON `job_source_record` (`unit_key`);--> statement-breakpoint
ALTER TABLE `search_session` ADD `new_count` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `search_session` ADD `filtered_out` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `search_session` ADD `links` text DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE `search_session` ADD `error` text;