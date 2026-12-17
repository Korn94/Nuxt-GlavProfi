CREATE TABLE `invoice_items` (
	`id` serial AUTO_INCREMENT NOT NULL,
	`invoice_id` bigint unsigned NOT NULL,
	`order` int NOT NULL DEFAULT 0,
	`name` varchar(1000) NOT NULL,
	`unit` varchar(50),
	`quantity` decimal(12,3) NOT NULL DEFAULT '1.000',
	`unit_price` decimal(12,2) NOT NULL DEFAULT '0.00',
	`amount` decimal(12,2) NOT NULL DEFAULT '0.00',
	CONSTRAINT `invoice_items_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `invoices` (
	`id` serial AUTO_INCREMENT NOT NULL,
	`number` varchar(50) NOT NULL,
	`invoice_date` datetime NOT NULL,
	`status` varchar(20) NOT NULL DEFAULT 'draft',
	`status_date` datetime,
	`paid_at` datetime,
	`seller_key` varchar(20) NOT NULL,
	`seller_name` varchar(500) NOT NULL,
	`seller_full_name` varchar(1000),
	`seller_inn` varchar(12),
	`seller_kpp` varchar(9),
	`seller_ogrn` varchar(15),
	`seller_ogrn_label` varchar(20),
	`seller_address` text,
	`seller_signature_post` varchar(255),
	`seller_signatory` varchar(255),
	`bank_key` varchar(30),
	`bank_name` varchar(255),
	`bank_bik` varchar(9),
	`bank_account` varchar(20),
	`bank_corr_account` varchar(20),
	`buyer_name` varchar(500) NOT NULL,
	`buyer_full_name` varchar(1000),
	`buyer_inn` varchar(12),
	`buyer_kpp` varchar(9),
	`buyer_ogrn` varchar(15),
	`buyer_type` varchar(20),
	`buyer_address` text,
	`buyer_status` varchar(30),
	`subtotal` decimal(12,2) NOT NULL DEFAULT '0.00',
	`vat_enabled` boolean NOT NULL DEFAULT false,
	`vat_rate` decimal(5,2) NOT NULL DEFAULT '20.00',
	`vat_amount` decimal(12,2) NOT NULL DEFAULT '0.00',
	`total` decimal(12,2) NOT NULL DEFAULT '0.00',
	`purpose_kind` varchar(20) NOT NULL DEFAULT 'other',
	`payment_purpose` text,
	`contract_number` varchar(100),
	`contract_date` datetime,
	`comment` text,
	`object_id` bigint unsigned,
	`sync_with_object` boolean NOT NULL DEFAULT false,
	`created_by` int,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `invoices_id` PRIMARY KEY(`id`),
	CONSTRAINT `invoices_number_unique` UNIQUE(`number`)
);
--> statement-breakpoint
ALTER TABLE `object_invoices` ADD `invoice_id` bigint unsigned;--> statement-breakpoint
ALTER TABLE `invoice_items` ADD CONSTRAINT `invoice_items_invoice_id_invoices_id_fk` FOREIGN KEY (`invoice_id`) REFERENCES `invoices`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `invoices` ADD CONSTRAINT `invoices_object_id_objects_id_fk` FOREIGN KEY (`object_id`) REFERENCES `objects`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `invoice_items_invoice_idx` ON `invoice_items` (`invoice_id`);--> statement-breakpoint
CREATE INDEX `invoices_status_idx` ON `invoices` (`status`);--> statement-breakpoint
CREATE INDEX `invoices_date_idx` ON `invoices` (`invoice_date`);--> statement-breakpoint
CREATE INDEX `invoices_object_idx` ON `invoices` (`object_id`);--> statement-breakpoint
ALTER TABLE `object_invoices` ADD CONSTRAINT `object_invoices_invoice_id_invoices_id_fk` FOREIGN KEY (`invoice_id`) REFERENCES `invoices`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `object_invoices_invoice_idx` ON `object_invoices` (`invoice_id`);