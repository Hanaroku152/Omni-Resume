import { improvement } from "./improvement";
import { overview } from "./overview";
import { entryReview } from "./entryReview";
import { performanceScore } from "./abilityScale";
import { standing } from "./standing";
import { weightsFor } from "./competitionPolicy";
import { placement, paperSignals } from "./research";
import { it, expect, describe } from "vitest";
import { compositeScore, normalizedTotal, scoreReport } from "./competition";
import { longPoint, evaluate, type Facts } from "./engine";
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
it("岗位要求单独核对，语言缺失不压低后端实践分，技能栏不冒充实践", () => {
  const plain=run({}, {needs:[]});
  const jd=run();
  expect(evaluate(f,target).coverage).toBe(evaluate(f,{...target,needs:[]}).coverage);
  const insufficient=evaluate({...f,entries:[{...work,points:["负责实现订单接口"]}]},{...target,needs:[]});
  expect(insufficient.blockers).toContain("岗位实践证据覆盖不足 40%");
  expect(jd.groups[4]).toEqual(plain.groups[4]);
  expect(jd.directions[0].requirements).toMatchObject([
    {name:"Java 或 Go",optional:false,applied:false},
    {name:"Redis",optional:true,applied:true},
  ]);
  const no=run({entries:[{ ...work, points:["负责消息推送，在上游发生故障时自动重试。"] }],skills:"Redis"});
  expect(no.directions[0].requirements[1]).toMatchObject({applied:false,evidence:"仅技能栏"});
});
it("同一方向的得分不受排列、权重和 JD 影响，实证与提及分开",()=>{
  const entries=[{...work,points:["负责实现订单接口，基于 MySQL 设计数据读写，超时自动重试。补充断网、重连和并发改名等 24 组回归用例。"]}];
  const result=run({entries});
  const reverse=run({entries},{roles:["Agent 开发","后端开发"],stage:"社招"});
  expect(result.groups[4].score).toBe(88);
  expect(result.directions[0].verified).not.toContain('数据存储');
  expect(reverse.directions[1].scores[0]).toBe(result.groups[4].score);
  expect(result.directions[0].verified).toContain("可靠性");
  expect(result.directions[0].missing).toEqual([]);
  expect(result.directions[0].scores[0]).toBe(result.groups[4].score);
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
    for(const group of result.groups) expect(group.lines.reduce((n,line)=>n+line.earned,group.adjustment)).toBeCloseTo(group.earned,1);
    expect(result.groups).toHaveLength(7);
    expect(
      result.groups.every((g) => g.earned >= 0 && g.earned <= g.weight),
    ).toBe(true);
    const [workWeight,projectWeight] = weightsFor({ ...target, stage });
    expect(result.groups[0].weight+result.groups[1].weight).toBe(workWeight+projectWeight);
    expect(result.groups[0].weight).toBeGreaterThanOrEqual(workWeight);
  }
  expect(run({ entries: [work, { ...work, id: "2" }] }).groups[0]).toEqual(
    run().groups[0],
  );
});
it("未知学校不定档，模板荣誉不加分，允许关闭", () => {
  expect(run().groups[2].lines[0].earned).toBe(5.7);
  expect(run().groups[2].lines.some(l=>l.name==="学业表现")).toBe(false);
  expect(run({ education: "未知学校 本科" }).groups[2].lines[0].reason).toContain("未定档");
  expect(run({}, { school: false }).groups[2].lines[0].max).toBe(0);
  expect(run().extra?.lines.map(m=>m.symbol).sort()).toEqual(["school","work"]);
  expect(run({ awards: "全国一等奖\n全国一等奖" }).extra?.earned).toBe(run().extra!.earned+.5);
});
it("个人项目不重复计算开发，PR 不推断合并", () => {
  const project = {
    ...work,
    title: "项目 | 个人开源（100+ Stars）",
    group: "项目",
  };
  expect(run({ entries: [project] }).extra?.lines.find(m=>m.symbol==="star")?.earned).toBe(1);
  const pr = {
    ...project,
    title: "仓库 | 社区贡献",
    points: ["修复表格导出错误，提交 PR #123，未合并"],
  };
  const x = run({ entries: [pr] });
  expect(x.groups[1].earned).toBe(0);
  const detailed = run({ entries: [{...pr,points:["修复导出引号转义导致的重复编码，提交 PR #321，未合并"]}] });
  expect(detailed.groups[1].earned).toBeGreaterThan(0);
  expect(detailed.groups[1].score).toBeLessThan(20);
  expect(detailed.extra!.lines.some(m=>m.symbol==="code")).toBe(false);
  expect(x.extra!.lines.some(m=>m.symbol==="code")).toBe(false);
});
it("本地检查通过也不假定已确认视觉重点和阅读节奏", () => {
  const layout = run().groups[6];
  expect(layout.score).toBe(92);
  expect(layout.lines.slice(0,3).every(line=>line.earned===line.max)).toBe(true);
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
  const weight = (name: string) => run({}, { roles: [name] }).groups[3].weight;
  expect(weight("后端开发")).toBe(0);
  expect(weight("推荐算法")).toBe(0);
  expect(weight("科研岗位")).toBe(35);
  const paper = {
    ...work,
    title: "第一作者 · 已投稿，未录用",
    group: "科研论文",
    points: ["提出新的检索方法，负责对照实验并公开代码"],
  };
  expect(paperSignals(paper, true).status).toBe("审稿中");
  expect(
    run({ entries: [paper] }, { roles: ["科研岗位"] }).groups[3].earned,
  ).toBeGreaterThan(0);
  expect(placement({ ...work, title: "2025.07-2025.08" })).toBe("");
  expect(placement({ ...work, title: "暑期实习" })).toBe("暑期实习");
  expect(placement({ ...work, title: "日常实习" })).toBe("日常实习");
});
it("审阅风格只改变措辞，不影响各阶段评分", () => {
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
  expect(soft.scenarios).toEqual(classic.scenarios);
  expect(strict.scenarios).toEqual(classic.scenarios);
  expect(strict.groups.map(g=>g.label)).not.toContain("专业深度");
});

it("多个未确认合并的贡献不能累加到满分", () => {
  const entries = [1, 2, 3].map((i) => ({
    ...work,
    group: "开源",
    title: "仓库" + i + " | 社区贡献",
    points: ["修复核心模块，提交 PR #" + i + "，未合并"],
  }));
  expect(run({entries,education:""}).extra).toBeNull();
});

