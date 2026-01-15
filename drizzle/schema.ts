import { decimal, int, mysqlEnum, mysqlTable, text, timestamp, varchar } from "drizzle-orm/mysql-core";
import { relations } from "drizzle-orm";

/**
 * Core user table backing auth flow.
 * Extend this file with additional tables as your product grows.
 * Columns use camelCase to match both database fields and generated types.
 */
export const users = mysqlTable("users", {
  /**
   * Surrogate primary key. Auto-incremented numeric value managed by the database.
   * Use this for relations between tables.
   */
  id: int("id").autoincrement().primaryKey(),
  /** Manus OAuth identifier (openId) returned from the OAuth callback. Unique per user. */
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  password: varchar("password", { length: 255 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

// Wallet table for tracking user balances
export const wallets = mysqlTable("wallets", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull().unique(),
  balance: decimal("balance", { precision: 15, scale: 2 }).default("0").notNull(),
  totalDeposited: decimal("totalDeposited", { precision: 15, scale: 2 }).default("0").notNull(),
  totalWithdrawn: decimal("totalWithdrawn", { precision: 15, scale: 2 }).default("0").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type Wallet = typeof wallets.$inferSelect;
export type InsertWallet = typeof wallets.$inferInsert;

// Transaction history table
export const transactions = mysqlTable("transactions", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  type: mysqlEnum("type", ["deposit", "withdrawal", "bet", "winnings", "commission"]).notNull(),
  amount: decimal("amount", { precision: 15, scale: 2 }).notNull(),
  balanceBefore: decimal("balanceBefore", { precision: 15, scale: 2 }).notNull(),
  balanceAfter: decimal("balanceAfter", { precision: 15, scale: 2 }).notNull(),
  description: text("description"),
  relatedGameId: int("relatedGameId"),
  relatedBetId: int("relatedBetId"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type Transaction = typeof transactions.$inferSelect;
export type InsertTransaction = typeof transactions.$inferInsert;

// Game rounds table
export const gameRounds = mysqlTable("gameRounds", {
  id: int("id").autoincrement().primaryKey(),
  status: mysqlEnum("status", ["pending", "betting", "closed", "finalized"]).default("pending").notNull(),
  winningColor: mysqlEnum("winningColor", ["red", "green", "violet"]),
  payoutMultiplier: decimal("payoutMultiplier", { precision: 5, scale: 2 }),
  totalBetAmount: decimal("totalBetAmount", { precision: 15, scale: 2 }).default("0").notNull(),
  totalWinnings: decimal("totalWinnings", { precision: 15, scale: 2 }).default("0").notNull(),
  houseEdgeAmount: decimal("houseEdgeAmount", { precision: 15, scale: 2 }).default("0").notNull(),
  bettingStartTime: timestamp("bettingStartTime").notNull(),
  bettingEndTime: timestamp("bettingEndTime").notNull(),
  resultTime: timestamp("resultTime"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type GameRound = typeof gameRounds.$inferSelect;
export type InsertGameRound = typeof gameRounds.$inferInsert;

// Bets table
export const bets = mysqlTable("bets", {
  id: int("id").autoincrement().primaryKey(),
  gameRoundId: int("gameRoundId").notNull(),
  userId: int("userId").notNull(),
  selectedColor: mysqlEnum("selectedColor", ["red", "green", "violet"]).notNull(),
  betAmount: decimal("betAmount", { precision: 15, scale: 2 }).notNull(),
  status: mysqlEnum("status", ["pending", "won", "lost"]).default("pending").notNull(),
  winnings: decimal("winnings", { precision: 15, scale: 2 }).default("0"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type Bet = typeof bets.$inferSelect;
export type InsertBet = typeof bets.$inferInsert;

// Game configuration table
export const gameConfig = mysqlTable("gameConfig", {
  id: int("id").autoincrement().primaryKey(),
  minBetAmount: decimal("minBetAmount", { precision: 10, scale: 2 }).default("1").notNull(),
  maxBetAmount: decimal("maxBetAmount", { precision: 10, scale: 2 }).default("10000").notNull(),
  bettingDurationSeconds: int("bettingDurationSeconds").default(30).notNull(),
  houseEdgePercentage: decimal("houseEdgePercentage", { precision: 5, scale: 2 }).default("5").notNull(),
  basePayoutMultiplier: decimal("basePayoutMultiplier", { precision: 5, scale: 2 }).default("2.7").notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type GameConfig = typeof gameConfig.$inferSelect;
export type InsertGameConfig = typeof gameConfig.$inferInsert;