CREATE TABLE `subcontract_agreements` (
	`id` serial AUTO_INCREMENT NOT NULL,
	`subcontractor_id` bigint unsigned NOT NULL,
	`object_id` bigint unsigned NOT NULL,
	`number` varchar(100),
	`agreement_date` datetime,
	`subject` text,
	`amount` decimal(12,2) NOT NULL DEFAULT '0.00',
	`status` varchar(20) NOT NULL DEFAULT 'draft',
	`comment` text,
	`created_by` bigint unsigned,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `subcontract_agreements_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `subcontractors` (
	`id` serial AUTO_INCREMENT NOT NULL,
	`name` varchar(255) NOT NULL,
	`phone` varchar(255),
	`email` varchar(255),
	`comment` text,
	`balance` decimal(10,2) NOT NULL DEFAULT '0.00',
	`user_id` bigint unsigned,
	`daily_rate` decimal(10,2) NOT NULL DEFAULT '0.00',
	`is_active` boolean NOT NULL DEFAULT true,
	`legal_form` varchar(20),
	`full_name` varchar(1000),
	`inn` varchar(12),
	`kpp` varchar(9),
	`ogrn` varchar(15),
	`legal_address` text,
	`signatory_post` varchar(255),
	`signatory_name` varchar(255),
	`bank_name` varchar(255),
	`bank_bik` varchar(9),
	`bank_account` varchar(20),
	`bank_corr_account` varchar(20),
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `subcontractors_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `subcontract_agreements` ADD CONSTRAINT `subcontract_agreements_subcontractor_id_subcontractors_id_fk` FOREIGN KEY (`subcontractor_id`) REFERENCES `subcontractors`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `subcontract_agreements` ADD CONSTRAINT `subcontract_agreements_object_id_objects_id_fk` FOREIGN KEY (`object_id`) REFERENCES `objects`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `subcontract_agreements` ADD CONSTRAINT `subcontract_agreements_created_by_users_id_fk` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `subcontractors` ADD CONSTRAINT `subcontractors_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `subcontract_agreements_subcontractor_idx` ON `subcontract_agreements` (`subcontractor_id`);--> statement-breakpoint
CREATE INDEX `subcontract_agreements_object_idx` ON `subcontract_agreements` (`object_id`);--> statement-breakpoint
CREATE INDEX `subcontract_agreements_status_idx` ON `subcontract_agreements` (`status`);--> statement-breakpoint
CREATE INDEX `subcontractors_inn_idx` ON `subcontractors` (`inn`);--> statement-breakpoint
CREATE INDEX `subcontractors_active_idx` ON `subcontractors` (`is_active`);