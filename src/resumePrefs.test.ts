import {afterEach,expect,it,vi} from "vitest";
import {resumePrefs,saveResumePrefs} from "./resumePrefs";

afterEach(()=>vi.unstubAllGlobals());

it("keeps editing and review choices per draft, including primary role order",()=>{
  const store=new Map<string,string>();
  vi.stubGlobal("localStorage",{
    setItem:(k:string,v:string)=>store.set(k,v),
    getItem:(k:string)=>store.get(k),
    removeItem:(k:string)=>store.delete(k)
  });
  saveResumePrefs("a",{editorOpen:false,mode:"md"});
  const review={tone:"mean" as const,roles:["测试开发","前端开发"],needs:["private JD"]};
  saveResumePrefs("a",review);
  saveResumePrefs("b",{mode:"simple"});
  expect(resumePrefs("a")).toEqual({mode:"md",editorOpen:false,tone:"mean",roles:review.roles});
  expect([...store.values()].join("")).not.toContain("private JD");
  saveResumePrefs("a",null);
  expect(resumePrefs("a")).toEqual({});
  expect(resumePrefs("b")).toEqual({mode:"simple"});
});

it("falls back to defaults if browser storage is blocked",()=>{
  const denied=()=>{throw new Error("blocked")};
  vi.stubGlobal("localStorage",{getItem:denied,setItem:denied});
  saveResumePrefs("a",{stage:"社招"});
  expect(resumePrefs("a")).toEqual({});
});
