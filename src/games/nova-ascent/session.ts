import type { WalletProvider } from '../../core/contracts';
import {
  evaluateRocketPaylines,
  roundRocketCurrency,
  type RocketGrid,
  type RocketRngFn,
  type TripleRocketBaseOutcome,
} from '../triple-rocket/math';
import { RocketSession } from '../triple-rocket/RocketSession';

export type { Request } from '../triple-rocket/RocketSession';
export const growthKey = 'pulse_nova_ascent_growth_v1';

// Target 1.70× natural Hold & Win entries per base spin, including the pity ramp and wheel.
export const NOVA_CRYSTAL_CHANCE = 0.016;

export class NovaSession extends RocketSession {
  constructor(wallet: WalletProvider, rng?: RocketRngFn) {
    super(wallet, 'nova-ascent', growthKey, 'pulse_nova_ascent_hold_v1', rng, NOVA_CRYSTAL_CHANCE);
  }

  // Director rehearsal: price a fixed board without advancing RNG, wallet or growth.
  comboPreview(bet: number): TripleRocketBaseOutcome {
    const grid: RocketGrid = [
      ['A', 'WILD', 'Q'],
      ['A', 'J', 'FROG'],
      ['A', 'J', 'FROG'],
      ['J', 'K', 'Q'],
      ['A', 'FROG', 'A'],
    ];
    const winLines = evaluateRocketPaylines(grid, bet);
    return {
      roundId: 'nova-combo-preview',
      bet,
      grid,
      winLines,
      baseWin: roundRocketCurrency(winLines.reduce((sum, line) => sum + line.payout, 0)),
      triggeredRockets: [],
      flyEvents: [],
      rocketsSnapshot: this.growth.getRocketsForBet(bet),
    };
  }
}
