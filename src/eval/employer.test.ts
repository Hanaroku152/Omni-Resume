import { it, expect } from "vitest";
import { classifyEmployer } from "./employer";
import employers from "./employers.json";

it("每个企业与别名都能命中相同档位", () => {
  for (const [tier, rows] of Object.entries(employers)) {
    for (const row of rows)
      for (const name of row.split("|"))
        expect(
          classifyEmployer(
            name + " | 开发实习生",
            "实习",
            "后端开发",
            "实现服务",
          )?.platform,
          name,
        ).toBe(tier);
  }
});
it.each([
  ["米哈游 | 游戏引擎组", "游戏开发", "开发渲染管线", "S"],
  ["PingCAP | TiDB 内核", "后端开发", "实现查询优化", "S"],
  ["宇树科技 | 机器人感知算法", "计算机视觉", "负责 SLAM 定位建图", "S"],
  ["大疆 | 飞控固件", "嵌入式开发", "实现传感器融合", "S+"],
  ["智谱 | 推理引擎", "AI Infra", "负责推理加速和算子优化", "S+"],
  ["字节跳动 | 模型训练", "大模型算法", "负责预训练", "S+"],
])("专项升档只发生一次 %s", (header, role, tasks, expected) => {
  expect(classifyEmployer(header, "实习", role, tasks)?.platform).toBe(
    expected,
  );
});
it("岗位、团队、实际任务必须同时匹配", () => {
  const header = "大疆 | 飞控固件";
  expect(
    classifyEmployer(header, "实习", "前端开发", "实现驱动")?.platform,
  ).toBe("S");
  expect(
    classifyEmployer(header, "实习", "嵌入式开发", "编写业务接口")?.platform,
  ).toBe("S");
  expect(
    classifyEmployer("大疆 | 开发实习生", "实习", "嵌入式开发", "实现驱动")
      ?.platform,
  ).toBe("S");
});
it.each([
  "腾讯外包",
  "腾讯 | 驻场开发",
  "腾讯云 API 接入",
  "OpenAI API",
  "企业微信集成",
  "GooglePlay",
  "字节跳动 | 校园大使",
  "腾讯科技服务商",
  "字节开源贡献",
  "未知公司 | 腾讯项目",
])("不从客户或产品推断任职 %s", (header) => {
  expect(
    classifyEmployer(header, "实习", "后端开发", "负责开发腾讯云接口"),
  ).toBeUndefined();
});
