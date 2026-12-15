import { useState, useRef, useEffect, useId } from "react";
import { createPortal } from "react-dom";
import { Award, X, ChevronLeft, ArrowRight } from "lucide-react";
import { honorIcon } from "./honorIcon.js";
import { tiers, isRareTier } from "./medals";
import { medalId, medalKey, readMedals, markSeen } from "./medalStore";
import "./medalWall.css";

const rules: Record<keyof typeof tiers, string[]> = {
  school: [
    "就读于 985、211、双一流或 QS 2026 前 200 的院校。记得在教育经历里写全校名。",
    "就读于 C9 或 QS 2026 前 50 的院校。以选中的学历记录为准。",
  ],
  grade: [
    "专业前 10% 或 GPA 达到 3.6/4.0。写成「专业排名 8/100」也能识别。",
    "专业前 3% 或 GPA 达到 3.9/4.0。排名和绩点都达标，只算分数更高的那枚。",
  ],
  scholarship: ["获得国家奖学金。直接写出奖项全名就好，获奖多次也只计一次。"],
  work: [
    "写清任职企业、岗位和具体工作。A 档加 0.5 分，S 档加 1 分。特定专业岗位与实际任务都匹配时，可升一档。",
    "在 S+ 企业有具体工作经历，或在指定研究机构参与研发。企业类勋章只取最高一档计分。",
  ],
  code: [
    "有实质改动的 PR 已合并，或承担核心模块贡献且有实现与验证记录。同一仓库取最高档，其余仓库各加 0.5 分，最多再加 1 分。",
    "说明上游维护职责、具体改动和验证依据。仓库热度不计入个人贡献。",
  ],
  star: [
    "你主导的开源项目获得至少 100 Stars。把项目名和 Star 数写在一起，方便识别。",
    "你主导的开源项目获得至少 1,000 Stars。参与他人项目时，仓库星数不算个人成绩。",
  ],
  paper: [
    "论文已发表或被录用。写上发表渠道，以及你在研究中负责的部分。",
    "论文被指定的顶级会议或期刊录用，且你是一作、共同一作或承担了核心研究工作。",
  ],
  cup: [
    "获得国家级竞赛奖项，或在省级竞赛中获得一等奖及以上。",
    "获得 ICPC 亚洲区域赛金牌、Kaggle 金牌等高水平竞赛奖项。",
  ],
  product: [
    "你主导的产品已经上线，有 100 位真实用户、50 月活、5 位付费用户，或有企业客户、实际收入等记录。",
    "你主导的产品已有至少 1 万名真实用户。记得区分用户数和浏览量。",
  ],
  share: [
    "技术文章达到 1 万阅读、技术账号达到 1,000 粉丝，或受邀进行技术分享。",
    "技术内容达到 100 万阅读、账号达到 1 万粉丝，或在指定大型技术大会上演讲。",
  ],
  patent: ["你是已授权专利的发明人之一。写清自己的角色和授权状态。"],
  plan: [
    "完成开源之夏、GSoC、Outreachy 或 LFX Mentorship 等项目，并通过最终考核。",
  ],
};
// Preserve each medal's position across assessments, independent of score order.
const wallOrder: (keyof typeof tiers)[] = [
  "school",
  "grade",
  "scholarship",
  "cup",
  "work",
  "code",
  "star",
  "plan",
  "paper",
  "product",
  "share",
  "patent",
];
const catalog = wallOrder.flatMap((symbol) =>
  tiers[symbol].map(([name, max], i) => ({
    symbol,
    name,
    max,
    rare: isRareTier(symbol, i),
    rule: rules[symbol][i],
  })),
);
const filters = ["全部", "已获得", "未获得", "稀有"];
function Icon({ index, count }: { index: number; count?:number }) {
  const id = useId().replace(/[^a-z0-9]/gi, "");
  const m = catalog[index];
  return (
    <span
      className="mw-icon"
      aria-hidden
      dangerouslySetInnerHTML={{
        __html: honorIcon("wall" + id, m.rare, m.symbol, true, count),
      }}
    />
  );
}
export function MedalWall({
  id,
  dark,
  blocked,
  pending,
  start,
}: {
  id: string;
  dark: boolean;
  blocked: boolean;
  pending: boolean;
  start: () => void;
}) {
  const [wall, setWall] = useState(() => readMedals(id));
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState(0);
  const [selected, select] = useState<number | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const saved = useRef<HTMLButtonElement | null>(null);
  const back = useRef<HTMLButtonElement>(null);
  const [fresh, setFresh] = useState<string[]>([]);
  useEffect(() => {
    const reload = () => setWall(readMedals(id));
    const sync = (e: StorageEvent) => {
      if (!e.key || e.key === medalKey(id)) reload();
    };
    window.addEventListener("omni-medals", reload);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("omni-medals", reload);
      window.removeEventListener("storage", sync);
    };
  }, [id]);
  useEffect(() => {
    if (!open) return;
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, [open]);
  useEffect(() => {
    if (!open) return;
    if (selected !== null) back.current?.focus();
    else saved.current?.focus({ preventScroll: true });
  }, [open, selected]);
  const cards = catalog.map((m, index) => {
    const key = medalId(m);
    const result = wall?.items.find((item) => medalId(item) === key);
    const max = result?.max ?? m.max;
    const value = !result && m.symbol==="work" && !m.rare ? "+0.5～1 分" : max ? "+"+max+" 分" : "仅展示";
    return { ...m, max, value, index, key, result, label: result?.name || m.name };
  });
  const unlocked = cards.filter((m) => m.result);
  const points = unlocked.reduce((n, m) => n + (m.result?.earned || 0), 0);
  const groups = [
    cards,
    unlocked,
    cards.filter((m) => !m.result),
    cards.filter((m) => m.rare),
  ];
  const active = selected === null ? null : cards[selected];
  const higher =
    active &&
    !active.rare &&
    unlocked.find((m) => m.rare && m.symbol === active.symbol);
  const close = () => setOpen(false);
  function review() {
    close();
    requestAnimationFrame(() => start());
  }
  const action = pending
    ? "回到测评"
    : wall
      ? "再测一次"
      : active
        ? "去测评看看"
        : "去测评，点亮勋章";
  const cta = (
    <button
      type="button"
      className="mw-cta"
      disabled={blocked}
      onClick={review}
    >
      {blocked ? "请先回到编辑模式" : action}
      <ArrowRight size={16} />
    </button>
  );
  return (
    <>
      <button
        className="mw-trigger"
        type="button"
        data-lit={!!wall}
        title="我的勋章"
        aria-label="我的勋章"
        aria-haspopup="dialog"
        onClick={() => {
          saved.current = null;
          setFresh(wall?.unread || []);
          markSeen(id);
          setFilter(0);
          select(null);
          setOpen(true);
        }}
      >
        <Award size={20} /><span className="medal-label">我的勋章</span>
        {!!wall?.unread.length && <i aria-label="有新勋章" />}
      </button>
      {open &&
        createPortal(
          <dialog
            ref={dialog}
            className={"mw" + (dark ? " mw-dark" : "")}
            aria-labelledby="mw-title"
            onCancel={(e) => {
              e.preventDefault();
              active ? select(null) : close();
            }}
            onClick={(e) => {
              if (e.target === dialog.current) {
                const rect = dialog.current.getBoundingClientRect();
                if (
                  e.clientX < rect.left ||
                  e.clientX > rect.right ||
                  e.clientY < rect.top ||
                  e.clientY > rect.bottom
                )
                  close();
              }
            }}
          >
            <div className="mw-header">
              <h2 id="mw-title">我的勋章</h2>
              <button className="mw-x" aria-label="关闭勋章墙" onClick={close}>
                <X size={21} />
              </button>
            </div>
            <div hidden={!!active}>
              <div className="mw-top">
                <div>
                  <strong>
                    已点亮 {unlocked.length} <small>/ {catalog.length}</small>
                  </strong>
                  {wall && (
                    <span>
                      稀有 {unlocked.filter((m) => m.rare).length} 枚　附加分 +
                      {points}
                    </span>
                  )}
                  <p>
                    {pending
                      ? "测评正在进行，完成后回来看看吧。"
                      : !wall
                        ? "你的第一枚勋章，会藏在哪段经历里？"
                        : wall.sample
                          ? "这是示例成绩。换上自己的经历，再来试试吧。"
                          : !unlocked.length
                            ? "这次还没点亮勋章。先看看条件，也许你只是漏写了一个成果。"
                            : fresh.length
                              ? "这次新点亮了 " +
                                fresh.length +
                                " 枚，快看看是哪几枚。"
                              : "上次测评点亮了这些勋章。最近有新成果？写进简历再来试试。"}
                  </p>
                </div>
                {cta}
              </div>
              <div className="mw-tabs" role="group" aria-label="筛选勋章">
                {filters.map((t, i) => (
                  <button
                    key={t}
                    aria-pressed={i === filter}
                    onClick={() => {
                      setFilter(i);
                      saved.current = null;
                      dialog.current?.querySelector(".mw-grid")?.scrollTo(0, 0);
                    }}
                  >
                    {t} <small>{groups[i].length}</small>
                  </button>
                ))}
              </div>
              <div className="mw-grid">
                {groups[filter].map((m) => (
                  <button
                    className="mw-card"
                    key={m.key}
                    data-earned={!!m.result}
                    aria-label={m.label + (m.result ? "，已获得" : "，未获得") + (m.result?.count ? " ×"+m.result.count : "")}
                    onClick={(e) => {
                      saved.current = e.currentTarget;
                      select(m.index);
                    }}
                  >
                    <Icon index={m.index} count={m.result?.count} />
                    <b>{m.label}</b>
                    <small>
                      {m.rare ? "稀有" : "普通"} · {m.value}
                    </small>
                    {fresh.includes(m.key) && <em>新</em>}
                  </button>
                ))}
                {!groups[filter].length && (
                  <p>
                    {filter === 1
                      ? "这里等着你的第一枚勋章。点「全部」看看从哪枚开始吧。"
                      : "这份简历已经点亮了所有勋章。"}
                  </p>
                )}
              </div>
              <div className="mw-note">
                点开勋章看看怎么获得。附加能力最多加 12 分。
              </div>
            </div>
            {active && (
              <div className="mw-detail">
                <button
                  ref={back}
                  className="mw-back"
                  onClick={() => select(null)}
                >
                  <ChevronLeft size={17} />
                  返回勋章墙
                </button>
                <Icon index={active.index} count={active.result?.count} />
                <h3>{active.label}</h3>
                <span>
                  {active.rare ? "稀有勋章" : "普通勋章"} ·{" "}
                  {active.result ? "已获得" : higher ? "已升级" : "未获得"} · {active.value}
                </span>
                <p>{active.rule}</p>
                {active.result?.count && <p>{active.symbol==="code" ? "来自 "+active.result.count+" 个仓库，同一仓库只计最高职责。" : "共获得 "+active.result.count+" 次，同类只加一次分。"}</p>}
                {active.result && active.result.earned !== active.max && (
                  <p>
                    附加分已达上限，这枚实际计入 {active.result.earned} 分。
                  </p>
                )}
                {active.result?.upgrade && (
                  <aside>{active.result.upgrade}</aside>
                )}
                {higher && (
                  <aside>
                    你已经点亮了「{higher.label}」，按更高的档位加分。
                  </aside>
                )}
                {!active.result && !higher && (
                  <p>
                    {wall
                      ? "已经做到了？把这段经历写进简历，再测一次吧。"
                      : "这段经历写进简历了吗？说不定这枚勋章已经在等你了。"}
                  </p>
                )}
                {cta}
              </div>
            )}
          </dialog>,
          document.body,
        )}
    </>
  );
}
