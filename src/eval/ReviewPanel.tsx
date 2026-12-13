import { prepareProof } from "./proofReading";
import {sourceOrder} from "./proofIssues";
import { usesThinking } from "./judge";
import { resolveAnchor } from "./anchors";
import { ReviewProgress } from "./ReviewProgress";
import { tones } from "./tone";
import { synthesize, type Synthesis } from "./synthesis";
import { reconcile } from "./reconcile";
import { evidence } from "./deep";
import type { Decision } from "./engine";
import { recheckNotes, annotate, type Sheet, type Note } from "./manuscript";
import { scoreReport } from "./competition";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ChevronDown,
  Check,
  ClipboardCheck,
  X,
  Star,
  Pencil,
  ShieldCheck,
  Plus,
} from "lucide-react";
import {
  settings,
  remember,
  probe,
  routeModels,
  privacyCopy,
  type Settings,
} from "./models";
import {
  runReview,
  describeFailure,
  taskPlan,
  type ReviewCache,
  type Task,
} from "./scheduler";
import { mask } from "./judge";
import { type collectReview, openReview } from "../review";
import {
  profiles,
  stages,
  inferTarget,
  parseJD,
  blend,
  type Target,
} from "./profiles";
import { compare, snapshot, type Snapshot } from "./engine";
import { prepare, type Comment } from "./judge";
import { pipeline } from "./registry";
import { observing, clearCalls, record } from "./loop";
import "./panel.css";

