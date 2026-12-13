export const observing =
  import.meta.env.DEV && import.meta.env.OMNI_LOOP === true;
type Call = {
  model: string;
  instruction: string;
  input: unknown;
  status: string;
  ms?: number;
  tokens?: number;
  content?: string;
};
let calls: Call[] = [];
export function clearCalls() {
  calls = [];
}
export function beginCall(model: string, instruction: string, input: unknown) {
  const call: Call = {
    model,
    instruction,
    input:
      typeof input === "string"
        ? input
        : Array.isArray(input)
          ? input.filter((p) => p?.type === "text").map((p) => p.text)
          : undefined,
    status: "failed",
  };
  calls.push(call);
  return call;
}
export async function record(fields: object, mask: (s: string) => string) {
  try {
    const body = JSON.stringify({ ...fields, calls }, (key, value) => {
      if (
        /^(apiKey|authorization|baseUrl|image_url|key|password|secret)$/i.test(
          key,
        )
      )
        return;
      if (typeof value !== "string") return value;
      return mask(
        value
          .replace(/data:image\/[^\s"']+/gi, "[image]")
          .replace(/Bearer\s+[^\s"']+/gi, "[hidden]"),
      );
    });
    const result = await fetch("/__eval_loop", {
      method: "POST",
      body,
      headers: { "Content-Type": "application/json" },
      redirect: "error",
    });
    if (!result.ok) throw Error();
    console.info("Omni-Eval Loop", await result.text());
  } catch {
    console.error(
      "Omni-Eval Loop 保存失败，请检查开发服务器和 8 MiB 大小限制。",
    );
  }
}
