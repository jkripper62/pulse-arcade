import approved from './approved.json';
import { createNovaRules, validateNova } from './tuning';

export { createNovaRules, novaDefaults, type NovaParams } from './tuning';

export const NOVA_RULES = createNovaRules(validateNova(approved.params));
export const NOVA_CRYSTAL_CHANCE = NOVA_RULES.baseTriggerProb;
