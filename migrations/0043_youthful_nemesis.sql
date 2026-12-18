CREATE TABLE `analytics_ya_page_days` (
	`id` serial AUTO_INCREMENT NOT NULL,
	`path` varchar(255) NOT NULL,
	`date` varchar(10) NOT NULL,
	CONSTRAINT `analytics_ya_page_days_id` PRIMARY KEY(`id`),
	CONSTRAINT `analytics_ya_page_days_uq` UNIQUE(`path`,`date`)
);
--> statement-breakpoint
CREATE TABLE `analytics_ya_queries` (
	`id` serial AUTO_INCREMENT NOT NULL,
	`path` varchar(255) NOT NULL,
	`date` varchar(10) NOT NULL,
	`query` varchar(255) NOT NULL,
	`region` varchar(64) NOT NULL DEFAULT '',
	`clicks` int NOT NULL DEFAULT 0,
	`impressions` int NOT NULL DEFAULT 0,
	`position` decimal(8,2) NOT NULL DEFAULT '0.00',
	CONSTRAINT `analytics_ya_queries_id` PRIMARY KEY(`id`),
	CONSTRAINT `analytics_ya_queries_uq` UNIQUE(`path`,`date`,`query`,`region`)
);
--> statement-breakpoint
CREATE TABLE `analytics_ya_settings` (
	`key` varchar(64) NOT NULL,
	`value` varchar(500) NOT NULL,
	`updated_at` datetime DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `analytics_ya_settings_key` PRIMARY KEY(`key`)
);
--> statement-breakpoint
CREATE TABLE `analytics_ya_tasks` (
	`id` serial AUTO_INCREMENT NOT NULL,
	`task_id` varchar(64) NOT NULL,
	`path` varchar(255) NOT NULL,
	`dates` text NOT NULL,
	`days_count` int NOT NULL,
	`status` varchar(20) NOT NULL DEFAULT 'in_progress',
	`source` varchar(10) NOT NULL DEFAULT 'manual',
	`rows_count` int NOT NULL DEFAULT 0,
	`error` varchar(500),
	`created_at` datetime NOT NULL,
	`finished_at` datetime,
	CONSTRAINT `analytics_ya_tasks_id` PRIMARY KEY(`id`),
	CONSTRAINT `analytics_ya_tasks_task_id_uq` UNIQUE(`task_id`)
);
--> statement-breakpoint
CREATE INDEX `analytics_ya_queries_path_date_idx` ON `analytics_ya_queries` (`path`,`date`);--> statement-breakpoint
CREATE INDEX `analytics_ya_tasks_status_idx` ON `analytics_ya_tasks` (`status`);--> statement-breakpoint
CREATE INDEX `analytics_ya_tasks_path_idx` ON `analytics_ya_tasks` (`path`);--> statement-breakpoint
CREATE INDEX `analytics_ya_tasks_created_idx` ON `analytics_ya_tasks` (`created_at`);