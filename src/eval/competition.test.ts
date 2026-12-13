import { performanceScore } from "./abilityScale";
import { standing } from "./standing";
import { weightsFor } from "./competitionPolicy";
import { placement, paperSignals } from "./research";
import { it, expect } from "vitest";
import { compositeScore, normalizedTotal, scoreReport } from "./competition";
import { evaluate, type Facts } from "./engine";
import { parseJD, type Target } from "./profiles";
const work = {
  title: "腾讯 | 企业微信",
  id: "1",
  group: "实习",
  points: [
    "负责核心链路，为解决并发写入冲突，基于 Redis 实现版本校验和重试。完成回归测试并上线。",
  ],
};
const f: Facts = {
  entries: [work],
  education: "天津大学（985工程）软件工程 本科",
  awards: "20XX 某竞赛 X 等奖",
  skills: "",
  contact: true,
  layout: [],
  placeholders: 0,
  bodyPt: 10,
  lineRatio: 1.5,
  boldRatio: 12,
  dateErrors: 0,
  stable: true,
};
const target: Target = {
  stage: "实习",
  roles: ["后端开发", "Agent 开发"],
  needs: parseJD("Java 或 Go，具备 Redis 经验优先"),
};
function run(change: Partial<Facts> = {}, options: Partial<Target> = {}) {
  const facts = { ...f, ...change };
  return scoreReport(evaluate(facts, { ...target, ...options }), facts);
}
it("分开计算必备与加分，技能栏不冒充实践", () => {
  const match = run().groups[5];
  expect(match.lines.map((l) => l.max)).toEqual([8, 5, 2]);
  expect(match.lines[0].earned).toBe(0);
  expect(match.lines[2].earned).toBe(2);
  const no = run({
    entries: [
      { ...work, points: ["负责消息推送，在上游发生故障时自动重试。"] },
    ],
    skills: "Redis",
  });
  expect(no.groups[5].lines[2].earned).toBe(0);
  expect(run({}, { needs: [] }).groups[5].lines[0].max).toBe(15);
});
it("切换阶段，核心分值和分母一致，重复实习不增分", () => {
  for (const stage of [
    "实习",
    "日常实习",
    "暑期实习",
    "首次实习",
    "社招",
    "应届校招",
    "转岗",
  ]) {
    const result = run({}, { stage });
    expect(result.denominator).toBe(100);
    expect(result.groups).toHaveLength(8);
    expect(
      result.groups.every((g) => g.earned >= 0 && g.earned <= g.weight),
    ).toBe(true);
    expect(result.groups[0].weight).toBe(weightsFor({ ...target, stage })[0]);
  }
  expect(run({ entries: [work, { ...work, id: "2" }] }).groups[0]).toEqual(
    run().groups[0],
  );
});
it("未知学校不定档，模板荣誉不加分，允许关闭", () => {
  expect(run().groups[3].lines[0].earned).toBe(5);
  expect(run({ education: "未知学校 本科" }).groups[3].lines[0].max).toBe(0);
  expect(run({}, { school: false }).groups[3].lines[0].max).toBe(0);
  expect(run().extra).toBeNull();
  expect(run({ awards: "全国一等奖\n全国一等奖" }).extra?.earned).toBe(3.4);
});
it("个人项目不重复计算开发，PR 不推断合并", () => {
  const project = {
    ...work,
    title: "项目 | 个人开源（100+ Stars）",
    group: "项目",
  };
  expect(run({ entries: [project] }).extra?.earned).toBe(1.7);
  const pr = {
    ...project,
    title: "仓库 | 社区贡献",
    points: ["修复表格导出错误，提交 PR #123，未合并"],
  };
  const x = run({ entries: [pr] });
  expect(x.groups[1].earned).toBe(0);
  expect(x.extra!.lines[0].parts?.[0].parts?.[1].earned).toBe(1);
});
it("判定通过的排版检查不因小数分配扣分", () => {
  const layout = run().groups[7];
  for (const line of layout.lines) expect(line.earned).toBe(line.max);
});

it("封面总分在半分处向上取整", () => {
  expect(
    normalizedTotal(
      [39.6, 17.9].map((earned) => ({ earned })),
      100,
    ),
  ).toBe(58);
});

