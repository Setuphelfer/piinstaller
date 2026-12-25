import React, { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import toast from 'react-hot-toast'
import { motion } from 'framer-motion'
import { Cloud, Mail, RefreshCw, CheckCircle, XCircle } from 'lucide-react'
import AppIcon from '../components/AppIcon'
import {
  fetchApi,
  getApiBase,
  getDefaultApiBase,
  resetApiBaseToDefault,
  API_BASE_STORAGE_KEY,
  normalizeApiBaseUrl,
  saveUserProfilePayload,
  readStoredExperienceLevel,
} from '../api'
import SudoPasswordModal from '../components/SudoPasswordModal'
import ScreenshotDocCard from '../components/ScreenshotDocCard'
import { usePlatform } from '../context/PlatformContext'
import { AppLanguageSwitcher } from '../components/AppLanguageSwitcher'
import PageHeader from '../components/layout/PageHeader'

type GeneralSubTab = 'init' | 'network' | 'basic' | 'screenshots'

export type ExperienceLevel = 'beginner' | 'advanced' | 'developer'

export type SmtpSecurityMode = 'starttls' | 'ssl' | 'none'

export type EmailNotificationSettings = {
  enabled: boolean
  on_backup_success: boolean
  on_backup_failure: boolean
  email_to: string
  email_from: string
  smtp_host: string
  smtp_port: number
  smtp_username: string
  smtp_security: SmtpSecurityMode
  smtp_starttls: boolean
  smtp_password_set?: boolean
  configured?: boolean
  last_test_status?: string
  last_test_error_class?: string | null
  env_writable?: boolean
}

interface SettingsPageProps {
  setCurrentPage?: (page: string) => void
  /** Wird aufgerufen, nachdem das Erfahrungslevel gespeichert wurde – aktualisiert Sidebar sofort. */
  onExperienceLevelChange?: (level: ExperienceLevel) => void
}

const ADVANCED_SETTINGS_KEY = 'pi-installer-advanced-settings'

const SettingsPage: React.FC<SettingsPageProps> = ({ setCurrentPage, onExperienceLevelChange }) => {
  const { t, i18n } = useTranslation()
  const { isRaspberryPi, pageSubtitleLabel } = usePlatform()
  const [activeTab, setActiveTab] = useState<'general' | 'notifications' | 'cloud' | 'logs'>('general')
  const [emailNotif, setEmailNotif] = useState<EmailNotificationSettings | null>(null)
  const [emailNotifPassword, setEmailNotifPassword] = useState('')
  const [savingEmailNotif, setSavingEmailNotif] = useState(false)
  const [testingEmailNotif, setTestingEmailNotif] = useState(false)
  const [experienceLevel, setExperienceLevelState] = useState<ExperienceLevel>('beginner')
  const [experienceLevelSaving, setExperienceLevelSaving] = useState(false)
  const [generalSubTab, setGeneralSubTab] = useState<GeneralSubTab>('init')
  const [advancedSettings, setAdvancedSettings] = useState(() => {
    try { return localStorage.getItem(ADVANCED_SETTINGS_KEY) === '1' } catch { return false }
  })
  useEffect(() => {
    if (!advancedSettings && (generalSubTab === 'basic' || generalSubTab === 'screenshots')) {
      setGeneralSubTab('init')
    }
  }, [advancedSettings])
  const [initStatus, setInitStatus] = useState<any>(null)
  const [settings, setSettings] = useState<any>(null)
  const [logs, setLogs] = useState<string>('')
  const [logPath, setLogPath] = useState<string | null>(null)
  const [loadingLogs, setLoadingLogs] = useState(false)
  const [saving, setSaving] = useState(false)
  const [backupSettings, setBackupSettings] = useState<any>(null)
  const [cloudQuota, setCloudQuota] = useState<any>(null)
  const [loadingQuota, setLoadingQuota] = useState(false)
  const [testingCloud, setTestingCloud] = useState(false)
  const [sudoModalOpen, setSudoModalOpen] = useState(false)
  const [pendingAction, setPendingAction] = useState<null | ((sudoPassword: string) => Promise<void>)>(null)
  const [networkInfo, setNetworkInfo] = useState<{
    status?: 'success' | 'error'
    message?: string
    ips?: string[]
    hostname?: string
    frontend_port?: number
    backend_port?: number
  } | null>(null)
  const [loadingNetwork, setLoadingNetwork] = useState(false)
  const [apiBaseUrl, setApiBaseUrl] = useState(() => {
    try {
      return getApiBase()
    } catch {
      return getDefaultApiBase()
    }
  })

  const saveApiBaseUrl = (value: string) => {
    const trimmed = value.trim()
    const v = trimmed ? normalizeApiBaseUrl(trimmed) : ''
    try {
      if (v) localStorage.setItem(API_BASE_STORAGE_KEY, v)
      else localStorage.removeItem(API_BASE_STORAGE_KEY)
      const effective = v || getDefaultApiBase()
      setApiBaseUrl(effective)
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('pi-installer-api-base-changed'))
      }
      toast.success(v ? t('settings.toast.serverUrlSaved') : t('settings.toast.serverUrlReset'))
    } catch {
      toast.error(t('settings.toast.saveFailed'))
    }
  }

  const applyEmailNotifFromApi = (emailData: Record<string, unknown>) => {
    setEmailNotif({
      enabled: !!emailData.enabled,
      on_backup_success: emailData.on_backup_success !== false,
      on_backup_failure: !!emailData.on_backup_failure,
      email_to: String(emailData.email_to || ''),
      email_from: String(emailData.email_from || ''),
      smtp_host: String(emailData.smtp_host || ''),
      smtp_port: Number(emailData.smtp_port) || 587,
      smtp_username: String(emailData.smtp_username || ''),
      smtp_security:
        emailData.smtp_security === 'ssl' || emailData.smtp_security === 'none'
          ? (emailData.smtp_security as SmtpSecurityMode)
          : emailData.smtp_starttls === false && Number(emailData.smtp_port) === 465
            ? 'ssl'
            : 'starttls',
      smtp_starttls: emailData.smtp_starttls !== false,
      smtp_password_set: !!emailData.smtp_password_set,
      configured: !!emailData.configured,
      last_test_status: emailData.last_test_status as string | undefined,
      last_test_error_class: (emailData.last_test_error_class as string | null) ?? null,
      env_writable: emailData.env_writable as boolean | undefined,
    })
  }

  const refreshNotificationSettings = async () => {
    try {
      const r = await fetchApi('/api/settings/notifications/email')
      const emailData = await r.json()
      if (emailData?.status === 'success') {
        applyEmailNotifFromApi(emailData)
      }
    } catch {
      // ignore
    }
  }

  const loadAll = async () => {
    try {
      const [a, b, c, profileRes, emailRes] = await Promise.all([
        fetchApi('/api/init/status'),
        fetchApi('/api/settings'),
        fetchApi('/api/backup/settings'),
        fetchApi('/api/user-profile'),
        fetchApi('/api/settings/notifications/email'),
      ])
      const ia = await a.json()
      const sb = await b.json()
      const bc = await c.json()
      const profileData = await profileRes.json()
      const emailData = await emailRes.json()
      if (ia?.status === 'success') setInitStatus(ia)
      if (emailData?.status === 'success') {
        applyEmailNotifFromApi(emailData)
        setEmailNotifPassword('')
      }
      if (sb?.status === 'success') setSettings(sb.settings)
      if (bc?.status === 'success') setBackupSettings(bc.settings)
      if (profileData?.status === 'success' && profileData?.profile?.experience_level) {
        const level = String(profileData.profile.experience_level).toLowerCase()
        if (level === 'advanced' || level === 'developer') setExperienceLevelState(level as ExperienceLevel)
        else setExperienceLevelState('beginner')
      } else if (sb?.status === 'success' && sb?.experience_level) {
        const level = String(sb.experience_level).toLowerCase()
        if (level === 'advanced' || level === 'developer') setExperienceLevelState(level as ExperienceLevel)
        else setExperienceLevelState('beginner')
      } else {
        const loc = readStoredExperienceLevel()
        if (loc) setExperienceLevelState(loc)
      }
    } catch {
      const loc = readStoredExperienceLevel()
      if (loc) setExperienceLevelState(loc)
    }
  }

  const setExperienceLevel = async (level: ExperienceLevel) => {
    setExperienceLevelSaving(true)
    try {
      const r = await saveUserProfilePayload({ experience_level: level })
      let d: Record<string, unknown> = {}
      try {
        d = (await r.json()) as Record<string, unknown>
      } catch {
        d = {}
      }
      const detailRaw = d.detail
      const detailStr =
        typeof detailRaw === 'string'
          ? detailRaw
          : Array.isArray(detailRaw)
            ? detailRaw.map((x: { msg?: string }) => x?.msg || JSON.stringify(x)).join(' ')
            : detailRaw != null
              ? String(detailRaw)
              : ''
      const messageStr = typeof d.message === 'string' ? d.message : ''
      if (r.ok && d.status === 'success') {
        setExperienceLevelState(level)
        onExperienceLevelChange?.(level)
        const baseToast =
          level === 'beginner'
            ? t('settings.toast.experience.beginner')
            : level === 'advanced'
              ? t('settings.toast.experience.advanced')
              : t('settings.toast.experience.developer')
        toast.success(
          d._savedLocally ? `${baseToast} · ${t('settings.toast.experience.localSuffix')}` : baseToast,
          { duration: d._savedLocally ? 4500 : 4000 }
        )
      } else {
        toast.error(detailStr || messageStr || t('settings.toast.saveFailedGeneric'))
      }
    } catch {
      toast.error(t('settings.toast.serverUnreachable'))
    } finally {
      setExperienceLevelSaving(false)
    }
  }

  const loadNetworkInfo = async () => {
    setLoadingNetwork(true)
    setNetworkInfo(null)
    try {
      const r = await fetchApi('/api/system/network')
      const d = await r.json()
      if (d?.status === 'success') {
        setNetworkInfo({
          status: 'success',
          ips: d.ips ?? [],
          hostname: d.hostname,
          frontend_port: d.frontend_port ?? 3001,
          backend_port: d.backend_port ?? 8000,
        })
      } else {
        setNetworkInfo({
          status: 'error',
          message: d?.message ?? t('settings.network.loadError'),
        })
      }
    } catch (e) {
      setNetworkInfo({
        status: 'error',
        message: t('settings.network.serverUnreachable'),
      })
    } finally {
      setLoadingNetwork(false)
    }
  }

  const loadCloudQuota = async () => {
    if (!backupSettings?.cloud?.enabled) {
      setCloudQuota(null)
      return
    }
    setLoadingQuota(true)
    try {
      const r = await fetchApi('/api/backup/cloud/quota')
      const d = await r.json()
      if (d.status === 'success') {
        setCloudQuota(d.quota)
      }
    } catch {
      // ignore
    } finally {
      setLoadingQuota(false)
    }
  }

  useEffect(() => {
    loadAll()
  }, [])

  useEffect(() => {
    if (activeTab === 'general' && generalSubTab === 'network') loadNetworkInfo()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, generalSubTab])

  useEffect(() => {
    if (activeTab !== 'logs') return
    let cancelled = false
    fetchApi('/api/logs/path')
      .then((r) => r.json())
      .then((d) => { if (!cancelled && d?.status === 'success' && d?.path) setLogPath(d.path) })
      .catch(() => {})
    return () => { cancelled = true }
  }, [activeTab])

  useEffect(() => {
    if (backupSettings?.cloud?.enabled) {
      loadCloudQuota()
    } else {
      setCloudQuota(null)
    }
  }, [backupSettings?.cloud?.enabled])

  const loadLogs = async () => {
    setLoadingLogs(true)
    try {
      const [pathRes, tailRes] = await Promise.all([
        fetchApi('/api/logs/path'),
        fetchApi('/api/logs/tail?lines=250'),
      ])
      const pathData = await pathRes.json()
      const tailData = await tailRes.json()
      if (pathData?.status === 'success' && pathData?.path) {
        setLogPath(pathData.path)
      }
      if (tailData.status === 'success') {
        setLogs(String(tailData.content || ''))
      } else {
        toast.error(tailData.message || t('settings.toast.logsLoadFailed'))
      }
    } catch {
      toast.error(t('settings.toast.logsLoadFailedServer'))
    } finally {
      setLoadingLogs(false)
    }
  }

  const save = async () => {
    if (!settings) return
    return saveWith(settings)
  }

  const saveWith = async (s: typeof settings) => {
    if (!s) return
    setSaving(true)
    try {
      const r = await fetchApi('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ settings: s }),
      })
      const d = await r.json()
      if (d.status === 'success') {
        toast.success(t('settings.toast.settingsSaved'))
        setSettings(d.settings)
      } else {
        toast.error(d.message || t('settings.toast.saveFailedGeneric'))
      }
    } catch {
      toast.error(t('settings.toast.saveFailedRemote'))
    } finally {
      setSaving(false)
    }
  }

  const saveBackupSettings = async () => {
    if (!backupSettings) return
    await requireSudo(
      {
        title: t('settings.sudo.cloudSave.title'),
        subtitle: t('settings.sudo.cloudSave.subtitle'),
        confirmText: t('settings.sudo.cloudSave.confirm'),
      },
      async () => {
        try {
          const r = await fetchApi('/api/backup/settings', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ settings: backupSettings }),
          })
          const d = await r.json()
          if (d.status === 'success') {
            toast.success(t('settings.toast.cloudSaved'))
            setBackupSettings(d.settings)
            if (d.settings.cloud?.enabled) {
              await loadCloudQuota()
            }
          } else {
            toast.error(d.message || t('settings.toast.saveFailedGeneric'))
          }
        } catch {
          toast.error(t('settings.toast.saveFailedGeneric'))
        }
      }
    )
  }

  const testCloud = async () => {
    if (!backupSettings?.cloud?.webdav_url || !backupSettings?.cloud?.username || !backupSettings?.cloud?.password) {
      toast.error(t('settings.toast.webdavFill'))
      return
    }
    setTestingCloud(true)
    try {
      const r = await fetchApi('/api/backup/cloud/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          webdav_url: backupSettings.cloud.webdav_url,
          username: backupSettings.cloud.username,
          password: backupSettings.cloud.password,
        }),
      })
      const d = await r.json()
      if (d.status === 'success' && d.ok) {
        toast.success(t('settings.toast.cloudOk', { code: d.http_code }))
        await loadCloudQuota()
      } else {
        toast.error(d.message || t('settings.toast.cloudTestFailed', { code: d.http_code ?? '—' }), { duration: 12000 })
      }
    } catch {
      toast.error(t('settings.toast.cloudTestFailedServer'))
    } finally {
      setTestingCloud(false)
    }
  }

  const saveEmailNotificationSettings = async () => {
    if (!emailNotif) return
    setActiveTab('notifications')
    setSavingEmailNotif(true)
    try {
      const body: Record<string, unknown> = {
        enabled: emailNotif.enabled,
        on_backup_success: emailNotif.on_backup_success,
        on_backup_failure: emailNotif.on_backup_failure,
        email_to: emailNotif.email_to,
        email_from: emailNotif.email_from,
        smtp_host: emailNotif.smtp_host,
        smtp_port: emailNotif.smtp_port,
        smtp_username: emailNotif.smtp_username,
        smtp_security: emailNotif.smtp_security,
        smtp_starttls: emailNotif.smtp_security === 'starttls',
      }
      if (emailNotifPassword.trim()) {
        body.smtp_password = emailNotifPassword.trim()
      }
      const r = await fetchApi('/api/settings/notifications/email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const d = await r.json()
      if (d.status === 'success') {
        toast.success(t('pages.settings.toast.emailSaved'))
        applyEmailNotifFromApi(d)
        setEmailNotifPassword('')
      } else if (d.requires_operator_write && d.operator_commands?.length) {
        const cmds = (d.operator_commands as string[]).filter((c) => !c.startsWith('#')).join('\n')
        toast.error(
          (d.message as string) ||
            t('pages.settings.toast.operatorSaveImpossible'),
          { duration: 14000 },
        )
        if (cmds) console.info('notification.env operator commands:\n', cmds)
      } else {
        toast.error((d.message as string) || t('pages.settings.toast.saveFailed'))
      }
    } catch {
      toast.error(t('pages.settings.toast.saveFailedServer'))
    } finally {
      setSavingEmailNotif(false)
    }
  }

  const testEmailNotification = async () => {
    setActiveTab('notifications')
    setTestingEmailNotif(true)
    try {
      const r = await fetchApi('/api/settings/notifications/email/test', { method: 'POST' })
      const d = await r.json()
      if (d.status === 'sent') {
        toast.success(d.message || t('pages.settings.toast.testSent'))
      } else if (d.status === 'failed') {
        const hint =
          d.error_class === 'smtp_auth_failed'
            ? t('pages.settings.toast.smtpAuthFailed')
            : d.error_class === 'smtp_tls_failed'
              ? t('pages.settings.toast.smtpTlsFailed')
              : d.error_class === 'smtp_connection_failed'
                ? t('pages.settings.toast.smtpConnFailed')
                : d.message || t('pages.settings.toast.testFailed')
        toast.error(hint, { duration: 12000 })
      } else {
        toast.error(d.message || t('pages.settings.toast.testSkipped', { status: d.status || '—' }))
      }
      if (emailNotif) {
        setEmailNotif({
          ...emailNotif,
          last_test_status: d.status,
          last_test_error_class: d.error_class,
        })
      }
      setActiveTab('notifications')
    } catch {
      toast.error(t('pages.settings.toast.testFailedServer'))
    } finally {
      setTestingEmailNotif(false)
      setActiveTab('notifications')
    }
  }

  const hasSavedSudoPassword = async () => {
    try {
      const r = await fetchApi('/api/users/sudo-password/check')
      if (!r.ok) return false
      const d = await r.json()
      return d?.status === 'success' && !!d?.has_password
    } catch {
      return false
    }
  }

  const storeSudoPassword = async (sudoPassword: string, skipTest = true) => {
    const resp = await fetchApi('/api/users/sudo-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sudo_password: sudoPassword, skip_test: skipTest }),
    })
    const data = await resp.json()
    if (data.status !== 'success') {
      throw new Error(data.message || t('settings.error.sudoStore'))
    }
  }

  const requireSudo = async (
    opts: { title: string; subtitle?: string; confirmText?: string },
    action: (pwd?: string) => Promise<void>
  ) => {
    if (await hasSavedSudoPassword()) {
      await action()
      return
    }

    setSudoModalOpen(true)
    setPendingAction(() => async (pwd: string, skipTest?: boolean) => {
      await storeSudoPassword(pwd, skipTest ?? true)
      await action(pwd)
    })
  }

  const [rebooting, setRebooting] = useState(false)
  const triggerReboot = async () => {
    if (!window.confirm(t('settings.confirm.reboot'))) return
    await requireSudo(
      {
        title: t('settings.sudo.reboot.title'),
        subtitle: t('settings.sudo.reboot.subtitle'),
        confirmText: t('settings.sudo.reboot.confirm'),
      },
      async (pwd?: string) => {
        setRebooting(true)
        try {
          const body: Record<string, string> = {}
          if (pwd) body.sudo_password = pwd
          const r = await fetchApi('/api/system/reboot', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          })
          const d = await r.json()
          if (d.status === 'success') {
            toast.success(t('settings.toast.rebootStarted'))
          } else {
            toast.error(d.message || t('settings.toast.rebootFailed'))
          }
        } catch {
          toast.error(t('settings.toast.rebootFailedServer'))
        } finally {
          setRebooting(false)
        }
      }
    )
  }

  return (
    <div className="space-y-8 animate-fade-in page-transition">
      <SudoPasswordModal
        open={sudoModalOpen}
        title={t('settings.sudoModal.title')}
        subtitle={t('settings.sudoModal.subtitle')}
        confirmText={t('settings.sudoModal.confirm')}
        onCancel={() => {
          setSudoModalOpen(false)
          setPendingAction(null)
        }}
        onConfirm={async (pwd, skipTest) => {
          try {
            if (!pendingAction) return
            await pendingAction(pwd, skipTest)
            toast.success(t('settings.toast.sudoSavedSession'))
            setSudoModalOpen(false)
            setPendingAction(null)
          } catch (e: any) {
            toast.error(e?.message || t('settings.toast.sudoInvalid'))
          }
        }}
      />

      <PageHeader
        visualStyle="tech-panel"
        tone="settings"
        title={t('settings.pageTitle')}
        subtitle={t('settings.pageSubtitle', { label: pageSubtitleLabel })}
        badge={
          <AppIcon
            name="settings"
            category="navigation"
            size={32}
            className="shrink-0 brightness-0 invert opacity-95"
          />
        }
      />

      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="card">
        {/* Hauptmenü */}
        <div className="flex flex-wrap gap-2 border-b border-slate-700 pb-3 mb-3">
          <button
            onClick={() => setActiveTab('general')}
            className={`px-4 py-2 font-medium transition-all relative ${
              activeTab === 'general'
                ? 'text-sky-400'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {t('settings.tab.general')}
            {activeTab === 'general' && (
              <motion.div
                layoutId="activeTab"
                className="absolute bottom-0 left-0 right-0 h-0.5 bg-sky-400"
                initial={false}
                transition={{ type: 'spring', stiffness: 500, damping: 30 }}
              />
            )}
          </button>
          <button
            onClick={() => setActiveTab('notifications')}
            className={`px-4 py-2 font-medium transition-all relative flex items-center gap-2 ${
              activeTab === 'notifications'
                ? 'text-sky-400'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Mail size={16} />
            {t('pages.settings.tab.notifications')}
            {activeTab === 'notifications' && (
              <motion.div
                layoutId="activeTab"
                className="absolute bottom-0 left-0 right-0 h-0.5 bg-sky-400"
                initial={false}
                transition={{ type: 'spring', stiffness: 500, damping: 30 }}
              />
            )}
          </button>
          <button
            onClick={() => setActiveTab('cloud')}
            className={`px-4 py-2 font-medium transition-all relative ${
              activeTab === 'cloud'
                ? 'text-sky-400'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {t('settings.tab.cloudBackup')}
            {activeTab === 'cloud' && (
              <motion.div
                layoutId="activeTab"
                className="absolute bottom-0 left-0 right-0 h-0.5 bg-sky-400"
                initial={false}
                transition={{ type: 'spring', stiffness: 500, damping: 30 }}
              />
            )}
          </button>
          <button
            onClick={() => setActiveTab('logs')}
            className={`px-4 py-2 font-medium transition-all relative flex items-center gap-2 ${
              activeTab === 'logs'
                ? 'text-sky-400'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <AppIcon name="logs" category="diagnostic" size={18} />
            {t('settings.tab.logs')}
            {activeTab === 'logs' && (
              <motion.div
                layoutId="activeTab"
                className="absolute bottom-0 left-0 right-0 h-0.5 bg-sky-400"
                initial={false}
                transition={{ type: 'spring', stiffness: 500, damping: 30 }}
              />
            )}
          </button>
        </div>
        {/* Submenü Allgemein (nur bei aktivem Tab) */}
        {activeTab === 'general' && (
          <div className="flex flex-wrap gap-2 border-b border-slate-700 pb-3 mb-3">
            <button
              onClick={() => setGeneralSubTab('init')}
              className={`px-3 py-1.5 rounded text-sm font-medium transition-colors ${
                generalSubTab === 'init'
                  ? 'bg-sky-600 text-white'
                  : 'bg-slate-700/60 text-slate-300 hover:bg-slate-700 hover:text-white'
              }`}
            >
              {t('settings.general.subtab.init')}
            </button>
            <button
              onClick={() => setGeneralSubTab('network')}
              className={`px-3 py-1.5 rounded text-sm font-medium transition-colors ${
                generalSubTab === 'network'
                  ? 'bg-sky-600 text-white'
                  : 'bg-slate-700/60 text-slate-300 hover:bg-slate-700 hover:text-white'
              }`}
            >
              {t('settings.general.subtab.network')}
            </button>
            {(advancedSettings) && (
              <>
                <button
                  onClick={() => setGeneralSubTab('basic')}
                  className={`px-3 py-1.5 rounded text-sm font-medium transition-colors ${
                    generalSubTab === 'basic'
                      ? 'bg-sky-600 text-white'
                      : 'bg-slate-700/60 text-slate-300 hover:bg-slate-700 hover:text-white'
                  }`}
                >
                  {t('settings.general.subtab.basic')}
                </button>
                <button
                  onClick={() => setGeneralSubTab('screenshots')}
                  className={`px-3 py-1.5 rounded text-sm font-medium transition-colors ${
                    generalSubTab === 'screenshots'
                      ? 'bg-sky-600 text-white'
                      : 'bg-slate-700/60 text-slate-300 hover:bg-slate-700 hover:text-white'
                  }`}
                >
                  {t('settings.general.subtab.screenshots')}
                </button>
              </>
            )}
          </div>
        )}
        {activeTab === 'general' && (
          <label className="flex items-center gap-2 mb-3 text-sm text-slate-400 cursor-pointer">
            <input
              type="checkbox"
              checked={advancedSettings}
              onChange={(e) => {
                const v = e.target.checked
                setAdvancedSettings(v)
                try { localStorage.setItem(ADVANCED_SETTINGS_KEY, v ? '1' : '0') } catch { /* ignore */ }
              }}
              className="rounded border-slate-600 bg-slate-700 text-sky-500 focus:ring-sky-500"
            />
            {t('settings.general.advancedToggle')}
          </label>
        )}
      </motion.div>

      {/* Tab Content */}
      <motion.div
        key={activeTab}
        initial={{ opacity: 0, x: -20 }}
        animate={{ opacity: 1, x: 0 }}
        exit={{ opacity: 0, x: 20 }}
        transition={{ duration: 0.2 }}
      >
        {activeTab === 'general' && (
          <div className="min-h-[280px]">
            {generalSubTab === 'init' && (
        <>
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="card">
          <h3 className="text-lg font-bold text-white mb-2">{t('settings.experience.title')}</h3>
          <p className="text-sm text-slate-400 mb-3">
            {t('settings.experience.description')}
          </p>
          <div className="flex flex-wrap gap-2">
            {(['beginner', 'advanced', 'developer'] as const).map((level) => (
              <button
                key={level}
                type="button"
                disabled={experienceLevelSaving}
                onClick={() => setExperienceLevel(level)}
                className={`px-4 py-2 rounded-lg font-medium text-sm transition-colors ${
                  experienceLevel === level
                    ? 'bg-sky-600 text-white'
                    : 'bg-slate-700/60 text-slate-300 hover:bg-slate-700 hover:text-white'
                } disabled:opacity-50 disabled:cursor-not-allowed`}
              >
                {level === 'beginner' ? t('settings.experience.beginner') : level === 'advanced' ? t('settings.experience.advanced') : t('settings.experience.developer')}
              </button>
            ))}
          </div>
        </motion.div>
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="card">
          <h3 className="text-lg font-bold text-white mb-2">{t('settings.language.label')}</h3>
          <p className="text-sm text-slate-400 mb-3">{t('settings.language.hint')}</p>
          <AppLanguageSwitcher variant="settings" showActiveLabel />
        </motion.div>
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="card">
          <h3 className="text-lg font-bold text-white mb-3">{t('settings.serverConnection.title')}</h3>
          <p className="text-sm text-slate-400 mb-3">
            {t('settings.serverConnection.description')}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="url"
              value={apiBaseUrl}
              onChange={(e) => setApiBaseUrl(e.target.value)}
              placeholder="http://127.0.0.1:8000"
              className="flex-1 min-w-[200px] px-3 py-2 bg-slate-800 border border-slate-600 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-sky-500 focus:border-sky-500"
            />
            <button
              type="button"
              onClick={() => saveApiBaseUrl(apiBaseUrl)}
              className="px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white rounded-lg font-medium text-sm"
            >
              {t('settings.serverConnection.apply')}
            </button>
            <button
              type="button"
              onClick={() => {
                resetApiBaseToDefault()
                setApiBaseUrl(getDefaultApiBase())
                if (typeof window !== 'undefined') {
                  window.dispatchEvent(new CustomEvent('pi-installer-api-base-changed'))
                }
                toast.success(t('settings.toast.serverUrlReset'))
              }}
              className="px-3 py-2 text-slate-400 hover:text-white text-sm"
            >
              {t('settings.serverConnection.resetDefault')}
            </button>
          </div>
        </motion.div>
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="card">
          <h3 className="text-lg font-bold text-white mb-3">{t('settings.initSetup.title')}</h3>
          {!initStatus ? (
            <div className="text-sm text-slate-400">{t('settings.initSetup.loading')}</div>
          ) : (
            <div className="space-y-2 text-sm text-slate-200">
              <div>
                <span className="text-slate-400">{t('settings.initSetup.deviceId')}:</span> <span className="font-semibold">{initStatus.device_id}</span>
              </div>
              <div>
                <span className="text-slate-400">{t('settings.initSetup.config')}:</span> <span className="font-mono text-xs">{initStatus.config_path}</span>
              </div>
              <div>
                <span className="text-slate-400">{t('settings.initSetup.firstRun')}:</span>{' '}
                <span className={initStatus.first_run ? 'text-yellow-300 font-semibold' : 'text-green-300 font-semibold'}>
                  {initStatus.first_run ? t('settings.initSetup.yes') : t('settings.initSetup.no')}
                </span>
              </div>
              <div>
                <span className="text-slate-400">{t('settings.initSetup.deviceMatch')}:</span>{' '}
                <span className={initStatus.matched_device ? 'text-green-300 font-semibold' : 'text-yellow-300 font-semibold'}>
                  {initStatus.matched_device ? t('settings.initSetup.yes') : t('settings.initSetup.no')}
                </span>
              </div>
              <button onClick={loadAll} className="mt-2 px-3 py-2 bg-slate-700/60 hover:bg-slate-700 text-white rounded-lg">
                {t('settings.initSetup.reload')}
              </button>
            </div>
          )}
        </motion.div>
        </>
            )}

            {generalSubTab === 'network' && (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="card">
          <h3 className="text-lg font-bold text-white mb-3">{t('settings.networkAccess.title')}</h3>
          {settings && (
            <div className="space-y-3 p-3 bg-slate-800/50 rounded-lg border border-slate-600 mb-4">
              <div className="flex flex-wrap items-center gap-3 gap-y-2">
                <label className="flex items-center gap-2 cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={!!settings?.network?.remote_access_disabled}
                    onChange={(e) => {
                      const checked = e.target.checked
                      const next = { ...settings, network: { ...(settings?.network || {}), remote_access_disabled: checked } }
                      setSettings(next)
                      saveWith(next)
                    }}
                    disabled={saving}
                    className="w-5 h-5 shrink-0 accent-amber-500"
                  />
                  <span className="text-white whitespace-nowrap">{t('settings.networkAccess.disableRemote')}</span>
                  {saving && <span className="text-sm text-slate-400">…</span>}
                </label>
                <button
                  type="button"
                  onClick={triggerReboot}
                  disabled={rebooting}
                  className="ml-auto px-4 py-2 bg-red-600 hover:bg-red-500 text-white rounded-lg font-medium text-sm shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {rebooting ? '…' : t('settings.networkAccess.reboot')}
                </button>
              </div>
              <p className="text-xs text-slate-500">
                {t('pages.settings.network.restartNote')}{' '}
                {isRaspberryPi && setCurrentPage ? (
                  <>{t('pages.settings.network.bootTargetIn')}{' '}
                    <button
                      type="button"
                      onClick={() => setCurrentPage('raspberry-pi-config')}
                      className="text-sky-400 hover:text-sky-300 hover:underline focus:outline-none focus:ring-1 focus:ring-sky-400 rounded"
                    >
                      Raspberry Pi Config
                    </button>
                    {' '}{t('pages.settings.network.orVia')}{' '}</>
                ) : isRaspberryPi && !setCurrentPage ? (
                  <>{t('pages.settings.network.bootTargetIn')} <span className="text-slate-400">Raspberry Pi Config</span> {t('pages.settings.network.orVia')}{' '}</>
                ) : (
                  <>{t('pages.settings.network.bootTargetWith')}{' '}</>
                )}
                <code className="text-slate-400">systemctl set-default</code> {t('pages.settings.network.setSuffix')}
              </p>
            </div>
          )}
          {loadingNetwork ? (
            <div className="text-sm text-slate-400">{t('pages.settings.loading')}</div>
          ) : networkInfo?.status === 'error' ? (
            <div className="space-y-3 text-sm">
              <div className="p-3 bg-red-900/20 rounded-lg border border-red-800/50 text-red-200">
                {networkInfo.message ?? t('pages.settings.network.infoLoadFailed')}
              </div>
              <button
                onClick={loadNetworkInfo}
                className="px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg"
              >
                {t('pages.settings.network.reload')}
              </button>
            </div>
          ) : !networkInfo ? (
            <div className="text-sm text-slate-400">{t('pages.settings.loading')}</div>
          ) : (
            <div className="space-y-3 text-sm">
              <div className="p-3 bg-slate-800/50 rounded-lg border border-slate-600">
                <div className="text-xs text-slate-400 mb-2">{t('pages.settings.network.frontendReachable')}</div>
                {networkInfo?.ips && networkInfo.ips.length > 0 ? (
                  <div className="space-y-1">
                    {networkInfo.ips.map((ip, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <code className="px-2 py-1 bg-slate-900/70 rounded text-sky-300 font-mono text-xs">
                          http://{ip}:{networkInfo.frontend_port ?? 3001}
                        </code>
                        <button
                          onClick={() => {
                            navigator.clipboard.writeText(`http://${ip}:${networkInfo.frontend_port ?? 3001}`)
                            toast.success(t('pages.settings.toast.urlCopied'))
                          }}
                          className="text-xs text-slate-400 hover:text-sky-400"
                        >
                          {t('pages.settings.network.copy')}
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-slate-400">
                    {t('pages.settings.network.noIps')}
                    <span className="block mt-1 text-amber-400/90">{t('pages.settings.network.zeroNotReachable')}</span>
                  </div>
                )}
                {networkInfo?.hostname && networkInfo.hostname !== 'unknown' && (
                  <div className="mt-2 text-xs text-slate-500">
                    {t('pages.settings.network.hostname')}: <span className="text-slate-300">{networkInfo.hostname}</span>
                  </div>
                )}
                <div className="mt-3 text-xs text-slate-500">
                  <div>{t('pages.settings.network.serverApiPort', { port: networkInfo?.backend_port ?? 8000 })}</div>
                  <div className="mt-1">
                    {t('pages.settings.network.openOnOthers')}
                    <span className="block mt-1 text-amber-400/90">{t('pages.settings.network.dontUseZero')}</span>
                    {settings?.network?.remote_access_disabled && (
                      <span className="block mt-1 text-amber-400/90">{t('pages.settings.network.remoteDisabledNote')}</span>
                    )}
                  </div>
                </div>
              </div>
              <button
                onClick={loadNetworkInfo}
                className="text-xs text-slate-400 hover:text-sky-400"
              >
                {t('pages.settings.network.refresh')}
              </button>

              <div className="mt-4 p-3 bg-amber-900/20 rounded-lg border border-amber-700/50">
                <div className="text-sm font-semibold text-amber-200 mb-2">{t('pages.settings.network.firewallTitle')}</div>
                <p className="text-xs text-slate-300 mb-2">
                  {t('pages.settings.network.firewallHint')}
                </p>
                <p className="text-xs text-slate-400 mb-2">{t('pages.settings.network.runOnPi')}</p>
                <code className="block text-xs text-sky-300 font-mono bg-slate-900/70 p-2 rounded mb-2 overflow-x-auto">
                  sudo ufw allow 3001/tcp<br />
                  sudo ufw allow 8000/tcp<br />
                  sudo ufw allow 80/tcp
                </code>
                <p className="text-xs text-slate-400">
                  {t('pages.settings.network.orPrefix')} <code className="text-sky-300">sudo ./scripts/open-firewall-pi-installer.sh</code> {t('pages.settings.network.inProjectFolder')}
                </p>
                <p className="text-xs text-slate-400 mt-2">
                  {t('pages.settings.network.checkPrefix')} <code className="text-sky-300">ss -tlnp | grep -E &apos;3001|8000&apos;</code> {t('pages.settings.network.checkShould')} <code className="text-sky-300">0.0.0.0</code> {t('pages.settings.network.checkShow')}
                </p>
              </div>
            </div>
          )}
        </motion.div>
            )}

            {generalSubTab === 'basic' && (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="card">
          <h3 className="text-lg font-bold text-white mb-3">{t('settings.general.subtab.basic')}</h3>
          {!settings ? (
            <div className="text-sm text-slate-400">{t('pages.settings.loading')}</div>
          ) : (
            <div className="space-y-4 text-sm">
              <div>
                <div className="text-xs text-slate-400 mb-1">{t('pages.settings.basic.language')}</div>
                <select
                  value={settings.ui?.language ?? 'de'}
                  onChange={(e) => setSettings((s: any) => ({ ...s, ui: { ...(s.ui || {}), language: e.target.value } }))}
                  className="w-full bg-slate-900/50 border border-slate-600 rounded-lg px-3 py-2 text-white"
                >
                  <option value="de">Deutsch</option>
                  <option value="en">English</option>
                </select>
              </div>

              <div>
                <div className="text-xs text-slate-400 mb-1">{t('pages.settings.basic.defaultBackupTarget')}</div>
                <input
                  value={settings.backup?.default_dir ?? '/mnt/setuphelfer/backups'}
                  onChange={(e) => setSettings((s: any) => ({ ...s, backup: { ...(s.backup || {}), default_dir: e.target.value } }))}
                  className="w-full bg-slate-900/50 border border-slate-600 rounded-lg px-3 py-2 text-white"
                  placeholder="/mnt/setuphelfer/backups"
                />
                <div className="text-xs text-slate-500 mt-1">{t('pages.settings.basic.mustBeUnder')}</div>
              </div>

              <div>
                <div className="text-xs text-slate-400 mb-1">{t('pages.settings.basic.loggingLevel')}</div>
                <select
                  value={settings.logging?.level ?? 'INFO'}
                  onChange={(e) => setSettings((s: any) => ({ ...s, logging: { ...(s.logging || {}), level: e.target.value } }))}
                  className="w-full bg-slate-900/50 border border-slate-600 rounded-lg px-3 py-2 text-white"
                >
                  <option value="DEBUG">DEBUG</option>
                  <option value="INFO">INFO</option>
                  <option value="WARNING">WARNING</option>
                  <option value="ERROR">ERROR</option>
                </select>
              </div>

              <div>
                <div className="text-xs text-slate-400 mb-1">{t('pages.settings.basic.logRetention')}</div>
                <input
                  type="number"
                  min="1"
                  max="365"
                  value={settings.logging?.retention_days ?? 30}
                  onChange={(e) => setSettings((s: any) => ({ ...s, logging: { ...(s.logging || {}), retention_days: parseInt(e.target.value) || 30 } }))}
                  className="w-full bg-slate-900/50 border border-slate-600 rounded-lg px-3 py-2 text-white"
                  placeholder="30"
                />
                <div className="text-xs text-slate-500 mt-1">
                  {t('pages.settings.basic.logRetentionHint')}
                </div>
              </div>

              <button
                onClick={save}
                disabled={saving}
                className="w-full px-3 py-2 bg-sky-600 hover:bg-sky-500 text-white rounded-lg disabled:opacity-50"
              >
                {saving ? t('pages.settings.savingWithIcon') : t('pages.settings.save')}
              </button>
            </div>
          )}
        </motion.div>
            )}

            {generalSubTab === 'screenshots' && (
              <ScreenshotDocCard setCurrentPage={setCurrentPage} />
            )}
          </div>
        )}


        {activeTab === 'notifications' && (
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="card space-y-4">
            <h3 className="text-lg font-bold text-white flex items-center gap-2">
              <Mail className="text-sky-400" />
              {t('pages.settings.tab.notifications')}
            </h3>
            <p className="text-sm text-slate-400">
              {t('pages.settings.notif.description')}
            </p>
            {!emailNotif ? (
              <div className="text-sm text-slate-400">{t('pages.settings.loading')}</div>
            ) : (
              <motion.div className="space-y-4">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={emailNotif.enabled}
                    onChange={(e) => setEmailNotif({ ...emailNotif, enabled: e.target.checked })}
                    className="w-5 h-5 accent-sky-500"
                  />
                  <span className="text-white">{t('pages.settings.notif.onSuccess')}</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={emailNotif.on_backup_failure}
                    onChange={(e) => setEmailNotif({ ...emailNotif, on_backup_failure: e.target.checked })}
                    className="w-5 h-5 accent-rose-500"
                  />
                  <span className="text-white">{t('pages.settings.notif.onFailure')}</span>
                </label>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <div className="text-xs text-slate-400 mb-1">{t('pages.settings.notif.recipient')}</div>
                    <input
                      type="email"
                      value={emailNotif.email_to}
                      onChange={(e) => setEmailNotif({ ...emailNotif, email_to: e.target.value })}
                      className="w-full bg-slate-900/50 border border-slate-600 rounded-lg px-3 py-2 text-white"
                    />
                  </div>
                  <div>
                    <div className="text-xs text-slate-400 mb-1">{t('pages.settings.notif.sender')}</div>
                    <input
                      type="email"
                      value={emailNotif.email_from}
                      onChange={(e) => setEmailNotif({ ...emailNotif, email_from: e.target.value })}
                      className="w-full bg-slate-900/50 border border-slate-600 rounded-lg px-3 py-2 text-white"
                    />
                  </div>
                  <div>
                    <div className="text-xs text-slate-400 mb-1">{t('pages.settings.notif.smtpHost')}</div>
                    <input
                      value={emailNotif.smtp_host}
                      onChange={(e) => setEmailNotif({ ...emailNotif, smtp_host: e.target.value })}
                      placeholder="smtp.gmail.com"
                      className="w-full bg-slate-900/50 border border-slate-600 rounded-lg px-3 py-2 text-white"
                    />
                  </div>
                  <div>
                    <div className="text-xs text-slate-400 mb-1">{t('pages.settings.notif.smtpPort')}</div>
                    <input
                      type="number"
                      min={1}
                      max={65535}
                      value={emailNotif.smtp_port}
                      onChange={(e) =>
                        setEmailNotif({ ...emailNotif, smtp_port: parseInt(e.target.value, 10) || 587 })
                      }
                      className="w-full bg-slate-900/50 border border-slate-600 rounded-lg px-3 py-2 text-white"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <div className="text-xs text-slate-400 mb-1">{t('pages.settings.notif.smtpUser')}</div>
                    <input
                      type="email"
                      value={emailNotif.smtp_username}
                      onChange={(e) => setEmailNotif({ ...emailNotif, smtp_username: e.target.value })}
                      className="w-full bg-slate-900/50 border border-slate-600 rounded-lg px-3 py-2 text-white"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <div className="text-xs text-slate-400 mb-1">{t('pages.settings.notif.smtpPassword')}</div>
                    <input
                      type="password"
                      value={emailNotifPassword}
                      onChange={(e) => setEmailNotifPassword(e.target.value)}
                      placeholder={t('pages.settings.notif.passwordPlaceholder')}
                      autoComplete="new-password"
                      className="w-full bg-slate-900/50 border border-slate-600 rounded-lg px-3 py-2 text-white"
                    />
                    <p className="text-xs text-slate-500 mt-1">
                      {t('pages.settings.notif.passwordStored', { value: emailNotif.smtp_password_set ? t('pages.settings.yes') : t('pages.settings.no') })}
                    </p>
                  </div>
                </div>
                <div className="sm:col-span-2">
                  <div className="text-xs text-slate-400 mb-1">{t('pages.settings.notif.encryption')}</div>
                  <select
                    value={emailNotif.smtp_security}
                    onChange={(e) => {
                      const mode = e.target.value as SmtpSecurityMode
                      const updates: Partial<EmailNotificationSettings> = {
                        smtp_security: mode,
                        smtp_starttls: mode === 'starttls',
                      }
                      if (mode === 'ssl' && (emailNotif.smtp_port === 587 || !emailNotif.smtp_port)) {
                        updates.smtp_port = 465
                      }
                      if (mode === 'starttls' && emailNotif.smtp_port === 465) {
                        updates.smtp_port = 587
                      }
                      setEmailNotif({ ...emailNotif, ...updates })
                    }}
                    className="w-full bg-slate-900/50 border border-slate-600 rounded-lg px-3 py-2 text-white"
                  >
                    <option value="ssl">{t('pages.settings.notif.sslDirect')}</option>
                    <option value="starttls">{t('pages.settings.notif.starttls')}</option>
                    <option value="none">{t('pages.settings.notif.noEncryption')}</option>
                  </select>
                  <p className="text-xs text-slate-500 mt-1">
                    {t('pages.settings.notif.portHint')}
                  </p>
                </div>
                {emailNotif.last_test_status && emailNotif.last_test_status !== 'unknown' && (
                  <p className="text-sm text-slate-400">
                    {t('pages.settings.notif.lastTest')}{' '}
                    <span className={emailNotif.last_test_status === 'sent' ? 'text-green-400' : 'text-red-300'}>
                      {emailNotif.last_test_status}
                      {emailNotif.last_test_error_class ? ` (${emailNotif.last_test_error_class})` : ''}
                    </span>
                  </p>
                )}
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={saveEmailNotificationSettings}
                    disabled={savingEmailNotif}
                    className="px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white rounded-lg text-sm disabled:opacity-50"
                  >
                    {savingEmailNotif ? t('pages.settings.saving') : t('pages.settings.save')}
                  </button>
                  <button
                    type="button"
                    onClick={testEmailNotification}
                    disabled={testingEmailNotif || !emailNotif.enabled}
                    className="px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg text-sm disabled:opacity-50 flex items-center gap-2"
                  >
                    {testingEmailNotif ? <RefreshCw size={16} className="animate-spin" /> : <Mail size={16} />}
                    {t('pages.settings.notif.sendTest')}
                  </button>
                </div>
              </motion.div>
            )}
          </motion.div>
        )}

        {activeTab === 'cloud' && (
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="card">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-bold text-white flex items-center gap-2">
            <Cloud className="text-sky-400" />
            {t('pages.settings.cloud.title')}
          </h3>
          <button
            onClick={loadCloudQuota}
            disabled={loadingQuota || !backupSettings?.cloud?.enabled}
            className="px-3 py-2 bg-slate-700/60 hover:bg-slate-700 text-white rounded-lg text-sm disabled:opacity-50 flex items-center gap-2"
          >
            <RefreshCw size={16} className={loadingQuota ? 'animate-spin' : ''} />
            {t('pages.settings.cloud.refreshQuota')}
          </button>
        </div>

        {!backupSettings ? (
          <div className="text-sm text-slate-400">{t('pages.settings.cloud.loadingSettings')}</div>
        ) : (
          <div className="space-y-4">
            {/* Provider-Auswahl */}
            <div>
              <div className="text-xs text-slate-400 mb-2">{t('pages.settings.cloud.provider')}</div>
              <select
                value={backupSettings.cloud?.provider || 'seafile_webdav'}
                onChange={(e) =>
                  setBackupSettings((s: any) => ({
                    ...s,
                    cloud: { ...(s.cloud || {}), provider: e.target.value },
                  }))
                }
                className="w-full bg-slate-900/50 border border-slate-600 rounded-lg px-3 py-2 text-white"
              >
                <option value="seafile_webdav">WebDAV (Seafile)</option>
                <option value="webdav">{t('pages.settings.cloud.webdavGeneral')}</option>
                <option value="nextcloud_webdav">WebDAV (Nextcloud)</option>
                <option value="s3">Amazon S3</option>
                <option value="s3_compatible">{t('pages.settings.cloud.s3Compatible')}</option>
                <option value="google_cloud">Google Cloud Storage</option>
                <option value="azure">Azure Blob Storage</option>
              </select>
            </div>

            {/* Aktivierung */}
            <label className="flex items-center gap-3 p-3 bg-slate-900/40 border border-slate-700 rounded-lg cursor-pointer">
              <input
                type="checkbox"
                checked={!!backupSettings.cloud?.enabled}
                onChange={(e) =>
                  setBackupSettings((s: any) => ({
                    ...s,
                    cloud: { ...(s.cloud || {}), enabled: e.target.checked },
                  }))
                }
                className="w-5 h-5 accent-sky-500"
              />
              <div>
                <div className="font-semibold text-white">{t('pages.settings.cloud.enableUpload')}</div>
                <div className="text-xs text-slate-400">{t('pages.settings.cloud.enableUploadHint')}</div>
              </div>
            </label>

            {/* WebDAV Einstellungen */}
            {backupSettings.cloud?.provider?.includes('webdav') && (
              <div className="space-y-3 p-4 bg-slate-900/40 border border-slate-700 rounded-lg">
                <div>
                  <div className="text-xs text-slate-400 mb-1">WebDAV URL</div>
                  <input
                    value={backupSettings.cloud?.webdav_url ?? ''}
                    onChange={(e) =>
                      setBackupSettings((s: any) => ({
                        ...s,
                        cloud: { ...(s.cloud || {}), webdav_url: e.target.value },
                      }))
                    }
                    className="w-full bg-slate-800/50 border border-slate-600 rounded-lg px-3 py-2 text-white"
                    placeholder="https://.../seafdav/MeineBibliothek/Backups"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <div className="text-xs text-slate-400 mb-1">{t('pages.settings.cloud.username')}</div>
                    <input
                      value={backupSettings.cloud?.username ?? ''}
                      onChange={(e) =>
                        setBackupSettings((s: any) => ({
                          ...s,
                          cloud: { ...(s.cloud || {}), username: e.target.value },
                        }))
                      }
                      className="w-full bg-slate-800/50 border border-slate-600 rounded-lg px-3 py-2 text-white"
                      placeholder={t('pages.settings.cloud.username')}
                    />
                  </div>
                  <div>
                    <div className="text-xs text-slate-400 mb-1">{t('pages.settings.cloud.passwordToken')}</div>
                    <input
                      type="password"
                      value={backupSettings.cloud?.password ?? ''}
                      onChange={(e) =>
                        setBackupSettings((s: any) => ({
                          ...s,
                          cloud: { ...(s.cloud || {}), password: e.target.value },
                        }))
                      }
                      className="w-full bg-slate-800/50 border border-slate-600 rounded-lg px-3 py-2 text-white"
                      placeholder={t('pages.settings.cloud.passwordToken')}
                    />
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-400 mb-1">{t('pages.settings.cloud.remoteSubfolder')}</div>
                  <input
                    value={backupSettings.cloud?.remote_path ?? ''}
                    onChange={(e) =>
                      setBackupSettings((s: any) => ({
                        ...s,
                        cloud: { ...(s.cloud || {}), remote_path: e.target.value },
                      }))
                    }
                    className="w-full bg-slate-800/50 border border-slate-600 rounded-lg px-3 py-2 text-white"
                    placeholder="Backups"
                  />
                </div>
              </div>
            )}

            {/* S3 Einstellungen */}
            {backupSettings.cloud?.provider === 's3' || backupSettings.cloud?.provider === 's3_compatible' ? (
              <div className="space-y-3 p-4 bg-slate-900/40 border border-slate-700 rounded-lg">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <div className="text-xs text-slate-400 mb-1">Bucket</div>
                    <input
                      value={backupSettings.cloud?.bucket ?? ''}
                      onChange={(e) =>
                        setBackupSettings((s: any) => ({
                          ...s,
                          cloud: { ...(s.cloud || {}), bucket: e.target.value },
                        }))
                      }
                      className="w-full bg-slate-800/50 border border-slate-600 rounded-lg px-3 py-2 text-white"
                      placeholder="my-backup-bucket"
                    />
                  </div>
                  <div>
                    <div className="text-xs text-slate-400 mb-1">Region</div>
                    <input
                      value={backupSettings.cloud?.region ?? 'us-east-1'}
                      onChange={(e) =>
                        setBackupSettings((s: any) => ({
                          ...s,
                          cloud: { ...(s.cloud || {}), region: e.target.value },
                        }))
                      }
                      className="w-full bg-slate-800/50 border border-slate-600 rounded-lg px-3 py-2 text-white"
                      placeholder="us-east-1"
                    />
                  </div>
                </div>
                {backupSettings.cloud?.provider === 's3_compatible' && (
                  <div>
                    <div className="text-xs text-slate-400 mb-1">{t('pages.settings.cloud.endpointUrl')}</div>
                    <input
                      value={backupSettings.cloud?.endpoint_url ?? ''}
                      onChange={(e) =>
                        setBackupSettings((s: any) => ({
                          ...s,
                          cloud: { ...(s.cloud || {}), endpoint_url: e.target.value },
                        }))
                      }
                      className="w-full bg-slate-800/50 border border-slate-600 rounded-lg px-3 py-2 text-white"
                      placeholder="https://minio.example.com"
                    />
                  </div>
                )}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <div className="text-xs text-slate-400 mb-1">Access Key ID</div>
                    <input
                      type="password"
                      value={backupSettings.cloud?.access_key_id ?? ''}
                      onChange={(e) =>
                        setBackupSettings((s: any) => ({
                          ...s,
                          cloud: { ...(s.cloud || {}), access_key_id: e.target.value },
                        }))
                      }
                      className="w-full bg-slate-800/50 border border-slate-600 rounded-lg px-3 py-2 text-white"
                      placeholder="Access Key"
                    />
                  </div>
                  <div>
                    <div className="text-xs text-slate-400 mb-1">Secret Access Key</div>
                    <input
                      type="password"
                      value={backupSettings.cloud?.secret_access_key ?? ''}
                      onChange={(e) =>
                        setBackupSettings((s: any) => ({
                          ...s,
                          cloud: { ...(s.cloud || {}), secret_access_key: e.target.value },
                        }))
                      }
                      className="w-full bg-slate-800/50 border border-slate-600 rounded-lg px-3 py-2 text-white"
                      placeholder="Secret Key"
                    />
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-400 mb-1">{t('pages.settings.cloud.keyPrefix')}</div>
                  <input
                    value={backupSettings.cloud?.key_prefix ?? ''}
                    onChange={(e) =>
                      setBackupSettings((s: any) => ({
                        ...s,
                        cloud: { ...(s.cloud || {}), key_prefix: e.target.value },
                      }))
                    }
                    className="w-full bg-slate-800/50 border border-slate-600 rounded-lg px-3 py-2 text-white"
                    placeholder="backups/"
                  />
                </div>
              </div>
            ) : null}

            {/* Google Cloud Storage */}
            {backupSettings.cloud?.provider === 'google_cloud' && (
              <div className="space-y-3 p-4 bg-slate-900/40 border border-slate-700 rounded-lg">
                <div>
                  <div className="text-xs text-slate-400 mb-1">Bucket</div>
                  <input
                    value={backupSettings.cloud?.bucket ?? ''}
                    onChange={(e) =>
                      setBackupSettings((s: any) => ({
                        ...s,
                        cloud: { ...(s.cloud || {}), bucket: e.target.value },
                      }))
                    }
                    className="w-full bg-slate-800/50 border border-slate-600 rounded-lg px-3 py-2 text-white"
                    placeholder="my-backup-bucket"
                  />
                </div>
                <div>
                  <div className="text-xs text-slate-400 mb-1">{t('pages.settings.cloud.serviceAccountFile')}</div>
                  <input
                    value={backupSettings.cloud?.service_account_file ?? ''}
                    onChange={(e) =>
                      setBackupSettings((s: any) => ({
                        ...s,
                        cloud: { ...(s.cloud || {}), service_account_file: e.target.value },
                      }))
                    }
                    className="w-full bg-slate-800/50 border border-slate-600 rounded-lg px-3 py-2 text-white"
                    placeholder="/path/to/service-account.json"
                  />
                </div>
                <div>
                  <div className="text-xs text-slate-400 mb-1">{t('pages.settings.cloud.keyPrefix')}</div>
                  <input
                    value={backupSettings.cloud?.key_prefix ?? ''}
                    onChange={(e) =>
                      setBackupSettings((s: any) => ({
                        ...s,
                        cloud: { ...(s.cloud || {}), key_prefix: e.target.value },
                      }))
                    }
                    className="w-full bg-slate-800/50 border border-slate-600 rounded-lg px-3 py-2 text-white"
                    placeholder="backups/"
                  />
                </div>
              </div>
            )}

            {/* Azure Blob Storage */}
            {backupSettings.cloud?.provider === 'azure' && (
              <div className="space-y-3 p-4 bg-slate-900/40 border border-slate-700 rounded-lg">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <div className="text-xs text-slate-400 mb-1">Account Name</div>
                    <input
                      value={backupSettings.cloud?.account_name ?? ''}
                      onChange={(e) =>
                        setBackupSettings((s: any) => ({
                          ...s,
                          cloud: { ...(s.cloud || {}), account_name: e.target.value },
                        }))
                      }
                      className="w-full bg-slate-800/50 border border-slate-600 rounded-lg px-3 py-2 text-white"
                      placeholder="storageaccount"
                    />
                  </div>
                  <div>
                    <div className="text-xs text-slate-400 mb-1">Container</div>
                    <input
                      value={backupSettings.cloud?.container ?? ''}
                      onChange={(e) =>
                        setBackupSettings((s: any) => ({
                          ...s,
                          cloud: { ...(s.cloud || {}), container: e.target.value },
                        }))
                      }
                      className="w-full bg-slate-800/50 border border-slate-600 rounded-lg px-3 py-2 text-white"
                      placeholder="backups"
                    />
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-400 mb-1">Account Key</div>
                  <input
                    type="password"
                    value={backupSettings.cloud?.account_key ?? ''}
                    onChange={(e) =>
                      setBackupSettings((s: any) => ({
                        ...s,
                        cloud: { ...(s.cloud || {}), account_key: e.target.value },
                      }))
                    }
                    className="w-full bg-slate-800/50 border border-slate-600 rounded-lg px-3 py-2 text-white"
                    placeholder="Account Key"
                  />
                </div>
                <div>
                  <div className="text-xs text-slate-400 mb-1">{t('pages.settings.cloud.keyPrefix')}</div>
                  <input
                    value={backupSettings.cloud?.key_prefix ?? ''}
                    onChange={(e) =>
                      setBackupSettings((s: any) => ({
                        ...s,
                        cloud: { ...(s.cloud || {}), key_prefix: e.target.value },
                      }))
                    }
                    className="w-full bg-slate-800/50 border border-slate-600 rounded-lg px-3 py-2 text-white"
                    placeholder="backups/"
                  />
                </div>
              </div>
            )}

            {/* Quota-Anzeige */}
            {backupSettings.cloud?.enabled && cloudQuota && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="p-4 bg-sky-900/20 border border-sky-700/40 rounded-lg"
              >
                <div className="flex items-center justify-between mb-2">
                  <div className="text-sm font-semibold text-white">{t('pages.settings.cloud.storage')}</div>
                  {cloudQuota.used_percent !== null && (
                    <div className={`text-sm font-semibold ${cloudQuota.used_percent > 90 ? 'text-red-300' : cloudQuota.used_percent > 75 ? 'text-yellow-300' : 'text-green-300'}`}>
                      {t('pages.settings.cloud.usedPercent', { percent: cloudQuota.used_percent })}
                    </div>
                  )}
                </div>
                {cloudQuota.used_percent !== null && (
                  <div className="mb-2 h-2 bg-slate-700 rounded-full overflow-hidden">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${cloudQuota.used_percent}%` }}
                      transition={{ duration: 0.5 }}
                      className={`h-full ${
                        cloudQuota.used_percent > 90 ? 'bg-red-500' : cloudQuota.used_percent > 75 ? 'bg-yellow-500' : 'bg-green-500'
                      }`}
                    />
                  </div>
                )}
                <div className="grid grid-cols-3 gap-3 text-xs">
                  {cloudQuota.used_human && (
                    <div>
                      <div className="text-slate-400">{t('pages.settings.cloud.used')}</div>
                      <div className="text-white font-semibold">{cloudQuota.used_human}</div>
                    </div>
                  )}
                  {cloudQuota.available_human && (
                    <div>
                      <div className="text-slate-400">{t('pages.settings.cloud.available')}</div>
                      <div className="text-green-300 font-semibold">{cloudQuota.available_human}</div>
                    </div>
                  )}
                  {cloudQuota.total_human && (
                    <div>
                      <div className="text-slate-400">{t('pages.settings.cloud.total')}</div>
                      <div className="text-white font-semibold">{cloudQuota.total_human}</div>
                    </div>
                  )}
                </div>
              </motion.div>
            )}

            {/* Buttons */}
            <div className="flex gap-3">
              <button
                onClick={testCloud}
                disabled={testingCloud || !backupSettings.cloud?.enabled}
                className="flex-1 px-4 py-2 bg-slate-700/60 hover:bg-slate-700 text-white rounded-lg disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {testingCloud ? (
                  <>
                    <RefreshCw size={16} className="animate-spin" />
                    {t('pages.settings.cloud.testing')}
                  </>
                ) : (
                  <>
                    <CheckCircle size={16} />
                    {t('pages.settings.cloud.testConnection')}
                  </>
                )}
              </button>
              <button
                onClick={saveBackupSettings}
                className="flex-1 px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white rounded-lg"
              >
                {t('pages.settings.save')}
              </button>
            </div>
          </div>
        )}
      </motion.div>
        )}

        {activeTab === 'logs' && (
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="card">
            <div className="flex items-center justify-between gap-3 mb-3">
              <h3 className="text-lg font-bold text-white">{t('pages.settings.logs.title')}</h3>
              <button onClick={loadLogs} className="px-3 py-2 bg-slate-700/60 hover:bg-slate-700 text-white rounded-lg">
                {loadingLogs ? t('pages.settings.logs.loadingWithIcon') : t('pages.settings.logs.load')}
              </button>
            </div>
            {logPath && (
              <p className="mb-2 text-sm text-slate-400">
                {t('pages.settings.logs.logFile')} <code className="bg-slate-800 px-1.5 py-0.5 rounded">{logPath}</code>
                {' '}(<code className="text-slate-500">tail -f &#39;{logPath}&#39;</code> {t('pages.settings.logs.inTerminal')})
              </p>
            )}
            <pre className="bg-slate-950/50 border border-slate-700 rounded-lg p-3 text-xs text-slate-200 overflow-auto max-h-96 whitespace-pre-wrap">
              {logs || '—'}
            </pre>
          </motion.div>
        )}
      </motion.div>
    </div>
  )
}

export default SettingsPage
