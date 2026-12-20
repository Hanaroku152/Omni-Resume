import {sampleInk} from "./visualInk";
import {resumePrefs,saveResumePrefs} from "../resumePrefs";
import { compare } from './engine';
import {reviewSources} from "./technicalReading";
import {slotInput} from "./factSlots";
import {diagnostic,recordDiagnostic} from "./diagnostics";
import {retryVisual,reviewSnapshot,beginEvaluation,reviewDocument,assembleReport} from "./workflow";
import { checkLabel, useModelCheck } from "./useModelCheck";
import { scoreChange } from "./reviewCopy";
import { ReviewProgress, reviewPercent } from "./ReviewProgress";
import { ReviewEmblem } from "../ReviewEmblem";
import {entryEvidence} from "./practice";
import { tones } from "./tone";
import type {Synthesis} from "./synthesis";
import { evidence } from "./deep";
import type {Sheet,Note} from "./manuscript";
import { resumePlanning, type PlanningOptions } from "./candidate";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ShieldCheck, ChevronDown,
  Check, LoaderCircle, RotateCw,
  Sprout, Scale, ScanSearch,
  X,
  Star,
  Plus,
} from "lucide-react";
import {
  defaults, reviewModels, settings,
  remember,
  privacyCopy,
  type Settings,
} from "./models";
import { fingerprint } from "./pipeline/fingerprint";
import { blocksScore } from "./pipeline/task";
import {
  taskPlan,
  type ReviewCache,
  type Task,
} from "./scheduler";
import { mask } from "./judge";
import {openReview,type LocateReview} from "./output";
import type {ResumeDocument,ReviewData} from "./document";
import { createReviewState, type ReviewState } from "./reviewState";
import {
  stages,
  inferTarget,
  parseJD,
  blend,
  type Target,
} from "./profiles";
import { type Snapshot } from "./engine";
import { prepare, type Comment } from "./judge";
import { pipeline } from "./registry";
import { observing, clearCalls, record } from "./loop";
import { loadProfile, saveProfile, forgetProfile, type ReviewProfile } from "./deviceReview";
import "./panel.css";

const roleLabels = new Map([
  ["Agent 开发", "Agent 开发"], ["后端开发", "后端"], ["前端开发", "前端"],
  ["AI Infra", "AI Infra"], ["推荐算法", "搜广推算法"], ["测试开发", "测开/测试"], ["大模型算法", "LLM 算法"],
]);
const toneChoices = {
  幼师: { Icon: Sprout, hint: "先肯定亮点，再给出建议" },
  经典: { Icon: Scale, hint: "平衡亮点与改进建议" },
  mean: { Icon: ScanSearch, hint: "直接指出薄弱环节" },
};