it("首次实习没有实习轴，校招保留工作轴，业务算法岗不预扣论文", () => {
  const facts = { entries: [{ ...work, group: "项目", title: "课程项目" }] };
  const labels = (stage: string, role: string) =>
    run(facts, { stage, roles: [role] })
      .groups.filter((g) => g.score !== null)
      .map((g) => g.label);
  expect(labels("首次实习", "后端开发")).toHaveLength(5);
  expect(labels("首次实习", "后端开发")).not.toContain("实习与工作");
  expect(run(facts, { stage: "应届校招" }).groups[0]).toMatchObject({
    weight: 36,
    score: 0,
  });
  expect(
    run(facts, { stage: "首次实习", roles: ["推荐算法"] }).groups[3],
  ).toMatchObject({ weight: 0, score: null });
  expect(labels("应届校招", "推荐算法")).toHaveLength(6);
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
    title: "检索优化 | 中文信息学报 · 第一作者 · 已发表",
    group: "科研论文",
    points: ["提出检索优化方法，负责对照实验并公开代码"],
  };
  const en = run({ entries: [work, paper] });
  expect(en.extra?.lines.map((l) => l.name)).toContain("科研论文");
  expect(en.groups[3].score).toBeNull();
  expect(
    run({ entries: [work, paper] }, { roles: ["推荐算法"] }).extra?.lines.filter(m=>m.symbol==="paper"),
  ).toHaveLength(1);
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
  expect(rich.extra?.earned).toBeLessThan(12);
  expect(rich.extra?.lines.map(m=>m.symbol).sort()).toEqual(["code","cup","paper","school","share","work"]);
  expect(rich.extra?.lines.filter(m=>m.symbol==="code").map(m=>m.earned)).toEqual([3]);
  expect(rich.extra?.lines.find(m=>m.symbol==="code")?.sourceEntries).toHaveLength(2);
  expect(rich.raw).toBe(compositeScore(rich.core!, rich.extra!.earned));
  expect(rich.total).toBe(rich.raw);
  expect(
    run({ distinctions: ["计划申请发明专利", "技术大会参会"] }).extra,
  ).toEqual(run().extra);
  expect(run({ awards: "全国一等奖" }).core).toBe(run().core);
  expect(run({ awards: "全国一等奖" }).total).toBe(
    compositeScore(run().core!, run().extra!.earned+.5),
  );
});

it("定位只读取最终分，缺分不估算，不能输出前零", () => {
  expect(standing(null)).toBeNull();
  expect(standing(65)?.position).toBe("超过 36%");
  expect(standing(69.5)?.position).toBe("前 50%");
  expect(standing(80)?.position).toBe("前 20%");
  expect(standing(90)?.position).toBe("前 5.1%");
  expect(standing(95.2)?.position).toBe("前 2%");
  expect(standing(0)?.position).toBe("后 1%");
  const result = run({ placeholders: 2 });
  expect(result.standing).toEqual(standing(result.total));
});

it("八档竞争力按最终分数划分，独立于预估排名", () => {
  for (const [score, level] of [
    [0, "仍需积累"],
    [55, "尚有提升空间"],
    [65, "具备一定竞争力"],
    [75, "颇具竞争力"],
    [80, "竞争力较强"],
    [85, "竞争力突出"],
    [90, "竞争力卓越"],
    [100, "极具竞争力"],
  ] as const) {
    expect(standing(score)?.level).toBe(level);
    expect(standing(score - 0.1)?.level).not.toBe(level);
  }
  expect(standing(81)?.level).toBe("竞争力较强");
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
  expect(sample.portrait).toEqual({ label: "实践派", entries: [0] });
  expect(sample.extra?.earned).toBe(run().extra!.earned+.5);
  expect(sample.groups.map((g) => g.label)).not.toContain("附加分");
  expect(sample.standing).toEqual(standing(sample.total));
  expect(
    run({
      entries: [{ ...work, points: ["计划实现工具调用，准备开发服务端接口"] }],
    }).portrait,
  ).toEqual({label:"成长派",entries:[]});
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
  expect(elite.groups[2].score).toBe(150);
  expect(elite.extra?.lines.find(m=>m.symbol==="grade")?.earned).toBe(1.5);
  expect(run().groups[2]).toMatchObject({score:94,ceiling:150,earned:13.1,adjustment:-1.1});
  expect(run({}, { school: false }).groups[2].score).toBeLessThan(100);
});
it("突破需要同一任务的验证和取舍，计划与公司名称不能替代成果", () => {
  const text =
    "主导设计核心链路，为解决高并发写入冲突，基于 Redis 实现消息队列与幂等重试，将逐条写入改为异步批量写入。通过故障注入及压测，线上延迟由 100ms 降至 20ms，完成回归测试并上线，覆盖 3 个团队。";
  const strong = run({ entries: [{ ...work, points: [text] }] });
  expect(strong.groups[0].score).toBeGreaterThan(100);
  const planned = run({
    entries: [{ ...work, points: ["计划实现并发处理，准备上线"] }],
  });
  expect(planned.groups[0]).toMatchObject({score:null, weight:0, earned:0});
});

it("工作按实际岗位、目标和阶段分层，三段强相关实习可突破130", () => {
  const entries = ["腾讯 | 示例团队甲", "快手 | 示例团队乙", "字节跳动 | 示例团队丙"].map(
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
  const project = {...work, id:"p", group:"项目经历", title:"图片管理系统",
    points:["负责实现图片上传接口，为解决网络中断问题，改用分片上传和失败重试，回归测试通过。"]};
  for (const stage of ["日常实习","应届校招"]) {
    const sample = (list: typeof entries) => run({entries:[...list,project]}, {stage,roles:["后端开发"],needs:[]});
    const [first,second,third] = [1,2,3].map(n=>sample(entries.slice(0,n)));
    expect(second.groups[0].weight).toBeGreaterThan(first.groups[0].weight);
    expect(third.groups[0].weight).toBeGreaterThan(second.groups[0].weight);
    expect(second.total!).toBeGreaterThan(first.total!);
    expect(third.total!).toBeGreaterThanOrEqual(second.total! + 0.7);
    const repeated = sample([entries[0],entries[1],{...entries[1],id:"copy"}]);
    expect(repeated.groups[0].earned).toBe(second.groups[0].earned);
    expect(repeated.groups[0].weight).toBe(second.groups[0].weight);
  }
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
  expect(score(entries, "首次实习")).toBe(three);
  expect(score([entries[0], entries[0]])).toBe(one);
});

it("独立产品只认实际用户，开源影响不重复计算", () => {
  const product = {
    ...work,
    group: "项目",
    title: "日历",
    points: ["独立开发日历，已上线，月活达到 3200"],
  };
  expect(run({ entries: [product] }).extra?.lines.find(m=>m.symbol==="product")?.earned).toBe(2);
  expect(
    run({
      entries: [{ ...product, points: ["独立开发日历，预计月活达到 3200"] }],education:"",
    }).extra,
  ).toBeNull();
  expect(
    run({
      entries: [{ ...product, title: "日历 | 个人开源（100+ Stars）" }],
    }).extra?.lines.filter(m=>m.entry===0).map((x) => x.name),
  ).toEqual(["独立开发者", "人气开源"]);
  const both = run({entries:[work,{...product,title:"日历 | 个人开源（1000+ Stars）"}]}).extra!;
  expect(both.lines.filter(l=>l.entry===1).map(l=>l.name)).toEqual(["高星项目","独立开发者"]);
});
it("JD 实践匹配，岗位头衔无法代替职责", () => {
  const role = { ...work, heading: "腾讯 | 企业微信 | 后端实习生" };
  const score = (jd: string) =>
    run({ entries: [role] }, { roles: ["后端开发"], needs: parseJD(jd) })
      .groups[0].score!;
  expect(score("要求 Redis")).toBeGreaterThan(score("要求 Kafka"));
  expect(score("要求 Python")).toBe(score(""));
  expect(run({ entries: [role] }, { roles: ["后端开发"], needs: parseJD("要求 Python") })
    .directions[0].jdMatch).toEqual({ matched: 0, required: 1 });
  expect(run({ entries: [{ ...role, points: [] }] }).groups[0]).toMatchObject({score:null, weight:0, earned:0});
});

it("教育只用明确的绩点制，论文区分署名和发表进度", () => {
  const edu = (suffix: string) =>
    run({ education: f.education + " " + suffix }).groups[2].score!;
  expect(edu("GPA 3.9/4.0")).toBe(edu("GPA 3.9"));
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
    ).groups[3].score!;
  expect(paper("第一作者 已发表")).toBeGreaterThan(paper("第二作者 已发表"));
  expect(paper("第一作者 已发表")).toBeGreaterThan(paper("第一作者 已投稿"));
});
it("同一任务验证上线与取舍，项目和深度分别突破", () => {
  const project = (point: string) =>
    run({ entries: [{ ...work, group: "项目", points: [point] }] }).groups;
  const strong = project(
    "主导设计核心链路，为解决高并发写入冲突，基于 Redis 实现消息队列与幂等重试，将逐条写入改为异步批量写入。通过故障注入及压测，线上延迟由 100ms 降至 20ms，完成回归测试并上线，覆盖 3 个团队。",
  );
  expect(strong[1].score!).toBeGreaterThan(100);
  expect(strong[4].score).toBe(58);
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
  expect(good[6].score!).toBeGreaterThan(
    run({ entries, bodyPt: 8 }).groups[6].score!,
  );
  expect(good[5].score!).toBeGreaterThan(
    run({ entries: [{ ...work, points: ["负责开发".repeat(60)] }] }).groups[5]
      .score!,
  );
});

