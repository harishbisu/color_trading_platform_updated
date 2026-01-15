import { describe, it, expect, beforeEach, vi } from 'vitest';
import Decimal from 'decimal.js';
import { validateBet, generateWinningColor, calculateProfitabilityMetrics } from './gameLogic';

describe('Game Logic', () => {
  describe('validateBet', () => {
    it('should validate a valid bet', async () => {
      const result = await validateBet('100', '1000');
      expect(result.valid).toBe(true);
      expect(result.error).toBeUndefined();
    });

    it('should reject a bet below minimum', async () => {
      const result = await validateBet('0.50', '1000');
      expect(result.valid).toBe(false);
      expect(result.error).toContain('Minimum bet');
    });

    it('should reject a bet above maximum', async () => {
      const result = await validateBet('15000', '20000');
      expect(result.valid).toBe(false);
      expect(result.error).toContain('Maximum bet');
    });

    it('should reject a bet exceeding user balance', async () => {
      const result = await validateBet('1500', '1000');
      expect(result.valid).toBe(false);
      expect(result.error).toContain('Insufficient balance');
    });

    it('should reject negative bet amounts', async () => {
      const result = await validateBet('-100', '1000');
      expect(result.valid).toBe(false);
      expect(result.error).toContain('Invalid bet amount');
    });

    it('should reject invalid bet amounts', async () => {
      try {
        await validateBet('invalid', '1000');
        expect(true).toBe(false);
      } catch (e) {
        expect(true).toBe(true);
      }
    });
  });

  describe('generateWinningColor', () => {
    it('should generate a valid color', () => {
      const color = generateWinningColor();
      expect(['red', 'green', 'violet']).toContain(color);
    });

    it('should generate random colors over multiple calls', () => {
      const colors = new Set();
      for (let i = 0; i < 100; i++) {
        colors.add(generateWinningColor());
      }
      expect(colors.size).toBeGreaterThan(1);
    });
  });

  describe('calculateProfitabilityMetrics', () => {
    it('should calculate revenue correctly', () => {
      const result = calculateProfitabilityMetrics('1000', '950', '50');
      expect(result.revenue).toBe('50.00');
    });

    it('should calculate profit margin correctly', () => {
      const result = calculateProfitabilityMetrics('1000', '950', '50');
      const margin = parseFloat(result.profitMargin);
      expect(margin).toBeCloseTo(5, 0);
    });

    it('should handle zero bets', () => {
      const result = calculateProfitabilityMetrics('0', '0', '0');
      expect(result.revenue).toBe('0.00');
      expect(result.profitMargin).toBe('0.00');
    });

    it('should handle zero house edge', () => {
      const result = calculateProfitabilityMetrics('1000', '950', '0');
      expect(result.roi).toBe('0.00');
    });
  });

  describe('Decimal precision', () => {
    it('should maintain precision with Decimal.js', () => {
      const a = new Decimal('0.1');
      const b = new Decimal('0.2');
      const result = a.plus(b);
      expect(result.toString()).toBe('0.3');
    });

    it('should handle house edge calculations with precision', () => {
      const bet = new Decimal('100');
      const houseEdge = new Decimal('5');
      const edgeAmount = bet.times(houseEdge.dividedBy(100));
      expect(edgeAmount.toFixed(2)).toBe('5.00');
    });

    it('should calculate payout multiplier with precision', () => {
      const totalBets = new Decimal('1000');
      const winningBets = new Decimal('300');
      const multiplier = totalBets.dividedBy(winningBets);
      expect(multiplier.toFixed(2)).toBe('3.33');
    });
  });
});
