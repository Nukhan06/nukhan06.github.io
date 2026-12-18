CREATE TABLE `purchases` (
	`id` serial AUTO_INCREMENT NOT NULL,
	`userId` bigint unsigned NOT NULL,
	`itemId` varchar(60) NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `purchases_id` PRIMARY KEY(`id`),
	CONSTRAINT `purchases_user_item_unique` UNIQUE(`userId`,`itemId`)
);
--> statement-breakpoint
CREATE TABLE `roomMembers` (
	`id` serial AUTO_INCREMENT NOT NULL,
	`roomId` bigint unsigned NOT NULL,
	`userId` bigint unsigned NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `roomMembers_id` PRIMARY KEY(`id`),
	CONSTRAINT `roomMembers_member_unique` UNIQUE(`roomId`,`userId`)
);
--> statement-breakpoint
CREATE TABLE `roomSubmissions` (
	`id` serial AUTO_INCREMENT NOT NULL,
	`roomTaskId` bigint unsigned NOT NULL,
	`userId` bigint unsigned NOT NULL,
	`code` text NOT NULL,
	`passed` boolean NOT NULL DEFAULT false,
	`feedback` text,
	`issueCount` int NOT NULL DEFAULT 0,
	`pointsAwarded` int NOT NULL DEFAULT 0,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `roomSubmissions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `roomTasks` (
	`id` serial AUTO_INCREMENT NOT NULL,
	`roomId` bigint unsigned NOT NULL,
	`title` varchar(255) NOT NULL,
	`description` text NOT NULL,
	`starterCode` text,
	`points` int NOT NULL DEFAULT 10,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `roomTasks_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `rooms` (
	`id` serial AUTO_INCREMENT NOT NULL,
	`code` varchar(16) NOT NULL,
	`name` varchar(255) NOT NULL,
	`description` text,
	`teacherId` bigint unsigned NOT NULL,
	`archived` boolean NOT NULL DEFAULT false,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `rooms_id` PRIMARY KEY(`id`),
	CONSTRAINT `rooms_code_unique` UNIQUE(`code`)
);
--> statement-breakpoint
CREATE TABLE `staffMessages` (
	`id` serial AUTO_INCREMENT NOT NULL,
	`senderId` bigint unsigned NOT NULL,
	`recipientId` bigint unsigned NOT NULL,
	`body` text NOT NULL,
	`read` boolean NOT NULL DEFAULT false,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `staffMessages_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `submissions` (
	`id` serial AUTO_INCREMENT NOT NULL,
	`userId` bigint unsigned NOT NULL,
	`taskId` int NOT NULL,
	`code` text NOT NULL,
	`passed` boolean NOT NULL,
	`pointsAwarded` int NOT NULL DEFAULT 0,
	`issueCount` int NOT NULL DEFAULT 0,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `submissions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `supportMessages` (
	`id` serial AUTO_INCREMENT NOT NULL,
	`userId` bigint unsigned NOT NULL,
	`body` text NOT NULL,
	`fromSupport` boolean NOT NULL DEFAULT false,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `supportMessages_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` serial AUTO_INCREMENT NOT NULL,
	`unionId` varchar(255) NOT NULL,
	`name` varchar(255),
	`email` varchar(320),
	`avatar` text,
	`passwordHash` varchar(255),
	`role` enum('user','admin') NOT NULL DEFAULT 'user',
	`platformRole` enum('student','teacher','manager') NOT NULL DEFAULT 'student',
	`age` int,
	`grade` varchar(60),
	`school` varchar(255),
	`points` int NOT NULL DEFAULT 0,
	`character` varchar(60) NOT NULL DEFAULT 'basic',
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()),
	`lastSignInAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `users_id` PRIMARY KEY(`id`),
	CONSTRAINT `users_unionId_unique` UNIQUE(`unionId`),
	CONSTRAINT `users_email_unique` UNIQUE(`email`)
);