it("综合评分保留附加分，突破百分后仍有排名", () => {
  expect(compositeScore(89.4,12)).toBe(101.4);
  expect(compositeScore(89.4,0)).toBe(89.4);
  expect(compositeScore(100,12)).toBe(112);
  expect(standing(112)).toEqual({level:"极具竞争力",position:"前 1%"});
  expect(standing(112.1)).toBeNull();
});
it("按阶段与证据选择行动，不给投递本身加分",()=>{
  const project = {...work, title:"课程作业",group:"项目"};
  for (const stage of ["首次实习","应届校招","社招"]) {
      const facts={...f,entries:[project]};
      const review=evaluate(facts,{...target,stage,needs:[]});
      const result=scoreReport(review,facts,false,{graduation:"2027-06"},new Date(2026,3,1));
      if(stage==="应届校招"){
        const fall=scoreReport(review,facts,false,{graduation:"2027-06"},new Date(2026,8,1));
        expect(fall.total).toBe(result.total);
        expect(fall.groups[0].plan).toBeUndefined();
      }
    const job=result.groups[0];
    if(stage==="社招") expect(job.plan).toBeUndefined();
    else if(stage==="首次实习") {
      expect(job.score).toBeNull();
      expect(job.plan).toBeUndefined();
    }
    else {
      expect(job.plan?.stages[0].target).toBe(job.score);
      expect(job.plan?.target).toBeGreaterThan(job.score!);
      expect(job.plan?.stages[2].steps.join("").includes("实习")).toBe(stage==="应届校招");
    }
    expect(result.groups[2].plan).toBeUndefined();
    if (job.plan) expect(result.groups[4].plan).toBeUndefined();
    for(const g of result.groups) if(g.plan){
      expect(g.plan.target).toBeGreaterThanOrEqual(g.score ?? 0);
      expect(g.plan.target).toBeLessThanOrEqual(150);
    }
  }
});
it("排版预估只恢复命中的检查，保持正常行距",()=>{
  const before=run({bodyPt:8.7,boldRatio:42,lineRatio:1.65}).groups[6];
  expect(before.plan?.stages[0].steps.join("")).not.toContain("行距");
  expect(before.plan?.target).toBe(run({bodyPt:9,boldRatio:40,lineRatio:1.65}).groups[6].score);
  expect(run({lineRatio:1}).groups[6].plan?.stages[0].steps.join("")).toContain("行距");
  expect(run({stable:false}).groups[6].plan).toBeUndefined();
});

it("教育按最高阶段取同段学校与成绩，区分硕士在读与毕业",()=>{
  const edu=(education:string)=>run({education}).groups[2];
  const degrees=["大专","本科","硕士在读","硕士","博士"].map(x=>edu("天津大学 计算机 "+x).score!);
  for(let i=1;i<degrees.length;i++) expect(degrees[i]).toBeGreaterThan(degrees[i-1]);
  const bachelor="清华大学 软件工程 本科 专业前1%";
  const master="北京邮电大学 电子信息 硕士研究生 在读";
  for(const record of [[bachelor,master],[master,bachelor]]) {
    const result=edu(record.join("\n"));
    expect(result.score).toBe(edu(master).score);
    expect(result.lines[0].reason).toContain("211");
    expect(result.lines[2].reason).toBe("硕士在读");
    expect(result.plan).toBeUndefined();
  }
  for (const intent of ["计划攻读硕士","硕士（拟录取）","博士申请中","申请硕士"]) {
    expect(edu(bachelor+"\n"+intent).score).toBe(edu(bachelor).score);
  }
});
it("跨方向只模拟一次交付，不额外赠送项目和匹配度",()=>{
  for(const role of ["推荐算法","前端开发","计算机视觉"]) {
    const result=run({education:"计算机科学 本科 2025.09 - 2029.06"}, {stage:"日常实习",roles:[role],needs:[]});
    const [job,project,,,fit]=result.groups;
    expect(job.plan?.stages[1].target).toBe(job.score);
    expect(job.plan?.stages[2].target).toBeGreaterThan(job.score!);
    expect(result.scenarios[3].scores[1]).toBe(project.score);
    expect(result.scenarios[3].scores[4]).toBe(fit.score);
    for(const g of result.groups) {
      let last=g.score!;
      for(const step of g.plan?.stages || []) {
        expect(step.target).toBeGreaterThanOrEqual(last);
        if(step.target>last) expect(step.steps.length).toBeGreaterThan(0);
        last=step.target;
      }
    }
  }
});

