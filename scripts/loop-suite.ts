import { pipeline } from "../src/eval/registry";
import { scoreReport } from "../src/eval/competition";
import { parseJD } from "../src/eval/profiles";
import type { Facts } from "../src/eval/engine";

export function suite() {
  const evidence =
    "针对热点读取瓶颈，基于 Redis 实现缓存，单机压测 200 并发连接，P95 延迟为 50 ms。";
  const project = {
    title: "预约系统",
    group: "项目",
    id: "p",
    points: [evidence],
  };
  const intern = {
    title: "示例公司",
    group: "实习",
    id: "j",
    points: ["参与后台接口开发。"],
  };
  const facts: Facts = {
    entries: [project],
    skills: "",
    layout: [],
    contact: true,
    placeholders: 0,
    bodyPt: 10,
    lineRatio: 1.5,
    boldRatio: 12,
    dateErrors: 0,
    stable: true,
  };
  function run(
    id: string,
    patch: Partial<Facts> = {},
    role = "后端开发",
    tone: "经典" | "mean" = "经典",
  ) {
    const f = { ...facts, ...patch };
    const r = pipeline.evaluate(f, {
      stage: "日常实习",
      roles: [role],
      tone,
      needs: parseJD(role === "后端开发" ? "熟悉 Redis" : "具备科研能力"),
    });
    const score = scoreReport(r, f);
    return {
      id,
      total: score.total,
      raw: score.raw,
      coverage: r.coverage,
      blockers: r.blockers,
      groups: score.groups.map((g) => [g.label, g.earned, g.weight]),
    };
  }
  const generic = { entries: [{ ...project, points: ["负责开发接口。"] }] };
  const strong = run("verified-project"),
    basic = run("basic", generic),
    stuffed = run("keyword-stuffing", {
      ...generic,
      skills: "Redis ".repeat(40),
    });
  const strict = run("mean", {}, "后端开发", "mean");
  const weak = run("first-internship", { entries: [project, intern] });
  const advanced = run("verified-internship", {
    entries: [
      project,
      {
        ...intern,
        points: [
          "独立负责订单重试，基于 Redis 实现幂等校验，复现重复提交后通过回归测试并上线。",
        ],
      },
    ],
  });
  const research = run(
    "research",
    {
      entries: [
        {
          ...project,
          group: "科研",
          title: "图分类实验",
          points: [
            "负责复现图分类模型，在同一测试集完成消融实验，论文已投稿。",
          ],
        },
      ],
    },
    "科研",
  );
  const cases = [strong, basic, stuffed, strict, weak, advanced, research];
  const checks = {
    scoresAvailable: cases.every((c) => Number.isFinite(c.total)),
    toneStable:
      strict.total === strong.total &&
      JSON.stringify(strict.groups) === JSON.stringify(strong.groups),
    noKeywordCredit: basic.coverage === stuffed.coverage,
    practiceRecognized: (strong.coverage ?? 0) > (basic.coverage ?? 0),
    strongerInternship: (advanced.total ?? 0) >= (weak.total ?? 0),
  };
  return {
    cases,
    checks,
    failed: Object.keys(checks).filter(
      (k) => !checks[k as keyof typeof checks],
    ),
    firstInternshipDelta:
      weak.total === null || strong.total === null
        ? null
        : Number((weak.total - strong.total).toFixed(1)),
  };
}
