import { randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import type { Plugin } from "vite";
import { gateway } from "./scripts/eval-gateway.mjs";

// Only the local development server can read the Windows user-bound secret.
// The browser gets a same-origin route, never an upstream credential.
export function localEval(): Plugin {
  return {
    name: "omni-local-eval",
    apply: "serve",
    configureServer(server) {
      if (
        process.platform !== "win32" ||
        server.config.mode !== "development" ||
        (server.config.env.VITE_LOCAL_M4 !== "true" && server.config.env.VITE_LOCAL_DEEPSEEK !== "true")
      )
        return;
      const token = randomBytes(32).toString("hex");
      const gateways = new Map<string, ReturnType<typeof gateway>>();
      server.middlewares.use((req, res, next) => {
        const text =
          req.url === "/__local_text/v1/chat/completions" &&
          server.config.env.VITE_LOCAL_DEEPSEEK === "true";
        if (!text && (server.config.env.VITE_LOCAL_M4 !== "true" || req.url !== "/__local_eval/v1/chat/completions"))
          return next();
        const addr = server.httpServer?.address();
        const host =
          addr && typeof addr !== "string" ? "127.0.0.1:" + addr.port : "";
        if (
          !host ||
          req.socket.remoteAddress !== "127.0.0.1" ||
          req.headers.host !== host ||
          req.headers.origin !== "http://" + host ||
          req.method !== "POST" ||
          !req.headers["content-type"]?.startsWith("application/json")
        ) {
          res.writeHead(403).end();
          return;
        }
        const model = text ? "deepseek-flash" : "MiniMax-M4";
        let local = gateways.get(model);
        if (!local) {
          try {
            const secret = execFileSync(
              resolve(
                process.env.SystemRoot!,
                "System32/WindowsPowerShell/v1.0/powershell.exe",
              ),
              [
                "-NoProfile",
                "-NonInteractive",
                "-Command",
                "$ErrorActionPreference='Stop'; $s=Get-Content -LiteralPath $env:OMNI_SECRET_FILE | ConvertTo-SecureString; [Console]::Write([System.Net.NetworkCredential]::new('', $s).Password)",
              ],
              {
                windowsHide: true,
                encoding: "utf8",
                timeout: 6000,
                stdio: ["ignore", "pipe", "ignore"],
                env: {
                  SystemRoot: process.env.SystemRoot,
                  USERPROFILE: process.env.USERPROFILE,
                  APPDATA: process.env.APPDATA,
                  LOCALAPPDATA: process.env.LOCALAPPDATA,
                  OMNI_SECRET_FILE: resolve(
                    server.config.root,
                    text ? "../.omni-deepseek.dpapi" : "../.omni-minimax.dpapi",
                  ),
                },
              },
            );
            local = gateway({
              EVAL_ORIGIN: "http://" + host,
              EVAL_ACCESS_TOKEN: token,
              EVAL_PROVIDER_KEY: secret,
              EVAL_MODELS: model,
              EVAL_BASE_URL: text
                ? "https://api.deepseek.com/v1"
                : "https://api.minimax.cn/v1",
            });
            gateways.set(model, local);
          } catch {
            res.writeHead(503).end();
            return;
          }
        }
        req.url = "/v1/chat/completions";
        req.headers.authorization = "Bearer " + token;
        local.emit("request", req, res);
      });
    },
  };
}
