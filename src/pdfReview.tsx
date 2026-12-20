import { useEffect, useRef, useState } from "react";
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
import { geometry } from "./eval/scoreHistory";
import { MedalWall } from "./eval/MedalWall";
import {
  pdfHistory,
  storePDF,
  restorePDF,
  forgetPDF,
  samePerson,
  type PdfSource,
  type RecordInfo,
} from "./eval/pdfHistory";
import { kindLabels, type Kind } from "./flow";
import { pdfDocument, readLines } from "./pdfLayout";
import "./pdfReview.css";
import { EvalArtwork } from "./EvalArtwork";
import sample from "../docs/omni-eval/sample.html?url";
import { useAppearance } from "./useAppearance";
import { Sun, Moon } from "lucide-react";

type Input = ReturnType<typeof pdfDocument> & {
  documentId: string;
  warning: string;
  preview: string;
  source: PdfSource;
  family: string;
  rememberPDF?: boolean;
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
  const version = useRef(false);
  const [remember, setRemember] = useState(false);
  const [records, setRecords] = useState<RecordInfo[]>([]);
  const [page, setPage] = useState(0);
  const [busy, setBusy] = useState(false);
  const { dark, toggle } = useAppearance();
  const [locked, lock] = useState(false);
  const [attempt, setAttempt] = useState("");

  const [mark, setMark] = useState<React.CSSProperties>();
  const [zoom, setZoom] = useState(false);
  const [delta, setDelta] = useState<number>();
  function configure() {
    setPanel(true);
    setAttempt("pdf-" + crypto.randomUUID());
    setHidden(false);
  }
  function correct(source: PdfSource) {
    if (!input) return;
    setInput({
      ...input,
      ...pdfDocument(
        input.data.name,
        source.pages,
        source.corrections,
        source.groups,
        source.texts,
      ),
      source,
    });
  }
  async function saveResult(doc: Input, session: Session) {
    setBusy(true);
    try {
      await storePDF(
        {
          id: doc.documentId,
          family: doc.family,
          name: doc.data.name,
          time: Date.now(),
          score: session.scorePending ? null : (session.score ?? null),
        },
        doc.source,
        session,
      );
      session.progress.keep();
      sessions.current.set(doc.documentId, session);
      await refresh();
    } catch {
      setError("本机保存失败，请打开报告下载 HTML。");
    } finally {
      setBusy(false);
    }
  }
  const sessions = useRef(new Map<string, Session>());
  const refresh = () =>
    pdfHistory()
      .then(setRecords)
      .catch(() => setError("浏览器无法读取本机记录。"));
  useEffect(() => {
    void refresh();
  }, []);
  function reset() {
    setPanel(false);
    setDelta(undefined);
    setPrevious(undefined);
    setInput(undefined);
    setRemember(false);
    setComplete(false);
    setError("");
    setPage(0);
  }
  async function historyAction(info: RecordInfo, remove = false) {
    if (busy || locked || reading) return;
    setBusy(true);
    try {
      if (remove) {
        if (!confirm("删除这份简历及其所有复评记录、批注和勋章？")) return;
        await forgetPDF(info.family);
        for (const r of records.filter((r) => r.family === info.family)) {
          sessions.current.get(r.id)?.progress.retire();
          sessions.current.delete(r.id);
        }
        if (input?.family === info.family) reset();
        await refresh();
        return;
      }
      const { source, session } = await restorePDF(info);
      const doc = pdfDocument(
        info.name,
        source.pages,
        source.corrections,
        source.groups,
        source.texts,
      );
      setPanel(false);
      const prior =
        info.comparison &&
        records.find(
          (r) =>
            r.family === info.family &&
            r.comparison === info.comparison &&
            r.time < info.time &&
            r.score != null,
        );
      setDelta(
        prior && prior.score != null && info.score != null
          ? Number((info.score - prior.score).toFixed(1))
          : undefined,
      );
      setInput({
        ...doc,
        source,
        documentId: info.id,
        family: info.family,
        warning: "",
        preview: source.pages[0].image,
      });
      setPrevious(sessions.current.get(info.id) ?? session);
      if (!sessions.current.has(info.id))
        sessions.current.set(info.id, session);
      setComplete(true);
      setRemember(true);
      setError("");
      setPage(0);
      window.scrollTo(0, 0);
    } catch {
      setError("记录读取或删除失败，请刷新后再试。");
    } finally {
      setBusy(false);
    }
  }
  function begin() {
    if (!busy && !reading) {
      if (panel) setHidden(false);
      else configure();
    }
  }
  function cancel() {
    task.current?.abort();
    task.current = null;
    setReading("");
  }
  async function read(file: File, compare = false) {
    if (locked || busy) return;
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
      const warning = pages.some((p) => p.confidence===0)
        ? "部分图片文字没读清，建议先核对识别结果。"
        : pages.some((p) => p.confidence != null)
        ? "扫描件读完啦，记得核对姓名、日期和数字。"
        : !doc.data.entries.length || doc.data.entries.some(e=>!e.points.length)
          ? "没能分清项目和工作经历，建议先核对识别结果。"
          : "";
      const linked =
        compare &&
        input &&
        previous &&
        samePerson(
          input.originals,
          doc.originals,
          input.data.displayName,
          doc.data.displayName,
        );
      if (!linked) {
        setPrevious(undefined);
        setRemember(false);
      }
      if (compare && !linked) setError("无法确认是同一人，已切换为单独评测。");
      setPage(0);
      setInput({
        ...doc,
        family: linked ? input!.family : "pdf-" + crypto.randomUUID(),
        source: { pages, corrections: {} },
        warning,
        preview: pages[0].image,
        documentId: crypto.randomUUID(),
      });
      configure();
      setDelta(undefined);
      setComplete(false);
    } catch (e) {
      if (!controller.signal.aborted)
        setError(
          e instanceof Error
            ? e.message
            : "没能读出这份简历，换一份 PDF 试试。",
        );
    } finally {
      if (task.current === controller) {
        task.current = null;
        setReading("");
      }
    }
  }
  useEffect(() => {
    function handle(e: DragEvent) {
      const dt = e.dataTransfer;
      if (e.type === "dragleave") {
        if (!e.relatedTarget) setDrag(false);
        return;
      }
      if (!dt || !(dt.types.includes("Files") || dt.types.includes("text/uri-list") ||
          dt.files.length || Array.from(dt.items).some(item=>item.kind==="file"))) return;
      e.preventDefault();
      const allowed = !busy && !locked;
      setDrag(allowed && e.type !== "drop");
      if (e.type !== "drop") {
        dt.dropEffect = allowed ? "copy" : "none";
        return;
      }
      if (!allowed) return;
      const files = dt.files.length ? Array.from(dt.files) :
        Array.from(dt.items).flatMap(item=>item.getAsFile() ?? []);
      window.scrollTo(0,0);
      if (!files.length) setError("没有收到文件，请从文件夹拖入 PDF，或点击「上传简历」。");
      else if (files.length > 1) setError("请一次拖入一份 PDF 简历。");
      else void read(files[0], complete || !!previous);
    }
    const events = ["dragenter","dragover","dragleave","drop"] as const;
    for (const type of events) window.addEventListener(type,handle,true);
    return () => {
      for (const type of events) window.removeEventListener(type,handle,true);
    };
  });
  const pick = (compare = false) => {
    version.current = compare;
    picker.current?.click();
  };
  return (
    <main
      className="studio pdf-review-page"
      data-drag={drag}
    >
      <header>
        <nav>
          <a className="eval-brand" href="./">
            <ReviewEmblem kind="scan" />
            Omni-Eval
          </a>
          {!input && (
            <>
              <a className="eval-nav" href="#features">
                评测内容
              </a>
              <a className="eval-nav" href="#faq">
                常见问题
              </a>
            </>
          )}
          <button aria-label="切换主题" onClick={toggle}>
            {dark ? <Sun size={18} /> : <Moon size={18} />}
          </button>

          <a className="eval-editor" href="../" target="_blank" rel="noopener">
            简历编辑器
            <ArrowUpRight size={16} />
          </a>
        </nav>
      </header>
      <section className={input ? "eval-hero pdf-work" : "eval-hero"}>
        <div className="eval-intro">
          {!input && (
            <>
              <div className="eval-label">简历评测</div>
              {reading ? (
                <h1>正在读你的简历</h1>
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
              )}{" "}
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
              if (file) void read(file, version.current);
              version.current = false;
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
                <button className="pdf-drop" onClick={() => pick()}>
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
            <>
              {" "}
              <div className="pdf-card">
                <div className="pdf-summary">
                  <img alt="PDF 首页" src={input.preview} />
                  <div>
                    <strong>{input.data.name}</strong>
                    {complete &&
                      !panel &&
                      previous?.score != null &&
                      !previous.scorePending && (
                        <>
                          <div>
                            {[previous.target.stage, previous.target.roles[0]]
                              .filter(Boolean)
                              .join(" · ")}
                          </div>
                          <p className="pdf-score">
                            {previous.score} 分{" "}
                            {delta != null && (
                              <small>
                                较上次 {delta > 0 ? "+" : ""}
                                {delta}
                              </small>
                            )}
                          </p>
                        </>
                      )}
                  </div>
                  {!locked && (
                    <button onClick={() => pick(!!previous)}>
                      {complete && !panel ? "上传新版复评" : "更换文件"}
                    </button>
                  )}
                </div>
                {panel && !locked && (
                  <>
                    {input.warning && <p role="status">{input.warning}</p>}
                    <details key={attempt}>
                      <summary>校对识别内容</summary>
                      <p>校对只影响评测文字，原稿图片保持不变。</p>
                      <button
                        onClick={() =>
                          correct({
                            pages: input.source.pages,
                            corrections: {},
                          })
                        }
                      >
                        恢复原文
                      </button>
                      <pre>
                        {readLines(input.source.pages).map((l) => (
                          <span
                            key={l.id}
                            className="pdf-line"
                            onBlur={() => setMark(undefined)}
                            onFocus={() => {
                              setPage(l.page);
                              const { width, height } =
                                input.source.pages[l.page];
                              const left = Math.min(...l.runs.map((r) => r.x)),
                                top = Math.min(...l.runs.map((r) => r.y));
                              setMark({
                                left: (left / width) * 100 + "%",
                                top: (top / height) * 100 + "%",
                                width:
                                  ((Math.max(...l.runs.map((r) => r.x + r.w)) -
                                    left) /
                                    width) *
                                    100 +
                                  "%",
                                height:
                                  ((Math.max(...l.runs.map((r) => r.y + r.h)) -
                                    top) /
                                    height) *
                                    100 +
                                  "%",
                              });
                            }}
                          >
                            {panel && (
                              <select
                                aria-label={"行类型 " + l.text.slice(0, 12)}
                                disabled={locked || busy}
                                value={input.source.corrections[l.id] ?? l.kind}
                                onChange={(e) => {
                                  const corrections = {
                                    ...input.source.corrections,
                                    [l.id]: e.target.value as Kind,
                                  };
                                  correct({ ...input.source, corrections });
                                  setPage(l.page);
                                }}
                              >
                                {(
                                  [
                                    "name",
                                    "section",
                                    "entry",
                                    "text",
                                    "bullet",
                                  ] as Kind[]
                                ).map((k) => (
                                  <option key={k} value={k}>
                                    {kindLabels[k]}
                                  </option>
                                ))}
                              </select>
                            )}
                            {panel &&
                              (input.source.corrections[l.id] ?? l.kind) ===
                                "section" && (
                                <select
                                  aria-label="归入模块"
                                  disabled={locked || busy}
                                  value={input.source.groups?.[l.id] ?? ""}
                                  onChange={(e) => {
                                    const groups = {
                                      ...input.source.groups,
                                      [l.id]: e.target.value,
                                    };
                                    correct({ ...input.source, groups });
                                  }}
                                >
                                  <option value="">按原文</option>
                                  {[
                                    "教育背景",
                                    "实习经历",
                                    "工作经历",
                                    "项目经历",
                                    "开源经历",
                                    "科研经历",
                                    "专业技能",
                                    "荣誉奖项",
                                  ].map((v) => (
                                    <option key={v}>{v}</option>
                                  ))}
                                </select>
                              )}
                            <textarea
                              key={l.text + (input.source.texts?.[l.id] ?? "")}
                              aria-label={"原文 " + l.id}
                              defaultValue={
                                input.source.texts?.[l.id] ?? l.text
                              }
                              onFocus={() => setPage(l.page)}
                              onBlur={(e) => {
                                const t = e.target.value.trim();
                                if (!t)
                                  e.target.value =
                                    input.source.texts?.[l.id] ?? l.text;
                                else if (
                                  t !== (input.source.texts?.[l.id] ?? l.text)
                                )
                                  correct({
                                    ...input.source,
                                    texts: { ...input.source.texts, [l.id]: t },
                                  });
                              }}
                            />
                            {"\n"}
                          </span>
                        ))}
                      </pre>
                    </details>
                  </>
                )}
              </div>
              {panel && (
                <ReviewPanel
                  embedded
                  onLocked={lock}
                  key={attempt}
                  input={{
                    ...input,
                    documentId: attempt,
                    rememberPDF: remember,
                  }}
                  extraControl={
                    <>
                      <label className="pdf-consent">
                        <input
                          type="checkbox"
                          checked={remember}
                          disabled={busy}
                          onChange={(e) => setRemember(e.target.checked)}
                        />
                        在此浏览器保存原稿、报告和批注
                      </label>
                    </>
                  }
                  previous={previous}
                  stale={false}
                  hidden={hidden}
                  minimize={() => setHidden(true)}
                  onStatus={setStatus}
                  close={() => {
                    if (!complete) {
                      configure();
                      return;
                    }
                    setPanel(false);
                    setHidden(false);
                    setStatus("");
                  }}
                  done={(session, result) => {
                    const doc = {
                      ...input,
                      documentId: attempt,
                      rememberPDF: remember,
                    };
                    setDelta(
                      result &&
                        previous?.score != null &&
                        !previous.scorePending &&
                        previous.last.key === session.last.key
                        ? Number((result.score - previous.score).toFixed(1))
                        : undefined,
                    );
                    setInput(doc);
                    if (remember) void saveResult(doc, session);

                    setPrevious(session);
                    setComplete(true);
                  }}
                />
              )}
              <div className="pdf-card pdf-tools">
                <div className="pdf-actions">
                  {!panel && (
                    <button disabled={busy} onClick={reset}>
                      {previous ? "测评另一份简历" : "取消上传"}
                    </button>
                  )}
                  {hidden && (
                    <button disabled={busy} className="pdf-go" onClick={begin}>
                      {panel ? status || "查看进度" : "开始评测"}
                      <ArrowRight size={16} />
                    </button>
                  )}
                  {complete && !panel && (
                    <button disabled={busy} onClick={begin}>
                      重新评测
                    </button>
                  )}
                  {previous && !locked && (
                    <button
                      className={complete && !panel ? "pdf-go" : ""}
                      onClick={() => {
                        if (
                          !openReview(
                            previous.report,
                            undefined,
                            previous.progress,
                          )
                        )
                          setError("请允许浏览器打开报告窗口。");
                      }}
                    >
                      <FileText size={16} />
                      {complete && !panel ? "查看报告" : "上次报告"}
                    </button>
                  )}
                </div>
                {complete &&
                  !panel &&
                  previous &&
                  !records.some((r) => r.id === input.documentId) && (
                    <button
                      disabled={busy}
                      onClick={() => saveResult(input, previous)}
                    >
                      保存到本机
                    </button>
                  )}
                {panel && !locked && (
                  <button
                    onClick={() => (complete ? setPanel(false) : reset())}
                  >
                    {complete ? "返回结果" : "取消上传"}
                  </button>
                )}
                {complete &&
                  !panel &&
                  records.some((r) => r.id === input.documentId) && (
                    <MedalWall
                      id={input.family}
                      dark={dark}
                      blocked={busy}
                      pending={panel}
                      start={begin}
                    />
                  )}
              </div>
            </>
          )}
          {error && <p role="alert">{error}</p>}
          {!!records.length && !reading && !locked && (
            <details className="pdf-records">
              <summary>本机评测记录 · {records.length} 次</summary>
              {records
                .filter(
                  (r, i) =>
                    records.findIndex((t) => t.family === r.family) === i,
                )
                .map((info) => {
                  const list = records.filter((r) => r.family === info.family);
                  const dots = geometry(
                    list
                      .filter(
                        (r) =>
                          info.comparison && info.comparison === r.comparison,
                      )
                      .flatMap((r) =>
                        r.score == null
                          ? []
                          : [{ time: r.time, score: r.score }],
                      )
                      .reverse(),
                    86,
                    24,
                  );
                  return (
                    <div key={info.family}>
                      <div className="pdf-row">
                        <strong>{info.name}</strong>
                        {dots.length > 1 && (
                          <svg
                            width="86"
                            height="24"
                            aria-label="历次评测分数走势"
                          >
                            <polyline
                              points={dots
                                .map(({ x, y }) => x + "," + y)
                                .join(" ")}
                              stroke="currentColor"
                              fill="none"
                            />
                            {dots.map(({ x, y }, i) => (
                              <circle
                                key={i}
                                cx={x}
                                cy={y}
                                r="2"
                                fill="currentColor"
                              />
                            ))}
                          </svg>
                        )}
                        <button
                          disabled={busy}
                          onClick={() => historyAction(info, true)}
                        >
                          删除全部记录
                        </button>
                      </div>
                      {list.map((r) => (
                        <button
                          className="pdf-row"
                          key={r.id}
                          disabled={busy}
                          onClick={() => historyAction(r)}
                        >
                          {new Date(r.time).toLocaleString("zh-CN")}{" "}
                          <b>
                            {r.score == null ? "部分完成" : r.score + " 分"} ›
                          </b>
                        </button>
                      ))}
                    </div>
                  );
                })}
            </details>
          )}

          {!input && (
            <>
              <small>
                <ShieldCheck size={16} />
                本机识别，确认后发送给 AI 审阅
              </small>
            </>
          )}
        </div>
        {input ? (
          <figure className="eval-original">
            <button
              className="pdf-zoom"
              aria-label="放大原稿"
              onClick={() => setZoom(true)}
            >
              <img
                src={input.source.pages[page]?.image}
                alt="已选择的 PDF 原稿预览"
              />
              {mark && <span className="pdf-mark" style={mark} />}
            </button>
            <figcaption>
              {page > 0 && (
                <button onClick={() => setPage(page - 1)}>上一页</button>
              )}
              原稿预览 · 第 {page + 1} 页 / 共 {input.data.pages} 页
              {page + 1 < input.data.pages && (
                <button onClick={() => setPage(page + 1)}>下一页</button>
              )}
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
      {!input && (
        <>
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
                "PDF 在浏览器中识别，不会创建编辑器草稿。开始评测后，简历文字和页面截图会发往你配置的模型服务。下载的报告包含原稿图片，请妥善保管。",
              ],
              [
                "扫描件和双栏简历可以评测吗？",
                "支持文字版 PDF 和扫描件。双栏、图标或模糊文字可能影响阅读顺序和识别精度，建议先展开「校对识别内容」核对内容。",
              ],
              [
                "怎样对照修改前后的结果？",
                "保留本页面，在原来的工具里修改简历并导出 PDF，然后选择「上传新版复评」。请使用相同的岗位、评测方式和求职阶段。勾选本机保存后，可从本机评测记录恢复。未勾选时，刷新或关闭页面会清除本次会话。",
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
        </>
      )}
      <footer>
        Omni-Eval <a href="#top">回到顶部 ↑</a>
      </footer>
      {drag && (
        <div className="eval-overlay">
          <Upload />
          松开以识别 PDF
        </div>
      )}
      {zoom && input && (
        <dialog
          className="pdf-full"
          ref={(el) => {
            if (el && !el.open) el.showModal();
          }}
          onCancel={() => setZoom(false)}
          onClick={() => setZoom(false)}
        >
          <button aria-label="关闭预览">
            <img alt="原稿大图" src={input.source.pages[page].image} />
          </button>
        </dialog>
      )}
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<PdfReview />);
