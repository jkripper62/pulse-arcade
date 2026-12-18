import { BET_LEVELS } from '../../src/games/triple-rocket/math';
import { novaDefaults, novaFields, simulateNova, simulateNovaBatches, validateNova } from './nova';
import type { Field, Params, Result } from './model';

export interface GameAdapter {
  title: string;
  file: string;
  fields: readonly Field[];
  defaults: Params;
  bets: readonly number[];
  validate: (params: unknown) => Params;
  simulate: (params: Params, spins: number, seed: number, bet: number) => Result;
  batches: (
    params: Params,
    spins: number,
    seed: number,
    bet: number,
    batchSize: number,
  ) => Generator<void, Result, void>;
}

// Only registered titles can participate. Never derive a filesystem path from a request.
export const games = new Map<string, GameAdapter>([
  [
    'nova-ascent',
    {
      title: 'To The Moon',
      file: 'src/games/nova-ascent/approved.json',
      fields: novaFields,
      defaults: novaDefaults,
      bets: BET_LEVELS,
      validate: validateNova,
      simulate: simulateNova,
      batches: simulateNovaBatches,
    },
  ],
]);