it("阶段预估沿用实际权重、附加分且不受投递提醒截断，兼容自定义与无方向",()=>{
  for(const stage of ["首次实习","应届校招","转岗","社招"]) {
    for(const roles of [[],["用户研究"],["后端开发","推荐算法"]]) {
      const t={...target,stage,roles,needs:[]};
      const review=evaluate(f,t);
      const result=scoreReport(review,f);
      expect(result.scenarios[0].total).toBe(result.total);
      expect(result.scenarios[0].earned).toEqual(result.groups.map(g=>g.earned));
      let previous=0;
      for (const s of result.scenarios) {
        expect(s.total).not.toBeNull();
        expect(s.total!).toBeGreaterThanOrEqual(previous);
        expect(s.total!).toBeLessThanOrEqual(112);
        expect(s.raw).toBe(compositeScore(s.core!,s.bonusPoints));
        previous=s.total!;
      }
      expect(scoreReport({...review,blockers:["请核对信息"]},f).scenarios).toEqual(result.scenarios);
      expect(scoreReport(review,f,true).scenarios.every(s=>s.total===null)).toBe(true);
    }
  }
});

it("未确认合并的 PR 不借用仓库热度，各类附加分独立封顶",()=>{
  const repo=(i:number,stars:number)=>({...work,group:"开源",title:"仓库"+i+" | 社区贡献 "+stars+" Stars",points:["修复核心模块，提交 PR #"+i+"，待合并"]});
  const amount=(stars:number)=>run({entries:[work,repo(1,stars),repo(2,stars)],awards:"全国一等奖"}).extra!;
  expect(amount(50000).score).toBe(amount(1).score);
  expect(amount(50000).lines[0].earned).toBeLessThan(9);
  for(const role of ["推荐算法","后端开发","产品经理"]) {
    const x=run({entries:[work,repo(1,20000)],awards:"全国一等奖"},{roles:[role]}).extra!;
    expect(x.weight).toBe(12);
    expect(x.lines.some(m=>m.symbol==="code")).toBe(false);
    expect(x.score).toBe(x.lines.reduce((s,l)=>s+l.earned,0));
    expect(x.earned).toBeLessThan(12);
  }
});
it("表达按整段判断，区分抽象包装与可复核的成果",()=>{
  const score=(points:string[])=>run({entries:[{...work,points}]}).groups[5];
  const complete=score(["针对客户流失问题，负责访谈。","设计回访问卷，新流程已通过验收。"]);
  const inflated=score(["主导企业级平台架构，赋能业务，形成价值闭环。","编写3000行代码。"]);
  expect(complete.score!).toBeGreaterThanOrEqual(85);
  expect(inflated.score!).toBeLessThan(complete.score!);
  expect(inflated.lines[1].reason).toContain("抽象");
  expect(inflated.lines[2].reason).toContain("规模");
  expect(inflated.lines[3].reason).toContain("工作量");
  expect(inflated.plan?.stages[0].steps.length).toBeGreaterThan(0);
});
it("对口实习已有重复证明时建议更深的职责，其他方向不套用 Agent 团队",()=>{
  const entries=["文档生成","数据查询"].map((topic,i)=>({...work,id:String(i),title:topic+" | Agent 开发实习生",points:["负责"+topic+"的工作流编排，设计工具调用和上下文管理，解决并发冲突，完成回归测试并上线。"]}));
  const result=run({entries},{roles:["Agent 开发"],needs:[],stage:"应届校招"});
  expect(result.strategy).toContain("同类实习");
  expect(result.strategy).toContain("Agent 开发");
  expect(run({entries},{roles:["前端开发"],needs:[]}).strategy||"").not.toContain("Trae");
});

it("排版与表达按百分制直接折算，所有阶段共享权重",()=>{
  const report=run({bodyPt:8,boldRatio:54});
  for(const i of [5,6]){
    const group=report.groups[i];
    expect(group.ceiling).toBe(100);
    report.scenarios.forEach((scenario,phase)=>{
      const score=group.plan?.stages[phase-1]?.target ?? group.score!;
      expect(score).toBeLessThanOrEqual(100);
      expect(scenario.earned[i]).toBe(Math.round(group.weight*score/10)/10);
    });
    expect(report.scenarios[3].earned[i]).toBe(report.scenarios[1].earned[i]);
  }
  expect(report.dimensions.every(d=>!("score" in d))).toBe(true);
});
it("具体动作不强求个人任务和量化结果，背景与无关任务不改变表达判断",()=>{
  const task="消息同步：实现增量拉取与重试";
  const entry={...work,points:["产品背景：为门店提供库存管理服务",task,"订单创建：负责设计防重逻辑，通过回归测试并上线。"]};
  const alone=run({entries:[{...work,points:[task]}]}).groups[5];
  const together=run({entries:[entry]}).groups[5];
  expect(alone.score).toBeGreaterThanOrEqual(85);
  expect(together.score).toEqual(alone.score);
  expect(together.lines[0].summary).not.toMatch(/个人任务|补充结果|STAR/);
});
it("对口交付改变工作与项目分配，重复条目不引入额外权重",()=>{
  const strong={...work,heading:"云栈 | 后端开发实习生", points:["独立负责高并发后端接口，基于 Redis 设计幂等重试和异步队列，通过压测并上线，延迟由 80ms 降至 36ms。"]};
  const options={stage:"日常实习",roles:["后端开发"],needs:[]};
  const result=run({entries:[strong]},options);
  expect(result.groups[0].weight).toBeGreaterThan(20);
  expect(result.groups[0].weight+result.groups[1].weight).toBe(55);
  expect(run({entries:[strong,{...strong,id:"duplicate"}]},options).groups[0].weight).toBe(result.groups[0].weight);
  expect(run({entries:[strong]}, {...options,stage:"首次实习"}).groups[0].weight).toBe(result.groups[0].weight);
});
it("待合并 PR 单列条件收益，不计入远期预估",()=>{
  const repo={...work,group:"开源",title:"LightQueue | 社区贡献",points:["修复连接回收逻辑，提交 PR #42，待合并"]};
  const report=run({entries:[work,repo]});
  const phases=report.scenarios;
  expect(phases[2].bonusPoints).toBe(report.extra!.earned);
  expect(phases[3].condition).toContain("LightQueue");
  expect(phases[3].bonusPoints).toBe(phases[0].bonusPoints);
  expect(phases[3].condition).toContain("未计入预测");
  expect(run({entries:[work,{...repo,points:[repo.points[0].replace("待合并","已合并")]}]}).extra!.earned).toBeGreaterThan(phases[3].bonusPoints);
});

it("文本提取和切分属于具体动作，可观察的跳转行为属于结果",()=>{
  const entry={...work,group:"项目",points:["为解决手册检索困难，负责提取和切分文档。点击引用可跳转到对应章节。"]};
  const story=run({entries:[entry]}).groups[5].lines[0];
  expect(story.earned/story.max).toBeGreaterThanOrEqual(.85);
  expect(story.quote).toBeUndefined();
});

