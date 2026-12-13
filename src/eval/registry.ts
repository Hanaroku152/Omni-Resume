import {
  baseRules,
  evaluate,
  type Decision,
  type Facts,
  type Rule,
} from "./engine";
import { compatible, type Judge } from "./judge";
import type { Target } from "./profiles";

// Replace providers or append pure rule functions without changing Studio.
export function createPipeline(
  options: {
    extraRules?: Rule[];
    judge?: Judge;
    timeoutMs?: number;
    maxCharacters?: number;
    disabled?: string[];
  } = {},
) {
  const rules = [...baseRules, ...(options.extraRules ?? [])];
  return {
    judge: options.judge ?? compatible,
    timeoutMs: options.timeoutMs ?? 45000,
    maxCharacters: options.maxCharacters ?? 32000,
    evaluate(facts: Facts, target: Target, matches?: Decision["matches"]) {
      const active: Rule = (f, t) =>
        rules
          .flatMap((rule) => rule(f, t))
          .filter((r) => !options.disabled?.includes(r.id));
      return evaluate(facts, target, [active], matches);
    },
  };
}
export const pipeline = createPipeline();
