import { loadAgentConfig, type AgentConfig } from "../agent";
import { mask, requestJudge } from "./judge";
import type { Sheet } from "./manuscript";

export type Settings = {
  text: AgentConfig;
  vision: AgentConfig;
  shared: boolean;
};
let memory: Settings | undefined;
export function settings(): Settings {
  const text =
    import.meta.env.DEV &&
    import.meta.env.VITE_LOCAL_M4 === "true" &&
    window.location.hostname === "127.0.0.1"
      ? {
          baseUrl: window.location.origin + "/__local_eval/v1",
          model: "MiniMax-M4",
          apiKey: "",
        }
      : loadAgentConfig();
  if (
    import.meta.env.DEV &&
    import.meta.env.VITE_LOCAL_DEEPSEEK === "true" &&
    text.baseUrl === window.location.origin + "/__local_eval/v1"
  )
    return (
      memory ?? {
        text: {
          baseUrl: window.location.origin + "/__local_text/v1",
          model: "deepseek-flash",
          apiKey: "",
        },
        vision: text,
        shared: false,
      }
    );
  return (
    memory ?? {
      text,
      vision: { baseUrl: "", model: "", apiKey: "" },
      shared: true,
    }
  );
}
export function remember(s: Settings) {
  memory = s;
}
export function routeModels(s: Settings) {
  return {
    text: s.text,
    vision: s.shared
      ? { ...s.text, model: s.vision.model.trim() || s.text.model }
      : s.vision,
  };
}
export async function probe(
  config: AgentConfig,
  visual: boolean,
  signal: AbortSignal,
) {
  const prompt = visual
    ? "识别输入图片的实际颜色。只输出 JSON 对象，字段 ok 为 true，字段 color 为 red 或 blue。"
    : '测试连通性。仅输出 JSON {"ok":true}';
  let input: unknown = "ping";
  if (visual) {
    const c = document.createElement("canvas");
    c.width = c.height = 96;
    const ctx = c.getContext("2d")!;
    const color = Math.random() > 0.5 ? "red" : "blue";
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, 96, 96);
    input = [
      {
        type: "text",
        text: "请识别纯色图片，在 JSON 中增加 color，取值 red 或 blue。",
      },
      { type: "image_url", image_url: { url: c.toDataURL() } },
    ];
    const result = await requestJudge(config, prompt, input, signal);
    return result?.ok === true && result.color === color;
  }
  return (await requestJudge(config, prompt, input, signal))?.ok === true;
}
export async function privacyCopy(sheets: Sheet[]) {
  const out: Sheet[] = [];
  for (const s of sheets) {
    const img = new Image();
    img.src = s.image;
    await img.decode();
    const canvas = document.createElement("canvas");
    const w = (canvas.width = img.naturalWidth),
      h = (canvas.height = img.naturalHeight);
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(img, 0, 0);
    ctx.fillStyle = "#dbdcd9";
    const cover = (b: Pick<Sheet["regions"][number], "x" | "y" | "w" | "h">) =>
      ctx.fillRect(b.x * w - 2, b.y * h - 2, b.w * w + 4, b.h * h + 4);
    for (const box of s.privateBoxes ?? []) cover(box);
    let head = out.length === 0;
    const regions = s.regions.map((r) => {
      if (r.kind === "section" || r.kind === "entry") head = false;
      if (
        head ||
        r.kind === "name" ||
        mask(r.text) !== r.text ||
        /电话|微信号|邮箱|联系方式|github\.com|\d[\d -]{8,}\d/i.test(r.text)
      ) {
        cover(r);
        return { ...r, text: "[隐藏]" };
      }
      return r;
    });
    const image = canvas.toDataURL();
    if (!image.startsWith("data:image/png")) throw Error("遮盖失败");
    out.push({ ...s, image, regions });
  }
  return out;
}
