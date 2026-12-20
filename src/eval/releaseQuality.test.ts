import { expect, test } from "vitest";
import { mask, parseReply } from "./judge";
import { curate } from "./curate";
import { comparable } from "./scoreHistory";
import { scanLoad } from "./scanLoad";
import { incompleteDraft } from "./proofReading";
import { readEdits } from "./synthesis";
import type { Packet } from "./judge";
import { issueGroups } from "./proofAdvice";
import { moveSentences } from "./proofReading";

test("版本和评测指标保留，链接只保留类别", () => {
  const metrics = "torch@2.3.0 Recall@10";
  expect(mask(metrics)).toBe(metrics);
  expect(mask("https://github.com/example/demo/pull/42")).toBe("[开源PR链接]");
  expect(mask("贡献 github.com/example/demo/pull/42｜修复导出")).toBe("贡献 [开源PR链接]｜修复导出");
  for (const url of ["github.com/user/repo", "git@gitlab.com:user/repo.git", "Gitee.com/user", "https://example.com/doc(v1)?id=private"]) {
    expect(mask("个人项目 " + url + " · 100+ Stars")).toBe("个人项目 [隐藏] · 100+ Stars");
  }
  expect(mask("person@example.com")).not.toContain("person");
});
test("模型前言容错不接受多个对象", () => {
  expect(parseReply('结果如下 {"text":"}"}')).toEqual({text:"}"});
  expect(() => parseReply('{} {}')).toThrow();
});

test.each(["后端开发","前端开发","测试开发","AI Infra","Agent 开发","推荐算法","LLM 算法"])("%s 合并跨来源重复提醒，保留不同风险",role=>{
  const n = {type:"AI" as const,lineId:"x",quote:"样本一致率达到 92%",title:"指标解释",body:"一致率不能证明任务准确率"};
  const result=curate([n,{...n,entry:0,quote:"样本一致率达到 92%，耗时降低",title:"一致率与准确率"},{...n,title:"样本独立性",body:"存在训练数据泄漏"}],[role]);
  expect(result).toHaveLength(2);
  expect(result.some(x=>x.title==="样本独立性")).toBe(true);
});

test("历史口径缺失时不画趋势，岗位或模型不同不比较",()=>{
  const point={time:1,score:90};
  expect(comparable(point,point)).toBe(false);
  expect(comparable({...point,scope:"a"},{...point,scope:"b"})).toBe(false);
  expect(comparable({...point,scope:"a"},{...point,scope:"a"})).toBe(true);
});
test("连续长段与小字号叠加，缺少实测行数则不推断",()=>{
  const facts={stable:true,entries:[{points:Array(12).fill("一段"),pointRows:Array(12).fill(3)}]};
  const scan=(bodyPt:number)=>scanLoad({...facts,bodyPt} as Parameters<typeof scanLoad>[0]);
  expect(scan(8.6)!.readingLimit).toBeLessThan(scan(10)!.readingLimit);
  facts.entries[0].pointRows=[];
  expect(scan(8.6)).toBeUndefined();
});
test("保留完整指标句，禁止数值互换和待填直接应用",()=>{
  const source="吞吐为 800 QPS。延迟 P95 为 12 ms。";
  const packet={entries:[{points:[source]}]} as Packet;
  const draft=(text:string)=>readEdits([{entry:0,point:0,action:"把延迟结果放到开头，保留吞吐量。",draft:text}],packet)[0]?.draft;
  expect(draft("延迟 P95 为 12 ms。吞吐为 800 QPS。")).toBeDefined();
  expect(draft("延迟 P95 为 800 ms。吞吐为 12 QPS。")).toBeUndefined();
  expect(incompleteDraft("[[补：测试条件]]")).toBe(true);
});

test("单次整体压测无需逐组件归因，声称独立收益则保留质疑",()=>{
  const quote="固定负载压测，P95 延迟 38ms";
  const note={quote,title:"各环节收益",type:"AI" as const,body:"未分别证明收益"};
  expect(issueGroups([note],quote)).toHaveLength(0);
  expect(issueGroups([note],quote+"，各自贡献了 10%")).toHaveLength(1);
});

test("完整调序还原原稿加粗，拒绝调换数值和丢失上下文",()=>{
  expect(moveSentences("耗时 **18 ms**。吞吐 300 QPS。","吞吐 300 QPS。耗时 18 ms。")).toBe("吞吐 300 QPS。耗时 **18 ms**。");
  expect(moveSentences("耗时 18 ms。吞吐 300 QPS。","吞吐 18 QPS。耗时 300 ms。")).toBeUndefined();
  expect(moveSentences("实现异步处理。因此降低延迟。","因此降低延迟。实现异步处理。")).toBeUndefined();
});
