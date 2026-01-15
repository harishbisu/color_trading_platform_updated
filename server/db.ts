import { and, desc, eq, gt, lt, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import {
  InsertUser,
  users,
  wallets,
  transactions,
  gameRounds,
  bets,
  gameConfig,
  Wallet,
  Transaction,
  GameRound,
  Bet,
  GameConfig,
} from "../drizzle/schema";
import { ENV } from "./_core/env";

let _db: ReturnType<typeof drizzle> | null = null;

// Lazily create the drizzle instance so local tooling can run without a DB.
export async function getDb() {
  if (!_db && process.env.DATABASE_URL) {
    try {
      _db = drizzle(process.env.DATABASE_URL);
    } catch (error) {
      console.warn("[Database] Failed to connect:", error);
      _db = null;
    }
  }
  return _db;
}

export async function upsertUser(user: InsertUser): Promise<void> {
  if (!user.openId) {
    throw new Error("User openId is required for upsert");
  }

  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot upsert user: database not available");
    return;
  }

  try {
    const values: InsertUser = {
      openId: user.openId,
    };
    const updateSet: Record<string, unknown> = {};

    const textFields = ["name", "email", "loginMethod"] as const;
    type TextField = (typeof textFields)[number];

    const assignNullable = (field: TextField) => {
      const value = user[field];
      if (value === undefined) return;
      const normalized = value ?? null;
      values[field] = normalized;
      updateSet[field] = normalized;
    };

    textFields.forEach(assignNullable);

    if (user.lastSignedIn !== undefined) {
      values.lastSignedIn = user.lastSignedIn;
      updateSet.lastSignedIn = user.lastSignedIn;
    }
    if (user.role !== undefined) {
      values.role = user.role;
      updateSet.role = user.role;
    } else if (user.openId === ENV.ownerOpenId) {
      values.role = "admin";
      updateSet.role = "admin";
    }

    if (!values.lastSignedIn) {
      values.lastSignedIn = new Date();
    }

    if (Object.keys(updateSet).length === 0) {
      updateSet.lastSignedIn = new Date();
    }

    await db.insert(users).values(values).onDuplicateKeyUpdate({
      set: updateSet,
    });
  } catch (error) {
    console.error("[Database] Failed to upsert user:", error);
    throw error;
  }
}

export async function updateUserLastSignedIn(openId: string) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  return await db
    .update(users)
    .set({ lastSignedIn: new Date() })
    .where(eq(users.openId, openId));
}

// Add this function to your db.ts if it doesn't exist:
// export async function updateWalletBalance(
//   userId: number,
//   newBalance: string
// ): Promise<Wallet> {
//   const db = await getDb();
//   if (!db) throw new Error("Database not available");

//   await db
//     .update(wallets)
//     .set({
//       balance: newBalance,
//       updatedAt: new Date()
//     })
//     .where(eq(wallets.userId, userId));

//   const updated = await db
//     .select()
//     .from(wallets)
//     .where(eq(wallets.userId, userId))
//     .limit(1);
//   return updated[0]!;
// }

export async function getUserByOpenId(openId: string) {
  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot get user: database not available");
    return undefined;
  }

  const result = await db
    .select()
    .from(users)
    .where(eq(users.openId, openId))
    .limit(1);

  return result.length > 0 ? result[0] : null;
}

// ============= WALLET OPERATIONS =============

export async function getOrCreateWallet(userId: number): Promise<Wallet> {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const existing = await db
    .select()
    .from(wallets)
    .where(eq(wallets.userId, userId))
    .limit(1);
  if (existing.length > 0) {
    return existing[0];
  }

  await db.insert(wallets).values({
    userId,
    balance: "0",
    totalDeposited: "0",
    totalWithdrawn: "0",
  });

  const created = await db
    .select()
    .from(wallets)
    .where(eq(wallets.userId, userId))
    .limit(1);
  return created[0]!;
}

export async function getWallet(userId: number): Promise<Wallet | undefined> {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const result = await db
    .select()
    .from(wallets)
    .where(eq(wallets.userId, userId))
    .limit(1);
  return result.length > 0 ? result[0] : undefined;
}