it("科研随岗位变化，工程岗论文只走加分", () => {
  const weight = (name: string) => run({}, { roles: [name] }).groups[4].weight;
  expect(weight("后端开发")).toBe(0);
  expect(weight("推荐算法")).toBe(20);
  expect(weight("科研岗位")).toBe(35);
  const paper = {
    ...work,
    title: "第一作者 · 已投稿，未录用",
    group: "科研论文",
    points: ["提出新的检索方法，负责对照实验并公开代码"],
  };
  expect(paperSignals(paper, true).status).toBe("审稿中");
  expect(
    run({ entries: [paper] }, { roles: ["科研岗位"] }).groups[4].earned,
  ).toBeGreaterThan(0);
  expect(placement({ ...work, title: "2025.07-2025.08" })).toBe("");
  expect(placement({ ...work, title: "暑期实习" })).toBe("暑期实习");
  expect(placement({ ...work, title: "日常实习" })).toBe("日常实习");
});
it("审阅人格改变主观证据要求，保留客观分数", () => {
  const sample = {
    entries: [
      {
        ...work,
        group: "项目",
        points: ["负责开发查询服务，基于 Redis 实现数据缓存，完成接口验收。"],
      },
    ],
  };
  const [soft, classic, strict] = (["幼师", "经典", "mean"] as const).map(
    (tone) => run(sample, { tone }),
  );
  expect(soft.groups[1].earned).toBeGreaterThan(classic.groups[1].earned);
  expect(classic.groups[2].earned).toBeGreaterThan(strict.groups[2].earned);
  for (const index of [3, 4, 5, 7]) {
    expect(soft.groups[index]).toEqual(strict.groups[index]);
    expect(classic.groups[index]).toEqual(strict.groups[index]);
  }
});

it("多个未确认合并的贡献不能累加到满分", () => {
  const entries = [1, 2, 3].map((i) => ({
    ...work,
    group: "开源",
    title: "仓库" + i + " | 社区贡献",
    points: ["修复核心模块，提交 PR #" + i + "，未合并"],
  }));
  const score = run({ entries }).extra!.score;
  expect(score).toBeGreaterThan(0);
  expect(score).toBeLessThan(50);
});

it("首次实习没有实习轴，校招和算法岗保留必需轴", () => {
  const facts = { entries: [{ ...work, group: "项目", title: "课程项目" }] };
  const labels = (stage: string, role: string) =>
    run(facts, { stage, roles: [role] })
      .groups.filter((g) => g.score !== null)
      .map((g) => g.label);
  expect(labels("首次实习", "后端开发")).toHaveLength(6);
  expect(labels("首次实习", "后端开发")).not.toContain("实习与工作");
  expect(run(facts, { stage: "应届校招" }).groups[0]).toMatchObject({
    weight: 30,
    score: 0,
  });
  expect(
    run(facts, { stage: "首次实习", roles: ["推荐算法"] }).groups[4],
  ).toMatchObject({ weight: 20, score: 0 });
  expect(labels("应届校招", "推荐算法")).toHaveLength(8);
  for (const stage of [
    "首次实习",
    "日常实习",
    "暑期实习",
    "应届校招",
    "社招",
    "转岗",
  ])
    for (const role of ["后端开发", "推荐算法", "科研岗位"]) {
      const weights = weightsFor({ ...target, stage, roles: [role] });
      expect(weights.reduce((a, b) => a + b)).toBe(100);
      expect(Math.min(...weights)).toBeGreaterThanOrEqual(0);
    }
});
it("论文不重复计分，额外成果只加不减且共用上限", () => {
  const paper = {
    ...work,
    id: "p",
    title: "第一作者 · 已发表",
    group: "科研论文",
    points: ["提出检索优化方法，负责对照实验并公开代码"],
  };
  const en = run({ entries: [work, paper] });
  expect(en.extra?.lines.map((l) => l.name)).toEqual(["科研论文"]);
  expect(en.groups[4].score).toBeNull();
  expect(
    run({ entries: [work, paper] }, { roles: ["推荐算法"] }).extra,
  ).toBeNull();
  const entries = [
    work,
    paper,
    ...[1, 2].map((i) => ({
      ...work,
      id: "c" + i,
      title: "仓库" + i + " | 社区贡献",
      group: "开源",
      points: ["修复核心模块，持续维护，PR #" + i + "已合并"],
    })),
  ];
  const rich = run({
    entries,
    awards: "全国一等奖",
    distinctions: ["获得发明专利授权", "技术大会受邀主讲"],
  });
  expect(rich.extra?.earned).toBe(12);
  expect(rich.extra?.lines).toHaveLength(5);
  expect(rich.raw).toBe(compositeScore(rich.core!, 12));
  expect(rich.total).toBe(65);
  expect(
    run({ distinctions: ["计划申请发明专利", "技术大会参会"] }).extra,
  ).toBeNull();
  expect(run({ awards: "全国一等奖" }).core).toBe(run().core);
  expect(run({ awards: "全国一等奖" }).total).toBe(
    compositeScore(run().core!, 3.4),
  );
});

