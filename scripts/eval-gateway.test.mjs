// @vitest-environment node
import { expect, it } from "vitest";
import { gateway } from "./eval-gateway.mjs";
import { once } from "node:events";
it("requires a distinct gateway credential, validates destination and discards forwarding overrides", async () => {
  const token = "test_access_012345678901234",
    origin = "https://demo.invalid";
  let calls = 0;
  const app = gateway(
    {
      EVAL_ORIGIN: origin,
      EVAL_ACCESS_TOKEN: token,
      EVAL_PROVIDER_KEY: "server-only",
      EVAL_BASE_URL: "https://model.invalid/v1",
      EVAL_MODELS: "text",
    },
    async (url, options) => {
      calls++;
      expect(url).toBe("https://model.invalid/v1/chat/completions");
      expect(options.headers.Authorization).toBe("Bearer server-only");
      expect(JSON.parse(options.body)).not.toHaveProperty("tools");
      return Response.json({ choices: [], ignored: "server-only" });
    },
  );
  app.listen(0, "127.0.0.1");
  await once(app, "listening");
  try {
    const ask = (extra = {}, host = origin, pass = token) =>
      fetch("http://127.0.0.1:" + app.address().port + "/v1/chat/completions", {
        method: "POST",
        headers: { Origin: host, Authorization: "Bearer " + pass },
        body: JSON.stringify({
          model: "text",
          messages: [
            { role: "system", content: "system" },
            { role: "user", content: "hello" },
          ],
          ...extra,
        }),
      });
    expect((await ask({}, "https://else.invalid")).status).toBe(403);
    expect((await ask({}, origin, "not-valid")).status).toBe(401);
    expect((await ask({ model: "other" })).status).toBe(400);
    expect(
      (
        await ask({
          messages: [
            { role: "user", content: "hello" },
            {
              role: "user",
              content: [
                {
                  type: "image_url",
                  image_url: { url: "https://img.invalid/" },
                },
              ],
            },
          ],
        })
      ).status,
    ).toBe(400);
    const response = await ask({ tools: [] });
    expect(response.status).toBe(200);
    expect(await response.text()).not.toContain("server-only");
    expect(calls).toBe(1);
  } finally {
    app.close();
    app.closeAllConnections();
  }
});
