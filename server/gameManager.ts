import { Server as SocketIOServer } from 'socket.io';
import { createGameRound, updateGameRoundStatus, finalizeGameRound, getGameRound, placeBet, getGameConfig } from './db';
import { generateWinningColor, processGameResults } from './gameLogic';

type GameStatus = 'pending' | 'betting' | 'closed' | 'finalized';

interface GameState {
  gameId: number;
  status: GameStatus;
  bettingStartTime: Date;
  bettingEndTime: Date;
  winningColor?: string;
  payoutMultiplier?: string;
  totalBets?: string;
  totalWinnings?: string;
  houseEdgeAmount?: string;
}

class GameManager {
  private io: SocketIOServer | null = null;
  private currentGameState: GameState | null = null;
  private gameTimer: NodeJS.Timeout | null = null;
  private bettingTimer: NodeJS.Timeout | null = null;

  setIO(io: SocketIOServer) {
    this.io = io;
  }

  async initializeGame() {
    if (!this.io) return;

    try {
      const gameRound = await createGameRound();
      this.currentGameState = {
        gameId: gameRound.id,
        status: 'pending',
        bettingStartTime: gameRound.bettingStartTime,
        bettingEndTime: gameRound.bettingEndTime,
      };

      this.io.emit('gameInitialized', this.currentGameState);
      this.startBettingPhase();
    } catch (error) {
      console.error('[GameManager] Failed to initialize game:', error);
    }
  }

  private startBettingPhase() {
    if (!this.io || !this.currentGameState) return;

    this.currentGameState.status = 'betting';
    this.io.emit('bettingStarted', {
      gameId: this.currentGameState.gameId,
      bettingEndTime: this.currentGameState.bettingEndTime,
    });

    getGameConfig().then((cfg) => {
      const bettingDuration = cfg.bettingDurationSeconds * 1000;
      this.bettingTimer = setTimeout(() => {
        this.endBettingPhase();
      }, bettingDuration);
    });
  }

  private async endBettingPhase() {
    if (!this.io || !this.currentGameState) return;

    try {
      this.currentGameState.status = 'closed';
      await updateGameRoundStatus(this.currentGameState.gameId, 'closed');

      this.io.emit('bettingEnded', {
        gameId: this.currentGameState.gameId,
      });

      setTimeout(() => {
        this.finalizeGame();
      }, 2000);
    } catch (error) {
      console.error('[GameManager] Failed to end betting phase:', error);
    }
  }

  private async finalizeGame() {
    if (!this.io || !this.currentGameState) return;

    try {
      const winningColor = generateWinningColor();
      const { totalWinnings, houseEdgeAmount } = await processGameResults(
        this.currentGameState.gameId,
        winningColor as 'red' | 'green' | 'violet'
      );

      const gameRound = await getGameRound(this.currentGameState.gameId);
      if (!gameRound) throw new Error('Game round not found');

      const payoutMultiplier = gameRound.payoutMultiplier?.toString() || '2.70';

      this.currentGameState.status = 'finalized';
      this.currentGameState.winningColor = winningColor;
      this.currentGameState.payoutMultiplier = payoutMultiplier;
      this.currentGameState.totalWinnings = totalWinnings;
      this.currentGameState.houseEdgeAmount = houseEdgeAmount;

      await finalizeGameRound(
        this.currentGameState.gameId,
        winningColor as 'red' | 'green' | 'violet',
        payoutMultiplier,
        totalWinnings,
        houseEdgeAmount
      );

      this.io.emit('gameFinalized', this.currentGameState);

      setTimeout(() => {
        this.initializeGame();
      }, 3000);
    } catch (error) {
      console.error('[GameManager] Failed to finalize game:', error);
      setTimeout(() => {
        this.initializeGame();
      }, 3000);
    }
  }

  async placeBetForUser(
    userId: number,
    selectedColor: 'red' | 'green' | 'violet',
    betAmount: string
  ): Promise<{ success: boolean; betId?: number; error?: string }> {
    if (!this.currentGameState) {
      return { success: false, error: 'No active game' };
    }

    if (this.currentGameState.status !== 'betting') {
      return { success: false, error: 'Betting phase not active' };
    }

    try {
      const bet = await placeBet(
        this.currentGameState.gameId,
        userId,
        selectedColor,
        betAmount
      );

      if (this.io) {
        this.io.emit('betPlaced', {
          gameId: this.currentGameState.gameId,
          userId,
          selectedColor,
          betAmount,
          betId: bet.id,
        });
      }

      return { success: true, betId: bet.id };
    } catch (error) {
      console.error('[GameManager] Failed to place bet:', error);
      return { success: false, error: 'Failed to place bet' };
    }
  }

  getCurrentGameState(): GameState | null {
    return this.currentGameState;
  }

  cleanup() {
    if (this.bettingTimer) clearTimeout(this.bettingTimer);
    if (this.gameTimer) clearTimeout(this.gameTimer);
  }
}

export const gameManager = new GameManager();