it("定位只读取最终分，缺分不估算，不能输出前零", () => {
  expect(standing(null)).toBeNull();
  expect(standing(65)?.percentile).toBe(50);
  expect(standing(77)?.percentile).toBeCloseTo(84.13, 2);
  expect(standing(93)?.position).toBe("约前 1%");
  expect(standing(100)?.position).toBe("约前 0.2%");
  for (let i = 1; i <= 100; i++)
    expect(standing(i)!.percentile).toBeGreaterThanOrEqual(
      standing(i - 1)!.percentile,
    );
  const result = run({ placeholders: 2 });
  expect(result.standing).toEqual(standing(result.total));
});

it("九档竞争力按未取整的百分位定性", () => {
  for (const [score, level] of [
    [0, "基础竞争力不足"],
    [46, "竞争力偏弱"],
    [57, "竞争优势尚不明显"],
    [65, "具备一定竞争力"],
    [74, "竞争力较强"],
    [81, "竞争力突出"],
    [88, "竞争力卓越"],
    [93, "具备顶尖竞争力"],
    [96, "极具竞争力"],
  ] as const) {
    expect(standing(score)?.level).toBe(level);
    expect(standing(score - 1)?.level).not.toBe(level);
  }
  expect(standing(81)?.position).toBe("约前 9%");
});
it("画像只认实际任务，附加分不进入主维度", () => {
  const sample = run({
    entries: [
      work,
      {
        ...work,
        id: "2",
        group: "项目",
        points: ["设计工作流编排并实现工具调用"],
      },
    ],
    awards: "全国一等奖",
  });
  expect(sample.portrait).toEqual({ label: "跨域融合型", entries: [0, 1] });
  expect(sample.extra?.earned).toBe(3.4);
  expect(sample.groups.map((g) => g.label)).not.toContain("附加分");
  expect(sample.standing).toEqual(standing(sample.total));
  expect(
    run({
      entries: [{ ...work, points: ["计划实现工具调用，准备开发服务端接口"] }],
    }).portrait,
  ).toBeNull();
});

it("单项150分按递减曲线折算，不影响附加分", () => {
  expect(
    [40, 60, 80, 90, 100, 110, 120, 130, 150].map(performanceScore),
  ).toEqual([40, 60, 80, 88, 93, 96, 98, 99, 100]);
  for (let n = 1; n <= 150; n++)
    expect(performanceScore(n)).toBeGreaterThan(performanceScore(n - 1));
  const elite = run({
    education: "清华大学 985 计算机科学与技术 博士 专业前1%",
  });
  expect(elite.groups[3]).toMatchObject({ score: 150, earned: 10 });
  expect(run().groups[3].score).toBe(105);
  expect(run({}, { school: false }).groups[3].score).toBeLessThan(100);
});
it("突破需要同一任务的验证和取舍，计划与公司名称不能替代成果", () => {
  const text =
    "主导设计核心链路，为解决高并发写入冲突，基于 Redis 实现消息队列与幂等重试，将逐条写入改为异步批量写入。通过故障注入及压测，线上延迟由 100ms 降至 20ms，完成回归测试并上线，覆盖 3 个团队。";
  const strong = run({ entries: [{ ...work, points: [text] }] });
  expect(strong.groups[2].score).toBeGreaterThan(100);
  expect(strong.groups[0].score).toBeGreaterThan(100);
  const planned = run({
    entries: [{ ...work, points: ["计划实现并发处理，准备上线"] }],
  });
  expect(planned.groups[0].score!).toBeLessThanOrEqual(100);
  expect(planned.groups[2].score!).toBeLessThanOrEqual(100);
});

