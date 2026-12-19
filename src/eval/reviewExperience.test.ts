import { it, expect } from "vitest";
import { initialResume, type Resume } from "../flow";
import { reviewReady, reviewStamp, liveNotes, sameReviewSource } from "./reviewExperience";
import type { Session } from "./ReviewPanel";

function draft(): Resume {
  return {
    ...initialResume(),
    lines: [
      { id: "1", kind: "name", text: "李同学" },
      { id: "2", kind: "text", text: "li@school.test" },
      { id: "3", kind: "section", text: "教育背景" },
      { id: "4", kind: "entry", text: "软件工程本科" },
      { id: "5", kind: "section", text: "项目经历" },
      {
        id: "6",
        kind: "bullet",
        text: "实现了检索服务，延迟降至 8.7 ms。".repeat(10),
      },
    ],
  };
}

it("only invites a populated resume without template fields", () => {
  expect(reviewReady(initialResume())).toBe(false);
  const doc = draft();
  expect(reviewReady(doc)).toBe(true);
  doc.lines[3].text = "202X 本科";
  expect(reviewReady(doc)).toBe(false);
  doc.lines[3].text = "本科";
  doc.lines[5].text = "检索";
  expect(reviewReady(doc)).toBe(false);
});

it("后台重试必须重新采集标点改动和行号变动，撤销到原稿后可复用", () => {
  const doc=draft(), other=structuredClone(doc);
  expect(sameReviewSource(doc, other)).toBe(true);
  other.lines[5].text+="。";
  expect(sameReviewSource(doc,other)).toBe(false);
  other.lines[5].text=doc.lines[5].text;
  other.lines[5].id="replaced";
  expect(sameReviewSource(doc,other)).toBe(false);
});
it("retains the report on punctuation edits but flags metrics and layout changes", () => {
  const doc = draft(),
    stamp = reviewStamp(doc);
  doc.lines[5].text = doc.lines[5].text.slice(0, -1);
  expect(reviewStamp(doc)).toEqual(stamp);
  doc.lines[5].text = doc.lines[5].text.replace("8.7", "87");
  expect(reviewStamp(doc)).not.toEqual(stamp);
  const other = draft();
  other.settings.left += 4;
  expect(reviewStamp(other)).not.toEqual(stamp);
});

it("counts a multi-passage suggestion once and keeps independent notes editable", () => {
  const doc = draft();
  const session = {
    notes: [{ lineId: "6", targets: [{ id: "6" }, { id: "4" }] }, { lineId: "6" }],
    originals: new Map(doc.lines.map(line => [line.id, line.text])),
  } as Session;
  const notes = liveNotes(session, doc);
  expect(notes).toHaveLength(2);
  expect(notes[0].ids).toEqual(["6", "4"]);
  doc.lines[3].text += "更新";
  expect(liveNotes(session, doc).map(item => item.changed)).toEqual([true, false]);
});

it("同一行的局部改动只影响对应引文，重复引文无法确定时保守失效", () => {
  const doc = draft();
  const line = doc.lines[5];
  line.text = "**耗时降低 63%**，成本降低 30%。";
  const session = {
    notes: ["耗时降低 63%", "成本降低 30%"].map(exact => ({
      lineId: line.id, targets: [{id: line.id, kind: "text", exact}],
    })),
    originals: new Map([[line.id, line.text]]),
  } as Session;
  const changes = () => liveNotes(session, doc).map(n => n.changed);
  line.text = "耗时降低 63%，成本降低 20%。";
  expect(changes()).toEqual([false, true]);
  line.text += "耗时降低 63%。";
  expect(changes()).toEqual([true, true]);
});

it("keeps changed notes for reference until the line is removed", () => {
  const doc = draft();
  const session = {
    notes: [{ lineId: "6" }],
    originals: new Map([["6", doc.lines[5].text]]),
  } as Session;
  expect(liveNotes(session, doc)).toHaveLength(1);
  doc.lines[5].text += "更新";
  expect(liveNotes(session, doc)[0].changed).toBe(true);
  doc.lines.splice(5, 1);
  expect(liveNotes(session, doc)).toHaveLength(0);
});
