CREATE TABLE `bets` (
	`id` int AUTO_INCREMENT NOT NULL,
	`gameRoundId` int NOT NULL,
	`userId` int NOT NULL,
	`selectedColor` enum('red','green','violet') NOT NULL,
	`betAmount` decimal(15,2) NOT NULL,
	`status` enum('pending','won','lost') NOT NULL DEFAULT 'pending',
	`winnings` decimal(15,2) DEFAULT '0',
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `bets_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `gameConfig` (
	`id` int AUTO_INCREMENT NOT NULL,
	`minBetAmount` decimal(10,2) NOT NULL DEFAULT '1',
	`maxBetAmount` decimal(10,2) NOT NULL DEFAULT '10000',
	`bettingDurationSeconds` int NOT NULL DEFAULT 30,
	`houseEdgePercentage` decimal(5,2) NOT NULL DEFAULT '5',
	`basePayoutMultiplier` decimal(5,2) NOT NULL DEFAULT '2.7',
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `gameConfig_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `gameRounds` (
	`id` int AUTO_INCREMENT NOT NULL,
	`status` enum('pending','betting','closed','finalized') NOT NULL DEFAULT 'pending',
	`winningColor` enum('red','green','violet'),
	`payoutMultiplier` decimal(5,2),
	`totalBetAmount` decimal(15,2) NOT NULL DEFAULT '0',
	`totalWinnings` decimal(15,2) NOT NULL DEFAULT '0',
	`houseEdgeAmount` decimal(15,2) NOT NULL DEFAULT '0',
	`bettingStartTime` timestamp NOT NULL,
	`bettingEndTime` timestamp NOT NULL,
	`resultTime` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `gameRounds_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `transactions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`type` enum('deposit','withdrawal','bet','winnings','commission') NOT NULL,
	`amount` decimal(15,2) NOT NULL,
	`balanceBefore` decimal(15,2) NOT NULL,
	`balanceAfter` decimal(15,2) NOT NULL,
	`description` text,
	`relatedGameId` int,
	`relatedBetId` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `transactions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `wallets` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`balance` decimal(15,2) NOT NULL DEFAULT '0',
	`totalDeposited` decimal(15,2) NOT NULL DEFAULT '0',
	`totalWithdrawn` decimal(15,2) NOT NULL DEFAULT '0',
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `wallets_id` PRIMARY KEY(`id`),
	CONSTRAINT `wallets_userId_unique` UNIQUE(`userId`)
);
