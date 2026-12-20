import { expect, it } from "vitest";
import { reviewCopy, scoreChange } from "./reviewCopy";

const running=(id:string)=>({id,state:"执行中" as const});
it("follows active work, not queued tasks",()=>{
  const kinds=["工作实践","项目","开源贡献"];
  const copy=reviewCopy("经典",[{id:"M3",state:"排队"},running("P:2")],kinds,false,false,false);
  expect(copy.detail).toContain("社区");
  expect(copy.phase).toBe("inspect");
  expect(reviewCopy("mean",[running("M3")],kinds,false,false,false).phase).toBe("layout");
  expect(reviewCopy("幼师",[running("synthesis")],kinds,false,true,false).detail).toContain("跳过");
});
it("changes tone without inventing progress",()=>{
  const titles=(["幼师","经典","mean"] as const).map(t=>reviewCopy(t,[running("M2")],[],false,false,false).title);
  expect(new Set(titles).size).toBe(3);
  expect(reviewCopy("经典",[],[],true,false,false).title).toContain("又见面");
});
it("reports comparable differences without implying improvement",()=>{
  expect(scoreChange(null,86)).toBe("");
  expect(scoreChange(86,86)).toBe("与上次同分");
  expect(scoreChange(86.1,85.9)).toBe("比上次低 0.2 分");
});

it("只展示正在并行执行的评测任务",()=>{
  const copy=reviewCopy("经典",[running("B:0"),running("M5"),running("portfolio")],[],false,false,false);
  expect(copy.detail).toBe("并行处理 · 经历审阅、岗位匹配、跨经历分析");
});
