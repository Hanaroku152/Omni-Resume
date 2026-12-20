import { it, expect } from "vitest";
import { evaluate, type Facts, type Decision } from "./engine";
import { scoreReport } from "./competition";
import { evidence, verifiedMatches } from "./deep";
import { prepare } from "./judge";
import { beginEvaluation } from "./scoring/evaluate";
import { parseJD, profiles, type Target } from "./profiles";
import { parseGoals, runReview } from "./scheduler";
import { mergeRequirements } from "./scoring/requirements";

const cases = [
  [
    "后端开发",
    "我给清算回调写入不可重复的流水号，在一次提交内落账并记录响应。模拟掉线后重发同一笔，核对账本只扣一次。",
    "我对接清算接口并在网页上展示历史回单，用浏览器缓存减少重复加载。",
    "要求能处理回调重放与账务一致性。不要求 Kafka，Java 或 Go 均可。",
  ],
  [
    "Agent 开发",
    "我让订票助手在调用出票工具前保存请求指纹，响应丢失时先查票再继续。回放断网轨迹，检查是否重复出票。",
    "我在报销系统中配置审批工作流和超时通知，主管通过后按部门流转。",
    "需要负责工具调用和任务中断恢复，了解 RAG 更佳。",
  ],
  [
    "前端开发",
    "我给可变高度长列表维护区间高度表，展开条目时用首行锚点抵消视口跳动。在同一手机重放滚动，偏移从 88px 降为 3px。",
    "我给订单查询加上数据库复合索引，调整服务端接口缓存，P95 延迟下降 25%。",
    "负责复杂列表的渲染和交互，React 或 Vue 均可，熟悉 Node.js 优先。",
  ],
  [
    "AI Infra",
    "我把长上下文推理的预填充切成小块，根据剩余显存页调度，给解码预留空间。同卡同请求下首字延迟降低 18%，吞吐降低 1%。",
    "我调用托管的 vLLM 接口实现问答页面，使用懒加载改善首屏耗时。",
    "需要优化推理调度与显存占用，不要求分布式训练。",
  ],
  [
    "推荐算法",
    "我在信息流排序中按曝光时间还原特征，按点击延迟修正负样本。固定候选集进行离线消融，NDCG@10 提升 0.03。",
    "我为文件列表实现按时间排序和分页，用索引减少加载延迟。",
    "负责推荐排序与样本构造，在线实验经验优先。",
  ],
  [
    "测试开发",
    "我给退款流程构造跨日重复请求，用账户余额差额替代响应码断言。注入历史故障，定位并复现两类漏报，接入回归门禁。",
    "我在开发退款页面后运行团队已有的回归测试，记录测试平台返回的失败数量。",
    "负责异常用例设计和缺陷定位，Python 非必需。",
  ],
  [
    "大模型算法",
    "我将指令语料按来源分组排除同源泄漏，固定训练预算对比 LoRA 和全参微调，在未见来源上消融数据配比并检查通用题退化。",
    "我接入大模型接口并调整提示词，调用现成的微调模型生成会议摘要。",
    "负责大模型微调、数据清洗与消融实验，掌握 CUDA 更佳。",
  ],
];
const roles = cases.map((c) => c[0]);
function sample(body: string): Facts {
  return {
    entries: [{ id: "p", title: "试验台", group: "项目经历", points: [body] }],
    skills: "",
    contact: true,
    layout: [],
    placeholders: 0,
    bodyPt: 10,
    lineRatio: 1.5,
    boldRatio: 8,
    dateErrors: 0,
    stable: true,
  };
}
const aim = (role: string, jd = ""): Target => ({
  stage: "日常实习",
  roles: [role],
  needs: parseJD(jd),
});
const match = (
  role: string,
  quote: string,
  skills: Record<string, number>,
) => ({ entry: 0, point: 0, role, quote, skills });
const fixtures: Record<string, number>[] = [
  { 服务开发: 3, 数据存储: 3, 可靠性: 4 },
  { 工具调用: 3, 可靠性: 4 },
  { 界面开发: 3, 交互体验: 4, 性能优化: 3 },
  { 模型系统: 4, 资源与通信: 4, 性能优化: 4 },
  { 特征工程: 4, 数据质量: 3, 效果评测: 3 },
  { 测试设计: 3, 缺陷定位: 3, 工程质量: 2, 可靠性: 2 },
  { 数据质量: 4, 模型训练: 4, 实验设计: 4, 效果评测: 4 },
];
it.each(cases)(
  "%s 分方向引文、不同标点和次方向相互隔离",
  (role, body, contrast) => {
    const i = roles.indexOf(role);
    const calculate = (text: string, selected: string[]) => {
      const facts = sample(text),
        target = { ...aim(role), roles: selected };
      const proof = verifiedMatches(
        prepare(facts.entries, target),
        [match(role, text.split(/[。，]/)[0], fixtures[i])],
        true,
      );
      return evaluate(facts, target, undefined, proof);
    };
    const result = calculate(body, [role]);
    expect(result.coverage!).toBeGreaterThan(65);
    expect(result.coverage).toBe(
      calculate(body.replaceAll("。", "，"), [role]).coverage,
    );
    expect(result.coverage).toBe(
      calculate(body, [role, ...roles.filter((x) => x !== role)]).coverage,
    );
    const facts = sample(body);
    const plain = evaluate(facts, aim(role));
    expect(plain.coverage!).toBeGreaterThan(
      evaluate(sample(contrast), aim(role)).coverage!,
    );
    const report = scoreReport(result, facts),
      base = scoreReport(plain, facts);
    expect(report.groups[1].score).toEqual(base.groups[1].score);
    expect(report.directions[0].scores[0]).toBe(result.coverage);
    expect(report.directions[0].scores[1]).toBe(result.coverage);
    expect(report.directions[0].scores).toEqual(
      [...report.directions[0].scores].sort((a, b) => a! - b!),
    );
    expect(report.directions[0].scores[3]!).toBeLessThanOrEqual(100);
    expect(report.directions[0].scores[3]).toBe(
      report.groups[4].plan?.target ?? result.coverage,
    );
  },
);
it.each(cases)("%s 不接受跨段、计划、团队、伪造或异常等级", (role, body) => {
  const skill = profiles[role][0],
    quote = body.split("。")[0];
  const verify = (s: string, hit: unknown) =>
    verifiedMatches(prepare(sample(s).entries, aim(role)), [hit], true);
  const hit = match(role, quote, { [skill]: 5 });
  for (const bad of [
    { ...hit, entry: 2 },
    { ...hit, point: -1 },
    { ...hit, role: "无关方向" },
    { ...hit, quote: "没有出现的原文" },
    { ...hit, skills: { 无关能力: 4 } },
    { ...hit, skills: { [skill]: 6 } },
  ])
    expect(verify(body, bad)).toEqual([]);
  expect(verify(body + body, hit)).toEqual([]);
  for (const prefix of ["计划实现", "团队负责", "未参与", "熟悉"])
    expect(
      verify(
        prefix + "并发写入的异常处理",
        match(role, "并发写入的异常处理", { [skill]: 4 }),
      ),
    ).toEqual([]);
});
it("本人未参与训练与未参与训练的留出样本分开判断", () => {
  const role = "大模型算法";
  const check = (body: string, quote: string) =>
    verifiedMatches(prepare(sample(body).entries, aim(role)), [
      match(role, quote, { 效果评测: 4 }),
    ], true);
  expect(check("我未参与训练和效果评测", "训练和效果评测")).toEqual([]);
  const text = "我用未参与训练的留出样本复测模型";
  expect(check(text, text)).toHaveLength(1);
});
it("同一条证据在不同岗位有不同意义，原文定位随角色保留", () => {
  const [role, text] = cases[1],
    facts = sample(text),
    target = { ...aim(role), roles: [role, "后端开发"] };
  const quote = text.split("。")[0];
  const matches = verifiedMatches(
    prepare(facts.entries, target),
    [
      match(role, quote, { 可靠性: 4, 工具调用: 3 }),
      match("后端开发", quote, { 可靠性: 2 }),
    ],
    true,
  );
  const r = evaluate(facts, target, undefined, matches);
  expect(
    r.directions.map(
      (d) => d.abilities.find((a) => a.name === "可靠性")?.level,
    ),
  ).toEqual([0.9, 0.5]);
  const report = scoreReport(r, facts);
  expect(report.directions[1].transferable).toEqual(["可靠性"]);
  expect(report.directions[1].strengths).toEqual([]);
  expect(new Set(report.directions[1].scores).size).toBe(1);
  expect(
    r.abilities.filter((a) => a.name === "可靠性").map((a) => a.excerpt),
  ).toEqual([quote, quote]);
});
it("专项路线能弥补覆盖差异，缺少不同路线不产生强制要求", () => {
  const role = "AI Infra",
    text = "我融合归一化和规约算子，调整线程块布局与访存路径。";
  const f = sample(text),
    t = aim(role),
    m = match(role, text, { 模型系统: 4, 算子编译: 5 });
  const ev = evaluate(
    f,
    t,
    undefined,
    verifiedMatches(prepare(f.entries, t), [m, m], true),
  );
  expect(ev.coverage!).toBeGreaterThanOrEqual(80);
  expect(ev.directions[0].abilities.some((a) => a.name === "分布式训练")).toBe(
    false,
  );
  expect(
    ev.directions[0].abilities.filter((a) => a.name === "算子编译"),
  ).toHaveLength(1);
});
it("本地回退不把浏览器缓存、接口测试和服务端优化串到其他岗位", () => {
  for (const [role, text, skill] of [
    ["后端开发", "我使用浏览器缓存实现页面加载加速。", "数据存储"],
    ["前端开发", "采用数据库联合索引优化服务端 P99 延迟。", "性能优化"],
    ["后端开发", "设计接口自动化测试，增加缓存一致性断言和重试。", "可靠性"],
    ["AI Infra", "开发虚拟列表，优化首屏 LCP。", "性能优化"],
  ])
    expect(
      evaluate(sample(text), aim(role)).abilities.find((a) => a.name === skill)
        ?.level,
    ).toBe(0);
  const line =
    "设计订单服务接口，通过 Redis SETNX 实现请求幂等，使用消息队列重试失败任务。上线后在相同流量下，重复订单率从 2% 降至 0.1%。";
  const score = (s: string, jd = "") =>
    evaluate(sample(s), aim("后端开发", jd)).coverage;
  expect(score(line)).toBe(score(line.replace("。上线", "，上线")));
  for (const jd of [
    "不要求 Kafka",
    "Kafka 非必需",
    "Java 或 Go",
    "有 Kafka 经验更佳",
  ])
    expect(score(line, jd)).toBe(score(line));
});
it("JD 否定、选一、同义重复和用户改动优先于模型", () => {
  expect(
    parseJD("掌握 Redis 缓存和 MySQL 数据库，不要求 Kafka，Python 非必需"),
  ).toEqual([
    { label: "Redis", bonus: false },
    { label: "MySQL", bonus: false },
  ]);
  expect(parseJD("熟悉 React、Vue 任选其一，Node.js 更佳")).toEqual([
    { label: "React 或 Vue", bonus: false },
    { label: "Node.js", bonus: true },
  ]);
  const jd = "负责分布式事务补偿和对账。不要求 Kafka，Redis 更佳";
  const parsed = parseGoals(
    ["分布式事务补偿和对账", "Kafka", "Redis", "不存在"].map((label) => ({
      label,
      duty: true,
      bonus: false,
    })),
    jd,
  );
  expect(parsed).toEqual([
    { label: "分布式事务补偿和对账", bonus: false, duty: true },
    { label: "Redis", bonus: true },
  ]);
  const goals = mergeRequirements(jd, parseJD(jd), parsed);
  expect(goals.map((x) => x.label)).toEqual(["分布式事务补偿和对账", "Redis"]);
  expect(mergeRequirements(jd, [], parsed)).toEqual([]);
});
it("岗位职责经独立解析与原文核验后影响主方向，可复用缓存，不新增任务", async () => {
  const [role, text] = cases[0],
    f = sample(text),
    jd = "需要负责异常账务核对。不要求 Kafka。";
  const target = { ...aim(role, jd), roles: [role, "前端开发"] };
  const model = {
    model: "mock",
    apiKey: "",
    baseUrl: "https://example.invalid",
  };
  const cache = new Map(),
    seen: string[] = [];
  const quote = text.split("。")[0];
  const execute = () =>
    runReview({
      data: evidence(prepare(f.entries, target), [], f),
      models: { text: model, vision: model },
      combined: true,
      confirmedRequirements: true,
      signal: new AbortController().signal,
      progress: () => {},
      timeout: 5000,
      cache,
      jd,
      sheets: [],
      visual: false,
      request: async (_m, _p, x) => {
        const data = JSON.parse(String(x));
        if (data.jd) {
          seen.push("jd");
          expect(data.entries).toBeUndefined();
          return {
            requirements: [{ label: "异常账务核对", bonus: false, duty: true }],
          };
        }
        if (!data.jobEvidence) return {};
        seen.push("m5");
        expect(data.roleCriteria[1].requirements).toEqual([]);
        return {
          reviews: [
            {
              index: 0,
              state: "partial",
              comments: [{ note: "可说明回调状态。", refs: [{ quote }] }],
              matches: [
                match(role, quote, {
                  服务开发: 3,
                  数据存储: 4,
                  异常账务核对: 4,
                }),
              ],
            },
          ],
        };
      },
    });
  const a = await execute(),
    b = await execute();
  expect(seen).toEqual(["jd", "m5"]);
  expect(b.rows.find((r) => r.id === "M5")?.matches?.length).toBe(3);
  const t = { ...target, needs: a.goals },
    assess = beginEvaluation({ target: t, facts: f, planning: {} }).assess;
  const rows = a.rows.filter((r) => r.id === "M5");
  const scored = assess(rows, [], true);
  expect(scored.score.directions[0].byJD).toBe(true);
  expect(scored.score.directions[0].jdMatch).toEqual({
    matched: 1,
    required: 1,
  });
  const without: Decision[] = [
    {
      ...rows[0],
      matches: rows[0].matches!.filter((m) => m.name !== "异常账务核对"),
    },
  ];
  expect(scored.r.coverage!).toBeGreaterThan(
    assess(without, [], true).r.coverage!,
  );
  expect(scored.r.directions[1].coverage).toBeNull();
  expect(scored.r.directions[1].abilities.some(a=>a.pending)).toBe(true);
  expect(assess([{ ...rows[0], state: "fail" }], [], true).r.coverage).toBe(
    assess().r.coverage,
  );
});
