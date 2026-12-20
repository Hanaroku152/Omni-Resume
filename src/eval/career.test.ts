import { resumePlanning, candidateProfile } from "./candidate";
import { expect, it } from "vitest";
import { careerPlan, graduationMonth } from "./career";
import type { Evaluation } from "./engine";
import type { WorkRecord } from "./experience";

const directions = [
  {
    name: "Agent 开发",
    coverage: 70,
    abilities: [{ name: "效果评测", level: 0.25 }],
  },
  { name: "后端开发", coverage: 83, abilities: [{ name: "可靠性", level: 1 }] },
];
const work = {
  type: "实习",
  relevant: true,
  owned: true,
  match: 22,
  quality: 37,
} as WorkRecord;
function plan(
  month = 12,
  stage = "暑期实习",
  graduation = "2028-06",
  jobs = [work],
  limited = false,
) {
  const r = {
    target: { stage, roles: directions.map((d) => d.name) },
    abilities: [],
    blockers: [],
  } as unknown as Evaluation;
  return careerPlan(
    r,
    jobs,
    directions,
    "本科 202x.09 - 202x.06",
    { graduation, availability: limited ? "limited" : "" },
    new Date(2026, month - 1, 15),
  );
}
it("毕业日期只采信明确区间或毕业标记", () => {
  expect(graduationMonth("本科 2024.09 - 2028.06")).toBe("2028-06");
  expect(graduationMonth("本科 预计毕业：2028年6月")).toBe("2028-06");
  for (const range of ["2024.0X-2028.0X", "2024.09 — 2028.XX"]) {
    const profile = candidateProfile({stage:"暑期实习",roles:[],needs:[]}, "本科 "+range, {}, new Date(2026,11,15));
    expect(profile).toMatchObject({estimated:true,graduation:"2028-06",summerSpring:2027});
  }
  for (const s of [
    "2024.09 - 至今",
    "202x.09-202x.06",
    "2024.09 - 2028.13",
    "2026年5月 获奖",
  ])
    expect(graduationMonth(s)).toBe("");
});
it("同一份简历在暑期准备期与集中投递期得到不同安排", () => {
  const winter = plan();
  expect(winter.summerSpring).toBe(2027);
  expect(plan(1).summerSpring).toBe(2026);
  expect(plan(3).summerSpring).toBeUndefined();
  expect(plan(12,"暑期实习","2027-06").summerSpring).toBeUndefined();
  expect(winter.asOf).toBe("2026-12-15");
  expect(winter.route).toContain("后端开发");
  expect(winter.route).toContain("Agent 工程");
  expect(winter.room).toBe(false);
  expect(plan(9).title).toContain("第二段");
  expect(winter.steps[1]).toContain("效果评测");
  expect(winter.steps[2]).toContain("2027 年 3 月");
  expect(plan(3).room).toBe(false);
  expect(plan(12, "暑期实习", "2028-06", [work], true).room).toBe(false);
  expect(plan(12, "暑期实习", "2027-06").label).toContain("在校");
  expect(plan(12, "暑期实习", "").graduation).toBe("");
  expect(plan(9, "暑期实习", "", []).title).toContain("确认毕业时间");
  expect(plan(12, "暑期实习", "", [work, work]).title).toContain("深挖");
});
it("区分校招批次、毕业后及社招", () => {
  expect(plan(9, "应届校招", "2027-06").label).toContain("集中投递");
  expect(plan(9, "应届校招", "2028-06").label).toContain("下一届");
  expect(plan(3, "应届校招", "2026-06").label).toContain("春招");
  expect(plan(12, "应届校招", "2027-06").label).toContain("秋招后期");
  expect(plan(12, "应届校招", "2026-06").label).toContain("资格");
  for (const stage of ["社招", "转岗"])
    expect(JSON.stringify(plan(12, stage))).not.toMatch(/校招|实习|秋招|春招/);
});

it("简历明确写出毕业时间和可实习时长才采用，既往经历不代表可到岗", () => {
  const options = resumePlanning(["预计毕业时间：2028 年 6 月","可连续实习六个月以上"]);
  const profile = candidateProfile({stage:"暑期实习", roles:[], needs:[]}, "", options, new Date(2026,11,15));
  expect(profile).toMatchObject({graduation:"2028-06",manual:false,available:true});
  expect(resumePlanning(["实习经历 2026.01-2026.06","曾实习六个月","不可连续实习三个月"]).availability).toBe("");
  expect(resumePlanning(["目前只能准备面试"]).availability).toBe("limited");
  expect(resumePlanning(["预计毕业：2027.06","预计毕业：2028.06"]).statedGraduation).toBeUndefined();
});

it.each([
  ["本科 2024入学", "2028-06"],
  ["2024 级 计算机科学与技术 本科", "2028-06"],
  ["本科 2024.09 — 至今", "2028-06"],
  ["本科 2024年9月入学", "2028-06"],
  ["本科 五年制 2024级", "2029-06"],
  ["硕士 2024级 学制：三年", "2027-06"],
  ["本科 2024级 预计毕业：2029.07", "2029-07"],
  ["本科 2024级 2029届", "2029-06"],
  ["本科 2024年获奖", ""],
  ["本科 2024级 2025级", ""],
  ["硕士 2024.09至今", ""],
  ["临床医学 本科 2024级", ""],
])("教育记录按学制推算 %s",(source,expected)=>{
  expect(graduationMonth(source)).toBe(expected);
});

it("入学年推算的校招时间跨年切换，明确日期优先",()=>{
  const target={stage:"应届校招",roles:["后端开发"],needs:[]};
  const source="示例大学 2024.09 至今\n软件工程 本科";
  const winter=candidateProfile(target,source,{},new Date(2026,11,16));
  expect(winter).toMatchObject({graduation:"2028-06",estimated:true});
  expect(winter.schedule.later).toContain("2027 年");
  expect(candidateProfile(target,source,{},new Date(2027,8,1)).schedule.label).toContain("集中投递");
  expect(candidateProfile(target,source,{statedGraduation:"2029-01"}).graduation).toBe("2029-01");
  expect(candidateProfile(target,"本科 2020级\n硕士 2025级").graduation).toBe("");
  expect(candidateProfile({...target,stage:"社招"},source).graduation).toBe("");
});
