import { it, expect } from "vitest";
import { evaluate, type Facts, type Entry } from "./engine";
import { scoreReport } from "./competition";
import { assessWork } from "./experience";
import { entryEvidence, practice, trackFor } from "./practice";
import { inferTarget } from "./profiles";
import { asserted } from "./claims";
import { directionCoverage, directionLevels } from "./engine";
import { paperSignals } from "./research";
import { readingLoad } from "./writing";

function job(point: string, group = "实习经历"): Entry {
  return { title: "示例团队", group, id: "a", points: [point] };
}
function check(
  entries: Entry[],
  role = "后端开发",
  layout: Partial<Facts> = {},
  month = 12,
) {
  const f: Facts = {
    entries,
    education: "示例大学 软件工程 本科 2024.09 - 2028.06",
    skills: "",
    contact: true,
    layout: [],
    placeholders: 0,
    bodyPt: 10,
    lineRatio: 1.5,
    boldRatio: 12,
    dateErrors: 0,
    stable: true,
    ...layout,
  };
  const r = evaluate(f, { roles: [role], stage: "日常实习", needs: [] });
  return {
    r,
    work: assessWork(entries[0], r),
    score: scoreReport(r, f, false, {}, new Date(2026, month - 1, 15)),
  };
}
const backend = "负责开发订单接口，为避免重复请求，采用唯一索引实现幂等。";
const result = "并发压测中，错误率从 5% 降至 1%。";
const infra =
  "负责推理引擎调度，针对显存瓶颈改用动态批处理，在双机 H20 固定负载下吞吐从 100 提升至 140。";
const tracks = [
  ["AI Infra", "部署 vLLM 服务", infra],
  [
    "测试开发",
    "编写自动化测试脚本",
    "复现支付重试缺陷，针对状态漂移设计断言，修复后回归测试未再重复扣款。",
  ],
  [
    "前端开发",
    "使用 React 开发页面",
    "针对编辑器滚动卡顿，改用虚拟列表，同一设备上首屏耗时从 800ms 降至 250ms。",
  ],
  [
    "Agent 开发",
    "调用模型生成回答",
    "为避免工具调用重复执行，引入幂等校验，故障注入验证超时重试时只生成一条记录。",
  ],
  ["后端开发", "使用 Redis 开发接口", backend + result],
  [
    "推荐算法",
    "参与训练推荐模型",
    "针对精排偏差改用负采样，在时间切分的留出集上 AUC 从 0.72 提升至 0.76。",
  ],
  [
    "搜索广告",
    "负责广告排序",
    "针对广告排序优化特征交叉，在随机分流的 A/B 实验中 CTR 从 2% 提升至 3%。",
  ],
  [
    "大模型算法",
    "运行 LoRA 微调脚本",
    "针对大模型微调改用分层采样，在独立测试集上准确率从 70% 提升至 78%。",
  ],
];
it.each(tracks)("%s 可复核的工作与使用工具分开评估", (role, weak, strong) => {
  const a = check([job(weak)], role),
    b = check([job(strong)], role);
  expect(a.work.depth).toBe(0);
  expect(b.work.depth).toBeGreaterThanOrEqual(12);
  expect(b.work.merit).toBeGreaterThan(a.work.merit);
  expect(practice([strong], role)?.track).toBe(trackFor(role));
  expect(
    b.score.groups[0].lines[0].parts?.find((p) => p.name === "技术难度")?.quote,
  ).toBe(strong);
});
it("同一项压测不会因操作放在动词前面而丢失", () => {
  const test = "，通过消息队列缓冲写入。单机压测 500 个并发连接，P95 延迟低于 80 ms。";
  for (const text of ["将事件推送与存储解耦", "事件推送与存储拆开", "事件推送和存储分离"]) {
    expect(practice([text + test], "后端开发")).toMatchObject({ mechanism: true, measured: true });
  }
  expect(practice(["计划将事件推送与存储拆开，目标延迟低于 30 ms。"], "后端开发")?.verified).not.toBe(true);
  expect(practice(["负责推动系统解耦。"], "后端开发")?.mechanism).not.toBe(true);
});