export async function updateWalletBalance(
  userId: number,
  newBalance: string
): Promise<Wallet> {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  await db
    .update(wallets)
    .set({ balance: newBalance })
    .where(eq(wallets.userId, userId));

  const updated = await db
    .select()
    .from(wallets)
    .where(eq(wallets.userId, userId))
    .limit(1);
  return updated[0]!;
}

export async function addTransaction(
  userId: number,
  type: "deposit" | "withdrawal" | "bet" | "winnings" | "commission",
  amount: string,
  balanceBefore: string,
  balanceAfter: string,
  description?: string,
  relatedGameId?: number,
  relatedBetId?: number
): Promise<Transaction> {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  await db.insert(transactions).values({
    userId,
    type,
    amount,
    balanceBefore,
    balanceAfter,
    description,
    relatedGameId,
    relatedBetId,
  });

  const result = await db
    .select()
    .from(transactions)
    .orderBy(desc(transactions.id))
    .limit(1);
  return result[0]!;
}

export async function getTransactionHistory(
  userId: number,
  limit: number = 50
): Promise<Transaction[]> {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  return await db
    .select()
    .from(transactions)
    .where(eq(transactions.userId, userId))
    .orderBy(desc(transactions.createdAt))
    .limit(limit);
}

// ============= GAME ROUND OPERATIONS =============

export async function createGameRound(): Promise<GameRound> {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const config = await getGameConfig();
  const now = new Date();
  const bettingEndTime = new Date(
    now.getTime() + config.bettingDurationSeconds * 1000
  );

  await db.insert(gameRounds).values({
    status: "pending",
    bettingStartTime: now,
    bettingEndTime,
    totalBetAmount: "0",
    totalWinnings: "0",
    houseEdgeAmount: "0",
  });

  const result = await db
    .select()
    .from(gameRounds)
    .orderBy(desc(gameRounds.id))
    .limit(1);
  return result[0]!;
}

export async function getGameRound(id: number): Promise<GameRound | undefined> {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const result = await db
    .select()
    .from(gameRounds)
    .where(eq(gameRounds.id, id))
    .limit(1);
  return result.length > 0 ? result[0] : undefined;
}

export async function getLatestGameRound(): Promise<GameRound | undefined> {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const result = await db
    .select()
    .from(gameRounds)
    .orderBy(desc(gameRounds.id))
    .limit(1);
  return result.length > 0 ? result[0] : undefined;
}

export async function updateGameRoundStatus(
  gameId: number,
  status: "pending" | "betting" | "closed" | "finalized"
): Promise<GameRound> {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  await db.update(gameRounds).set({ status }).where(eq(gameRounds.id, gameId));

  const updated = await db
    .select()
    .from(gameRounds)
    .where(eq(gameRounds.id, gameId))
    .limit(1);
  return updated[0]!;
}

export async function finalizeGameRound(
  gameId: number,
  winningColor: "red" | "green" | "violet",
  payoutMultiplier: string,
  totalWinnings: string,
  houseEdgeAmount: string
): Promise<GameRound> {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  await db
    .update(gameRounds)
    .set({
      status: "finalized",
      winningColor,
      payoutMultiplier,
      totalWinnings,
      houseEdgeAmount,
      resultTime: new Date(),
    })
    .where(eq(gameRounds.id, gameId));

  const updated = await db
    .select()
    .from(gameRounds)
    .where(eq(gameRounds.id, gameId))
    .limit(1);
  return updated[0]!;
}

export async function getGameHistory(limit: number = 50): Promise<GameRound[]> {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  return await db
    .select()
    .from(gameRounds)
    .where(eq(gameRounds.status, "finalized"))
    .orderBy(desc(gameRounds.resultTime))
    .limit(limit);
}

// ============= BET OPERATIONS =============

export async function placeBet(
  gameRoundId: number,
  userId: number,
  selectedColor: "red" | "green" | "violet",
  betAmount: string
): Promise<Bet> {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  await db.insert(bets).values({
    gameRoundId,
    userId,
    selectedColor,
    betAmount,
    status: "pending",
  });

  const result = await db.select().from(bets).orderBy(desc(bets.id)).limit(1);
  return result[0]!;
}

