import { it, expect } from "vitest";
import { curate } from "./curate";
import type { Note } from "./manuscript";

const note = (id: string, body: string, options: Partial<Note> = {}): Note => ({
  lineId: id,
  title: body,
  body,
  type: "AI",
  ...options,
});
import { contradictsBaseline } from "./structure";
it("相同统计问题命中整句和子句时只保留一次",()=>{
  const full=note("a","82.7% 的统计口径待说明",{rule:"M2",quote:"响应时间缩短，数据准确性达82.7%"});
  const part=note("a","82.7% 缺少样本量",{rule:"proof",quote:"数据准确性达82.7%"});
  expect(curate([full,part],[])).toHaveLength(1);
});
it("单点性能不强求基线，真实改善仍可追问",()=>{
  const ask="未给出对照基线，无法判断变化。";
  expect(contradictsBaseline(ask,"固定负载下 P99 延迟为 50ms")).toBe(true);
  expect(contradictsBaseline(ask,"P99 延迟降低至 50ms")).toBe(false);
});
it("同一指标口径跨引文去重，另一项表达建议保留",()=>{
  const a=note("x","准确率 91% 未说明评测集",{quote:"响应耗时降至两秒",rule:"M2"});
  const b=note("x","91% 的样本来源需要说明",{quote:"准确率达91%",rule:"proof"});
  const c=note("y","把关键结果前置，拆开两项改动",{quote:"采用多个机制",rule:"M4"});
  const result=curate([a,b,c],["后端开发"]);
  expect(result).toHaveLength(2);
  expect(result).toContain(c);
  expect(result).toContain(b);
});
it("同条经历的不同指标即便数值相同也保留，重复提问优先准确引文",()=>{
  const rows=["准确率","召回率"].map(m=>note("x",m+" 91% 的样本口径需要说明",{title:"统计范围",quote:m+"为91%"}));
  expect(curate(rows,[])).toHaveLength(2);
  const wrong=note("x","准确率没有说明评测集",{quote:"P95 为 40ms"});
  const correct=note("x","注明统计样本构成",{quote:"准确率为91%"});
  expect(curate([wrong,correct],[])).toEqual([correct]);
});
it("一段中的改善主张不能转移到另一项单点性能",()=>{
  const line="命中率提升 12%，固定负载下 P95 延迟为 69ms";
  expect(contradictsBaseline("P95 延迟缺少对照基线",line)).toBe(true);
  expect(contradictsBaseline("命中率缺少对照基线",line,"命中率提升 12%")).toBe(false);
});
const noise = Array.from({ length: 7 }, (_, i) =>
  note(String(i), "调整段落" + i),
);
it("同一处跨来源重复的诊断只留一份，独立建议仍保留", () => {
  const opts = { quote: "编写分页边界测试", dimension: "成果说服力" };
  const a = note("x", "已写测试，但未给执行结果或覆盖边界。", { ...opts, rule: "M2" });
  const b = note("x", "已写分页测试，但未给执行结果或覆盖边界，建议补充样例。", {
    ...opts, rule: "proof", quote: opts.quote + " · 计划压测",
  });
  const c = note("x", "说明压测使用的并发条件", { ...opts, rule: "proof" });
  const result = curate([a, b, c], ["测试开发"]);
  expect(result).toHaveLength(2);
  expect(result).toContain(c);
});
it("同一引文的统计风险和失败分流是两件事", () => {
  const quote = "只统计重试后的结果";
  const a = note("x", "通过率不能证明缺陷减少", { quote });
  const b = note("x", "请说明失败分流策略", { quote });
  expect(curate([a, b], ["测试开发"])).toEqual([a, b]);
});
it.each([
  ["Agent 开发", "任务编排缺少失败恢复"],
  ["后端开发", "并发更新可能丢失"],
  ["前端开发", "LCP 要标明缓存状态"],
  ["AI Infra", "注明显存与吞吐的取舍"],
  ["推荐算法", "说明负采样比例"],
  ["测试开发", "补回归断言"],
  ["大模型算法", "说明同源样本切分"],
])("%s 的主要技术问题不能被排版建议挤掉", (role, body) => {
  const key = note("last", body, {impact:"core"});
  const result = curate([...noise, key], [role]);
  expect(result).toContain(key);
  expect(result).toHaveLength(5);
});
it("核对与严重问题不设硬上限，同一行的独立风险均保留", () => {
  const risks = noise.map((n) => ({ ...n, severity: "优先" as const }));
  const check = note("0", "日期冲突", { type: "核对" });
  const leak = note("0", "数据泄漏");
  expect(curate([...risks, check, leak, check, note("9", "次要")], [])).toEqual(
    [...risks, check, leak],
  );
});
it("保留原始改写与锚点，压缩跨经历同类建议，不凑数", () => {
  const edit = note("b", "补充负载条件", {
    entry: 1,
    edit: { original: "原句", action: "说明压测条件", order: 0 },
  });
  expect(
    curate(
      [
        note("a", "缺少测试环境", { entry: 0 }),
        edit,
        note("c", "建议进一步量化成果。"),
      ],
      [],
    ),
  ).toEqual([edit]);
  expect(curate([], [])).toEqual([]);
  expect(curate(noise, [], 2)).toHaveLength(7);
});
it("亮点和建议分开计数，保留不同经历，避免同一位置冲突", () => {
  const positives = noise.map((n, i) => ({
    ...n,
    type: "亮点" as const,
    entry: i < 3 ? 0 : i,
  }));
  expect(
    curate([...positives, note("0", "核对口径", { type: "核对" })], []).map(
      (n) => n.lineId,
    ),
  ).toEqual(["0", "1", "3"]);
});

it("四行长段比不带改稿的局部换词更值得占一个名额",()=>{
 const minor=note("word","将“版本”改为明确的版本号",{edit:{original:"版本",action:"改词",order:0}});
 const dense=note("long","把结果提前",{rule:"L2",type:"建议",severity:"优化",targets:[{id:"long",kind:"block",boxes:[{x:0,y:0,w:1,h:1,page:0}]}]});
 const chosen=curate([minor,dense,...Array.from({length:4},(_,i)=>note(String(i),"需核对"+i,{severity:"优先"}))],[]);
 expect(chosen).toContain(dense);
 expect(chosen).not.toContain(minor);
});

it("同一长段可保留不同的规模与结果引文，整段核对和重叠引文不能叠加亮点",()=>{
 const scope=note("one","明确了处理规模",{type:"亮点",rule:"C1",quote:"每秒三千个请求"});
 const issue=note("one","核对基线",{quote:"延迟降低一半"});
 expect(curate([issue,scope],[])).toEqual([issue,scope]);
 expect(curate([{...issue,quote:scope.quote},scope],[])).toHaveLength(1);
 expect(curate([{...issue,type:"核对"},scope],[])).toHaveLength(1);
});

it("块级定位将不同口径的负载亮点与基线建议放入同一张卡片",()=>{
 const scope=note("one","规模明确",{title:"保留负载规模",type:"亮点",rule:"C1",quote:"每秒 300 个请求",
   targets:[{id:"one",kind:"block",boxes:[{x:0,y:0,w:1,h:1,page:1}]}]});
 const issue=note("one","说明比较对象",{rule:"C2",quote:"延迟降低一半"});
 const result=curate([issue,scope],[]);
 expect(result).toHaveLength(1);
 expect(result[0].body).toContain("每秒 300 个请求");
 expect(issue.body).toBe("说明比较对象");
});
