import "./design/reviewEmblem.css";

export function ReviewEmblem({ kind }: { kind: "edit" | "done" | "star" | "scan" | "warning" }) {
  return (
    <svg className="review-emblem" viewBox="0 0 48 48" fill="none" stroke="currentColor"
      strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="9" y="7" width="26" height="34" rx="4" fill="var(--butter)" stroke="none"
        transform="rotate(-13 22 24)"/>
      <rect x="12" y="5" width="25" height="34" rx="3.5" fill="var(--surface)"/>
      <path d="M18 13h9m-9 6h13m-13 6h7" />
      {kind === "edit" && <>
        <path className="review-ink" pathLength="14" d="M18 32q5-2 10-1" stroke="var(--gold)"/>
        <g className="review-pencil" stroke="var(--brand-deep)">
          <path d="M27 32l1.5-6 12-12a3.2 3.2 0 0 1 4.5 4.5l-12 12Z" fill="var(--butter)"/>
          <path d="m38 16.5 4.5 4.5m-14 5 4.5 4.5"/>
        </g>
      </>}
      {kind === "done" && <>
        <circle cx="35" cy="31" r="10" fill="var(--butter)" stroke="var(--brand-deep)"/>
        <path className="review-ink" pathLength="14" d="m30 31 3.5 3.5 6.5-7" stroke="var(--brand-deep)"/>
      </>}
      {kind === "star" && <path className="review-glint" fill="var(--butter)" stroke="var(--brand-deep)"
        d="M35 18q1 11 11 12-10 1-11 12-2-11-12-12 10-1 12-12Z"/>}
      {kind === "scan" && <>
        <path className="review-scanline" d="M8 23h33" stroke="var(--gold)" strokeWidth="3"/>
        <g className="review-glint" stroke="var(--brand-deep)">
          <circle cx="32" cy="30" r="8" fill="var(--butter)"/>
          <path d="m38 36 6 6" strokeWidth="4"/>
        </g>
      </>}
      {kind === "warning" && <g className="review-glint" stroke="var(--brand-deep)">
        <circle cx="35" cy="31" r="10" fill="var(--butter)"/>
        <path d="M35 26v6m0 4v.1" strokeWidth="2.8"/>
      </g>}
      <path className="review-glint" d="M6 2v8M2 6h8" stroke="var(--gold)"/>
    </svg>
  );
}
