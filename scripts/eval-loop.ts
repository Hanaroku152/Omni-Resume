import { readFileSync, readdirSync, existsSync, writeFileSync } from "node:fs";
import { pipeline } from "../src/eval/registry";
import { reconcile } from "../src/eval/reconcile";
import { scoreReport } from "../src/eval/competition";
import { audit, reviewDiff } from "./loop-quality";
import { replayModules } from "./module-replay";
import { suite } from "./loop-suite";

const root = "eval-reports/";
const read = (path: string) =>
  JSON.parse(readFileSync(root + path + ".json", "utf8"));
const print = (data: unknown) => console.log(JSON.stringify(data, null, 2));
const ids = existsSync(root + "runs")
  ? readdirSync(root + "runs")
      .filter(
        (id) =>
          /^[a-f0-9TZ-]+$/.test(id) &&
          existsSync(root + "runs/" + id + "/complete.json"),
      )
      .sort()
      .reverse()
  : [];
function load(id = "latest") {
  if (id === "latest") id = read("latest").id;
  if (!ids.includes(id)) throw Error("Unknown run ID");
  const get = (key: string) => read("runs/" + id + "/" + key);
  return {
    meta: get("manifest"),
    input: get("input"),
    score: get("scoring"),
    report: get("report"),
    trace: get("trace"),
    prompts: get("prompts"),
  };
}
function snapshot(score: any, report: any) {
  return {
    total: score.total,
    raw: score.raw,
    coverage: report.coverage,
    blockers: report.blockers,
    groups: score.groups.map((g: any) => [g.label, g.earned, g.weight]),
    checks: report.checks.map((c: any) => [c.id, c.entry, c.state]),
  };
}
function diff(before: any, after: any) {
  return Object.fromEntries(
    Object.keys(before)
      .filter((k) => JSON.stringify(before[k]) !== JSON.stringify(after[k]))
      .map((k) => [k, { before: before[k], after: after[k] }]),
  );
}
function main() {
  const [command = "latest", a, b] = process.argv.slice(2);
  if (command === "suite") {
    const result = suite();
    if (result.failed.length) process.exitCode = 1;
    const path = root + "baseline.json";
    if (a === "baseline") {
      if (result.failed.length)
        throw Error("Fix failed invariants before creating a baseline");
      writeFileSync(path, JSON.stringify(result.cases, null, 2) + "\n", {
        flag: "wx",
      });
    }
    const changes = existsSync(path)
      ? read("baseline")
          .map((previous: any) => {
            const current = result.cases.find((c) => c.id === previous.id);
            return {
              id: previous.id,
              changes: current ? diff(previous, current) : { removed: true },
            };
          })
          .filter((row: any) => Object.keys(row.changes).length)
      : null;
    return print({ ...result, baselineChanges: changes });
  }
  if (command === "list")
    return print(ids.map((id) => read("runs/" + id + "/manifest")));
  if (!ids.length && command==="modules") throw Error("No archived runs");
  if (!ids.length)
    return print({ runs: 0, next: "npm run dev:loop → 生成评测报告" });
  const run = load(a);
  if (command === "modules") {
    const results = replayModules(run.prompts,read("runs/"+run.meta.id+"/responses"),run.input.facts,b);
    if (!results.length || results.some(r=>"error" in r)) process.exitCode=1;
    return print({offline:true,id:run.meta.id,results});
  }
  if (command === "audit") return print({ id: run.meta.id, ...audit(run) });
  const before = snapshot(run.score, run.report);
  if (command === "latest")
    return print({ ...run.meta, groups: before.groups, trace: run.trace });
  if (command === "compare") {
    if (!a || !b) throw Error("compare <before-id> <after-id|latest>");
    const other = load(b);
    return print({
      from: run.meta.id,
      to: other.meta.id,
      sameInput: run.meta.inputHash === other.meta.inputHash,
      qualityChanges: diff(audit(run), audit(other)),
      review: reviewDiff(run, other),
      changes: diff(before, snapshot(other.score, other.report)),
      calls: [run.meta.calls, other.meta.calls],
      narrativeChanged:
        JSON.stringify(run.report.narrative) !==
        JSON.stringify(other.report.narrative),
    });
  }
  if (command !== "replay")
    throw Error("latest | list | audit | compare | replay | modules | suite");
  const { facts, target, rows, pending, mode } = run.input;
  const r = pipeline.evaluate(
    facts,
    target,
    rows.find((c: any) => c.matches)?.matches,
  );
  if (mode === "deep")
    r.checks.push(
      ...reconcile(
        r.checks,
        rows.filter((c: any) => c.id !== "M3" || c.state !== "unknown"),
        r.kinds,
      ),
    );
  const after = snapshot(scoreReport(r, facts, pending), r);
  print({
    id: run.meta.id,
    offline: true,
    total: after.total,
    changes: diff(before, after),
  });
}
main();
