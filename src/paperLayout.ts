import type { Line, Picture, Settings, Template } from "./flow";
import type { SourceDesign } from "./freeform";
import { applySourceContentStyle } from "./freeform";
import type { CSSProperties } from "react";
import { rowStyle, lineHtml, fonts } from "./render";
import { boundedCache } from "./boundedCache";

// A single host owns this cache; callers provide all appearance dependencies.
export function rowMeasurements() {
  const cache = boundedCache<number>(2048);
  let context: readonly unknown[] = [];
  return {
    prepare(next: readonly unknown[]) {
      if (
        context.length !== next.length ||
        next.some((value, i) => value !== context[i])
      ) {
        cache.clear();
        context = next;
      }
    },
    measure(...args: Parameters<typeof measureRow>) {
      const [, , , contact, line, text, continued, design, beforeHeading, entryIcon] = args;
      const key = JSON.stringify([
        line.id,
        line.kind,
        line.order,
        line.depth,
        line.before,
        text,
        contact,
        continued,
        design,
        beforeHeading,
        entryIcon?.id,
      ]);
      const hit = cache.get(key);
      if (hit !== undefined) return hit;
      const height = measureRow(...args);
      cache.set(key, height);
      return height;
    },
  };
}

export function measureRow(
  node: HTMLDivElement,
  settings: Settings,
  template: Template,
  contact: boolean,
  line: Line,
  text: string,
  continued: boolean,
  design?: SourceDesign,
  beforeHeading = false,
  entryIcon?: Picture,
) {
  node.style.cssText = "";
  const entryBar = line.kind === "entry" && settings.entryBarRadius !== undefined;
  node.className = `flow-row row-${line.kind} ${contact ? "row-contact" : ""} ${continued ? "continued" : ""} ${entryBar ? "row-entry-bar" : ""}`;
  node.dataset.order = String(line.order || 1);
  node.dataset.depth = String(line.depth || 0);
  const style = rowStyle(line, settings, continued, beforeHeading, contact);
  Object.assign(node.style, {
    fontSize: style.fontSize + "px",
    paddingTop: style.paddingTop + "px",
    paddingBottom: style.paddingBottom + "px",
    lineHeight: String(style.lineHeight),
    letterSpacing: style.letterSpacing === undefined ? "" : style.letterSpacing + "px",
    borderRadius: style.borderRadius === undefined ? "" : style.borderRadius + "px",
  });
  applySourceContentStyle(node, design);
  if (design?.width) node.style.width = design.width + "px";
  node.innerHTML = lineHtml(line, text, template, continued ? undefined : entryIcon, settings.customCss);
  node
    .querySelectorAll<HTMLElement>("code")
    .forEach((code, i) => applySourceContentStyle(code, design?.tags?.[i]));
  // Match per-row CSS only while measuring. Editor queries must skip this host.
  node.dataset.edit = line.id;
  try {
    return Math.ceil(node.getBoundingClientRect().height * 100) / 100;
  } finally {
    delete node.dataset.edit;
  }
}

export function paperStyle(settings:Settings,headerContactHeight=0){
  return {
    "--accent": settings.accent,
    "--ink": settings.color,
    "--header-contact-height": headerContactHeight + "px",
    "--body-align": settings.justify ? "justify" : "start",
    "--header-align":
      settings.headerAlign === "template"
        ? "center"
        : settings.headerAlign,
    fontFamily: fonts[settings.font],
    color: settings.color,
  } as CSSProperties;
}
