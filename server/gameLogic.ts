import Decimal from "decimal.js";
import { getGameConfig, updateBetStatus, addTransaction, updateWalletBalance, getWallet, getBetsForRound, getGameRound } from "./db";

type Color = "red" | "green" | "violet";

Decimal.set({ precision: 20, rounding: Decimal.ROUND_HALF_UP });

export async function calculatePayoutMultiplier(
  gameRoundId: number,
  winningColor: Color
) {
  const config = await getGameConfig();
  const bets = await getBetsForRound(gameRoundId);

  let totalBetAmount = new Decimal(0);
  let winningBetAmount = new Decimal(0);

  for (const bet of bets) {
    const amount = new Decimal(bet.betAmount.toString());
    totalBetAmount = totalBetAmount.plus(amount);

    if (bet.selectedColor === winningColor) {
      winningBetAmount = winningBetAmount.plus(amount);
    }
  }

  if (winningBetAmount.isZero()) {
    return {
      multiplier: config.basePayoutMultiplier.toString(),
      totalBetAmount: totalBetAmount.toString(),
      winningBetAmount: winningBetAmount.toString(),
    };
  }

  const baseMultiplier = totalBetAmount.dividedBy(winningBetAmount);
  const houseEdgePercent = new Decimal(config.houseEdgePercentage.toString()).dividedBy(100);
  const finalMultiplier = baseMultiplier.times(new Decimal(1).minus(houseEdgePercent));
  const cappedMultiplier = Decimal.min(finalMultiplier, new Decimal(config.basePayoutMultiplier.toString()));

  return {
    multiplier: cappedMultiplier.toFixed(2),
    totalBetAmount: totalBetAmount.toFixed(2),
    winningBetAmount: winningBetAmount.toFixed(2),
  };
}

export async function processGameResults(
  gameRoundId: number,
  winningColor: Color
) {
  const config = await getGameConfig();
  const bets = await getBetsForRound(gameRoundId);
  const gameRound = await getGameRound(gameRoundId);

  if (!gameRound) {
    throw new Error(`Game round ${gameRoundId} not found`);
  }

  const { multiplier } = await calculatePayoutMultiplier(gameRoundId, winningColor);

  let totalWinnings = new Decimal(0);
  let totalHouseEdge = new Decimal(0);
  let processedBets = 0;

  for (const bet of bets) {
    const betAmount = new Decimal(bet.betAmount.toString());

    if (bet.selectedColor === winningColor) {
      const grossWinnings = betAmount.times(new Decimal(multiplier));
      const houseEdge = betAmount.times(new Decimal(config.houseEdgePercentage.toString()).dividedBy(100));
      const netWinnings = grossWinnings.minus(houseEdge);

      totalWinnings = totalWinnings.plus(netWinnings);
      totalHouseEdge = totalHouseEdge.plus(houseEdge);

      const wallet = await getWallet(bet.userId);
      if (wallet) {
        const newBalance = new Decimal(wallet.balance.toString()).plus(netWinnings);
        await updateWalletBalance(bet.userId, newBalance.toFixed(2));

        await addTransaction(
          bet.userId,
          "winnings",
          netWinnings.toFixed(2),
          wallet.balance.toString(),
          newBalance.toFixed(2),
          `Won bet on ${winningColor}`,
          gameRoundId,
          bet.id
        );
      }

      await updateBetStatus(bet.id, "won", netWinnings.toFixed(2));
    } else {
      await updateBetStatus(bet.id, "lost", "0");
      totalHouseEdge = totalHouseEdge.plus(betAmount);
    }

    processedBets++;
  }

  return {
    totalWinnings: totalWinnings.toFixed(2),
    houseEdgeAmount: totalHouseEdge.toFixed(2),
    processedBets,
  };
}

export async function validateBet(
  betAmount: string,
  userBalance: string
) {
  const config = await getGameConfig();
  const amount = new Decimal(betAmount);
  const balance = new Decimal(userBalance);
  const minBet = new Decimal(config.minBetAmount.toString());
  const maxBet = new Decimal(config.maxBetAmount.toString());

  if (amount.isNaN() || amount.isNegative()) {
    return { valid: false, error: "Invalid bet amount" };
  }

  if (amount.lessThan(minBet)) {
    return { valid: false, error: `Minimum bet is ${minBet.toString()}` };
  }

  if (amount.greaterThan(maxBet)) {
    return { valid: false, error: `Maximum bet is ${maxBet.toString()}` };
  }

  if (amount.greaterThan(balance)) {
    return { valid: false, error: "Insufficient balance" };
  }

  return { valid: true };
}

export async function deductBetFromWallet(
  userId: number,
  betAmount: string
) {
  const wallet = await getWallet(userId);
  if (!wallet) {
    return { success: false, error: "Wallet not found" };
  }

  const balance = new Decimal(wallet.balance.toString());
  const amount = new Decimal(betAmount);

  if (amount.greaterThan(balance)) {
    return { success: false, error: "Insufficient balance" };
  }

  const newBalance = balance.minus(amount);
  await updateWalletBalance(userId, newBalance.toFixed(2));

  await addTransaction(
    userId,
    "bet",
    amount.toFixed(2),
    balance.toFixed(2),
    newBalance.toFixed(2),
    "Bet placed on color"
  );

  return { success: true, newBalance: newBalance.toFixed(2) };
}

export function generateWinningColor(): Color {
  const colors: Color[] = ["red", "green", "violet"];
  return colors[Math.floor(Math.random() * colors.length)];
}

export function calculateProfitabilityMetrics(
  totalBets: string,
  totalWinnings: string,
  houseEdge: string
) {
  const bets = new Decimal(totalBets);
  const winnings = new Decimal(totalWinnings);
  const edge = new Decimal(houseEdge);

  const revenue = bets.minus(winnings);
  const profitMargin = bets.isZero() ? new Decimal(0) : revenue.dividedBy(bets).times(100);
  const roi = edge.isZero() ? new Decimal(0) : revenue.dividedBy(edge).times(100);

  return {
    revenue: revenue.toFixed(2),
    profitMargin: profitMargin.toFixed(2),
    roi: roi.toFixed(2),
  };
}
