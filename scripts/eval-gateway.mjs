// Optional, single-operator gateway. Bind to loopback behind an authenticated
// HTTPS reverse proxy. Never forward a client-supplied URL or access key.
import { createServer } from "node:http";
import { pathToFileURL } from "node:url";
import { timingSafeEqual } from "node:crypto";
export function gateway(env, send = fetch) {
  const {
    EVAL_ORIGIN: origin,
    EVAL_ACCESS_TOKEN: token,
    EVAL_PROVIDER_KEY: key,
    EVAL_BASE_URL: base,
    EVAL_MODELS: names,
  } = env;
  if (
    !origin ||
    !token ||
    token.length < 24 ||
    !key ||
    key === token ||
    !base ||
    !names
  )
    throw Error(
      "Set EVAL_ORIGIN, EVAL_ACCESS_TOKEN (24+ chars), EVAL_PROVIDER_KEY, EVAL_BASE_URL and EVAL_MODELS",
    );
  const url = new URL(base);
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    new URL(origin).origin !== origin
  )
    throw Error("Use an HTTPS upstream and an exact browser origin");
  const models = names
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const auth = Buffer.from("Bearer " + token);
  let start = Date.now(),
    count = 0,
    inflight = 0;
  return createServer(async (req, res) => {
    const finish = (status, data = {}) => {
      res.writeHead(status, {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      });
      res.end(JSON.stringify(data));
    };
    if (req.url !== "/v1/chat/completions") return finish(404);
    if (req.headers.origin !== origin) return finish(403);
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader(
      "Access-Control-Allow-Headers",
      "content-type, authorization",
    );
    res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
    if (req.method === "OPTIONS") return finish(204);
    if (req.method !== "POST") return finish(405);
    const presented = Buffer.from(req.headers.authorization || "");
    if (presented.length !== auth.length || !timingSafeEqual(presented, auth))
      return finish(401);
    if (Date.now() - start > 60000) {
      start = Date.now();
      count = 0;
    }
    if (++count > 30 || inflight >= 4) return finish(429);
    inflight++;
    try {
      const chunks = [];
      let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 12 * 1024 * 1024) return finish(413);
        chunks.push(chunk);
      }
      let body;
      try {
        body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      } catch {
        return finish(400);
      }
      const valid = (m) =>
        ["system", "user"].includes(m?.role) &&
        (typeof m.content === "string" ||
          (Array.isArray(m.content) &&
            m.content.every(
              (p) =>
                (p?.type === "text" && typeof p.text === "string") ||
                (p?.type === "image_url" &&
                  typeof p.image_url?.url === "string" &&
                  /^data:image\/(?:png|jpeg|webp);base64,[a-z0-9+/=]+$/i.test(
                    p.image_url.url,
                  )),
            )));
      if (
        !models.includes(body?.model) ||
        !Array.isArray(body.messages) ||
        body.messages.length !== 2 ||
        !body.messages.every(valid)
      )
        return finish(400);
      const m4 =
        body.model === "MiniMax-M4" && url.hostname === "api.minimax.cn";
      const flash =
        body.model === "deepseek-flash" && url.hostname === "api.deepseek.com";
      if (flash && body.messages.some(m => m.role === "system" && typeof m.content !== "string"))
        return finish(400);
      const summary=flash && body.thinking?.type==="disabled";
      const cancel = new AbortController();
      res.once("close", () => cancel.abort());
      const upstream = await send(
        url.href.replace(/\/+$/, "") + "/chat/completions",
        {
          method: "POST",
          redirect: "error",
          signal: AbortSignal.any([
            cancel.signal,
            AbortSignal.timeout(flash ? 180000 : m4 ? 90000 : 42000),
          ]),
          headers: {
            "Content-Type": "application/json",
            Authorization: "Bearer " + key,
          },
          body: JSON.stringify({
            model: body.model,
            ...(flash ? {} : { temperature: 0 }),
            max_tokens: flash ? 16384 : m4 ? 8192 : 4096,
            ...(flash
              ? {
                  ...(summary ? {thinking:{type:"disabled"},temperature:0} : {thinking:{type:"enabled"},reasoning_effort:body.reasoning_effort==="low" ? "low" : "high"}),
                  response_format: { type: "json_object" },
                }
              : {}),
            ...(m4 ? { reasoning_effort: "low" } : {}),
            messages: body.messages.map(({ role, content }) => ({
              role,
              content:
                typeof content === "string"
                  ? content
                  : content.map((p) =>
                      p.type === "text"
                        ? { type: p.type, text: p.text }
                        : { type: p.type, image_url: { url: p.image_url.url } },
                    ),
            })),
          }),
        },
      );
      if (!upstream.ok)
        return finish(
          [400, 401, 403, 429, 504].includes(upstream.status)
            ? upstream.status
            : 502,
        );
      const result = await upstream.json();
      return finish(200, {
        choices: result.choices?.map(({ message, finish_reason }) => ({
          message: { content: message?.content },
          finish_reason,
        })),
        usage: result.usage,
      });
    } catch (err) {
      return finish(err?.name === "TimeoutError" ? 504 : 502);
    } finally {
      inflight--;
    }
  });
}
if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url
) {
  gateway(process.env).listen(8791, "127.0.0.1", () =>
    console.log("Omni-Eval gateway on http://127.0.0.1:8791/v1"),
  );
}
