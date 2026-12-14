import { expect, it } from "vitest";
import { audit, reviewDiff } from "../scripts/loop-quality";
import { suite } from "../scripts/loop-suite";
import type { Facts } from "../src/eval/engine";
const note = {
  title: "补充依据",
  type: "建议" as const,
  body: "说明测试场景",
  lineId: "a",
};
const sample = {
  input: {
    facts: {
      entries: [
        { id: "a", group: "项目", title: "示例", points: ["回归测试通过。"] },
      ],
    } as Facts,
  },
  report: {
    notes: [note, note],
    edits: [{ entry: 0, point: 0, action: "核对", draft: "生产环境上线。" }],
    readings: [{ evidenceIds: ["0.0", "1.2"], recommendation: "核 对" }],
  },
  trace: {
    calls: [
      { model: "demo", status: "parsed", tokens: 10, ms: 8 },
      { model: "demo", status: "failed", ms: 9 },
    ],
    elapsedMs: 12,
  },
  prompts: [{ instruction: "synthetic" }],
};
it("flags exact duplicates and unverifiable excerpts without exposing source text", () => {
  const result = audit(sample);
  expect(result).toMatchObject({
    duplicateRate: 0.5,
    invalidReferenceRate: 0.5,
    repeatedSuggestionRate: 0.5,
    flags: {
      duplicates: [1],
      unlocated: [0, 1],
      invalidEvidence: ["1.2"],
      unsupportedDrafts: [0],
    },
    elapsedMs: 12,
    requestMsSum: 17,
    knownTokens: 10,
    missingUsage: 1,
    unparsed: 1,
  });
  expect(JSON.stringify(result)).not.toContain("synthetic");
});
it("compares repeated notes as a multiset and handles empty legacy data", () => {
  const other = {
    ...sample,
    report: { notes: [note, { ...note, lineId: "b" }] },
  };
  expect(reviewDiff(sample, other)).toMatchObject({
    removedNoteIndexes: [1],
    addedNoteIndexes: [1],
  });
  expect(
    audit({ ...sample, report: {}, trace: { calls: [] }, prompts: [] }),
  ).toMatchObject({ knownTokens: null, duplicateRate: null, elapsedMs: null });
});
it("checks fixed scenarios with no cloud calls", () => {
  const result = suite();
  expect(result.cases).toHaveLength(7);
  expect(result.failed).toEqual([]);
});
