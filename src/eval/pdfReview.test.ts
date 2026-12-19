import { expect, it } from "vitest";
import { pdfDocument, type PdfPage } from "../pdfLayout";
import { evaluate, type Facts } from "./engine";
import { grade } from "./grade";
import { scoreReport } from "./competition";
import { substantiated } from "./claims";
import { issueGroups } from "./proofAdvice";
import { missingBenchmarkContext } from "./evidenceSignals";
import { parseJD } from "./profiles";
import { samePerson } from "./pdfHistory";

it("PDF 同名需有共同正文或联系方式，显式冲突时不继承旧报告",()=>{
  const lines=(...text:string[])=>new Map(text.map((s,i)=>[String(i),s]));
  const work="实现异步任务失败后的重试和补偿机制";
  const first=lines("示例同学",work);
  expect(samePerson(first,lines("示例同学","整理上传文件"),"示例同学","示例同学")).toBe(false);
  expect(samePerson(first,lines("示例同学",work),"示例同学","示例同学")).toBe(true);
  expect(samePerson(lines("a@example.test",work),lines("b@example.test",work),"同名","同名")).toBe(false);
});

const target = { roles: ["AI Infra"], stage: "日常实习", needs: [] };
const sample: PdfPage = {
  width: 600,
  height: 840,
  image: "",
  runs: [
    "示例同学",
    "demo@example.com",
    "教育背景",
    "示例大学 2024.09 - 2028.06",
    "实习经历",
    "示例科技有限公司 推理系统开发实习",
    "sample/engine 2025.04 - 2025.07｜12k Stars",
    "• 负责实现推理调度，按时延模型分配 Token 预算，在 H100 的 4 路和",
    "8 路并发测试中，吞吐升12%，耗时降8%。",
    "开源经历",
    "example/compute 2025.03 - 至今｜42k Stars",
    "作为核心贡献者，负责上游开发。",
    "• 基于读租约设计按需拉取，规避跨机显存写冲突，单次 RPC 耗时降15%。",
    "荣誉与社区贡献",
    "• 开源之夏项目已结项。",
  ].map((text, i) => ({
    text,
    x: i === 8 ? 50 : 32,
    y: 20 + i * 16,
    w: 450,
    h: i === 8 ? 7 : 11,
  })),
};
const input = pdfDocument("demo.pdf", [sample]);
it.each(["","• "])("PDF 无独立标题的项目正文保留原稿坐标 %s",prefix=>{
  const body = "独立开发订单服务，基于 Kafka 实现异步投递。";
  const runs = ["示例同学","项目经历",prefix+body,"技能清单"].map((text,i)=>({
    text,x:32,y:20+i*20,w:320,h:11,
  }));
  const doc = pdfDocument("example.pdf",[{...sample,runs}]);
  const entry = doc.facts.entries[0];
  expect(entry?.points[0]).toContain(body);
  expect(doc.originals.get(entry.pointIds![0])).toContain(body);
  expect(entry.pointRows).toEqual([1]);
});
const run = (facts: Facts) => evaluate(facts, target);
const facts = input.facts;
const base = run(facts);
const score = scoreReport(base, facts);
it("双行单位与岗位合成一段，内部小标题不拆出空经历", () => {
  const rows = [
    "实习经历",
    "示例科技 ｜ 数据组",
    "数据开发 ｜ 2025.01 — 2025.05",
    "个人职责：维护统计服务。",
    "报表生成",
    "• 实现日报生成。",
    "示例科技 ｜ 研发组",
    "开发实习 ｜ 2025.07 — 至今",
    "接口优化",
    "• 优化列表分页。",
  ];
  const page = { ...sample, runs: rows.map((text,i) => ({
    text, x: text.includes("｜") ? 70 : 32, y: 20 + i * 14,
    w: 230, h: 10, bold: [1,4,6,8].includes(i),
  })) };
  const {entries} = pdfDocument("test.pdf", [page]).facts;
  expect(entries).toHaveLength(2);
  expect(entries[0].heading).toContain("数据开发");
  expect(entries[0].points).toContain("报表生成");
  expect(entries[1].heading).toContain("研发组");
  expect(entries[1].points).toContain("接口优化");
  expect(entries[1].points).not.toContain("报表生成");
});
it("企业与仓库子标题不拆分，开源结项也不属于最后一个仓库", () => {
  expect(input.data.sections).toEqual([
    "教育背景",
    "实习经历",
    "开源经历",
    "荣誉与社区贡献",
  ]);
  expect(base.kinds).toEqual(["工作实践", "开源贡献"]);
  expect(facts.entries[0].heading).toContain("sample/engine");
  expect(facts.entries[0].pointRows).toEqual([2]);
  expect(facts.entries[1].points).toHaveLength(2);
  expect(
    score.extra?.lines.find((l) => l.name === "开源计划结项")?.reason,
  ).toContain("结项");
  expect(base.checks.find((c) => c.id === "A4")?.state).toBe("pass");
});
it("正常 PDF 可评，低可信页面不虚构视觉分，未完成和空经历仍不出总分", () => {
  expect(score.total).toBeGreaterThan(0);
  expect(score.scenarios[0].total).toBe(score.total);
  expect(score.career).toBeDefined();
  const scan = pdfDocument("scan.pdf", [{ ...sample, confidence: 80 }]).facts;
  const scanned = scoreReport(run(scan), scan);
  expect(scanned.groups.find((g) => g.label === "视觉排版")?.score).toBeNull();
  expect(scanned.total).toBeGreaterThan(0);
  expect(grade(base, true).total).toBeNull();
  expect(grade(run({ ...facts, entries: [] })).total).toBeNull();
  expect(
    grade(run({ ...facts, pdfSource: false, stable: false })).total,
  ).toBeNull();
});
it("技术行动、量化结果与可靠性验证分开判断", () => {
  for (const [id, entry] of [
    ["B3", 0],
    ["C1", 0],
    ["C3", 0],
    ["B4", 1],
    ["C1", 1],
  ] as const)
    expect(
      base.checks.find((c) => c.id === id && c.entry === entry)?.state,
      id,
    ).toBe("pass");
  expect(score.directions[0].applied).toContain("可靠性");
  expect(score.directions[0].verified).not.toContain("可靠性");
  expect(score.directions[0].specialties).toContain("显存管理");
  expect(parseJD("需要 CUDA 和 RDMA")).toEqual([
    { label: "CUDA", bonus: false },
    { label: "RDMA", bonus: false },
  ]);
});
it("上游仓库不因星数高被当成个人作品，角色声明不代替交付和合并记录", () => {
  function oss(stars: number) {
    const doc = pdfDocument("upstream.pdf", [
      {
        ...sample,
        runs: sample.runs.map((r) => ({
          ...r,
          text: r.text.replace("42k Stars", stars + " Stars"),
        })),
      },
    ]);
    return scoreReport(run(doc.facts), doc.facts).extra?.lines.find(
      (l) => l.symbol === "code" || l.symbol === "star",
    );
  }
  expect(oss(100000)?.earned).toBe(oss(1)?.earned);
  expect(oss(1)).toBeUndefined();
});
it("只采信已经发生的指标变化，分布式计算不自动等于并发写入", () => {
  expect(substantiated("带宽升8.5%")).toBe(true);
  expect(substantiated("预计带宽升8.5%")).toBe(false);
  expect(substantiated("耗时未降8%")).toBe(false);
  const r = run({
    ...facts,
    entries: [
      {
        ...facts.entries[0],
        points: ["设计分布式推理调度，按空闲容量分配任务。"],
      },
    ],
  });
  expect(r.checks.find((c) => c.id === "B4")?.state).toBe("na");
});
it("同一测试已写明环境和负载时不再追问，其他条件和对照建议保留", () => {
  const source = "在 4×A100 上进行 16 路并发测试，吞吐升12%。";
  const item = {
    type: "AI" as const,
    quote: "吞吐升12%",
    title: "核对测量条件",
    body: "未说明运行环境。",
  };
  expect(issueGroups([item], source)).toHaveLength(0);
  expect(
    issueGroups([{ ...item, body: "请说明对照版本。" }], source),
  ).toHaveLength(1);
  expect(issueGroups([item], "吞吐升12%。另一项用 A100。")).toHaveLength(1);
  expect(missingBenchmarkContext("高并发 P99 降到 40ms")).toContain("运行环境");
});
