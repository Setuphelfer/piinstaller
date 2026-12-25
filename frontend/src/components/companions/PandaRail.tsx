import React from "react";

/**
 * Gemeinsamer „Panda-Bereich“ pro Seite: ein Rahmen, innen meist
 * {@link PandaCompanion} mit `frame={false}`.
 */
export const PandaRail: React.FC<{
  children: React.ReactNode;
  className?: string;
}> = ({ children, className = "" }) => (
  <section
    aria-label="Setuphelfer Begleiter"
    className={`rounded-xl border border-[color:var(--app-line)] bg-[var(--app-surface)] px-3 py-3 sm:px-4 sm:py-4 shadow-[var(--app-shadow)] ${className}`.trim()}
  >
    {children}
  </section>
);
