// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { Note } from "./manuscript";
import { clearDecisions, createReviewState } from "./reviewState";

const notes: Note[] = [
  { lineId: "a", type: "核对", title: "请核对指标", body: "缺少对照" },
  { lineId: "b", type: "建议", title: "补充规模", body: "说明测试条件" },
  { lineId: "c", type: "亮点", title: "有证据", body: "保留" },
];
const lines = new Map([["a", "private text"], ["b", "b"], ["c", "c"]]);
const open = (id = "doc", context = "JD", source = lines, issues = notes) =>
  createReviewState(id, issues, source, context);
let storage: Map<string, string>;
beforeEach(() => {
  storage = new Map();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
    removeItem: (key: string) => storage.delete(key),
  });
});
afterEach(() => { vi.unstubAllGlobals(); });

it("restores only the same report without storing resume or comment text", async () => {
  const initial = open();
  await initial.ready;
  initial.decide(0, "verified");
  initial.decide(1, "ignored");
  initial.decide(2, "ignored");
  expect(storage.size).toBe(1);
  expect([...storage.values()].join()).not.toMatch(/private text|请核对指标|缺少对照|JD/);
  const same = open();
  await same.ready;
  expect(same.snapshot()).toEqual(["verified", "ignored", "pending"]);
  for (const other of [
    open("copy"), open("doc", "new JD"), open("doc", "JD", new Map(lines).set("a", "new")),
    open("doc", "JD", lines, [...notes].reverse()),
  ]) {
    await other.ready;
    expect(other.snapshot()).toEqual(["pending", "pending", "pending"]);
  }
  initial.retire();
  clearDecisions("doc");
  initial.decide(0, "pending");
  expect(storage.size).toBe(0);
});

it("keeps early actions while restoring untouched decisions", async () => {
  const initial = open();
  initial.decide(0, "ignored");
  initial.decide(1, "verified");
  await initial.ready;
  const next = open();
  next.decide(0, "pending");
  await next.ready;
  expect(next.snapshot()).toEqual(["pending", "verified", "pending"]);
});

it("blocks stale actions, preserves the prior decision on undo and works without storage", async () => {
  vi.stubGlobal("localStorage", undefined);
  const state = open();
  await state.ready;
  const listener = vi.fn();
  const unsubscribe = state.subscribe(listener);
  state.decide(0, "ignored");
  state.update(new Map(lines).set("a", "edited"));
  state.decide(0, "verified");
  expect(state.message().changed).toEqual([0]);
  state.update(lines);
  expect(state.message()).toEqual({ decisions: ["ignored", "pending", "pending"], changed: [] });
  unsubscribe();
  state.decide(0, "pending");
  expect(listener).toHaveBeenCalledTimes(3);
});

it("临时评测在主动保存后才记录批注处理进度", async () => {
  const review = createReviewState("doc", notes, lines, "JD", false);
  await review.ready;
  review.decide(0,"verified");
  expect(storage.size).toBe(0);
  review.keep();
  await review.ready;
  const restored = open();
  await restored.ready;
  expect(restored.snapshot()[0]).toBe("verified");
});