export type Session = {
  report: import("../review").ReviewData;
  originals: Map<string,string>;
  mode: string;
  target: Target;
  jd: string;
  last: Snapshot;
  notes?: Note[];
  cache?: ReviewCache;
  synthesis?: Synthesis;
  score?: number | null;
};
export function ReviewPanel({
  input,
  previous, hidden, stale, minimize, onStatus, changedLines,
  onEdit,
  done,
  close,
}: {
  input: ReturnType<typeof collectReview>;
  previous?: Session;
  changedLines: (originals:Map<string,string>)=>Set<string>|undefined;
  hidden: boolean; stale: boolean; minimize: () => void; onStatus: (value:string)=>void;
  onEdit: (id: string, note: Note, original: string) => boolean;
  done: (s: Session) => void;
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const abort = useRef<AbortController | null>(null);
  const [target, setTarget] = useState<Target>(
    () => {
      const initial = previous?.target ?? inferTarget([...input.originals.values()].slice(0, 6), input.data.name);
      return initial.stage === "首次实习" ? { ...initial, stage: "日常实习" } : initial;
    },
  );
  const [allRoles, setAllRoles] = useState(false);
  const [jd, setJD] = useState(previous?.jd ?? "");
  const [role, setRole] = useState("");
  const [mode, setMode] = useState(previous?.mode ?? "full");
  const ai = mode !== "local",
    visual = mode === "full",
    deep = visual || mode === "analysis";
  const [adding, setAdding] = useState(false);
  const [advanced, setAdvanced] = useState(false);
  const [synthesis, setSynthesis] = useState<Synthesis>();
  const [reviews, setReviews] = useState<Decision[]>([]);
  const [settingsValue, setSettings] = useState(settings);
  const { text: config, vision } = routeModels(settingsValue);
  const [privateMode, setPrivateMode] = useState(true);
  const [redacted, setRedacted] = useState<Sheet[] | null>();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [goals, setGoals] = useState<{ label: string; bonus: boolean }[]>([]);
  const [connection, setConnection] = useState("");
  const [testing, setTesting] = useState(false);
  const [busy, setBusy] = useState(false);
  const elapsedMs = useRef<number | undefined>(undefined);
  const cache = useRef<ReviewCache>(new Map(previous?.cache));
  const incomplete = tasks.some(
    (t) => t.id !== "M3" && !t.id.startsWith("P:") && (t.state === "失败" || t.state === "部分完成"),
  );
  const [error, setError] = useState("");
  const [comments, setComments] = useState<Comment[] | null>(null);
  const { data, facts } = input;
  useEffect(() => {
    if (observing) {
      clearCalls();
      return clearCalls;
    }
  }, []);
  const [sheets, setSheets] = useState<Sheet[] | null>();
  useEffect(() => {
    let live = true;
    void input.capture.then((result) => {
      if (live) setSheets(result);
    });
    return () => {
      live = false;
    };
  }, [input.capture]);
  useEffect(() => {
    let live = true;
    if (visual && sheets && privateMode && !redacted)
      void privacyCopy(sheets)
        .then((v) => {
          if (live) setRedacted(v);
        })
        .catch(() => {
          if (live) setRedacted(null);
        });
    return () => {
      live = false;
    };
  }, [visual, sheets, privateMode]);
  const packet = prepare(facts.entries, target);
  const outbound = visual ? (privateMode ? redacted : sheets) : [];
  const bundle = evidence(packet, outbound ?? [], facts);
  const plan = taskPlan(jd, bundle, visual);
  const plannedRequests = plan.length + Number(packet.entries.length > 0);
  const send = JSON.stringify(
    deep
      ? {
          ...bundle,
          abilities: blend(target).map((a) => mask(a.name)),
          jd: mask(jd),
        }
      : packet,
    null,
    2,
  );
  function reset() {
    elapsedMs.current = undefined;
    if (observing) clearCalls();
    setComments(null);
    setReviews([]);
    setSynthesis(undefined);
    setTasks([]);
    setGoals([]);
    setError("");
    setConnection("");
  }
  function changeSettings(next: Settings) {
    setSettings(next);
    reset();
  }
  function localProvider(base: string) {
    if (!import.meta.env.DEV) return "";
    return base === location.origin + "/__local_text/v1"
      ? "DeepSeek"
      : base === location.origin + "/__local_eval/v1"
        ? "MiniMax"
        : "";
  }
  function modelFields(slot: "text" | "vision", secret = false) {
    return (["baseUrl", "model", "apiKey"] as const).map((key, i) => {
      const visual = slot === "vision";
      if (!visual && (key === "apiKey") !== secret) return null;
      if (
        import.meta.env.DEV &&
        key === "apiKey" &&
        localProvider(settingsValue[slot].baseUrl)
      )
        return (
          <span key={key}>
            本机代理 · 密钥由本机保管，请求发往{" "}
            {localProvider(settingsValue[slot].baseUrl)}
          </span>
        );
      if (visual && settingsValue.shared && key !== "model") return null;
      return (
        <label key={key}>
          {visual
            ? ["视觉接口地址", "视觉模型", "视觉密钥"][i]
            : [
                "接口地址",
                settingsValue.shared ? "多模态模型" : "文本模型",
                settingsValue.shared ? "多模态 API Key" : "文本 API Key",
              ][i]}
          <input
            type={i === 2 ? "password" : "text"}
            autoComplete="off"
            value={settingsValue[slot][key]}
            placeholder={secret ? "仅本页使用，刷新后清除" : undefined}
            onChange={(e) =>
              changeSettings({
                ...settingsValue,
                [slot]: {
                  ...settingsValue[slot],
                  [key]: e.target.value,
                  ...(key === "baseUrl" ? { apiKey: "" } : {}),
                },
              })
            }
          />
        </label>
      );
    });
  }
  async function test() {
    const controller = new AbortController();
    abort.current = controller;
    const timer = setTimeout(
      () => controller.abort(),
      usesThinking(config) ? 190000 : 20000,
    );
    setTesting(true);
    setConnection("正在测试，不发送简历…");
    try {
      if (!(await probe(config, false, controller.signal))) throw Error();
      if (visual && !(await probe(vision, true, controller.signal))) {
        setConnection("文本已连接，视觉模型未通过图片检查");
        return;
      }
      remember(settingsValue);
      setConnection(visual ? "文本与图片测试通过" : "文本测试通过");
    } catch (e) {
      setConnection(describeFailure(e));
    } finally {
      clearTimeout(timer);
      setTesting(false);
    }
  }
  useEffect(() => {
    const el = dialog.current!;
    if (!hidden) el.showModal();
    return () => {
      el.close();
    };
  }, [hidden]);
  useEffect(()=>()=>abort.current?.abort(),[]);
  function update(p: Partial<Target>) {
    setTarget({ ...target, ...p });
    reset();
  }
  function toggle(role: string) {
    update({
      roles: target.roles.includes(role)
        ? target.roles.filter((v) => v !== role)
        : [...target.roles, role],
    });
  }
  function evaluated(rows: Decision[]) {
    const pageFills = sheets?.map((s) =>
      Math.max(0, ...s.regions.map((b) => b.y + b.h)),
    );
    const r = pipeline.evaluate(
      { ...facts, pageFills },
      target,
      ai && deep ? rows.find((c) => c.matches)?.matches : undefined,
    );

    if (ai && deep)
      r.checks.push(
        ...reconcile(
          r.checks,
          rows.filter((row) => row.id !== "M3" || row.state !== "unknown"),
          r.kinds,
        ),
      );
    return { r, pageFills };
  }
  function launch() {
    if (role.trim()) {
      setError("请先添加已填写的方向，或清空输入框。");
      return;
    }
    const { r, pageFills } = evaluated(reviews);
    const scorePending = ai && deep && incomplete;
    const score = scoreReport(r, { ...facts, pageFills }, scorePending);
    const last = snapshot(facts, r);
    if (ai && deep)
      last.key += JSON.stringify([
        config.model,
        config.baseUrl,
        vision.model,
        vision.baseUrl,
        privateMode,
        jd,
        goals,
        "deep",
      ]);
    const extra = r.checks
      .filter(
        (c) =>
          ["partial", "fail"].includes(c.state) && !["A2", "L1"].includes(c.id),
      )
      .map((c) => ({
        location: c.entry === undefined ? c.area : facts.entries[c.entry].title,
        message: c.title + " · " + c.note,
      }));
    let notes = annotate(
      sheets ?? [],
      r,
      ai && comments ? comments : [],
      data.findings,
      facts.entries,
      deep ? [...(synthesis?.pointFindings ?? []), ...(synthesis?.findings ?? [])] : undefined,
      input.originals,
      facts.skills,
    );

    if (deep)
      synthesis?.edits?.forEach(({ entry, point, action, draft }, order) => {
        const source = facts.entries[entry];
        const original = source?.points[point],
          id = source?.pointIds?.[point];
        if (
          !id ||
          !original ||
          original !== packet.entries[entry]?.points[point]
        )
          return;
        const candidates = notes.filter(
          (n) =>
            !n.edit && !["proof","wording","case","dates","change"].includes(n.rule??"") &&
            n.type !== "亮点" &&
            n.severity !== "优先" &&
            (n.lineId === id || n.targets?.some((t) => t.id === id)),
        );
        const note=candidates.length===1?candidates[0]:undefined;
        const edit = { original, action, draft, order };
        if (note) note.edit = edit;
        else if (!notes.some((n) => n.lineId === id && n.severity === "优先")) {
          const ref = resolveAnchor(
            (sheets ?? []).flatMap((s) => s.regions),
            { id, exact: original },
          );
          notes.push({
            entry,
            edit,
            lineId: id,
            targets: [ref],
            title: "调整经历表述",
            dimension: "表达质量",
            type: "AI",
            severity: "建议",
            body: action,
          });
        }
      });
    notes = prepareProof(notes, facts.entries, input.originals, target.tone);
    sourceOrder(notes);
    if (!deep) last.key += ai ? "comment" : "local";
    const diff = compare(previous?.last, last);
    if (diff && previous?.notes)
      recheckNotes(previous.notes, notes, sheets ?? []);
    const report: Session["report"] = {
          ...data,
          sheets: sheets ?? [],
          score,
          run: {
            mode: ai && deep ? "deep" : ai ? "comment" : "local",
            previous: diff ? previous?.score : null,
          },
          notes,
          findings: [...data.findings, ...extra],
          evaluation: {
            ...r,
            localLayout:
              deep &&
              (!visual ||
                tasks.some(
                  (t) =>
                    t.id === "M3" && ["失败", "部分完成"].includes(t.state),
                )),
            readings: deep ? synthesis?.dimensions : undefined,
            narrative: deep ? synthesis?.value : undefined,
            diff,
            comments: ai && comments ? comments : [],
            source: ai && comments ? config.model : "",
            deep: ai && deep,
          },
        };
    if (!openReview(report,
        (id, note) => onEdit(id, note, input.originals.get(id) ?? ""),
        ()=>changedLines(input.originals),
      )
    ) {
      setError("未能打开报告，请允许弹出窗口。");
      return;
    }
    if (observing) void record({
      elapsedMs: elapsedMs.current,
      input: {
        mode: ai ? (deep ? "deep" : "comment") : "local",
        facts: { ...facts, pageFills }, target, jd,
        rows: ai && deep ? reviews : [], pending: scorePending,
      },
      scoring: score,
      report: {
        checks: r.checks, blockers: r.blockers, coverage: r.coverage,
        notes, comments: ai ? comments : null,
        narrative: ai && deep ? synthesis?.value : undefined,
        readings: ai && deep ? synthesis?.dimensions : undefined,
        edits: ai && deep ? synthesis?.edits : undefined,
      },
      tasks,
    }, mask);
    done({
      report, originals:input.originals, mode,
      synthesis,
      target,
      jd,
      last,
      notes,
      score: score.total,
      cache: cache.current,
    });
    close();
  }
  async function ask() {
    if (role.trim()) {
      setError("请先添加已填写的方向，或清空输入框。");
      return;
    }
    if (
      JSON.stringify(deep ? bundle.visual : packet).length >
        pipeline.maxCharacters * 2 ||
      JSON.stringify(packet).length > pipeline.maxCharacters
    ) {
      setError("发送内容过长，已停止。请先使用本地评测。");
      return;
    }
    const before = tasks;
    const controller = new AbortController();
    abort.current = controller;
    const timer = deep
      ? undefined
      : setTimeout(
          () => controller.abort(),
          usesThinking(config)
            ? 190000
            : config.model === "MiniMax-M4"
              ? 95000
              : pipeline.timeoutMs,
        );
    setBusy(true);
    const started = performance.now();
    setError("");
    try {
      remember(settingsValue);
      if (deep) {
        const result = await runReview({
          models: { text: config, vision },
          visual,
          data: bundle,
          sheets: outbound ?? [],
          jd,
          cache: cache.current,
          signal: controller.signal,
          timeout:
            config.model === "MiniMax-M4" || vision.model === "MiniMax-M4"
              ? 95000
              : pipeline.timeoutMs,
          progress: setTasks,
        });
        controller.signal.throwIfAborted();
        let nextSummary:Synthesis|undefined;
        if (
          packet.entries.length &&
          result.tasks.every(
            (t) => t.id === "M3" || t.id.startsWith("P:") || t.state === "完成" || t.state === "复用",
          )
        ) {
          const task: Task = {
            id: "synthesis",
            title: "综合解读",
            state: "执行中",
            ms: 0,
            reuse: 0,
          };
          setTasks([...result.tasks, { ...task }]);
          const { r: finalReview, pageFills } = evaluated(result.rows);
          const summary = await synthesize(
            config,
            packet,
            finalReview,
            result.goals,
            controller.signal,
            task,
            synthesis ?? previous?.synthesis,
            scoreReport(finalReview, { ...facts, pageFills }),
            result.findings,
          );
          controller.signal.throwIfAborted();
          nextSummary = summary;
          result.tasks.push(task);
        }
        setSynthesis(result.findings.length ? {...(nextSummary ?? {key:"",dimensions:[]}), pointFindings:result.findings} : nextSummary);
        setTasks(
          result.tasks.map((t) => {
            const prev = before.find((p) => p.id === t.id);
            return {
              ...t,
              attempts: (prev?.attempts ?? 0) + Number(!!t.requested),
              elapsedMs: (prev?.elapsedMs ?? 0) + t.ms,
              tokens:
                prev?.tokens == null ? t.tokens : prev.tokens + (t.tokens ?? 0),
            };
          }),
        );
        setGoals(result.goals);
        setReviews(result.rows);
        setComments([]);
        return;
      }
      const response = await pipeline.judge.run(
        config,
        packet,
        controller.signal,
      );
      controller.signal.throwIfAborted();
      setComments(response);
    } catch {
      setTasks(before);
      setError(
        controller.signal.aborted
          ? "请求已停止或超时，可切换为本地评测。"
          : "无法取得评语，请检查模型、地址、密钥和跨域权限。可在评测设置中选择本地检查。",
      );
    } finally {
      clearTimeout(timer);
      setBusy(false);
      elapsedMs.current = (elapsedMs.current ?? 0) + Math.round(performance.now() - started);
    }
  }
  const proxy = localProvider(config.baseUrl);
  const visionProxy = localProvider(vision.baseUrl);
  const changedVision =
    visual &&
    (vision.baseUrl !== config.baseUrl || vision.model !== config.model);
  const services = [
    { label: visual && !changedVision ? "图文" : "文字", model: config, provider: proxy },
    ...(changedVision ? [{ label: "视觉", model: vision, provider: visionProxy }] : []),
  ];
  const progress = busy || comments !== null;
  const total = deep ? plannedRequests : 1;
  const completed = tasks.filter(t=>t.state==="完成"||t.state==="复用").length;
  const status = busy ? (deep ? "评测中 "+completed+"/"+total : "评测中") :
    tasks.some(t=>t.state==="失败"||t.state==="部分完成") ? "重试评测" :
    comments !== null ? "查看报告" : error ? "重试评测" : "";
  useEffect(()=>onStatus(status),[status,onStatus]);
  return createPortal(
    <dialog
      ref={dialog}
      className="oe-dialog"
      aria-labelledby="oe-heading"
      onCancel={e=>{e.preventDefault();if(busy)minimize();else close()}}
      onKeyDown={(e) => e.stopPropagation()}
    >
      {observing && <small>Omni-Eval Loop 已开启。生成报告时会在本机保存简历文本、提示词与回复，可能含个人信息。</small>}
      {progress ? (
        <ReviewProgress
          tasks={tasks}
          busy={busy}
          total={total}
          stale={stale}
          onMinimize={minimize}
          summary={
            deep
              ? "已核对 " +
                reviews.filter((x) => x.state !== "unknown").length +
                " / " +
                reviews.length +
                " 项"
              : "已回查 " +
                (comments ?? []).filter((c) => c.state !== "unknown").length +
                " / " +
                comments?.length +
                " 条评语"
          }
          error={error}
          onStop={() => abort.current?.abort()}
          onRetry={ask}
          onOpen={launch}
          onBack={reset}
        />
      ) : (
        <>
          <div className="oe-head">
            <ClipboardCheck size={21} />
            <div>
              <h2 id="oe-heading">{advanced ? "审阅服务" : "简历评测"}</h2>
              <p>
                {data.name} · {data.pages} 页
              </p>
            </div>
            <button aria-label="关闭评测" onClick={close}>
              <X size={19} />
            </button>
          </div>
          <div className="oe-body">
            <fieldset disabled={busy || testing}>
              {advanced && (
                <div className="oe-provider">
                  <label>
                    评测方式
                    <select
                      value={mode}
                      onChange={(e) => {
                        setMode(e.target.value);
                        reset();
                      }}
                    >
                      <option value="full">完整审阅 · 图文</option>
                      <option value="analysis">
                        完整文字分析 · 本地检查排版
                      </option>
                      <option value="local">仅本地检查</option>
                      <option value="text">仅文字审阅</option>
                    </select>
                  </label>
                  {ai && (
                    <>
                      {modelFields("text")}
                      {!proxy && modelFields("text", true)}
                      {visual && (
                        <label>
                          <input
                            type="checkbox"
                            checked={!settingsValue.shared}
                            onChange={(e) =>
                              changeSettings({
                                ...settingsValue,
                                shared: !e.target.checked,
                                vision: { baseUrl: "", model: "", apiKey: "" },
                              })
                            }
                          />{" "}
                          单独配置视觉模型
                        </label>
                      )}
                      {visual && !settingsValue.shared && modelFields("vision")}
                      <div className="oe-inline">
                        <button type="button" onClick={test}>
                          测试连接
                        </button>
                        <span>{connection || "仅发送测试样本，可能计费"}</span>
                      </div>
                    </>
                  )}
                </div>
              )}
              {!advanced && (
                <>
                  {" "}
                  <div className="oe-tone">
                    <h3 id="tone-title">审阅风格</h3>
                    <div role="group" aria-labelledby="tone-title">
                      {tones.map((tone) => (
                        <button
                          type="button"
                          key={tone}
                          aria-pressed={(target.tone ?? "经典") === tone}
                          onClick={() => update({ tone })}
                        >
                          {tone}
                        </button>
                      ))}
                    </div>
                  </div>
                  <h3>求职阶段 {target.stage.endsWith("实习") && <small>无实习经历时按项目评估</small>}</h3>
                  <div className="oe-tags oe-stages">
                    {Object.keys(stages)
                      .filter((stage) => stage !== "实习" && stage !== "首次实习")
                      .map((stage) => (
                        <button
                          key={stage}
                          aria-pressed={
                            stage ===
                            (target.stage === "实习"
                              ? "日常实习"
                              : target.stage)
                          }
                          onClick={() => update({ stage })}
                        >
                          {stage}
                        </button>
                      ))}
                  </div>
                  <div className="oe-role-heading">
                    <h3>
                      求职方向 <small>可多选，★ 为主方向</small>
                    </h3>{" "}
                    <button
                      type="button"
                      aria-expanded={allRoles}
                      onClick={() => setAllRoles(!allRoles)}
                    >
                      {allRoles ? "收起" : "全部方向"}
                    </button>
                    <button
                      className="oe-other"
                      aria-expanded={adding}
                      onClick={() => {
                        setAdding(!adding);
                        setRole("");
                      }}
                    >
                      <Plus size={15} />
                      自定义
                    </button>
                  </div>
                  <div className="oe-tags oe-roles">
                    {Array.from(
                      new Set([...Object.keys(profiles), ...target.roles]),
                    )
                      .filter(
                        (v, i) => allRoles || i < 6 || target.roles.includes(v),
                      )
                      .map((v) => {
                        const selected = target.roles.includes(v),
                          primary = target.roles[0] === v;
                        return (
                          <span className="oe-role" key={v}>
                            <button
                              aria-pressed={selected}
                              onClick={() => toggle(v)}
                            >
                              {selected && <Check size={14} aria-hidden />}
                              {v}
                            </button>
                            {selected && (
                              <button
                                aria-label={v + "设为主方向"}
                                title={primary ? "主方向" : "设为主方向"}
                                aria-pressed={primary}
                                onClick={() => {
                                  if (!primary)
                                    update({
                                      roles: [
                                        v,
                                        ...target.roles.filter((x) => x !== v),
                                      ],
                                    });
                                }}
                              >
                                <Star
                                  size={15}
                                  fill={primary ? "currentColor" : "none"}
                                />
                              </button>
                            )}
                          </span>
                        );
                      })}
                  </div>
                  {adding && (
                    <form
                      className="oe-inline"
                      onSubmit={(e) => {
                        e.preventDefault();
                        const name = role.trim();
                        if (name && !target.roles.includes(name)) toggle(name);
                        setRole("");
                        setAdding(false);
                      }}
                    >
                      <input
                        aria-label="自定义方向"
                        autoFocus
                        placeholder="输入求职方向"
                        value={role}
                        maxLength={36}
                        onChange={(e) => setRole(e.target.value)}
                      />
                      <button>添加方向</button>
                    </form>
                  )}
                  <div className="oe-jd">
                    <h3>
                      <label htmlFor="oe-jd">目标岗位 JD</label>
                      <small>选填</small>
                    </h3>
                    <textarea
                      aria-label="目标岗位 JD"
                      id="oe-jd"
                      maxLength={8000}
                      value={jd}
                      placeholder="粘贴职位描述或岗位要求"
                      onChange={(e) => {
                        setJD(e.target.value);
                        update({ needs: parseJD(e.target.value) });
                      }}
                    />
                    {target.needs.length > 0 && (
                      <div className="oe-tags">
                        {target.needs.map((n, i) => (
                          <div className="oe-need" key={i}>
                            <button
                              title="切换必备与加分"
                              onClick={() =>
                                update({
                                  needs: target.needs.map((a, j) =>
                                    i === j ? { ...a, bonus: !a.bonus } : a,
                                  ),
                                })
                              }
                            >
                              {n.label} · {n.bonus ? "加分" : "必备"}
                            </button>
                            <button
                              aria-label={"移除" + n.label}
                              onClick={() =>
                                update({
                                  needs: target.needs.filter((_, j) => i !== j),
                                })
                              }
                            >
                              ×
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="oe-model">
                    <strong>
                      {visual ? "图文审阅" : ai ? "文字审阅" : "本地检查"}
                    </strong>
                    <button
                      type="button"
                      aria-label="评测设置"
                      title="更换审阅服务"
                      onClick={() => {
                        setAdvanced(true);
                        dialog.current
                          ?.querySelector(".oe-body")
                          ?.scrollTo(0, 0);
                      }}
                    >
                      <Pencil size={13} />
                      评测设置
                    </button>
                  </div>
                  {ai && (
                    <div className="oe-ai">
                      <dl className="oe-services">
                        {services.map(({ label, model, provider }) => (
                          <div key={label}>
                            <dt>{label}</dt>
                            <dd>
                              {model.model || "未配置模型"}
                              {usesThinking(model) && <span>思考</span>}
                            </dd>
                            <dd className="oe-route">
                              {provider ? "经本机代理发往 " + provider :
                                model.baseUrl ? "发往 " + model.baseUrl : "未配置接口"}
                            </dd>
                          </div>
                        ))}
                      </dl>
                      {!proxy && modelFields("text", true)}
                      <details className="oe-privacy">
                        <summary>
                          <ShieldCheck size={16} />
                          {visual
                            ? privateMode ? "发送文字和遮盖后的截图" : "发送文字和未遮盖的原图"
                            : "仅发送文字，排版在本机检查"}
                          <span>发送预览 <ChevronDown size={14} /></span>
                        </summary>
                        {visual ? (
                          <>
                            <label>
                              <input
                                type="checkbox"
                                checked={privateMode}
                                onChange={(e) => {
                                  setPrivateMode(e.target.checked);
                                  reset();
                                }}
                              />{" "}
                              遮盖页首、常见联系方式与图片
                            </label>
                            <p>
                              首次预计 {plannedRequests}{" "}
                              次请求，含逐段审阅和综合解读，可能计费。文本包含经历标题、岗位和正文，请核对待发送的截图与文本。
                            </p>
                            {outbound?.map((s, i) => (
                              <details key={i}>
                                <summary>待发送截图 · 第 {i + 1} 页</summary>
                                <img
                                  style={{ width: "100%" }}
                                  src={s.image}
                                  alt="发送预览"
                                />
                              </details>
                            ))}
                            {!outbound && (
                              <p>
                                {outbound === null
                                  ? "截图不可用，请改用文字审阅。"
                                  : "正在准备发送预览…"}
                              </p>
                            )}
                          </>
                        ) : (
                          <p>
                            {deep
                              ? "只发送文字，排版在本机检查。含逐段审阅和综合解读，预计最多 " +
                                plannedRequests +
                                " 次请求。"
                              : "仅发送下方文本一次，评语独立于本地评分。"}
                            文本包含经历标题、岗位和正文，发送前请检查敏感信息。
                          </p>
                        )}
                        <details>
                          <summary>待发送数据 · {send.length} 字符</summary>
                          <pre>{send}</pre>
                        </details>
                      </details>
                      {!facts.entries.length && (
                        <p>没有可发送的经历，点击「评测设置」可改用本地检查。</p>
                      )}
                    </div>
                  )}
                </>
              )}{" "}
            </fieldset>
            {!advanced && deep && outbound === null && (
              <p role="alert">
                截图不可用，点击「评测设置」可改用本地检查或文字审阅。
              </p>
            )}
            {error && <p role="alert">{error}</p>}
          </div>
          {advanced ? (
            <div className="oe-foot">
              <button
                type="button"
                className="oe-main"
                disabled={testing}
                onClick={() => {
                  setAdvanced(false);
                  dialog.current?.querySelector(".oe-body")?.scrollTo(0, 0);
                }}
              >
                完成
              </button>
            </div>
          ) : (
            <div className="oe-foot">
              <small>
                {ai
                  ? deep
                    ? plannedRequests + " 组审阅 · 可能计费"
                    : "文字审阅 · 可能计费"
                  : "仅在本机运行"}
              </small>
              {ai ? (
                <button
                  className="oe-main"
                  disabled={
                    !facts.entries.length ||
                    testing ||
                    !config.model.trim() ||
                    !config.baseUrl.trim() ||
                    (!config.apiKey.trim() &&
                      config.baseUrl === "https://api.openai.com/v1") ||
                    (visual &&
                      (!outbound ||
                        !vision.model.trim() ||
                        !vision.baseUrl.trim()))
                  }
                  onClick={ask}
                >
                  {deep && !outbound ? "准备原稿…" : "确认发送并评测"}
                </button>
              ) : (
                <button
                  disabled={sheets === undefined || testing}
                  className="oe-main"
                  onClick={launch}
                >
                  {sheets === undefined ? "准备原稿…" : "生成评测报告"}
                </button>
              )}
            </div>
          )}
        </>
      )}
    </dialog>,
    document.body,
  );
}
