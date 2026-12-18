import type { ReactNode } from "react";

export function Panel({ title, subtitle, children, className = "", action }: {
  title: string; subtitle?: string; children: ReactNode; className?: string; action?: ReactNode;
}) {
  return (
    <section className={`card panel ${className}`}>
      <header className="panel-head">
        <div>
          <h2>{title}</h2>
          {subtitle && <p className="muted small">{subtitle}</p>}
        </div>
        {action}
      </header>
      {children}
    </section>
  );
}

export function Unavailable({ what }: { what: string }) {
  return <p className="muted small">{what} unavailable. Is the ML service running on :8000?</p>;
}
