import { expect, it } from "vitest";
import runs from "./technicalReading.fixture.json";
import { sample, cases } from "./technicalReading.samples";
import { readingInput, technicalExamples } from "./technicalReading";

cases.forEach(([role], i) => {
  it(role + " 两轮均保留有验证的实现、去重并排除弱证据", () => {
    const data = readingInput(sample(i));
    for (const run of [runs[i], runs[i + 7]]) {
      expect(
        technicalExamples(run.raw, data)
          .map((x) => x.ref)
          .sort(),
      ).toEqual(["0.0", "5.0"]);
    }
  });
});
it("拒绝伪造、重复引用、跨条引用及空响应", () => {
  const data = readingInput(sample(0));
  const row = runs[0].raw.readings[0];
  for (const readings of [
    [row, row],
    [[...row.slice(0, 7), "伪造结果"]],
    [["3.0", ...row.slice(1)]],
    [],
    null,
  ]) {
    expect(technicalExamples({ readings }, data)).toEqual([]);
  }
});
it("计划和旁听即使被误标为主导也不采信", () => {
  const data = readingInput(sample(0));
  const row = runs[0].raw.readings[0];
  for (const prefix of ["计划", "导师负责"]) {
    data.entries[0].points[0].text = prefix + row[6] + row[7];
    expect(technicalExamples({ readings: [row] }, data)).toEqual([]);
  }
});

import { entryEvidence } from "./practice";
const examples = [
  ["把支付回调改为按订单号串行提交", "同等并发下冲突率由9%降至1%"],
  ["将工具调用改为先写操作日志再发送", "固定任务集上误发率从5%降至1%"],
  ["将首屏图片替换为分辨率自适应资源", "同一设备冷启动时间从4秒缩短至2秒"],
  ["重写了跨卡张量分片的传输队列", "相同负载下吞吐从24增至38"],
  ["重构粗排链路，采用分层困难负样本", "同批样本的召回率由73%升至81%"],
  ["把浏览器上下文改为逐例销毁", "同一批用例误报率由7%降至2%"],
  ["引入按序列长度分桶的动态批次", "同等显存下每秒样本数由15增至22"],
];
examples.forEach(([method, quote], i) => {
  it(cases[i][0] + " 自然表述、混合责任及失效引用", () => {
    const data = readingInput(sample(i));
    const point = data.entries[0].points[0];
    const raw = {
      readings: [
        [point.ref, "参与", "复杂", "验证", "对照", "工程", method, quote],
      ],
    };
    point.text = method + "。" + quote + "。";
    expect(technicalExamples(raw, data)).toHaveLength(1);
    const withProof = {
      points: [point.text],
      technicalProof: [{ index: 0, method, quote }],
    };
    expect(entryEvidence(withProof, cases[i][0]).verified).toHaveLength(1);
    expect(entryEvidence({ ...withProof, points: ["仅做记录"] }).depth).toBe(0);
    for (const prefix of [
      "我仅负责记录，同事实现了方案，",
      "团队主导，我仅旁听。",
      "没有通过复核。",
      "计划下个月改造。",
    ]) {
      point.text = prefix + method + "。" + quote + "。";
      expect(technicalExamples(raw, data)).toEqual([]);
    }
  });
});
it("未通过、部分通过和通过率不构成回归通过", () => {
  const data = readingInput(sample(0));
  const method = "我重写了任务分发器的锁释放逻辑";
  for (const quote of [
    "回归用例未通过",
    "回归用例部分通过",
    "回归用例通过率仅10%",
  ]) {
    data.entries[0].points[0].text = method + "。" + quote;
    expect(
      technicalExamples(
        {
          readings: [
            ["0.0", "主导", "复杂", "实现", "复现", "工程", method, quote],
          ],
        },
        data,
      ),
    ).toEqual([]);
  }
});
