import { ReviewCluster } from "./ReviewCluster";
import { useBackupReminder } from "./useBackupReminder";
import { MedalWall } from "./eval/MedalWall";
import { saveMedals, clearMedals } from "./eval/medalStore";
import { createBackup, format as backupFormat, parseBackup, restoreBackup } from "./backup";
import {BrandPage,DrawerIcon,ThemeIcon,playToolGesture} from "./design/MotionIcons";
import {resumePrefs, saveResumePrefs} from "./resumePrefs";
import { ReviewPanel, type Session } from "./eval/ReviewPanel";
import { ScoreHistory } from "./eval/ScoreTrend";
import { fingerprint } from "./eval/scheduler";
import { readScores, writeScores } from "./eval/scoreHistory";
import { ReviewTrigger,ReviewMarks } from "./eval/ReviewTools";
import { reviewStamp,reviewReady } from "./eval/reviewExperience";
import { clearDecisions } from "./eval/reviewState";
import { loadReport, saveReport, removeReport } from "./eval/reportStore";
import { RewriteDialog, type TrialLayout } from "./eval/RewriteDialog";
import { openReview, collectReview, renderedRows, plain } from "./review";

import { GettingStarted } from "./GettingStarted";
import { StartResume } from "./StartResume";
import { hasStarterText, isStarter } from "./starter";
import { DraftList } from "./DraftList";
import { VersionHistory } from "./VersionHistory";
import { snapshot,clearSnapshots } from "./snapshots";
import { QuickActions } from "./QuickActions";
import { clipboardSource, pasteInline, pasteRows } from "./editingActions";
import { measureRow, paperStyle } from "./paperLayout";
import { SegmentedControl } from "./components/ui/SegmentedControl";
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { CSSProperties, PointerEvent as ReactPointerEvent } from "react";
import {
  Github,
  MessageCircle,
  Download,
  Upload,
  X,
  Plus,
  GripVertical,
  Check,
  ChevronDown,
  FileText,
  HelpCircle,
  PanelLeft,
  PanelRight,
  FilePlus2,
  Copy,
  Trash2,
  CircleCheck,
  CircleAlert,
  PencilLine, History, Shapes,
} from "lucide-react";
import {
  PAGE,
  initialResume,
  readResume,
  toMarkdown,
  parseMarkdown,
  templates,
  applyTemplate,
  modules,
  insertModule,
  kindLabels,
  uid,
  paginate,
  bulletsBeforeHeadings,
  moveGroupToBoundary,
  resolveDropBoundary,
  blockRange,
  groupEnd,
} from "./flow";
import type {
  Resume,
  Line,
  Piece,
  Settings,
  Picture,
  Kind,
  Template,
} from "./flow";
import { lineHtml, editableText, rowStyle } from "./render";
import { BlockMenu } from "./BlockMenu";
import { SelectionTools } from "./SelectionTools";
import { withColumns } from "./formatting";
import { NumericInput, holdDrag } from "./interaction";
import "./ui-theme.css";
import { useMarkdownScroll } from "./useMarkdownScroll";
import { MarkdownNumbers } from "./MarkdownNumbers";
import { TemplatePreview } from "./TemplatePreview";
import { rowMeasurements } from "./paperLayout";
import {
  FolderResumeFile,
  listResumeFolder,
  openResumeFile,
  pickResumeFile,
  resumeFilePicker,
  resumeFileText,
  writeResumeFile,
  type ResumeFileHandle,
} from "./resumeFiles";
import { useAppearance } from "./useAppearance";
import { NumberField } from "./NumberField";
import { TemplateDecorations, templateZones } from "./TemplateDecorations";
import { SourceToolbar } from "./SourceToolbar";
import { headerLines, lineDesignResolver } from "./templateStyle";
import { useTemplateArt } from "./templateArt";
import {
  applyUserTemplate,
  loadUserTemplates,
  removeUserTemplate,
} from "./templateLibrary";
import type { UserTemplate } from "./templateLibrary";
import { UserTemplateCard } from "./UserTemplateCard";
import "./template-maker.css";
import "./design/motion.css";
import { usePaperFeedback, turnHistoryIcon } from "./paperFeedback";
import { PreviewZoom } from "./PreviewZoom";
import { ImageUploadDialog } from "./ImageUploadDialog";
import { FreeLoading } from "./FreeLoading";

import {
  blankResume,
  cloneResume,
  DraftConflict,
  uniqueName,
} from "./docs";
import type { DocEntry } from "./docs";
import { CustomCss, compileCustomCss } from "./CustomCss";
import { checkContent, checkRendered } from "./productTools";
import type { ExportIssue } from "./productTools";
import { ExportReview } from "./ExportReview";
import { AgentPanel } from "./AgentPanel";
import type { FreeStudioApi } from "./FreeStudio";
import type { FreeDocument, SourceDesign } from "./freeform";
import {
  applySourceContentStyle,
  freePageHasContent,
  sourceContentStyle,
  sourceFrameStyle,
} from "./freeform";
import { FreeLayers } from "./FreeLayers";
import type { LayerSvg } from "./FreeLayers";
import { readViewPrefs, saveViewPrefs } from "./viewPrefs";
import {
  cursorOffset,
  placeCursor,
  textRangeOf,
  selectedRows,
  outsideSelection,
} from "./editorDom";
const FreeStudio = lazy(() => import("./FreeStudio"));
const TemplateMaker = lazy(() =>
  import("./TemplateMaker").then((module) => ({
    default: module.TemplateMaker,
  })),
);

function isCrest(picture: Picture) {
  return !picture.inlineLogo && picture.label.includes("校徽");
}

function saveFile(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type })),
    a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function mdCaretTop(el: HTMLTextAreaElement, position: number) {
  const style = window.getComputedStyle(el),
    mirror = document.createElement("div");
  [
    "font-family",
    "font-size",
    "font-weight",
    "font-style",
    "letter-spacing",
    "line-height",
    "text-transform",
    "text-indent",
    "padding-top",
    "padding-right",
    "padding-bottom",
    "padding-left",
    "border-top-width",
    "border-right-width",
    "border-bottom-width",
    "border-left-width",
    "box-sizing",
    "tab-size",
  ].forEach((name) =>
    mirror.style.setProperty(name, style.getPropertyValue(name)),
  );
  mirror.style.position = "absolute";
  mirror.style.top = "0";
  mirror.style.left = "0";
  mirror.style.visibility = "hidden";
  mirror.style.whiteSpace = "pre-wrap";
  mirror.style.overflowWrap = "break-word";
  mirror.style.width = el.clientWidth + "px";
  mirror.textContent = el.value.slice(0, position);
  const marker = document.createElement("span");
  marker.textContent = "\u200b";
  mirror.appendChild(marker);
  document.body.appendChild(mirror);
  // 用两个 rect 的差，避免 offsetTop 在不同浏览器里对 padding 解释不一致
  const top =
    marker.getBoundingClientRect().top - mirror.getBoundingClientRect().top;
  mirror.remove();
  return top;
}
function selectInlineIcon(e: React.PointerEvent<HTMLDivElement>) {
  const icon = (e.target as Element).closest("[data-company-icon]");
  if (!icon || e.button !== 0 || !e.currentTarget.isContentEditable) return;
  e.preventDefault();
  e.stopPropagation();
  e.currentTarget.focus({ preventScroll: true });
  const range = document.createRange();
  range.selectNode(icon);
  const sel = window.getSelection();
  sel?.removeAllRanges();
  sel?.addRange(range);
}

function deleteInlineIcon(e: React.KeyboardEvent<HTMLDivElement>, flush: () => void) {
  if (e.nativeEvent.isComposing || !["Delete", "Backspace"].includes(e.key)) return false;
  const sel = window.getSelection();
  if (!sel?.rangeCount) return false;
  const range = sel.getRangeAt(0);
  const root = e.currentTarget;
  if (!root.contains(range.commonAncestorContainer)) return false;
  for (const icon of root.querySelectorAll("[data-company-icon]")) {
    const target = document.createRange();
    target.selectNode(icon);
    if (range.collapsed) {
      const gap = range.cloneRange();
      if (e.key === "Backspace") {
        if (range.comparePoint(target.endContainer, target.endOffset) > 0) continue;
        gap.setStartAfter(icon);
      } else {
        if (range.comparePoint(target.startContainer, target.startOffset) < 0) continue;
        gap.setEndBefore(icon);
      }
      if (gap.toString() || gap.cloneContents().querySelector("br,img,[data-company-icon]")) continue;
    } else if (range.compareBoundaryPoints(Range.START_TO_START, target) ||
               range.compareBoundaryPoints(Range.END_TO_END, target)) continue;
    e.preventDefault();
    target.deleteContents();
    sel.removeAllRanges();
    sel.addRange(target);
    flush();
    return true;
  }
  return false;
}