it.each([
  ["Agent 开发", "为客服 Agent 设计结构化输出协议，按字段进行意图校验"],
  ["后端开发", "采用唯一索引实现接口幂等"],
  ["前端开发", "通过虚拟列表优化页面渲染"],
  ["AI Infra", "为 GPU 推理服务实现连续批处理"],
  ["测试开发", "设计接口自动化测试，增加异常路径的自动断言"],
  ["推荐算法", "改用负采样训练推荐模型"],
  ["大模型算法", "对大模型微调训练引入分层采样"],
])("%s 保留脱敏的实测区间和原文，不把约数升级为受控实验", (role, method) => {
  const read = (tail: string) => practice([method + "。" + tail], role);
  const approx = read("线上耗时降低约 30%。");
  expect(approx).toMatchObject({ measured: true, controlled: false });
  expect(approx?.text).toContain("约 30%");
  expect(approx?.depth).toBe(read("线上耗时降低 30%。")?.depth);
  expect(read("耗时从 1 秒以上降至 500 毫秒以内。")?.measured).toBe(true);
  for (const tail of ["预计线上耗时降低约 30%。", "线上耗时降低约 30%，未实测。", "目标为线上耗时降低约 30%。", "耗时明显下降。"])
    expect(read(tail)?.measured).not.toBe(true);
});

it("无实践的名词、计划、否定和团队成果不可计入个人技术深度", () => {
  for (const tail of [
    "未涉及并发、重试、异步队列",
    "学习了并发和重试机制",
    "后续计划加入异步队列和重试机制",
    "团队主导实现幂等和版本校验",
    "技术栈：Kafka、Redis、MySQL",
  ]) {
    const w = check([job("参与实现请求处理模块，" + tail)]).work;
    expect(w.depth).toBe(0);
    expect(w.owned).toBe(false);
  }
});
it("个人贡献按主语归属", () => {
  const run = (s: string) => check([job(s)]).work;
  expect(run("由导师主导，我参与实现订单接口").merit).toBeLessThan(
    run("由我主导，导师参与实现订单接口").merit,
  );
  expect(run("参与实现订单接口，并非由我主导").owned).toBe(false);
  expect(run("导师主导架构，我负责开发订单接口").owned).toBe(true);
});
it("计划不能证明交付，删除结果保留技术方案", () => {
  const planned = check([job(backend + "计划上线")]),
    live = check([job(backend + "已上线")]);
  expect(planned.work.live).toBe(false);
  expect(live.work.merit).toBeGreaterThan(planned.work.merit);
  expect(practice([backend], "后端开发")?.mechanism).toBe(true);
  expect(planned.work.depth).toBe(0);
  expect(check([job(backend + result)]).work.measured).toBe(true);
});
it("复制同一段经历不增加权重、得分或实习段数", () => {
  const e = job(backend + result),
    a = check([e]),
    b = check([e, { ...e, id: "b" }, { ...e, id: "c" }]);
  expect(b.score.groups[0].score).toBe(a.score.groups[0].score);
  expect(b.score.total).toBeLessThanOrEqual(a.score.total!);
  expect(b.score.career?.title).toBe(a.score.career?.title);
});
it("同义表述和版面变化不改变技术深度", () => {
  const e = job(backend + result),
    a = check([e]),
    b = check([
      job(
        (backend + result)
          .replace("负责开发", "主导实现")
          .replace("采用", "引入"),
      ),
    ]);
  expect(a.work.merit).toBe(b.work.merit);
  expect(
    check([e], "后端开发", {
      bodyPt: 8,
      boldRatio: 50,
      lineRatio: 1.8,
      pageFills: [0.55],
    }).work,
  ).toEqual(a.work);
});
it("无关实习没有额外的对口交付分", () => {
  const e = job(backend + result);
  expect(
    check([e, { ...job("负责撰写活动文案，完成线下布展。"), id: "b" }]).score
      .groups[0].score,
  ).toBe(check([e]).score.groups[0].score);
});
it("切换目标岗位改变匹配度，项目转到开源经历保留技术判断", () => {
  const a = check([job(infra)], "AI Infra"),
    b = check([job(infra)], "前端开发");
  expect(a.r.coverage!).toBeGreaterThan(b.r.coverage! + 20);
  expect(a.work.depth).toBe(b.work.depth);
  const depth = (g: string) =>
    check([job(infra, g)], "AI Infra").score.groups[1].lines[0].parts?.find(
      (p) => p.name === "技术难度",
    )?.earned;
  expect(depth("个人项目")).toBeGreaterThan(0);
  expect(depth("开源经历")).toBe(depth("个人项目"));
});
it("只连接明确承接的验证，其他任务的结果不可借用", () => {
  expect(practice([backend, "验证结果：" + result], "后端开发")?.verified).toBe(
    true,
  );
  expect(practice([backend, "其他任务：" + result], "后端开发")?.verified).toBe(
    false,
  );
  expect(asserted("导师主导开发，我负责接口，未涉及重试")).not.toMatch(
    /导师|重试/,
  );
});
it("开源维护不能替代第二段实习，专项能力用于筛选机会", () => {
  const project = {
    ...job(
      infra.replace("负责", "作为核心维护者，主导").replace("140", "180"),
      "开源经历",
    ),
    id: "b",
    title: "示例引擎",
  };
  const { score } = check([job(infra), project], "AI Infra", {}, 9);
  expect(score.career?.title).toContain("第二段实习");
  expect(score.career?.decision).toContain("跨团队");
  expect(score.career?.depth).toBe(false);
  expect(score.specialtySummary).toContain("示例引擎");
});
it.each([
  ["搜广推", "推荐算法"],
  ["LLM 算法", "大模型算法"],
  ["测开", "测试开发"],
  ["推理系统", "AI Infra"],
])("识别方向别名 %s", (label, role) => {
  expect(inferTarget(["求职意向：" + label]).roles).toContain(role);
});

