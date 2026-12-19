export type TokenUsage = {
  input?: number;
  output?: number;
  cached?: number;
  total: number;
};
export function parseUsage(raw: any): TokenUsage | undefined {
  const count = (v: unknown) =>
    typeof v === "number" && Number.isSafeInteger(v) && v >= 0 ? v : undefined;
  const input = count(raw?.prompt_tokens) ?? count(raw?.input_tokens);
  const output = count(raw?.completion_tokens) ?? count(raw?.output_tokens);
  const cached =
    count(raw?.prompt_tokens_details?.cached_tokens) ??
    count(raw?.prompt_cache_hit_tokens) ??
    count(raw?.input_tokens_details?.cached_tokens);
  const total =
    count(raw?.total_tokens) ??
    (input != null && output != null ? input + output : undefined);
  return total == null ? undefined : { total, input, output, cached };
}