export type Session = {
  planning?: PlanningOptions;
  progress: ReviewState;
  report: ReviewData;
  originals: Map<string,string>;
  mode: string;
  target: Target;
  jd: string;
  last: Snapshot;
  notes?: Note[];
  cache?: ReviewCache;
  synthesis?: Synthesis;
  score?: number | null;
  scorePending?: boolean;
};
export function ReviewPanel({
  input,
  embedded, onLocked, extraControl, previous: initialSession, hidden, stale, minimize, onStatus,
  onLocate, refresh,
  done,
  close,
}: {
  input: ResumeDocument & { documentId: string; rememberPDF?: boolean };
  embedded?: boolean; onLocked?: (v:boolean)=>void; extraControl?: React.ReactNode;
  previous?: Session;
  hidden?: boolean; stale: boolean; minimize?: () => void; onStatus?: (value:string)=>void;
  onLocate?: LocateReview;
  refresh?: () => Promise<boolean | undefined>;
  done: (s: Session, completed: import("./evaluationStore").Completion) => void;
  close: () => void;
}) {
  const [previous, setPrevious] = useState(initialSession);
  const runLog = useRef<ReturnType<typeof diagnostic> | undefined>(undefined);
  const prepared = useRef<Session | null>(null);
  const [refreshing,setRefreshing] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const abort = useRef<AbortController | null>(null);
  const prefsId = input.data.sourceKind==="pdf" ? undefined : input.documentId;
  const [initialReview] = useState(
    () => {
      const initial = previous?.target ?? inferTarget([...input.originals.values()].slice(0, 6), input.data.name);
      if(embedded && !previous && !initial.roles.length){
        const proof = new Map<string,Set<string>>();
        for(const entry of input.facts.entries){
          for(const task of entryEvidence(entry).verified){
            for(const track of task.matches){
              const name = track.name==="搜广推算法"?"推荐算法":track.name;
              const examples=proof.get(name)??new Set<string>();
              examples.add(task.text.replace(/[\s，。]/g,""));
              proof.set(name,examples);
            }
          }
        }
        const [first,second]=[...proof].sort((a,b)=>b[1].size-a[1].size);
        if(first && first[1].size>=2 && first[1].size>(second?.[1].size??0))initial.roles=[first[0]];
      }
      const prefs=prefsId ? resumePrefs(prefsId) : embedded && !previous ? resumePrefs("pdf-review") : {};
      const stage=prefs.stage && Object.hasOwn(stages,prefs.stage) ? prefs.stage : initial.stage;
      const roles=prefs.roles ?? initial.roles;
      const changed=stage!==initial.stage || JSON.stringify(roles)!==JSON.stringify(initial.roles);
      return {target:{...initial,stage:stage==="首次实习"?"日常实习":stage,roles,
        tone:prefs.tone ?? initial.tone,needs:changed?[]:initial.needs},jd:changed?"":previous?.jd ?? ""};
    },
  );
  const [target,setTarget]=useState<Target>(initialReview.target);
  const planning = resumePlanning(input.originals.values());
  const [jd, setJD] = useState(initialReview.jd);
  const [role, setRole] = useState("");
  const mode = "full";
  const [adding, setAdding] = useState(false);
  const [advanced, setAdvanced] = useState(false);
  const [result,setResult]=useState<Awaited<ReturnType<typeof reviewDocument>>>();
  const {rows:reviews=[],goals=[],synthesis}=result??{};
  const [settingsValue, setSettings] = useState(settings);
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [stored, setStored] = useState<ReviewProfile & { needsMigration?: boolean }>();
  const [editingKey, setEditingKey] = useState<"text" | "vision">();
  const [keepKeys, setKeepKeys] = useState(false);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    let live = true;
    loadProfile().then(profile => {
      if (!live || !profile) return;
      setStored(profile);
      setKeepKeys(true);
      setSettings(profile.settings);
    }).catch(() => {
      if (live) setError("没能读取上次的配置，这次可以手动填写。");
    }).finally(() => { if (live) setLoadingProfile(false); });
    return () => { live = false; };
  }, []);
  async function updateProfile(remove: boolean) {
    setSaving(true);
    setError("");
    try {
      if (remove) {
        await forgetProfile();
        setStored(undefined);
        setKeepKeys(false);
      } else {
        const active = settingsValue;
        const saved = active.shared
          ? { ...active, vision: stored?.settings.vision ?? defaults.vision }
          : active;
        await saveProfile({settings: saved, mode});
        setStored({settings: saved, mode});
        remember(active,mode);
      }
      return true;
    } catch {
      setKeepKeys(remove);
      setError(remove ? "未能清除，请在浏览器中清除此站点的数据。" : "浏览器无法保存，仍可在本页评测。");
      return false;
    } finally {
      setSaving(false);
    }
  }
  const { shared } = settingsValue;
  const { text: config, vision } = reviewModels(settingsValue);
  const skipSummary=useRef<AbortController|null>(null);
  const [retryTransient,setRetryTransient]=useState(true);
  const [privateMode, setPrivateMode] = useState(true);
  const [redacted, setRedacted] = useState<Sheet[] | null>();
  const [tasks, setTasks] = useState<Task[]>([]);
  const textCheck = useModelCheck(config, shared, loadingProfile);
  const separateCheck = useModelCheck(vision, true, loadingProfile || shared);
  const visionCheck = shared ? textCheck : separateCheck;
  const [busy, setBusy] = useState(false);
  const elapsedMs = useRef<number | undefined>(undefined);
  const cache = useRef<ReviewCache>(new Map(previous?.cache));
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
  useLayoutEffect(() => {
    let live = true;
    setSheets(undefined);setRedacted(undefined);
    void input.capture.then(sampleInk).then((result) => {
      if (live) setSheets(result?.length ? result : null);
    }).catch(()=>{ if(live)setSheets(null); });
    return () => {
      live = false;
    };
  }, [input.capture]);
  useEffect(() => {
    let live = true;
    if (sheets && privateMode && !redacted)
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
  }, [sheets, privateMode, redacted]);
  const packet = prepare(facts.entries, target);
  const outbound = sheets && privateMode ? redacted : sheets;
  const bundle = evidence(packet, outbound ?? [], facts);
  const plan = taskPlan(jd, bundle, true,true,true);
  const plannedRequests = plan.length + 2 * Number(packet.entries.length > 0) + Number(packet.entries.length > 1) + Number(!!packet.entries.length && !!packet.roles.length);
  const baseLimit = plannedRequests + Number(packet.entries.length > 1);
  const requestLimit = retryTransient
    ? baseLimit * 2 + plan.filter(t=>t.id.startsWith("B:")).length
    : baseLimit;
  const send = JSON.stringify(
    {
          ...bundle,
          factSources:reviewSources(slotInput(facts,packet),packet),
          abilities: blend(target).map((a) => mask(a.name)),
          jd: mask(jd),
        },
    null,
    2,
  );
  function reset() {
    if (prepared.current) setPrevious(prepared.current);
    elapsedMs.current = undefined;
    if (observing) clearCalls();
    setComments(null);
    setResult(undefined);
    setTasks([]);
    setError("");
  }
  function changeSettings(next: Settings) {
    setSettings(next);
    reset();
  }
  function savedKey(slot: "text" | "vision") {
    const saved = stored?.settings[slot];
    return !!saved?.apiKey && saved.baseUrl === settingsValue[slot].baseUrl && saved.apiKey === settingsValue[slot].apiKey;
  }
  function modelFields(slot: "text" | "vision", secret = false, compact = false) {
    return (["baseUrl", "model", "apiKey"] as const).map((key, i) => {
      const visual = slot === "vision";
      if ((key === "apiKey") !== secret) return null;
      const masked = secret && savedKey(slot);
      const check = visual ? visionCheck : textCheck;
      function replaceValue(value: string) {
        changeSettings({
          ...settingsValue,
          [slot]: {
            ...settingsValue[slot],
            [key]: secret ? value.trim() : value,
            ...(key === "baseUrl" ? { apiKey: "" } : {}),
          },
        });
      }
      const name = shared ? "图文" : visual ? "视觉" : "文字";
      return (
        <div className={secret ? "oe-secret" : undefined} key={key}>
        <label>
          {!compact && (visual
            ? ["视觉接口地址", "视觉模型", "视觉 API Key"][i]
            : [
                "接口地址",
                shared ? "图文模型" : "文本模型",
                shared ? "图文 API Key" : "文本 API Key",
              ][i])}
          <input
            type={i === 2 ? "password" : "text"}
            autoComplete="off"
            title={secret ? "自动试连只发送测试文字或纯色图片，可能产生少量费用" : undefined}
            value={masked ? "" : settingsValue[slot][key]}
            className={masked && editingKey !== slot ? "oe-key-saved" : undefined}
            onFocus={secret ? () => setEditingKey(slot) : undefined}
            onBlur={secret ? () => setEditingKey(undefined) : undefined}
            aria-label={compact ? (shared ? "图文 API Key" : visual ? "视觉 API Key" : "文本 API Key") : undefined}
            placeholder={masked ? editingKey === slot ? "粘贴新 Key 以更换" : "********" : secret ? shared && compact ? "粘贴 API Key，评测内容与排版" : "粘贴 API Key" : undefined}
            onPaste={secret ? e => {
              e.preventDefault();
              const next = e.clipboardData.getData("text/plain").trim()
                .replace(/^(?:authorization:\s*)?bearer\s+/i, "").trim();
              if (next) {
                // A paste replaces the whole credential. Persist it before the probe settles.
                setEditingKey(undefined);
                replaceValue(next);
              }
            } : undefined}
            onChange={e => {
              if (secret) setEditingKey(slot);
              replaceValue(e.target.value);
            }}
          />
        </label>
        {secret && <span className="oe-check-state" role="status">
          {check.ok ? <Check size={16} aria-label={name+"连接成功"}/> : check.pending ? <LoaderCircle size={15} aria-label={"正在检查"+name+"服务"}/> : check.error ?
            <button type="button" title={check.error+"，点击重试"} aria-label={"重试"+name+"连接"} onClick={check.retry}><RotateCw size={15}/></button> : null}
        </span>}
        </div>
      );
    });
  }
  function keyField(slot: "text" | "vision", purpose: string) {
    const model = settingsValue[slot];
    let host = "";
    try { host = new URL(model.baseUrl).host; } catch { /* Prompt for a service in settings. */ }
    const known = model.baseUrl === defaults.text.baseUrl
      ? ["DeepSeek", "https://platform.deepseek.com/api_keys"]
      : model.baseUrl === "https://api.minimax.cn/v1"
        ? ["MiniMax", "https://platform.minimax.cn/console/keys"]
        : undefined;
    return <div className="oe-key">
      <div><strong>{purpose}</strong><button type="button" aria-label={slot === "text" ? "管理模型服务" : "管理视觉服务"} onClick={() => {
          setAdvanced(true);
          dialog.current?.querySelector(".oe-body")?.scrollTo(0, 0);
        }}>{known?.[0] === "DeepSeek" && model.model === "deepseek-flash" ? "DeepSeek Flash" : known?.[0] || host || "请设置接口"}<ChevronDown size={12}/></button>
        {known && !savedKey(slot) && <a href={known[1]} target="_blank" rel="noopener noreferrer" aria-label={"获取 " + known[0] + " API Key"}>获取 Key ↗</a>}
      </div>
      {modelFields(slot, true, true)}
    </div>;
  }
  const progress = busy || comments !== null;
  const inline = embedded && !advanced;
  useLayoutEffect(()=>{onLocked?.(!inline || progress);return ()=>onLocked?.(false)},[inline,onLocked,progress]);
  useLayoutEffect(() => {
    const el = dialog.current!;
    if (!hidden && !inline) el.showModal();
    return () => {
      el.close();
    };
  }, [hidden,inline]);
  useEffect(()=>()=>abort.current?.abort(),[]);
  function update(p: Partial<Target>) {
    if(embedded && p.tone)saveResumePrefs("pdf-review",{tone:p.tone});
    if (prefsId && (p.stage || p.tone || p.roles?.length)) saveResumePrefs(prefsId,p);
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
  const context={facts,target,sheets,planning};
  // Keep the comparison baseline stable even after publishing the new report.
  useLayoutEffect(() => {
    if (!result) { prepared.current = null; return; }
    if (!prepared.current && !stale) launch(true);
  }, [result]);
  function launch(saveOnly = false) {
    if (role.trim()) {
      setError("请先添加已填写的方向，或清空输入框。");
      return;
    }
    const assessment=result?.assessment??beginEvaluation(context).assess();
    const {r,pageFills,scorePending,score}=assessment;
    if (saveOnly && (stale || scorePending || score.total==null)) return;
    const preview = !saveOnly && !prepared.current;
    const current = prepared.current ?? (() => {
      const {report,notes,last,trace}=assembleReport({assessment,input,models:{text:config,vision},mode,jd,goals,comments,previous,synthesis,privateMode,tasks,sheets,packet});
      if(result && runLog.current) {
        const entry=runLog.current;
        if(report.run) report.run.diagnosticTime=entry.time;
        recordDiagnostic({...entry,trace:{scoring:entry.trace?.scoring ?? [], projects:entry.trace?.projects ?? [], projectScores:entry.trace?.projectScores ?? [], work:entry.trace?.work ?? [], funnel:trace.funnel ?? [], dimensions:trace.dimensions ?? []}});
        runLog.current=undefined;
      }
      const progress = createReviewState(input.documentId, notes, input.originals, [target, jd, mode], !preview && (input.rememberPDF ?? true));
      return { planning, progress, report, originals:input.originals, mode, synthesis,
        target, jd, last, notes, score: score.total, scorePending, cache: new Map(cache.current) };
    })();
    const { report, notes, progress } = current;
    if (saveOnly && score.total!=null) {
      prepared.current = current;
      if(prefsId) previous?.progress.retire();
      done(current, {score:score.total, medals:score.extra?.lines ?? []});
      return;
    }
    if (!openReview(report, preview ? undefined : onLocate, progress)) {
      setError("未能打开报告，请允许弹出窗口。");
      return;
    }
    if (observing) void record({
      elapsedMs: elapsedMs.current,
      timings: result?.timings,
      input: {
        mode: "deep",
        facts: { ...facts, pageFills }, target, jd,
        rows: reviews, pending: scorePending,
      },
      scoring: score,
      report: {
        checks: r.checks, blockers: r.blockers, coverage: r.coverage,
        notes: notes ?? [], comments,
        narrative: synthesis?.value,
        readings: synthesis?.dimensions,
        edits: synthesis?.edits,
      },
      tasks,
    }, mask);
    // Keep the retry context and the last completed report intact during preview.
    if (!preview) close();
  }
  async function latest() {
    if (!refresh || refreshing || busy) return;
    setRefreshing(true);
    try {
      if (await refresh()) {
        reset();
      } else setError("简历还没准备好，请稍后再试。");
    } finally {
      setRefreshing(false);
    }
  }
  async function ask(onlyVision=false) {
    if (stale) return latest();
    if (!configured || loadingProfile || saving) return;
    if (role.trim()) {
      setError("请先添加已填写的方向，或清空输入框。");
      return;
    }
    if (
      JSON.stringify(bundle.visual).length >
        pipeline.maxCharacters * 2 ||
      JSON.stringify(packet).length > pipeline.maxCharacters
    ) {
      setError("发送内容过长，已停止。请缩短简历或岗位描述。");
      return;
    }
    const before = tasks;
    let recent:Task[]=[];
    let trace: import("./diagnostics").Trace | undefined;
    let outcome:"结束"|"停止"|"异常"="异常";
    const controller = new AbortController();
    abort.current = controller;
    setBusy(true);
    const started = performance.now();
    setError("");
    try {
      remember(settingsValue,mode);
        skipSummary.current=new AbortController();
        const options={
          models: { text: config, vision },
          visual: true,
          data: bundle,
          sheets: outbound ?? [],
          jd,
          cache: new Map(cache.current),
          retryTransient,
          signal: controller.signal,
          timeout: pipeline.timeoutMs,
          progress: (next:Task[])=>{recent=next;setTasks(next)},
        };
        const response = onlyVision && result ? await retryVisual(result,options) : await reviewDocument(context,options,synthesis ?? previous?.synthesis,skipSummary.current.signal,before);
        controller.signal.throwIfAborted();
        // A restored backup contains a digest, never the original API endpoint.
        if (previous && /^scope:[a-f0-9]{64}$/.test(previous.last.key)) {
          const {key} = reviewSnapshot(facts,response.assessment.r,options.models,privateMode,jd,response.goals);
          const scope = await fingerprint(key).catch(() => undefined);
          controller.signal.throwIfAborted();
          if (scope && previous.last.key === "scope:" + scope)
            setPrevious({...previous,last:{...previous.last,key}});
        }
        outcome="结束";
        cache.current=options.cache;
        recent=response.currentTasks;
        trace=response.assessment.score.qualityTrace;
        prepared.current = null;
        setResult(response);
        setTasks(response.tasks);
        setComments([]);
    } catch {
      if(controller.signal.aborted)outcome="停止";
      setTasks(before);
      setError(
        controller.signal.aborted
          ? "这次评测已停止。准备好后，可以再试一次。"
          : "无法取得评语，请检查模型、地址、密钥和跨域权限。",
      );
    } finally {
      setBusy(false);
      const entry=diagnostic(recent,embedded?"PDF":"编辑器",outcome,performance.now()-started,onlyVision,trace);
      if(outcome==="结束") runLog.current=entry;
      recordDiagnostic(entry);
      elapsedMs.current = (elapsedMs.current ?? 0) + Math.round(performance.now() - started);
    }
  }
  const configured = textCheck.ok && visionCheck.ok;
  const keyHint = checkLabel(textCheck, shared ? undefined : visionCheck);
  // Commit the migration only after the selected configuration passes its probes.
  const savedCurrent = stored?.mode === mode && !stored.needsMigration && stored.settings.shared === settingsValue.shared &&
    savedKey("text") && stored.settings.text.model === config.model &&
    (shared || (savedKey("vision") && stored.settings.vision.model === vision.model));
  // Remembering credentials is independent of provider availability.
  const complete = [config, vision].every(c => c.apiKey.trim() && c.baseUrl.trim() && c.model.trim());
  const changedKey = !savedKey("text") || (!shared && !savedKey("vision"));
  const shouldSave = keepKeys && !loadingProfile && complete && !savedCurrent && (changedKey || configured);
  useEffect(() => {
    if (!shouldSave || saving) return;
    if (editingKey && (editingKey === "text" ? textCheck : visionCheck).pending) return;
    void updateProfile(false);
  }, [shouldSave, saving, editingKey, textCheck.pending, visionCheck.pending, settingsValue]);
  const rememberControl = <label className="oe-remember" title="只建议在私人设备上勾选。取消勾选会清除保存的 Key，本页仍可继续使用。">
    <input type="checkbox" checked={keepKeys} disabled={saving} onChange={e=>{
      setKeepKeys(e.target.checked);
      if (!e.target.checked && stored) void updateProfile(true);
    }}/>
    记住我的 Key，下次还要测评呢
  </label>;
  const comparison = !busy && !stale && previous && result && !previous.scorePending && !result.assessment.scorePending
    ? compare(previous.last, reviewSnapshot(facts,result.assessment.r,{text:config,vision},privateMode,jd,goals))
    : null;
  const passed = comparison?.reviews.filter(item=>item.status==="已通过").length;

  const total = plannedRequests;
  const status = busy ? "评测中 "+Math.min(99,reviewPercent(tasks,total))+"%" :
    tasks.some(blocksScore) ? "重试评测" :
    comments !== null ? "查看报告" : error ? "重试评测" : "";
  useEffect(()=>onStatus?.(status),[status,onStatus]);
  const dismiss = async () => {
    if (saving || (shouldSave && !(await updateProfile(false)))) return;
    if (embedded && advanced) setAdvanced(false);
    else close();
  };
  const content = (
    <dialog
      open={inline || undefined}
      ref={dialog}
      className={progress ? "oe-dialog" : "oe-dialog oe-setup"}
      aria-labelledby="oe-heading"
      onCancel={e=>{e.preventDefault();if(busy)minimize?.();else dismiss()}}
      onKeyDown={(e) => e.stopPropagation()}
    >
      {observing && <small>Omni-Eval Loop 已开启。生成报告时会在本机保存简历文本、提示词与回复，可能含个人信息。</small>}
      {progress ? (
        <ReviewProgress
          kinds={packet.entries.map(e=>e.kind)}
          again={!!previous}
          tone={target.tone ?? "经典"}
          tasks={tasks}
          busy={busy}
          total={total}
          stale={stale}
          onMinimize={minimize}
          onSkipSummary={()=>skipSummary.current?.abort()}
          summary={["已核对 " + reviews.filter(x=>x.state !== "unknown").length + " 项",
            comparison ? scoreChange(previous?.score,result?.assessment.score.total) : "",
            passed ? "上次没通过的检查，这次有 " + passed + " 项通过了" : ""
          ].filter(Boolean).join(" · ")}
          error={error}
          onStop={() => abort.current?.abort()}
          onRetry={()=>ask()}
          onVisionRetry={()=>ask(true)}
          onOpen={()=>launch()}
          onBack={stale ? latest : reset}
          refreshing={refreshing}
        />
      ) : (
        <>
          <div className="oe-head">
            <ReviewEmblem kind="scan"/>
            <div>
              <h2 id="oe-heading">{advanced ? "审阅服务" : "简历评测"}</h2>
            </div>
            <button aria-label="关闭评测" onClick={dismiss}>
              <X size={19} />
            </button>
          </div>
          <div className="oe-body">
            <fieldset disabled={busy || saving || loadingProfile}>
              {advanced && (
                <div className="oe-provider">
                  <small>使用兼容 OpenAI Chat Completions 的接口。共用模型需支持图片输入。</small>
                  <>
                      {modelFields("text")}
                      {modelFields("text", true)}
                      <label className="oe-split-model">
                        <input type="checkbox" checked={!shared}
                          onChange={e => changeSettings({...settingsValue, shared: !e.target.checked})}/>
                        单独配置视觉模型
                      </label>
                      {!shared && <>
                        {modelFields("vision")}
                        {modelFields("vision", true)}
                      </>}
                      <label className="oe-retry-setting">
                        <input type="checkbox" checked={retryTransient} onChange={e=>setRetryTransient(e.target.checked)}/>
                        服务异常或校验失败时自动重试，经历审阅最多重试两次（可能额外计费）
                      </label>
                      {rememberControl}
                      <details className="oe-privacy">
                        <summary>核对将发送的内容 <ChevronDown size={14} /></summary>

                            <label>
                              <input
                                type="checkbox"
                                checked={privateMode}
                                onChange={(e) => {
                                  setPrivateMode(e.target.checked);
                                  reset();
                                }}
                              />{" "}
                              {data.sourceKind === "pdf" ? "尝试遮盖页首与联系方式，照片等信息可能保留，请核对发送预览" : "遮盖页首、常见联系方式与图片"}
                            </label>
                            <p>
                              首次最多 {requestLimit}{" "}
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
                                  ? "截图不可用，请重新打开评测。"
                                  : "正在准备发送预览…"}
                              </p>
                            )}

                        <details>
                          <summary>待发送数据 · {send.length} 字符</summary>
                          <pre>{send}</pre>
                        </details>
                      </details>
                      {keyHint && <small role="status">{shared && textCheck.error || keyHint}</small>}
                    </>
                </div>
              )}
              {!advanced && (
                <>
                  {" "}
                  <div className="oe-stages">
                    <h3>
                      <label htmlFor="oe-stage">求职阶段</label>
                      {target.stage.endsWith("实习") && <small>无实习经历时按项目评估</small>}
                    </h3>
                    <select
                      id="oe-stage"
                      value={target.stage === "实习" ? "日常实习" : target.stage}
                      onChange={(e) => update({ stage: e.target.value })}
                    >
                      {Object.keys(stages)
                        .filter((stage) => stage !== "实习" && stage !== "首次实习")
                        .map((stage) => <option key={stage}>{stage}</option>)}
                    </select>
                  </div>
                  <div className="oe-tone">
                    <h3 id="tone-title">审阅风格 <small>{toneChoices[target.tone ?? "经典"].hint}</small></h3>
                    <div role="group" aria-labelledby="tone-title">
                      {tones.map((tone) => {
                        const { Icon } = toneChoices[tone];
                        return (
                        <button
                          type="button"
                          key={tone}
                          aria-pressed={(target.tone ?? "经典") === tone}
                          onClick={() => update({ tone })}
                        >
                          <Icon size={16} aria-hidden="true"/>{tone}
                        </button>
                        );
                      })}
                    </div>
                  </div>
                  <div className="oe-role-heading">
                    <h3>
                      求职方向 <small>可多选，★ 为主方向</small>
                    </h3>{" "}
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
                      new Set([...roleLabels.keys(), ...target.roles]),
                    ).map((v) => {
                        const selected = target.roles.includes(v),
                          primary = target.roles[0] === v;
                        return (
                          <span className="oe-role" key={v}>
                            <button
                              aria-pressed={selected}
                              onClick={() => toggle(v)}
                            >
                              <span className="oe-check" aria-hidden="true">
                                {selected && <Check size={12} />}
                              </span>
                              {roleLabels.get(v) ?? v}
                            </button>
                            {selected && (
                              <button
                                aria-label={(roleLabels.get(v) ?? v) + "设为主方向"}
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
                  <div className="oe-ai">
                    {!loadingProfile && <>
                      <div className="oe-keys">
                        {keyField("text", shared ? "评测服务" : "简历内容")}
                        {!shared && keyField("vision", "视觉排版")}
                      </div>
                      <div className="oe-service-caption">
                        {rememberControl}
                        {shared && <span role="status" data-connected={textCheck.ok}>
                          {textCheck.ok ? "图文服务已连接" : textCheck.pending ? "正在验证图文能力…" : textCheck.error || "自动试连仅发送测试图"}
                        </span>}
                      </div>
                      {extraControl}
                    </>}
                      {!facts.entries.length && (
                        <p>没有可发送的经历，请补充或检查简历内容。</p>
                      )}
                    </div>
                </>
              )}{" "}
            </fieldset>
            {!advanced && outbound === null && (
              <p role="alert">
                截图不可用，请重新打开评测。
              </p>
            )}
            {error && <p role="alert">{error}</p>}
          </div>
          {advanced ? (
            <div className="oe-foot">
              <button
                type="button"
                className="oe-main"
                disabled={saving}
                onClick={() => {
                  setAdvanced(false);
                  dialog.current?.querySelector(".oe-body")?.scrollTo(0, 0);
                }}
              >
                完成
              </button>
            </div>
          ) : (
            <div className="oe-foot oe-consent">
              {configured && (
                <p className="oe-disclosure">
                  <ShieldCheck size={16} aria-hidden="true" />
                  {prefsId ? "历次报告含原稿截图，保存在此浏览器，可随简历删除。" : "我会守护您的隐私安全，请放心测评"}
                </p>
              )}
                <button
                  className="oe-main"
                  disabled={refreshing || (!stale && (!facts.entries.length || saving || loadingProfile || shouldSave || !configured || !outbound))}
                  onClick={()=>ask()}
                >
                  {stale ? "切换到最新简历" : loadingProfile ? "读取配置中…" : keyHint || (outbound===null ? "请重新打开评测" : !outbound ? "准备原稿…" : "开始测评吧")}
                </button>

            </div>
          )}
        </>
      )}
    </dialog>
  );
  return inline ? content : createPortal(content,document.body);
}
