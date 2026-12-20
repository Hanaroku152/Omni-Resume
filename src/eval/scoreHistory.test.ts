import { it,expect,vi,afterEach } from "vitest";
import {geometry,readScores,writeScores} from "./scoreHistory";

afterEach(()=>vi.unstubAllGlobals());

it("keeps equal scores flat and small changes subtle",()=>{
  const coords=geometry([85,85,85.1].map((score,time)=>({score,time})),100,28);
  expect(coords[0].y).toBe(coords[1].y);
  expect(coords[1].y-coords[2].y).toBeCloseTo(.18);
  expect(coords.map(p=>p.x)).toEqual([5,50,95]);
});

it("isolates documents and clears only the selected history",()=>{
  const data=new Map<string,string>();
  vi.stubGlobal("localStorage",{getItem:(key:string)=>data.get(key),setItem:(k:string,v:string)=>data.set(k,v),removeItem:(k:string)=>data.delete(k)});
  vi.stubGlobal("window",new EventTarget());
  const points=[{score:87,time:1234}];
  expect(writeScores("a",points)).toBe(true);
  expect(readScores("b")).toEqual([]);
  writeScores("b",points);
  writeScores("a",[]);
  expect(readScores("a")).toEqual([]);
  expect(readScores("b")).toEqual(points);
});

it("compares the supplied JD independently of extracted phrases, but isolates job and model changes",async()=>{
  const {trendScope}=await import("./evaluationStore");
  const scope=(label:string,jd="岗位要求",model="demo",stage="应届校招")=>{
    const target={stage,roles:["后端"],needs:[{label,bonus:false}]};
    const evaluation={version:"1",target,weights:{work:25}};
    const key=JSON.stringify(["1",target,evaluation.weights])+
      JSON.stringify([model,"url","vision","url",true,jd,target.needs,"deep-evidence-v2"]);
    return trendScope({report:{evaluation},last:{key},mode:"full"} as unknown as Parameters<typeof trendScope>[0]);
  };
  const base=await scope("服务端");
  expect(base).toMatch(/^[a-f0-9]{64}$/);
  expect(await scope("后端")).toBe(base);
  expect(await scope("后端","不同岗位")).not.toBe(base);
  expect(await scope("后端",undefined,"other")).not.toBe(base);
  expect(await scope("后端",undefined,undefined,"暑期实习")).not.toBe(base);
});
