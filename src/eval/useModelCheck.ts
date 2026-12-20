import { useEffect, useState } from "react";
import type { AgentConfig } from "../agent";
import { ProviderError } from "./judge";
import { probe } from "./models";

function failure(e: unknown) {
  if (e instanceof ProviderError) {
    if (e.code === 401) return "Key 验证失败，请检查或更换";
    if (e.code === 403) return "访问被拒绝，请检查模型权限";
    if (e.code === 429) return "请求太频繁，稍后再试";
    if (e.code === 402) return "请检查账户余额";
    if (e.code === 404) return "请检查接口和模型名";
    if (e.code >= 500) return "服务暂时不可用";
  }
  if (e instanceof SyntaxError) return "模型回复格式不对";
  return "没连上，请检查网络或接口";
}

export function useModelCheck(config: AgentConfig, visual: boolean, loading: boolean) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{config: AgentConfig; attempt:number; error:string}>();
  const missing = !config.apiKey.trim();
  const incomplete = !config.baseUrl.trim() || !config.model.trim();
  useEffect(() => {
    if (loading || missing || incomplete) return;
    const controller = new AbortController();
    let live = true;
    let timeout: number | undefined;
    const timer = window.setTimeout(async () => {
      timeout = window.setTimeout(() => controller.abort(), 30000);
      let error = "";
      try {
        if (!(await probe(config, visual, controller.signal))) {
          error = visual ? "模型没认出测试图片" : "模型回复格式不对";
        }
      } catch (e) {
        error = controller.signal.aborted ? "连接超时，再试一次吧" : failure(e);
      } finally {
        window.clearTimeout(timeout);
      }
      if (live) setResult({config, attempt, error});
    }, 800);
    return () => {
      live = false;
      window.clearTimeout(timer);
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [config, visual, attempt, loading, missing, incomplete]);

  // Gate on the exact inputs during render, before the next effect runs.
  const current = result?.config === config && result.attempt === attempt ? result : undefined;
  const error = missing ? "" : incomplete ? "请填好接口和模型名" : current?.error ?? "";
  return {
    missing, error,
    ok: !loading && !missing && !incomplete && current?.error === "",
    pending: !loading && !missing && !incomplete && !current,
    retry: () => setAttempt(n => n + 1),
  };
}

export function checkLabel(text: ReturnType<typeof useModelCheck>, vision?: ReturnType<typeof useModelCheck>) {
  if (!vision) {
    if (text.missing) return "先来填写 API Key 吧";
    if (text.error) return "请检查模型配置";
    return text.ok ? "" : "正在连接…";
  }
  if (text.error && vision.error) return "两个服务都没连上，检查一下吧";
  if (text.error) return "文字 · " + text.error;
  if (vision.error) return "视觉 · " + vision.error;
  if (text.missing || vision.missing) return "请填写两个 API Key";
  if (text.pending && vision.pending) return "正在检查两个 Key…";
  if (!text.ok) return "正在检查文字 Key…";
  if (!vision.ok) return "正在检查视觉 Key…";
  return "";
}
