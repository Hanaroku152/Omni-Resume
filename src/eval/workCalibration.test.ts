import { expect,it } from "vitest";
import { workScore,type WorkRecord } from "./experience";
import { stages } from "./profiles";

function placement(merit:number,output:number): WorkRecord {
  return {entry:0,title:"研发",type:"日常实习",summary:"",owned:true,hasWorkEvidence:true,
    team:undefined,platform:undefined,promotion:undefined,relevant:true,match:18,ownership:15,
    depth:10,modelDepth:10,quality:25+output,measured:false,live:false,
    integrated:output>=10,delivered:output>=8,merit,output};
}

it("同一岗位交付等级不重复触发阶段和峰值奖惩",()=>{
  for (const stage of Object.keys(stages)) {
    const scores=[5,7,8,9,10,13].map(level=>workScore([placement(70,level)],stage));
    expect(new Set(scores).size).toBe(1);
  }
});

it("保留原始分差并可重复计算",()=>{
  const inputs=[placement(79,13),placement(81,10),placement(70,5)];
  const replay=()=>inputs.map(w=>workScore([w],"暑期实习"));
  expect(replay()).toEqual([77,79,68]);
  expect(replay()).toEqual([77,79,68]);
});
