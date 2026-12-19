import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from "react";
import type { Resume } from "./flow";
import type { collectReview } from "./review";
import { hasStarterText } from "./starter";
import type { Session } from "./eval/ReviewPanel";
import { reviewStamp, sameReviewSource } from "./eval/reviewExperience";
import { clearDecisions } from "./eval/reviewState";
import { loadReport } from "./eval/reportStore";
import {
  saveEvaluation,
  removeEvaluation,
  type Completion,
} from "./eval/evaluationStore";

export function useEvaluationSession(
  activeId: string,
  activeIdRef: RefObject<string>,
  doc: Resume,
  ref: RefObject<Resume>,
  workspace: RefObject<HTMLDivElement | null>,
  paperWidth: number,
  paperHeight: number,
  setNotice: (text: string) => void,
) {
  const [preparingReview, setPreparingReview] = useState(false);
  const [review, setReview] = useState<
    | (ReturnType<typeof collectReview> & {
        documentId: string;
        source: Resume;
      })
    | null
  >(null);
  const marksRef = useRef<import("./review").LocateReview | null>(null);
  const reviewSessions = useRef(new Map<string, Session & { stamp: string }>());
  const [, refreshReports] = useState(0);
  useEffect(() => {
    if (reviewSessions.current.has(activeId)) return;
    let cancelled = false;
    void loadReport(activeId)
      .then((saved) => {
        if (!cancelled && saved && !reviewSessions.current.has(activeId)) {
          reviewSessions.current.set(activeId, saved);
          refreshReports((n) => n + 1);
        }
      })
      .catch(() => {
        if (!cancelled)
          setNotice("无法读取本机评测报告，请检查浏览器存储权限。");
      });
    return () => {
      cancelled = true;
    };
  }, [activeId]);
  const [minimized, setMinimized] = useState(false);
  const [reviewStatus, setReviewStatus] = useState("");
  const session = reviewSessions.current.get(activeId);
  const stamp = useMemo(() => reviewStamp(doc), [doc]);
  useLayoutEffect(() => {
    session?.progress.update(
      new Map(doc.lines.map((line) => [line.id, line.text])),
    );
  }, [session, doc.lines]);
  // Report tabs can outlive the render, document and assessment that opened them.
  const locateFromReport: import("./review").LocateReview = (
    id,
    note,
    target,
  ) => {
    if (activeIdRef.current !== activeId) return "document";
    const latest = reviewSessions.current.get(activeId);
    if (!latest?.notes?.includes(note)) return "expired";
    if (!ref.current.lines.some((line) => line.id === id)) return "deleted";
    if (!marksRef.current || document.querySelector("dialog[open]"))
      return "busy";
    return marksRef.current(id, note, target);
  };
  const captureReview = async (refresh = false) => {
    if (review && !refresh) {
      setMinimized(false);
      return;
    }

    const root = workspace.current;
    const doc = ref.current;
    if (!root) return;
    setPreparingReview(true);
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const [{collectReview}] = await Promise.all([import("./review"),import("./eval/ReviewPanel")]);
      // Layout may enqueue font requests on the first frame.
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => resolve()),
      );
      await Promise.race([
        document.fonts.ready,
        new Promise<void>((resolve) => {
          timer = setTimeout(resolve, 10000);
        }),
      ]);
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      );
      if (
        activeIdRef.current !== activeId ||
        workspace.current !== root ||
        doc !== ref.current
      ) {
        setNotice("简历内容已变化，请重新发起评测。");
        return;
      }
      if (
        document.fonts.status !== "loaded" ||
        !root.querySelector(".resume-paper")
      ) {
        setNotice("预览还没准备好，等页面加载完再试吧。");
        return;
      }
      const data = collectReview(doc, root, {
        width: paperWidth,
        height: paperHeight,
      });
      setReview({ ...data, documentId: activeId, source: doc });
      return true;
    } catch {
      setNotice("评测组件未能加载，请稍后重试。");
    } finally {
      clearTimeout(timer);
      setPreparingReview(false);
    }
  };

  function closeReview() {
    setReview(null);
    setMinimized(false);
    setReviewStatus("");
  }
  useEffect(closeReview, [activeId]);

  function forgetReview(id: string) {
    reviewSessions.current.get(id)?.progress.retire();
    reviewSessions.current.delete(id);
    clearDecisions(id);
    void removeEvaluation(id).catch(() =>
      setNotice("本机报告未能删除，请清除此站点数据。"),
    );
  }

  function finishReview(result: Session, completed: Completion) {
    if (!review || review.documentId !== activeId || activeIdRef.current !== activeId ||
        result.scorePending || result.score == null || !sameReviewSource(review.source,ref.current)) return;
    const saved = { ...result, stamp: reviewStamp(review.source) };
    reviewSessions.current.get(activeId)?.progress.retire();
    reviewSessions.current.set(activeId, saved);
    refreshReports((n) => n + 1);
    void saveEvaluation(
      activeId,
      saved,
      hasStarterText(review.source),
      completed,
    ).catch(() => {
      if (activeIdRef.current === activeId)
        setNotice(
          "本次测评未能保存，请在刷新前打开报告并下载 HTML。此前的记录不受影响。",
        );
    });
  }

  return {
    review,
    preparingReview,
    session,
    marksRef,
    locateFromReport,
    startReview: () => captureReview(),
    refreshReview: () => captureReview(true),
    closeReview,
    forgetReview,
    finishReview,
    minimized,
    setMinimized,
    reviewStatus,
    setReviewStatus,
    stale:
      !!review && !sameReviewSource(review.source,doc),
    changed: !!session && session.stamp !== stamp,
  };
}
