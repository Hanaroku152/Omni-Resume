// @vitest-environment node
import { expect, it } from "vitest";
import { evaluate, type Facts } from "./engine";
import { scoreReport } from "./competition";
import { trackFor } from "./practice";
import { careerPlan } from "./career";
import type { WorkRecord } from "./experience";
import { candidateProfile } from "./candidate";
const pairs = [
  ["Agent 开发", "人工智能"],
  ["后端开发", "网络工程"],
  ["前端开发", "数字媒体技术"],
  ["AI Infra", "微电子科学与工程"],
  ["推荐算法", "统计学"],
  ["测试开发", "测控技术与仪器"],
  ["大模型算法", "数学与应用数学"],
];
function fixture(role: string, major: string) {
  const target = { roles: [role], stage: "日常实习", needs: [] };
  const facts: Facts = {
    entries: [
      "负责消息重试，使用幂等键避免重复投递。",
      "负责设计任务恢复，使用日志回放验证状态。",
      "负责实现查询接口，按主键分页。",
    ].map((point, i) => ({
      group: "实习经历",
      title: "团队" + i,
      id: String(i),
      points: [point],
    })),
    education: "示例大学（985） " + major + " 本科 2024.09 - 2028.06",
    contact: true,
    skills: "",
    layout: [],
    placeholders: 0,
    bodyPt: 11,
    lineRatio: 1.6,
    boldRatio: 10,
    dateErrors: 0,
    stable: true,
  };
  return { target, facts, r: evaluate(facts, target) };
}
it.each(pairs)("%s 教育明细、投递窗口与岗位追问一致", (role, major) => {
  const { r, facts } = fixture(role, major);
  const score = scoreReport(r, facts, false, {}, new Date(2026, 11, 16));
  const edu = score.groups[2];
  expect(edu).toMatchObject({ score: 94, adjustment: -0.3, ceiling: 150 });
  expect(edu.lines[1].summary).toContain("很对口");
  expect(score.career?.room).toBe(false);
  expect(score.career?.steps.join("")).toContain("2027 年 3 月");
  expect(score.career?.steps.join("")).toContain(trackFor(role)!.question);
  expect(score.routes.some((x) => x.kind === "placement")).toBe(false);
  expect(score.scenarios[3].scores[0]).toBe(score.scenarios[0].scores[0]);
  const cross = fixture(role, "环境工程");
  expect(scoreReport(cross.r, cross.facts).groups[2].score!).toBeLessThan(
    edu.score!,
  );
  expect(scoreReport(cross.r, cross.facts).groups[0].score).toEqual(
    score.groups[0].score,
  );
});
it("多段经验看职责和相关性，充足时间也不重复刷同类实习", () => {
  const { r, facts, target } = fixture("后端开发", "软件工程");
  const profile = candidateProfile(
    target,
    facts.education!,
    {},
    new Date(2026, 8, 15),
  );
  const jobs = facts.entries.map(
    (e, i) =>
      ({
        title: e.title,
        type: "实习",
        owned: true,
        relevant: i === 1,
        match: 16,
        quality: 30,
      }) as WorkRecord,
  );
  const plan = (list: WorkRecord[]) =>
    careerPlan(
      r,
      list,
      [{ name: "后端开发", coverage: 80, abilities: [] }],
      facts.education!,
      {},
      new Date(),
      profile,
    );
  expect(plan(jobs)).toMatchObject({ room: false, depth: true });
  expect(plan(jobs).decision).toContain("团队1");
  expect(plan(jobs.slice(1, 2)).title).toContain("第二段");
  expect(plan(jobs.map((j) => ({ ...j, relevant: false }))).room).toBe(true);
});
it("日常实习只在能推断对应届别时切换到暑期准备", () => {
  const { target, facts } = fixture("前端开发", "软件工程");
  const profile = (source: string, m: number) =>
    candidateProfile(target, source, {}, new Date(2026, m - 1, 16));
  expect(profile(facts.education!, 10).room).toBe(true);
  expect(profile(facts.education!, 11).room).toBe(false);
  expect(profile("示例大学 本科", 12).graduation).toBe("");
  expect(profile("本科 2025.09 - 2029.06", 12).schedule.label).toBe("日常实习");
});

it("选择岗位证据优先于通用质量，校招窗口不被日常实习覆盖", () => {
  const { r, target, facts } = fixture("Agent 开发", "软件工程");
  const jobs = [
    { title: "基础服务", match: 22, quality: 36, skills: ["可靠性"] },
    { title: "助手平台", match: 25, quality: 26, skills: ["工具调用"] },
  ].map(
    (j) => ({ ...j, type: "实习", owned: true, relevant: true }) as WorkRecord,
  );
  const plan = careerPlan(
    r,
    jobs,
    [
      {
        name: "Agent 开发",
        coverage: 85,
        abilities: [{ name: "工具调用", level: 0.75 }],
      },
    ],
    facts.education!,
    {},
    new Date(2026, 11, 16),
  );
  expect(plan.decision).toContain("助手平台");
  expect(
    candidateProfile(
      target,
      "本科 2023.09 - 2027.06",
      {},
      new Date(2026, 8, 16),
    ).schedule.label,
  ).toBe("秋招集中投递期");
});
it("院校名称中的专业词不覆盖实际专业，跨方向时主方向决定匹配", () => {
  const one = fixture("AI Infra", "微电子科学与工程");
  const two = fixture("前端开发", "微电子科学与工程");
  expect(scoreReport(one.r, one.facts).groups[2].score!).toBeGreaterThan(
    scoreReport(two.r, two.facts).groups[2].score!,
  );
  const school = scoreReport(one.r, {
    ...one.facts,
    education: "西安电子科技大学 统计学 本科",
  }).groups[2];
  expect(school.lines[0].reason).toContain("211");
  expect(school.lines[1].reason).toBe("统计学");
});

it.each(pairs)("%s 暑期投递前与实际交付分开，视觉建议当天可调整", (role, major) => {
  const { facts, target } = fixture(role,major);
  facts.entries=facts.entries.slice(0,1);
  facts.boldRatio=48;
  const r=evaluate(facts,target);
  r.checks.push({...r.checks[0],id:"M3",state:"partial",note:"精简加粗"});
  const day=new Date(2026,11,16);
  const s=scoreReport(r,facts,false,{},day);
  expect(s.career?.room).toBe(false);
  expect(s.career?.summerPlacement).toBe(true);
  expect(s.scenarios[1].scores[0]).toEqual(s.scenarios[0].scores[0]);
  expect(s.scenarios[3].scores[0]).toBeGreaterThan(s.scenarios[0].scores[0]!);
  expect(s.scenarios[1].scores[6]).toBeGreaterThan(s.scenarios[0].scores[6]!);
  expect(s.scenarios[1].scores[6]).toBe(100);
  expect(scoreReport(r,facts,false,{availability:"limited"},day).career?.summerPlacement).toBe(false);
});
