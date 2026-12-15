import type {MouseEvent} from "react";

const ink = {viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:2,
  strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":true} as const;

export function BrandPage() {
  return <svg {...ink} className="brand-mark" width="24" height="24" strokeWidth="1.75">
    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/>
    <path d="M8 8h2m-2 5h8m-8 4h8"/>
    <path className="page-fold" d="M14 2v5a1 1 0 0 0 1 1h5Z" fill="var(--omni-ink)"/>
  </svg>;
}

export function ThemeIcon() {
  return <svg {...ink} width="20" height="20" className="day-night">
    <g><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4 19 5"/></g>
    <path d="M20.8 13.4A9 9 0 0 1 10.6 3.2 9 9 0 1 0 20.8 13.4Z"/>
  </svg>;
}

export function DrawerIcon() {
  return <svg {...ink} width="17" height="17" className="drawer-glyph">
    <rect x="3" y="3" width="18" height="18" rx="2"/><path d="M10 3v18"/>
  </svg>;
}

export function ReviewIcon() {
  return <svg {...ink} width="17" height="17" className="review-glass">
    <path d="M10 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9M7 8h6M7 12h3"/>
    <g><circle cx="16" cy="16" r="4.5"/><path d="m19.5 19.5 3 3"/></g>
    <path className="glass-star" d="M19 0Q19.7 4.3 24 5Q19.7 5.7 19 10Q18.3 5.7 14 5Q18.3 4.3 19 0Z" fill="#edb53e" stroke="none"/>
  </svg>;
}

export function CommentIcon({done}:{done:boolean}) {
  return <svg {...ink} width="15" height="15" className="comment-glyph" data-done={done}>
    <path d="M3 21V5q0-2 2-2h14q2 0 2 2v11q0 2-2 2H7Z"/>
    <path d="M7 8h10M7 13h6"/><path d="m7.5 10.5 3 3 6-6"/>
  </svg>;
}

export function SymbolTiles() {
  return <svg {...ink} width="16" height="16" className="symbol-tiles">
    <circle cx="6.5" cy="6.5" r="3.5"/><path d="m17.5 3 4 7h-8Z"/>
    <rect x="14" y="14" width="7" height="7" rx="1.2"/><path d="m6.5 13 4.5 4.5L6.5 22 2 17.5Z"/>
  </svg>;
}

export function LayoutTiles() {
  return <svg {...ink} width="16" height="16" className="layout-tiles">
    <rect x="3" y="3" width="18" height="18" rx="2"/>
    <path d="M3 9h18"/><path d="M10 9v12"/>
  </svg>;
}

// Repeated clicks should restart the gesture, including the last undo before disabling.
export function playToolGesture(event: MouseEvent<HTMLDivElement>) {
  if (!(event.target instanceof Element)) return;
  const button=event.target.closest("button");
  if (!button || !button.closest(".studio") || !button.animate || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const drop=button.querySelectorAll(".pdf-download :is(line,polyline)");
  drop.forEach(shape=>shape.animate([0,-2,3,-1,0].map(y=>({transform:"translateY("+y+"px)"})),{duration:390,easing:"ease-out"}));
  const arrow=button.querySelector("svg.lucide-undo2,svg.lucide-redo2");
  if (!arrow) return;
  const angle=arrow.classList.contains("lucide-undo2") ? -32 : 32;
  arrow.getAnimations().forEach(a=>a.cancel());
  arrow.animate([0,angle,-angle/5,0].map(n=>({transform:"rotate("+n+"deg)"})),{duration:240,easing:"ease-out"});
}
