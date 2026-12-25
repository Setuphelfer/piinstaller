import React, { useState, useEffect, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { CheckCircle, Trash2 } from 'lucide-react'
import toast from 'react-hot-toast'
import { motion } from 'framer-motion'
import { LineChart, Line, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts'
import { fetchApi } from '../api'
import SudoPasswordModal from '../components/SudoPasswordModal'
import PageHeader from '../components/layout/PageHeader'
import { PandaCompanion, PandaRail } from '../components/companions'
import { usePlatform } from '../context/PlatformContext'
import { PageSkeleton } from '../components/Skeleton'
import type { ExperienceLevel } from '../components/Sidebar'
import { TrafficLightBadge } from '../components/trafficLight/TrafficLightBadge'
import {
  TRAFFIC_LIGHT_COPY,
  deriveMonitoringComponentLamp,
  deriveMonitoringOverallTrafficLight,
} from '../trafficLight/trafficLightModel'

interface MonitoringDashboardProps {
  experienceLevel?: ExperienceLevel
}

const MonitoringDashboard: React.FC<MonitoringDashboardProps> = ({ experienceLevel = 'beginner' }) => {
  const { t } = useTranslation()
  const { pageSubtitleLabel, isRaspberryPi } = usePlatform()
  const [status, setStatus] = useState<any>(null)
  const [metrics, setMetrics] = useState<any[]>([])
  const [loading, setLoading] = useState(false)
  const [dataLoading, setDataLoading] = useState(true)
  const [sudoModalOpen, setSudoModalOpen] = useState(false)
  const [uninstallComponent, setUninstallComponent] = useState<string | null>(null)
  const [installSelection, setInstallSelection] = useState({
    enable_node_exporter: true,
    enable_prometheus: true,
    enable_grafana: true,
  })

  useEffect(() => {
    loadStatus()
    if (!isRaspberryPi) {
      loadMetrics()
      const interval = setInterval(loadMetrics, 5000)
      return () => clearInterval(interval)
    }
  }, [isRaspberryPi])

  const loadStatus = async () => {
    try {
      const response = await fetchApi('/api/monitoring/status')
      const data = await response.json()
      setStatus(data)
      // Debug: Status in Konsole ausgeben
      if (process.env.NODE_ENV === 'development') {
        console.log('Monitoring Status:', data)
      }
    } catch (error) {
      console.error('Fehler beim Laden des Status:', error)
    } finally {
      setDataLoading(false)
    }
  }

  const loadMetrics = async () => {
    try {
      const response = await fetchApi('/api/system-info?light=1')
      const data = await response.json()
      
      const newMetric = {
        time: new Date().toLocaleTimeString(),
        cpu: data.cpu?.usage || 0,
        memory: data.memory?.percent || 0,
        disk: data.disk?.percent || 0,
        temperature: data.cpu?.temperature || 0,
      }
      
      setMetrics(prev => [...prev, newMetric].slice(-30))
    } catch (error) {
      console.error('Fehler beim Laden der Metriken:', error)
    }
  }

  const runConfigure = async (sudoPassword: string) => {
    setLoading(true)
    try {
      const response = await fetchApi('/api/monitoring/configure', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...installSelection,
          sudo_password: sudoPassword,
        }),
      })
      const data = await response.json()

      if (data.status === 'success') {
        setSudoModalOpen(false)
        try {
          localStorage.setItem('pi-installer-new-monitoring', '1')
        } catch { /* ignore */ }
        toast.success(t('pages.monitoring.toast.configured'))
        if (data.results && data.results.length > 0) {
          data.results.forEach((result: string) => {
            toast.success(result, { duration: 3000 })
          })
        }
        loadStatus()
      } else {
        if (data.requires_sudo_password) {
          setSudoModalOpen(true)
        } else {
          toast.error(data.message || t('pages.monitoring.toast.configError'))
        }
      }
    } catch (error) {
      toast.error(t('pages.monitoring.toast.configError'))
    } finally {
      setLoading(false)
    }
  }

  const configureMonitoring = async () => {
    const atLeastOne = installSelection.enable_node_exporter || installSelection.enable_prometheus || installSelection.enable_grafana
    if (!atLeastOne) {
      toast.error(t('pages.monitoring.toast.selectOne'))
      return
    }
    setLoading(true)
    try {
      const response = await fetchApi('/api/monitoring/configure', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(installSelection),
      })
      const data = await response.json()

      if (data.status === 'success') {
        try {
          localStorage.setItem('pi-installer-new-monitoring', '1')
        } catch { /* ignore */ }
        toast.success(t('pages.monitoring.toast.configured'))
        if (data.results && data.results.length > 0) {
          data.results.forEach((result: string) => {
            toast.success(result, { duration: 3000 })
          })
        }
        loadStatus()
      } else {
        if (data.requires_sudo_password) {
          setSudoModalOpen(true)
        } else {
          toast.error(data.message || t('pages.monitoring.toast.configError'))
        }
      }
    } catch (error) {
      toast.error(t('pages.monitoring.toast.configError'))
    } finally {
      setLoading(false)
    }
  }

  const onSudoConfirm = async (password: string) => {
    if (uninstallComponent) {
      await runUninstall(uninstallComponent, password)
    } else {
      await runConfigure(password)
    }
  }

  const runUninstall = async (component: string, sudoPassword: string) => {
    setLoading(true)
    try {
      const response = await fetchApi('/api/monitoring/uninstall', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ component, sudo_password: sudoPassword }),
      })
      const data = await response.json()
      if (data.status === 'success') {
        setSudoModalOpen(false)
        setUninstallComponent(null)
        toast.success(data.results?.[0] || t('pages.monitoring.toast.removed', { component }))
        loadStatus()
      } else {
        if (data.requires_sudo_password) {
          setSudoModalOpen(true)
        } else {
          toast.error(data.message || t('pages.monitoring.toast.removeFailed'))
        }
      }
    } catch {
      toast.error(t('pages.monitoring.toast.removeFailed'))
    } finally {
      setLoading(false)
    }
  }

  const handleUninstall = (component: string) => {
    setUninstallComponent(component)
    setSudoModalOpen(true)
  }

  const monitoringOverall = useMemo(() => deriveMonitoringOverallTrafficLight(status), [status])
  const promLamp = deriveMonitoringComponentLamp(!!status?.prometheus?.installed, !!status?.prometheus?.running)
  const grafLamp = deriveMonitoringComponentLamp(!!status?.grafana?.installed, !!status?.grafana?.running)
  const nodeLamp = deriveMonitoringComponentLamp(!!status?.node_exporter?.installed, !!status?.node_exporter?.running)
  const monitoringCompanionStatus = useMemo(() => {
    if (monitoringOverall.lamp === 'red') return 'danger' as const
    if (monitoringOverall.lamp === 'yellow') return 'warning' as const
    return 'success' as const
  }, [monitoringOverall.lamp])

  if (dataLoading) {
    return <PageSkeleton cards={3} />
  }

  return (
    <div className="space-y-8 animate-fade-in page-transition">
      <PageHeader
        visualStyle="tech-panel"
        tone="monitoring"
        title={t('pages.monitoring.title')}
        subtitle={t('pages.monitoring.subtitle', { platform: pageSubtitleLabel })}
      />
      <div className="flex flex-wrap gap-2 items-center">
        <TrafficLightBadge
          tone="onDark"
          state={monitoringOverall.lamp}
          label={t(`trafficLight.monitoring.${monitoringOverall.copyKey}.label`, { defaultValue: TRAFFIC_LIGHT_COPY.monitoring[monitoringOverall.copyKey].label })}
          detail={t(`trafficLight.monitoring.${monitoringOverall.copyKey}.detail`, { defaultValue: TRAFFIC_LIGHT_COPY.monitoring[monitoringOverall.copyKey].detail })}
        />
        <TrafficLightBadge
          tone="onDark"
          state={promLamp}
          label={TRAFFIC_LIGHT_COPY.monitoring.prometheus.label}
          detail={t('trafficLight.monitoring.prometheus.detail', { defaultValue: TRAFFIC_LIGHT_COPY.monitoring.prometheus.detail })}
        />
        <TrafficLightBadge
          tone="onDark"
          state={grafLamp}
          label={TRAFFIC_LIGHT_COPY.monitoring.grafana.label}
          detail={t('trafficLight.monitoring.grafana.detail', { defaultValue: TRAFFIC_LIGHT_COPY.monitoring.grafana.detail })}
        />
        <TrafficLightBadge
          tone="onDark"
          state={nodeLamp}
          label={TRAFFIC_LIGHT_COPY.monitoring.node_exporter.label}
          detail={t('trafficLight.monitoring.node_exporter.detail', { defaultValue: TRAFFIC_LIGHT_COPY.monitoring.node_exporter.detail })}
        />
      </div>
      {experienceLevel === 'beginner' && (
        <PandaRail>
          <PandaCompanion
            type="debug"
            size="lg"
            surface="dark"
            frame={false}
            showTrafficLight
            trafficLightPosition="bottom-right"
            status={monitoringCompanionStatus}
            title={t('pages.monitoring.companion.title')}
            subtitle={t('pages.monitoring.companion.subtitle')}
          />
        </PandaRail>
      )}

      <div className="grid md:grid-cols-3 gap-6">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="card break-words"
        >
          <div className="flex items-center justify-between mb-4 gap-2 flex-wrap">
            <h3 className="font-bold text-white">Prometheus</h3>
            <TrafficLightBadge
              tone="onDark"
              state={promLamp}
              label={TRAFFIC_LIGHT_COPY.monitoring.prometheus.label}
              detail={t('trafficLight.monitoring.prometheus.detail', { defaultValue: TRAFFIC_LIGHT_COPY.monitoring.prometheus.detail })}
            />
          </div>
          <p className="text-sm flex items-center gap-2">
            {status?.prometheus?.installed ? (
              <>
                <CheckCircle className="text-green-500 shrink-0" size={18} />
                <span className="text-green-400 font-medium">{t('pages.monitoring.installed')}</span>
                {status?.prometheus?.running && <span className="text-green-400 text-xs">{t('pages.monitoring.running')}</span>}
              </>
            ) : (
              <span className="text-slate-400">{t('pages.monitoring.notInstalled')}</span>
            )}
          </p>
          {status?.prometheus?.running && (
            <a href="http://localhost:9090" target="_blank" rel="noopener noreferrer" className="text-sky-400 text-sm mt-2 block hover:underline">
              {t('pages.monitoring.prom.open')}
            </a>
          )}
          {status?.prometheus?.installed && (
            <button
              type="button"
              onClick={() => handleUninstall('prometheus')}
              disabled={loading}
              className="mt-2 flex items-center gap-1.5 text-red-400 hover:text-red-300 text-sm"
            >
              <Trash2 size={16} /> {t('pages.monitoring.remove')}
            </button>
          )}
          {status?.prometheus?.installed && (
            <div className="mt-4 pt-3 border-t border-slate-600" style={{ wordBreak: 'break-word', overflowWrap: 'anywhere', maxWidth: '100%' }}>
              <p className="text-xs font-semibold text-slate-300 mb-2">{t('pages.monitoring.prom.whatTitle')}</p>
              <ul className="text-xs text-slate-400 space-y-1 list-disc list-inside" style={{ wordBreak: 'break-word', overflowWrap: 'anywhere', maxWidth: '100%' }}>
                <li style={{ wordBreak: 'break-word', overflowWrap: 'anywhere' }}>{t('pages.monitoring.prom.li1')}</li>
                <li style={{ wordBreak: 'break-word', overflowWrap: 'anywhere' }}>{t('pages.monitoring.prom.li2')} <code className="bg-slate-700 px-1 rounded break-all">node_cpu_seconds_total</code>, <code className="bg-slate-700 px-1 rounded break-all">rate(node_network_receive_bytes_total[5m])</code></li>
                <li style={{ wordBreak: 'break-word', overflowWrap: 'anywhere' }}>{t('pages.monitoring.prom.li3')} <a href="http://localhost:9090/targets" target="_blank" rel="noopener noreferrer" className="text-sky-400 hover:underline break-all">localhost:9090/targets</a></li>
                <li style={{ wordBreak: 'break-word', overflowWrap: 'anywhere' }}>{t('pages.monitoring.prom.li4a')} <code className="bg-slate-700 px-1 rounded break-all">http://localhost:9090</code>)</li>
                <li style={{ wordBreak: 'break-word', overflowWrap: 'anywhere' }}>{t('pages.monitoring.prom.li5a')} <code className="bg-slate-700 px-1 rounded break-all">{'100 - (avg by(instance) (rate(node_cpu_seconds_total{mode="idle"}[5m])) * 100)'}</code>, {t('pages.monitoring.prom.li5b')} <code className="bg-slate-700 px-1 rounded break-all">node_memory_MemTotal_bytes - node_memory_MemAvailable_bytes</code></li>
              </ul>
              <a href="https://prometheus.io/docs/prometheus/latest/querying/basics/" target="_blank" rel="noopener noreferrer" className="text-sky-400 text-xs mt-2 inline-block hover:underline">{t('pages.monitoring.prom.docs')}</a>
            </div>
          )}
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="card break-words"
        >
          <div className="flex items-center justify-between mb-4 gap-2 flex-wrap">
            <h3 className="font-bold text-white">Grafana</h3>
            <TrafficLightBadge
              tone="onDark"
              state={grafLamp}
              label={TRAFFIC_LIGHT_COPY.monitoring.grafana.label}
              detail={t('trafficLight.monitoring.grafana.detail', { defaultValue: TRAFFIC_LIGHT_COPY.monitoring.grafana.detail })}
            />
          </div>
          <p className="text-sm flex items-center gap-2">
            {status?.grafana?.installed ? (
              <>
                <CheckCircle className="text-green-500 shrink-0" size={18} />
                <span className="text-green-400 font-medium">{t('pages.monitoring.installed')}</span>
                {status?.grafana?.running && <span className="text-green-400 text-xs">{t('pages.monitoring.running')}</span>}
              </>
            ) : (
              <span className="text-slate-400">{t('pages.monitoring.notInstalled')}</span>
            )}
          </p>
          {status?.grafana?.installed && !status?.grafana?.running && (
            <p className="text-amber-300 text-xs mt-2">{t('monitoring.grafana.installedNotStarted')}</p>
          )}
          {status?.grafana?.running && (
            <a href="http://localhost:3000" target="_blank" rel="noopener noreferrer" className="text-sky-400 text-sm mt-2 block hover:underline">
              {t('pages.monitoring.graf.open')}
            </a>
          )}
          {status?.grafana?.installed && (
            <button
              type="button"
              onClick={() => handleUninstall('grafana')}
              disabled={loading}
              className="mt-2 flex items-center gap-1.5 text-red-400 hover:text-red-300 text-sm"
            >
              <Trash2 size={16} /> {t('pages.monitoring.remove')}
            </button>
          )}
          {status?.grafana?.installed && (
            <div className="mt-4 pt-3 border-t border-slate-600">
              <p className="text-xs font-semibold text-slate-300 mb-2">{t('pages.monitoring.graf.whatTitle')}</p>
              <ul className="text-xs text-slate-400 space-y-1 list-disc list-inside break-words">
                <li>{t('pages.monitoring.graf.li1')}</li>
                <li>{t('pages.monitoring.graf.li2a')} <code className="bg-slate-700 px-1 rounded break-all">http://localhost:9090</code>)</li>
                <li>{t('pages.monitoring.graf.li3')}</li>
                <li>{t('pages.monitoring.graf.li4')}</li>
                <li>{t('pages.monitoring.graf.li5')}</li>
              </ul>
            </div>
          )}
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="card break-words"
        >
          <div className="flex items-center justify-between mb-4 gap-2 flex-wrap">
            <h3 className="font-bold text-white">Node Exporter</h3>
            <TrafficLightBadge
              tone="onDark"
              state={nodeLamp}
              label={TRAFFIC_LIGHT_COPY.monitoring.node_exporter.label}
              detail={t('trafficLight.monitoring.node_exporter.detail', { defaultValue: TRAFFIC_LIGHT_COPY.monitoring.node_exporter.detail })}
            />
          </div>
          <p className="text-sm flex items-center gap-2">
            {status?.node_exporter?.installed ? (
              <>
                <CheckCircle className="text-green-500 shrink-0" size={18} />
                <span className="text-green-400 font-medium">{t('pages.monitoring.installed')}</span>
                {status?.node_exporter?.running && <span className="text-green-400 text-xs">{t('pages.monitoring.running')}</span>}
              </>
            ) : (
              <span className="text-slate-400">{t('pages.monitoring.notInstalled')}</span>
            )}
          </p>
          {status?.node_exporter?.running && (
            <a href="http://localhost:9100/metrics" target="_blank" rel="noopener noreferrer" className="text-sky-400 text-sm mt-2 block hover:underline">
              {t('pages.monitoring.node.open')}
            </a>
          )}
          {status?.node_exporter?.installed && (
            <button
              type="button"
              onClick={() => handleUninstall('node_exporter')}
              disabled={loading}
              className="mt-2 flex items-center gap-1.5 text-red-400 hover:text-red-300 text-sm"
            >
              <Trash2 size={16} /> {t('pages.monitoring.remove')}
            </button>
          )}
          {status?.node_exporter?.installed && (
            <div className="mt-4 pt-3 border-t border-slate-600">
              <p className="text-xs font-semibold text-slate-300 mb-2">{t('pages.monitoring.node.whatTitle')}</p>
              <ul className="text-xs text-slate-400 space-y-1 list-disc list-inside break-words">
                <li>{t('pages.monitoring.node.li1')}</li>
                <li>{t('pages.monitoring.node.li2a')} <a href="http://localhost:9100/metrics" target="_blank" rel="noopener noreferrer" className="text-sky-400 hover:underline break-all">localhost:9100/metrics</a>{t('pages.monitoring.node.li2b')}</li>
                <li>{t('pages.monitoring.node.li3')}</li>
                <li>{t('pages.monitoring.node.li4a')} <code className="bg-slate-700 px-1 rounded break-all">node_cpu_seconds_total</code> {t('pages.monitoring.node.li4b')}, <code className="bg-slate-700 px-1 rounded break-all">node_memory_MemTotal_bytes</code> {t('pages.monitoring.node.li4c')}, <code className="bg-slate-700 px-1 rounded break-all">node_filesystem_avail_bytes</code> {t('pages.monitoring.node.li4d')}</li>
                <li>{t('pages.monitoring.node.li5')}</li>
              </ul>
            </div>
          )}
        </motion.div>
      </div>

      {isRaspberryPi && metrics.length === 0 && (
        <p className="text-slate-400 text-sm mb-4">{t('pages.monitoring.liveOnlyDashboard')}</p>
      )}
      {metrics.length > 0 && (
        <div className="grid md:grid-cols-2 gap-6">
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            className="card"
          >
            <h3 className="text-xl font-bold text-white mb-4">{t('pages.monitoring.chart.load')}</h3>
            <ResponsiveContainer width="100%" height={250}>
              <AreaChart data={metrics}>
                <defs>
                  <linearGradient id="colorCpu" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0ea5e9" stopOpacity={0.8}/>
                    <stop offset="95%" stopColor="#0ea5e9" stopOpacity={0}/>
                  </linearGradient>
                  <linearGradient id="colorMemory" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.8}/>
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                <XAxis dataKey="time" stroke="#94a3b8" fontSize={12} />
                <YAxis stroke="#94a3b8" fontSize={12} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'rgba(30, 41, 59, 0.95)',
                    border: '1px solid rgba(148, 163, 184, 0.2)',
                    borderRadius: '8px',
                  }}
                />
                <Area type="monotone" dataKey="cpu" stroke="#0ea5e9" fillOpacity={1} fill="url(#colorCpu)" name="CPU %" />
                <Area type="monotone" dataKey="memory" stroke="#10b981" fillOpacity={1} fill="url(#colorMemory)" name="RAM %" />
              </AreaChart>
            </ResponsiveContainer>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            className="card"
          >
            <h3 className="text-xl font-bold text-white mb-4">{t('pages.monitoring.chart.tempDisk')}</h3>
            <ResponsiveContainer width="100%" height={250}>
              <LineChart data={metrics}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                <XAxis dataKey="time" stroke="#94a3b8" fontSize={12} />
                <YAxis stroke="#94a3b8" fontSize={12} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'rgba(30, 41, 59, 0.95)',
                    border: '1px solid rgba(148, 163, 184, 0.2)',
                    borderRadius: '8px',
                  }}
                />
                <Line type="monotone" dataKey="temperature" stroke="#f59e0b" strokeWidth={2} name={t('pages.monitoring.chart.temp')} />
                <Line type="monotone" dataKey="disk" stroke="#ef4444" strokeWidth={2} name={t('pages.monitoring.chart.disk')} />
              </LineChart>
            </ResponsiveContainer>
          </motion.div>
        </div>
      )}

      {(!status?.prometheus?.installed || !status?.grafana?.installed || !status?.node_exporter?.installed) && (
        <div className="card bg-gradient-to-r from-green-900/30 to-blue-900/30 border-green-500/30">
          <h3 className="text-lg font-bold text-white mb-2">{t('pages.monitoring.setup.title')}</h3>
          <p className="text-slate-300 text-sm mb-4">
            {t('pages.monitoring.setup.intro')}
          </p>
          <div className="space-y-3 mb-4">
            <label className="flex items-center gap-3 p-3 bg-slate-800/50 rounded-lg cursor-pointer">
              <input
                type="checkbox"
                checked={installSelection.enable_node_exporter}
                onChange={(e) => setInstallSelection((s) => ({ ...s, enable_node_exporter: e.target.checked }))}
                className="w-5 h-5 accent-sky-600"
              />
              <span className="text-slate-300">Node Exporter</span>
              <span className="text-slate-500 text-sm">{t('pages.monitoring.setup.nodeDesc')}</span>
            </label>
            <label className="flex items-center gap-3 p-3 bg-slate-800/50 rounded-lg cursor-pointer">
              <input
                type="checkbox"
                checked={installSelection.enable_prometheus}
                onChange={(e) => setInstallSelection((s) => ({ ...s, enable_prometheus: e.target.checked }))}
                className="w-5 h-5 accent-sky-600"
              />
              <span className="text-slate-300">Prometheus</span>
              <span className="text-slate-500 text-sm">{t('pages.monitoring.setup.promDesc')}</span>
            </label>
            <label className="flex items-center gap-3 p-3 bg-slate-800/50 rounded-lg cursor-pointer">
              <input
                type="checkbox"
                checked={installSelection.enable_grafana}
                onChange={(e) => setInstallSelection((s) => ({ ...s, enable_grafana: e.target.checked }))}
                className="w-5 h-5 accent-sky-600"
              />
              <span className="text-slate-300">Grafana</span>
              <span className="text-slate-500 text-sm">{t('pages.monitoring.setup.grafDesc')}</span>
            </label>
          </div>
          <button
            onClick={configureMonitoring}
            disabled={loading}
            className="btn-primary"
          >
            {loading ? t('pages.monitoring.setup.installing') : t('pages.monitoring.setup.install')}
          </button>
        </div>
      )}

      {/* Laufende Beispiele */}
      <div className="mt-8">
        <h2 className="text-xl font-bold text-white mb-4">{t('pages.monitoring.ex.title')}</h2>
        <div className="grid md:grid-cols-3 gap-6">
          {/* Prometheus Beispiel */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="card"
          >
            <h3 className="font-bold text-white mb-3">{t('pages.monitoring.ex.prom.title')}</h3>
            <div className="bg-slate-800 rounded-lg p-4 mb-3">
              <code className="text-xs text-green-400 block mb-2">{t('pages.monitoring.ex.prom.comment')}</code>
              <code className="text-xs text-slate-300 block break-all">
                100 - (avg by(instance) (rate(node_cpu_seconds_total{'{'}mode="idle"{'}'}[5m])) * 100)
              </code>
            </div>
            <p className="text-xs text-slate-400 mb-2">{t('pages.monitoring.ex.prom.result')}</p>
            <div className="bg-slate-800 rounded-lg p-3">
              <code className="text-xs text-sky-400">
                {`{instance="localhost:9100"} => 23.45`}
              </code>
            </div>
            <a 
              href="http://localhost:9090/graph?g0.expr=100%20-%20(avg%20by(instance)%20(rate(node_cpu_seconds_total%7Bmode%3D%22idle%22%7D%5B5m%5D))%20*%20100)" 
              target="_blank" 
              rel="noopener noreferrer"
              className="text-sky-400 text-xs mt-2 inline-block hover:underline"
            >
              {t('pages.monitoring.ex.prom.run')}
            </a>
          </motion.div>

          {/* Grafana Beispiel */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
            className="card"
          >
            <h3 className="font-bold text-white mb-3">{t('pages.monitoring.ex.graf.title')}</h3>
            <div className="bg-slate-800 rounded-lg p-4 mb-3">
              <code className="text-xs text-green-400 block mb-2">{t('pages.monitoring.ex.graf.comment')}</code>
              <code className="text-xs text-slate-300 block">
                {t('pages.monitoring.ex.graf.id')} <span className="text-sky-400">1860</span>
              </code>
              <code className="text-xs text-slate-300 block mt-1">
                {t('pages.monitoring.ex.graf.name')}: Node Exporter Full
              </code>
            </div>
            <p className="text-xs text-slate-400 mb-2">{t('pages.monitoring.ex.graf.contains')}</p>
            <ul className="text-xs text-slate-400 list-disc list-inside space-y-1 mb-3">
              <li>{t('pages.monitoring.ex.graf.v1')}</li>
              <li>{t('pages.monitoring.ex.graf.v2')}</li>
              <li>{t('pages.monitoring.ex.graf.v3')}</li>
              <li>{t('pages.monitoring.ex.graf.v4')}</li>
              <li>{t('pages.monitoring.ex.graf.v5')}</li>
            </ul>
            <a 
              href="http://localhost:3000/dashboard/import" 
              target="_blank" 
              rel="noopener noreferrer"
              className="text-sky-400 text-xs mt-2 inline-block hover:underline"
            >
              {t('pages.monitoring.ex.graf.import')}
            </a>
          </motion.div>

          {/* Node Exporter Beispiel */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
            className="card"
          >
            <h3 className="font-bold text-white mb-3">{t('pages.monitoring.ex.node.title')}</h3>
            <div className="bg-slate-800 rounded-lg p-4 mb-3">
              <code className="text-xs text-green-400 block mb-2">{t('pages.monitoring.ex.node.comment')}</code>
              <code className="text-xs text-slate-300 block break-all">
                <span className="text-sky-400">node_cpu_seconds_total</span>{'{'}cpu="0",mode="user"{'}'} 1234.56
              </code>
              <code className="text-xs text-slate-300 block break-all mt-1">
                <span className="text-sky-400">node_memory_MemTotal_bytes</span> 8589934592
              </code>
              <code className="text-xs text-slate-300 block break-all mt-1">
                <span className="text-sky-400">node_filesystem_avail_bytes</span>{'{'}device="/dev/sda1",fstype="ext4",mountpoint="/"{'}'} 1234567890
              </code>
            </div>
            <p className="text-xs text-slate-400 mb-2">{t('pages.monitoring.ex.node.every15')}</p>
            <a 
              href="http://localhost:9100/metrics" 
              target="_blank" 
              rel="noopener noreferrer"
              className="text-sky-400 text-xs mt-2 inline-block hover:underline"
            >
              {t('pages.monitoring.ex.node.all')}
            </a>
          </motion.div>
        </div>

        {/* Workflow-Beispiel */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 }}
          className="card mt-6"
        >
          <h3 className="font-bold text-white mb-4">{t('pages.monitoring.wf.title')}</h3>
          <div className="space-y-3">
            <div className="flex items-start gap-3">
              <div className="flex-shrink-0 w-6 h-6 rounded-full bg-sky-600 text-white flex items-center justify-center text-xs font-bold">1</div>
              <div>
                <p className="text-sm text-white font-medium">{t('pages.monitoring.wf.s1.title')}</p>
                <p className="text-xs text-slate-400 mt-1">{t('pages.monitoring.wf.s1.desc')}</p>
                <code className="text-xs text-slate-500 block mt-1 bg-slate-800 px-2 py-1 rounded">curl http://localhost:9100/metrics</code>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <div className="flex-shrink-0 w-6 h-6 rounded-full bg-sky-600 text-white flex items-center justify-center text-xs font-bold">2</div>
              <div>
                <p className="text-sm text-white font-medium">{t('pages.monitoring.wf.s2.title')}</p>
                <p className="text-xs text-slate-400 mt-1">{t('pages.monitoring.wf.s2.desc')}</p>
                <code className="text-xs text-slate-500 block mt-1 bg-slate-800 px-2 py-1 rounded">scrape_configs: - job_name: 'node' static_configs: - targets: ['localhost:9100']</code>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <div className="flex-shrink-0 w-6 h-6 rounded-full bg-sky-600 text-white flex items-center justify-center text-xs font-bold">3</div>
              <div>
                <p className="text-sm text-white font-medium">{t('pages.monitoring.wf.s3.title')}</p>
                <p className="text-xs text-slate-400 mt-1">{t('pages.monitoring.wf.s3.d1')}</p>
                <p className="text-xs text-slate-400 mt-1">{t('pages.monitoring.wf.s3.d2')}</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <div className="flex-shrink-0 w-6 h-6 rounded-full bg-green-600 text-white flex items-center justify-center text-xs font-bold">✓</div>
              <div>
                <p className="text-sm text-white font-medium">{t('pages.monitoring.wf.s4.title')}</p>
                <p className="text-xs text-slate-400 mt-1">{t('pages.monitoring.wf.s4.desc')}</p>
              </div>
            </div>
          </div>
        </motion.div>
      </div>

      <SudoPasswordModal
        open={sudoModalOpen}
        title={t('pages.monitoring.sudo.title')}
        subtitle={uninstallComponent
          ? t('pages.monitoring.sudo.removeSub', { name: uninstallComponent === 'node_exporter' ? 'Node Exporter' : uninstallComponent === 'grafana' ? 'Grafana' : 'Prometheus' })
          : t('pages.monitoring.sudo.installSub')}
        confirmText={uninstallComponent ? t('pages.monitoring.sudo.removeBtn') : t('pages.monitoring.sudo.installBtn')}
        onCancel={() => { setSudoModalOpen(false); setUninstallComponent(null) }}
        onConfirm={onSudoConfirm}
      />
    </div>
  )
}

export default MonitoringDashboard
