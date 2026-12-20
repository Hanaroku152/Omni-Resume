import { technicalExamples } from "./technicalReading";
import { entryEvidence } from "./practice";
import { fixture } from "./recognition.samples";
import { it, expect, describe } from "vitest";
import { parseMarkdown } from "../flow";
import { describeLines } from "./document";
import { pdfDocument, readLines, type PdfPage } from "../pdfLayout";
import { prepare } from "./judge";
import { decodeSlots, slotInput, adaptFacts } from "./factSlots";
import { extractEvidence, resolveEvidence } from "./verifiedFacts";
import { readTechnical, reviewSources } from "./technicalReading";
import type { Facts } from "./engine";
import { missingTextBands, mergeRecognized } from "../pdfCoverage";
import { educationRecord } from "./education";
import { graduationMonth } from "./candidate";
import { diagnostic, updatedLog } from "./diagnostics";

const formats = ["编辑器", "PDF", "分栏跨页", "扫描件"];
function pagesFor(data: ReturnType<typeof fixture>, format: number) {
  const { group, heading, points } = data;
  const side = format === 2;
  const page = (rows: string[], two = false): PdfPage => ({
    width: 600,
    height: 840,
    image: "",
    confidence: format === 3 ? 85 : undefined,
    runs: rows
      .map((text, i) => ({
        text,
        x: two ? 222 : 26,
        y: 50 + i * 22,
        w: Math.min(two ? 350 : 540, text.length * 10),
        h: 11,
        bold: format !== 3 && (text === heading || text === group),
      }))
      .concat(
        two
          ? ["专业技能", "开发", "测试", "协作", "文档"].map((text, i) => ({
              text,
              x: 24,
              y: 50 + i * 22,
              w: 80,
              h: 11,
              bold: false,
            }))
          : [],
      ),
  });
  const text = points.map((p) => "• " + p);
  return side
    ? [
        page([group, heading, text[0], "• 整理文档。", "• 核对记录。"], true),
        page(["第 2 页", ...text.slice(1), "• 补充单元测试。"]),
      ]
    : [page([group, heading, ...text])];
}
describe.each(formats.map((format, i) => [format, i] as const))(
  "%s",
  (_, mode) => {
    for (let i = 0; i < 84; i++) {
      const data = fixture(i),
        { role, index, group, heading, points } = data;
      it(role + " " + index, () => {
        const entries =
          mode === 0
            ? describeLines(
                parseMarkdown(
                  [
                    "## " + group,
                    "### " + heading,
                    ...points.map((p) => "- " + p),
                  ].join("\n"),
                ),
              ).entries
            : pdfDocument("虚构", pagesFor(data, mode)).facts.entries;
        expect(entries).toHaveLength(1);
        const target = { roles: [role], stage: "日常实习", needs: [] };
        const packet = prepare(entries, target);
        expect(packet.entries[0].kind).toBe(
          [0, 1, 9].includes(index)
            ? "工作实践"
            : index === 7
              ? "开源贡献"
              : "项目",
        );
        expect(points.every((p) => entries[0].points.includes(p))).toBe(true);
        const f = { entries } as Facts;
        const resolved = adaptFacts(f).facts.entries[0];
        expect(resolved.excluded.includes(0)).toBe(index === 5 || index === 6);
        if (index === 9) expect(resolved.employer).toBeUndefined();
      });
    }
  },
);
it("扫描件无粗体也能分开相邻项目，页码不并入正文", () => {
  const page = pagesFor(fixture(0), 3)[0];
  page.runs.push(
    { ...page.runs[1], y: 116, text: "新材料实验室" },
    { ...page.runs[2], y: 138, text: "• 实现检索任务。" },
  );
  expect(readLines([page]).filter((r) => r.kind === "entry")).toHaveLength(2);
});
it("不把技术栈或背景变成正文，不凭空删除个人操作", () => {
  const points = [
    "• 项目背景：模拟支付系统",
    "• 技术栈：Java",
    "• 团队负责数据，个人只做数据清洗。",
  ];
  const entries = describeLines([
    { id: "g", kind: "section", text: "项目经历" },
    { id: "t", kind: "entry", text: "白帆" },
    ...points.map((text, i) => ({ id: "p" + i, kind: "bullet", text })),
  ]).entries;
  expect(
    prepare(entries, { roles: [], needs: [], stage: "社招" }).entries[0].roles,
  ).toEqual(["背景", "技能", "正文"]);
  expect(adaptFacts({ entries } as Facts).facts.entries[0].points[2]).toContain(
    "数据清洗",
  );
});
it("不同指标各自保留，重复只算一次，计划不被认作已交付", () => {
  const d = fixture(8),
    entries = [{ id: "e", title: d.heading, group: d.group, points: d.points }];
  const f = { entries } as Facts;
  const p = reviewSources(
    slotInput(
      f,
      prepare(entries, { stage: "社招", roles: [d.role], needs: [] }),
    ),
    { roles: [d.role] } as ReturnType<typeof prepare>,
  );
  const a = ["0.0", "metric", "冲突率从9%降至3%"],
    b = ["0.0", "metric", "内存占用从4GB增加至6GB"];
  expect(
    decodeSlots({ slots: [a, b, a, ["0.0", "metric", "冲突率从3%升至9%"]] }, p),
  ).toEqual([a, b]);
  const raw = {
    readings: [
      ["0.0", "主导", "复杂", "验证", "对照", "工程", d.method, d.proof],
    ],
    links: [["0.0", "直接", "工作实践", d.heading]],
  };
  const match = extractEvidence(raw, p);
  expect(match?.verified).toHaveLength(1);
  const result = resolveEvidence(f, match).facts.entries[0];
  expect(result.identity).toBeUndefined();
  expect(result.directTasks).toHaveLength(1);
  expect(result.technicalProof).toHaveLength(1);
  expect(
    resolveEvidence(
      { ...f, entries: [{ ...entries[0], points: ["其他工作"] }] },
      match,
    ).facts.entries[0].directTasks,
  ).toEqual([]);
});