it("表达质量区分列举工具和异常恢复的具体动作", () => {
  const assess = (text: string) => run({entries:[{...work,points:[text]}]})
    .groups.find(g=>g.label==="表达质量")!.lines;
  const lines = assess("大文件上传：负责基于 MinIO 实现视频分片上传，记录已完成的分片，弱网中断后仅重传缺失分片，避免重复传输。");
  for (const name of ["信息价值","成果与可信表达","清晰与易读"]) {
    const line = lines.find(l=>l.name===name)!;
    expect(line.earned/line.max).toBeGreaterThanOrEqual(.85);
  }
  expect(assess("熟悉 Redis、Kafka、MySQL、Docker。").find(l=>l.name==="信息价值")?.reason).toContain("工具名称");
});

it("所选方向独立评估，副方向不改变主方向分数", () => {
  const roles=["Agent 开发","推荐算法","后端开发"];
  const multi=run({}, {roles,needs:[]});
  expect(multi.directions.map(d=>d.name)).toEqual(roles);
  for (const [i,role] of roles.entries()) {
    const one = run({}, {roles:[role],needs:[]});
    expect(multi.directions[i].scores[0]).toBe(one.directions[0].scores[0]);
    if(!i) expect(multi.groups[4]).toEqual(one.groups[4]);
    expect(multi.directions[i].scores[1]).toBe(multi.directions[i].scores[0]);
  }
});
it("仅主方向使用岗位要求，自定义方向缺少要求时不推断匹配率",()=>{
  const roles=["图形引擎","自定义开发","后端开发"];
  const withJD=run({}, {roles});
  expect(withJD.directions[0].scores[0]).not.toBeNull();
  expect(withJD.directions[1].scores).toEqual([null,null,null,null]);
  expect(withJD.directions[2].requirements).toEqual([]);
  expect(run({}, {roles,needs:[]}).groups[4].score).toBeNull();
});

it("加入副方向不会触发主方向覆盖不足的限制",()=>{
  const single=evaluate(f,{...target,roles:["后端开发"],needs:[]});
  const multi=evaluate(f,{...target,roles:["后端开发","前端开发","推荐算法","嵌入式开发"],needs:[]});
  expect(multi.coverage).toBe(single.coverage);
  expect(multi.blockers).toEqual(single.blockers);
  const {directions}=scoreReport(multi,f);
  expect(directions[1].scores[3]).toBe(directions[1].scores[0]);
  for (const d of directions) {
    expect(d.scores).toEqual([...d.scores].sort((a,b)=>a!-b!));
    expect(d.scores.every(n=>n!=null && n<=100)).toBe(true);
  }
});

it("字号分档与排版扣分边界一致",()=>{
  for(const [bodyPt,label] of [[8.4,"偏小"],[8.5,"紧凑"],[8.7,"紧凑"],[9,"紧凑"],[9.9,"紧凑"],[10,"常规"],[12,"常规"],[12.1,"偏大"]] as const){
    const c=evaluate({...f,bodyPt},target).checks.find(c=>c.id==="D1");
    expect(c?.note).toContain(label);
    expect(c?.state).toBe(bodyPt<8.5?"partial":"pass");
  }
});
it("优先按实际行数检查，纯文本按中英文宽度估算",()=>{
  const points=[90,91,120,121].map(n=>"测".repeat(n)).concat("A".repeat(220));
  expect(points.map((_,i)=>longPoint({points},i))).toEqual([false,false,false,true,false]);
  expect([2,3,4].map(rows=>longPoint({points,pointRows:[rows]},0))).toEqual([false,false,true]);
});
it("同一职责按平台分层，不按工具推断雇主，不给空头衔加分",()=>{
  const job=(name:string,points=work.points)=>run({entries:[{...work,title:name+" | 后端开发实习生",points}]}).groups[0].lines[0]?.work;
  const bands=["腾讯","携程","中型科技公司","小型软件公司"].map(n=>job(n)!.merit);
  expect(bands).toEqual([...bands].sort((a,b)=>b-a));
  expect(new Set(bands).size).toBe(4);
  expect(job("明日抖动",["负责接入 OpenAI 和腾讯云接口"])?.platform).toBeUndefined();
  expect(job("DeepSeek")?.platform).toBe("S+");
  expect(job("微软亚洲研究院")?.platform).toBe("S+");
  expect(job("腾讯",[])?.merit??0).toBe(0);
});
it("逐项点评所有项目，常见题材仍看具体工作",()=>{
  const entries=["苍穹外卖","黑马商城","第三个项目"].map((title,i)=>({...work,id:String(i),group:"项目经历",title,
    points:[i?"负责实现库存扣减，复现并发超卖，用幂等校验修复并完成回归测试。":"实现登录、商品管理和购物车。"]}));
  const reviews=run({entries}).entryReviews;
  expect(reviews).toHaveLength(3);
  expect(reviews[0].text).toContain("重合");
  expect(reviews[1].text).toContain("测试");
  expect(reviews[1].text).not.toContain("重合");
});

it("逐段短评优先采用有依据的方案判断，避免笼统否定",()=>{
  const design="你把请求重试与版本校验分开处理，能说明写冲突的原因。";
  expect(entryReview(work,undefined,"其余改动缺少验证。",design)).toBe(design);
  expect(entryReview(work,undefined,"你负责开发接口。",design)).toBe(design);
  expect(entryReview(work,undefined,"当前改动缺少验证。",design)).toBe(design);
  expect(entryReview(work,undefined,"你独立实现版本校验。",design)).toContain("独立");
});

