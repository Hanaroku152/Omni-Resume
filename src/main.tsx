import "./uiFonts";
import React from "react";
import ReactDOM from "react-dom/client";
import App from "./Studio";
import "./studio.css";
import "./editor-chrome.css";
import "./design/brand.css";
import "./design/tokens.css";
import "./editor-details.css";
import "./design/panels.css";
import "./design/motion.css";
import "./design/actions.css";
import "@fontsource/noto-sans-sc/400.css";
import "@fontsource/noto-sans-sc/700.css";
import "@fontsource/noto-serif-sc/400.css";
import "@fontsource/noto-serif-sc/600.css";
import "@fontsource/noto-serif-sc/700.css";
import "@fontsource/nunito/400.css";
import "@fontsource/nunito/700.css";
import { openDraftStore } from "./draftStore";
import { DOCS_KEY } from "./docs";
import { STORAGE_KEY, OLD_KEY } from "./flow";

const root = ReactDOM.createRoot(document.getElementById("root")!);
openDraftStore().then(boot => root.render(
  <React.StrictMode>
    <App boot={boot} />
  </React.StrictMode>,
)).catch(() => {
  let backup = "";
  try {
    const raw = [DOCS_KEY, STORAGE_KEY, OLD_KEY].map(key => localStorage.getItem(key)).find(Boolean);
    if (raw) backup = URL.createObjectURL(new Blob([raw], { type: "application/json" }));
  } catch { /* Browser storage is blocked. */ }
  root.render(<main style={{margin:"12vh auto",maxWidth:540,padding:24}}>
    <h2>暂时无法打开本机简历库</h2>
    <p>已暂停写入。请勿清除网站数据。请检查浏览器存储权限和可用空间，关闭其他编辑页后重试。</p>
    <button onClick={() => location.reload()}>重新打开</button>{" "}
    {backup && <a download="旧版简历库原始数据.json" href={backup}>下载旧版原始数据（可能不含最新编辑）</a>}
  </main>);
});
import "./design/history.css";
import "./design/drafts.css";
import "./design/templates.css";
import "./design/editor.css";
import "./design/canvas.css";
import "./design/workspace.css";
import "./design/menus.css";
import "./design/free.css";
import "./design/markdown.css";
import "./design/export.css";
import "./design/start.css";

import "./design/polish.css";
import "./design/feedback.css";

import "./design/reviewHeader.css";
