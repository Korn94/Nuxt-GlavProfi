CREATE TABLE `site_click_daily` (
	`id` serial AUTO_INCREMENT NOT NULL,
	`day` varchar(10) NOT NULL,
	`path` varchar(300) NOT NULL,
	`device_type` varchar(20) NOT NULL DEFAULT 'unknown',
	`x_bucket` int NOT NULL,
	`y_bucket` int NOT NULL,
	`clicks` int NOT NULL DEFAULT 0,
	CONSTRAINT `site_click_daily_id` PRIMARY KEY(`id`),
	CONSTRAINT `scd_unique_idx` UNIQUE(`day`,`path`,`device_type`,`x_bucket`,`y_bucket`)
);
--> statement-breakpoint
CREATE TABLE `site_click_target_daily` (
	`id` serial AUTO_INCREMENT NOT NULL,
	`day` varchar(10) NOT NULL,
	`path` varchar(300) NOT NULL,
	`device_type` varchar(20) NOT NULL DEFAULT 'unknown',
	`label` varchar(120) NOT NULL,
	`clicks` int NOT NULL DEFAULT 0,
	CONSTRAINT `site_click_target_daily_id` PRIMARY KEY(`id`),
	CONSTRAINT `sctd_unique_idx` UNIQUE(`day`,`path`,`device_type`,`label`)
);
--> statement-breakpoint
CREATE TABLE `site_client_errors_daily` (
	`id` serial AUTO_INCREMENT NOT NULL,
	`day` varchar(10) NOT NULL,
	`fingerprint` varchar(64) NOT NULL,
	`path` varchar(300) NOT NULL,
	`message` varchar(500) NOT NULL,
	`source` varchar(300),
	`device_type` varchar(20) NOT NULL DEFAULT 'unknown',
	`browser` varchar(40),
	`count` int NOT NULL DEFAULT 0,
	`sessions` int NOT NULL DEFAULT 0,
	`sample_stack` text,
	`last_session_id` varchar(32),
	`last_visitor_id` varchar(64),
	`first_seen_at` datetime,
	`last_seen_at` datetime,
	CONSTRAINT `site_client_errors_daily_id` PRIMARY KEY(`id`),
	CONSTRAINT `sced_unique_idx` UNIQUE(`day`,`fingerprint`,`path`,`device_type`)
);
--> statement-breakpoint
CREATE TABLE `site_page_landmarks` (
	`id` serial AUTO_INCREMENT NOT NULL,
	`path` varchar(300) NOT NULL,
	`device_type` varchar(20) NOT NULL DEFAULT 'unknown',
	`landmarks` json,
	`updated_at` datetime NOT NULL,
	CONSTRAINT `site_page_landmarks_id` PRIMARY KEY(`id`),
	CONSTRAINT `spl_unique_idx` UNIQUE(`path`,`device_type`)
);
--> statement-breakpoint
CREATE INDEX `scd_day_path_idx` ON `site_click_daily` (`day`,`path`);--> statement-breakpoint
CREATE INDEX `sctd_day_path_idx` ON `site_click_target_daily` (`day`,`path`);--> statement-breakpoint
CREATE INDEX `sced_day_idx` ON `site_client_errors_daily` (`day`);--> statement-breakpoint
CREATE INDEX `sced_fingerprint_idx` ON `site_client_errors_daily` (`fingerprint`);--> statement-breakpoint
CREATE INDEX `spl_updated_idx` ON `site_page_landmarks` (`updated_at`);