it("未经实施的计划不从后半句借用结果", () => {
  expect(
    practice(["计划引入幂等校验，并发压测中错误率从 3% 降至 1%。"], "后端开发")
      ?.depth ?? 0,
  ).toBe(0);
  expect(
    practice(["参与接口开发。技术栈：Redis、Kafka。"], "后端开发")?.depth ?? 0,
  ).toBe(0);
});
it("已验证的职责递进依照日期判断，与排版顺序无关", () => {
  const early = {
    ...job("参与开发订单接口"),
    heading: "示例甲 2025.01 - 2025.03",
    title: "示例甲",
  };
  const late = {
    ...job(backend + result),
    id: "b",
    heading: "示例乙 2025.06 - 2025.08",
    title: "示例乙",
  };
  expect(check([late, early]).score.specialtySummary).toContain(
    "从「示例甲」到「示例乙」",
  );
});

it("固定输入规模下的前后对照要有具体实现才能支持技术深度", () => {
  const result = "冷启动加载首屏 15 张图，传输量由 6 MB 降至 2 MB。";
  expect(practice(["负责页面优化。" + result], "前端开发")?.depth).toBe(0);
  expect(
    practice(["改为优先生成缩略图，未就绪时返回占位图。" + result], "前端开发")
      ?.depth,
  ).toBe(15);
});

it("固定题集的命中数对照支持检索改动，不外推到新题集", () => {
  const point =
    "针对课程简称加入 BM25 检索，用 RRF 合并结果。同一题集上，前 5 条结果命中参考段落的题数从 35 道增至 41 道。";
  expect(practice([point], "Agent 开发")?.verified).toBe(true);
  expect(practice([point.split("。")[0]], "Agent 开发")?.verified).toBe(false);
});
it("实际验证前不提前给分，完成验证后可提高项目分", () => {
  const p = job(
    "针对检索失败，改用 BM25 和向量召回，采用 RRF 合并候选结果。",
    "项目经历",
  );
  const report = check([p], "Agent 开发").score;
  const project = report.groups[1];
  expect(project.plan?.stages[0].target).toBe(project.score);
  expect(project.plan?.stages[1].target).toBeGreaterThan(project.score!);
  expect(project.plan?.stages[1].steps.join("")).toContain("独立题集");
});

