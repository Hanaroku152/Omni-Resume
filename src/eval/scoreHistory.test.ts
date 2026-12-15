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