it("只补图片区域，不重写原文字层", () => {
  const pixels = new Uint8ClampedArray(420 * 600 * 4);
  const runs = [40, 65, 85, 105, 125].map((y) => ({
    x: 32,
    y,
    h: 10,
    w: 220,
    text: "原生正文",
  }));
  for (const run of runs)
    for (let x = 36; x < 235; x += 7)
      pixels[((run.y + 5) * 420 + x) * 4 + 3] = 255;
  expect(missingTextBands(pixels, 420, 600, runs)).toBe(false);
  expect(missingTextBands(pixels, 420, 600, runs.slice(0, 1))).toBe(true);
  expect(
    mergeRecognized(runs, [
      { ...runs[1], text: "错误重复" },
      { ...runs[2], x: 285, w: 80, text: "缺失文字" },
    ]).map((r) => r.text),
  ).toEqual([...runs.map((r) => r.text), "缺失文字"]);
});
it("日期归入对应标题，重复页眉和页码不接到上一段工作", () => {
  const page = pagesFor(fixture(0), 1)[0];
  const header = { ...page.runs[0], y: 8, text: "海棠简历" };
  const date = { ...page.runs[1], y: 93, text: "2024.06 - 2024.09" };
  page.runs[2].y = 117;
  page.runs.push(header, date);
  const doc = pdfDocument("虚构", [
    page,
    {
      ...page,
      runs: [
        header,
        { ...page.runs[2], text: "• 继续回归测试。" },
        { ...header, text: "第 2 页", y: 809 },
      ],
    },
  ]);
  expect(doc.facts.entries).toHaveLength(1);
  expect(doc.facts.entries[0].heading).toContain(date.text);
  expect(doc.facts.entries[0].points).toEqual([
    fixture(0).points[0],
    "继续回归测试。",
  ]);
});
it("学位与交换、拟入学记录分开，不推断未写学制的研究生毕业年", () => {
  const record = educationRecord(
    "24级本科 青屿大学\n2025.03 - 2025.09 远岚大学 硕士交换生\n明年拟录取硕士",
  );
  expect(record.degree).toBe("本科");
  expect(graduationMonth(record.source)).toBe("2028-06");
  expect(graduationMonth("2024级硕士")).toBe("");
  expect(graduationMonth("2024级本科 学制五年")).toBe("2029-06");
});
function single(text: string) {
  const entries = [
    { id: "test", title: "验证任务", points: [text], group: "项目经历" },
  ];
  const packet = prepare(entries, {
    stage: "社招",
    roles: ["后端开发"],
    needs: [],
  });
  return reviewSources(slotInput({ entries } as Facts, packet), packet);
}
it("模型误标主导时，未启动的计划和已完成的本地测试分别核实", () => {
  const plan = "计划引入压测平台，暂未启动";
  const wrong = {
    readings: [["0.0", "主导", "无实现", "未交付", "无", "未证实", "", plan]],
  };
  expect(readTechnical(wrong, single(plan))?.[0][1]).toBe("计划");
  const method = "我负责实现订单过期清理";
  for (const [quote, state] of [
    ["已完成接口测试，未上线", "验证"],
    ["尚未完成测试", "未交付"],
    ["计划完成测试", "未交付"],
    ["测试失败", "未交付"],
  ]) {
    const raw = {
      readings: [
        ["0.0", "参与", "常规", "未交付", "无", "未证实", method, quote],
      ],
    };
    expect(readTechnical(raw, single(method + "。" + quote))?.[0][3]).toBe(
      state,
    );
  }
});
it("同句多个变化各自绑定名称、方向和单位，排除目标和他人指标", () => {
  const method = "我负责改造图片压缩流程";
  const quote = "耗时由180ms缩短至75ms，峰值内存由3GB升至5GB";
  const raw = {
    readings: [["0.0", "参与", "常规", "实现", "单值", "工程", method, quote]],
  };
  expect(
    extractEvidence(raw, single(method + "，" + quote))?.slots?.map(
      (s) => s[2],
    ),
  ).toEqual(quote.split("，"));
  for (const prefix of ["目标是", "团队负责的版本"]) {
    expect(
      extractEvidence(raw, single(method + "，" + prefix + quote))?.slots
        ?.length ?? 0,
    ).toBe(0);
  }
});
it("已合并和已上线独立核验，不能截断否定语", () => {
  const raw = { slots: [["0.0", "accepted", "已合并"]] };
  expect(decodeSlots(raw, single("上游已合并，尚未上线"))).toEqual(raw.slots);
  expect(decodeSlots(raw, single("预计已合并，实际未合并"))).toBeUndefined();
});
it("事实诊断只留下可核验计数", () => {
  const counts = { points: 5, readings: 3, grounded: 2, metrics: 1 };
  const log = diagnostic(
    [
      {
        id: "facts",
        title: "私人项目",
        state: "完成",
        ms: 80,
        reuse: 0,
        factCounts: counts,
      },
    ],
    "PDF",
    "结束",
    84,
  );
  const stored = updatedLog(log, "[]");
  expect(stored).not.toContain("私人项目");
  expect(JSON.parse(stored)[0].tasks[0]).toMatchObject({
    factPoints: 5,
    factReadings: 3,
    factGrounded: 2,
    factMetrics: 1,
  });
});

