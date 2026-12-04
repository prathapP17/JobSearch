ALTER TABLE `outreach_draft` ADD `application_id` text REFERENCES application(id);--> statement-breakpoint
ALTER TABLE `outreach_draft` ADD `facts_used` text;--> statement-breakpoint
ALTER TABLE `outreach_draft` ADD `placeholders` text;--> statement-breakpoint
ALTER TABLE `outreach_draft` ADD `sent_at` text;