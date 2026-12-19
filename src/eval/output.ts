import runtime from "./report/runtime.ts?offline";
import { reportView } from "./reportView";
import icon from "./honorIcon.js?raw";
import guidance from "./guidance.js?raw";
import honors from "./honors.js?raw";
import honorStyle from "./honors.css?raw";
import journal from "./journal.css?raw";
import brand from "../design/brand.css?raw";
import paperStyle from "./paperView.css?raw";
import paperView from "./paperView.js?raw";
import widgets from "./report.js?raw";
import type { ReviewData } from "./document";
import type { Note } from "./manuscript";
import shell from "../review.html?raw";
export function reviewHtml(data: ReviewData) {
  const payload = JSON.stringify(reportView(data)).replaceAll("<", "\\u003c");
  return shell
    .replace("</style>", () => brand + paperStyle + journal + honorStyle + "\n</style>")
    .replace(
      "/*EVALUATION_WIDGETS*/",
      () => runtime + "\n" + icon.replace("export function", "function") + honors + "\n" + guidance + "\n" + widgets + "\n" + paperView,
    )
    .replace("/*REPORT_DATA*/null", () => payload);
}

export type LocateReview = (
  id: string,
  note: Note,
  target: number,
) => "ok" | "changed" | "deleted" | "document" | "busy" | "expired";

export function openReview(
  data: ReviewData,
  onLocate?: LocateReview,
  progress?: import("./reviewState").ReviewState,
  destination?: Window,
) {
  const url = URL.createObjectURL(
    new Blob([reviewHtml(progress ? {...data, decisions:progress.snapshot()} : data)], { type: "text/html;charset=utf-8" }),
  );
  const tab = destination ?? window.open("about:blank", "_blank");
  if (!tab) {
    URL.revokeObjectURL(url);
    return false;
  }
  if (!onLocate) tab.opener = null;
  if ((!onLocate && !progress) || typeof BroadcastChannel === "undefined") tab.opener = null;
  else {
    const channel = new BroadcastChannel(url);
    const notes = data.notes ?? [];
    const sync = () => {
      if (progress) channel.postMessage(progress.message());
    };
    const unsubscribe = progress?.subscribe(sync);
    channel.onmessage = ({ data: msg }) => {
      if (msg?.kind === "ready") return sync();
      if (msg?.kind === "decide") {
        progress?.decide(msg.index, msg.value);
        return;
      }
      if (!Number.isInteger(msg?.index) || !Number.isInteger(msg?.target))
        return;
      const note = notes[msg.index],
        ref = note?.targets?.[msg.target];
      const result =
        onLocate && ref?.id && ref.boxes.length
          ? onLocate(ref.id, note, msg.target)
          : "deleted";
      channel.postMessage({ result, index: msg.index, target: msg.target });
    };
    const timer = setInterval(() => {
      if (tab.closed) {
        unsubscribe?.();
        channel.close();
        clearInterval(timer);
      }
    }, 5000);
  }
  tab.location.replace(url);
  window.setTimeout(() => URL.revokeObjectURL(url), 3600000);
  return true;
}