it("对口实习和已有个人项目优先复用，按具体任务验证",()=>{
  const job={...work, heading:"某公司 | 后端开发实习生",points:[
    "增量同步：负责素材库的增量同步接口，修复分页漏读问题。与客户端联调，补充断网重连等 24 组回归用例。"
  ]};
  const project={...work,id:"p",group:"项目",title:"直播间",heading:"直播间 | 个人开源",points:[
    "弹幕广播：基于 Redis 实现消息回放，单机同房间一万个连接，P95 延迟为 69 ms。",
    "文件上传：实现分片上传，中断后只重传缺失分片。"
  ]};
  const report=run({entries:[job,project]}, {needs:[]});
  const [jobs,projects,,,fit]=report.groups;
  expect(JSON.stringify([jobs.plan,projects.plan,fit.plan])).not.toMatch(/争取一段|完成一个后端|完成一次项目实践/);
  expect(projects.plan?.stages[1].title).toContain("直播间");
  expect(projects.plan?.stages[1].steps.join("")).toContain("发送队列");
  expect(projects.plan?.stages[0].target).toBe(projects.score);
  expect(projects.plan?.stages[1].steps.join("")).toContain("比较两种方案");
  // 只模拟完成可复测的验证，项目标题不能单独证明主导。
  const part = projects.lines[0].parts!.find(p=>p.name==="测试验证")!;
  expect(projects.plan?.target).toBeGreaterThan(projects.score!);
  expect(projects.plan!.target-projects.score!).toBeLessThanOrEqual(Math.ceil(5*(part.max-part.earned)));
  const ordinary = run({entries:[job,{...project,heading:"直播间"}]},{needs:[]}).groups[1];
  expect(ordinary.score).toBe(projects.score);
  expect(run({entries:[project]}).groups[5].lines[0].reason).not.toContain("个人任务");
  const weak=run({entries:[{...project,points:["技术栈：Redis、Go"]}]});
  expect(weak.groups[1].lines).toHaveLength(0);
  expect(JSON.stringify(weak.groups[1].plan)).not.toContain("完成一个后端开发项目");
});
it("编辑冲突的版本校验不替代缓存同步的乱序验证",()=>{
  const plan = (detail:string) => JSON.stringify(run({entries:[{...work,group:"项目",title:"协作文档",points:[
    "编辑冲突：实现文档版本校验，防止覆盖新稿。",
    "缓存同步：通过 Canal 订阅 Binlog，异步更新缓存。" + detail,
  ]}]}).groups[1].plan ?? {});
  expect(plan("")).toContain("逆序到达");
  expect(plan("使用版本校验处理乱序。")).not.toContain("逆序到达");
});
it("个人动作不明确时仍能识别拾页的复习需求",()=>{
  const entry={...work,group:"项目",title:"拾页",points:["为方便复习时查找公式上一页的符号定义，点击引用可跳转原页。","使用 BM25 检索课程讲义。"]};
  expect(run({entries:[entry]}).groups[1].lines[0].parts?.find(p=>p.name==="实际需求")?.earned).toBe(2);
});
it("提取和标注是可识别的动作，不能因此跳过需求判断",()=>{
  const entry={...work,group:"项目",title:"学习助手",points:["为避免插页后引用错页，将引用绑定到段落 ID。","逐题标注参考答案，按章节切分讲义。"]};
  expect(run({entries:[entry]}).groups[1].lines[0].parts?.find(p=>p.name==="实际需求")?.earned).toBe(2);
});

it("画像以实际经历为准，不以岗位头衔、计划和仓库链接认定成果",()=>{
  const project = (point:string,title="项目")=>({...work,group:"项目",title,points:[point]});
  const label = (entries:Facts["entries"],change:Partial<Facts>={})=>run({entries,...change}).portrait?.label;
  const basic=project("实现课程资料管理功能");
  expect(label([basic])).toBe("实干派");
  expect(label([basic],{education:"软件工程 硕士在读"})).toBe("学院派");
  expect(label([basic],{education:"本科，计划攻读硕士"})).toBe("实干派");
  expect(label([basic],{awards:"全国大学生数学建模竞赛一等奖"})).toBe("竞赛派");
  expect(label([basic],{awards:"校级奖学金"})).toBe("实干派");
  expect(label([{...work,points:["产品背景：企业办公工具"]}])).not.toBe("实践派");
  expect(label([project("实现文件上传","个人开源 | github.com/demo/a")])).not.toBe("开源派");
  expect(label([project("修复解析错误，PR #23 已合并","社区贡献")])).toBe("开源派");
  expect(label([project("负责收集用户反馈，优化页面并迭代发布")])).toBe("产品派");
  expect(label([{...work,group:"科研论文",title:"第一作者 已发表",points:["负责设计模型消融实验，比较测试集准确率"]}])).toBe("科研派");
  const api=project("设计并实现评论接口");
  expect(label([api,api])).not.toBe("深耕派");
  expect(label([api,project("实现用户管理接口")])).toBe("深耕派");
  expect(label([api,project("实现前端组件")])).toBe("探索派");
  expect(label([project("实现后端服务与智能体工具调用")])).toBe("跨界派");
  const strong=project("独立设计核心接口，为解决请求冲突，改用 Redis 实现幂等重试，通过压测并上线，延迟由 90ms 降至 25ms。");
  expect(label([strong,work],{education:"计算机专业 硕士"})).toBe("全能派");
  expect(run({entries:[work]},{tone:"mean"}).portrait).toEqual(run({entries:[work]}).portrait);
});

it("表达总评概括整个维度，原句问题留在明细",()=>{
  const summary=(points:string[])=>run({entries:[{...work,points}]}).groups[5].lines.find(l=>l.name==="清晰与易读");
  const strong=summary(["同步服务：为解决断线问题，负责设计重连逻辑，回归测试通过。","追踪模块：针对定位耗时问题，负责优化分布式 Trace，耗时下降了 30%。"]);
  expect(strong?.summary).toContain("没有发现明显");
  expect(strong?.summary).not.toMatch(/腾讯|追踪模块|Trace|30%/);
  expect(summary(["项目介绍以外的日常事务"])?.summary).toContain("抽象");
});

it("教育总评区分院校、专业对口和信息不足",()=>{
  const take=(education:string,options:Partial<Target>={})=>run({education},options).groups[2].lines.find(l=>l.name==="专业相关性")?.summary;
  expect(take("天津大学 软件工程 本科")).toContain("院校背景很强，所学专业与后端开发很对口");
  expect(take("清华大学 历史学 本科 课程：计算机基础")).toContain("院校背景顶尖，但所学专业与后端开发的直接关联较弱");
  expect(take("北京大学 本科")).toContain("专业信息有限");
  expect(take("北京大学 通信工程 本科",{school:false})).toBe("所学专业与后端开发有一定关联");
  expect(take("北京大学 通信工程 本科",{roles:["嵌入式开发"]})).toContain("很对口");
});

it("总评覆盖未进入计分前两名的项目和非代表作论文",()=>{
  const part=(name:string)=>({name,max:1,earned:1});
  const p={parts:[part("架构取舍"),part("测试验证")]};
  const paper={parts:[part("个人贡献"),part("研究方法"),part("实验设计")]};
  const all=overview([], [p,p,{}], [paper,{}]);
  expect(all.project).toContain("部分项目还展示了实际效果");
  expect(all.research).toContain("部分研究");
  expect(overview([], [p,p], [paper]).project).toContain("效果也有验证");
  expect(overview([],[],[]).research).not.toContain("项目");
});

it("实习阶段按实际经历分配权重，旧首次选项不能绕过实习评价",()=>{
  const project = {...work,title:"课程项目",group:"项目经历"};
  const daily=run({}, {stage:"日常实习"});
  expect(run({}, {stage:"首次实习"}).groups[0]).toEqual(daily.groups[0]);
  for(const stage of ["日常实习","暑期实习"]){
    const sample=run({entries:[project]}, {stage});
    expect(sample.groups[0].score).toBeNull();
    expect(sample.denominator).toBe(100);
    expect(run({entries:[project,{...work,points:[]}]},{stage}).groups[0].score).toBeNull();
  }
});
it("职位匹配只核对主方向必备项，区分选填、未填写和未体现",()=>{
  expect(run().directions[0].jdMatch).toEqual({matched:0,required:1});
  expect(run().directions[1].jdMatch).toBeNull();
  expect(run({}, {needs:[]}).directions[0].jdMatch).toBeNull();
  expect(run({}, {needs:parseJD("Redis 优先")}).directions[0].jdMatch).toBeNull();
  expect(run({entries:[{...work,points:["负责用 Go 实现重试接口。"]}]}).directions[0].jdMatch).toEqual({matched:1,required:1});
  expect(run({skills:"Java"}).directions[0].jdMatch?.matched).toBe(0);
});

