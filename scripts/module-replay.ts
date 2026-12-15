import { readItem } from "../src/eval/batchReview";
import { evidence, validateGroup } from "../src/eval/deep";
import { decodeSummary } from "../src/eval/synthesis";
import type { Facts } from "../src/eval/engine";
import type { Packet } from "../src/eval/judge";

type Prompt = { index: number; input: string | string[] };
type Reply = { index: number; content?: string };
export function replayModules(
  prompts: Prompt[],
  responses: Reply[],
  facts: Facts,
  filter = "all",
) {
  if (!["all", "summary", "batch", "match", "layout"].includes(filter))
    throw Error("Expected batch | match | summary | layout | all");
  const runs = [];
  for (const { index, input } of prompts) {
    const body = Array.isArray(input) ? input[0] : input;
    if (typeof body !== "string") continue;
    let packet;
    try {
      packet = JSON.parse(body);
    } catch {
      continue;
    }
    const module = packet?.synthesis
      ? "summary"
      : packet?.batchReview
        ? "batch"
        : packet?.abilities
          ? "match"
          : Array.isArray(packet?.pages)
            ? "layout"
            : null;
    if (!module || (filter !== "all" && module !== filter)) continue;
    const replies = responses.filter((r) => r.index === index);
    const id = { module, index };
    if (replies.length !== 1 || !replies[0].content) {
      runs.push({ ...id, error: "missing or ambiguous response" });
      continue;
    }
    try {
      const raw = JSON.parse(
        replies[0].content.trim().replace(/^```(?:json)?\s*|\s*```$/gi, ""),
      );
      if (module === "summary") {
        const result = decodeSummary(raw, packet, packet);
        runs.push({
          ...id,
          narrative: !!result.value,
          edits: result.edits.length,
          findings: result.findings.length,
          dimensions: result.dimensions.length,
        });
        continue;
      }
      if (module === "layout") {
        // No pixels are archived. Recreate only the exact source lines and their coordinates.
        const visual: ReturnType<typeof evidence>["visual"] = packet;
        const sheets = visual.pages.map(({ width, height, lines }, page) => ({
          width,
          height,
          image: "",
          regions: lines.map(({ text, kind, box: [x, y, w, h] }, i) => ({
            id: page + "-" + i,
            page,
            text,
            kind,
            x,
            y,
            w,
            h,
          })),
        }));
        const rows = validateGroup(
          2,
          {
            text: {
              stage: "日常实习",
              roles: [],
              requirements: [],
              entries: [],
            },
            visual,
          },
          sheets,
          raw?.reviews,
        );
        runs.push({ ...id, states: rows.map((r) => [r.id, r.state]) });
        continue;
      }
      const text: Packet = packet;
      const data = evidence(text, [], facts);
      const items =
        module === "batch"
          ? text.entries.map((entry, i) => {
              const hits = Array.isArray(raw?.reviews)
                ? raw.reviews.filter((r: any) => r?.entry === i)
                : [];
              return readItem(
                data,
                entry,
                hits.length === 1 ? hits[0] : undefined,
              );
            })
          : [];
      const rows =
        module === "batch"
          ? items.flatMap((i) => i.rows)
          : validateGroup(4, data, [], raw?.reviews);
      runs.push({
        ...id,
        states: rows.map((r) => [r.id, r.state]),
        incomplete: items.filter((i) => !i.complete).length,
        findings: items.reduce((n, i) => n + i.findings.length, 0),
      });
    } catch {
      runs.push({ ...id, error: "invalid payload or decoder failure" });
    }
  }
  return runs;
}