it("跨人归属必须和原文一致，混合职责保留本人条目和坐标", () => {
  const quote = "由同事独立完成审批服务";
  const raw = {
    readings: [["0.0", "他人", "无实现", "未交付", "无", "未证实", "", quote]],
    slots: [],
  };
  for (const text of [
    quote,
    quote + "，我负责退款核对。",
    quote + "。个人承担上线和回归。",
  ]) {
    const f = {
      entries: [
        {
          id: "a",
          title: "订单改造",
          points: [text],
          pointIds: ["node"],
          group: "实习经历",
        },
      ],
    } as Facts;
    const resolved = resolveEvidence(f, extractEvidence(raw, single(text)))
      .facts.entries[0];
    expect(resolved.excluded).toEqual(text === quote ? [0] : []);
    expect(resolved.pointIds).toEqual(["node"]);
    expect((resolved.originalPoints ?? resolved.points)[0]).toEqual(text);
  }
});
it("语义判定可以补充模糊标题，不能用另一个要点的证据或把计划升级为生产", () => {
  const method = "我实现租户级数据隔离",
    quote = "完成了接口验证";
  const entries = [
    {
      id: "a",
      title: "星禾 | 工程师",
      group: "工程实践",
      points: [method + "。" + quote + "。", "另一个模块全量上线。"],
    },
  ];
  const f = { entries } as Facts;
  const p = reviewSources(
    slotInput(
      f,
      prepare(entries, { roles: ["后端开发"], needs: [], stage: "社招" }),
    ),
    { roles: ["后端开发"] } as ReturnType<typeof prepare>,
  );
  const row = ["0.0", "参与", "常规", "验证", "无", "未证实", method, quote];
  const links = [["0.0", "直接", "工作实践", "星禾 | 工程师"]];
  const out = resolveEvidence(f, extractEvidence({ readings: [row], links }, p))
    .facts.entries[0];
  expect(out.identity).toBe("工作实践");
  expect(out.directTasks?.[0].role).toBe("后端开发");
  expect(
    extractEvidence(
      { readings: [[...row.slice(0, -1), "另一个模块全量上线"]], links },
      p,
    ),
  ).toBeUndefined();
  expect(
    readTechnical(
      { readings: [[...row.slice(0, 3), "生产", ...row.slice(4)]] },
      single(method + "。" + quote + "，预计上线。"),
    ),
  ).toBeUndefined();
});

