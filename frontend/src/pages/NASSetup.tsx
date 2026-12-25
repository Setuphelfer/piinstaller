import React, { useState, useEffect, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { HardDrive, Server, Folder, Users, Search, Trash2, FileWarning } from 'lucide-react'
import toast from 'react-hot-toast'
import { fetchApi } from '../api'
import { usePlatform } from '../context/PlatformContext'
import SudoPasswordModal from '../components/SudoPasswordModal'
import { PandaCompanion, PandaRail, type PandaStatus } from '../components/companions'

const NASSetup: React.FC = () => {
  const { t } = useTranslation()
  const { pageSubtitleLabel } = usePlatform()
  const [config, setConfig] = useState({
    nas_type: 'samba',
    enable_samba: false,
    enable_nfs: false,
    enable_ftp: false,
    share_name: 'pi-share',
    share_path: '/mnt/nas',
    enable_guest: false,
    enable_encryption: true,
  })

  const [loading, setLoading] = useState(false)
  const [nasStatus, setNasStatus] = useState<any>(null)
  const [duplicateScanPath, setDuplicateScanPath] = useState(config.share_path)
  const [duplicateBackupPath, setDuplicateBackupPath] = useState(config.share_path + '/duplicate_backup')
  const [excludeSystemCache, setExcludeSystemCache] = useState(true)
  const [duplicateResult, setDuplicateResult] = useState<{ groups: { files: string[]; count: number }[]; total_duplicates: number; total_groups: number } | null>(null)
  const [loadingDuplicates, setLoadingDuplicates] = useState(false)
  const [duplicateSudoOpen, setDuplicateSudoOpen] = useState(false)
  const [pendingDuplicateAction, setPendingDuplicateAction] = useState<'install' | 'move' | null>(null)

  useEffect(() => {
    loadNasStatus()
  }, [])

  const loadNasStatus = async () => {
    try {
      const response = await fetchApi('/api/nas/status')
      const data = await response.json()
      setNasStatus(data)
      if (data.suggested_scan_path) {
        setDuplicateScanPath(prev => (prev === '/mnt/nas' ? data.suggested_scan_path : prev))
        setDuplicateBackupPath(prev => (prev === '/mnt/nas/duplicate_backup' ? data.suggested_scan_path + '/duplicate_backup' : prev))
      }
    } catch (error) {
      console.error('Fehler beim Laden des NAS-Status:', error)
    }
  }

  const nasTypes = [
    { id: 'samba', label: '📁 Samba/CIFS', desc: t('pages.nas.type.samba.desc') },
    { id: 'nfs', label: '🔗 NFS', desc: t('pages.nas.type.nfs.desc') },
    { id: 'ftp', label: '📤 FTP/SFTP', desc: t('pages.nas.type.ftp.desc') },
  ]

  const runDuplicateInstall = async (sudoPassword: string) => {
    setLoadingDuplicates(true)
    try {
      const r = await fetchApi('/api/nas/duplicates/install', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sudo_password: sudoPassword }),
      })
      const d = await r.json()
        if (d.status === 'success') {
        toast.success(d.message || t('pages.nas.toast.duplicateFinderInstalled'))
        await loadNasStatus()
      } else {
        toast.error(d.message || t('pages.nas.toast.installFailed'))
      }
    } catch (e) {
      toast.error(t('pages.nas.toast.installError'))
    } finally {
      setLoadingDuplicates(false)
      setDuplicateSudoOpen(false)
      setPendingDuplicateAction(null)
    }
  }

  const runDuplicateScan = async () => {
    setLoadingDuplicates(true)
    setDuplicateResult(null)
    try {
      const r = await fetchApi('/api/nas/duplicates/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          path: duplicateScanPath || config.share_path,
          exclude_system_cache: excludeSystemCache,
        }),
      })
      const d = await r.json()
      if (d.status === 'success') {
        setDuplicateResult(d)
        if (d.total_groups === 0) toast.success(t('pages.nas.toast.noDuplicates'))
        else toast.success(t('pages.nas.toast.duplicatesFound', { duplicates: d.total_duplicates, groups: d.total_groups }))
      } else {
        if (d.requires_install) {
          setPendingDuplicateAction('install')
          setDuplicateSudoOpen(true)
        }
        toast.error(d.message || t('pages.nas.toast.scanFailed'))
      }
    } catch (e) {
      toast.error(t('pages.nas.toast.scanError'))
    } finally {
      setLoadingDuplicates(false)
    }
  }

  const runMoveToBackup = async (sudoPassword: string) => {
    if (!duplicateResult?.groups?.length) return
    setLoadingDuplicates(true)
    try {
      const r = await fetchApi('/api/nas/duplicates/move-to-backup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          groups: duplicateResult.groups,
          backup_path: duplicateBackupPath || config.share_path + '/duplicate_backup',
          sudo_password: sudoPassword,
        }),
      })
      const d = await r.json()
      if (d.status === 'success') {
        toast.success(d.message)
        setDuplicateResult(null)
        await runDuplicateScan()
      } else {
        toast.error(d.message || t('pages.nas.toast.moveFailed'))
      }
    } catch (e) {
      toast.error(t('pages.nas.toast.moveError'))
    } finally {
      setLoadingDuplicates(false)
      setDuplicateSudoOpen(false)
      setPendingDuplicateAction(null)
    }
  }

  const handleDuplicateSudoConfirm = async (password: string) => {
    if (pendingDuplicateAction === 'install') await runDuplicateInstall(password)
    else if (pendingDuplicateAction === 'move') await runMoveToBackup(password)
  }

  const applyConfig = async () => {
    const sudoPassword = prompt(t('pages.nas.prompt.sudoPassword'))
    if (!sudoPassword) {
      toast.error(t('pages.nas.toast.sudoRequired'))
      return
    }

    setLoading(true)
    try {
      const response = await fetchApi('/api/nas/configure', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...config,
          sudo_password: sudoPassword,
        }),
      })
      const data = await response.json()

      if (data.status === 'success') {
        toast.success(t('pages.nas.toast.configured'))
        await loadNasStatus()
      } else {
        toast.error(data.message || t('pages.nas.toast.configError'))
      }
    } catch (error) {
      toast.error(t('pages.nas.toast.configError'))
    } finally {
      setLoading(false)
    }
  }

  const nasCompanionStatus = useMemo((): PandaStatus => {
    if (!nasStatus) return 'info'
    const any = !!(
      nasStatus.samba?.installed ||
      nasStatus.nfs?.installed ||
      nasStatus.ftp?.installed
    )
    return any ? 'success' : 'warning'
  }, [nasStatus])

  return (
    <div className="space-y-8 animate-fade-in">
      <div>
        <div className="page-title-category mb-2 inline-flex">
          <h1 className="flex items-center gap-3">
            <HardDrive className="text-purple-500" />
            {t('pages.nas.title')}
          </h1>
        </div>
        <p className="text-slate-400">{t('pages.nas.subtitle', { label: pageSubtitleLabel })}</p>
      </div>

      <PandaRail>
        <PandaCompanion
          type="cloud"
          size="sm"
          surface="dark"
          frame={false}
          showTrafficLight
          trafficLightPosition="bottom-right"
          status={nasCompanionStatus}
          title={t('pages.nas.companion.title')}
          subtitle={t('pages.nas.companion.subtitle')}
        />
      </PandaRail>

      {/* Status */}
      {nasStatus && (
        <div className="card">
          <h2 className="text-2xl font-bold text-white mb-4">{t('pages.nas.status.title')}</h2>
          <div className="grid md:grid-cols-3 gap-4">
            <div className="p-4 bg-slate-800/50 rounded">
              <div className="flex items-center justify-between">
                <span className="text-slate-300">Samba</span>
                {nasStatus.samba?.installed ? (
                  <span className="px-2 py-1 bg-green-900/50 text-green-300 rounded text-xs">{t('pages.nas.status.installed')}</span>
                ) : (
                  <span className="px-2 py-1 bg-red-900/50 text-white rounded text-xs">{t('pages.nas.status.notInstalled')}</span>
                )}
              </div>
            </div>
            <div className="p-4 bg-slate-800/50 rounded">
              <div className="flex items-center justify-between">
                <span className="text-slate-300">NFS</span>
                {nasStatus.nfs?.installed ? (
                  <span className="px-2 py-1 bg-green-900/50 text-green-300 rounded text-xs">{t('pages.nas.status.installed')}</span>
                ) : (
                  <span className="px-2 py-1 bg-red-900/50 text-white rounded text-xs">{t('pages.nas.status.notInstalled')}</span>
                )}
              </div>
            </div>
            <div className="p-4 bg-slate-800/50 rounded">
              <div className="flex items-center justify-between">
                <span className="text-slate-300">FTP</span>
                {nasStatus.ftp?.installed ? (
                  <span className="px-2 py-1 bg-green-900/50 text-green-300 rounded text-xs">{t('pages.nas.status.installed')}</span>
                ) : (
                  <span className="px-2 py-1 bg-red-900/50 text-white rounded text-xs">{t('pages.nas.status.notInstalled')}</span>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* NAS Type Selection */}
      <div className="card">
        <h2 className="text-2xl font-bold text-white mb-4">{t('pages.nas.type.heading')}</h2>
        <div className="grid md:grid-cols-3 gap-4">
          {nasTypes.map((type) => (
            <div
              key={type.id}
              onClick={() => setConfig({ ...config, nas_type: type.id })}
              className={`p-4 rounded-lg border-2 cursor-pointer transition-all ${
                config.nas_type === type.id
                  ? 'bg-sky-600/20 border-sky-500'
                  : 'bg-slate-700/30 border-slate-600 hover:border-slate-500'
              }`}
            >
              <p className="font-bold text-white">{type.label}</p>
              <p className="text-sm text-slate-400 mt-1">{type.desc}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Configuration */}
      <div className="card">
        <h2 className="text-2xl font-bold text-white mb-4">{t('pages.nas.config.heading')}</h2>
        <div className="space-y-4">
          <div>
            <label className="block text-slate-300 mb-2">{t('pages.nas.config.shareName')}</label>
            <input
              type="text"
              value={config.share_name}
              onChange={(e) => setConfig({ ...config, share_name: e.target.value })}
              className="w-full px-4 py-2 bg-slate-800 text-white rounded-lg border border-slate-700"
              placeholder="pi-share"
            />
          </div>
          <div>
            <label className="block text-slate-300 mb-2">{t('pages.nas.config.sharePath')}</label>
            <input
              type="text"
              value={config.share_path}
              onChange={(e) => setConfig({ ...config, share_path: e.target.value })}
              className="w-full px-4 py-2 bg-slate-800 text-white rounded-lg border border-slate-700"
              placeholder="/mnt/nas"
            />
          </div>
          <div className="flex items-center gap-3">
            <input
              type="checkbox"
              checked={config.enable_guest}
              onChange={(e) => setConfig({ ...config, enable_guest: e.target.checked })}
              className="w-5 h-5 accent-sky-600"
            />
            <label className="text-slate-300">{t('pages.nas.config.allowGuest')}</label>
          </div>
          <div className="flex items-center gap-3">
            <input
              type="checkbox"
              checked={config.enable_encryption}
              onChange={(e) => setConfig({ ...config, enable_encryption: e.target.checked })}
              className="w-5 h-5 accent-sky-600"
            />
            <label className="text-slate-300">{t('pages.nas.config.enableEncryption')}</label>
          </div>
        </div>
      </div>

      {/* Duplikate & Aufräumen */}
      <div className="card">
        <h2 className="text-2xl font-bold text-white mb-4 flex items-center gap-2">
          <FileWarning className="text-amber-500" />
          {t('pages.nas.dup.heading')}
        </h2>
        <p className="text-slate-400 text-sm mb-4">
          {t('pages.nas.dup.intro')}
        </p>
        {nasStatus && (
          <div className="flex items-center gap-2 mb-4">
            <span className="text-slate-300">{t('pages.nas.dup.finderLabel')}</span>
            {nasStatus.fdupes?.installed ? (
              <span className="px-2 py-1 bg-green-900/50 text-green-300 rounded text-xs">{t('pages.nas.status.installed')}</span>
            ) : (
              <span className="px-2 py-1 bg-amber-900/50 text-amber-300 rounded text-xs">{t('pages.nas.status.notInstalled')}</span>
            )}
            {!nasStatus.fdupes?.installed && (
              <button
                onClick={() => { setPendingDuplicateAction('install'); setDuplicateSudoOpen(true) }}
                disabled={loadingDuplicates}
                className="px-3 py-1 bg-sky-600 hover:bg-sky-500 text-white rounded text-sm disabled:opacity-50"
              >
                {t('pages.nas.dup.install')}
              </button>
            )}
          </div>
        )}
        <div className="grid md:grid-cols-2 gap-4 mb-4">
          <div>
            <label className="block text-slate-300 mb-1 text-sm">{t('pages.nas.dup.scanPath')}</label>
            <input
              type="text"
              value={duplicateScanPath}
              onChange={(e) => setDuplicateScanPath(e.target.value)}
              className="w-full px-4 py-2 bg-slate-800 text-white rounded-lg border border-slate-700 text-sm"
              placeholder="/mnt/nas"
            />
          </div>
          <div>
            <label className="block text-slate-300 mb-1 text-sm">{t('pages.nas.dup.backupPath')}</label>
            <input
              type="text"
              value={duplicateBackupPath}
              onChange={(e) => setDuplicateBackupPath(e.target.value)}
              className="w-full px-4 py-2 bg-slate-800 text-white rounded-lg border border-slate-700 text-sm"
              placeholder="/mnt/nas/duplicate_backup"
            />
          </div>
        </div>
        <div className="flex items-center gap-2 mb-4">
          <input
            type="checkbox"
            id="exclude-system-cache"
            checked={excludeSystemCache}
            onChange={(e) => setExcludeSystemCache(e.target.checked)}
            className="w-4 h-4 accent-sky-600"
          />
          <label htmlFor="exclude-system-cache" className="text-slate-400 text-sm">
            {t('pages.nas.dup.excludeSystemCache')}
          </label>
        </div>
        <div className="flex flex-wrap gap-3">
          <button
            onClick={runDuplicateScan}
            disabled={loadingDuplicates || !nasStatus?.fdupes?.installed}
            className="px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white rounded-lg text-sm font-medium disabled:opacity-50 flex items-center gap-2"
          >
            <Search size={16} /> {loadingDuplicates ? t('pages.nas.dup.scanning') : t('pages.nas.dup.startScan')}
          </button>
          {duplicateResult && duplicateResult.total_groups > 0 && (
            <button
              onClick={() => { setPendingDuplicateAction('move'); setDuplicateSudoOpen(true) }}
              disabled={loadingDuplicates}
              className="px-4 py-2 bg-amber-600 hover:bg-amber-500 text-white rounded-lg text-sm font-medium disabled:opacity-50 flex items-center gap-2"
            >
              <Trash2 size={16} /> {t('pages.nas.dup.moveToBackup')}
            </button>
          )}
        </div>
        {duplicateResult && duplicateResult.groups && duplicateResult.groups.length > 0 && (
          <div className="mt-4 p-3 bg-slate-800/50 rounded-lg max-h-64 overflow-y-auto">
            <p className="text-slate-400 text-sm mb-2">
              {t('pages.nas.dup.summary', { duplicates: duplicateResult.total_duplicates, groups: duplicateResult.total_groups })}
            </p>
            <ul className="space-y-3 text-xs">
              {duplicateResult.groups.slice(0, 15).map((g: { files: string[] }, i: number) => (
                <li key={i} className="border-l-2 border-slate-600 pl-2">
                  {g.files.map((f: string, j: number) => (
                    <div key={j} className="text-slate-300 font-mono truncate" title={f}>
                      {j === 0 ? '✓ ' : '  '}{f}
                    </div>
                  ))}
                </li>
              ))}
              {duplicateResult.groups.length > 15 && (
                <li className="text-slate-500">{t('pages.nas.dup.moreGroups', { count: duplicateResult.groups.length - 15 })}</li>
              )}
            </ul>
          </div>
        )}
      </div>

      <SudoPasswordModal
        open={duplicateSudoOpen}
        title={t('pages.nas.sudo.title')}
        subtitle={pendingDuplicateAction === 'install' ? t('pages.nas.sudo.subtitleInstall') : t('pages.nas.sudo.subtitleMove')}
        confirmText={t('pages.nas.sudo.confirm')}
        onCancel={() => { setDuplicateSudoOpen(false); setPendingDuplicateAction(null) }}
        onConfirm={handleDuplicateSudoConfirm}
      />

      {/* Apply Button */}
      <div className="flex justify-end">
        <button
          onClick={applyConfig}
          disabled={loading}
          className="px-6 py-3 bg-sky-600 hover:bg-sky-700 text-white rounded-lg font-semibold transition-colors disabled:opacity-50"
        >
          {loading ? t('pages.nas.apply.configuring') : t('pages.nas.apply.button')}
        </button>
      </div>
    </div>
  )
}

export default NASSetup
