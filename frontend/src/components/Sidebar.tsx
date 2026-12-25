import React, { useEffect, useState, useMemo, useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import toast from 'react-hot-toast'
import i18n from '../i18n'
import { fetchApi } from '../api'
import { usePlatform } from '../context/PlatformContext'
import { useUIMode, type UIMode } from '../context/UIModeContext'
import AppIcon from './AppIcon'
import RiskLevelBadge from './RiskLevelBadge'
import { getPageRisk } from '../config/riskLevels'
import { openDevelopmentCockpit } from '../lib/devDashboard/openCockpit'
import type { TFunction } from 'i18next'
import {
  Shield,
  Users,
  Code,
  Globe,
  Mail,
  HardDrive,
  Home,
  Music,
  LogOut,
  Settings,
  BookOpen,
  Cpu,
  Moon,
  Sun,
  Monitor,
  Tv,
  Radio,
  Upload,
  Smartphone,
  Terminal,
  SlidersHorizontal,
} from 'lucide-react'
import BeginnerGuidanceMarker from '../beginner/BeginnerGuidanceMarker'
import { getModuleDefinition, type ExperienceLevel } from '../beginner/moduleModel'

type Theme = 'light' | 'dark' | 'system'

export type { ExperienceLevel }

interface SidebarProps {
  currentPage: string
  setCurrentPage: (page: any) => void
  theme: Theme
  setTheme: (theme: Theme) => void
  isRaspberryPi?: boolean
  freenoveDetected?: boolean
  mobileOpen?: boolean
  onClose?: () => void
  /** Aus First-Run-Wizard / API: steuert vereinfachte Sidebar für Einsteiger (Phase 5). */
  experienceLevel?: ExperienceLevel
  /** app_edition vom Backend: nur bei 'repo' wird PI-Installer Update (Expertenmodul) angezeigt */
  appEdition?: 'repo' | 'release'
}

const NEW_BADGE_KEY = 'pi-installer-new-'

/** Phase 5: Für Einsteiger diese Einträge – klare Aufgaben + Einstellungen (u. a. Erfahrungslevel ändern). */
const BEGINNER_MENU_IDS = ['dashboard', 'wizard', 'app-store', 'backup', 'monitoring', 'documentation', 'settings'] as const

function buildMenuItems(
  t: TFunction,
  isRaspberryPi: boolean,
  freenoveDetected: boolean,
  appEdition: 'repo' | 'release'
) {
  type Item = { id?: string; type?: string; labelKey?: string; icon?: any; appIcon?: string; modes?: UIMode[]; developerOnly?: boolean }
  const items: Item[] = [
    { id: 'dashboard', labelKey: 'sidebar.menu.dashboard', appIcon: 'dashboard', modes: ['basic'] },
    { id: 'wizard', labelKey: 'sidebar.menu.wizard', appIcon: 'wizard', modes: ['basic'] },
    { id: 'app-store', labelKey: 'sidebar.menu.appStore', appIcon: 'app-store', modes: ['basic'] },
    { id: 'backup', labelKey: 'sidebar.menu.backup', appIcon: 'backup', modes: ['basic'] },
    { id: 'partitions', labelKey: 'sidebar.menu.partitions', icon: HardDrive, modes: ['basic', 'advanced'] },
    { id: 'monitoring', labelKey: 'sidebar.menu.monitoring', appIcon: 'monitoring', modes: ['basic', 'advanced', 'diagnose'] },
    { id: 'documentation', labelKey: 'sidebar.menu.documentation', appIcon: 'documentation', modes: ['basic'] },
    { type: 'divider' },
    { id: 'remote', labelKey: 'sidebar.menu.remote', icon: Smartphone, modes: ['advanced'] },
    ...(freenoveDetected ? [{ id: 'dsi-radio-settings', labelKey: 'sidebar.menu.dsiRadio', icon: Radio, modes: ['basic', 'advanced'] as UIMode[] }] : []),
    { id: 'presets', labelKey: 'sidebar.menu.presets', icon: Settings, modes: ['advanced'] },
    { type: 'divider' },
    { id: 'settings', labelKey: 'sidebar.menu.settings', appIcon: 'settings', modes: ['advanced', 'diagnose'] },
    { id: 'security', labelKey: 'sidebar.menu.security', icon: Shield, modes: ['advanced'] },
    { id: 'users', labelKey: 'sidebar.menu.users', icon: Users, modes: ['advanced'] },
    { type: 'divider' },
    { id: 'control-center', labelKey: 'sidebar.menu.controlCenter', icon: SlidersHorizontal, modes: ['advanced'] },
    { id: 'periphery-scan', labelKey: 'sidebar.menu.peripheryScan', appIcon: 'periphery-scan', modes: ['advanced', 'diagnose'] },
    { id: 'inspect', labelKey: 'sidebar.menu.inspect', appIcon: 'diagnose', modes: ['advanced', 'diagnose'] },
    { id: 'webserver', labelKey: 'sidebar.menu.webserver', icon: Globe, modes: ['advanced'] },
    { id: 'nas', labelKey: 'sidebar.menu.nas', icon: HardDrive, modes: ['advanced'] },
    { id: 'homeautomation', labelKey: 'sidebar.menu.homeAutomation', icon: Home, modes: ['advanced'] },
    { id: 'musicbox', labelKey: 'sidebar.menu.musicbox', icon: Music, modes: ['advanced'] },
    { id: 'kino-streaming', labelKey: 'sidebar.menu.kinoStreaming', icon: Tv, modes: ['advanced'] },
    { id: 'learning', labelKey: 'sidebar.menu.learning', icon: BookOpen, modes: ['advanced'] },
    ...(appEdition === 'repo' ? [{ id: 'pi-installer-update', labelKey: 'sidebar.menu.setuphelferUpdate', icon: Upload, modes: ['advanced'] as UIMode[] }] : []),
    { id: 'devenv', labelKey: 'sidebar.menu.devenv', icon: Code, modes: ['advanced'], developerOnly: true },
    { id: 'dev-dashboard', labelKey: 'sidebar.menu.devCockpit', icon: Terminal, modes: ['advanced', 'diagnose'], developerOnly: true },
    { id: 'mailserver', labelKey: 'sidebar.menu.mailserver', icon: Mail, modes: ['advanced'], developerOnly: true },
  ]
  if (isRaspberryPi) {
    items.push({ id: 'raspberry-pi-config', labelKey: 'sidebar.menu.raspberryPiConfig', icon: Cpu, modes: ['advanced'] })
  }
  return items
}

const SidebarComponent: React.FC<SidebarProps> = ({ currentPage, setCurrentPage, theme, setTheme, isRaspberryPi = false, freenoveDetected = false, mobileOpen = false, onClose, experienceLevel = 'beginner', appEdition = 'release' }) => {
  const { t } = useTranslation()
  const { identitySubtitle } = usePlatform()
  const { mode, setMode } = useUIMode()
  const isBeginnerSidebar = experienceLevel === 'beginner'
  // Build-Zeit-Version (package.json) – zeigt die Version der laufenden App/Frontend
  const [version] = useState<string>(typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '…')
  const [newBadges, setNewBadges] = useState<Record<string, boolean>>({})
  const [uiLang] = useState<'de' | 'en'>(() => (i18n.language?.startsWith('en') ? 'en' : 'de'))
  const [runtimeIps, setRuntimeIps] = useState<string[]>([])

  const loadRuntimeIps = useCallback(async () => {
    try {
      const response = await fetchApi('/api/system/network')
      if (!response.ok) return
      const data = await response.json()
      const ips = Array.isArray(data?.ips) ? data.ips.filter((ip: unknown) => typeof ip === 'string' && ip && ip !== '0.0.0.0') : []
      setRuntimeIps(ips)
    } catch {
      // Ruhig bleiben: Sidebar darf bei kurzzeitiger API-Störung nicht "springen".
    }
  }, [])

  useEffect(() => {
    const badges: Record<string, boolean> = {}
    const ids = ['monitoring', 'periphery-scan', 'security', 'webserver', 'nas', 'homeautomation', 'musicbox', 'devenv', 'backup']
    ids.forEach(id => {
      try {
        if (typeof localStorage !== 'undefined' && localStorage.getItem(NEW_BADGE_KEY + id)) badges[id] = true
      } catch { /* ignore */ }
    })
    setNewBadges(badges)
  }, [currentPage])

  useEffect(() => {
    void loadRuntimeIps()
    const id = window.setInterval(() => {
      void loadRuntimeIps()
    }, 15000)
    return () => window.clearInterval(id)
  }, [loadRuntimeIps])

  const menuItems = useMemo(() => buildMenuItems(t, isRaspberryPi, freenoveDetected, appEdition), [t, isRaspberryPi, freenoveDetected, appEdition])

  const filteredItems = useMemo(() => {
    if (isBeginnerSidebar) {
      const beginnerRank = (id: string | undefined) => {
        if (!id) return 999
        const i = BEGINNER_MENU_IDS.indexOf(id as (typeof BEGINNER_MENU_IDS)[number])
        return i >= 0 ? i : 999
      }
      return menuItems
        .filter((item) => {
          if (item.type === 'divider') return false
          return item.id && BEGINNER_MENU_IDS.includes(item.id as (typeof BEGINNER_MENU_IDS)[number])
        })
        .sort((a, b) => beginnerRank(a.id) - beginnerRank(b.id))
    }
    const visible = menuItems.filter((item) => {
      if (item.type === 'divider') return true
      if (item.developerOnly && experienceLevel !== 'developer') return false
      return item.modes?.includes(mode)
    })
    // Trennlinien nur zwischen zwei sichtbaren Einträgen
    return visible.filter(
      (item, i) => item.type !== 'divider' || (i > 0 && i < visible.length - 1 && visible[i + 1].type !== 'divider' && visible.slice(0, i).some((v) => v.type !== 'divider')),
    )
  }, [menuItems, mode, isBeginnerSidebar, experienceLevel])
  
  const handlePageChange = useCallback(
    (pageId: string) => {
      if (pageId === 'dev-dashboard') {
        void openDevelopmentCockpit()
          .then((r) => {
            if (r === 'tauri' || r === 'window') {
              toast(t('devDashboard.governance.cockpitOpened'), { icon: '🎛️', duration: 4000 })
            } else {
              setCurrentPage(pageId)
            }
          })
          .catch(() => setCurrentPage(pageId))
        return
      }
      try {
        localStorage.removeItem(NEW_BADGE_KEY + pageId)
        setNewBadges(prev => ({ ...prev, [pageId]: false }))
      } catch {
        /* ignore */
      }
      setCurrentPage(pageId)
    },
    [setCurrentPage, t],
  )
  
  const handleThemeChange = useCallback((newTheme: Theme) => {
    setTheme(newTheme)
  }, [setTheme])

  return (
    <>
      {mobileOpen && <div className="fixed inset-0 bg-black/50 z-30 md:hidden" aria-hidden onClick={onClose} />}
      <div
        className={`w-64 min-h-0 bg-[var(--app-sidebar)] border-r border-[color:var(--app-line)] flex-col h-screen max-h-screen
          ${mobileOpen ? 'flex fixed inset-y-0 left-0 z-40' : 'hidden'} md:flex md:relative md:inset-auto`}
      >
      {/* Logo-Bereich */}
      <div className="px-4 pt-4 pb-3 border-b border-[color:var(--app-line)]">
        <div className="flex items-center gap-3 mb-3">
          <img
            src="/assets/branding/logo/logo-main.svg"
            alt="SetupHelfer Logo"
            className="w-14 h-14 shrink-0 rounded-xl object-contain bg-white border border-[color:var(--app-line)] p-0.5"
            loading="eager"
            decoding="async"
          />
          <div className="min-w-0 flex-1">
            <p className="text-lg font-bold leading-tight tracking-tight text-[color:var(--app-heading)]">
              Setup<span className="text-emerald-500">helfer</span>
            </p>
            <p className="text-xs text-slate-500 tabular-nums">v{version}</p>
          </div>
          {mobileOpen && onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg text-slate-300 hover:bg-slate-700 md:hidden"
              aria-label={t('sidebar.closeMenu')}
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          )}
        </div>
        {/* Phase 5: Tabs nur für Fortgeschrittene/Entwickler – Einsteiger sehen nur die 6 Hauptpunkte. */}
        {!isBeginnerSidebar && (
          <div className="flex gap-0.5 p-0.5 bg-slate-700/60 rounded-lg" role="tablist" aria-label={t('sidebar.modeTabs.aria')}>
            {([
              { id: 'basic' as const, label: t('sidebar.modeTabs.basic'), title: t('sidebar.modeTabs.basicTitle') },
              { id: 'advanced' as const, label: t('sidebar.modeTabs.advanced'), title: t('sidebar.modeTabs.advancedTitle') },
              { id: 'diagnose' as const, label: t('sidebar.modeTabs.diagnose'), title: t('sidebar.modeTabs.diagnoseTitle') },
            ]).map(({ id, label, title }) => (
              <button
                key={id}
                role="tab"
                aria-selected={mode === id}
                title={title}
                onClick={() => setMode(id)}
                className={`flex-auto min-w-0 px-1.5 py-1.5 rounded-md text-xs text-center font-medium truncate transition-colors duration-150 ${
                  mode === id ? 'bg-sky-600 text-white' : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Menu */}
      <nav className="flex-1 min-h-0 p-3 space-y-0.5 overflow-y-auto">
        {filteredItems.map((item, index) => {
          if (item.type === 'divider') {
            return <div key={`divider-${index}`} className="h-px bg-[var(--app-line)] my-2" />
          }

          const pageId = item.id
          if (!pageId) {
            return null
          }

          const isPiConfigDisabled = pageId === 'raspberry-pi-config' && !isRaspberryPi
          const Icon = item.icon
          const appIconName = item.appIcon
          const isActive = currentPage === pageId
          const pageRisk = getPageRisk(pageId, t)

          return (
            <button
              key={pageId}
              aria-current={isActive ? 'page' : undefined}
              onClick={() => !isPiConfigDisabled && handlePageChange(pageId)}
              disabled={isPiConfigDisabled}
              title={isPiConfigDisabled ? t('sidebar.raspberryOnly') : undefined}
              className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-left transition-colors duration-150 ${
                isPiConfigDisabled
                  ? 'text-slate-400 dark:text-slate-500 cursor-not-allowed opacity-60'
                  : isActive
                    ? 'bg-sky-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {appIconName ? (
                <AppIcon name={appIconName} category="navigation" size={24} className="!w-[18px] !h-[18px]" />
              ) : (
                Icon && <Icon size={18} />
              )}
              <span className="font-medium text-sm flex-1 truncate">{item.labelKey ? t(item.labelKey) : ''}</span>
              {isBeginnerSidebar && (() => {
                const mod = getModuleDefinition(pageId)
                const badge = mod?.beginnerNavBadge
                if (!badge) return null
                return <BeginnerGuidanceMarker kind={badge} compact iconOnly className="shrink-0" />
              })()}
              {pageRisk && (
                <RiskLevelBadge level={pageRisk.level} showLabel={false} title={pageRisk.label} className={isActive ? 'border-white/50' : ''} />
              )}
              {newBadges[pageId] && (
                <span className="px-1.5 py-0.5 text-[10px] font-bold bg-sky-500 text-white rounded animate-pulse">{t('sidebar.newBadge')}</span>
              )}
            </button>
          )
        })}
      </nav>

      {/* Footer */}
      <div className="p-3 border-t border-[color:var(--app-line)] space-y-2">
        <div className="text-xs px-2" title={t('sidebar.runtimeStatus.hint')}>
          <p className="text-green-600 dark:text-green-400 font-semibold flex items-center gap-1.5">
            <AppIcon name="ok" category="status" size={16} statusColor="ok" />
            {t('sidebar.runtimeStatus.ok')}
          </p>
          {runtimeIps.length > 0 && (
            <p className="mt-1 text-[10px] leading-snug text-sky-700 dark:text-sky-300 break-words">
              {runtimeIps.slice(0, 2).join(' · ')}
            </p>
          )}
          <div className="mt-2 space-y-2">
            {/* Theme Toggle */}
            <div className="flex gap-1 p-0.5 bg-slate-700/60 rounded-lg">
              <button
                onClick={() => handleThemeChange('light')}
                className={`flex-1 flex items-center justify-center gap-1 px-2 py-1.5 rounded text-xs transition-colors duration-150 ${
                  theme === 'light' ? 'bg-sky-600 text-white' : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                }`}
                title={t('sidebar.theme.light')}
              >
                <Sun size={14} />
              </button>
              <button
                onClick={() => handleThemeChange('dark')}
                className={`flex-1 flex items-center justify-center gap-1 px-2 py-1.5 rounded text-xs transition-colors duration-150 ${
                  theme === 'dark' ? 'bg-sky-600 text-white' : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                }`}
                title={t('sidebar.theme.dark')}
              >
                <Moon size={14} />
              </button>
              <button
                onClick={() => handleThemeChange('system')}
                className={`flex-1 flex items-center justify-center gap-1 px-2 py-1.5 rounded text-xs transition-colors duration-150 ${
                  theme === 'system' ? 'bg-sky-600 text-white' : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                }`}
                title={t('sidebar.theme.system')}
              >
                <Monitor size={14} />
              </button>
            </div>
          </div>
        </div>
        {/* Buttons gleich breit - beide auf derselben Ebene */}
        <div className="flex gap-2">
          <button
            onClick={() => handlePageChange('documentation')}
            className="flex-auto flex items-center justify-center gap-1.5 px-2 py-2 min-w-0 border border-[color:var(--app-line)] hover:bg-slate-700 text-slate-300 rounded-lg transition-colors duration-150 text-xs font-medium"
          >
            <AppIcon name="documentation" category="navigation" size={16} />
            <span className="truncate">{t('sidebar.footerDocs')}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              const w = typeof window !== 'undefined' ? window : null
              const tauri = w && (w as any).__TAURI__
              if (tauri?.core?.invoke) {
                (tauri.core.invoke as (cmd: string) => Promise<unknown>)('exit_app').catch(() => {})
              } else {
                w?.close()
                setTimeout(() => {
                  if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
                    toast(t('sidebar.closeWindowHint'), { duration: 4000 })
                  }
                }, 200)
              }
            }}
            className="flex-auto flex items-center justify-center gap-1.5 px-2 py-2 min-w-0 border border-[color:var(--app-line)] hover:bg-red-950/40 hover:text-red-300 text-slate-300 rounded-lg transition-colors duration-150 text-xs font-medium"
          >
            <LogOut size={16} />
            <span className="truncate">{t('sidebar.quit')}</span>
          </button>
        </div>
        <p className="px-2 text-[11px] text-slate-500">{t('sidebar.copyright')}</p>
      </div>
    </div>
    </>
  )
}

SidebarComponent.displayName = 'Sidebar'

const Sidebar = React.memo(SidebarComponent)

export default Sidebar