it("单个完整项目无需凑数，多项目只取两个计分且逐个点评",()=>{
  const make=(id:string,point:string)=>({id,title:id,group:"项目",heading:id+" | 个人项目",points:[point]});
  const service=make("订单服务","为避免重复提交，独立设计订单接口，改用请求 ID 去重并实现幂等校验。故障注入验证超时重试只生成一条订单，压测耗时由 80 ms 降至 40 ms。");
  const db=make("数据归档","针对慢查询，基于 MySQL 实现分片存储，改用索引分页。实测查询耗时由 250 ms 降至 50 ms。");
  const weak=make("相册","实现图片展示。");
  const assess=(entries:Facts["entries"])=>run({entries},{needs:[],roles:["后端开发"]});
  const one=assess([service]);
  const two=assess([service,db]);
  const three=assess([weak,db,service]);
  expect(one.groups[1].lines[0].max).toBe(one.groups[1].weight);
  expect(two.groups[1].lines).toHaveLength(2);
  expect(three.groups[1].score).toBe(two.groups[1].score);
  expect(three.entryReviews).toHaveLength(3);
  expect(three.projectFocus[0].picked.map(p=>p.entry)).toContain(2);
  expect(three.projectFocus[0].picked.length).toBeLessThanOrEqual(2);
  expect(three.projectFocus[0].picked.map(p=>p.entry)).not.toContain(0);
  for(const report of [one,two,three]){
    expect(JSON.stringify(report.groups[1].plan)||"").not.toContain("完成一个后端开发项目");
  }
});
it("区分具体使用需求与技术栈，识别实际服务对象",()=>{
  const need=(text:string)=>run({entries:[{...work,group:"项目",points:[text,"实现文本检索和列表分页。"]}]}).groups[1].lines[0].parts?.[0];
  expect(need("项目背景：帮助教师查找学生提交的历次作业。")?.earned).toBe(2);
  expect(need("同学找不到旧版资料中的引用位置。")?.earned).toBe(2);
  expect(need("技术栈：故障注入工具、Redis")?.earned).not.toBe(2);
});

it("区分个人开源的关注、压测与实际使用",()=>{
 const categories=(text:string)=>run({entries:[{...work,group:"项目",title:"日历",heading:"日历 | 个人开源（100+ Stars）",points:[text]}]}).extra?.lines.filter(l=>l.entry===0).map(l=>l.name);
 expect(categories("实现提醒，压测模拟月活 2000")).toEqual(["人气开源"]);
 expect(categories("实现提醒，已上线，月活 2000")).toEqual(["独立开发者","人气开源"]);
 expect(categories("团队项目，负责提醒，月活 2000")).toEqual(["人气开源"]);
});

it("只有可定位的岗位实践才预估验证收益，每次只计一项",()=>{
  const review=evaluate(f,{...target,roles:["后端开发"],needs:[]});
  const abilities=review.abilities.slice(0,2).map(a=>({...a,level:.75, entry:0, excerpt:work.points[0]}));
  const parts=abilities.map(a=>({name:a.name,max:50,earned:37.5}));
  const dimension={label:"方向覆盖",score:75,lines:[{name:"方向实践",max:100,earned:75,parts}]};
  const plan=improvement(dimension,{...review,abilities},f);
  expect(plan?.stages.map(s=>s.target)).toEqual([75,75,88]);
  expect(plan?.stages[2].steps.join("")).toContain(work.points[0]);
  expect(improvement(dimension,{...review,abilities:abilities.map(a=>({...a,excerpt:""}))},f)).toBeUndefined();
});

it("已有岗位实践不靠通用验证升到满分，新增实践只计对应能力",()=>{
  const review=evaluate(f,{...target,roles:["Agent 开发"],needs:[]});
  const parts=[{name:"工具调用",max:40,earned:30},{name:"任务编排",max:60,earned:60}];
  const dimension={label:"方向覆盖",score:90,lines:[{name:"方向实践",max:100,earned:90,parts}]};
  expect(improvement(dimension,review,f)).toBeUndefined();
  parts[1].earned=0;
  dimension.lines[0].earned=30;
  const plan=improvement({...dimension,score:30},review,f);
  expect(plan?.skills).toEqual(["任务编排"]);
  expect(plan?.stages.map(s=>s.target)).toEqual([30,75,75]);
  expect(plan?.stages[1].steps.join("")).toContain("中断");
});

it("单一成长计划，新增实习不叠加项目或开源变化",()=>{
 const profile={...target,stage:"暑期实习",needs:[]};
 const ev=evaluate(f,profile);
 const result=scoreReport(ev,f,false,{graduation:"2028-06"},new Date(2026,8,15));
 const [current,day,weeks,placement]=result.scenarios;
 expect(placement.scores[0]).toBeGreaterThan(current.scores[0]!);
 expect(weeks.scores[0]).toBe(day.scores[0]);
 expect(placement.scores[1]).toBe(day.scores[1]);
 expect(placement.bonusPoints).toBe(current.bonusPoints);
 expect(result.directions[0].scores[0]).toBe(ev.coverage);
 const limited=scoreReport(ev,f,false,{availability:"limited"},new Date(2026,11,15));
 expect(limited.total).toBe(result.total);
 expect(limited.scenarios[3].scores[0]).toBe(limited.scenarios[0].scores[0]);
 expect(limited.growthOptions.some(o=>o.kind==="placement")).toBe(false);
});