function SimpleInput({
  logo,
  line,
  index,
  onChange,
  onFocus,
  onEnter,
  onSlash,
  onBackspace,
}: {
  logo?: Picture;
  line: Line;
  index: number;
  onChange: (value: string) => void;
  onFocus: () => void;
  onEnter: () => void;
  onSlash: () => void;
  onBackspace: () => void;
}) {
  const el = useRef<HTMLDivElement>(null),
    composing = useRef(false),
    html = lineHtml(line, line.text, "blue", logo);
  useLayoutEffect(() => {
    if (
      el.current &&
      !composing.current &&
      (editableText(el.current) !== line.text || el.current.querySelector("img[data-entry-picture]")?.getAttribute("src") !== logo?.src)
    ) {
      const offset = el.current.contains(
        window.getSelection()?.anchorNode || null,
      )
        ? cursorOffset(el.current)
        : null;
      el.current.innerHTML = html;
      if (offset !== null) placeCursor(el.current, offset);
    }
  }, [html, line.text]);
  const flush = () => {
    if (el.current && !composing.current) onChange(editableText(el.current));
  };
  return (
    <div
      ref={el}
      data-simple={line.id}
      tabIndex={0}
      data-order={line.order || 1}
      className={`simple-input simple-${line.kind}`}
      contentEditable
      suppressContentEditableWarning
      role="textbox"
      aria-multiline="true"
      aria-label={`${kindLabels[line.kind]} ${index + 1}`}
      onFocus={onFocus}
      onPointerDown={selectInlineIcon}
      onInput={flush}
      onKeyDown={(e) => {
        if (deleteInlineIcon(e, flush)) return;
        if (e.key === "/" && !line.text && !e.nativeEvent.isComposing) {
          e.preventDefault();
          onSlash();
          return;
        }
        if (
          e.key === "Backspace" &&
          !e.nativeEvent.isComposing &&
          (cursorOffset(e.currentTarget) === 0 ||
            !e.currentTarget.textContent) &&
          window.getSelection()?.isCollapsed
        ) {
          e.preventDefault();
          onBackspace();
          return;
        }
        if (e.key === "Enter" && !e.nativeEvent.isComposing) {
          const range = window.getSelection()?.rangeCount
            ? window.getSelection()!.getRangeAt(0)
            : null;
          if (
            range &&
            (!e.currentTarget.contains(range.startContainer) ||
              !e.currentTarget.contains(range.endContainer))
          )
            return;
          e.preventDefault();
          if (e.shiftKey) document.execCommand("insertLineBreak");
          else onEnter();
        }
      }}
      onCompositionStart={() => {
        composing.current = true;
      }}
      onCompositionEnd={() => {
        composing.current = false;
        flush();
      }}
      onPaste={(e) => {
        e.preventDefault();
        pasteInline(e.clipboardData);
      }}
    />
  );
}
function Editable({
  piece,
  beforeHeading,
  entryIcon,
  template,
  contact,
  settings,
  selected,
  armed,
  onSelect,
  onChange,
  onEnter,
  onIndent,
  onRemove,
  onDrop,
  onMove,
  onBlur,
  ghost = false,
  flashing = false,
  allowDrop,
  design,
  freeMode = false,
  header = false,
}: {
  piece: Piece;
  beforeHeading: boolean;
  entryIcon?: Picture;
  design?: SourceDesign;
  freeMode?: boolean;
  header?: boolean;
  template: Template;
  contact: boolean;
  settings: Settings;
  selected: boolean;
  armed: boolean;
  onSelect: () => void;
  onChange: (text: string) => void;
  onEnter: () => void;
  onIndent: (outdent: boolean) => void;
  onRemove: () => void;
  onDrop: (id: string) => void;
  onMove: (target: string, after: boolean) => void;
  onBlur: () => void;
  ghost?: boolean;
  flashing?: boolean;
  allowDrop?: (id: string) => boolean;
}) {
  const el = useRef<HTMLDivElement>(null),
    composing = useRef(false),
    html = lineHtml(
      piece.line,
      piece.line.text.slice(piece.start, piece.end),
      template,
      piece.continued ? undefined : entryIcon,
      settings.customCss,
    );
  const previousEntryIcon = useRef<Picture>(undefined);
  useLayoutEffect(() => {
    if (
      el.current &&
      !composing.current &&
      (previousEntryIcon.current !== entryIcon ||
        editableText(el.current) !== piece.line.text.slice(piece.start, piece.end))
    ) {
      const offset =
        document.activeElement === el.current ? cursorOffset(el.current) : null;
      el.current.innerHTML = html;
      previousEntryIcon.current = entryIcon;
      if (offset !== null) placeCursor(el.current, offset);
    }
    el.current?.querySelectorAll<HTMLElement>("code").forEach((code, i) => {
      code.dataset.freeTag = String(i);
      code.removeAttribute("style");
      applySourceContentStyle(code, design?.tags?.[i]);
    });
  }, [html, piece, design, entryIcon]);
  const flush = () => {
    if (el.current && !composing.current) onChange(editableText(el.current));
  };
  return (
    <div
      className={`paper-row ${ghost ? "ghost-row" : ""} ${selected ? "selected" : ""} ${armed ? "armed" : ""} ${flashing ? "flash-row" : ""}`}
      style={sourceFrameStyle(design)}
      data-preview={ghost ? "true" : undefined}
      onPointerDown={(e) => {
        if (!ghost && !freeMode)
          holdDrag(e, piece.line.id, onMove, 350, allowDrop);
      }}
      data-line={piece.line.id}
      data-start={piece.start}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes("application/x-resume-line")) {
          e.preventDefault();
          e.currentTarget.classList.add("drop-target");
        }
      }}
      onDragLeave={(e) => e.currentTarget.classList.remove("drop-target")}
      onDrop={(e) => {
        e.preventDefault();
        e.currentTarget.classList.remove("drop-target");
        onDrop(e.dataTransfer.getData("application/x-resume-line"));
      }}
    >
      <div
        ref={el}
        data-edit={piece.line.id}
        data-order={piece.line.order || 1}
        data-depth={piece.line.depth || 0}
        data-part={piece.start}
        role="textbox"
        aria-label={`简历${kindLabels[piece.line.kind]}：${piece.line.text.slice(0, 25)}`}
        contentEditable={!ghost}
        suppressContentEditableWarning
        className={`flow-row row-${piece.line.kind} ${contact ? "row-contact" : ""} ${piece.continued ? "continued" : ""} ${header ? "row-header" : ""} ${piece.line.kind === "entry" && settings.entryBarRadius !== undefined ? "row-entry-bar" : ""}`}
        style={{
          ...rowStyle(piece.line, settings, piece.continued, beforeHeading, contact),
          ...sourceContentStyle(design),
        }}
        onFocus={onSelect}
        onClick={onSelect}
        onPointerDown={selectInlineIcon}
        onInput={flush}
        onCompositionStart={() => {
          composing.current = true;
        }}
        onCompositionEnd={() => {
          composing.current = false;
          flush();
        }}
        onPaste={(e) => {
          e.preventDefault();
          pasteInline(e.clipboardData);
        }}
        onKeyDown={(e) => {
          if (deleteInlineIcon(e, flush)) return;
          if (e.nativeEvent.isComposing) return;
          if (e.key === "Tab" && piece.line.kind === "bullet" && !e.ctrlKey && !e.metaKey && !e.altKey) {
            e.preventDefault();
            onIndent(e.shiftKey);
            return;
          }
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            onEnter();
          }
          if (e.key === "Backspace" && !e.currentTarget.textContent) {
            e.preventDefault();
            onRemove();
          }
          if (e.key === "Escape") {
            e.currentTarget.blur();
            onBlur();
          }
        }}
      />
    </div>
  );
}
import type { openDraftStore } from "./draftStore";
export default function Studio({boot}: {boot: Awaited<ReturnType<typeof openDraftStore>>}) {
  const saving = useRef<Promise<DocEntry[] | null> | null>(null);
  const switching = useRef(false);
  const
    [docs, setDocs] = useState(boot.library.items),
    [activeId, setActiveId] = useState(boot.library.activeId);
  const reminder = useBackupReminder(docs.length > 1 || !isStarter(docs[0].doc));
  const docsRef = useRef(docs);
  docsRef.current = docs;
  const activeIdRef = useRef(activeId);
  const linkedFiles = useRef(new Map<string, { handle: ResumeFileHandle; base: string; synced?:Resume }>());
  const fileOperation = useRef(false);
  const [preparingReview, setPreparingReview] = useState(false);
  const [review,setReview]=useState<(ReturnType<typeof collectReview> & {documentId:string; source:Resume})|null>(null);
  const sampleRef = useRef<HTMLDivElement>(null);
  const [trialLayout,setTrialLayout] = useState<TrialLayout | null>(null);
  const [reviewEdit,setReviewEdit]=useState<{documentId:string;id:string;original:string;draft:string;title:string;context:string;message:string;afterApply:()=>void}|null>(null)
  const marksRef = useRef<import("./review").LocateReview | null>(null);
  const reviewSessions=useRef(new Map<string,Session & {stamp:string}>());
  const [, refreshReports] = useState(0);
  useEffect(() => {
    if (reviewSessions.current.has(activeId)) return;
    let cancelled = false;
    void loadReport(activeId).then(saved => {
      if (!cancelled && saved && !reviewSessions.current.has(activeId)) {
        reviewSessions.current.set(activeId, saved);
        refreshReports(n => n + 1);
      }
    }).catch(() => {
      if (!cancelled) setNotice("无法读取本机评测报告，请检查浏览器存储权限。");
    });
    return () => { cancelled = true; };
  }, [activeId]);
  const [minimized,setMinimized]=useState(false);
  const [reviewStatus,setReviewStatus]=useState("");
  const [removedFrom,setRemovedFrom]=useState<Resume|null>(null);
  useEffect(()=>{
    setReview(null);setMinimized(false);setReviewStatus("");setRemovedFrom(null);
  },[activeId]);
  useEffect(()=>{
    if(!removedFrom)return;
    const timer=setTimeout(()=>setRemovedFrom(null),5500);
    return ()=>clearTimeout(timer);
  },[removedFrom]);
  const [showHistory,setShowHistory]=useState(false);
  const [starting,setStarting]=useState(false);
  const [conflict,setConflict]=useState(false);
  const [diskChanged,setDiskChanged]=useState(false);
  const lastSnapshot = useRef(new Map<string,number>());
  const activeEntry=docs.find(item=>item.id===activeId);
  const linkedFile=linkedFiles.current.get(activeId);
  activeIdRef.current = activeId;
  const [doc, setDoc] = useState(
    () =>
      boot.library.items.find((item) => item.id === boot.library.activeId)!.doc,
  );
  const freeApi = useRef<FreeStudioApi | null>(null);
  const [freeEntering, setFreeEntering] = useState(false);
  const ref = useRef(doc);
  ref.current = doc;
  const [past, setPast] = useState<Resume[]>([]),
    [future, setFuture] = useState<Resume[]>([]),
    lastGroup = useRef({ key: "", time: 0 });
  const wishedOnPrint = useRef(false);
  const [notice, setNotice] = useState(boot.notice),
    [saved, setSaved] = useState("已保存 · 当前浏览器"),
    [mode, setMode] = useState<"simple" | "md" | "free" | "maker">(()=>resumePrefs(activeId).mode ?? "simple"),
    [tab, setTab] = useState<"templates" | "modules">("templates");
  const [selected, setSelected] = useState(""),
    [armed, setArmed] = useState(""),
    [leftWidth, setLeftWidth] = useState(() =>
      Math.min(
        window.innerWidth * 0.6,
        readViewPrefs().leftWidth ??
          Math.min(760, Math.max(360, window.innerWidth * 0.26)),
      ),
    ),
    [zoom, setZoom] = useState(() => readViewPrefs().zoom ?? 1),
    [autoZoom, setAutoZoom] = useState(
      () => readViewPrefs().autoZoom ?? readViewPrefs().zoom === undefined,
    ),
    [modal, setModal] = useState<"type" | "help" | null>(null),
    [fileMenu, setFileMenu] = useState(false),
    [folderFiles, setFolderFiles] = useState<string[] | null>(null),
    [docMenu, setDocMenu] = useState(false),
    [confirmDelete, setConfirmDelete] = useState(false),
    [mobile, setMobile] = useState<"editor" | "preview" | "library">("preview");
  useEffect(() => {
    const save = () => saveViewPrefs({ zoom, leftWidth, autoZoom });
    const timer = window.setTimeout(save, 100);
    window.addEventListener("pagehide", save);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pagehide", save);
    };
  }, [zoom, leftWidth, autoZoom]);
  const [paperMode, setPaperMode] = useState<"a4" | "long">("a4");
  const [pages, setPages] = useState<Piece[][]>([[]]),
    [fontVersion, setFontVersion] = useState(0),
    [picSelection, setPicSelection] = useState("");
  const [hovered, setHovered] = useState(""),
    [hoverGroup, setHoverGroup] = useState(""),
    [flash, setFlash] = useState("");
  const [typePage, setTypePage] = useState<"段落样式" | "页面与文字">("段落样式");
  const [panelPosition, setPanelPosition] = useState({ x: 16, y: 82 });
  const [cssOpen, setCssOpen] = useState(false);
  const iconTrigger = useRef<((id: string) => void) | null>(null);
  const [uploadKind, setUploadKind] = useState<"证件照" | "校徽" | null>(null);
  const [contactOpen, setContactOpen] = useState(false);
  useEffect(() => {
    if (!contactOpen) return;
    const outside = (event: Event) => {
      if (!(event.target as Element)?.closest?.(".contact-wrap")) setContactOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
    };
  }, [contactOpen]);
  const [exportIssues, setExportIssues] = useState<ExportIssue[] | null>(null);
  const [exportBusy, setExportBusy] = useState(false);
  const exportLock = useRef(false);
  const beforeExport = useRef(mobile);
  const [userTemplates, setUserTemplates] = useState(loadUserTemplates);
  const [editingTemplate, setEditingTemplate] = useState<UserTemplate>();
  const [makerSession, setMakerSession] = useState(0);
  const [agentOpen, setAgentOpen] = useState(false);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [propertiesOpen, setPropertiesOpen] = useState(true);
  const [editorOpen, setEditorOpen] = useState(()=>window.innerWidth<=900 || resumePrefs(activeId).editorOpen!==false);
  function toggleEditor(open:boolean) {
    setEditorOpen(open);
    if (window.innerWidth>900 && (mode==="simple" || mode==="md")) saveResumePrefs(activeId,{editorOpen:open});
  }
  const { dark, toggle: toggleAppearance } = useAppearance();
  const rightWidth = 248;
  const pinnedPreview = useRef(false);
  const agentPreviewApi = useRef<{
    accept: () => void;
    reject: () => void;
  } | null>(null);
  const registerAgentPreview = useCallback(
    (api: { accept: () => void; reject: () => void } | null) => {
      agentPreviewApi.current = api;
    },
    [],
  );
  const [preview, setPreview] = useState<{
    key: string;
    doc: Resume;
    ids: string[];
    label: string;
    kind?: "agent";
  } | null>(null);
  const [blockMenu, setBlockMenu] = useState<{
    id: string;
    x: number;
    y: number;
  } | null>(null);
  const [hoveredStyle, setHoveredStyle] = useState<{
    id: (typeof templates)[number]["id"];
    source: Resume;
  } | null>(null);
  const [trial, setTrial] = useState<Resume | null>(null);
  useEffect(() => {
    if (!hoveredStyle || hoveredStyle.source !== doc || preview || !libraryOpen ||
        tab !== "templates" || mode === "free" || mode === "maker") {
      setHoveredStyle(null);
      setTrial(null);
      return;
    }
    const timer = window.setTimeout(() => {
      setTrial(applyTemplate(doc, hoveredStyle.id));
    }, 240);
    const stop = () => setHoveredStyle(null);
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") stop();
    };
    window.addEventListener("blur", stop);
    window.addEventListener("keydown", escape);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("blur", stop);
      window.removeEventListener("keydown", escape);
    };
  }, [hoveredStyle, doc, preview, libraryOpen, tab, mode]);
  const tryingStyle = hoveredStyle?.source === doc && hoveredStyle.id === trial?.template && !preview ? trial : null;
  const view = preview?.doc ?? tryingStyle ?? doc;
  const templateArt = useTemplateArt(view.templateStyle);
  const designFor = useMemo(
    () => lineDesignResolver(view),
    [view.lines, view.templateStyle, view.freeform?.sourceDesign],
  );
  const headerIds = useMemo(
    () => new Set(headerLines(view.lines).map((line) => line.id)),
    [view.lines],
  );
  const paperWidth =
    view.freeform?.base === "flow" ? view.freeform.pages[0].width : PAGE.width;
  const basePaperHeight =
    view.freeform?.base === "flow"
      ? view.freeform.pages[0].height
      : PAGE.height;
  const paperHeight =
    paperMode === "long"
      ? Math.max(
          basePaperHeight,
          view.settings.top +
            view.settings.bottom +
            (pages[0] || []).reduce((sum, piece) => sum + piece.height, 0),
          ...view.pictures
            .filter((picture) => !picture.anchor && !isCrest(picture))
            .map((picture) => picture.y + picture.h + view.settings.bottom),
        )
      : basePaperHeight;
  const previewPageCount =
    paperMode === "a4" && view.freeform?.base === "flow"
      ? view.freeform.pages.reduce(
          (count, page, index) =>
            index >= count && freePageHasContent(page) ? index + 1 : count,
          pages.length,
        )
      : pages.length;
  const customCss = useMemo(() => {
    try {
      return compileCustomCss(view.settings.customCss);
    } catch {
      return "";
    }
  }, [view.settings.customCss]);
  const previewScroll = useRef<number | null>(null),
    previewReveal = useRef(false);
  const measureRef = useRef<HTMLDivElement>(null),
    workspace = useRef<HTMLDivElement>(null),
    mdRef = useRef<HTMLTextAreaElement>(null),
    backupRef = useRef<HTMLInputElement>(null),
    fileRef = useRef<HTMLInputElement>(null),
    editorRef = useRef<HTMLDivElement>(null);
  const pendingCaret = useRef<{ id: string; offset: number } | null>(null);
  const pendingSimpleCaret = useRef<{ id: string; offset: number } | null>(
    null,
  );
  useLayoutEffect(() => {
    const caret = pendingSimpleCaret.current;
    if (!caret || mode !== "simple") return;
    const el = editorRef.current?.querySelector<HTMLElement>(
      `[data-simple="${caret.id}"]`,
    );
    if (!el) return;
    pendingSimpleCaret.current = null;
    el.focus({ preventScroll: true });
    placeCursor(el, caret.offset);
  }, [doc.lines, mode]);
  const flashTimer = useRef(0);
  const mdSyncing = useRef(false);
  const [syncMarkdown, setSyncMarkdown] = useState(true);
  useMarkdownScroll(mode === "md" && editorOpen && syncMarkdown && !preview, mdRef, workspace, doc.lines);
  const markWord = useRef<HTMLDivElement>(null),
    markBar = useRef<HTMLDivElement>(null);
  const caretMark = useRef<{ id: string; offset: number } | null>(null);
  const markTimer = useRef(0);
  const mdMarkRef = useRef<HTMLDivElement>(null),
    mdMarkTimer = useRef(0),
    mdShowTimer = useRef(0);
  const markScrolling = useRef(false);
  const pendingMdMark = useRef<{
    start: number;
    length: number;
    target: number;
  } | null>(null);
  useEffect(() => () => window.clearTimeout(flashTimer.current), []);
  const contactId = view.lines.find(
    (line, index) =>
      line.kind === "text" && view.lines[index - 1]?.kind === "name",
  )?.id;
  const pictureBottom = Math.max(
    0,
    ...doc.pictures
      .filter((p) => !p.anchor && !isCrest(p) && p.page === 0 && p.y < 150)
      .map((p) => p.y + p.h + 8),
  );
  const nameType = view.settings.types.name;
  const headerContactHeight = Math.max(
    0,
    pictureBottom -
      view.settings.top -
      nameType.before -
      nameType.after -
      nameType.size * view.settings.lineHeight,
  );
  const historyUpdate = (next: Resume, group = "") => {
    if (next === ref.current) return;
    pinnedPreview.current = false;
    setPreview(null);
    previewScroll.current = null;
    const previous = ref.current;
    if (!group && previous.lines.length > next.lines.length &&
        previous.lines.some(line=>line.kind!=="blank" && !next.lines.some(l=>l.id===line.id))) setRemovedFrom(next);
    const now = Date.now();
    if (
      !group ||
      lastGroup.current.key !== group ||
      now - lastGroup.current.time > 900
    )
      setPast((p) => [...p, previous].slice(-60));
    lastGroup.current = { key: group, time: now };
    setFuture([]);
    ref.current = next;
    setDoc(next);
  };
  useEffect(() => {
    const replaceSelection = (event: InputEvent | ClipboardEvent) => {
      const selection = window.getSelection();
      if (!selection?.rangeCount || selection.isCollapsed) return;
      const range = selection.getRangeAt(0);
      const anchor =
        range.commonAncestorContainer instanceof Element
          ? range.commonAncestorContainer
          : range.commonAncestorContainer.parentElement;
      const simple = anchor?.closest(".simple-editor");
      const rows = selectedRows(
        range,
        simple || document,
        simple ? "[data-simple]" : ".paper-workspace [data-edit]",
      );
      const start = rows[0],
        end = rows.at(-1);
      if (
        !start ||
        !end ||
        (start === end &&
          start.contains(range.startContainer) &&
          end.contains(range.endContainer))
      )
        return;
      const side = simple ? "simple" : "edit";
      const current = ref.current,
        a = current.lines.findIndex((l) => l.id === start.dataset[side]),
        b = current.lines.findIndex((l) => l.id === end.dataset[side]);
      if (a < 0 || b < a) return;
      if (
        event instanceof InputEvent &&
        !/^(delete|insert)/.test(event.inputType)
      )
        return;
      event.preventDefault();
      event.stopPropagation();
      const { prefix, suffix } = outsideSelection(range, start, end);
      const serialize = (fragment: DocumentFragment) => {
        const el = document.createElement("div");
        el.append(fragment);
        return editableText(el);
      };
      const before = serialize(prefix),
        after = serialize(suffix),
        insert =
          event instanceof ClipboardEvent
            ? event.clipboardData ? clipboardSource(event.clipboardData) : ""
            : ["insertParagraph", "insertLineBreak"].includes(event.inputType)
              ? "\n"
              : event.inputType.startsWith("insert")
                ? event.data || ""
                : "";
      const line = {
        ...current.lines[a],
        kind:
          current.lines[a].kind === "blank"
            ? ("text" as Kind)
            : current.lines[a].kind,
        text: before + insert + after,
      };
      const replacement = insert.includes("\n")
        ? parseMarkdown(line.text)
        : [line];
      replacement[0] = { ...replacement[0], id: line.id };
      if (side === "simple")
        pendingSimpleCaret.current = {
          id: line.id,
          offset: before.length + insert.length,
        };
      historyUpdate({
        ...current,
        lines: [
          ...current.lines.slice(0, a),
          ...replacement,
          ...current.lines.slice(b + 1),
        ],
      });
      if (side !== "simple")
        requestAnimationFrame(() => {
          const el = document.querySelector<HTMLElement>(
            `[data-${side}="${line.id}"]`,
          );
          if (el) {
            el.focus();
            placeCursor(el, before.length + insert.length);
          }
        });
    };
    const pasteBlock = (event: ClipboardEvent) => {
      if (!event.clipboardData || !(event.target instanceof Element)) return;
      const el = event.target.closest<HTMLElement>("[data-simple],.paper-workspace [data-edit]");
      if (!el) return;
      const range = window.getSelection();
      if (!range?.rangeCount || !el.contains(range.anchorNode) || !el.contains(range.focusNode)) return;
      const current = ref.current;
      const line = current.lines.find(l=>l.id===(el.dataset.simple||el.dataset.edit));
      if (!line || line.kind === "entry" || Number(el.dataset.part)) return;
      const wholeRow=!line.text || (!range.isCollapsed && range.toString() === el.textContent);
      if (!wholeRow && !range.isCollapsed) return;
      if (el.dataset.edit && document.querySelectorAll('[data-edit="'+CSS.escape(line.id)+'"]').length>1) return;
      const text = clipboardSource(event.clipboardData);
      if (!text || !/\n|^(?:#{1,6}|[-*]|\d+[.)])\s/.test(text)) return;
      if (!wholeRow && (!/^(?:#{1,6}|[-*]|\d+[.)])\s/.test(text) ||
          cursorOffset(el)!==el.textContent?.length)) return;
      event.preventDefault();
      event.stopPropagation();
      try {
        const rows=wholeRow ? pasteRows(text,line) : [line,...parseMarkdown(text)];
        historyUpdate({...current,lines:current.lines.flatMap(l=>l===line?rows:[l])});
      } catch (error) { setNotice((error as Error).message); }
    };
    document.addEventListener("paste", pasteBlock, true);
    document.addEventListener("beforeinput", replaceSelection, true);
    document.addEventListener("paste", replaceSelection, true);
    return () => {
      document.removeEventListener("paste", pasteBlock, true);
      document.removeEventListener("beforeinput", replaceSelection, true);
      document.removeEventListener("paste", replaceSelection, true);
    };
  }, []);
  const updateLine = (id: string, text: string, group = id) => {
    const current = ref.current;
    if (current.lines.find((l) => l.id === id)?.text === text) return;
    historyUpdate(
      {
        ...current,
        lines: current.lines.map((l) =>
          l.id === id
            ? {
                ...l,
                kind: l.kind === "blank" ? ("text" as Kind) : l.kind,
                text,
              }
            : l,
        ),
      },
      group,
    );
  };
  const undo = () => {
    if (!past.length) return;
    turnHistoryIcon("undo");
    pinnedPreview.current = false;
    setPreview(null);
    previewScroll.current = null;
    const previous = ref.current;
    setFuture((f) => [previous, ...f]);
    setDoc(past.at(-1)!);
    ref.current = past.at(-1)!;
    setPast((p) => p.slice(0, -1));
    lastGroup.current = { key: "", time: 0 };
  };
  const redo = () => {
    if (!future.length) return;
    turnHistoryIcon("redo");
    pinnedPreview.current = false;
    setPreview(null);
    previewScroll.current = null;
    const previous = ref.current;
    setPast((p) => [...p, previous]);
    setDoc(future[0]);
    ref.current = future[0];
    setFuture((f) => f.slice(1));
    lastGroup.current = { key: "", time: 0 };
  };
  const settings = (patch: Partial<Settings>) =>
    historyUpdate(
      { ...ref.current, settings: { ...ref.current.settings, ...patch } },
      "settings",
    );
  // 把当前文档写回简历列表（切文档、新建、删除前也会调用一次）
  const reportFailure = (error:unknown) => {
    if(error instanceof DraftConflict){
      setConflict(true);
      setSaved("保存冲突");
    } else setSaved("保存失败，请先下载备份");
  };
  const keepVersion=(id:string, value:Resume, kind:"自动"|"冲突保护"|"更新前")=>{
    const now=Date.now();
    if(kind==="自动" && now-(lastSnapshot.current.get(id)??0)<300000)return;
    lastSnapshot.current.set(id,now);
    void snapshot(id,value,kind).catch(()=>{
      lastSnapshot.current.delete(id);
      setNotice("历史快照未保存，请检查浏览器存储空间。");
    });
  };
  const flushSave = async (): Promise<DocEntry[] | null> => {
    if (switching.current) return null;
    if (saving.current) {
      if (!await saving.current) return null;
      return flushSave();
    }
    const task = saveCurrent();
    saving.current = task;
    let items;
    try { items = await task; } finally { saving.current = null; }
    // A keystroke can land while IndexedDB is committing the previous edit.
    if (items && items.find(item => item.id === activeIdRef.current)?.doc !== ref.current)
      return flushSave();
    return items;
  };
  const saveCurrent = async () => {
    freeApi.current?.flush();
    const current=ref.current, id=activeIdRef.current;
    const old=docsRef.current.find(item=>item.id===id);
    if (!old) return null;
    if (old.doc===current) return docsRef.current;
    const next:DocEntry={
      ...old, doc:current, updatedAt:Date.now(), name:current.name.trim()||"未命名简历",
      ...(old.folder && JSON.stringify(old.doc)!==JSON.stringify(current)
        ? {folder:{...old.folder,dirty:true}}:{})
    };
    try{
      const items=await boot.commit({activeId:id,items:docsRef.current.map(item=>item.id===id?next:item)});
      docsRef.current=items;
      setDocs(items);
      setSaved(current===ref.current ? "已保存 · 当前浏览器" : "保存中…");
      setConflict(false);
      keepVersion(id,old.doc,"自动");
      return items;
    }catch(error){
      reportFailure(error);
      if(error instanceof DraftConflict)keepVersion(id,current,"冲突保护");
      return null;
    }
  };
  useEffect(()=>{
    const id=activeIdRef.current;
    if(docsRef.current.find(item=>item.id===id)?.doc!==doc)setSaved("保存中…");
    let cancelled=false;
    const save=()=>{if(!cancelled)flushSave()};
    const timer=window.setTimeout(save,400);
    const hide=()=>{if(document.visibilityState==="hidden")save()};
    document.addEventListener("visibilitychange",hide);
    window.addEventListener("pagehide",save);
    return ()=>{
      cancelled=true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange",hide);
      window.removeEventListener("pagehide",save);
    };
  },[doc]);
  useEffect(()=>{
    const receive=async ()=>{
      try {
        const remote=await boot.external();
        if(!remote)return;
        const id=activeIdRef.current;
        const before=docsRef.current.find(x=>x.id===id);
        const after=remote.library.items.find(x=>x.id===id);
        if(!after || before?.updatedAt!==after.updatedAt)setConflict(true);
      }catch{setConflict(true)}
    };
    return boot.subscribe(receive);
  },[boot]);
  useEffect(()=>{
    const warn=(e:BeforeUnloadEvent)=>{
      if(switching.current || saving.current || docsRef.current.find(x=>x.id===activeIdRef.current)?.doc!==ref.current){
        void flushSave();
        e.preventDefault();e.returnValue=true;
      }
    };
    window.addEventListener("beforeunload",warn);
    return ()=>window.removeEventListener("beforeunload",warn);
  },[]);

  // 换到某一份：撤销栈、预览、选中都按文档隔离，避免跨文档撤销
  const activate = async (entry: DocEntry, items: DocEntry[], persisted=false) => {
    try {
      if (!persisted) {
        if (switching.current || saving.current) return false;
        switching.current = true;
        document.body.inert = true;
        try { items=await boot.commit({ activeId: entry.id, items }); }
        finally { switching.current = false; document.body.inert = false; }
      }
    } catch (error) {
      reportFailure(error);
      setNotice("无法保存，未切换或删除简历。请先下载备份。");
      return false;
    }
    setConflict(false);setDiskChanged(false);setShowHistory(false);
    const prefs=resumePrefs(entry.id);
    if (entry.doc.freeform && mode==="free") setMode("free");
    else {
      setMode(prefs.mode ?? "simple");
      setEditorOpen(window.innerWidth<=900 || prefs.editorOpen!==false);
    }
    docsRef.current = items;
    setDocs(items);
    activeIdRef.current = entry.id;
    setActiveId(entry.id);
    ref.current = entry.doc;
    setDoc(entry.doc);
    setPast([]);
    setFuture([]);
    lastGroup.current = { key: "", time: 0 };
    pinnedPreview.current = false;
    setPreview(null);
    previewScroll.current = null;
    setSelected("");
    setDocMenu(false);
    setConfirmDelete(false);
    setSaved("已保存 · 当前浏览器");
    return true;
  };
  const runBackup = async (incoming?: unknown) => {
    if (switching.current) return;
    try {
      const archive = incoming === undefined ? null : parseBackup(incoming);
      if (archive) {
        const count = archive.items.reduce((sum,item)=>sum+item.history.length,0);
        if (!window.confirm(`恢复 ${archive.items.length} 份简历、${count} 个历史版本和 ${archive.templates.length} 个模板？\n\n全部新增为副本，保留现有简历、模板和本机设置。只恢复你信任的备份。`)) return;
      }
      const items = await flushSave();
      if (!items || switching.current) return;
      switching.current = true;
      document.body.inert = true;
      try {
        if (!archive) {
          const remote = await boot.external();
          const library = remote?.library ?? {items, activeId:activeIdRef.current};
          const file = await createBackup(library.items,library.activeId);
          const text = JSON.stringify(file);
          parseBackup(JSON.parse(text));
          saveFile("Omni-Resume-全量备份-"+new Date().toISOString().slice(0,10)+".json",text,"application/json");
          reminder.downloaded();
          setNotice(`已生成 ${file.items.length} 份简历的备份，包含图片和对话，请妥善保管。`);
        } else {
          const skipped = await restoreBackup(archive,items,async copies=>{
            const merged = await boot.append(copies);
            docsRef.current = merged;
            setDocs(merged);
          });
          setUserTemplates(loadUserTemplates());
          setNotice(`已恢复 ${archive.items.length} 份简历副本，请在「我的简历」中查看。` +
            (skipped ? "已保留已有设置和草稿。" : ""));
        }
      } finally {
        document.body.inert = false;
        switching.current = false;
      }
    } catch (error) {
      setNotice((incoming === undefined ? "备份失败" : "恢复失败，原简历已保留") +
        ((error as Error).name === "QuotaExceededError" ? "，本机存储空间不足。" : "，请检查文件和浏览器存储。"));
    }
  };
  const openDoc = async (id: string) => {
    setDocMenu(false);
    setConfirmDelete(false);
    if (id === activeIdRef.current) return;
    if(!await flushSave())return;
    const target = docsRef.current.find((item) => item.id === id);
    if (target) await activate(target, docsRef.current);
  };
  const [copiedId,setCopiedId]=useState("");
  const createDoc = async (mode: "blank" | "copy", template = doc.template, requestedName = "") => {
    if(!await flushSave())return;
    const items = docsRef.current,
      name = uniqueName(
        items.map((item) => item.name),
        mode === "blank"
          ? requestedName.trim() || (template === "blank" ? "空白简历" : "未命名简历")
          : `${doc.name.replace(/(?: 副本(?: \d+)?)+$/, "") || "简历"} 副本`,
      ),
      next =
        mode === "blank" ? blankResume(template, name) : cloneResume(doc, name),
      entry: DocEntry = { id: uid(), name, updatedAt: Date.now(), doc: next };
    if (!await activate(entry, [entry, ...items])) return;
    if (mode==="copy") setCopiedId(entry.id);
    setNotice(`已新建「${name}」`);
  };
  const importDoc = async (incoming: Resume, linked = false) => {
    if(!await flushSave())return;
    const items = docsRef.current,
      sourceName = incoming.name || "导入的简历",
      name = linked ? sourceName : uniqueName(items.map((item) => item.name), sourceName.slice(0, 40)),
      entry: DocEntry = {
        id: uid(),
        name,
        updatedAt: Date.now(),
        doc: { ...incoming, name },
      };
    if (!await activate(entry, [entry, ...items])) return;
    setNotice(`已导入「${name}」`);
    return entry.id;
  };
  const openLinkedFile = async () => {
    if (fileOperation.current) return;
    fileOperation.current = true;
    setFileMenu(false);
    try {
      const { handle, base, doc: incoming } = await openResumeFile();
      const id = await importDoc(incoming, true);
      if (id) {
        linkedFiles.current.set(id, { handle, base, synced:ref.current });
        setNotice(`已打开 ${handle.name}，编辑后可保存回文件。`);
      }
    } catch (error) {
      if ((error as Error).name !== "AbortError") setNotice((error as Error).message);
    } finally {
      fileOperation.current = false;
    }
  };
  const openFolderFile = async (name: string, automatic = false) => {
    if (fileOperation.current) return;
    fileOperation.current = true;
    setFileMenu(false);
    try {
      const initialDoc = ref.current;
      const handle = new FolderResumeFile(name);
      const base = await resumeFileText(handle);
      const incoming = readResume(JSON.parse(base));
      if (automatic && ref.current !== initialDoc) return;
      const items = await flushSave();
      if(!items)return;
      const existing = items.find((item) => item.folder?.name === name);
      if (existing?.folder?.version === handle.version) {
        linkedFiles.current.set(existing.id, { handle, base });
        if (existing.id !== activeIdRef.current) activate(existing, items);
        return;
      }
      if (existing?.folder?.dirty && automatic) {
        setDiskChanged(true);
        setNotice("磁盘上有更新的简历。打开文件夹里的新版时会保留本机草稿。");
        return;
      }
      const entry: DocEntry = {
        id: existing && !existing.folder?.dirty ? existing.id : uid(),
        name: incoming.name,
        updatedAt: Date.now(),
        doc: incoming,
        folder: { name, version: handle.version, dirty: false },
      };
      const remaining = items.flatMap((item) => {
        if (item.id !== existing?.id) return [item];
        if (!existing.folder?.dirty) return [];
        const draftName = item.name + " · 本机草稿";
        return [{ ...item, name: draftName, doc: { ...item.doc, name: draftName }, folder: undefined }];
      });
      if (await activate(entry, [entry, ...remaining])) {
        if (existing) {
          keepVersion(existing.id,existing.doc,"更新前");
          linkedFiles.current.delete(existing.id);
        }
        linkedFiles.current.set(entry.id, { handle, base });
        setNotice(`已从文件夹载入 ${name}`);
      }
    } catch (error) {
      setNotice((error as Error).message);
    } finally {
      fileOperation.current = false;
    }
  };
  const openLatestDemo = async () => {
    const existing = docsRef.current.find(item =>
      !item.folder && item.doc.template === "blue" && hasStarterText(item.doc));
    if (existing) await openDoc(existing.id);
    else await importDoc(initialResume());
    setDocMenu(false);
  };
  useEffect(() => {
    let mounted = true;
    const initial = ref.current;
    const url = new URL(window.location.href);
    const previousSample = (
      (initial.name === "花绿青示例简历QAQ" && initial.lines.some(line => line.text.includes("炒肉简历研发部"))) ||
      (/^后端与 Agent 开发 · 示例简历( \d+)?$/.test(initial.name) &&
        initial.lines[0]?.text === "花绿青" && initial.lines.some(line=>line.text.includes("长任务可靠恢复")) && !hasStarterText(initial))
    ) &&
      !docsRef.current.find(item => item.id === activeIdRef.current)?.folder;
    const migrationKey = "omni.resume.backendSample.v11";
    let upgrade = false;
    try {
      upgrade = previousSample && !localStorage.getItem(migrationKey);
    } catch { /* Storage may be disabled. */ }
    const demo = url.searchParams.get("demo") === "1" || upgrade;
    if (demo) queueMicrotask(async () => {
      if (!mounted || ref.current !== initial) return;
      await openLatestDemo();
      if (upgrade && hasStarterText(ref.current)) {
        try { localStorage.setItem(migrationKey, "done"); } catch { /* Optional flag. */ }
      }
      url.searchParams.delete("demo");
      window.history.replaceState(window.history.state, "", url);
    });
    void listResumeFolder().then((names) => {
      if (!mounted || !names) return;
      setFolderFiles(names);
      if (demo) return;
      const active = docsRef.current.find((item) => item.id === activeIdRef.current);
      const linked = active?.folder?.name;
      const name = linked && names.includes(linked) ? linked : names.length === 1 ? names[0] : undefined;
      if (name && ref.current === initial) void openFolderFile(name, true);
    }).catch(() => {});
    return () => { mounted = false; };
  }, []);
  useEffect(() => {
    if (!fileMenu) return;
    let mounted = true;
    void listResumeFolder().then((names) => {
      if (mounted) setFolderFiles(names);
    }).catch(() => {});
    return () => { mounted = false; };
  }, [fileMenu]);
  useEffect(()=>{
    let live=true;
    const check=async()=>{
      const folder=activeEntry?.folder;
      if(!folder&&!linkedFile)return;
      try{
        const file=folder?new FolderResumeFile(folder.name):linkedFile!.handle;
        const data=await resumeFileText(file);
        if(!live)return;
        const changed=folder && file instanceof FolderResumeFile ? file.version!==folder.version : data!==linkedFile?.base;
        setDiskChanged(changed);
      }catch{if(live)setDiskChanged(true)}
    };
    void check();
    window.addEventListener("focus",check);
    return ()=>{live=false;window.removeEventListener("focus",check)};
  },[activeId,activeEntry?.folder?.version,linkedFile,fileMenu]);

  const readDisk=async()=>{
    if(activeEntry?.folder)return openFolderFile(activeEntry.folder.name);
    if(!linkedFile)return;
    try{
      const base=await resumeFileText(linkedFile.handle);
      if(activeId!==activeIdRef.current)return;
      const id = await importDoc(readResume(JSON.parse(base)),true);
      if(id){
        linkedFiles.current.delete(activeId);
        linkedFiles.current.set(id,{handle:linkedFile.handle,base,synced:ref.current});
      }
    }catch{setNotice("无法读取文件，请检查文件内容和访问权限。")}
  };
  const resolveDraft=async()=>{
    if (switching.current) return;
    if (saving.current) await saving.current;
    freeApi.current?.flush();
    const current=ref.current;
    const changed=docsRef.current.find(x=>x.id===activeId)?.doc!==current;
    const name=current.name.slice(0,32)+" · 本页副本";
    const copy=changed?{id:uid(),updatedAt:Date.now(),name,doc:{...current,name}}:undefined;
    try{
      switching.current = true; document.body.inert = true;
      const {target,items}=await boot.refresh(activeId,copy);
      linkedFiles.current.delete(activeId);
      await activate(target,items,true);
    }catch(error){reportFailure(error)}
    finally { switching.current = false; document.body.inert = false; }
  };
  const pending=activeEntry?.folder ? activeEntry.folder.dirty || activeEntry.doc!==doc : linkedFile?.synced!==doc;
  const syncLabel=diskChanged?"请检查文件":pending?"文件待写入":"与文件一致";
  const saveLinkedFile = async (saveAs = false) => {
    if(!saveAs && (conflict||diskChanged))return;
    if (fileOperation.current) return;
    fileOperation.current = true;
    setFileMenu(false);
    try {
      freeApi.current?.flush();
      const id = activeIdRef.current;
      const current = ref.current;
      const linked = saveAs ? undefined : linkedFiles.current.get(id);
      const tracked = docsRef.current.find((entry) => entry.id === id)?.folder;
      if (!saveAs && tracked && !linked)
        throw new Error("请先从文件夹重新打开这份简历，或另存当前草稿。");
      const handle = linked?.handle ?? await pickResumeFile(current.name);
      const base = linked?.base ?? await resumeFileText(handle);
      const written = await writeResumeFile(handle, current, base);
      if (docsRef.current.some((entry) => entry.id === id))
        linkedFiles.current.set(id, { handle, base: written, synced:current });
      if (handle instanceof FolderResumeFile || tracked) {
        if (!await flushSave()) return;
        const items = docsRef.current.map((entry) => {
          if (entry.id !== id) return entry;
          const latest = activeIdRef.current === id ? ref.current : entry.doc;
          return {
            ...entry,
            name: latest.name,
            doc: latest,
            folder: handle instanceof FolderResumeFile
              ? { name: handle.name, version: handle.version, dirty: latest !== current }
              : undefined,
          };
        });
        switching.current = true;
        try {
          const merged=await boot.commit({activeId:activeIdRef.current,items});
          docsRef.current=merged;setDocs(merged);
        } finally { switching.current = false; }
      }
      if(activeIdRef.current===id)setDiskChanged(false);
      setNotice(`已保存到 ${handle.name}`);
    } catch (error) {
      if(error instanceof DraftConflict){
        reportFailure(error);
        setNotice("文件已写入，浏览器草稿存在冲突。");
        return;
      }
      if((error as Error).message.includes("磁盘"))setDiskChanged(true);
      if ((error as Error).name !== "AbortError") setNotice((error as Error).message);
    } finally {
      fileOperation.current = false;
    }
  };
  const removeDoc = async () => {
    if (docsRef.current.length < 2) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    const index = docsRef.current.findIndex(
      (item) => item.id === activeIdRef.current,
    );
    const removed = docsRef.current[index];
    const remaining = docsRef.current.filter((item) => item.id !== removed.id);
    if (!await activate(remaining[Math.max(0, index - 1)], remaining)) return;
    linkedFiles.current.delete(removed.id);
    void clearSnapshots(removed.id).catch(()=>setNotice("未能清除该简历的本地历史版本。"));
    reviewSessions.current.get(removed.id)?.progress.retire();
    reviewSessions.current.delete(removed.id);
    void removeReport(removed.id).catch(() => setNotice("本机报告未能删除，请清除此站点数据。"));
    clearDecisions(removed.id);
    writeScores(removed.id,[]);
    clearMedals(removed.id);
    saveResumePrefs(removed.id,null);
    setNotice(`已删除「${removed.name}」`);
  };
  useEffect(() => {
    const loaded = () => setFontVersion((n) => n + 1);
    document.fonts.ready.then(loaded);
    document.fonts.addEventListener("loadingdone", loaded);
    return () => document.fonts.removeEventListener("loadingdone", loaded);
  }, []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (
        mode === "free" ||
        mode === "maker" ||
        uploadKind ||
        (e.target as Element)?.closest(".color-popover,.icon-picker,.versions,.pdf-review,.start-resume")
      )
        return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      }
      if (e.key === "Escape") {
        setExportIssues(null);
        setContactOpen(false);
        setModal(null);
        setArmed("");
        setPicSelection("");
        setFileMenu(false);
        setDocMenu(false);
        setConfirmDelete(false);
        setBlockMenu(null);
        cancelPreview();
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  // 「简历列表」下拉：点别处收起，点列表自己不算
  useEffect(() => {
    if (!docMenu) return;
    const close = (e: PointerEvent) => {
      if ((e.target as HTMLElement | null)?.closest(".doc-switch")) return;
      setDocMenu(false);
      setConfirmDelete(false);
    };
    const timer = window.setTimeout(
      () => document.addEventListener("pointerdown", close),
      0,
    );
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("pointerdown", close);
    };
  }, [docMenu]);
  // 「文件」下拉：点页面任何其他地方都收起（点菜单自己和触发按钮不关）
  useEffect(() => {
    if (!fileMenu) return;
    const close = (e: PointerEvent) => {
      if ((e.target as HTMLElement | null)?.closest(".file-wrap")) return;
      setFileMenu(false);
    };
    const timer = window.setTimeout(
      () => document.addEventListener("pointerdown", close),
      0,
    );
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("pointerdown", close);
    };
  }, [fileMenu]);
  const measureNode = useRef<HTMLDivElement | null>(null);
  const measurements = useRef(rowMeasurements());
  const beforeHeadings = useMemo(() => bulletsBeforeHeadings(view.lines), [view.lines]);
  const entryIcons = useMemo(() => {
    const icons = new Map<string, Picture>();
    if (view.settings.entryBarRadius !== undefined) {
      const entries = new Set(view.lines.filter((line) => line.kind === "entry").map((line) => line.id));
      for (const picture of view.pictures) {
        if (picture.entryIcon && picture.anchor && entries.has(picture.anchor))
          icons.set(picture.anchor, picture);
      }
    }
    for (const p of view.pictures) if (p.inlineLogo && p.anchor) icons.set(p.anchor, p);
    return icons;
  }, [view.lines, view.pictures, view.settings.entryBarRadius]);
  const measureHost = () => {
    const host = measureRef.current;
    if (!host) return null;
    if (!measureNode.current)
      measureNode.current = document.createElement("div");
    if (measureNode.current.parentElement !== host)
      host.replaceChildren(measureNode.current);
    return measureNode.current;
  };
  useLayoutEffect(() => {
    const node = measureHost();
    if (!node) return;
    measurements.current.prepare([
      node,
      view.settings,
      view.template,
      view.templateStyle,
      paperWidth,
      fontVersion,
      headerContactHeight,
      contactId,
      view.freeform?.sourceDesign,
      view.pictures,
    ]);
    const measure = (line: Line, text: string, continued: boolean) =>
      measurements.current.measure(
        node,
        view.settings,
        view.template,
        line.id === contactId,
        line,
        text,
        continued,
        designFor(line),
        beforeHeadings.has(line.id),
        entryIcons.get(line.id),
      );
    const active = document.activeElement as HTMLElement;
    if (!preview && active?.dataset.edit) {
      const offset = cursorOffset(active);
      if (offset !== null) {
        let total = offset;
        for (const part of document.querySelectorAll<HTMLElement>(
          "[data-edit]",
        )) {
          if (part === active) break;
          if (part.dataset.edit === active.dataset.edit)
            total += part.textContent?.length || 0;
        }
        pendingCaret.current = { id: active.dataset.edit, offset: total };
      }
    }
    setPages(
      paginate(
        view.lines,
        paperMode === "long" ? Number.POSITIVE_INFINITY : paperHeight - view.settings.top - view.settings.bottom,
        measure,
      ),
    );
  }, [
    view.lines,
    beforeHeadings,
    entryIcons,
    view.settings,
    view.template,
    view.templateStyle,
    paperWidth,
    basePaperHeight,
    paperMode,
    fontVersion,
    view.freeform?.sourceDesign,
    headerContactHeight,
    contactId,
  ]);
  useEffect(() => {
    if (!reviewEdit || reviewEdit.documentId !== activeId || !reviewEdit.draft.trim() ||
        reviewEdit.draft === reviewEdit.original || mode === "free") {
      setTrialLayout(null);
      sampleRef.current?.replaceChildren();
      return;
    }
    const timer = window.setTimeout(() => {
      const node = measureHost();
      if (!node) return;
      const trial = paginate(
        view.lines.map(line => line.id === reviewEdit.id ? {...line,text:reviewEdit.draft} : line),
        paperMode === "long" ? Infinity : paperHeight - view.settings.top - view.settings.bottom,
        (line,text,continued) => measurements.current.measure(node,view.settings,view.template,
          line.id === contactId,line,text,continued,designFor(line),beforeHeadings.has(line.id),entryIcons.get(line.id)),
      );
      const height = (layout: Piece[][]) => Math.round(layout.flat().reduce((sum,piece) =>
        sum + (piece.line.id === reviewEdit.id ? piece.height : 0),0) * 25.4 / 96);
      const line = view.lines.find(l => l.id === reviewEdit.id);
      const host = measureRef.current;
      const preview = sampleRef.current;
      if (!line || !host || !preview) return;
      const display = (text: string) => {
        measureRow(node, view.settings, view.template, line.id === contactId, {...line,text}, text, false,
          designFor(line), beforeHeadings.has(line.id), entryIcons.get(line.id));
        return renderedRows(node.querySelector<HTMLElement>(".ink") || node);
      };
      const before = display(reviewEdit.original), after = display(reviewEdit.draft);
      const sheet = host.cloneNode(true) as HTMLElement;
      sheet.removeAttribute("aria-hidden");
      sheet.inert = true;
      sheet.style.zoom = "1";
      preview.replaceChildren(sheet);
      const rows = before && after ? before + " 行 → " + after + " 行 · " : "";
      setTrialLayout({
        draft: reviewEdit.draft, rows,
        height: "本段 " + height(pages) + " → " + height(trial) + " mm",
        pages: paperMode === "long" ? undefined : [pages.length, trial.length],
      });
    },180);
    return () => clearTimeout(timer);
  }, [reviewEdit,activeId,mode,view,pages,paperMode,paperHeight,contactId,beforeHeadings,entryIcons]);
  useLayoutEffect(() => {
    if (preview && previewReveal.current) {
      previewReveal.current = false;
      const ghost = workspace.current?.querySelector<HTMLElement>(
        '[data-preview="true"]',
      );
      if (ghost && workspace.current) {
        const host = workspace.current;
        host.scrollTop +=
          ghost.getBoundingClientRect().top -
          host.getBoundingClientRect().top -
          80;
      }
    }
    const caret = pendingCaret.current;
    if (!caret) return;
    pendingCaret.current = null;
    const parts = Array.from(
      document.querySelectorAll<HTMLElement>("[data-edit]"),
    ).filter((el) => el.dataset.edit === caret.id);
    let offset = caret.offset;
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i],
        length = part.textContent?.length || 0;
      if (offset <= length || i === parts.length - 1) {
        part.focus({ preventScroll: true });
        placeCursor(part, Math.min(offset, length));
        break;
      }
      offset -= length;
    }
  }, [pages]);
  useLayoutEffect(() => {
    const el = workspace.current;
    if (!el || mode === "free") return;
    const fit = () => {
      if (autoZoom && el.clientWidth > 0)
        setZoom(
          Math.max(
            0.2,
            Math.min(
              2,
              (el.clientWidth -
                parseFloat(getComputedStyle(el).paddingLeft) -
                parseFloat(getComputedStyle(el).paddingRight) -
                2) /
                paperWidth,
            ),
          ),
        );
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(el);
    return () => observer.disconnect();
  }, [autoZoom, leftWidth, mobile, paperWidth, mode]);
  // 格式栏换行时，左侧模式栏跟随它的实际高度。
  useLayoutEffect(() => {
    const bench = workspace.current?.closest<HTMLElement>(".workbench");
    const toolbar = bench?.querySelector<HTMLElement>(".preview-toolbar");
    const format = toolbar?.querySelector<HTMLElement>(".source-toolbar");
    const editor = bench?.querySelector<HTMLElement>(".editor-panel");
    if (!bench || !toolbar || !format || !editor) return;
    const tabs = editor.querySelector<HTMLElement>(".mode-tabs");
    if (!tabs) return;
    const switcher = bench?.closest(".studio")?.querySelector<HTMLElement>(".doc-switch");
    const header = switcher?.closest("header");
    const brand = header?.querySelector(".brand");
    const align = () => {
      if (switcher) {
        // The editor slides in from -9px. Measure the stationary workbench instead.
        const edge = bench.getBoundingClientRect().left + editor.getBoundingClientRect().width;
        const width = edge - switcher.getBoundingClientRect().left;
        switcher.style.setProperty("--aligned-width", width + "px");
      }
      format.toggleAttribute("data-stacked-tabs", getComputedStyle(tabs).display === "grid");
      const rect = format.getBoundingClientRect();
      editor.style.setProperty("--format-height", rect.height + "px");
    };
    const observer = new ResizeObserver(align);
    if (header) observer.observe(header);
    if (brand) observer.observe(brand);
    observer.observe(format);
    observer.observe(editor);
    align();
    return () => {
      observer.disconnect();
      switcher?.style.removeProperty("--aligned-width");
      format.removeAttribute("data-stacked-tabs");
    };
  }, [mode, editorOpen]);
  // Markdown 里把「跳到的那一行」画一条高亮带（不抢焦点，右边还能继续编辑）
  const showMdLineMark = (
    el: HTMLTextAreaElement,
    start: number,
    length: number,
    scrollTop = el.scrollTop,
  ) => {
    const mark = mdMarkRef.current;
    if (!mark) return;
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const style = window.getComputedStyle(el),
      borderTop = parseFloat(style.borderTopWidth) || 0,
      borderLeft = parseFloat(style.borderLeftWidth) || 0,
      padLeft = parseFloat(style.paddingLeft) || 0,
      padRight = parseFloat(style.paddingRight) || 0,
      lineHeight = parseFloat(style.lineHeight) || 20,
      top = mdCaretTop(el, start),
      // 下一行行首的位置就是本行底边（长行折行也能盖全）
      next = mdCaretTop(el, Math.min(el.value.length, start + length + 1));
    Object.assign(mark.style, {
      display: "block",
      left: rect.left + borderLeft + padLeft + "px",
      top: rect.top + borderTop + top - scrollTop + "px",
      width: Math.max(0, el.clientWidth - padLeft - padRight) + "px",
      height: (next > top ? next - top : lineHeight) + "px",
    });
    // 重新触发一次动画，连续点击也能看到亮
    mark.classList.remove("flash");
    void mark.offsetWidth;
    mark.classList.add("flash");
    window.clearTimeout(mdMarkTimer.current);
    mdMarkTimer.current = window.setTimeout(() => {
      if (mdMarkRef.current) mdMarkRef.current.style.display = "none";
    }, 1400);
  };
  const showPendingMdMark = (el: HTMLTextAreaElement) => {
    const pending = pendingMdMark.current;
    if (!pending) return;
    pendingMdMark.current = null;
    markScrolling.current = false;
    showMdLineMark(el, pending.start, pending.length, pending.target);
  };
  const locate = (id: string) => {
    setSelected(id);
    flashLine(id);
    if (mode === "simple") {
      const scroller = editorRef.current,
        row = scroller?.querySelector<HTMLElement>(`[data-field="${id}"]`);
      if (!scroller || !row) return;
      const box = scroller.getBoundingClientRect(),
        at = row.getBoundingClientRect();
      if (at.top >= box.top + 6 && at.bottom <= box.bottom - 6) return;
      scroller.scrollTo({
        top: Math.max(0, scroller.scrollTop + at.top - box.top - Math.max(6, (box.height - at.height)/2)),
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
      });
    } else {
      const lines = ref.current.lines,
        index = lines.findIndex((l) => l.id === id),
        el = mdRef.current;
      if (index < 0 || !el) return;
      const start = toMarkdown(lines.slice(0, index)).length + (index ? 1 : 0),
        length = toMarkdown([lines[index]]).length,
        reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches,
        top = mdCaretTop(el, start),
        target = Math.min(
          Math.max(0, el.scrollHeight - el.clientHeight),
          Math.max(0, top - Math.min(24, el.clientHeight / 4)),
        );
      mdSyncing.current = true;
      el.setSelectionRange(start, start + length);
      window.setTimeout(() => {
        mdSyncing.current = false;
      }, 150);
      // 平滑滚动，滚到位（滚动事件停下来）之后再亮，避免高亮带悬在半路
      pendingMdMark.current = { start, length, target };
      markScrolling.current = true;
      el.scrollTo({ top: target, behavior: reduced ? "auto" : "smooth" });
      if (mdMarkRef.current) mdMarkRef.current.style.display = "none";
      window.clearTimeout(mdShowTimer.current);
      // 本来就在目标位置、压根不会滚的情况，也要亮
      mdShowTimer.current = window.setTimeout(
        () => showPendingMdMark(el),
        reduced ? 0 : 170,
      );
    }
  };
  const flashLine = (id: string) => {
    if (flashTimer.current) window.clearTimeout(flashTimer.current);
    setFlash(id);
    flashTimer.current = window.setTimeout(() => setFlash(""), 1200);
  };
  const scrollPaperTo = (id: string, instant = false) => {
    const scroller = workspace.current,
      row = scroller?.querySelector<HTMLElement>(`[data-line="${id}"]`);
    if (!scroller || !row) return;
    const box = scroller.getBoundingClientRect(),
      at = row.getBoundingClientRect();
    // 已经在视野里就不动，避免编辑时来回抖
    if (at.top >= box.top + 8 && at.bottom <= box.bottom - 8) return;
    scroller.scrollTo({
      top: Math.max(
        0,
        scroller.scrollTop + at.top - box.top - (box.height - at.height) / 2,
      ),
      behavior: instant || matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
    });
  };
  // Opening the review sidebar can trigger a second layout after the initial jump.
  useLayoutEffect(() => {
    if (!autoZoom) return;
    const id = workspace.current?.querySelector<HTMLElement>("[data-review-current]")?.dataset.line;
    if (id) scrollPaperTo(id, true);
  }, [zoom, autoZoom]);
  const revealInPaper = (id: string, switchView = false) => {
    setSelected(id);
    setPicSelection("");
    flashLine(id);
    if (switchView && window.innerWidth <= 900 && mobile !== "preview") {
      setMobile("preview");
      window.setTimeout(() => scrollPaperTo(id), 90);
    } else scrollPaperTo(id);
  };
  // Markdown 模式下：光标在哪一行，右边纸张就滚到对应的那块
  const jumpFromCaret = () => {
    const el = mdRef.current;
    if (!el || mdSyncing.current) return;
    window.clearTimeout(mdShowTimer.current);
    pendingMdMark.current = null;
    markScrolling.current = false;
    if (mdMarkRef.current) mdMarkRef.current.style.display = "none";
    const lines = ref.current.lines;
    if (!lines.length) return;
    // 按每行在 Markdown 里占的字符数累加，兼容行内换行
    const caret = el.selectionStart ?? 0;
    let start = 0,
      at = 0;
    for (let i = 0; i < lines.length; i++) {
      at = i;
      const len = toMarkdown([lines[i]]).length;
      if (caret <= start + len) break;
      start += len + 1;
    }
    let index = at;
    while (index < lines.length && lines[index].kind === "blank") index++;
    if (index >= lines.length) {
      index = at;
      while (index > 0 && lines[index].kind === "blank") index--;
    }
    const id = lines[index]?.id;
    if (!id) return;
    setSelected(id);
    scrollPaperTo(id);
  };
  // 光标同步：左边编辑器里光标在哪，右边纸张同一个字上也标出来
  const hideCaretMark = () => {
    if (markWord.current) markWord.current.style.display = "none";
    if (markBar.current) markBar.current.style.display = "none";
  };
  const clearCaretMark = () => {
    caretMark.current = null;
    hideCaretMark();
  };
  const showCaretMark = (id: string, offset: number) => {
    const row = workspace.current?.querySelector<HTMLElement>(
        `[data-edit="${id}"]`,
      ),
      word = markWord.current,
      bar = markBar.current;
    caretMark.current = { id, offset };
    if (!row || !word || !bar) return hideCaretMark();
    const text = row.textContent || "";
    if (!text) return hideCaretMark();
    const at = Math.max(0, Math.min(offset, text.length));
    const boundary =
      /[\s\u3000，。、；：！？,.;:!?()（）【】\[\]{}<>|/·"'“”‘’]/;
    const isWord = (c: string) => c && !boundary.test(c);
    let from = at,
      to = at;
    while (from > 0 && isWord(text[from - 1])) from--;
    while (to < text.length && isWord(text[to])) to++;
    if (from === to) {
      from = Math.min(at, Math.max(0, text.length - 1));
      to = Math.min(text.length, from + 1);
    }
    const wordRect = textRangeOf(row, from, to)?.getBoundingClientRect(),
      caretRect = textRangeOf(row, at, at)?.getBoundingClientRect();
    if (!wordRect) return hideCaretMark();
    Object.assign(word.style, {
      display: "block",
      left: wordRect.left + "px",
      top: wordRect.top + "px",
      width: Math.max(2, wordRect.width) + "px",
      height: wordRect.height + "px",
    });
    Object.assign(bar.style, {
      display: "block",
      left:
        (caretRect && caretRect.height ? caretRect.left : wordRect.left) + "px",
      top:
        (caretRect && caretRect.height ? caretRect.top : wordRect.top) + "px",
      height:
        (caretRect && caretRect.height ? caretRect.height : wordRect.height) +
        "px",
    });
  };
  // Markdown 模式下把 textarea 光标换算成「第几行 + 第几个可见字符」
  const mdCaretSpot = () => {
    const el = mdRef.current,
      lines = ref.current.lines;
    if (!el || !lines.length || document.activeElement !== el) return null;
    const caret = el.selectionStart ?? 0;
    let start = 0,
      at = 0,
      within = 0;
    for (let i = 0; i < lines.length; i++) {
      at = i;
      const md = toMarkdown([lines[i]]);
      if (caret <= start + md.length) {
        within = Math.max(0, caret - start);
        break;
      }
      start += md.length + 1;
    }
    const visible = toMarkdown([lines[at]])
      .slice(0, within)
      .replace(/^(#{1,6}|[-*+]|\d+\.)\s+/, "")
      .replace(/\*\*|__|~~|`|<u>|<\/u>|\*|_/g, "").length;
    return { id: lines[at].id, offset: visible };
  };
  useEffect(() => {
    const sync = () => {
      if (mode === "simple") {
        const holder = (
          document.activeElement as HTMLElement | null
        )?.closest?.("[data-simple]") as HTMLElement | null;
        if (!holder?.dataset.simple) return clearCaretMark();
        showCaretMark(holder.dataset.simple, cursorOffset(holder) ?? 0);
        return;
      }
      const spot = mdCaretSpot();
      if (spot) showCaretMark(spot.id, spot.offset);
      else clearCaretMark();
    };
    document.addEventListener("selectionchange", sync);
    return () => {
      document.removeEventListener("selectionchange", sync);
      clearCaretMark();
    };
  }, [mode]);
  // 重新排版或缩放后，标记得重新按新位置算一遍
  useEffect(() => {
    const mark = caretMark.current;
    if (mark) showCaretMark(mark.id, mark.offset);
  }, [pages, zoom]);
  const addLine = (
    after: string,
    kind: Kind = "text",
    side: "simple" | "paper" = "paper",
    columns = 1,
  ) => {
    const lines = [...ref.current.lines],
      index = lines.findIndex((l) => l.id === after),
      line: Line = {
        id: uid(),
        kind,
        text: columns > 1 ? Array(columns).fill("").join(" | ") : "",
        ...(kind === "bullet" && lines[index]?.depth ? { depth: lines[index].depth } : {}),
        ...(kind === "ordered"
          ? { order: (lines[index]?.order || 0) + 1 }
          : {}),
      };
    lines.splice(index + 1, 0, line);
    historyUpdate({ ...ref.current, lines });
    setSelected(line.id);
    setTimeout(() => {
      document
        .querySelector<HTMLElement>(
          `[data-${side === "simple" ? "simple" : "edit"}="${line.id}"]`,
        )
        ?.focus();
    }, 50);
  };
  const removeLine = (id: string) => {
    historyUpdate({
      ...ref.current,
      lines: ref.current.lines.filter((l) => l.id !== id),
    });
    setArmed("");
  };
  const updatePiece = (piece: Piece, text: string) => {
    const line = ref.current.lines.find((l) => l.id === piece.line.id);
    if (line)
      updateLine(
        line.id,
        line.text.slice(0, piece.start) + text + line.text.slice(piece.end),
      );
  };
  const source = useMemo(() => toMarkdown(doc.lines), [doc.lines]),
    currentTemplate = templates.find((t) => t.id === doc.template)!;
  const selectedSection = modal === "type"
    ? doc.lines.find((line) => line.id === selected && line.kind === "section")
    : undefined;
  const resumeStyle = paperStyle(view.settings,headerContactHeight);
  const resizeSidebar = (e: ReactPointerEvent) => {
    const start = e.clientX,
      width = leftWidth;
    e.currentTarget.setPointerCapture(e.pointerId);
    const target = e.currentTarget;
    const move = (event: PointerEvent) =>
      setLeftWidth(
        Math.max(
          260,
          Math.min(window.innerWidth * 0.6, width + event.clientX - start),
        ),
      );
    const end = () => {
      target.removeEventListener("pointermove", move as EventListener);
      target.removeEventListener("pointerup", end);
    };
    target.addEventListener("pointermove", move as EventListener);
    target.addEventListener("pointerup", end, { once: true });
  };
  const dragPicture = (e: ReactPointerEvent, pic: Picture, resize = false) => {
    e.preventDefault();
    e.stopPropagation();
    setPicSelection(pic.id);
    const base = ref.current,
      startX = e.clientX,
      startY = e.clientY;
    setPast((p) => [...p, base].slice(-60));
    setFuture([]);
    const target = e.currentTarget;
    target.setPointerCapture(e.pointerId);
    const move = (event: PointerEvent) => {
      const paper = target.closest(".resume-paper") as HTMLElement | null;
      const scale = paper
        ? paper.getBoundingClientRect().width / paperWidth
        : zoom;
      const dx = (event.clientX - startX) / scale,
        dy = (event.clientY - startY) / scale;
      const patch = resize
        ? {
            w: Math.max(24, Math.min(300, paperWidth - pic.x, pic.w + dx)),
            h: Math.max(24, Math.min(300, paperHeight - pic.y, pic.h + dy)),
          }
        : {
            x: Math.max(0, Math.min(paperWidth - pic.w, pic.x + dx)),
            y: Math.max(0, Math.min(paperHeight - pic.h, pic.y + dy)),
          };
      const next = {
        ...ref.current,
        pictures: ref.current.pictures.map((p) =>
          p.id === pic.id ? { ...p, ...patch, anchor: undefined } : p,
        ),
      };
      ref.current = next;
      setDoc(next);
    };
    const end = () => {
      target.removeEventListener("pointermove", move as EventListener);
      target.removeEventListener("pointerup", end);
    };
    target.addEventListener("pointermove", move as EventListener);
    target.addEventListener("pointerup", end, { once: true });
  };
  const sectionStart = (id: string) => {
    const lines = ref.current.lines;
    let index = lines.findIndex((l) => l.id === id);
    for (let i = index; i >= 0; i--)
      if (lines[i].kind === "section") return lines[i].id;
    return id;
  };
  const inHoveredGroup = (id: string) => {
    if (!hoverGroup) return false;
    const start = doc.lines.findIndex((l) => l.id === hoverGroup),
      at = doc.lines.findIndex((l) => l.id === id);
    return start >= 0 && at >= start && at < groupEnd(doc.lines, start);
  };
  // 把 dragId 这块挪到 target 那一行前面（after=true 表示挪到它后面）
  const dropLineAt = (dragId: string, target: string, after: boolean) => {
    const lines = ref.current.lines,
      at = lines.findIndex((l) => l.id === target);
    if (at < 0) return;
    const boundary = resolveDropBoundary(
      lines,
      dragId,
      after ? groupEnd(lines, at) : at,
    );
    const next = moveGroupToBoundary(ref.current, dragId, boundary);
    if (next === ref.current) return;
    const moving = !matchMedia("(prefers-reduced-motion: reduce)").matches;
    const rows = moving ? Array.from(document.querySelectorAll<HTMLElement>(".simple-editor [data-field], .paper-workspace [data-line]"), el => ({
      el, top: el.getBoundingClientRect().top,
    })) : [];
    historyUpdate(next);
    setSelected(dragId);
    flashLine(dragId);
    requestAnimationFrame(() => {
      const changes = rows.filter(({el}) => el.isConnected).map(({el,top}) => ({
        el, delta:(top-el.getBoundingClientRect().top)/(el.hasAttribute("data-line") ? zoom : 1)
      }));
      for (const {el,delta} of changes) {
        if(Math.abs(delta)<1 || Math.abs(delta)>innerHeight)continue;
        el.animate([{translate:"0 "+delta+"px"},{translate:"0 0"}],{duration:220,easing:"cubic-bezier(.2,.75,.24,1)"});
      }
    });
  };
  // 普通行只允许落在自己板块内，拖动时的落点提示也只认这些行
  const blockAllow = (lineId: string) => {
    const lines = ref.current.lines,
      from = lines.findIndex((l) => l.id === lineId);
    if (from < 0 || lines[from].kind === "section") return undefined;
    const { start, end } = blockRange(lines, from),
      ids = new Set(lines.slice(start + 1, end).map((l) => l.id));
    return (id: string) => ids.has(id);
  };
  const backspaceLine = (id: string) => {
    const lines = [...ref.current.lines],
      i = lines.findIndex((l) => l.id === id);
    if (i < 0) return;
    if (i === 0) {
      if (lines[i].kind !== "text") {
        lines[i] = { ...lines[i], kind: "text" };
        historyUpdate({ ...ref.current, lines });
      }
      return;
    }
    let previousIndex = i - 1;
    while (previousIndex > 0 && lines[previousIndex].kind === "blank")
      previousIndex--;
    const previous = lines[previousIndex],
      offset = previous.text.replace(/[*_~`]/g, "").length;
    lines[previousIndex] = {
      ...previous,
      kind: previous.kind === "blank" ? "text" : previous.kind,
      text: previous.text + lines[i].text,
    };
    lines.splice(previousIndex + 1, i - previousIndex);
    pendingSimpleCaret.current = { id: previous.id, offset };
    historyUpdate({ ...ref.current, lines });
  };
  const simpleComposing = useRef(false);
  const syncSimple = () => {
    if (simpleComposing.current) return;
    const current = ref.current,
      values = new Map(
        [
          ...(editorRef.current?.querySelectorAll<HTMLElement>(
            "[data-simple]",
          ) || []),
        ].map((el) => [el.dataset.simple!, editableText(el)]),
      );
    let changed = false;
    const lines = current.lines.map((line) => {
      const value = values.get(line.id);
      if (value === undefined || value === line.text) return line;
      changed = true;
      return {
        ...line,
        kind: line.kind === "blank" ? ("text" as Kind) : line.kind,
        text: value,
      };
    });
    if (changed) historyUpdate({ ...current, lines }, "simple-input");
  };
  const simpleCaretRow = () => {
    const node = window.getSelection()?.anchorNode;
    const element = node instanceof Element ? node : node?.parentElement;
    return element?.closest<HTMLElement>("[data-simple]");
  };
  const splitSimple = (id: string) => {
    const row = editorRef.current?.querySelector<HTMLElement>(
        `[data-simple="${id}"]`,
      ),
      selection = window.getSelection();
    if (!row || !selection?.rangeCount) return;
    const current = ref.current,
      at = current.lines.findIndex((line) => line.id === id);
    if (at < 0) return;
    const range = selection.getRangeAt(0);
    const { prefix, suffix } = outsideSelection(range, row, row);
    const read = (part: DocumentFragment) => {
      const el = document.createElement("div");
      el.append(part);
      return editableText(el);
    };
    const line = current.lines[at],
      next: Line = {
        id: uid(),
        kind: ["bullet", "ordered"].includes(line.kind) ? line.kind : "text",
        text: read(suffix),
        ...(line.kind === "bullet" && line.depth ? { depth: line.depth } : {}),
        ...(line.kind === "ordered" ? { order: (line.order || 1) + 1 } : {}),
      };
    pendingSimpleCaret.current = { id: next.id, offset: 0 };
    historyUpdate({
      ...current,
      lines: [
        ...current.lines.slice(0, at),
        { ...line, text: read(prefix) },
        next,
        ...current.lines.slice(at + 1),
      ],
    });
  };
  const simpleKeys = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (
      e.defaultPrevented ||
      e.nativeEvent.isComposing ||
      (e.target as Element).closest("button")
    )
      return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "a") {
      e.preventDefault();
      const range = document.createRange();
      range.selectNodeContents(e.currentTarget);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
      return;
    }
    const row = simpleCaretRow();
    if (!row) return;
    const line = ref.current.lines.find(
      (line) => line.id === row.dataset.simple,
    );
    if (!line) return;
    if (e.key === "Tab" && line.kind === "bullet" && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      setBulletDepth(line.id, e.shiftKey);
      return;
    }
    const selection = window.getSelection(),
      range = selection?.rangeCount ? selection.getRangeAt(0) : null;
    if (e.key === "Enter") {
      // Let beforeinput handle ranges spanning rows without letting the browser remove React containers.
      if (
        range &&
        (!row.contains(range.startContainer) ||
          !row.contains(range.endContainer))
      )
        return;
      e.preventDefault();
      if (e.shiftKey) document.execCommand("insertLineBreak");
      else splitSimple(line.id);
    } else if (
      e.key === "Backspace" &&
      selection?.isCollapsed &&
      cursorOffset(row) === 0
    ) {
      e.preventDefault();
      backspaceLine(line.id);
    } else if (
      e.key === "Delete" &&
      selection?.isCollapsed &&
      cursorOffset(row) === (row.textContent?.length || 0)
    ) {
      e.preventDefault();
      const lines = [...ref.current.lines],
        at = lines.findIndex((l) => l.id === line.id);
      let next = at + 1;
      while (next < lines.length && lines[next].kind === "blank") next++;
      if (next < lines.length) {
        const offset = row.textContent?.length || 0;
        lines[at] = { ...lines[at], text: lines[at].text + lines[next].text };
        lines.splice(at + 1, next - at);
        pendingSimpleCaret.current = { id: line.id, offset };
        historyUpdate({ ...ref.current, lines });
      }
    } else if (e.key === "/" && !line.text) {
      e.preventDefault();
      openBlockMenu(line.id);
    }
  };
  const setBulletDepth = (id: string, outdent: boolean) => {
    const current = ref.current;
    const lines = current.lines.map((line) => line.id === id && line.kind === "bullet" ? { ...line, depth: outdent ? 0 : 1 } : line);
    historyUpdate({ ...current, lines });
  };
  const dragPanel = (e: ReactPointerEvent) => {
    if ((e.target as HTMLElement).closest("button")) return;
    e.preventDefault();
    const el = e.currentTarget as HTMLElement,
      startX = e.clientX,
      startY = e.clientY,
      base = panelPosition;
    el.setPointerCapture(e.pointerId);
    const move = (event: PointerEvent) =>
      setPanelPosition({
        x: Math.max(
          0,
          Math.min(window.innerWidth - 240, base.x + event.clientX - startX),
        ),
        y: Math.max(
          0,
          Math.min(window.innerHeight - 80, base.y + event.clientY - startY),
        ),
      });
    const end = () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", end);
      el.removeEventListener("pointercancel", end);
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", end);
    el.addEventListener("pointercancel", end);
  };
  const updateFreeform = (data: FreeDocument) => {
    if (activeIdRef.current !== activeId) return;
    const next = { ...ref.current, freeform: data };
    historyUpdate(next);
  };
  const restoreFreeLayout = () => {
    const current = ref.current,
      baseline = current.freeformBaseline;
    if (!baseline) return;
    const freeform = baseline.freeform
      ? structuredClone(baseline.freeform)
      : {
          ...current.freeform!,
          sourceDesign: {},
          pages: Array.from({ length: Math.max(1, pages.length) }, () => ({
            id: uid(),
            width: PAGE.width,
            height: PAGE.height,
            background: "#ffffff",
            canvas: { objects: [] },
          })),
        };
    historyUpdate({ ...current, ...structuredClone(baseline), freeform });
  };
  const enterFree = async (rebuild = false) => {
    if (freeEntering) return;
    (document.activeElement as HTMLElement)?.blur();
    cancelPreview();
    if (!ref.current.freeformBaseline) {
      const current = ref.current;
      const next = {
        ...current,
        freeformBaseline: {
          settings: structuredClone(current.settings),
          template: current.template,
          pictures: structuredClone(current.pictures),
          ...(current.freeform
            ? { freeform: structuredClone(current.freeform) }
            : {}),
        },
      };
      ref.current = next;
      setDoc(next);
    }
    if (ref.current.freeform?.base === "flow" && !rebuild) {
      setMode("free");
      return;
    }
    if (
      ref.current.freeform &&
      !rebuild &&
      !window.confirm(
        "将按当前简历启用无损编辑，旧自由稿会完整保留为备份。取消可继续编辑旧稿。是否继续？",
      )
    ) {
      setMode("free");
      return;
    }
    setFreeEntering(true);
    setMobile("preview");
    try {
      await new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      );
      const { captureFreeform, promoteAnchoredPictures } = await import(
        "./freeCapture"
      );
      const root = workspace.current;
      if (!root) throw new Error("请先返回简历预览，再进入自由模式。");
      const sourceDoc = ref.current,
        sourceId = activeIdRef.current;
      const captured = await captureFreeform(root, sourceDoc);
      const prepared = await promoteAnchoredPictures(root, sourceDoc, captured);
      if (activeIdRef.current !== sourceId || ref.current !== sourceDoc)
        throw new Error("简历内容已变化，请重新进入自由模式，最新编辑已保留。");
      const next = {
        ...ref.current,
        ...(ref.current.freeform && !ref.current.freeformArchive
          ? { freeformArchive: ref.current.freeform }
          : {}),
        freeform: prepared.freeform,
        pictures: prepared.pictures,
        ...(prepared.promoted &&
        sourceDoc.freeformBaseline &&
        !sourceDoc.freeformBaseline.freeform
          ? {
              freeformBaseline: {
                ...sourceDoc.freeformBaseline,
                freeform: structuredClone(prepared.freeform),
                pictures: structuredClone(prepared.pictures),
              },
            }
          : {}),
      };
      ref.current = next;
      setDoc(next);
      setMode("free");
    } catch (e) {
      setNotice(
        e instanceof Error ? e.message : "自由模式未能打开，原简历已保留。",
      );
    } finally {
      setFreeEntering(false);
    }
  };
  const cancelPreview = () => {
    if (agentPreviewApi.current) {
      agentPreviewApi.current.reject();
      return;
    }
    pinnedPreview.current = false;
    setPreview(null);
    previewReveal.current = false;
    const savedScroll = previewScroll.current;
    previewScroll.current = null;
    if (savedScroll !== null && workspace.current)
      workspace.current.scrollTop = savedScroll;
  };
  const leavePreview = () => {
    if (!pinnedPreview.current) cancelPreview();
  };
  const beginPreview = (
    key: string,
    next: Resume,
    label: string,
    ids?: string[],
  ) => {
    if (preview?.key === key || pinnedPreview.current) return;
    // 别的预览（模板/模块）接管画面时，让助手的接受/不接受按钮失效，避免误报“已放弃”
    agentPreviewApi.current = null;
    // 别的预览（模板/模块）接管画面时，让助手的接受/不接受按钮失效，避免误报“已放弃”
    agentPreviewApi.current = null;
    if (previewScroll.current === null)
      previewScroll.current = workspace.current?.scrollTop ?? 0;
    previewReveal.current = true;
    setPreview({
      key,
      doc: next,
      label,
      ids:
        ids ??
        next.lines
          .filter((l) => !doc.lines.some((old) => old.id === l.id))
          .map((l) => l.id),
    });
  };
  const previewModule = (name: string, body: string, label: string) => {
    const next = insertModule(ref.current, name, body);
    const addedAt = next.lines.findIndex(
      (l) => !ref.current.lines.some((old) => old.id === l.id),
    );
    const destination =
      [...next.lines.slice(0, addedAt + 1)]
        .reverse()
        .find((l) => l.kind === "section")?.text ?? name;
    beginPreview(
      name + label,
      next,
      `将在「${destination}」末尾加入「${label}」`,
    );
  };
  const confirmModule = (name: string, body: string, label: string) => {
    const next =
      preview?.key === name + label
        ? preview.doc
        : insertModule(ref.current, name, body);
    pinnedPreview.current = false;
    setPreview(null);
    previewScroll.current = null;
    previewReveal.current = false;
    historyUpdate(next);
    const added = next.lines.find(
      (l) => !doc.lines.some((old) => old.id === l.id),
    );
    if (added) {
      setSelected(added.id);
      setTimeout(() => locate(added.id), 50);
    }
  };
  const previewHeader = (align: "left" | "center") =>
    beginPreview(
      "header-" + align,
      { ...doc, settings: { ...doc.settings, headerAlign: align } },
      "预览表头" + (align === "left" ? "左对齐" : "居中"),
      doc.lines.filter((l) => headerIds.has(l.id)).map((l) => l.id),
    );
  const confirmHeader = (align: "left" | "center") => {
    pinnedPreview.current = false;
    setPreview(null);
    previewScroll.current = null;
    previewReveal.current = false;
    settings({ headerAlign: align });
  };
  const justFit = usePaperFeedback(workspace, activeId, view.template, pages, previewPageCount,
    paperMode === "a4" && mode !== "free" && mode !== "maker", view === doc && !preview);
  const spill = paperMode === "a4" && pages.length === 2 && previewPageCount === 2 &&
    pages[1].reduce((sum, piece) => sum + piece.height, 0) < basePaperHeight * 0.25
    ? pages[1][0] : undefined;
  const locateSpill = () => {
    if (!spill) return;
    locate(spill.line.id);
    workspace.current?.querySelectorAll(".page-frame")[1]?.scrollIntoView({
      block: "start",
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
    });
  };
  const confirmPreview = () => {
    if (!preview) return;
    if (agentPreviewApi.current) {
      agentPreviewApi.current.accept();
      return;
    }
    const next = preview.doc;
    previewScroll.current = null;
    previewReveal.current = false;
    setPreview(null);
    historyUpdate(next);
  };
  const openBlockMenu = (id: string) => {
    const el = editorRef.current?.querySelector<HTMLElement>(
        `[data-field="${id}"]`,
      ),
      rect = el?.getBoundingClientRect();
    setBlockMenu({
      id,
      x: rect?.left ?? 30,
      y: rect?.top ?? 120,
    });
  };
  const chooseBlock = (kind: Kind, columns = 1) => {
    if (!blockMenu) return;
    const line = doc.lines.find((l) => l.id === blockMenu.id);
    if (line && !line.text) {
      historyUpdate({
        ...doc,
        lines: doc.lines.map((l) =>
          l.id === line.id
            ? {
                ...l,
                kind,
                text: columns > 1 ? Array(columns).fill("").join(" | ") : "",
              }
            : l,
        ),
      });
      setTimeout(
        () =>
          document
            .querySelector<HTMLElement>(`[data-simple="${line.id}"]`)
            ?.focus(),
        30,
      );
    } else addLine(blockMenu.id, kind, "simple", columns);
    setBlockMenu(null);
  };
  const renderPaper = (
    page: number,
    scale = 1,
    options: { hideDecorations?: boolean; layers?: LayerSvg } = {},
  ) => {
    const pieces = pages[page] || [];
    const visiblePictures = doc.pictures.flatMap((p) => {
      if (p.inlineLogo) return [];
      if (p.anchor && entryIcons.get(p.anchor)?.id === p.id) return [];
      if (p.anchor && !p.entryIcon) {
        let top = view.settings.top;
        for (let pi = 0; pi < pages.length; pi++) {
          top = view.settings.top;
          for (const piece of pages[pi]) {
            if (piece.line.id === p.anchor && piece.start === 0) {
              const design = view.freeform?.sourceDesign?.[p.anchor];
              return pi === page
                ? [
                    {
                      ...p,
                      x: p.x + (design?.dx || 0),
                      y: top + p.y + (design?.dy || 0),
                    },
                  ]
                : [];
            }
            top += piece.height;
          }
        }
        return [];
      }
      return Math.min(p.page, pages.length - 1) === page ? [p] : [];
    });
    return (
      <article
        className={`resume-paper template-${view.template} ${view.templateStyle ? "has-template-art" : ""} ${view.templateStyle?.regions ? "has-region-template" : ""}`}
        data-layered-typography={view.settings.layeredTypography || undefined}
        data-page={page}
        style={{
          ...resumeStyle,
          ...templateArt.style,
          backgroundColor:
            view.freeform?.base === "flow"
              ? view.freeform.pages[page]?.background
              : undefined,
          width: paperWidth,
          height: paperHeight,
          padding: `${view.settings.top}px ${view.settings.right}px ${view.settings.bottom}px ${view.settings.left}px`,
          transform: scale === 1 ? undefined : `scale(${scale})`,
        }}
      >
        {view.templateStyle?.regions && (
          <TemplateDecorations
            template={view.templateStyle}
            zones={templateZones(pieces, view.settings, paperWidth, designFor)}
            art={templateArt}
          />
        )}
        {view.templateStyle && (
          <div
            className="template-page-decoration"
            aria-hidden="true"
            style={{ backgroundImage: templateArt.page }}
          />
        )}
        {view.freeform?.base === "flow" && !options.hideDecorations && (
          <FreeLayers
            page={view.freeform.pages[page]}
            plane="background"
            ready={options.layers}
          />
        )}
        {pieces.map((piece) => (
          <Editable
            key={piece.line.id + "-" + piece.start}
            piece={piece}
            beforeHeading={beforeHeadings.has(piece.line.id)}
            entryIcon={entryIcons.get(piece.line.id)}
            freeMode={mode === "free"}
            design={designFor(piece.line)}
            header={headerIds.has(piece.line.id)}
            template={view.template}
            contact={piece.line.id === contactId}
            settings={view.settings}
            ghost={preview?.ids.includes(piece.line.id)}
            flashing={flash === piece.line.id}
            allowDrop={blockAllow(piece.line.id)}
            selected={
              selected === piece.line.id ||
              hovered === piece.line.id ||
              inHoveredGroup(piece.line.id)
            }
            armed={armed === piece.line.id}
            onSelect={() => {
              if (armed !== piece.line.id) setArmed("");
              locate(piece.line.id);
              setPicSelection("");
            }}
            onChange={(text) => updatePiece(piece, text)}
            onIndent={(outdent) => setBulletDepth(piece.line.id, outdent)}
            onEnter={() =>
              addLine(
                piece.line.id,
                piece.line.kind === "bullet" ? "bullet" : "text",
              )
            }
            onRemove={() => removeLine(piece.line.id)}
            onDrop={(id) => {
              if (id) dropLineAt(id, piece.line.id, false);
              setArmed("");
            }}
            onMove={(target, after) => {
              dropLineAt(piece.line.id, target, after);
              setArmed("");
            }}
            onBlur={() => setArmed("")}
          />
        ))}
        {visiblePictures.map((p) => (
          <div
            key={p.id}
            data-picture-id={p.id}
            data-anchor={p.anchor}
            className={`floating-picture ${isCrest(p) ? "crest-sticker" : ""} ${picSelection === p.id ? "chosen" : ""}`}
            style={{
              left: p.x,
              top: p.y,
              width: p.w,
              height: p.h,
            }}
            onPointerDown={(e) => dragPicture(e, p)}
            tabIndex={0}
            role="img"
            aria-label={p.label + "，拖动调整位置"}
            onKeyDown={(e) => {
              if (e.key === "Delete") {
                historyUpdate({
                  ...doc,
                  pictures: doc.pictures.filter((x) => x.id !== p.id),
                });
              }
              if (
                ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(
                  e.key,
                )
              ) {
                e.preventDefault();
                historyUpdate(
                  {
                    ...doc,
                    pictures: doc.pictures.map((x) =>
                      x.id === p.id
                        ? {
                            ...x,
                            x: Math.max(
                              0,
                              Math.min(
                                paperWidth - x.w,
                                x.x +
                                  (e.key === "ArrowLeft"
                                    ? -2
                                    : e.key === "ArrowRight"
                                      ? 2
                                      : 0),
                              ),
                            ),
                            y: Math.max(
                              0,
                              Math.min(
                                paperHeight - x.h,
                                x.y +
                                  (e.key === "ArrowUp"
                                    ? -2
                                    : e.key === "ArrowDown"
                                      ? 2
                                      : 0),
                              ),
                            ),
                          }
                        : x,
                    ),
                  },
                  "picture",
                );
              }
            }}
          >
            <img src={p.src} alt={p.label} draggable={false} />
            {picSelection === p.id && (
              <>
                <button
                  className="picture-delete"
                  aria-label={"删除" + p.label}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() =>
                    historyUpdate({
                      ...doc,
                      pictures: doc.pictures.filter((x) => x.id !== p.id),
                    })
                  }
                >
                  <X size={16} />
                </button>
                <button
                  className="picture-resize"
                  aria-label={"调整" + p.label + "大小"}
                  onPointerDown={(e) => dragPicture(e, p, true)}
                />
              </>
            )}
          </div>
        ))}
        {view.freeform?.base === "flow" && !options.hideDecorations && (
          <FreeLayers
            page={view.freeform.pages[page]}
            plane="foreground"
            ready={options.layers}
          />
        )}
      </article>
    );
  };
  const openMaker = (template?: UserTemplate) => {
    freeApi.current?.flush();
    setEditingTemplate(template);
    setMakerSession((value) => value + 1);
    setPreview(null);
    setAgentOpen(false);
    setEditorOpen(true);
    setPropertiesOpen(true);
    setFileMenu(false);
    setMode("maker");
  };
  const changeMode = (next: "simple" | "md" | "free" | "maker") => {
    if (next === mode) return;
    freeApi.current?.flush();
    if (next === "maker") {
      openMaker();
      return;
    }
    setEditorOpen(true);
    if (next === "free") {
      if (mode === "maker" && !ref.current.freeform) {
        setMode("simple");
        requestAnimationFrame(() =>
          requestAnimationFrame(() => void enterFree()),
        );
      } else void enterFree();
    } else {
      setMode(next);
      saveResumePrefs(activeId,{mode:next});
    }
  };
  const renderModeTabs = () => (
    <SegmentedControl
      className="mode-tabs"
      label="编辑方式"
      value={mode}
      disabled={freeEntering}
      onChange={changeMode}
      options={[
        ["simple", "简单编辑"],
        ["md", "Markdown"],
        ["free", "自由模式"],
        ["maker", "模板制造"],
      ]}
    />
  );
  const renderAgentSide = () => (
    <aside
      className={`library-panel agent-side ${mode === "free" || mobile === "library" ? "mobile-active" : ""}`}
      aria-label="排版助手"
    >
      <AgentPanel
        key={activeId}
        docked
        doc={doc}
        docId={activeId}
        pageCount={pages.length}
        onApply={(next, base) => {
          if (activeIdRef.current !== activeId || ref.current !== base)
            return false;
          historyUpdate(next);
          return true;
        }}
        onPreview={(next) => {
          if (activeIdRef.current !== activeId) return;
          pinnedPreview.current = false;
          previewScroll.current = workspace.current?.scrollTop ?? 0;
          previewReveal.current = false;
          setPreview({
            key: "agent",
            doc: next,
            ids: [],
            label: "排版助手建议",
            kind: "agent",
          });
        }}
        onClearPreview={() => {
          agentPreviewApi.current = null;
          setPreview(null);
          previewScroll.current = null;
        }}
        registerPreviewApi={registerAgentPreview}
        onClose={() => {
          agentPreviewApi.current = null;
          setPreview(null);
          setAgentOpen(false);
        }}
      />
    </aside>
  );
  const session=reviewSessions.current.get(activeId);
  const stamp=useMemo(()=>reviewStamp(doc),[doc]);
  useLayoutEffect(() => {
    session?.progress.update(new Map(doc.lines.map(line => [line.id, line.text])));
  }, [session, doc.lines]);
  // Report tabs can outlive the render, document and assessment that opened them.
  const locateFromReport: import("./review").LocateReview = (id, note, target) => {
    if (activeIdRef.current !== activeId) return "document";
    const latest = reviewSessions.current.get(activeId);
    if (!latest?.notes?.includes(note)) return "expired";
    if (!ref.current.lines.some(line => line.id === id)) return "deleted";
    if (!marksRef.current || document.querySelector("dialog[open]")) return "busy";
    return marksRef.current(id, note, target);
  };
  function editFromReview(id:string,note:NonNullable<Session["notes"]>[number],original:string,afterApply:()=>void){
        if(activeIdRef.current!==activeId||document.querySelector('dialog[open]')||ref.current.lines.find(l=>l.id===id)?.text!==original)return false;
        const index = doc.lines.findIndex(l => l.id === id);
        const section = doc.lines.slice(0,index+1).reverse().find(l => l.kind === "entry" || l.kind === "section");
        setReviewEdit({ documentId:activeId,id,original,afterApply,
          context: [(section && plain(section.text).split(/[|｜]/)[0].trim()) || doc.name,
            original.match(/^\*\*([^*]{1,24})\*\*/)?.[1].replace(/[：:]$/, "")].filter(Boolean).join(" · "),
          title: note.title,
          draft: note.edit?.original === original && note.edit.draft ? note.edit.draft : original,
          message: [note.body, note.alternatives?.join(" 或 "), note.fill && "参考写法："+note.fill].filter(Boolean).join(" "),
        })
        window.focus()
        return true
  }
  const choosePDF=()=>{
    setFileMenu(false);
    setDocMenu(false);
    window.open("./eval/", "_blank", "noopener");
  };
  const startReview=async()=>{
    if(review){setMinimized(false);return}

              const root = workspace.current;
              const doc = ref.current;
              if (!root) return;
              setPreparingReview(true);
              let timer: ReturnType<typeof setTimeout> | undefined;
              try {
                // Layout may enqueue font requests on the first frame.
                await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
                await Promise.race([
                  document.fonts.ready,
                  new Promise<void>(resolve => { timer = setTimeout(resolve, 10000); }),
                ]);
                await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
                if (workspace.current !== root || doc !== ref.current) {
                  setNotice("简历内容已变化，请重新发起评测。");
                  return;
                }
                if (document.fonts.status !== "loaded" || !root.querySelector(".resume-paper")) {
                  setNotice("预览还没准备好，等页面加载完再试吧。");
                  return;
                }
                const data = collectReview(doc, root, {width:paperWidth,height:paperHeight});
                setReview({...data,documentId:activeId,source:doc});
              } finally {
                clearTimeout(timer);
                setPreparingReview(false);
              }
  };
  return (
    <div
      className={`studio ${mode === "free" || mode === "maker" ? "free-mode" : ""} ${dark ? "is-dark" : ""}`}
      style={{ "--editor-width": leftWidth + "px" } as CSSProperties}
      onClickCapture={playToolGesture}
      onPointerDownCapture={event => event.currentTarget.setAttribute("data-pointer", "")}
      onKeyDownCapture={event => {
        if (event.key === "Tab" || event.key.startsWith("Arrow")) {
          event.currentTarget.removeAttribute("data-pointer");
        }
      }}
      onBlurCapture={event => {
        if (!event.relatedTarget) event.currentTarget.removeAttribute("data-pointer");
      }}
    >
      <style>{mode === "maker" ? "" : customCss}</style>
      {(view.freeform?.base === "flow" || paperMode === "long") && mode !== "free" && (
        <style>{`@media print{@page{size:${(paperWidth * 25.4) / 96}mm ${(paperHeight * 25.4) / 96}mm;margin:0}html,body,#root,.studio,.workbench,.preview-panel,.paper-workspace,.page-frame{width:${(paperWidth * 25.4) / 96}mm!important}.page-frame{height:${(paperHeight * 25.4) / 96}mm!important}}`}</style>
      )}
      {starting && <StartResume initial={doc.template} close={()=>setStarting(false)}
        create={(template,name)=>{setStarting(false);createDoc("blank",template,name)}} />}
      {reviewEdit && reviewEdit.documentId === activeId && <RewriteDialog
        {...reviewEdit} stale={doc.lines.find(l=>l.id===reviewEdit.id)?.text!==reviewEdit.original}
        nearby={[-1,1].map(offset=>doc.lines[doc.lines.findIndex(l=>l.id===reviewEdit.id)+offset]?.text ?? "")}
        sampleRef={sampleRef} layout={trialLayout}
        onClose={() => setReviewEdit(null)}
        onChange={draft => setReviewEdit({...reviewEdit,draft})}
        onLocate={() => {setReviewEdit(null);locate(reviewEdit.id);revealInPaper(reviewEdit.id,true)}}
        onApply={() => {
          if (ref.current.lines.find(l => l.id === reviewEdit.id)?.text !== reviewEdit.original) {
            setReviewEdit(null);setNotice("原文已变化，请重新评测");return;
          }
          updateLine(reviewEdit.id,reviewEdit.draft, "");
          setReviewEdit(null);
          reviewEdit.afterApply();
        }}
      />}
      {review && review.documentId===activeId && <ReviewPanel input={review} onLocate={locateFromReport}
        previous={session} hidden={minimized} stale={review.source!==doc && reviewStamp(review.source)!==stamp} minimize={()=>setMinimized(true)} onStatus={setReviewStatus}
        close={()=>{setReview(null);setMinimized(false);setReviewStatus("")}}
        done={(result,completed)=>{
          const saved = {...result,stamp:reviewStamp(review.source)};
          reviewSessions.current.get(activeId)?.progress.retire();
          reviewSessions.current.set(activeId,saved);
          refreshReports(n => n + 1);
          const time = Date.now();
          const reportId = completed ? Array.from(crypto.getRandomValues(new Uint32Array(4))).join("-") : undefined;
          if (completed && !saveMedals(activeId,completed.medals,hasStarterText(review.source)))
            setNotice("评测完成了，但这次的勋章没能保存在浏览器里。");
          const scope = completed ? fingerprint(saved.last.key).catch(() => undefined) : undefined;
          void saveReport(activeId,saved,reportId).then(async()=>{
            const digest = await scope;
            if (completed && !writeScores(activeId,[...readScores(activeId),{time,score:completed.score,reportId,scope:digest}]) && activeIdRef.current===activeId)
              setNotice("报告已保存，但浏览器没能保存评分记录。");
          },()=>{
            if (completed) writeScores(activeId,[...readScores(activeId),{time,score:completed.score}]);
            if (activeIdRef.current===activeId) setNotice("报告只保留在当前页面，请在刷新前打开报告并下载 HTML。");
          });
        }}/>}
      {showHistory && <VersionHistory key={activeId} docId={activeId} current={()=>{freeApi.current?.flush();return ref.current}}
        close={()=>setShowHistory(false)}
        restore={value=>{setShowHistory(false);importDoc({...value,name:value.name.slice(0,32)+" · 恢复副本"})}}
        download={value=>saveFile(value.name+"-历史版本.json",JSON.stringify(value,null,2),"application/json")}/>}
      {cssOpen && (
        <CustomCss
          value={doc.settings.customCss}
          onApply={(css) => settings({ customCss: css })}
          onClose={() => setCssOpen(false)}
        />
      )}
      <header className="app-header">
        <a className="brand" aria-label="Omni-Resume 本地简历编辑器" href="./">
          <BrandPage/>
          <span>
            Omni-Resume<small>本地简历编辑器</small>
          </span>
        </a>
        <div className="doc-switch">
          <input
            className="document-name"
            aria-label="简历名称"
            disabled={mode === "maker"}
            value={doc.name}
            onChange={(e) =>
              historyUpdate({ ...doc, name: e.target.value }, "name")
            }
          />
          <button
            className="doc-toggle"
            aria-label="我的简历"
            disabled={mode === "maker"}
            title="切换 / 新建 / 删除简历"
            aria-expanded={docMenu}
            onClick={() => {
              setDocMenu((open) => !open);
              setConfirmDelete(false);
              setFileMenu(false);
            }}
          >
            <ChevronDown size={14} />
            <small>{docs.length}{copiedId===activeId && <Copy aria-hidden="true" className="copy-flash" size={15} onAnimationEnd={e=>{if(e.target===e.currentTarget)setCopiedId("")}}/>}</small>
          </button>
          {docMenu && (
            <div className="doc-menu">
              <DraftList docs={docs} activeId={activeId} open={openDoc}
                close={()=>{setDocMenu(false);setConfirmDelete(false);document.querySelector<HTMLButtonElement>(".doc-switch button[aria-expanded]")?.focus()}} />
              <button className="start-from-template" onClick={()=>{setDocMenu(false);setStarting(true)}}>
                <FilePlus2 size={15}/>从模板新建
              </button>
              <button className="start-from-template" onClick={choosePDF}><Upload size={15}/>评测 PDF</button>
              <button className="start-from-template" style={{gridColumn:"1 / -1"}} onClick={openLatestDemo}>
                <FileText size={15}/>打开脱敏示例
              </button>
              <div className="doc-actions">
                <button
                  onClick={() => createDoc("blank")}
                  title="新建一份空白简历"
                >
                  <FilePlus2 size={14} />
                  新建
                </button>
                <button onClick={() => createDoc("copy")} title="复制当前这份">
                  <Copy size={14} />
                  复制
                </button>
                <button
                  className={confirmDelete ? "danger confirm" : "danger"}
                  disabled={docs.length < 2}
                  onClick={removeDoc}
                  title={
                    docs.length < 2 ? "至少保留一份简历" : "删除当前这份简历"
                  }
                >
                  <Trash2 size={14} />
                  {confirmDelete ? "含历史，确定删除？" : "删除"}
                </button>
              </div>
            </div>
          )}
        </div>
        <span
          className={`save-state ${saved.includes("失败") ? "error" : ""}`}
          role="status"
        >
          {saved.includes("失败") || saved.includes("冲突") ? (
            <CircleAlert size={14} />
          ) : saved.includes("保存中") ? (
            <PencilLine size={14} className="save-writing"/>
          ) : (
            <CircleCheck size={14} className={saved.startsWith("已保存") ? "saved-check" : ""} />
          )}
          {saved.startsWith("已保存") && (activeEntry?.folder||linkedFile)?"已保存 · "+syncLabel:saved}
        </span>
        <div className="header-space" aria-hidden="true" />
        <div className="header-actions">
          <button
            className="icon-button theme-toggle"
            aria-label="夜间模式"
            aria-pressed={dark}
            title={dark ? "切换日间模式" : "切换夜间模式"}
            onClick={toggleAppearance}
          >
            <ThemeIcon/>
          </button>
          <a
            className="icon-button github-link"
            href="https://github.com/blackirlsama"
            target="_blank"
            rel="noopener noreferrer"
            title="GitHub 主页 · blackirlsama"
            aria-label="GitHub 主页"
          >
            <Github size={20} />
          </a>
          <div className="contact-wrap">
            <button
              className="icon-button"
              title="联系方式"
              aria-label="联系方式"
              aria-expanded={contactOpen}
              onClick={() => setContactOpen(!contactOpen)}
            >
              <MessageCircle size={19} />
            </button>
            {contactOpen && (
              <div className="contact-popover">
                <span>本版本维护者</span>
                <a href="https://github.com/blackirlsama" target="_blank" rel="noopener noreferrer">@blackirlsama</a>
              </div>
            )}
          </div>

          <button
            className="icon-button"
            title="使用帮助"
            aria-label="使用帮助"
            onClick={() => setModal("help")}
          >
            <HelpCircle size={18} />
          </button>
          <div className="file-wrap">
            <button
              disabled={mode === "maker"}
              aria-expanded={fileMenu}
              aria-controls={fileMenu ? "resume-file-actions" : undefined}
              onClick={() => setFileMenu(!fileMenu)}
            >
              文件
              <ChevronDown size={13} />
            </button>
            {fileMenu && (
              <div className="file-menu" id="resume-file-actions" role="group" aria-label="文件操作">
                {folderFiles?.length || resumeFilePicker.showOpenFilePicker ||
                resumeFilePicker.showSaveFilePicker || linkedFiles.current.has(activeId) ? (
                  <div className="menu-caption">协作文件</div>
                ) : null}
                {folderFiles?.map((name) => (
                  <button key={name} onClick={() => openFolderFile(name)}>
                    <FileText size={15} />
                    <span>从文件夹打开 {name}</span>
                  </button>
                ))}
                {resumeFilePicker.showOpenFilePicker && (
                  <button onClick={openLinkedFile}>
                    <Upload size={15} />
                    打开本地协作文件
                  </button>
                )}
                {(resumeFilePicker.showSaveFilePicker || linkedFiles.current.has(activeId)) && (
                  <>
                    <button disabled={conflict||diskChanged} onClick={() => saveLinkedFile()}>
                      <Download size={15} />
                      保存到协作文件
                    </button>
                    {resumeFilePicker.showSaveFilePicker && (
                      linkedFiles.current.has(activeId) || docs.some((entry) => entry.id === activeId && entry.folder)
                    ) && (
                      <button onClick={() => saveLinkedFile(true)}>
                        <FilePlus2 size={15} />
                        另存为协作文件
                      </button>
                    )}
                  </>
                )}
                <button onClick={()=>{freeApi.current?.flush();setFileMenu(false);setShowHistory(true)}}><History size={15}/>历史版本</button>
                <div className="menu-caption">导入与导出</div>
                <button onClick={choosePDF}><Upload size={15}/>评测 PDF</button>
                <button
                  onClick={() => {
                    freeApi.current?.flush();
                    saveFile(
                      doc.name + ".json",
                      JSON.stringify(ref.current, null, 2),
                      "application/json",
                    );
                    setFileMenu(false);
                  }}
                >
                  <Download size={15} />
                  下载可编辑备份
                </button>
                <button
                  onClick={() => {
                    saveFile(doc.name + "-板块稿.md", source, "text/markdown");
                    setFileMenu(false);
                  }}
                >
                  <Download size={15} />
                  导出板块稿 Markdown
                </button>
                <button
                  onClick={() => {
                    fileRef.current?.click();
                    setFileMenu(false);
                  }}
                >
                  <Upload size={15} />
                  导入备份 / Markdown
                </button>
                <div className="menu-caption">全部简历与本地数据</div>
                <button onClick={()=>{setFileMenu(false); void runBackup()}}>
                  <Download size={15}/>下载全量备份
                </button>
                <button onClick={()=>{setFileMenu(false);backupRef.current?.click()}}>
                  <Upload size={15}/>恢复全量备份
                </button>
              </div>
            )}
          </div>
          <ReviewCluster key={activeId} busy={preparingReview || (minimized && reviewStatus.startsWith("评测中"))}>
            <ScoreHistory covered={!!review} key={activeId} id={activeId} busy={minimized && reviewStatus.startsWith("评测中")}/>
            <MedalWall key={"medals-"+activeId} id={activeId} dark={dark} blocked={preparingReview || mode==="maker" || mode==="free" || !!preview} pending={!!review} start={startReview}/>
            <ReviewTrigger key={activeId} doc={doc} id={activeId} session={session}
            changed={!!session && session.stamp!==stamp} status={minimized ? reviewStatus : ""}
            blocked={preparingReview || mode==="maker" || mode==="free" || !!preview}
            quiet={!!review || !!exportIssues || !!reviewEdit || !!spill || (!!notice && !notice.startsWith("已")) || agentOpen}
            preparing={preparingReview} start={startReview}
            reopen={()=>{
              if(session && !openReview(session.report,locateFromReport,session.progress))
                setNotice("未能打开报告，请允许弹出窗口。");
            }}/>
          </ReviewCluster>

          <button
            className="primary"
            data-exporting={exportBusy}
            disabled={exportBusy || mode === "maker"}
            onClick={async () => {
              if (mode === "free") {
                await freeApi.current?.print();
                return;
              }
              if (exportLock.current) return;
              exportLock.current = true;
              beforeExport.current = mobile;
              setMobile("preview");
              setExportBusy(true);
              try {
                (document.activeElement as HTMLElement)?.blur();
                cancelPreview();
                await new Promise((resolve) =>
                  requestAnimationFrame(() => requestAnimationFrame(resolve)),
                );
                if (ref.current.freeform?.base === "flow") {
                  const { sceneSvg } = await import("./freeScene");
                  await Promise.all(
                    ref.current.freeform.pages.flatMap((p) => [
                      sceneSvg(p, "background"),
                      sceneSvg(p, "foreground"),
                    ]),
                  );
                }
                let timeout: ReturnType<typeof setTimeout> | undefined;
                const fontsReady = await Promise.race([
                  document.fonts.ready.then(() => true),
                  new Promise<boolean>((resolve) => {
                    timeout = setTimeout(() => resolve(false), 5000);
                  }),
                ]);
                clearTimeout(timeout);
                await new Promise((resolve) =>
                  requestAnimationFrame(() => requestAnimationFrame(resolve)),
                );
                const root = workspace.current;
                const issues = checkContent(
                  ref.current,
                  root?.querySelectorAll(".resume-paper").length ?? 1,
                  {width:paperWidth,height:paperHeight},
                );
                if (root) {
                  const sheets = Array.from(root.querySelectorAll(".resume-paper"));
                  for (const issue of issues) {
                    if (!issue.lineId || issue.page !== undefined) continue;
                    const page = sheets.findIndex(sheet =>
                      sheet.querySelector(`[data-line="${CSS.escape(issue.lineId!)}"]`));
                    if (page >= 0) issue.page = page;
                  }
                  issues.push(...checkRendered(root));
                }
                if (!fontsReady || document.fonts.status !== "loaded")
                  issues.push({
                    message:
                      "字体仍在加载，导出效果可能与最终排版不同。可稍后重试。",
                  });
                setExportIssues(issues);
              } catch {
                setMobile(beforeExport.current);
                setNotice("无法准备导出预览，请稍后重试或下载可编辑备份。");
              } finally {
                exportLock.current = false;
                setExportBusy(false);
              }
            }}
          >
            <Download size={16} className="pdf-download" />
            <span>{exportBusy ? "准备导出…" : <>导出 <span className="pdf-format">PDF</span></>}</span>
          </button>
        </div>
      </header>
      {conflict ? <div className="draft-alert" role="alert">
        其他标签页已更改这份简历。
        <button onClick={resolveDraft}>{activeEntry?.doc===doc?"载入新版":"另存本页副本"}</button>
        <button onClick={()=>{freeApi.current?.flush();saveFile(doc.name+".json",JSON.stringify(ref.current,null,2),"application/json")}}>下载本页备份</button>
      </div> : diskChanged && <div className="draft-alert" role="alert">
        磁盘文件已变化或暂时无法读取，已暂停写回。
        <button onClick={readDisk}>重新读取文件</button>
      </div>}
      {reminder.due && !conflict && !diskChanged && removedFrom !== doc &&
        !starting && !saved.includes("失败") && (!notice || /^已(加入|应用|载入|导入)/.test(notice)) && (
        <div className="notice backup-reminder" role="status">
          <span>简历保存在此浏览器，建议下载全量备份。</span>
          <button onClick={() => void runBackup()}>立即备份</button>
          <button onClick={reminder.later}>7 天后提醒</button>
        </div>
      )}
      {removedFrom === doc && (
        <div className="notice review-undo" role="status">
          已删除内容
          <button onClick={() => { undo(); setRemovedFrom(null); }}>撤销删除</button>
        </div>
      )}
      {notice && !/^已(加入|应用|载入|导入)/.test(notice) && (
        <div className="notice" role="status">
          {notice}
          <button aria-label="关闭提示" onClick={() => setNotice("")}>
            <X size={15} />
          </button>
        </div>
      )}
      <button
        className="edge-tab edge-left editor-drawer"
        aria-expanded={editorOpen}
        aria-label={editorOpen ? "收起编辑区" : "展开编辑区"}
        title={editorOpen ? "收起编辑区" : "展开编辑区"}
        onClick={() => {
          toggleEditor(!editorOpen);
          if (!editorOpen) setMobile("editor");
        }}
      >
        <DrawerIcon/>
      </button>
      {(mode === "maker" || mode === "free") && !propertiesOpen && !agentOpen && (
        <button
          className="edge-tab edge-right"
          aria-label="展开右侧面板"
          title="展开右侧面板"
          onClick={() => {
            setPropertiesOpen(true);
          }}
        >
          <PanelRight size={17} />
        </button>
      )}
      {mode === "maker" ? (
        <Suspense fallback={<FreeLoading />}>
          <TemplateMaker
            key={makerSession}
            settings={doc.settings}
            editing={editingTemplate}
            modeTabs={renderModeTabs()}
            apiRef={freeApi}
            onSaved={(items) => {
              setUserTemplates(items);
              setMode("simple");
              setLibraryOpen(true);
              setTab("templates");
              setMobile("library");
            }}
            onNotice={setNotice}
            zoom={zoom}
            fit={autoZoom}
            onFitZoom={setZoom}
            onFit={() => setAutoZoom(true)}
            onZoom={(value) => {
              setAutoZoom(false);
              setZoom(value);
            }}
            leftOpen={editorOpen}
            rightOpen={propertiesOpen}
            onCloseLeft={() => setEditorOpen(false)}
            onCloseRight={() => setPropertiesOpen(false)}
            onOpenLeft={() => setEditorOpen(true)}
            onOpenRight={() => setPropertiesOpen(true)}
            onResizeLeft={resizeSidebar}
            onNudgeLeft={(delta) =>
              setLeftWidth((width) =>
                Math.max(260, Math.min(window.innerWidth * 0.6, width + delta)),
              )
            }
          />
        </Suspense>
      ) : mode === "free" && doc.freeform ? (
        <Suspense fallback={<FreeLoading />}>
          <FreeStudio
            key={activeId}
            doc={doc}
            apiRef={freeApi}
            modeTabs={renderModeTabs()}
            onChange={updateFreeform}
            renderPaper={renderPaper}
            sourcePageCount={pages.length}
            onUndo={undo}
            onRedo={redo}
            canUndo={!!past.length}
            canRedo={!!future.length}
            onSourceText={(id, value) => updateLine(id, value)}
            onMode={(next) => {
              freeApi.current?.flush();
              setMode(next);
              setEditorOpen(true);
            }}
            leftOpen={editorOpen}
            rightOpen={propertiesOpen || agentOpen}
            onCloseLeft={() => setEditorOpen(false)}
            onCloseRight={() => {
              setPropertiesOpen(false);
              setAgentOpen(false);
            }}
            onOpenLeft={() => setEditorOpen(true)}
            onOpenRight={() => setPropertiesOpen(true)}
            rightPanel={agentOpen ? renderAgentSide() : undefined}
            onResizeLeft={resizeSidebar}
            onNudgeLeft={(delta) =>
              setLeftWidth((width) =>
                Math.max(260, Math.min(window.innerWidth * 0.6, width + delta)),
              )
            }
            previewZoom={zoom}
            fitPreview={autoZoom}
            onFitZoom={setZoom}
            onFitPreview={() => setAutoZoom(true)}
            onZoomChange={(value) => {
              setAutoZoom(false);
              setZoom(value);
            }}
            onRestore={restoreFreeLayout}
          />
        </Suspense>
      ) : (
        <div className="workbench">
          {editorOpen && (
            <>
              <aside
                className={`editor-panel ${mobile === "editor" ? "mobile-active" : ""}`}
              >
                <div className="editor-heading">
                  {renderModeTabs()}
                  <div className="history-buttons">
                    <button
                      title="收起编辑区"
                      aria-label="收起编辑区"
                      onClick={() => toggleEditor(false)}
                    >
                      <PanelLeft size={16} />
                    </button>
                  </div>
                </div>
                {mode === "md" ? (
                  <div className="markdown-pane">
                    <textarea
                      ref={mdRef}
                      className="markdown-editor"
                      spellCheck={false}
                      aria-label="Markdown 简历内容"
                      value={source}
                      onClick={jumpFromCaret}
                      onSelect={jumpFromCaret}
                      onScroll={() => {
                        if (markScrolling.current) {
                          const el = mdRef.current;
                          window.clearTimeout(mdShowTimer.current);
                          mdShowTimer.current = window.setTimeout(() => {
                            if (el) showPendingMdMark(el);
                          }, 130);
                          return;
                        }
                        if (mdMarkRef.current)
                          mdMarkRef.current.style.display = "none";
                      }}
                      onKeyUp={(e) => {
                        if (
                          [
                            "ArrowUp",
                            "ArrowDown",
                            "PageUp",
                            "PageDown",
                            "Home",
                            "End",
                          ].includes(e.key)
                        )
                          jumpFromCaret();
                      }}
                      onChange={(e) => {
                        try {
                          historyUpdate(
                            {
                              ...doc,
                              lines: parseMarkdown(e.target.value, doc.lines),
                            },
                            "markdown",
                          );
                        } catch (err) {
                          setNotice((err as Error).message);
                        }
                      }}
                    />
                    <MarkdownNumbers text={source} editor={mdRef} />
                  </div>
                ) : (
                  <div
                    ref={editorRef}
                    className="simple-editor"
                    contentEditable
                    suppressContentEditableWarning
                    role="textbox"
                    aria-label="简单编辑内容"
                    aria-multiline="true"
                    onInput={syncSimple}
                    onKeyDown={simpleKeys}
                    onCompositionStart={() => {
                      simpleComposing.current = true;
                    }}
                    onCompositionEnd={() => {
                      simpleComposing.current = false;
                      syncSimple();
                    }}
                    onMouseDown={(e) => {
                      if (e.target === e.currentTarget) {
                        e.preventDefault();
                        const row =
                          e.currentTarget.querySelector<HTMLElement>(
                            "[data-simple]:last-child",
                          ) ||
                          [
                            ...e.currentTarget.querySelectorAll<HTMLElement>(
                              "[data-simple]",
                            ),
                          ].at(-1);
                        if (row) {
                          row.focus();
                          placeCursor(row, row.textContent?.length || 0);
                        }
                      }
                    }}
                  >
                    {(doc.lines.some((l) => l.kind !== "blank")
                      ? doc.lines.filter((l) => l.kind !== "blank")
                      : [{ ...doc.lines[0], kind: "text" as Kind }]
                    ).map((line, index) => (
                      <div
                        key={line.id}
                        data-field={line.id}
                        data-depth={line.depth || 0}
                        className={`edit-field field-${line.kind} ${selected === line.id ? "active" : ""} ${hovered === line.id ? "hovered" : ""} ${flash === line.id ? "flash-line" : ""}`}
                        onMouseEnter={() => setHovered(line.id)}
                        onMouseLeave={() => setHovered("")}
                        onClick={(e) => {
                          if ((e.target as HTMLElement).closest("button"))
                            return;
                          setSelected(line.id);
                          scrollPaperTo(line.id);
                        }}
                        onPointerDown={(e) =>
                          holdDrag(
                            e,
                            line.id,
                            (target, after) =>
                              dropLineAt(line.id, target, after),
                            350,
                            blockAllow(line.id),
                          )
                        }
                      >
                        <div className="block-gutter" contentEditable={false}>
                          <div>
                            {line.kind === "entry" && <button className="entry-logo-trigger" disabled={!!preview} aria-label={`选择标题图标 ${index + 1}`} title="选择标题图标" onClick={() => iconTrigger.current?.(line.id)}><Shapes size={13} /></button>}
                            <button
                              aria-label={`添加内容 ${index + 1}`}
                              title="选择要添加的内容"
                              onClick={() => openBlockMenu(line.id)}
                            >
                              <Plus size={13} />
                            </button>
                          </div>
                        </div>
                        <SimpleInput
                          logo={entryIcons.get(line.id)?.inlineLogo ? entryIcons.get(line.id) : undefined}
                          line={line}
                          index={index}
                          onFocus={() => {
                            setSelected(line.id);
                            revealInPaper(line.id);
                          }}
                          onChange={(value) => updateLine(line.id, value)}
                          onEnter={() => splitSimple(line.id)}
                          onSlash={() => openBlockMenu(line.id)}
                          onBackspace={() => backspaceLine(line.id)}
                        />
                      </div>
                    ))}
                  </div>
                )}
                {mode === "md" ? (
                  <footer className="editor-footer">
                    <div className="md-status">
                      <span>{source.split("\n").length} 行 · {source.length} 字符</span>
                      <label title="滚动 Markdown 或预览时，让另一侧跟随当前段落">
                        <input type="checkbox" checked={syncMarkdown}
                          onChange={event => setSyncMarkdown(event.target.checked)} />
                        同步滚动
                      </label>
                    </div>
                  </footer>
                ) : isStarter(doc) && !activeEntry?.folder && !linkedFile ? (
                  <footer className="editor-footer">
                    <GettingStarted create={()=>setStarting(true)} />
                  </footer>
                ) : null}
              </aside>
              <div
                role="separator"
                aria-label="调整编辑区宽度"
                aria-orientation="vertical"
                aria-valuenow={Math.round(leftWidth)}
                tabIndex={0}
                className="panel-resizer"
                onPointerDown={resizeSidebar}
                onKeyDown={(e) => {
                  if (e.key === "ArrowLeft")
                    setLeftWidth((w) => Math.max(260, w - 20));
                  if (e.key === "ArrowRight")
                    setLeftWidth((w) =>
                      Math.min(window.innerWidth * 0.6, w + 20),
                    );
                }}
              >
                <GripVertical size={12} />
              </div>
            </>
          )}
          <main
            className={`preview-panel ${mobile === "preview" ? "mobile-active" : ""}`}
          >
            {freeEntering && <FreeLoading overlay />}
            <div className="preview-toolbar">
              <SourceToolbar
                paperMode={paperMode}
                onPaperModeChange={setPaperMode}
                value={doc.settings}
                defaultAccent={currentTemplate.color}
                canUndo={!!past.length}
                canRedo={!!future.length}
                onChange={settings}
                onUndo={undo}
                onRedo={redo}
                onPhoto={() => setUploadKind("证件照")}
                onCrest={() => setUploadKind("校徽")}
                onCss={() => setCssOpen(true)}
                onTypes={() => setModal("type")}
              />
              <PreviewZoom
                autoFit={autoZoom}
                value={zoom}
                onChange={(value) => {
                  setAutoZoom(false);
                  setZoom(value);
                }}
                onFit={() => setAutoZoom(true)}
              >
                {session && !preview && !exportIssues && !review && <ReviewMarks reassess={startReview} marksRef={marksRef} onEdit={editFromReview} key={activeId} doc={doc} session={session} workspace={workspace} pages={pages}
                  locate={id=>{setEditorOpen(true);setMobile("preview");requestAnimationFrame(()=>{locate(id);revealInPaper(id)})}}/>}
                <QuickActions trigger={iconTrigger} key={activeId + mode} doc={doc} selected={selected}
                  templatesOpen={libraryOpen} onToggleTemplates={() => setLibraryOpen(open => !open)}
                  disabled={!!preview || agentOpen} apply={historyUpdate} />

              </PreviewZoom>
            </div>
            {preview && (
              <div className="preview-banner" role="status">
                <span>
                  <b>{preview.kind === "agent" ? "排版预览" : "插入预览"}</b>{" "}
                  {preview.label}
                  {preview.kind === "agent"
                    ? "。这是助手改完的效果，确认后才写进简历。"
                    : "。单击固定预览，双击卡片直接加入。"}
                </span>
                <button onClick={confirmPreview}>
                  {preview.kind === "agent" ? "接受" : "确认应用"}
                </button>
                <button onClick={cancelPreview}>
                  {preview.kind === "agent" ? "不接受" : "取消"}
                </button>
              </div>
            )}
            <div className="review-stage">
            <div
              ref={workspace}
              onMouseMove={(e) => {
                const row = (e.target as HTMLElement).closest<HTMLElement>(
                  "[data-line]",
                );
                setHoverGroup(row ? sectionStart(row.dataset.line!) : "");
              }}
              onMouseLeave={() => setHoverGroup("")}
              onScroll={() => {
                if (!caretMark.current) return;
                hideCaretMark();
                window.clearTimeout(markTimer.current);
                markTimer.current = window.setTimeout(() => {
                  const mark = caretMark.current;
                  if (mark) showCaretMark(mark.id, mark.offset);
                }, 240);
              }}
              className="paper-workspace"
              onClick={(e) => {
                if (e.target === e.currentTarget) {
                  setArmed("");
                  setPicSelection("");
                }
              }}
            >
              {Array.from(
                {
                  length: previewPageCount,
                },
                (_, page) => (
                  <div
                    className="page-frame"
                    key={page}
                    style={{
                      width: paperWidth * zoom,
                      height: paperHeight * zoom,
                    }}
                  >
                    <span className="page-caption">
                      <FileText size={12} aria-hidden="true" />
                      {paperMode === "long" ? "无限长纸" : `第 ${page + 1} 页`}
                      {page===0 && justFit && <span className="page-success" role="status">✦ 刚好一页</span>}
                      {paperMode !== "long" && previewPageCount > 1 && ` · 共 ${previewPageCount} 页`}
                      {page===0 && spill && !preview && <span className="spill-tools">
                        <span>第二页只用了约 {Math.max(1,Math.round(pages[1].reduce((n,p)=>n+p.height,0)*100/basePaperHeight))}%</span>
                        <button onClick={locateSpill}>定位跨页内容</button>
                      </span>}
                    </span>
                    {renderPaper(page, zoom)}
                  </div>
                ),
              )}
            </div>
            </div>
          </main>
          {agentOpen
            ? renderAgentSide()
            : libraryOpen && (
                <aside
                  className={`library-panel ${mobile === "library" ? "mobile-active" : ""}`}
                  style={{ width: rightWidth, minWidth: rightWidth }}
                >
                  <div className="library-heading">
                    <div className="library-heading-row">
                      <h2>简历样式</h2>
                      <button
                        className="icon-button"
                        title="收起样式面板"
                        aria-label="收起样式面板"
                        onClick={() => { setLibraryOpen(false); setMobile("preview"); }}
                      >
                        <PanelRight size={16} />
                      </button>
                    </div>
                  </div>
                  <SegmentedControl
                    className="library-tabs"
                    label="模板与内容"
                    value={tab}
                    onChange={setTab}
                    options={[
                      ["templates", "整套模板"],
                      ["modules", "拼接内容"],
                    ]}
                  />
                  <div className="library-scroll">
                    {tab === "templates" ? (
                      <>
                        {userTemplates.map((template) => (
                          <UserTemplateCard
                            key={template.id}
                            template={template}
                            selected={doc.templateStyle?.id === template.id}
                            onUse={() =>
                              historyUpdate(
                                applyUserTemplate(ref.current, template),
                              )
                            }
                            onEdit={() => openMaker(template)}
                            onDelete={() => {
                              try {
                                setUserTemplates(
                                  removeUserTemplate(template.id),
                                );
                              } catch (error) {
                                setNotice((error as Error).message);
                              }
                            }}
                          />
                        ))}
                        {templates.map((t) => (
                          <button
                            onPointerEnter={(e) => {
                              if (e.pointerType === "mouse" && t.id !== "blank" &&
                                  (t.id !== doc.template || doc.templateStyle) &&
                                  window.matchMedia("(hover:hover) and (min-width: 1000px)").matches)
                                setHoveredStyle({ id: t.id, source: doc });
                            }}
                            onPointerLeave={() => setHoveredStyle(null)}
                            onWheel={() => setHoveredStyle(null)}
                            data-trial={tryingStyle?.template === t.id || undefined}
                            className={`template-card style-choice ${doc.template === t.id && !doc.templateStyle ? "active" : ""}`}
                            key={t.id}
                            aria-label={"使用" + t.name + "模板"}
                            aria-pressed={t.id === "blank" ? undefined : doc.template === t.id && !doc.templateStyle}
                            onClick={() =>
                              t.id === "blank"
                                ? createDoc("blank", "blank")
                                : historyUpdate(applyTemplate(doc, t.id))
                            }
                          >
                            <TemplatePreview template={t} />
                            <div className="style-copy">
                              <div className="template-name">{t.name}</div>
                              <p>{t.desc.split(" · ").map(part => <span key={part}>{part}</span>)}</p>
                              <div className="style-state">
                                {doc.template === t.id && !doc.templateStyle
                                  ? <><Check size={12} />当前使用</>
                                  : tryingStyle?.template === t.id ? "预览中 · 点击应用"
                                  : t.id === "blank" ? "＋ 新建" : null}
                              </div>
                            </div>
                          </button>
                        ))}
                        <button
                          className="custom-module"
                          onClick={() => {
                            if (doc.template === "blank") historyUpdate(initialResume("blank"));
                            else importDoc(initialResume(doc.template));
                          }}
                        >
                          {doc.template === "blank"
                            ? "清空当前白板"
                            : "打开示例副本"}
                        </button>
                      </>
                    ) : (
                      <>
                        <div className="current-style">
                          <span style={{ background: doc.settings.accent }} />
                          {doc.templateStyle?.name || currentTemplate.name}
                          <small>所有新增内容沿用这套风格</small>
                        </div>
                        <section className="module-group">
                          <button
                            className="custom-section"
                            onMouseEnter={() =>
                              previewModule(
                                "自定义板块",
                                "填写你的补充经历。",
                                "自定义内容",
                              )
                            }
                            onFocus={() =>
                              previewModule(
                                "自定义板块",
                                "填写你的补充经历。",
                                "自定义内容",
                              )
                            }
                            onMouseLeave={leavePreview}
                            onClick={() => {
                              pinnedPreview.current = false;
                              previewModule(
                                "自定义板块",
                                "填写你的补充经历。",
                                "自定义内容",
                              );
                              pinnedPreview.current = true;
                              if (window.innerWidth <= 900)
                                setMobile("preview");
                            }}
                            onDoubleClick={() =>
                              confirmModule(
                                "自定义板块",
                                "填写你的补充经历。",
                                "自定义内容",
                              )
                            }
                            title="单击固定预览 · 双击加入"
                          >
                            <Plus size={18} />
                            添加自定义板块
                          </button>
                          <h3>个人信息 · 表头形式</h3>
                          <button
                            onMouseEnter={() => previewHeader("center")}
                            onFocus={() => previewHeader("center")}
                            onMouseLeave={leavePreview}
                            onClick={() => {
                              pinnedPreview.current = false;
                              previewHeader("center");
                              pinnedPreview.current = true;
                            }}
                            onDoubleClick={() => confirmHeader("center")}
                          >
                            <span>
                              <strong>姓名与联系方式居中</strong>
                              <small>保留内容，调整表头排列</small>
                            </span>
                            <Check size={15} />
                          </button>
                          <button
                            onMouseEnter={() => previewHeader("left")}
                            onFocus={() => previewHeader("left")}
                            onMouseLeave={leavePreview}
                            onClick={() => {
                              pinnedPreview.current = false;
                              previewHeader("left");
                              pinnedPreview.current = true;
                            }}
                            onDoubleClick={() => confirmHeader("left")}
                          >
                            <span>
                              <strong>姓名与联系方式左对齐</strong>
                              <small>与当前标题风格保持一致</small>
                            </span>
                            <Check size={15} />
                          </button>
                        </section>
                        {modules.map((module) => (
                          <section className="module-group" key={module.name}>
                            <h3>{module.name}</h3>
                            {module.variants.map((v) => (
                              <button
                                key={v.name}
                                onMouseEnter={() =>
                                  previewModule(module.name, v.body, v.name)
                                }
                                onFocus={() =>
                                  previewModule(module.name, v.body, v.name)
                                }
                                onMouseLeave={leavePreview}
                                onClick={() => {
                                  pinnedPreview.current = false;
                                  previewModule(module.name, v.body, v.name);
                                  pinnedPreview.current = true;
                                  if (window.innerWidth <= 900)
                                    setMobile("preview");
                                }}
                                onDoubleClick={() =>
                                  confirmModule(module.name, v.body, v.name)
                                }
                                className={
                                  preview?.key === module.name + v.name
                                    ? "previewing"
                                    : ""
                                }
                                title="单击固定预览 · 双击加入"
                              >
                                <span>
                                  <strong>{v.name}</strong>
                                  <small>
                                    {v.description ||
                                      (module.name === "专业技能"
                                        ? "同一风格，不同表达方式"
                                        : `预览加入「${module.name}」末尾`)}
                                  </small>
                                  {v.description && (
                                    <small className="block-destination">
                                      悬停看效果 · 单击固定 · 双击加入
                                    </small>
                                  )}
                                </span>
                                <Plus size={16} />
                              </button>
                            ))}
                          </section>
                        ))}
                      </>
                    )}
                  </div>
                </aside>
              )}
        </div>
      )}
      {mode !== "free" && mode !== "maker" && (
        <nav className="mobile-nav">
          <button
            className={mobile === "editor" ? "active" : ""}
            onClick={() => {
              setEditorOpen(true);
              setMobile("editor");
            }}
          >
            <PanelLeft size={17} />
            编辑
          </button>
          <button
            className={mobile === "preview" ? "active" : ""}
            onClick={() => setMobile("preview")}
          >
            <FileText size={17} />
            简历
          </button>
          <button
            className={mobile === "library" ? "active" : ""}
            onClick={() => {
              if (!agentOpen) setLibraryOpen(true);
              setMobile("library");
            }}
          >
            <PanelRight size={17} />
            模板与内容
          </button>
        </nav>
      )}
      <div ref={markWord} className="caret-word" aria-hidden="true" />
      <div ref={markBar} className="caret-bar" aria-hidden="true" />
      <div ref={mdMarkRef} className="md-line-mark" aria-hidden="true" />
      {mode !== "maker" && (
        <SelectionTools
          lines={doc.lines}
          defaultColor={doc.settings.color}
          onRichChange={syncSimple}
          onSource={(value, start, end, focus = true) => {
            if (value === toMarkdown(ref.current.lines)) return;
            historyUpdate(
              {
                ...ref.current,
                lines: parseMarkdown(value, ref.current.lines),
              },
              "format",
            );
            requestAnimationFrame(() => {
              if (focus) mdRef.current?.focus();
              mdRef.current?.setSelectionRange(start, end);
            });
          }}
          onKind={(ids, kind) => {
            let order = 0;
            historyUpdate({
              ...ref.current,
              lines: ref.current.lines.map((l) =>
                ids.includes(l.id)
                  ? {
                      ...l,
                      kind,
                      ...(kind === "ordered" ? { order: ++order } : {}),
                    }
                  : l,
              ),
            });
          }}
          onColumns={(id, count) =>
            historyUpdate({
              ...ref.current,
              lines: ref.current.lines.map((l) =>
                l.id === id ? withColumns(l, count) : l,
              ),
            })
          }
        />
      )}
      {blockMenu && (
        <BlockMenu x={blockMenu.x} y={blockMenu.y} choose={chooseBlock}
          close={() => setBlockMenu(null)} />
      )}
      <div
        ref={measureRef}
        className={`measure-host template-${view.template} ${view.templateStyle ? "has-template-art" : ""} ${view.templateStyle?.regions ? "has-region-template" : ""}`}
        data-layered-typography={view.settings.layeredTypography || undefined}
        aria-hidden="true"
        style={{
          ...resumeStyle,
          width: paperWidth - view.settings.left - view.settings.right,
        }}
      />
      <input hidden ref={backupRef} type="file" accept=".json" aria-label="选择全量备份"
        onChange={async e=>{
          const file=e.target.files?.[0];
          e.target.value="";
          if (!file) return;
          try { await runBackup(JSON.parse(await file.text())); }
          catch { setNotice("无法读取全量备份，请检查文件。原简历已保留。"); }
        }}/>
      <input
        hidden
        ref={fileRef}
        type="file"
        accept=".json,.md,.txt"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          try {
            if (!file.name.endsWith(".json") && file.size > 22000000) throw new Error("文件过大。");
            const text = await file.text();
            if (file.name.endsWith(".json")) {
              // 备份文件当成一份新简历，不覆盖当前这份
              const parsed=JSON.parse(text);
              if (parsed?.format===backupFormat) await runBackup(parsed);
              else await importDoc(readResume(parsed));
            } else {
              historyUpdate({
                ...doc,
                lines: parseMarkdown(text, doc.lines),
              });
              setNotice("已导入正文，原来的内容可通过撤销恢复。");
            }
          } catch (error) {
            setNotice((error as Error).message);
          }
        }}
      />
      {exportIssues && (
        <ExportReview
          issues={exportIssues}
          onReview={!session && !review && reviewReady(doc) ? ()=>{setExportIssues(null);requestAnimationFrame(()=>void startReview())} : undefined}
          width={paperWidth}
          height={paperHeight}
          long={paperMode === "long"}
          count={previewPageCount}
          name={doc.name}
          renderPage={index=>renderPaper(index,1)}
          onClose={() => {
            setExportIssues(null);
            setMobile(beforeExport.current);
          }}
          onLocate={(issue) => {
            setExportIssues(null);
            setMobile("preview");
            if (issue.lineId) setSelected(issue.lineId);
            requestAnimationFrame(() => {
              const selector = issue.lineId
                ? `[data-line="${CSS.escape(issue.lineId)}"]`
                : `[data-page="${Math.min(issue.page ?? 0, previewPageCount - 1)}"]`;
              workspace.current
                ?.querySelector(selector)
                ?.scrollIntoView({ block: "center", behavior: "smooth" });
            });
          }}
          onContinue={() => {
            setExportIssues(null);
            requestAnimationFrame(() =>
              requestAnimationFrame(() => {
                window.print();
                if (!exportIssues.length && !wishedOnPrint.current) {
                  wishedOnPrint.current = true;
                  const wish = "祝你收到好消息。";
                  setNotice(old=>!old || old.startsWith("已") ? wish : old);
                  window.setTimeout(()=>setNotice(old=>old===wish ? "" : old),3200);
                }
              }),
            );
          }}
        />
      )}
      {uploadKind && (
        <ImageUploadDialog
          kind={uploadKind}
          current={doc.pictures.find((p) => !p.inlineLogo && p.label.includes(uploadKind))?.src}
          onClose={() => setUploadKind(null)}
          onConfirm={(src) => {
            const current = ref.current,
              picture = current.pictures.find((p) =>
                !p.inlineLogo && p.label.includes(uploadKind),
              );
            if (!picture && current.pictures.filter(p => !p.inlineLogo).length >= 10)
              throw new Error("一份简历最多放置 10 张图片。");
            historyUpdate({
              ...current,
              pictures: picture
                ? current.pictures.map((p) =>
                    p.id === picture.id ? { ...p, src } : p,
                  )
                : [
                    ...current.pictures,
                    {
                      id: uid(),
                      label: uploadKind,
                      src,
                      page: 0,
                      x:
                        uploadKind === "证件照"
                          ? Math.max(
                              0,
                              paperWidth - current.settings.right - 72,
                            )
                          : current.settings.left,
                      y: 20,
                      w: uploadKind === "证件照" ? 72 : 60,
                      h: uploadKind === "证件照" ? 96 : 60,
                    },
                  ],
            });
          }}
        />
      )}
      {modal && (
        <div
          className={`modal-backdrop ${modal === "type" ? "type-backdrop" : ""}`}
          onClick={() => setModal(null)}
        >
          <section
            className={`modal ${modal === "type" ? "type-panel" : ""}`}
            style={
              modal === "type"
                ? {
                    left: Math.min(
                      panelPosition.x,
                      Math.max(
                        0,
                        window.innerWidth -
                          Math.min(390, window.innerWidth - 24) -
                          16,
                      ),
                    ),
                    top: Math.min(
                      panelPosition.y,
                      Math.max(0, window.innerHeight - 100),
                    ),
                  }
                : undefined
            }
            role="dialog"
            aria-modal="true"
            aria-label={modal === "type" ? "间距与字号" : "使用帮助"}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="modal-heading"
              onPointerDown={modal === "type" ? dragPanel : undefined}
            >
              <div>
                <h2>{modal === "type" ? "间距与字号" : "这个网站怎么用"}</h2>
              </div>
              <button
                autoFocus
                aria-label="关闭窗口"
                onClick={() => setModal(null)}
              >
                <X size={20} />
              </button>
            </div>
            {modal === "type" ? (
              <>
                <div className="type-switch" role="group" aria-label="排版设置">
                  {(["段落样式", "页面与文字"] as const).map((name) => (
                    <button key={name} aria-pressed={typePage === name} onClick={() => setTypePage(name)}>
                      {name}
                    </button>
                  ))}
                </div>
                {typePage === "段落样式" ? (
                  <div className="type-grid">
                    <span>内容类型</span>
                    <span>上间距</span>
                    <span>下间距</span>
                    <span>字号</span>
                    {(
                      Object.keys(
                        doc.settings.types,
                      ) as (keyof Settings["types"])[]
                    ).map((k) => (
                      <div className="type-row" key={k}>
                        <strong>{kindLabels[k]}</strong>
                        {(["before", "after", "size"] as const).map((field) => (
                          <NumericInput
                            key={field}
                            label={`${kindLabels[k]}${field === "before" ? "上间距" : field === "after" ? "下间距" : "字号"}`}
                            value={doc.settings.types[k][field]}
                            min={field === "size" ? 1 : 0}
                            max={field === "size" ? 300 : 40}
                            step={field === "size" ? 0.5 : 1}
                            onChange={(n) =>
                              settings({
                                types: {
                                  ...doc.settings.types,
                                  [k]: { ...doc.settings.types[k], [field]: n },
                                },
                              })
                            }
                          />
                        ))}
                      </div>
                    ))}
                  </div>
                ) : (
                <div className="type-options">
                  <h3 className="settings-caption">字体与样式</h3>
                  <div className="page-settings">
                    <label className="number-label">
                      <span>字体</span>{" "}
                      <select
                        aria-label="简历字体"
                        value={doc.settings.font}
                        onChange={(e) =>
                          settings({ font: e.target.value as Settings["font"] })
                        }
                      >
                        <option value="sans">Noto 黑体</option>
                        <option value="serif">Noto 宋体</option>
                        <option value="nunito">Nunito</option>
                      </select></label>
                    <label className="number-label">
                      <span>文字层次</span>
                      <select
                        value={doc.settings.layeredTypography ? "layered" : "plain"}
                        onChange={(e) => settings({ layeredTypography: e.target.value === "layered" })}
                      >
                        <option value="plain">普通</option>
                        <option value="layered">分层强调</option>
                      </select>
                    </label>
                    <label className="number-label">
                      <span>条目标题样式</span>
                      <select
                        value={doc.settings.entryBarRadius === undefined ? "plain" : "bar"}
                        onChange={(e) =>
                          settings({ entryBarRadius: e.target.value === "bar" ? 5 : undefined })
                        }
                      >
                        <option value="plain">普通</option>
                        <option value="bar">浅灰标题栏</option>
                      </select>
                    </label>
                    {doc.settings.entryBarRadius !== undefined && (
                      <NumberField
                        label="标题栏圆角"
                        value={doc.settings.entryBarRadius}
                        min={0}
                        max={16}
                        onChange={(n) => settings({ entryBarRadius: n })}
                      />
                    )}
                    {doc.settings.entryBarRadius !== undefined && doc.pictures.some(isCrest) && (
                      <label className="number-label">
                        <span>校徽位置</span>
                        <select
                          value={doc.pictures.find((p) => isCrest(p) && p.entryIcon)?.anchor ?? ""}
                          onChange={(e) => {
                            const anchor = e.target.value || undefined;
                            const current = ref.current;
                            const crest = current.pictures.find(isCrest);
                            if (!crest) return;
                            historyUpdate({
                              ...current,
                              pictures: current.pictures.map((p) =>
                                p.id === crest.id ? { ...p, anchor, entryIcon: Boolean(anchor) } : p,
                              ),
                            });
                          }}
                        >
                          <option value="">浮动摆放</option>
                          {doc.lines.filter((line) => line.kind === "entry").map((line) => (
                            <option key={line.id} value={line.id}>
                              {line.text.split(" | ")[0].replace(/<[^>]*>|:[a-z]+:|\*\*/g, "").trim()}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                  </div>
                  <h3 className="settings-caption">行距与字距</h3>
                  <div className="page-settings">
                    <NumberField
                      label="行距倍数"
                      value={doc.settings.lineHeight}
                      min={1.1}
                      max={2.2}
                      step={0.05}
                      onChange={(n) => settings({ lineHeight: n })}
                    />
                    <NumberField
                      label="正文行距"
                      value={doc.settings.bodyLineHeight ?? doc.settings.lineHeight}
                      min={1.1}
                      max={2.2}
                      step={0.05}
                      onChange={(n) => settings({ bodyLineHeight: n === doc.settings.lineHeight ? undefined : n })}
                    />
                    <NumberField
                      label="标题字距"
                      value={doc.settings.titleLetterSpacing ?? 0}
                      min={-0.5}
                      max={1}
                      step={0.05}
                      onChange={(n) => settings({ titleLetterSpacing: n })}
                    />
                    <NumberField
                      label="正文字距"
                      value={doc.settings.bodyLetterSpacing}
                      min={-0.5}
                      max={1}
                      step={0.02}
                      onChange={(n) => settings({ bodyLetterSpacing: n })}
                    />
                    <NumberField
                      label="列表与下个标题间距"
                      value={doc.settings.bulletBeforeHeadingGap ?? 0}
                      min={0}
                      max={16}
                      onChange={(n) => settings({ bulletBeforeHeadingGap: n })}
                    />
                    {selectedSection && (
                      <NumberField
                        label="当前板块上方间距"
                        value={selectedSection.before ?? doc.settings.types.section.before}
                        max={40}
                        onChange={(n) => {
                          const current = ref.current;
                          historyUpdate({
                            ...current,
                            lines: current.lines.map((line) =>
                              line.id === selectedSection.id
                                ? { ...line, before: n === current.settings.types.section.before ? undefined : n }
                                : line,
                            ),
                          });
                        }}
                      />
                    )}
                  </div>
                  <h3 className="settings-caption">页边距</h3>
                  <div className="page-settings">
                    {(["top", "bottom", "left", "right"] as const).map(
                      (key, i) => (
                        <NumberField
                          key={key}
                          label={
                            ["上页边距", "下页边距", "左页边距", "右页边距"][i]
                          }
                          value={doc.settings[key]}
                          min={12}
                          onChange={(n) => settings({ [key]: n })}
                        />
                      ),
                    )}
                  </div>
                </div>
                )}
                <button className="primary" onClick={() => setModal(null)}>
                  完成调整
                </button>
              </>
            ) : (
              <div className="help-body">
                <p>
                  <b>1. 编辑与预览：</b>左边写内容，右边看效果。点击预览工具栏的「模板」可切换整套模板或拼接内容，再点一次收起。手机端请使用底部的「模板与内容」。
                </p>
                <p>
                  <b>2. 多份简历：</b>顶栏简历名称右边的 <b>▾</b>{" "}
                  打开「我的简历」：新建空白、
                  复制当前这份、删除当前这份（会问一次，且至少保留一份）。
                  每份简历的撤销记录和 AI
                  对话各自独立；以前只存过一份的草稿会自动收进列表。
                </p>
                <p>
                  <b>3. 写内容（左栏）：</b>
                  默认「直接编辑」，点任意一行就能改；选中文字会浮出格式工具（加粗、斜体、
                  下划线、标签、链接）。<code>Enter</code> 新增下一段，
                  <code>
                    Shift+Enter
                  </code> 行内换行。鼠标移到某行，左边会出现 <b>+</b>，
                  从模块库插入板块或条目；在文字上长按约 0.4 秒可以拖动排序
                  （拖板块标题会带着整段内容走）。 需要大段替换时，切到 Markdown
                  看/改整篇源码。
                </p>
                <p>
                  <b>4. 点哪跳哪：</b>
                  在左栏点某一行，中间纸张会滚到对应位置并闪一下；反过来点纸上某一行，
                  左边也会跳到那一行并高亮。Markdown 模式下同样有效。
                </p>
                <p>
                  <b>5. 调样式（右栏）：</b>
                  六套模板（花绿青经典、黑线、标签式、学术、青岚、红序）点一下即换，内容不受影响。
                  「拼接内容」把选好的板块或经历模板插到当前行后面。
                  「间距与字号」能按内容类型分别调上下间距和字号，也能改行距和四边页边距；
                  底部还可以写自定义 CSS。
                </p>
                <p>
                  <b>6. 预览区（中间）：</b>
                  纸张就是
                  A4（794×1123px），缩放只改显示大小、不改变排版，所以预览和导出
                  PDF 一致。 内容变多会自动续页，单条太长会切到下一页继续。
                  工具栏的图片按钮可以上传照片或校徽，拖到合适位置，右下角拉大小。
                </p>
                <p>
                  <b>7. 撤销与保存：</b>
                  顶栏 <b>↶ ↷</b> 或 <code>Ctrl+Z</code> /{" "}
                  <code>Ctrl+Shift+Z</code>， 最多 60
                  步，连续打字会合并成一步。改动会自动存到本机浏览器，
                  顶栏右侧显示「已保存 · 当前浏览器」。
                </p>
                <p>
                  <b>8. AI 排版（对话）：</b>
                  点顶栏「AI
                  排版」打开助手。首次使用先填三项参数，点「测试连接」、
                  勾选授权说明，再「保存并启用」：
                </p>
                <ul className="help-list">
                  <li>
                    <b>接口地址</b>：填到 <code>/v1</code> 为止，例如
                    <code>https://api.openai.com/v1</code>；兼容 OpenAI
                    接口的服务都能用（DeepSeek、通义、Kimi、硅基流动、自建中转等）。
                  </li>
                  <li>
                    <b>模型名</b>：填服务商文档里的完整名字，例如
                    <code>gpt-4o-mini</code>、<code>deepseek-chat</code>。
                  </li>
                  <li>
                    <b>API Key</b>：仅保留到刷新或关闭本页。
                  </li>
                </ul>
                <p>
                  填好后在「对话」里说人话即可，例如「排宽松点」「换成学术风」
                  「把教育背景放最前面」「把第三条写短些」。
                  它会先列出将要改动的项目，右侧纸张先显示效果，你点「接受」才写进简历。
                  对话会记住上下文，关掉面板、刷新页面都还在；右上角 🧹 可清空。
                </p>
                <p>
                  <b>9. 一键排版：</b>
                  助手顶部切到「一键排版」，把整段简历粘进大输入框，点「开始排版」。
                  它会识别姓名、联系方式、【板块】、经历行和要点，按当前模板排好，
                  过程中显示「正在排版… N%」。排完直接写进简历，结果旁边有
                  <b>撤销排版</b> 可以回退。配置了接口时会自动再做一次 AI 复核
                  （能改结构甚至整篇重排，默认不改文字）；没配接口就只用本地规则。
                </p>
                <p>
                  <b>10. 导出与备份：</b>
                  「导出 PDF」打开打印窗口，选“另存为 PDF”，A4、100%
                  缩放、关闭页眉页脚、 勾选背景图形。「文件」菜单可下载 JSON
                  备份、导出 Markdown、导入备份或 Markdown； 导入 JSON
                  会新增一份简历，不会覆盖当前这份。换设备时选择「下载全量备份」，再用「恢复全量备份」添加副本。
                </p>
                <p className="muted">
                  <b>数据存在哪：</b>
                  全部保存在这台电脑的浏览器本地，没有账号、不上传。清除浏览器数据、
                  换浏览器或换设备都可能看不到。全量备份包含照片、历史版本和助手对话，文件未加密，请妥善保管。
                </p>
                <p className="muted">
                  <b>联网范围：</b>
                  只有「AI
                  排版」会联网——点发送时把排版参数、板块标题和简历正文发到你填的接口。
                  编辑、排版、导出等其余功能都在本机运行。
                </p>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
