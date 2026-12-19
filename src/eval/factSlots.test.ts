import { expect, it, vi, afterEach } from "vitest";
import { examples } from "./factSlots.samples";
import { adaptFacts, slotInput, decodeSlots, slotPrompt } from "./factSlots";
import { prepare } from "./judge";
import { evaluate, type Facts } from "./engine";
import { scoreReport } from "./competition";
import { perspectives } from "./perspective";
import type { ReviewCache } from "./scheduler";

function fixture(index = 0) {
  const { heading, task, future, role } = examples[index];
  const target = { stage: "日常实习", roles: [role], needs: [] };
  const f: Facts = {
    entries: [
      {
        id: "private",
        title: heading,
        heading,
        group: "实习经历",
        points: [task + "。", future],
        pointIds: ["one", "two"],
      },
    ],
    education: "天津大学 软件工程 本科 2024级",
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
  const packet = prepare(f.entries, target);
  return { target, f, packet, source: slotInput(f, packet) };
}
afterEach(() => vi.unstubAllGlobals());
it.each(examples.map((v, i) => [v.role, i] as const))(
  "%s 任职与客户分开，计划和他人工作不能成为个人证据",
  (_, i) => {
    const { f, source, target } = fixture(i);
    const { employer, future } = examples[i];
    const hints = decodeSlots(
      {
        slots: [
          ["0", "employer", employer],
          ["0.1", i === 2 || i === 6 ? "other" : "planned", future],
        ],
      },
      source,
    );
    const { facts } = adaptFacts(f, hints);
    expect(facts.entries[0].points[1]).toBe("");
    expect(f.entries[0].points[1]).toBe(future);
    expect(facts.entries[0].pointIds).toEqual(["one", "two"]);
    const medal = (x: Facts) =>
      scoreReport(evaluate(x, target), x).extra?.lines.some(
        (m) => m.symbol === "work",
      );
    expect(medal(facts)).toBe(true);
    f.entries[0].heading = "示例公司 | 客户项目 " + employer;
    expect(medal(adaptFacts(f, hints).facts)).toBe(false);
  },
);
it("模型只能定位已有事实，不能生成公司、学校、指标或在岗状态", () => {
  const { source } = fixture();
  expect(
    decodeSlots(
      {
        slots: [
          ["0", "current", "实习生"],
          ["0", "employer", "腾讯"],
          ["edu", "school", "清华大学"],
          ["0.0", "metric", "提高90%"],
          ["0.0", "__proto__", "幂等键"],
        ],
      },
      source,
    ),
  ).toBeUndefined();
  expect(
    decodeSlots({ slots: [["0.2", "planned", "计划负责分库迁移"]] }, source),
  ).toEqual([["0.1", "planned", "计划负责分库迁移"]]);
  expect(
    decodeSlots({ slots: [["1.2", "planned", "计划负责分库迁移"]] }, source),
  ).toBeUndefined();
});
it("明确完成的个人工作不会因混合责任被整条抹去", () => {
  const { f } = fixture();
  f.entries[0].points[0] = "团队负责数据清洗，我独立完成回放验证。";
  expect(
    adaptFacts(f, [["0.0", "other", "团队负责"]]).facts.entries[0].points[0],
  ).toContain("独立");
});
it("仅一次文本提取，跨排版复用，改正文重跑，异常时回退", async () => {
  const { f, source, packet } = fixture();
  const cache: ReviewCache = new Map();
  const fetch = vi.fn(
    async () =>
      new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  slots: [["edu", "school", "天津大学"]],
                }),
              },
            },
          ],
        }),
      ),
  );
  vi.stubGlobal("fetch", fetch);
  const run = async (input: typeof source) => {
    const session = perspectives(
      packet,
      {
        baseUrl: "https://api.deepseek.com/v1",
        model: "deepseek-flash",
        apiKey: "mock",
      },
      cache,
      new AbortController().signal,
      () => {},
    );
    const value = await session.run(
      "facts",
      "核对",
      slotPrompt,
      input,
      (x) => decodeSlots(x, input),
      500,
    );
    return { value, state: session.tasks[0].state };
  };
  expect((await run(source)).state).toBe("完成");
  expect((await run(slotInput({ ...f, bodyPt: 14 }, packet))).state).toBe(
    "复用",
  );
  expect(fetch).toHaveBeenCalledTimes(1);
  const body = JSON.parse(
    (fetch.mock.calls as unknown as [string, RequestInit][])[0][1]
      .body as string,
  );
  expect(body.thinking.type).toBe("disabled");
  expect(body.messages[1].content).not.toContain("private");
  fetch.mockRejectedValueOnce(new Error("offline"));
  expect((await run({ ...source, education: "新大学" })).state).toBe(
    "本地补充",
  );
  expect(fetch).toHaveBeenCalledTimes(2);
});
it("额外输入遮盖联系方式和链接", () => {
  const { f, packet } = fixture();
  const input = slotInput(
    { ...f, awards: "test@example.com 13812345678 https://foo.invalid" },
    packet,
  );
  expect(input.awards).not.toMatch(/example|13812345678|foo/);
});

import replay from "./factSlots.replay.json";
// Frozen responses, no provider or credentials needed. First seven used
// implicit point indices, the remaining five used explicit references.
it("回放七方向任职样本和五个客户项目，逐组比较原始、本地、模型结果", () => {
  const counts = [0, 0, 0],
    falseHits = [0, 0, 0],
    excluded = [0, 0, 0];
  for (const [i, { raw }] of replay.entries()) {
    const { f, target } = fixture(i % 7);
    if (i >= 7)
      f.entries[0].heading =
        "示例科技 | 客户项目 " +
        examples[i % 7].employer +
        " | " +
        examples[i % 7].role;
    f.awards = "校程序设计竞赛二等奖";
    f.entries.push({
      id: "2",
      group: "开源经历",
      heading: "RiverBox | 上游仓库 6.2k Stars",
      title: "RiverBox",
      points: ["修复任务取消后重试未停止的问题，PR 已合并。"],
    });
    const source = slotInput(f, prepare(f.entries, target));
    const slots = decodeSlots(raw, source);
    expect(slots).toBeDefined();
    expect(slots?.some((s) => s[1] === "current")).toBe(false);
    const assisted = adaptFacts(f, slots).facts;
    const local = adaptFacts(f).facts;
    expect(local.entries[0].points).toEqual([f.entries[0].points[0], ""]);
    expect(assisted.entries[0].points).toEqual(local.entries[0].points);
    for (const [group, facts] of [f, local, assisted].entries()) {
      const score = scoreReport(
        evaluate(facts, target),
        facts,
        false,
        {},
        new Date(2026, 11, 16),
      );
      const medals = score.extra?.lines.map((m) => m.symbol) ?? [];
      expect(medals).not.toContain("star");
      if (medals.includes("work")) (i < 7 ? counts : falseHits)[group]++;
      if (!facts.entries[0].points[1]) excluded[group]++;
    }
  }
  expect(counts).toEqual([0, 7, 7]);
  expect(falseHits).toEqual([0, 0, 0]);
  expect(excluded).toEqual([0, replay.length, replay.length]);
});
