// 传输层设计，运行时还需严格 schema 校验与证据回查。
export type Rule = `A0${1|2|3|4}` | `B0${1|2|3|4|5}` | `C0${1|2|3|4}` | `D0${1|2|3|4}` | `E0${1|2|3}`;
export type State = "pass" | "partial" | "fail" | "na" | "unknown";
export type Evidence =
 | {kind:"text";lineId:string;start:number;end:number;quote:string}
 | {kind:"absence";scopeId:string;checkedLineIds:string[];field:string}
 | {kind:"layout";page:number;box:[number,number,number,number];metric:string;value:number;unit:string}
 | {kind:"pdf";artifactHash:string;page:number;expected:string;observed:string};
export interface Line {id:string;sectionId:string;entryId?:string;text:string}
export interface Requirement {id:string;kind:"must"|"duty"|"bonus";quote:string;start:number;end:number;alternatives:string[]}
export interface Snapshot {
  runId:string; documentId:string; revision:string; lines:Line[]; layoutHash:string;
  jdHash?:string; pdfHash?:string; scope:"document"|"entry";
  versions:{rubric:string;prompt:string;model:string;normalizer:string;engine:string};
}
export interface Task {rule:Rule;scopeId:string;claimId?:string;requirementId?:string;allowedLineIds:string[]}
export interface Verdict {
  rule:Rule; scopeId:string; claimId?:string; requirementId?:string;
  status:State; evidence:Evidence[]; reason:string; suggestion?:string;
}
export interface Checked extends Verdict {
  origin:"script"|"judge"|"reused";check:"verified"|"rejected"|"unavailable";dependencyHash:string;
}
export interface Report {
  runId:string;revision:string;scope:Snapshot["scope"];versions:Snapshot["versions"];
  state:"completed"|"partial"|"cancelled"|"stale"|"blocked";
  decisions:Checked[];quality:number|null;raw:number|null;coverage:number;
  match:number|null;matchCoverage:number|null;
  gates:{rule:Rule;action:"block"|"review"|"cap"|"pending";reason:string}[];
  usage:{calls:number;inputTokens:number|null;outputTokens:number|null;durationMs:number};
  diff?:{baseRunId:string;resolved:string[];remaining:string[];added:string[];unverified:string[];reused:string[]};
}
