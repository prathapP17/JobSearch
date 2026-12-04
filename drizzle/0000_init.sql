CREATE TABLE `application` (
	`id` text PRIMARY KEY NOT NULL,
	`job_id` text,
	`company_id` text,
	`employer_name` text NOT NULL,
	`job_title` text NOT NULL,
	`application_url` text,
	`status` text DEFAULT 'new' NOT NULL,
	`date_discovered` text,
	`date_applied` text,
	`contact_id` text,
	`contact_method` text,
	`salary_expectation` text,
	`offer_details` text,
	`follow_up_at` text,
	`outcome` text,
	`notes` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`job_id`) REFERENCES `job`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`company_id`) REFERENCES `company`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`contact_id`) REFERENCES `contact`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `application_status_idx` ON `application` (`status`);--> statement-breakpoint
CREATE UNIQUE INDEX `application_job_uq` ON `application` (`job_id`);--> statement-breakpoint
CREATE TABLE `candidate_profile` (
	`id` text PRIMARY KEY NOT NULL,
	`data` text NOT NULL,
	`primary_resume_id` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `candidate_skill` (
	`id` text PRIMARY KEY NOT NULL,
	`skill_id` text NOT NULL,
	`source` text NOT NULL,
	`evidence` text,
	`resume_id` text,
	`created_at` text NOT NULL,
	FOREIGN KEY (`skill_id`) REFERENCES `skill`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`resume_id`) REFERENCES `resume`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `candidate_skill_skill_uq` ON `candidate_skill` (`skill_id`);--> statement-breakpoint
CREATE TABLE `company` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`normalized_name` text NOT NULL,
	`website` text,
	`careers_url` text,
	`linkedin_url` text,
	`headquarters` text,
	`countries` text,
	`industry` text,
	`company_type` text,
	`size_text` text,
	`description` text,
	`programmes` text,
	`is_shortlisted` integer DEFAULT false NOT NULL,
	`notes` text,
	`provenance` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `company_normalized_name_unique` ON `company` (`normalized_name`);--> statement-breakpoint
CREATE TABLE `company_career_page` (
	`id` text PRIMARY KEY NOT NULL,
	`company_id` text NOT NULL,
	`url` text NOT NULL,
	`ats_provider` text,
	`ats_board_token` text,
	`status` text DEFAULT 'unchecked' NOT NULL,
	`last_checked_at` text,
	`created_at` text NOT NULL,
	FOREIGN KEY (`company_id`) REFERENCES `company`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `career_page_company_idx` ON `company_career_page` (`company_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `career_page_ats_uq` ON `company_career_page` (`ats_provider`,`ats_board_token`);--> statement-breakpoint
CREATE TABLE `contact` (
	`id` text PRIMARY KEY NOT NULL,
	`company_id` text,
	`job_id` text,
	`name` text,
	`position` text,
	`email` text,
	`phone` text,
	`linkedin_url` text,
	`contact_form_url` text,
	`source_url` text,
	`verification_status` text NOT NULL,
	`date_checked` text,
	`notes` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`company_id`) REFERENCES `company`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`job_id`) REFERENCES `job`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `contact_company_idx` ON `contact` (`company_id`);--> statement-breakpoint
CREATE TABLE `contact_verification` (
	`id` text PRIMARY KEY NOT NULL,
	`contact_id` text NOT NULL,
	`method` text NOT NULL,
	`result` text NOT NULL,
	`evidence_url` text,
	`notes` text,
	`checked_at` text NOT NULL,
	FOREIGN KEY (`contact_id`) REFERENCES `contact`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `contact_verification_contact_idx` ON `contact_verification` (`contact_id`);--> statement-breakpoint
CREATE TABLE `employer_interaction` (
	`id` text PRIMARY KEY NOT NULL,
	`company_id` text,
	`application_id` text,
	`contact_id` text,
	`type` text NOT NULL,
	`direction` text DEFAULT 'outbound' NOT NULL,
	`occurred_at` text NOT NULL,
	`summary` text NOT NULL,
	`content` text,
	`created_at` text NOT NULL,
	FOREIGN KEY (`company_id`) REFERENCES `company`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`application_id`) REFERENCES `application`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`contact_id`) REFERENCES `contact`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `interaction_company_idx` ON `employer_interaction` (`company_id`);--> statement-breakpoint
CREATE INDEX `interaction_application_idx` ON `employer_interaction` (`application_id`);--> statement-breakpoint
CREATE TABLE `interview` (
	`id` text PRIMARY KEY NOT NULL,
	`application_id` text NOT NULL,
	`scheduled_at` text,
	`format` text,
	`interviewers` text,
	`notes` text,
	`outcome` text,
	`created_at` text NOT NULL,
	FOREIGN KEY (`application_id`) REFERENCES `application`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `job` (
	`id` text PRIMARY KEY NOT NULL,
	`company_id` text,
	`company_name` text NOT NULL,
	`title` text NOT NULL,
	`normalized_title` text NOT NULL,
	`description` text,
	`location` text,
	`country` text,
	`city` text,
	`work_arrangement` text,
	`employment_type` text,
	`seniority` text,
	`salary_min` real,
	`salary_max` real,
	`salary_currency` text,
	`salary_period` text,
	`salary_text` text,
	`salary_state` text DEFAULT 'not_disclosed' NOT NULL,
	`posted_at` text,
	`posted_at_state` text DEFAULT 'not_found' NOT NULL,
	`deadline` text,
	`application_url` text,
	`sponsorship_status` text DEFAULT 'not_mentioned' NOT NULL,
	`eligibility_status` text DEFAULT 'unknown' NOT NULL,
	`verification_status` text DEFAULT 'active_not_verified' NOT NULL,
	`last_verified_at` text,
	`opportunity_type` text DEFAULT 'advertised' NOT NULL,
	`dedupe_key` text NOT NULL,
	`is_shortlisted` integer DEFAULT false NOT NULL,
	`discovered_at` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`company_id`) REFERENCES `company`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `job_company_idx` ON `job` (`company_id`);--> statement-breakpoint
CREATE INDEX `job_country_idx` ON `job` (`country`);--> statement-breakpoint
CREATE INDEX `job_posted_idx` ON `job` (`posted_at`);--> statement-breakpoint
CREATE INDEX `job_dedupe_idx` ON `job` (`dedupe_key`);--> statement-breakpoint
CREATE INDEX `job_verification_idx` ON `job` (`verification_status`);--> statement-breakpoint
CREATE INDEX `job_shortlist_idx` ON `job` (`is_shortlisted`);--> statement-breakpoint
CREATE TABLE `job_match` (
	`id` text PRIMARY KEY NOT NULL,
	`job_id` text NOT NULL,
	`resume_id` text,
	`score` integer NOT NULL,
	`classification` text NOT NULL,
	`data_confidence` text NOT NULL,
	`breakdown` text NOT NULL,
	`computed_at` text NOT NULL,
	FOREIGN KEY (`job_id`) REFERENCES `job`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`resume_id`) REFERENCES `resume`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `job_match_job_resume_uq` ON `job_match` (`job_id`,`resume_id`);--> statement-breakpoint
CREATE INDEX `job_match_score_idx` ON `job_match` (`score`);--> statement-breakpoint
CREATE TABLE `job_preference` (
	`id` text PRIMARY KEY NOT NULL,
	`data` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `job_source` (
	`id` text PRIMARY KEY NOT NULL,
	`key` text NOT NULL,
	`name` text NOT NULL,
	`url` text NOT NULL,
	`region` text NOT NULL,
	`category` text DEFAULT 'job_board' NOT NULL,
	`integration_status` text NOT NULL,
	`connector_key` text,
	`search_url_template` text,
	`is_enabled` integer DEFAULT true NOT NULL,
	`is_user_added` integer DEFAULT false NOT NULL,
	`notes` text,
	`last_tested_at` text,
	`last_test_result` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `job_source_key_unique` ON `job_source` (`key`);--> statement-breakpoint
CREATE TABLE `job_source_record` (
	`id` text PRIMARY KEY NOT NULL,
	`job_id` text NOT NULL,
	`source_id` text NOT NULL,
	`search_session_id` text,
	`external_id` text,
	`source_url` text NOT NULL,
	`application_url` text,
	`fetched_at` text NOT NULL,
	`raw` text,
	FOREIGN KEY (`job_id`) REFERENCES `job`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`source_id`) REFERENCES `job_source`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`search_session_id`) REFERENCES `search_session`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `jsr_job_idx` ON `job_source_record` (`job_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `jsr_source_external_uq` ON `job_source_record` (`source_id`,`external_id`);--> statement-breakpoint
CREATE TABLE `outreach_draft` (
	`id` text PRIMARY KEY NOT NULL,
	`company_id` text,
	`job_id` text,
	`contact_id` text,
	`channel` text NOT NULL,
	`purpose` text NOT NULL,
	`tone` text NOT NULL,
	`subject` text,
	`body` text NOT NULL,
	`generator` text NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`company_id`) REFERENCES `company`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`job_id`) REFERENCES `job`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`contact_id`) REFERENCES `contact`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE TABLE `reminder` (
	`id` text PRIMARY KEY NOT NULL,
	`application_id` text,
	`company_id` text,
	`title` text NOT NULL,
	`due_at` text NOT NULL,
	`done` integer DEFAULT false NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`application_id`) REFERENCES `application`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`company_id`) REFERENCES `company`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `resume` (
	`id` text PRIMARY KEY NOT NULL,
	`label` text NOT NULL,
	`kind` text DEFAULT 'general' NOT NULL,
	`original_filename` text NOT NULL,
	`stored_filename` text NOT NULL,
	`mime_type` text NOT NULL,
	`size_bytes` integer NOT NULL,
	`sha256` text NOT NULL,
	`extracted_text` text,
	`extraction` text,
	`extraction_status` text NOT NULL,
	`extraction_error` text,
	`is_primary` integer DEFAULT false NOT NULL,
	`applied_to_profile_at` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `resume_sha_idx` ON `resume` (`sha256`);--> statement-breakpoint
CREATE TABLE `resume_version` (
	`id` text PRIMARY KEY NOT NULL,
	`resume_id` text NOT NULL,
	`version_label` text NOT NULL,
	`content` text NOT NULL,
	`notes` text,
	`approved_by_user` integer DEFAULT false NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`resume_id`) REFERENCES `resume`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `resume_version_resume_idx` ON `resume_version` (`resume_id`);--> statement-breakpoint
CREATE TABLE `search_profile` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`is_active` integer DEFAULT false NOT NULL,
	`criteria` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `search_session` (
	`id` text PRIMARY KEY NOT NULL,
	`search_profile_id` text,
	`status` text NOT NULL,
	`criteria` text NOT NULL,
	`source_results` text DEFAULT '[]' NOT NULL,
	`results_count` integer DEFAULT 0 NOT NULL,
	`duplicates_removed` integer DEFAULT 0 NOT NULL,
	`started_at` text NOT NULL,
	`finished_at` text,
	FOREIGN KEY (`search_profile_id`) REFERENCES `search_profile`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `search_session_started_idx` ON `search_session` (`started_at`);--> statement-breakpoint
CREATE TABLE `skill` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`normalized_name` text NOT NULL,
	`category` text DEFAULT 'business' NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `skill_normalized_name_unique` ON `skill` (`normalized_name`);--> statement-breakpoint
CREATE TABLE `user_setting` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL,
	`updated_at` text NOT NULL
);