it("工作按实际岗位、公司、目标和阶段分层，三段强相关实习可突破130", () => {
  const entries = ["腾讯 | WXG", "快手 | 商业化", "字节跳动 | TikTok"].map(
    (heading, i) => ({
      ...work,
      id: "firm" + i,
      title: heading.split(" | ")[0],
      heading: heading + " | 后端开发实习生",
      points: [
        [
          "负责支付核心链路高并发接口，设计异步队列，基于 Redis 实现幂等重试，通过回归测试并上线，延迟降低 20%。",
          "独立开发广告推荐排序接口，为解决多实例冲突改为异步队列，通过压测并上线，吞吐提高 30%。",
          "主导消息核心链路的分布式存储接口，基于 MySQL 实现分片与异常恢复，通过故障注入验证并上线，延迟降低 60%。",
        ][i],
      ],
    }),
  );
  const score = (list: typeof entries, stage = "日常实习", role = "后端开发") =>
    run({ entries: list }, { stage, roles: [role], needs: [] }).groups[0]
      .score!;
  const three = score(entries),
    two = score(entries.slice(0, 2)),
    one = score(entries.slice(0, 1));
  expect(three).toBeGreaterThanOrEqual(130);
  expect(
    score([{ ...entries[0], heading: entries[0].heading + " 暑期实习" }]),
  ).toBeGreaterThan(one);
  expect(three).toBeGreaterThan(two);
  expect(two).toBeGreaterThan(one);
  expect(three).toBeGreaterThan(score(entries, "应届校招"));
  expect(score(entries, "日常实习", "前端开发")).toBeLessThan(80);
  expect(
    score([
      {
        ...entries[0],
        heading: "腾讯 | 运营实习生",
        points: ["负责整理文档和活动统计"],
      },
    ]),
  ).toBeLessThan(50);
  expect(one).toBeGreaterThan(
    score([{ ...entries[0], heading: "腾讯 | 测试实习生" }]),
  );
  expect(one).toBeGreaterThan(
    score([{ ...entries[0], heading: "小型软件公司 | 后端开发实习生" }]),
  );
  expect(score(entries, "首次实习")).toBeNull();
  expect(score([entries[0], entries[0]])).toBe(one);
});

it("独立产品只认实际用户，开源影响不重复计算", () => {
  const product = {
    ...work,
    group: "项目",
    title: "日历",
    points: ["独立开发日历，已上线，月活达到 3200"],
  };
  expect(run({ entries: [product] }).extra?.score).toBe(10);
  expect(
    run({
      entries: [{ ...product, points: ["独立开发日历，预计月活达到 3200"] }],
    }).extra,
  ).toBeNull();
  expect(
    run({
      entries: [{ ...product, title: "日历 | 个人开源（100+ Stars）" }],
    }).extra?.lines.map((x) => x.name),
  ).toEqual(["开源贡献"]);
});
it("JD 实践匹配，岗位头衔无法代替职责", () => {
  const role = { ...work, heading: "腾讯 | 企业微信 | 后端实习生" };
  const score = (jd: string) =>
    run({ entries: [role] }, { roles: ["后端开发"], needs: parseJD(jd) })
      .groups[0].score!;
  expect(score("要求 Redis")).toBeGreaterThan(score("要求 Python"));
  expect(run({ entries: [{ ...role, points: [] }] }).groups[0].score).toBe(0);
});