describe("勋章分档与去重",()=>{
 const collect=(change:Partial<Facts>)=>run({entries:[],education:"",...change}).extra?.lines??[];
 const repo=(stars:number,point="实现了导出与渲染功能")=>({...work,group:"项目",title:"笔记 | 个人开源 "+stars+" Stars",points:[point]});
 it("同类取最高，100/1000 Stars 为边界，允许同一项目的独立成果",()=>{
  expect(collect({entries:[repo(99)]})).toEqual([]);
  expect(collect({entries:[repo(100)]})[0]).toMatchObject({name:"人气开源",earned:1,upgrade:expect.stringContaining("900 Stars")});
  expect(collect({entries:[repo(680)]})[0].upgrade).toContain("320 Stars");
  expect(collect({entries:[repo(999),repo(1000),repo(1000)]})).toMatchObject([{name:"高星项目",earned:2.5,rare:true}]);
  expect(collect({entries:[repo(1000,"独立开发并上线，累计用户达到 1 万")]}).map(m=>m.name)).toEqual(["高星项目","万人产品"]);
 });
 it("学校计入教育维度，勋章不重复加分",()=>{
  expect(collect({education:"天津大学 本科\n清华大学 硕士"})).toMatchObject([{name:"顶尖学府",earned:0}]);
  expect(collect({education:"Harvard University 本科"})[0].rare).toBe(true);
  expect(collect({education:"Carnegie Mellon University 本科"})[0].rare).toBe(false);
  expect(collect({education:"普通本科\n计划申请清华大学 硕士"})).toEqual([]);
  const plain=run({education:"普通学校 软件工程 本科",entries:[{...work,title:"普通公司 | 企业微信"}]});
  expect(plain.core!).toBeLessThan(run().core!);
  expect(plain.extra).toBeNull();
  expect(run({}, {school:false}).extra?.lines.map(m=>m.symbol)).toEqual(["work"]);
  expect(run().extra!.earned-run({}, {school:false}).extra!.earned).toBe(0);
 });
 it("内容明确才加分，限制开源计划和同一 PR 的重复加分",()=>{
  const pr={...work,group:"开源",title:"框架 | 社区贡献",points:["修复配置加载错误，PR #32 已合并"]};
  expect(collect({entries:[pr]})).toMatchObject([{name:"开源贡献者",earned:1}]);
  expect(collect({entries:[pr],distinctions:["GSoC 框架 PR #32 已结项"]})).toMatchObject([{name:"开源计划结项",earned:1.5}]);
  expect(collect({entries:[{...pr,points:["修改拼写，PR #32 已合并"]}]})).toEqual([]);
  expect(collect({entries:[{...pr,title:"Apache Spark | Committer",points:["长期负责核心模块开发"]}]})).toMatchObject([{name:"核心维护者",earned:2.5}]);
  expect(collect({distinctions:["技术账号粉丝 1000"]})).toMatchObject([{name:"技术分享",earned:.5,upgrade:expect.stringContaining("9000")}]);
  expect(collect({distinctions:["技术分享受邀主讲","开源之夏尚未结项","发明专利申请中"]})).toHaveLength(1);
 });
 it("少量成果不误判，论文必须已录用，稀有优先并且封顶后保留展示",()=>{
  const paper={...work,group:"科研论文",title:"稀疏注意力 | NeurIPS | 第一作者",points:["提出新方法，设计对照实验，论文已录用"]};
  expect(collect({entries:[{...paper,points:["参与实验，论文未录用"]}]})).toEqual([]);
  const rich=run({education:"清华大学 本科",entries:[paper,repo(1300,"独立开发并上线，月活 10000"),work],awards:"ICPC 亚洲区域赛金牌",distinctions:["技术账号粉丝达到 10000","本人为发明人，发明专利已授权","OSPP 已结项"]});
  expect(rich.extra!.earned).toBe(12);
  expect(rich.extra!.lines.map(m=>m.symbol).sort()).toEqual(["cup","paper","patent","plan","product","school","share","star","work"]);
  expect(rich.extra!.lines[0]).toMatchObject({name:"顶会顶刊",earned:3});
  expect(rich.extra!.lines.reduce((s,m)=>s+m.earned,0)).toBeGreaterThan(12);
  expect(rich.extra!.lines.every(m => m.earned === m.max)).toBe(true);
  expect(rich.scenarios.every(s=>s.bonusPoints<=12)).toBe(true);
 });
});

describe("学业勋章只依据简历明示信息",()=>{
 const score=(education:string,awards="")=>run({education:"普通大学 软件工程 本科\n"+education,awards,entries:[]});
 const names=(education:string,awards="")=>score(education,awards).extra?.lines.map(m=>m.name)??[];
 it("专业百分比、名次和四分制 GPA 取最高一档，基础分不重复计算",()=>{
  for(const text of ["专业前 10%","专业排名：8/100","GPA 3.60/4.00","平均绩点 3.89 / 4"]) {
   expect(names(text)).toEqual(["学业优异"]);
   expect(score(text).extra?.earned).toBe(.5);
  }
  for(const text of ["专业排名前3％","专业第 3 名 / 100","GPA 3.9/4.0","专业排名 6/100，GPA 3.95/4.0","专业前 2% | 绩点3.6/4"]) {
   expect(names(text)).toEqual(["学业翘楚"]);
   expect(score(text).extra?.earned).toBe(1.5);
   expect(score(text).groups[2].score).toBe(score("").groups[2].score);
  }
 });
 it("不猜满分或专业人数，不把意向、其他奖项和申报当作获奖",()=>{
  for(const text of ["专业排名第3名","专业前11%","班级前1%","专业排名 0/80","专业排名 3/0","GPA 3.9","GPA 3.99/5","GPA 4.1/4","GPA 3.9/4.3","目标 GPA 3.9/4.0","专业前 10 名","国家励志奖学金","国奖","国家奖学金申请中","未获得国家奖学金","国家奖学金候选人","国家奖学金答辩","国家奖学金评选工作"])expect(names(text),text).toEqual([]);
 });
 it("国家奖学金单独计一次，真实竞赛奖项可以叠加",()=>{
  const prize=score("","2025 年国家奖学金\n国家奖学金");
  expect(prize.extra?.lines).toMatchObject([{name:"国家奖学金",rare:true,earned:1.5}]);
  expect(score("专业排名 3/100","国家奖学金、全国一等奖").extra?.earned).toBe(3.5);
  expect(names("荣获国家奖学金")).toEqual(["国家奖学金"]);
  expect(names("荣誉：国家奖学金、大学英语六级（CET-6）、雅思 7.0")).toEqual([]);
  expect(names("","国家奖学金 | 2024\n大学生创新创业大赛 · 省级一等奖 | 2023")).not.toContain("国家奖学金");
 });
});

it("企业档位按最高一段计分，逐条展示，顺序不影响结果",()=>{
  const entries=["腾讯","快手","字节跳动","携程"].map((company,i)=>({
    ...work,id:String(i),title:company+" | 后端开发实习生",
    points:["负责开发"+["订单","广告","消息","预订"][i]+"系统，使用 Redis 实现缓存并上线。"],
  }));
  const assess=(items:typeof entries)=>run({entries:items,education:""},{needs:[]});
  for(const items of [entries,[...entries].reverse()]){
    const result=assess(items);
    expect(result.extra?.earned).toBe(2);
    expect(result.extra?.lines).toHaveLength(1);
    expect(result.extra?.lines[0].occurrences).toHaveLength(2);
    expect(result.entryReviews.filter(e=>e.workAward?.label==="顶级名企")).toHaveLength(2);
    expect(result.entryReviews.filter(e=>e.workAward?.label==="名企实习")).toHaveLength(2);
  }
  expect(assess([entries[3]]).extra?.earned).toBe(.5);
  expect(assess([entries[3],entries[1]]).extra?.earned).toBe(1);
  expect(assess([entries[3],entries[1]]).extra?.lines[0].occurrences).toHaveLength(2);
  expect(assess([entries[1],entries[1]]).extra?.earned).toBe(1);
  expect(assess([{...entries[0],title:"腾讯 | 外包后端开发实习生"}]).extra).toBeNull();
});
