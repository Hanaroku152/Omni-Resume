import type { Facts, Entry, Evaluation, compare } from "./engine";
import type { Sheet, Note } from "./manuscript";
import type { Comment } from "./judge";
import type { scoreReport } from "./competition";
import { contributionAction, pointRole } from "./structure";
export type ReviewData = {
  historicalAt?: number;
  decisions?: import("./reviewState").DecisionState[];
  sourceKind?: "pdf";
  run?: {
    diagnosticTime?: string;
    example?: boolean;
    exampleProject?: { repository: string; x: number; y: number; w: number; h: number };
    mode: "deep" | "local" | "comment";
    previous?: number | null;
  };
  sheets?: Sheet[];
  notes?: Note[];
  score?: ReturnType<typeof scoreReport>;
  displayName?: string;
  name: string;
  pages: number;
  sections: string[];
  sectionLengths: number[];
  entries: Entry[];
  evaluation?: Evaluation & {
    localLayout?: boolean;
    fallbacks?: string[];
    visualCoverage?: {total:number; missing:number[]};
    readings?: import("./synthesis").Synthesis["dimensions"];
    advice?:import("./perspective").Advice;
    sources?:import("./synthesis").Synthesis["sources"];
    narrative?: import("./synthesis").Narrative;
    diff: ReturnType<typeof compare>;
    comments: Comment[];
    source: string;
    deep?: boolean;
  };
  findings: {
    location: string;
    message: string;
    placeholderLines?: number;
    lineId?: string;
    page?: number;
  }[];
};

export interface ResumeDocument {
  data: ReviewData;
  facts: Facts;
  originals: Map<string, string>;
  capture: Promise<Sheet[] | null>;
}
import { practiceSection, pointText } from "./identity";
export interface DocumentLine {
  id: string;
  kind: string;
  text: string;
}
const researchSection = /科研|论文|发表|学术研究|publications|research/i;
const unrelated = /教育|学历|求学|院校|荣誉|竞赛|获奖|奖项|技能|education|honou?rs?|awards?|skills?/i;
export function describeLines(lines: DocumentLine[]) {
  const sections: string[] = [];
  const sectionLengths: number[] = [];
  const entries: ReviewData["entries"] = [];
  let current: ReviewData["entries"][number] | undefined;
  let group = "";
  const education: string[] = [],
    awards: string[] = [],
    distinctions: string[] = [];
  const skillLines: string[] = [];
  const locations = new Map<string, string>();

  for (const [index,original] of lines.entries()) {
    const line = ["bullet","ordered","text"].includes(original.kind)
      ? {...original,text:pointText(original.text)} : original;
    // Some PDF text layers promote the first sentence after a section to
    // a heading. Never use that sentence as an employer or repository name.
    const body = line.text.trim();
    const untitled = !current && practiceSection(group) && !researchSection.test(group) &&
      pointRole(body) === "正文" && contributionAction(body) &&
      (["bullet","ordered","text"].includes(line.kind) ||
        (line.kind === "entry" && !/[|｜]|20\d{2}[年./-]\d/.test(body) &&
          /^(?:本人|我|独立|参与|负责|主导|基于|通过|设计|实现|构建|搭建|开发|修复|优化|implemented|developed|built)/i.test(body) &&
          /[，。；,;.]|.{24}/.test(body)));
    if (line.kind === "section") {
      group = line.text;
      sections.push(group);
      sectionLengths.push(0);
      current = undefined;
    } else if (untitled) {
      current = { id:line.id, group, title:group, points:[line.text], pointIds:[line.id] };
      entries.push(current);
    } else if (line.kind === "entry") {
      const heading = line.text;
      current = {
        id: line.id,
        group,
        title: heading.split(/[|｜]/)[0].trim(),
        heading,
        points: [],
        pointIds: [],
      };
      if (practiceSection(group) || (researchSection.test(group) && !unrelated.test(group)) ||
        (group && !unrelated.test(group) && !/简介|自我|联系方式|个人信息|求职|兴趣|证书|语言|summary|contact|languages/i.test(group) &&
          lines[index+1]?.kind==="bullet" && contributionAction(lines[index+1].text)))
        entries.push(current);
    } else if (
      current &&
      ["bullet", "ordered", "text"].includes(line.kind) &&
      line.text.trim()
    ) {
      current.points.push(line.text);
      current.pointIds?.push(line.id);
    }
    if (sectionLengths.length && line.kind !== "section") {
      sectionLengths[sectionLengths.length - 1] += Array.from(
        line.text.replace(/\s/g, ""),
      ).length;
    }
    if (
      researchSection.test(group) &&
      !current &&
      ["bullet", "ordered", "text"].includes(line.kind) &&
      line.text.trim()
    ) {
      entries.push({
        id: line.id,
        title: line.text.slice(0, 34),
        group,
        points: [line.text],
        pointIds: [line.id],
      });
    }
    if (line.kind !== "section") {
      if (/教育|学历|求学|院校|education/i.test(group)) education.push(line.text);
      if (/教育|竞赛|奖项|荣誉|获奖|奖学金|奖励|awards|education|scholarship/i.test(group))
        awards.push(line.text);
      if (
        /专利|发明|技术社区|技术分享|技术博客|社区影响|技术大会|技术文章|技术账号|技术类|技术公众号|原创技术|掘金|技术演讲|粉丝|QCon|ArchSummit|Outreachy|LFX Mentorship|Google Summer of Code|GSoC|开源之夏|OSPP/i.test(
          line.text + group,
        )
      )
        distinctions.push(line.text);
    }
    if (/技能|优势|skills/i.test(group)) skillLines.push(line.text);
    const location = current?.title || group || "页首";
    locations.set(line.id, location);
  }
  for (const e of entries)
    if (
      !e.points.length &&
      /论文|科研|发表|学术研究|publications|research/i.test(e.group)
    ) {
      e.points.push(e.title);
      e.pointIds = [e.id];
    }

  const text = lines.map((l) => l.text).join("\n");
  return {
    sections,
    sectionLengths,
    entries,
    locations,
    content: {
      education: education.join("\n"),
      distinctions,
      awards: awards.join("\n"),
      skills: skillLines.join(" "),
      contact: /[\w.+-]+@[\w.-]+\.[a-z]{2,}|(?:\+?\d[ -]?){10,14}/i.test(
        text.split("\n").slice(0, 5).join("\n"),
      ),
      dateErrors: [
        ...text.matchAll(
          /\b((?:19|20)\d{2})(?:[.\/-](\d{1,2}))?\s*[-–—至~]\s*((?:19|20)\d{2})(?:[.\/-](\d{1,2}))?/g,
        ),
      ].filter(([, a, b, c, d]) => a > c || (a === c && Number(b) > Number(d)))
        .length,
    },
  };
}
