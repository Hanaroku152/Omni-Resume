import { expect, it } from "vitest";
import { scoreMedals } from "./medals";
import { entryEvidence } from "./practice";
import type { WorkRecord } from "./experience";
import type { Facts, Evaluation } from "./engine";

function internships(rare = false) {
  const entries = ["腾讯", "美团", "百度", "腾讯"].map((title,i)=>({
    title, heading:title+" | 后端实习", group:"实习经历", id:String(i), points:["开发订单系统"]
  }));
  const jobs = entries.map((_,entry)=>({
    entry, merit:80, platform:rare && entry===1 ? "S+" : "S", owned:true,
  } as WorkRecord));
  return scoreMedals({entries} as Facts, {target:{},kinds:entries.map(()=>"工作实践")} as Evaluation,
    entries.map(e=>entryEvidence(e,"后端开发")),jobs);
}

it("三段名企实习叠放，重复条目不增加次数或分数",()=>{
  const result=internships();
  expect(result.extra?.lines).toHaveLength(1);
  expect(result.extra?.lines[0].occurrences).toHaveLength(3);
  expect(result.extraPoints).toBe(1);
});
it("顶级名企不叠加普通名企的次数",()=>{
  const result=internships(true);
  expect(result.extra?.lines[0].rare).toBe(true);
  expect(result.extra?.lines[0].occurrences).toBeUndefined();
  expect(result.extraPoints).toBe(2);
});