export async function getBetsForRound(gameRoundId: number): Promise<Bet[]> {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  return await db.select().from(bets).where(eq(bets.gameRoundId, gameRoundId));
}

export async function getUserBetsForRound(
  gameRoundId: number,
  userId: number
): Promise<Bet[]> {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  return await db
    .select()
    .from(bets)
    .where(and(eq(bets.gameRoundId, gameRoundId), eq(bets.userId, userId)));
}

export async function updateBetStatus(
  betId: number,
  status: "pending" | "won" | "lost",
  winnings?: string
): Promise<Bet> {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const updateData: any = { status };
  if (winnings !== undefined) {
    updateData.winnings = winnings;
  }

  await db.update(bets).set(updateData).where(eq(bets.id, betId));

  const updated = await db
    .select()
    .from(bets)
    .where(eq(bets.id, betId))
    .limit(1);
  return updated[0]!;
}

export async function getUserBetHistory(
  userId: number,
  limit: number = 50
): Promise<Bet[]> {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  return await db
    .select()
    .from(bets)
    .where(eq(bets.userId, userId))
    .orderBy(desc(bets.createdAt))
    .limit(limit);
}

// ============= GAME CONFIG OPERATIONS =============

export async function getGameConfig(): Promise<GameConfig> {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const result = await db.select().from(gameConfig).limit(1);
  if (result.length > 0) {
    return result[0];
  }

  // Create default config if not exists
  await db.insert(gameConfig).values({
    minBetAmount: "1",
    maxBetAmount: "10000",
    bettingDurationSeconds: 30,
    houseEdgePercentage: "5",
    basePayoutMultiplier: "2.7",
  });

  const created = await db.select().from(gameConfig).limit(1);
  return created[0]!;
}

export async function updateGameConfig(
  minBetAmount?: string,
  maxBetAmount?: string,
  bettingDurationSeconds?: number,
  houseEdgePercentage?: string,
  basePayoutMultiplier?: string
): Promise<GameConfig> {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const updateData: any = {};
  if (minBetAmount !== undefined) updateData.minBetAmount = minBetAmount;
  if (maxBetAmount !== undefined) updateData.maxBetAmount = maxBetAmount;
  if (bettingDurationSeconds !== undefined)
    updateData.bettingDurationSeconds = bettingDurationSeconds;
  if (houseEdgePercentage !== undefined)
    updateData.houseEdgePercentage = houseEdgePercentage;
  if (basePayoutMultiplier !== undefined)
    updateData.basePayoutMultiplier = basePayoutMultiplier;

  await db.update(gameConfig).set(updateData).where(eq(gameConfig.id, 1));

  const updated = await db.select().from(gameConfig).limit(1);
  return updated[0]!;
}

// ============= STATISTICS OPERATIONS =============

export async function getPlatformStats() {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const totalUsers = await db.select({ count: sql`COUNT(*)` }).from(users);
  const totalBets = await db.select({ count: sql`COUNT(*)` }).from(bets);
  const totalHouseEdge = await db
    .select({ total: sql`SUM(houseEdgeAmount)` })
    .from(gameRounds);
  const totalGameRounds = await db
    .select({ count: sql`COUNT(*)` })
    .from(gameRounds)
    .where(eq(gameRounds.status, "finalized"));

  return {
    totalUsers: Number(totalUsers[0]?.count || 0),
    totalBets: Number(totalBets[0]?.count || 0),
    totalHouseEdge: totalHouseEdge[0]?.total || "0",
    totalGameRounds: Number(totalGameRounds[0]?.count || 0),
  };
}

export async function getUserStats(userId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const userBets = await db
    .select({ count: sql`COUNT(*)`, total: sql`SUM(betAmount)` })
    .from(bets)
    .where(eq(bets.userId, userId));
  const userWins = await db
    .select({ count: sql`COUNT(*)`, total: sql`SUM(winnings)` })
    .from(bets)
    .where(and(eq(bets.userId, userId), eq(bets.status, "won")));

  return {
    totalBets: Number(userBets[0]?.count || 0),
    totalBetAmount: userBets[0]?.total || "0",
    totalWins: Number(userWins[0]?.count || 0),
    totalWinnings: userWins[0]?.total || "0",
  };
}