it("有具体触发条件且通过回归才能作为验证，编写用例不代表已通过", () => {
  const s = "为解决缓存乱序覆盖问题，使用版本校验，模拟重复投递。";
  expect(practice([s + "通过 12 组回归用例。"], "后端开发")?.verified).toBe(
    true,
  );
  expect(practice([s + "编写 12 组回归用例。"], "后端开发")?.verified).toBe(
    false,
  );
});

it.each(tracks)(
  "%s 的技术验证不依赖栏目、意向或维护者头衔",
  (role, weak, strong) => {
    const entry = {
      ...job(strong, "开源经历"),
      heading: "demo/tool",
      points: ["我的职责：核心 Maintainer，负责模块开发。", strong],
    };
    const fact = entryEvidence(entry, role);
    expect(fact.depth).toBe(entryEvidence(job(strong), "其他方向").depth);
    expect(fact.open).toBe(true);
    expect(check([entry], role).score.portrait?.label).toBe("开源派");
    expect(
      entryEvidence({ ...entry, points: [entry.points[0], weak] }, role).depth,
    ).toBe(0);
  },
);
it("背景能明确领域，不能把项目介绍和其他接口的数字当作本人验证", () => {
  const method =
    "针对大块任务阻塞前台请求的问题，按单步耗时模型分配预算，在双机 H20 固定负载下吞吐从 100 提升至 140。";
  const fact = entryEvidence({ points: ["项目介绍：推理引擎", method] });
  expect(fact.depth).toBeGreaterThan(0);
  expect(fact.depth).toBe(
    entryEvidence({ heading: "推理引擎", points: [method] }).depth,
  );
  expect(entryEvidence({ points: ["项目介绍：" + infra, backend] }).depth).toBe(
    0,
  );
  expect(entryEvidence(job(backend + "另一个接口" + result)).depth).toBe(0);
  expect(
    entryEvidence(job(backend + result + "另一个接口仍未验证。")).depth,
  ).toBe(entryEvidence(job(backend + result)).depth);
});
it("不靠日期、热度、计划或旁人的角色推断维护职责", () => {
  expect(
    entryEvidence({ ...job(infra), heading: "示例组 2026/05" }).community,
  ).toBe(false);
  for (const heading of [
    "demo/core 10k Stars",
    "demo/core 未担任维护者",
    "demo/core 计划成为 Maintainer",
  ]) {
    expect(entryEvidence({ ...job(infra, "开源经历"), heading }).open).toBe(
      false,
    );
  }
});
it("同一任务重复不叠加，明确的补充验证可与实现关联", () => {
  const points = [backend, "验证：" + result];
  const fact = entryEvidence({ points });
  expect(fact.depth).toBeGreaterThan(0);
  expect(entryEvidence({ points: [...points, ...points] }).depth).toBe(
    fact.depth,
  );
});

it("不把计划中的回放结果当作已发生的验证，保留本人已交付部分", () => {
  const text =
    "带教全程主导架构，我仅实现订单接口。计划开展故障注入，验证重放后不再重复扣款。";
  expect(asserted(text)).not.toMatch(/主导|故障注入|不再重复扣款/);
  expect(asserted(text)).toContain("实现订单接口");
  expect(entryEvidence(job(text)).depth).toBe(0);
});
it("七个展示名称均命中各自的技术轨道", () => {
  expect(
    [
      "Agent 开发",
      "后端",
      "前端",
      "AI Infra",
      "搜广推算法",
      "测开/测试",
      "LLM 算法",
    ].map((r) => trackFor(r)?.name),
  ).toEqual([
    "Agent 开发",
    "后端开发",
    "前端开发",
    "AI Infra",
    "搜广推算法",
    "测试开发",
    "大模型算法",
  ]);
});