it("教育只用明确的绩点制，论文区分署名和发表进度", () => {
  const edu = (suffix: string) =>
    run({ education: f.education + " " + suffix }).groups[3].score!;
  expect(edu("GPA 3.9/4.0")).toBeGreaterThan(edu("GPA 3.9"));
  expect(edu("GPA 3.9")).toBe(edu(""));
  const paper = (title: string) =>
    run(
      {
        entries: [
          {
            ...work,
            group: "科研论文",
            title,
            points: [
              "负责模型训练，提出新的检索方法，在测试集完成消融实验并公开代码",
            ],
          },
        ],
      },
      { roles: ["科研岗位"], needs: [] },
    ).groups[4].score!;
  expect(paper("第一作者 已发表")).toBeGreaterThan(paper("第二作者 已发表"));
  expect(paper("第一作者 已发表")).toBeGreaterThan(paper("第一作者 已投稿"));
});
it("同一任务验证上线与取舍，项目和深度分别突破", () => {
  const project = (point: string) =>
    run({ entries: [{ ...work, group: "项目", points: [point] }] }).groups;
  const strong = project(
    "主导设计核心链路，为解决高并发写入冲突，基于 Redis 实现消息队列与幂等重试，将逐条写入改为异步批量写入。通过故障注入及压测，线上延迟由 100ms 降至 20ms，完成回归测试并上线，覆盖 3 个团队。",
  );
  for (const i of [1, 2]) expect(strong[i].score!).toBeGreaterThan(100);
  expect(strong[5].score!).toBeLessThanOrEqual(79);
});
it("表达和排版区分清晰陈述与实测版面", () => {
  const entries = [
    work,
    {
      ...work,
      id: "b",
      points: ["主导开发订单接口，完成压测并上线，吞吐提高 30%。"],
    },
  ].map((e, i) => (i ? e : { ...e, points: [e.points[0] + "延迟降低 20%。"] }));
  const typography = Array.from({ length: 6 }, (_, i) => ({
    id: "D" + (4 + i),
    state: "pass" as const,
    title: "检查",
    area: "视觉排版",
    note: "通过",
  }));
  const good = run({ entries, typography, pageFills: [0.85] }).groups;
  expect(good[7].score!).toBeGreaterThan(
    run({ entries, bodyPt: 8 }).groups[7].score!,
  );
  expect(good[6].score!).toBeGreaterThan(
    run({ entries: [{ ...work, points: ["负责开发".repeat(60)] }] }).groups[6]
      .score!,
  );
});

it("综合评分保留附加分，突破百分后仍有排名", () => {
  expect(compositeScore(89.4,12)).toBe(101.4);
  expect(compositeScore(89.4,0)).toBe(89.4);
  expect(compositeScore(100,12)).toBe(112);
  expect(standing(112)?.position).not.toContain("前 0%");
  expect(standing(112)!.percentile).toBeGreaterThan(standing(101.4)!.percentile);
  expect(standing(112.1)).toBeNull();
});
it("按阶段与证据选择行动，不给投递本身加分",()=>{
  const project = {...work, title:"课程作业",group:"项目"};
  for (const stage of ["首次实习","应届校招","社招"]) {
    const result=run({entries:[project]}, {stage,needs:[]});
    const job=result.groups[0];
    if(stage==="首次实习") expect(job.plan).toBeUndefined();
    else {
      expect(job.plan?.target).toBe(job.score);
      expect(job.plan?.steps.join("").includes("实习")).toBe(stage==="应届校招");
    }
    expect(result.groups[3].plan).toBeUndefined();
    expect(result.groups[5].plan).toBeUndefined();
    for(const g of result.groups) if(g.plan){
      expect(g.plan.target).toBeGreaterThanOrEqual(g.score!);
      expect(g.plan.target).toBeLessThanOrEqual(150);
    }
  }
});
it("排版预估只恢复命中的检查，保持正常行距",()=>{
  const before=run({bodyPt:8.7,boldRatio:42,lineRatio:1.65}).groups[7];
  expect(before.plan?.steps.join("")).not.toContain("行距");
  expect(before.plan?.target).toBe(run({bodyPt:9,boldRatio:40,lineRatio:1.65}).groups[7].score);
  expect(run({lineRatio:1}).groups[7].plan?.steps.join("")).toContain("行距");
  expect(run({stable:false}).groups[7].plan).toBeUndefined();
});
