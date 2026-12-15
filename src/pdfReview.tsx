import { useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowUpRight,
  ChevronDown,
  BookOpen,
  ArrowRight,
  Upload,
  FileText,
  ShieldCheck,
} from "lucide-react";
import "./design/brand.css";
import "./design/tokens.css";
import "./design/actions.css";
import "./design/feedback.css";
import { ReviewPanel, type Session } from "./eval/ReviewPanel";
import { openReview } from "./eval/output";
import { ReviewEmblem } from "./ReviewEmblem";
import { pdfDocument } from "./pdfLayout";
import "./pdfReview.css";
import { EvalArtwork } from "./EvalArtwork";
import sample from "../docs/omni-eval/sample.html?url";

type Input = ReturnType<typeof pdfDocument> & {
  documentId: string;
  warning: string;
  preview: string;
};
function PdfReview() {
  const picker = useRef<HTMLInputElement>(null);
  const task = useRef<AbortController | null>(null);
  const [input, setInput] = useState<Input>();
  const [previous, setPrevious] = useState<Session>();
  const [complete, setComplete] = useState(false);
  const [panel, setPanel] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [status, setStatus] = useState("");
  const [reading, setReading] = useState("");
  const [error, setError] = useState("");
  const [drag, setDrag] = useState(false);
  function cancel() {
    task.current?.abort();
    task.current = null;
    setReading("");
  }
  async function read(file: File) {
    if (panel) return;
    cancel();
    const controller = new AbortController();
    task.current = controller;
    setError("");
    setReading("正在读取 PDF…");
    try {
      const { parsePDF } = await import("./pdfReader");
      controller.signal.throwIfAborted();
      const pages = await parsePDF(
        file,
        (s) => {
          if (!controller.signal.aborted) setReading(s);
        },
        controller.signal,
      );
      controller.signal.throwIfAborted();
      const doc = pdfDocument(file.name, pages);
      const warning = pages.some((p) => p.confidence != null)
        ? "扫描件读完啦，记得核对姓名、日期和数字。"
        : !doc.data.entries.length
          ? "没能分清项目和工作经历，建议先核对识别结果。"
          : "";
      setInput({
        ...doc,
        warning,
        preview: pages[0].image,
        documentId: crypto.randomUUID(),
      });
      setComplete(false);
    } catch (e) {
      if (!controller.signal.aborted)
        setError(e instanceof Error ? e.message : "没能读出这份简历，换一份 PDF 试试。");
    } finally {
      if (task.current === controller) {
        task.current = null;
        setReading("");
      }
    }
  }
  const pick = () => picker.current?.click();
  return (
    <main
      className="studio pdf-review-page"
      data-drag={drag}
      onDragOver={(e) => {
        e.preventDefault();
        if (!panel) setDrag(true);
      }}
      onDragLeave={(e) => {
        if (
          !(
            e.relatedTarget instanceof Node &&
            e.currentTarget.contains(e.relatedTarget)
          )
        )
          setDrag(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDrag(false);
        const file = e.dataTransfer.files[0];
        if (file) void read(file);
      }}
    >
      <header>
        <nav>
          <a className="eval-brand" href="./">
            <ReviewEmblem kind="scan" />
            Omni-Eval
          </a>
          <a className="eval-nav" href="#features">
            评测内容
          </a>
          <a className="eval-nav" href="#faq">
            常见问题
          </a>
          <a className="eval-editor" href="../">
            简历编辑器
            <ArrowUpRight size={16} />
          </a>
        </nav>
      </header>
      <section className="eval-hero">
        <div className="eval-intro">
          <div className="eval-label">简历评测</div>
          {input || reading ? (
            <h1>
              {reading
                ? "正在读你的简历"
                : complete
                  ? "报告准备好啦"
                  : "准备评测"}
            </h1>
          ) : (
            <>
              <h1>
                你的简历，
                <br />
                还有多少
                <em>
                  潜力
                  <svg
                    viewBox="0 0 152 15"
                    preserveAspectRatio="none"
                    aria-hidden="true"
                  >
                    <path
                      d="M3 11Q65 -1 148 7"
                      fill="none"
                      stroke="#f4bb40"
                      strokeWidth="6"
                      strokeLinecap="round"
                    />
                  </svg>
                </em>
                ？
              </h1>
              <p className="eval-lead">
                上传 PDF，看看哪些经历最能打动招聘者。
                <br />
                结合目标岗位，从原稿批注里找到具体改法。
              </p>
            </>
          )}
          <input
            hidden
            ref={picker}
            type="file"
            accept=".pdf,application/pdf"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) void read(file);
            }}
          />
          {reading ? (
            <div className="pdf-card">
              <p role="status">{reading}</p>
              <button onClick={cancel}>取消</button>
            </div>
          ) : !input ? (
            <>
              <div className="eval-start">
                <button className="pdf-drop" onClick={pick}>
                  <Upload size={19} />
                  上传简历
                </button>
                <a
                  className="eval-sample"
                  href={sample}
                  target="_blank"
                  rel="noopener"
                >
                  <BookOpen size={19} />
                  查看示例报告
                </a>
              </div>
              <p className="eval-formats">
                也可拖入 PDF · 支持扫描件 · 最多 12 页，22 MB
              </p>
            </>
          ) : (
            <div className="pdf-card">
              <div className="pdf-summary">
                <img alt="PDF 首页" src={input.preview} />
                <div>
                  <strong>{input.data.name}</strong>
                  <p>
                    {input.data.pages} 页 · 识别到 {input.data.entries.length}{" "}
                    段经历
                  </p>
                </div>
                {!panel && (
                  <button onClick={pick}>
                    {complete ? "上传新版复评" : "更换文件"}
                  </button>
                )}
              </div>
              {input.warning && <p role="status">{input.warning}</p>}
              <details key={input.documentId}>
                <summary>查看识别文字</summary>
                <pre>{Array.from(input.originals.values()).join("\n")}</pre>
              </details>
              <div className="pdf-actions">
                {previous && !panel && (
                  <button
                    onClick={() => {
                      setPrevious(undefined);
                      setComplete(false);
                      setInput(undefined);
                      setError("");
                    }}
                  >
                    清除本次记录
                  </button>
                )}
                {previous && !panel && (
                  <button
                    onClick={() => {
                      if (!openReview(previous.report))
                        setError("请允许浏览器打开报告窗口。");
                    }}
                  >
                    <FileText size={16} />
                    {complete ? "查看报告" : "上次报告"}
                  </button>
                )}
                <button
                  className="pdf-go"
                  onClick={() => {
                    setHidden(false);
                    setPanel(true);
                  }}
                >
                  {panel
                    ? status || "查看进度"
                    : complete
                      ? "重新评测"
                      : "开始评测"}
                  <ArrowRight size={16} />
                </button>
              </div>
            </div>
          )}
          {error && <p role="alert">{error}</p>}
          <small>
            <ShieldCheck size={16} />
            本机识别，确认后发送给 AI 审阅
          </small>
        </div>
        {input ? (
          <figure className="eval-original">
            <img src={input.preview} alt="已选择的 PDF 首页预览" />
            <figcaption>
              原稿预览 · 第 1 页 / 共 {input.data.pages} 页
            </figcaption>
          </figure>
        ) : (
          <a
            className="eval-illustration"
            href={sample}
            target="_blank"
            rel="noopener"
            aria-label="打开示例简历的完整评测报告"
          >
            <EvalArtwork />
          </a>
        )}
      </section>
      <section id="features" aria-label="评测内容">
        <article>
          <ReviewEmblem kind="star" />
          <div>
            <h2>竞争力分析</h2>
            <p>对照岗位要求，看清经历、项目和表达各自的优势与短板。</p>
          </div>
        </article>
        <article>
          <ReviewEmblem kind="edit" />
          <div>
            <h2>原稿逐条批注</h2>
            <p>在 PDF 原文旁查看修改建议，也能找到值得保留的亮点。</p>
          </div>
        </article>
        <article>
          <ReviewEmblem kind="done" />
          <div>
            <h2>求职方向建议</h2>
            <p>比较不同岗位的匹配度，决定下一步先投哪里、补什么经历。</p>
          </div>
        </article>
      </section>
      <section id="faq">
        <h2>常见问题</h2>
        {[
          [
            "我的简历会发送到哪里？",
            "PDF 在浏览器中识别，不会创建编辑器草稿。确认发送后，预览中的内容才会发往你配置的模型服务。下载的报告包含原稿图片，请妥善保管。",
          ],
          [
            "扫描件和双栏简历可以评测吗？",
            "支持文字版 PDF 和扫描件。双栏、图标或模糊文字可能影响阅读顺序和识别精度，建议先展开「查看识别文字」核对内容。",
          ],
          [
            "怎样对照修改前后的结果？",
            "保留本页面，在原来的工具里修改简历并导出 PDF，然后选择「上传新版复评」。请使用相同的岗位、评测方式和求职阶段。刷新或关闭页面会清除本次会话。",
          ],
        ].map(([q, a]) => (
          <details key={q}>
            <summary>
              {q}
              <ChevronDown size={18} />
            </summary>
            <p>{a}</p>
          </details>
        ))}
      </section>
      <footer>
        Omni-Eval <a href="#top">回到顶部 ↑</a>
      </footer>
      {drag && (
        <div className="eval-overlay">
          <Upload />
          松开以识别 PDF
        </div>
      )}
      {panel && input && (
        <ReviewPanel
          input={input}
          previous={previous}
          stale={false}
          hidden={hidden}
          minimize={() => setHidden(true)}
          onStatus={setStatus}
          close={() => {
            setPanel(false);
            setHidden(false);
            setStatus("");
          }}
          done={(session) => {
            setPrevious(session);
            setComplete(true);
          }}
        />
      )}
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<PdfReview />);
