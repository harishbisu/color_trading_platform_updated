import { COOKIE_NAME } from "@shared/const";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { publicProcedure, protectedProcedure, router } from "./_core/trpc";
import { z } from "zod";
import {
  getOrCreateWallet,
  getWallet,
  addTransaction,
  getTransactionHistory,
  getGameHistory,
  getUserBetHistory,
  getPlatformStats,
  getUserStats,
  getGameConfig,
  updateGameConfig,
  updateWalletBalance,
} from "./db";
import { validateBet, deductBetFromWallet } from "./gameLogic";
import { loginUser, registerUser } from "./authLogic";
import { gameManager } from "./gameManager";

export const appRouter = router({
  system: systemRouter,

  auth: router({
    me: publicProcedure.query(({ ctx }) => {
      // Returns user if authenticated, null otherwise
      console.log("Auth.me called, user:", ctx.user);
      if (!ctx.user) {
        return null;
      }
      return {
        id: ctx.user.id,
        name: ctx.user.name,
        email: ctx.user.email,
        role: ctx.user.role,
      };
    }),

    register: publicProcedure
      .input(
        z.object({
          name: z.string().min(2),
          email: z.string().email(),
          password: z.string().min(6),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const result = await registerUser(
          input.name,
          input.email,
          input.password,
          ctx.res,
          ctx.req
        );

        if (!result.success || !result.user) {
          throw new Error(result.error || "Registration failed");
        }

        return {
          success: true,
          user: {
            id: result.user.id,
            name: result.user.name,
            email: result.user.email,
            role: result.user.role,
          },
        };
      }),

    login: publicProcedure
      .input(
        z.object({
          email: z.string().email(),
          password: z.string().min(6),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const result = await loginUser(
          input.email,
          input.password,
          ctx.res,
          ctx.req
        );

        if (!result.success || !result.user) {
          throw new Error(result.error || "Login failed");
        }

        return {
          success: true,
          user: {
            id: result.user.id,
            name: result.user.name,
            email: result.user.email,
            role: result.user.role,
          },
        };
      }),

    logout: publicProcedure.mutation(async ({ ctx }) => {
      // Clear the session cookie
      ctx.res.clearCookie(COOKIE_NAME, getSessionCookieOptions(ctx.req));
      return { success: true };
    }),
  }),

  wallet: router({
    getWallet: protectedProcedure.query(async ({ ctx }) => {
      if (!ctx.user.id) {
        throw new Error("User ID missing in context");
      }
      const wallet = await getOrCreateWallet(ctx.user.id);
      return {
        id: wallet.id,
        userId: wallet.userId,
        balance: wallet.balance,
        totalDeposited: wallet.totalDeposited,
        totalWithdrawn: wallet.totalWithdrawn,
        createdAt: wallet.createdAt,
        updatedAt: wallet.updatedAt,
      };
    }),

    deposit: protectedProcedure
      .input(
        z.object({
          amount: z
            .string()
            .regex(/^\d+(\.\d{1,2})?$/, "Invalid amount format"),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const amount = Number(input.amount);
        if (amount <= 0) {
          throw new Error("Amount must be greater than 0");
        }
        if (!ctx.user.id) {
          throw new Error("User ID missing in context");
        }
        const wallet = await getOrCreateWallet(ctx.user.id);
        const newBalance = (Number(wallet.balance) + amount).toFixed(2);

        // Update wallet balance
        const updatedWallet = await updateWalletBalance(
          ctx.user.id,
          newBalance
        );

        // Add transaction record
        await addTransaction(
          ctx.user.id,
          "deposit",
          input.amount,
          wallet.balance.toString(),
          newBalance,
          "Deposit to wallet"
        );

        return {
          id: updatedWallet.id,
          userId: updatedWallet.userId,
          balance: updatedWallet.balance,
          totalDeposited: updatedWallet.totalDeposited,
          totalWithdrawn: updatedWallet.totalWithdrawn,
          createdAt: updatedWallet.createdAt,
          updatedAt: updatedWallet.updatedAt,
        };
      }),

    withdraw: protectedProcedure
      .input(
        z.object({
          amount: z
            .string()
            .regex(/^\d+(\.\d{1,2})?$/, "Invalid amount format"),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const amount = Number(input.amount);
        if (amount <= 0) {
          throw new Error("Amount must be greater than 0");
        }
        if (!ctx.user.id) {
          throw new Error("User ID missing in context");
        }

        const wallet = await getOrCreateWallet(ctx.user.id);

        if (Number(wallet.balance) < amount) {
          throw new Error("Insufficient balance");
        }

        const newBalance = (Number(wallet.balance) - amount).toFixed(2);

        // Update wallet balance
        const updatedWallet = await updateWalletBalance(
          ctx.user.id,
          newBalance
        );

        // Add transaction record
        await addTransaction(
          ctx.user.id,
          "withdrawal",
          input.amount,
          wallet.balance.toString(),
          newBalance,
          "Withdrawal from wallet"
        );

        return {
          id: updatedWallet.id,
          userId: updatedWallet.userId,
          balance: updatedWallet.balance,
          totalDeposited: updatedWallet.totalDeposited,
          totalWithdrawn: updatedWallet.totalWithdrawn,
          createdAt: updatedWallet.createdAt,
          updatedAt: updatedWallet.updatedAt,
        };
      }),

    getTransactionHistory: protectedProcedure
      .input(z.object({ limit: z.number().min(1).max(100).default(50) }))
      .query(async ({ ctx, input }) => {
        if (!ctx.user.id) {
          throw new Error("User ID missing in context");
        }
        const transactions = await getTransactionHistory(
          ctx.user.id,
          input.limit
        );
        return transactions.map(t => ({
          id: t.id,
          userId: t.userId,
          type: t.type,
          amount: t.amount,
          balanceBefore: t.balanceBefore,
          balanceAfter: t.balanceAfter,
          description: t.description,
          relatedGameId: t.relatedGameId,
          relatedBetId: t.relatedBetId,
          createdAt: t.createdAt,
        }));
      }),
  }),

  game: router({
    getCurrentGame: publicProcedure.query(async () => {
      return gameManager.getCurrentGameState();
    }),

    getGameHistory: publicProcedure
      .input(z.object({ limit: z.number().min(1).max(100).default(50) }))
      .query(async ({ input }) => {
        const games = await getGameHistory(input.limit);
        return games.map(g => ({
          id: g.id,
          status: g.status,
          winningColor: g.winningColor,
          payoutMultiplier: g.payoutMultiplier,
          totalBetAmount: g.totalBetAmount,
          totalWinnings: g.totalWinnings,
          houseEdgeAmount: g.houseEdgeAmount,
          bettingStartTime: g.bettingStartTime,
          bettingEndTime: g.bettingEndTime,
          resultTime: g.resultTime,
          createdAt: g.createdAt,
        }));
      }),

    placeBet: protectedProcedure
      .input(
        z.object({
          selectedColor: z.enum(["red", "green", "violet"]),
          betAmount: z
            .string()
            .regex(/^\d+(\.\d{1,2})?$/, "Invalid bet amount format"),
        })
      )
      .mutation(async ({ ctx, input }) => {
        if (!ctx.user.id) {
          throw new Error("User not authenticated");
        }
        const wallet = await getOrCreateWallet(ctx.user.id);

        const validation = await validateBet(
          input.betAmount,
          wallet.balance.toString()
        );
        if (!validation.valid) {
          throw new Error(validation.error);
        }
        if (!ctx.user.id) {
          throw new Error("User ID missing in context");
        }

        const deductResult = await deductBetFromWallet(
          ctx.user.id,
          input.betAmount
        );
        if (!deductResult.success) {
          throw new Error(deductResult.error);
        }

        const betResult = await gameManager.placeBetForUser(
          ctx.user.id,
          input.selectedColor,
          input.betAmount
        );

        if (!betResult.success) {
          // Refund the bet if placing bet failed
          await updateWalletBalance(
            ctx.user.id,
            (Number(deductResult.newBalance) + Number(input.betAmount)).toFixed(
              2
            )
          );
          throw new Error(betResult.error);
        }

        return {
          success: true,
          betId: betResult.betId,
          gameRoundId: "",
          newBalance: deductResult.newBalance,
          message: "Bet placed successfully",
        };
      }),

    getUserBetHistory: protectedProcedure
      .input(z.object({ limit: z.number().min(1).max(100).default(50) }))
      .query(async ({ ctx, input }) => {
        if (!ctx.user.id) {
          throw new Error("User ID missing in context");
        }
        const bets = await getUserBetHistory(ctx.user.id, input.limit);
        return bets.map(b => ({
          id: b.id,
          gameRoundId: b.gameRoundId,
          userId: b.userId,
          selectedColor: b.selectedColor,
          betAmount: b.betAmount,
          winnings: b.winnings,
          status: b.status,
          createdAt: b.createdAt,
          updatedAt: b.updatedAt,
        }));
      }),

    getUserStats: protectedProcedure.query(async ({ ctx }) => {
      if (!ctx.user.id) {
        throw new Error("User ID missing in context");
      }
      return await getUserStats(ctx.user.id);
    }),
  }),

  admin: router({
    getPlatformStats: protectedProcedure.query(async ({ ctx }) => {
      if (ctx.user.role !== "admin") {
        throw new Error("Unauthorized: Admin access required");
      }
      return await getPlatformStats();
    }),

    getGameConfig: protectedProcedure.query(async ({ ctx }) => {
      if (ctx.user.role !== "admin") {
        throw new Error("Unauthorized: Admin access required");
      }
      return await getGameConfig();
    }),

    updateGameConfig: protectedProcedure
      .input(
        z.object({
          minBetAmount: z
            .string()
            .regex(/^\d+(\.\d{1,2})?$/)
            .optional(),
          maxBetAmount: z
            .string()
            .regex(/^\d+(\.\d{1,2})?$/)
            .optional(),
          bettingDurationSeconds: z.number().min(10).max(300).optional(),
          houseEdgePercentage: z
            .string()
            .regex(/^\d+(\.\d{1,2})?$/)
            .optional(),
          basePayoutMultiplier: z
            .string()
            .regex(/^\d+(\.\d{1,2})?$/)
            .optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        if (ctx.user.role !== "admin") {
          throw new Error("Unauthorized: Admin access required");
        }

        // Validate percentages
        if (
          input.houseEdgePercentage &&
          (Number(input.houseEdgePercentage) <= 0 ||
            Number(input.houseEdgePercentage) >= 100)
        ) {
          throw new Error("House edge percentage must be between 0 and 100");
        }

        if (
          input.basePayoutMultiplier &&
          Number(input.basePayoutMultiplier) <= 1
        ) {
          throw new Error("Base payout multiplier must be greater than 1");
        }

        if (
          input.minBetAmount &&
          input.maxBetAmount &&
          Number(input.minBetAmount) > Number(input.maxBetAmount)
        ) {
          throw new Error("Minimum bet cannot be greater than maximum bet");
        }

        return await updateGameConfig(
          input.minBetAmount,
          input.maxBetAmount,
          input.bettingDurationSeconds,
          input.houseEdgePercentage,
          input.basePayoutMultiplier
        );
      }),
  }),
});

export type AppRouter = typeof appRouter;
