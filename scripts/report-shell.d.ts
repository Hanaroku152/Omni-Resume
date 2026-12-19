// Shared bindings installed by review.html and the standalone renderer.
// Only used when type-checking the classic offline scripts.
declare const report: import("../src/eval/reportView").ReportViewModel;
declare const reportUI: typeof import("../src/eval/report/runtime");
declare const entries: typeof report.entries;
declare const honorIcon: (
  id: string | number,
  rare: boolean,
  symbol: string,
  reduce?: boolean,
  count?: number,
) => string;
declare let snapshotDecisions: () => string[];
declare const reduce: boolean;
declare function $(id: string): HTMLElement;
declare function len(text: string): number;
declare function short(e: (typeof entries)[number]): string;
declare function add<K extends keyof HTMLElementTagNameMap>(
  parent: Element,
  tag: K,
  text?: string | number,
  cls?: string,
): HTMLElementTagNameMap[K];
