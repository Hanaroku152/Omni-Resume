import { expect, it } from "vitest";
import { validateEvaluation } from "./evaluationArchive";

it("旧备份保留分数和可比范围，不跨简历借用报告 ID", () => {
  const data = {scores:[{score:89, time:123, scope:"same", reportId:"old"}]};
  validateEvaluation(undefined, data);
  expect(data.scores).toEqual([{score:89,time:123,scope:"same"}]);
});

it("导入前拦截缺失的报告、损坏的评分和无效的勋章数据", () => {
  expect(() => validateEvaluation({records:[],latest:"missing"}, {})).toThrow();
  expect(() => validateEvaluation({records:[]}, {scores:[{time:5,score:90,reportId:"missing"}]})).toThrow();
  expect(() => validateEvaluation({records:[]}, {medals:{items:"broken"}})).toThrow();
  expect(() => validateEvaluation({records:[]}, {scores:[{time:"invalid",score:90}]})).toThrow();
  expect(() => validateEvaluation({records:[]}, {scores:[{time:5,score:90}]})).not.toThrow();
});
