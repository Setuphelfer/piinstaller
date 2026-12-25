import React from 'react'

export type PageHeaderVisualStyle = 'tech-panel' | 'hero-card' | 'clean-pro'
export type PageHeaderTone =
  | 'dashboard'
  | 'backup'
  | 'monitoring'
  | 'docs'
  | 'appstore'
  | 'setup'
  | 'settings'

export interface PageHeaderProps {
  title: string
  subtitle?: string
  badge?: React.ReactNode
  status?: React.ReactNode
  companion?: React.ReactNode
  className?: string
  visualStyle?: PageHeaderVisualStyle
  tone?: PageHeaderTone
}

/**
 * Seitenkopf: eine ruhige Karte für alle Bereiche, wie auf setuphelfer.de.
 * `visualStyle` steuert nur noch die Größe; `tone` bleibt für bestehende Aufrufer
 * und Tests als data-Attribut erhalten.
 */
const PageHeader: React.FC<PageHeaderProps> = ({
  title,
  subtitle,
  badge,
  status,
  companion,
  className = '',
  visualStyle = 'tech-panel',
  tone = 'docs',
}) => {
  const large = visualStyle === 'hero-card'
  return (
    <header className={`mb-5 sm:mb-6 ${className}`.trim()} data-tone={tone}>
      <div
        className={`rounded-2xl border border-[color:var(--app-line)] bg-[var(--app-surface)] shadow-[var(--app-shadow)] ${
          large ? 'px-5 py-5 sm:px-7 sm:py-6' : 'px-5 py-4 sm:px-6 sm:py-5'
        }`}
      >
        <div className="flex items-start justify-between gap-3 sm:gap-4">
          <div className="min-w-0 flex-1">
            <h1
              className={`${
                large ? 'text-2xl sm:text-[1.75rem]' : 'text-xl sm:text-2xl'
              } font-bold tracking-tight leading-tight text-[color:var(--app-heading)]`}
            >
              {title}
            </h1>
            {subtitle ? <p className="mt-1 text-sm sm:text-base leading-snug text-slate-400">{subtitle}</p> : null}
          </div>
          {badge ? <div className="shrink-0 ml-2 pt-0.5 text-[color:var(--app-heading)]">{badge}</div> : null}
        </div>

        {status ? (
          <div className="mt-3 pt-3 border-t border-[color:var(--app-line)] text-slate-300 text-xs sm:text-sm leading-snug">
            {status}
          </div>
        ) : null}
      </div>

      {companion ? <div className="mt-4">{companion}</div> : null}
    </header>
  )
}

export default PageHeader
