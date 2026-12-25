import React, { useState, useEffect, useMemo } from 'react'
import { Code, Package, Database, Terminal } from 'lucide-react'
import toast from 'react-hot-toast'
import { useTranslation, Trans } from 'react-i18next'
import { fetchApi } from '../api'
import { usePlatform } from '../context/PlatformContext'
import { PandaCompanion, PandaRail, type PandaStatus } from '../components/companions'

const DevelopmentEnv: React.FC = () => {
  const { t } = useTranslation()
  const { pageSubtitleLabel } = usePlatform()
  const [config, setConfig] = useState({
    languages: [] as string[],
    databases: [] as string[],
    tools: [] as string[],
    github_token: '',
  })

  const [loading, setLoading] = useState(false)
  const [devenvStatus, setDevenvStatus] = useState<any>(null)

  useEffect(() => {
    loadDevenvStatus()
  }, [])

  const loadDevenvStatus = async () => {
    try {
      const response = await fetchApi('/api/devenv/status')
      const data = await response.json()
      setDevenvStatus(data)
    } catch (error) {
      console.error('Fehler beim Laden des Dev-Status:', error)
    }
  }

  const languages = [
    { id: 'python', label: '🐍 Python', desc: 'Python 3 + pip', docsLink: 'https://docs.python.org/' },
    { id: 'node', label: '⚡ Node.js', desc: 'Node.js + npm/yarn', docsLink: 'https://nodejs.org/docs/' },
    { id: 'go', label: '🔹 Go', descKey: 'pages.devenv.desc.go', docsLink: 'https://go.dev/doc/' },
    { id: 'rust', label: '🦀 Rust', desc: 'Rust + Cargo', docsLink: 'https://doc.rust-lang.org/' },
    { id: 'tauri', label: '🖥️ Tauri', descKey: 'pages.devenv.desc.tauri', docsLink: 'https://v2.tauri.app/' },
    { id: 'c', label: '🔷 C', descKey: 'pages.devenv.desc.c', docsLink: 'https://gcc.gnu.org/onlinedocs/' },
    { id: 'cpp', label: '🔶 C++', descKey: 'pages.devenv.desc.cpp', docsLink: 'https://gcc.gnu.org/onlinedocs/gcc-13.2.0/gpp/' },
    { id: 'java', label: '☕ Java', descKey: 'pages.devenv.desc.java', docsLink: 'https://docs.oracle.com/javase/' },
  ]

  const databases = [
    { id: 'postgres', label: '🐘 PostgreSQL', descKey: 'pages.devenv.desc.postgres', docsLink: 'https://www.postgresql.org/docs/', adminLink: 'http://localhost:8080/pgadmin' },
    { id: 'mysql', label: '🐬 MySQL/MariaDB', descKey: 'pages.devenv.desc.mysql', docsLink: 'https://mariadb.com/kb/en/documentation/', adminLink: 'http://localhost/phpmyadmin' },
    { id: 'mongodb', label: '🍃 MongoDB', descKey: 'pages.devenv.desc.mongodb', docsLink: 'https://www.mongodb.com/docs/', adminLink: 'http://localhost:8081' },
    { id: 'redis', label: '💾 Redis', descKey: 'pages.devenv.desc.redis', docsLink: 'https://redis.io/docs/', adminLink: 'http://localhost:8081' },
  ]

  const tools = [
    { id: 'docker', label: '🐳 Docker', descKey: 'pages.devenv.desc.docker', docsLink: 'https://docs.docker.com/' },
    { id: 'git', label: '🔀 Git', descKey: 'pages.devenv.desc.git', docsLink: 'https://git-scm.com/doc' },
    { id: 'qtqml', label: '🖼️ QT/QML', descKey: 'pages.devenv.desc.qtqml', docsLink: 'https://doc.qt.io/qt-5/' },
    { id: 'cursor', label: '🎯 Cursor', descKey: 'pages.devenv.desc.cursor', docsLink: 'https://cursor.sh/docs' },
    { id: 'vscode', label: '📝 VS Code Server', descKey: 'pages.devenv.desc.vscode', docsLink: 'https://code.visualstudio.com/docs' },
  ]

  const toggleItem = (type: 'languages' | 'databases' | 'tools', id: string) => {
    const list = config[type]
    if (list.includes(id)) {
      setConfig({
        ...config,
        [type]: list.filter(item => item !== id),
      })
    } else {
      setConfig({
        ...config,
        [type]: [...list, id],
      })
    }
  }

  const applyConfig = async () => {
    if (config.languages.length === 0 && config.databases.length === 0 && config.tools.length === 0) {
      toast.error(t('pages.devenv.toast.choose'))
      return
    }

    setLoading(true)
    try {
      // AUDIT-FIX (A-01): Endpunkt /api/devenv/configure ist im Backend nicht implementiert.
      // Bis zur Implementierung: Aktion deaktiviert, Nutzer erhält klare Meldung.
      toast.error(t('pages.devenv.toast.unavailable'))
    } catch (error) {
      toast.error(t('pages.devenv.toast.error'))
    } finally {
      setLoading(false)
    }
  }

  const devenvCompanionStatus = useMemo((): PandaStatus => {
    if (!devenvStatus || typeof devenvStatus !== 'object') return 'info'
    const docker = (devenvStatus as { docker?: { installed?: boolean } }).docker
    if (docker?.installed) return 'success'
    const installedCount = Object.values(devenvStatus).filter(
      (v) => v && typeof v === 'object' && (v as { installed?: boolean }).installed,
    ).length
    if (installedCount >= 2) return 'success'
    if (installedCount === 1) return 'info'
    return 'info'
  }, [devenvStatus])

  const ItemCard = ({ item, checked, onChange, status }: any) => {
    const isInstalled = status?.installed || false
    const version = status?.version || null
    
    return (
      <div
        className={`p-4 rounded-lg border-2 text-left transition-all ${
          checked
            ? 'bg-sky-600/20 border-sky-500'
            : isInstalled
            ? 'bg-green-900/20 border-green-500'
            : 'bg-slate-700/30 border-slate-600 hover:border-slate-500'
        }`}
      >
        <div className="flex items-start justify-between">
          <div className="flex-1">
            <div className="flex items-center gap-2">
              <p className="font-bold text-white">{item.label}</p>
              {isInstalled && (
                <span className="px-2 py-0.5 bg-green-900/50 text-green-300 rounded text-xs font-semibold">
                  {t('pages.devenv.installed')}
                </span>
              )}
            </div>
            <p className="text-sm text-slate-400 mt-1">{item.descKey ? t(item.descKey) : item.desc}</p>
            {isInstalled && version && (
              <p className="text-xs text-slate-500 mt-1">{t('pages.devenv.version', { version })}</p>
            )}
            <div className="flex gap-2 mt-2">
              {item.docsLink && (
                <a
                  href={item.docsLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="px-2 py-1 bg-purple-600 hover:bg-purple-700 text-white rounded text-xs transition-colors"
                >
                  {t('pages.devenv.docs')}
                </a>
              )}
              {isInstalled && item.adminLink && (
                <a
                  href={item.adminLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="px-2 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded text-xs transition-colors"
                >
                  {t('pages.devenv.adminPanel')}
                </a>
              )}
            </div>
          </div>
          {!isInstalled && (
            <button
              onClick={() => onChange(item.id)}
              className={`w-6 h-6 rounded border-2 flex items-center justify-center ${
                checked
                  ? 'bg-sky-600 border-sky-600'
                  : 'border-slate-500'
              }`}
            >
              {checked && <span className="text-white font-bold">✓</span>}
            </button>
          )}
          {isInstalled && (
            <div className="w-6 h-6 rounded border-2 flex items-center justify-center bg-green-600 border-green-600">
              <span className="text-white font-bold">✓</span>
            </div>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-8 animate-fade-in">
      <div>
        <div className="page-title-category mb-2 inline-flex">
          <h1 className="flex items-center gap-3">
            <Code className="text-green-500" />
            {t('pages.devenv.title')}
          </h1>
        </div>
        <p className="text-slate-400">{t('pages.devenv.subtitle', { label: pageSubtitleLabel })}</p>
      </div>

      <PandaRail>
        <PandaCompanion
          type="docker"
          size="sm"
          surface="dark"
          frame={false}
          showTrafficLight
          trafficLightPosition="bottom-right"
          status={devenvCompanionStatus}
          title={t('pages.devenv.companion.title')}
          subtitle={t('pages.devenv.companion.subtitle')}
        />
      </PandaRail>

      <div className="grid lg:grid-cols-4 gap-6">
        <div className="lg:col-span-3 space-y-8">
          {/* Languages */}
          <div className="card">
            <h2 className="text-2xl font-bold text-white mb-4 flex items-center gap-2">
              <Terminal size={24} />
              {t('pages.devenv.sec.languages')}
            </h2>
            <div className="grid md:grid-cols-2 gap-4">
              {languages.map((lang) => {
                const statusKey = lang.id === 'python' ? 'python' : lang.id === 'node' ? 'nodejs' : lang.id
                return (
                  <ItemCard
                    key={lang.id}
                    item={lang}
                    checked={config.languages.includes(lang.id)}
                    onChange={() => toggleItem('languages', lang.id)}
                    status={devenvStatus?.[statusKey]}
                  />
                )
              })}
            </div>
          </div>

          {/* Databases */}
          <div className="card">
            <h2 className="text-2xl font-bold text-white mb-4 flex items-center gap-2">
              <Database size={24} />
              {t('pages.devenv.sec.databases')}
            </h2>
            <div className="grid md:grid-cols-2 gap-4">
              {databases.map((db) => {
                const statusKey = db.id === 'postgres' ? 'postgresql' : db.id === 'mysql' ? 'mysql' : db.id
                return (
                  <ItemCard
                    key={db.id}
                    item={db}
                    checked={config.databases.includes(db.id)}
                    onChange={() => toggleItem('databases', db.id)}
                    status={devenvStatus?.[statusKey]}
                  />
                )
              })}
            </div>
          </div>

          {/* Tools */}
          <div className="card">
            <h2 className="text-2xl font-bold text-white mb-4 flex items-center gap-2">
              <Package size={24} />
              {t('pages.devenv.sec.tools')}
            </h2>
            <div className="grid md:grid-cols-2 gap-4">
              {tools.map((tool) => {
                let statusKey = tool.id
                if (tool.id === 'vscode') statusKey = 'vscode'
                else if (tool.id === 'cursor') statusKey = 'cursor'
                else if (tool.id === 'qtqml') statusKey = 'qtqml'
                const cursorStatus = tool.id === 'cursor' ? devenvStatus?.cursor : null
                return (
                  <ItemCard
                    key={tool.id}
                    item={tool}
                    checked={config.tools.includes(tool.id)}
                    onChange={() => toggleItem('tools', tool.id)}
                    status={cursorStatus || devenvStatus?.[statusKey]}
                  />
                )
              })}
            </div>
          </div>

          {/* Admin Tools / Konfigurationsoberflächen */}
          <div className="card bg-slate-700/50">
            <h2 className="text-2xl font-bold text-white mb-4 flex items-center gap-2">
              <Terminal size={24} />
              {t('pages.devenv.sec.admin')}
            </h2>
            <div className="space-y-3">
              <div className="p-3 bg-slate-800/50 rounded-lg">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-semibold text-white">🐘 phpMyAdmin</p>
                    <p className="text-sm text-slate-400">{t('pages.devenv.admin.mysql')}</p>
                  </div>
                  <div className="flex gap-2">
                    <a
                      href="http://localhost/phpmyadmin"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded text-xs transition-colors"
                    >
                      {t('pages.devenv.open')}
                    </a>
                    <a
                      href="https://www.phpmyadmin.net/docs/"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1 bg-purple-600 hover:bg-purple-700 text-white rounded text-xs transition-colors"
                    >
                      {t('pages.devenv.docsShort')}
                    </a>
                  </div>
                </div>
              </div>
              
              <div className="p-3 bg-slate-800/50 rounded-lg">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-semibold text-white">🐘 pgAdmin</p>
                    <p className="text-sm text-slate-400">{t('pages.devenv.admin.pg')}</p>
                  </div>
                  <div className="flex gap-2">
                    <a
                      href="http://localhost:8080/pgadmin"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded text-xs transition-colors"
                    >
                      {t('pages.devenv.open')}
                    </a>
                    <a
                      href="https://www.pgadmin.org/docs/"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1 bg-purple-600 hover:bg-purple-700 text-white rounded text-xs transition-colors"
                    >
                      {t('pages.devenv.docsShort')}
                    </a>
                  </div>
                </div>
              </div>
              
              <div className="p-3 bg-slate-800/50 rounded-lg">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-semibold text-white">🍃 MongoDB Compass / Express</p>
                    <p className="text-sm text-slate-400">{t('pages.devenv.admin.mongo')}</p>
                  </div>
                  <div className="flex gap-2">
                    <a
                      href="http://localhost:8081"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded text-xs transition-colors"
                    >
                      {t('pages.devenv.open')}
                    </a>
                    <a
                      href="https://www.mongodb.com/docs/compass/"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1 bg-purple-600 hover:bg-purple-700 text-white rounded text-xs transition-colors"
                    >
                      {t('pages.devenv.docsShort')}
                    </a>
                  </div>
                </div>
              </div>
              
              <div className="p-3 bg-slate-800/50 rounded-lg">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-semibold text-white">{t('pages.devenv.redisCommander')}</p>
                    <p className="text-sm text-slate-400"><Trans i18nKey="pages.devenv.redisHint" components={{ code: <code className="text-xs bg-slate-700 px-1 rounded" /> }} /></p>
                  </div>
                  <div className="flex gap-2">
                    <a
                      href="http://localhost:8081"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded text-xs transition-colors"
                    >
                      {t('pages.devenv.open8081')}
                    </a>
                    <a
                      href="https://github.com/joeferner/redis-commander"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1 bg-purple-600 hover:bg-purple-700 text-white rounded text-xs transition-colors"
                    >
                      {t('pages.devenv.docsShort')}
                    </a>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* GitHub Integration */}
          <div className="card bg-slate-700/50">
            <h3 className="text-xl font-bold text-white mb-4">{t('pages.devenv.gh.title')}</h3>
            <p className="text-slate-300 mb-3">
              {t('pages.devenv.gh.intro')}
            </p>
            <input
              type="password"
              placeholder="ghp_xxxxxxxxxxxxxxxxxxxxxxxxxxxx"
              value={config.github_token}
              onChange={(e) => setConfig({ ...config, github_token: e.target.value })}
              className="w-full bg-slate-800 border border-slate-600 rounded px-4 py-2 text-white focus:outline-none focus:border-sky-600 mb-2"
            />
            <p className="text-xs text-slate-400">
              {t('pages.devenv.gh.note')}
            </p>
          </div>

          {/* Install Button */}
          <button
            onClick={applyConfig}
            disabled={loading}
            className="w-full btn-primary text-lg py-3 flex items-center justify-center gap-2"
          >
            {loading ? t('pages.devenv.installing') : t('pages.devenv.start')}
          </button>
        </div>

        {/* Info Panel */}
        <div className="space-y-4">
          <div className="card bg-gradient-to-br from-green-900/30 to-green-900/10 border-green-500/50">
            <h3 className="text-lg font-bold text-green-300 mb-3">{t('pages.devenv.feat.title')}</h3>
            <ul className="text-sm text-slate-300 space-y-2">
              <li>{t('pages.devenv.feat.0')}</li>
              <li>{t('pages.devenv.feat.1')}</li>
              <li>{t('pages.devenv.feat.2')}</li>
              <li>{t('pages.devenv.feat.3')}</li>
            </ul>
          </div>

          <div className="card bg-gradient-to-br from-blue-900/30 to-blue-900/10 border-blue-500/50">
            <h3 className="text-lg font-bold text-blue-300 mb-3">{t('pages.devenv.doc.title')}</h3>
            <div className="text-sm text-slate-300 space-y-2">
              <p>
                {t('pages.devenv.doc.intro')}
              </p>
              <code className="text-xs bg-slate-800 p-2 rounded block">
                python3 --version
              </code>
            </div>
          </div>

          <div className="card">
            <h3 className="text-lg font-bold text-white mb-3">{t('pages.devenv.tips.title')}</h3>
            <ul className="text-sm text-slate-300 space-y-2">
              <li>{t('pages.devenv.tips.0')}</li>
              <li>{t('pages.devenv.tips.1')}</li>
              <li>{t('pages.devenv.tips.2')}</li>
              <li>{t('pages.devenv.tips.3')}</li>
            </ul>
          </div>

          <div className="card bg-gradient-to-br from-yellow-900/30 to-yellow-900/10 border-yellow-500/50">
            <h3 className="text-lg font-bold text-yellow-300 mb-3">{t('pages.devenv.note.title')}</h3>
            <p className="text-sm text-slate-300">
              {t('pages.devenv.note.text')}
            </p>
          </div>

          <div className="card">
            <h3 className="text-lg font-bold text-white mb-3">{t('pages.devenv.more.title')}</h3>
            <p className="text-sm text-slate-300 mb-2">
              {t('pages.devenv.more.text')}
            </p>
            <p className="text-xs text-slate-400">
              {t('pages.devenv.more.qt')}
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}

export default DevelopmentEnv