it.each(tracks)(
  "%s 更换为可定位的开源贡献后保留验证过的技术事实",
  (role, _, strong) => {
    const project = job(strong, "项目经历");
    const pr = {
      ...project,
      group: "开源贡献",
      title: "示例库 | 社区贡献",
      points: [strong + " PR #314 已合并"],
    };
    const tech = (e: Entry) =>
      check([e], role).score.groups[1].lines[0]?.parts?.find(
        (p) => p.name === "技术难度",
      )?.earned;
    expect(tech(pr)).toBeGreaterThan(0);
    expect(tech(pr)).toEqual(tech(project));
  },
);
it("有范围的生产结果提供有限支持，无范围、跨任务或计划数据不借分", () => {
  const topic = "负责为订单接口实现幂等校验，";
  const depth = (s: string) => entryEvidence(job(topic + s), "后端开发").depth;
  expect(depth("线上统计 320 个请求，错误率下降 15%")).toBeGreaterThan(0);
  expect(depth("线上统计 320 个请求，错误率下降 15%")).toBeLessThan(
    depth(result),
  );
  expect(depth("统计 300 个异常 Case，错误率下降 15%")).toBeGreaterThan(0);
  expect(depth("统计 300 个异常Case，错误率下降 15%")).toBe(
    depth("统计 300 个异常 Case，错误率下降 15%"),
  );
  expect(depth("错误率下降 15%")).toBe(0);
  expect(depth("计划上线后统计 320 个请求，目标为错误率下降 15%")).toBe(0);
  expect(depth("另一项目线上统计 320 个请求，错误率下降 15%")).toBe(0);
  expect(depth("PR #42 已合并")).toBe(0);
});
it("换行只影响排版，不能改变表达或技术评分，未测行数不猜密度", () => {
  const e = {
    ...job(backend),
    points: [backend, result, "负责设计接口请求的参数校验。"],
  };
  const grade = (pointRows?: number[]) =>
    check([{ ...e, pointRows }]).score.groups;
  const light = grade([1, 1, 2]),
    busy = grade([4, 4, 5]);
  expect(busy[6].score!).toBeLessThan(light[6].score!);
  expect(grade()[6].lines.some((l) => l.name === "扫读负担")).toBe(false);
  expect(busy.slice(0, 6).map((g) => g.score)).toEqual(
    light.slice(0, 6).map((g) => g.score),
  );
});
it("成绩与排名在专业前面也能识别，课程名不能替代专业", () => {
  const edu = (education: string) =>
    check([job(backend)], "后端开发", { education }).score.groups[2];
  expect(edu("某大学 本科 GPA 3.9/4.0 软件工程").score).toBe(
    edu("某大学 本科 软件工程").score,
  );
  expect(edu("某大学 本科 环境工程 主修课程 软件工程").score!).toBeLessThan(
    edu("某大学 本科 软件工程").score!,
  );
});

it("同一经历的其他交付只能支持覆盖广度，不能把单项升成已验证", () => {
  const a = check([job(backend + result)]).r.directions[0].abilities.map(
    (item, i) => ({ ...item, entry: 0, point: i, level: i ? 1 : 0.75 }),
  );
  expect(a.length).toBeGreaterThanOrEqual(3);
  expect(directionLevels(a, false)[0]).toBe(0.85);
  expect(directionCoverage(a, false)!).toBeGreaterThan(
    directionCoverage(a, true)!,
  );
  expect(
    directionLevels(
      a.map((x) => ({ ...x, point: 0 })),
      false,
    )[0],
  ).toBe(0.75);
  expect(
    directionLevels(
      a.map((x, i) => (i === 1 ? { ...x, level: 0 } : x)),
      false,
    )[0],
  ).toBe(0.75);
});
it("科研方案、实际对照、计划和导师贡献分别处理", () => {
  const exp = (text: string) =>
    paperSignals(job(text, "科研论文"), true).parts.find(
      (p) => p[0] === "实验设计",
    )![2];
  expect(exp("计划在测试集进行消融实验")).toBe(0);
  expect(exp("导师主导测试集消融实验")).toBe(0);
  expect(exp("负责独立测试集消融实验，准确率提升 3%")).toBeGreaterThan(
    exp("负责独立测试集消融实验"),
  );
});
it("同样的结果前置后更易找到，连续短句不会被当作长段", () => {
  const detail =
    "通过请求队列隔离慢任务，批量合并重复请求，保留请求原始顺序，避免重试时重复扣款，对超时任务采用独立线程处理，增加自动降级和告警策略，重新设计高峰期订单服务的执行路径，补充失败重放和数据库写入结果验证";
  const result = "耗时降低 25%";
  expect(readingLoad(detail + "，" + result).cost).toBeGreaterThan(
    readingLoad(result + "，" + detail).cost,
  );
  expect(readingLoad(result).cost).toBe(0);
});

