CREATE TABLE `ai_credentials` (
	`id` int AUTO_INCREMENT NOT NULL,
	`user_id` int NOT NULL,
	`provider_id` varchar(32) NOT NULL,
	`model` varchar(80) NOT NULL,
	`secret` text,
	`key_version` int NOT NULL DEFAULT 1,
	`last4` varchar(4),
	`model_last_verified_at` timestamp,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `ai_credentials_id` PRIMARY KEY(`id`),
	CONSTRAINT `ai_credentials_user_uq` UNIQUE(`user_id`)
);
--> statement-breakpoint
ALTER TABLE `ai_credentials` ADD CONSTRAINT `ai_credentials_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;