it.each(Array.from({ length: 7 }, (_, i) => fixture(12 * i)))(
  "$role 在提取超时时不会因前后文丢失独立验证",
  ({ role, method, proof }) => {
    const own = "本人" + method + "。" + proof;
    const measured = (text: string) =>
      entryEvidence({ points: [text] }, role).verified.length;
    expect(measured("同事负责准备环境。" + own + "未来计划做更多实验。")).toBe(
      1,
    );
    expect(measured("计划" + method + "。" + proof)).toBe(0);
    expect(measured("本人" + method + "。团队负责另一模块。" + proof)).toBe(0);
  },
);

it("区分正常空结果与无效技术证据，空 slots 不掩盖错误",()=>{
  const input=single("实现队列去重");
  const clean={readings:[],slots:[],links:[]};
  const codes:string[]=[];
  expect(extractEvidence(clean,input,c=>codes.push(c))?.readingCount).toBe(0);
  expect(extractEvidence({...clean,readings:[["错误"]]},input,c=>codes.push(c))).toBeUndefined();
  expect(codes).toEqual(["empty","enum","readings"]);
});

it("PDF 文字层多余的空格不计入技术引文长度，重复和错引仍拒绝",()=>{
  const method="负责实现订单处理流程的异步队列消费与重复请求去重校验";
  const spaced=method.split("").join(" ");
  const raw={readings:[["0.0","参与","常规","实现","无","工程",method,""]]};
  expect(readTechnical(raw,single(spaced))?.[0][6]).toBe(spaced);
  expect(readTechnical(raw,single(spaced+"。"+method))).toBeUndefined();
  expect(readTechnical(raw,single("负责实现另一个服务"))).toBeUndefined();
});

it("中性判断不能掩盖其余事实错引，但完整中性结果无需补审",()=>{
  const input=single("了解队列基础");
  const neutral=["0.0","未知","无实现","未交付","无","未证实","",""];
  expect(extractEvidence({readings:[neutral],slots:[]},input)?.readingCount).toBe(1);
  expect(extractEvidence({readings:[neutral,["0.1","参与","常规","实现","无","工程","不存在的实现",""]],slots:[]},input)).toBeUndefined();
});

it("原文可核实的同条件比较不要求固定动词或数字箭头",()=>{
  const method="按租户隔离待发送的队列",quote="两组并发量一致，实验组尾延迟仅为原方案的一半";
  const source=single(method+"。"+quote+"。");
  const raw={readings:[["0.0","参与","复杂","验证","对照","工程",method,quote]]};
  expect(technicalExamples(raw,source)).toHaveLength(1);
});
