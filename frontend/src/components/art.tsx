import type { CSSProperties, ReactNode, SVGProps } from "react";
import type { DoseStatus, Person } from "../types";
import { EmptyState } from "../ui";

/** Everwell's leaf sprig, used as the logo and as decoration. */
export function Sprig(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 60 120" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <path d="M30 118C30 80 32 45 44 4" />
      <path d="M31 92c-10-4-17-12-18-24 11 3 17 11 18 24z" />
      <path d="M32.5 72c9-5 15-13 15-25-10 4-15 12-15 25z" />
      <path d="M34 50c-8-4-13-11-13-21 9 3 13 10 13 21z" />
      <path d="M39 28c6-4 10-10 10-18-7 3-10 9-10 18z" />
    </svg>
  );
}

export function Blob({ className = "", fill = "var(--accent-wash)" }: { className?: string; fill?: string }) {
  return (
    <svg className={className} viewBox="0 0 200 200" aria-hidden="true">
      <path
        fill={fill}
        transform="translate(100 100)"
        d="M41.6,-57.4C55.4,-48.3,68.8,-37.7,74.4,-23.6C80.1,-9.5,78,8,71.2,22.6C64.4,37.3,52.9,49.1,39.4,58.2C25.9,67.3,10.4,73.8,-5.6,75.9C-21.6,78,-38.2,75.6,-50.7,66.6C-63.2,57.6,-71.7,42,-75.2,25.7C-78.7,9.3,-77.3,-7.8,-71,-22.4C-64.7,-37,-53.4,-49.1,-40.2,-58.5C-27,-67.9,-13.5,-74.6,0.6,-75.4C14.7,-76.2,27.8,-66.5,41.6,-57.4Z"
      />
    </svg>
  );
}

/** Monogram portrait of the person being cared for. */
export function Portrait({ person, size = "lg" }: { person: Person; size?: "xs" | "sm" | "lg" }) {
  return (
    <div className={`portrait portrait--${size}`} style={{ "--tone": person.tone } as CSSProperties} role="img" aria-label={`Portrait of ${person.name}`}>
      <span className="portrait__mono" aria-hidden="true">
        {person.initials}
      </span>
      {size !== "xs" && <Sprig className="portrait__sprig" />}
    </div>
  );
}

/**
 * Dose status shown by shape as well as colour (works for colour-blind users):
 * filled tick = taken, dashed ring = upcoming, diamond = overdue, struck circle = missed.
 */
export function StatusMark({ status, size = 22 }: { status: DoseStatus; size?: number }) {
  return (
    <svg className={`mark mark--${status}`} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      {status === "taken" && (
        <>
          <circle cx="12" cy="12" r="10" fill="var(--accent)" />
          <path d="M7.5 12.3l3 3 6-6.3" stroke="#fff" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </>
      )}
      {status === "upcoming" && <circle cx="12" cy="12" r="9" fill="var(--white)" stroke="var(--ink-muted)" strokeWidth="1.6" strokeDasharray="3.2 2.6" />}
      {status === "overdue" && (
        <>
          <rect x="5" y="5" width="14" height="14" rx="2.5" transform="rotate(45 12 12)" fill="var(--warm)" />
          <path d="M12 7.8v5" stroke="var(--ink)" strokeWidth="2" strokeLinecap="round" />
          <circle cx="12" cy="16" r="1.2" fill="var(--ink)" />
        </>
      )}
      {status === "missed" && (
        <>
          <circle cx="12" cy="12" r="9" fill="var(--paper-2)" stroke="var(--ink-muted)" strokeWidth="1.6" />
          <path d="M6.6 17.4 17.4 6.6" stroke="var(--ink-muted)" strokeWidth="1.6" />
        </>
      )}
    </svg>
  );
}

/** Kit empty state with Everwell's sprig drawing. */
export function Empty({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <EmptyState title={title} action={action} art={<Sprig className="empty__sprig" />}>
      {children}
    </EmptyState>
  );
}