it.each(tracks)(
  "%s 上游职责、勋章、项目分与画像共用可验证的实践",
  (role, weak, strong) => {
    const repo = (point: string, label = "核心贡献者", stars = 15): Entry => ({
      ...job(point, "开源经历"),
      title: "orbit/engine",
      heading: "orbit/engine | " + stars + " Stars",
      points: ["我的职责：作为模块" + label + "，负责上游开发。", point],
    });
    const result = check([repo(strong)], role);
    expect(result.r.kinds).toEqual(["开源贡献"]);
    expect(
      result.score.extra?.lines.find((m) => m.symbol === "code")?.name,
    ).toBe("核心贡献者");
    expect(
      result.score.groups[1].lines[0].parts?.some((p) => p.name === "工程价值"),
    ).toBe(true);
    expect(result.score.portrait?.label).toBe("开源派");
    expect(result.score.career?.route).toContain("orbit/engine");
    const maint = check([repo(strong, "维护者")], role);
    expect(
      maint.score.extra?.lines.find((m) => m.symbol === "code")?.name,
    ).toBe("核心维护者");
    expect(check([repo(strong, "维护者", 50000)], role).score.total).toEqual(
      maint.score.total,
    );
    expect(
      check([repo(weak)], role).score.extra?.lines.some(
        (m) => m.symbol === "code",
      ),
    ).toBeFalsy();
    const intern = check([{ ...repo(strong), group: "实习经历" }], role);
    expect(intern.r.kinds[0]).toBe("工作实践");
    expect(intern.score.groups[1].lines).toHaveLength(0);
    expect(intern.score.extra?.lines.some((m) => m.symbol === "code")).toBe(
      true,
    );
  },
);
it.each([
  "向维护者提交建议",
  "导师担任核心贡献者",
  "与项目维护者协作",
  "未获得 Write 权限",
  "团队成员是 Maintainer",
  "计划成为核心贡献者",
  "维护者审核了我的方案",
  "使用开源工具部署模型",
])("不把 %s 当作个人上游身份", (line) => {
  const e = {
    ...job(backend + result, "开源经历"),
    heading: "demo/tools 80k Stars",
    points: [line, backend + result],
  };
  expect(entryEvidence(e).upstream).toBe(false);
  expect(
    check([e]).score.extra?.lines.some(
      (m) => m.symbol === "code" || m.symbol === "star",
    ),
  ).toBeFalsy();
});
it("同仓库只取最高职责，独立仓库递减，同一任务复制不加分", () => {
  const item = (name: string, role: string, point: string): Entry => ({
    ...job(point, "开源经历"),
    title: name,
    heading: name + " | " + role,
  });
  const a = item("alpha/core", "维护者", backend + result);
  const b = item("beta/core", "核心贡献者", infra);
  const code = (entries: Entry[]) =>
    check(entries)
      .score.extra?.lines.filter((m) => m.symbol === "code")
      .map((m) => m.earned);
  expect(
    code([a, { ...a, title: "alias", heading: "alias/core | 维护者" }]),
  ).toEqual([2.5]);
  expect(code([a, b])).toEqual([2.5, 0.5]);
  expect(code([b, { ...a, heading: "beta/core | 维护者" }])).toEqual([2.5]);
});
