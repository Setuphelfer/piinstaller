import React, { useState, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { Users, Plus, Trash2, Lock, Settings } from 'lucide-react'
import toast from 'react-hot-toast'
import { fetchApi } from '../api'
import { sudoSaveErrorToast } from '../lib/sudoUserMessages'
import { usePlatform } from '../context/PlatformContext'
import { PageSkeleton } from '../components/Skeleton'

interface UserEntry {
  name: string
  uid: number
}

const UserManagement: React.FC = () => {
  const { t } = useTranslation()
  const { pageSubtitleLabel } = usePlatform()
  const [systemUsers, setSystemUsers] = useState<UserEntry[]>([])
  const [humanUsers, setHumanUsers] = useState<UserEntry[]>([])
  const [showNewUserForm, setShowNewUserForm] = useState(false)
  const [loading, setLoading] = useState(false)
  const [usersLoading, setUsersLoading] = useState(true)
  const [newUser, setNewUser] = useState({
    username: '',
    email: '',
    role: 'user',
    create_ssh_key: false,
    password: '',
    sudo_password: '',
  })
  const [requiresSudoPassword, setRequiresSudoPassword] = useState(false)
  const [sudoPasswordSaved, setSudoPasswordSaved] = useState(false)
  const [sudoSkipTest, setSudoSkipTest] = useState(true)

  // Prüfe ob sudo-Passwort bereits gespeichert ist
  useEffect(() => {
    const saved = sessionStorage.getItem('sudo_password_saved')
    if (saved === 'true') {
      setSudoPasswordSaved(true)
    }
  }, [])

  useEffect(() => {
    loadUsers()
  }, [])

  const loadUsers = async () => {
    try {
      const response = await fetchApi('/api/users')
      const data = await response.json()
      let sys = data.system_users || []
      let human = data.human_users || []
      // Fallback: alte API oder leere Aufteilung – alle in human_users anzeigen
      if (sys.length === 0 && human.length === 0 && Array.isArray(data.users) && data.users.length > 0) {
        human = data.users.map((name: string, i: number) => ({ name, uid: 1000 + i }))
      }
      setSystemUsers(sys)
      setHumanUsers(human)
    } catch (error) {
      toast.error(t('pages.users.loadError'))
    } finally {
      setUsersLoading(false)
    }
  }

  const saveSudoPassword = async (forceSkipTest = false) => {
    if (!newUser.sudo_password) {
      toast.error(t('pages.users.sudoPasswordRequiredEnter'))
      return
    }

    setLoading(true)
    try {
      const response = await fetchApi('/api/users/sudo-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sudo_password: newUser.sudo_password,
          skip_test: forceSkipTest || sudoSkipTest,
        }),
      })
      let data: { status?: string; message?: string; detail?: string } = {}
      try {
        data = await response.json()
      } catch {
        toast.error(t('sudo.dialog.toast.invalidResponse'))
        return
      }
      if (data.status === 'success') {
        toast.success(t('pages.users.sudoSaved'))
        setSudoPasswordSaved(true)
        sessionStorage.setItem('sudo_password_saved', 'true')
        setRequiresSudoPassword(false)
      } else {
        toast.error(sudoSaveErrorToast(data.message || data.detail, t), { duration: 6000 })
      }
    } catch (error) {
      const isTimeout = error instanceof Error && error.name === 'AbortError'
      toast.error(isTimeout ? t('sudo.dialog.toast.sudoTestTimeout') : t('sudo.dialog.toast.saveFailedServer'), {
        duration: 6000,
      })
      console.error('saveSudoPassword:', error)
    } finally {
      setLoading(false)
    }
  }

  const createUser = async () => {
    if (!newUser.username) {
      toast.error(t('pages.users.usernameRequired'))
      return
    }

    if (requiresSudoPassword && !newUser.sudo_password) {
      toast.error(t('pages.users.sudoRequired'))
      return
    }

    setLoading(true)
    try {
      const response = await fetchApi('/api/users/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newUser),
      })
      const data = await response.json()
      
      if (data.status === 'success') {
        toast.success(t('pages.users.created', { name: newUser.username }))
        // Sudo-Passwort für Session speichern (Passwort bereits durch Erstellung validiert)
        if (newUser.sudo_password) {
          await saveSudoPassword(true)
        }
        setNewUser({ username: '', email: '', role: 'user', create_ssh_key: false, password: '', sudo_password: '' })
        setRequiresSudoPassword(false)
        setShowNewUserForm(false)
        loadUsers()
      } else {
        if (data.requires_sudo_password) {
          setRequiresSudoPassword(true)
          toast.error(t('pages.users.sudoRequired'))
        } else {
          toast.error(data.message || t('pages.users.createFailed'))
        }
      }
    } catch (error) {
      toast.error(t('pages.users.createFailed'))
    } finally {
      setLoading(false)
    }
  }

  const deleteUser = async (username: string) => {
    if (!window.confirm(t('pages.users.confirmDelete', { name: username }))) return

    // Prüfe ob sudo-Passwort gespeichert ist
    const savedPassword = sessionStorage.getItem('sudo_password_saved')
    let sudoPassword = ''
    
    if (savedPassword !== 'true') {
      sudoPassword = prompt(t('pages.users.sudoPrompt'))
      if (!sudoPassword) {
        toast.error(t('pages.users.sudoRequired'))
        return
      }
    } else {
      // Verwende gespeichertes Passwort aus dem State
      sudoPassword = newUser.sudo_password || ''
      if (!sudoPassword) {
        sudoPassword = prompt(t('pages.users.sudoPrompt'))
        if (!sudoPassword) {
          toast.error(t('pages.users.sudoRequired'))
          return
        }
      }
    }

    setLoading(true)
    try {
      const response = await fetchApi(`/api/users/${username}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sudo_password: sudoPassword }),
      })
      const data = await response.json()
      
      if (data.status === 'success') {
        toast.success(t('pages.users.deleted', { name: username }))
        loadUsers()
      } else {
        if (data.requires_sudo_password) {
          toast.error(t('pages.users.sudoRequired'))
        } else {
          toast.error(data.message || t('pages.users.deleteFailed'))
        }
      }
    } catch (error) {
      toast.error(t('pages.users.deleteFailed'))
    } finally {
      setLoading(false)
    }
  }

  const getRoleColor = (role: string) => {
    const colors: Record<string, string> = {
      admin: 'bg-red-900/50 text-red-300',
      developer: 'bg-blue-900/50 text-blue-300',
      user: 'bg-slate-700 text-slate-300',
      guest: 'bg-slate-600 text-slate-400',
    }
    return colors[role] || colors.user
  }

  const getRoleLabel = (role: string) => {
    const labels: Record<string, string> = {
      admin: t('pages.users.role.admin'),
      developer: t('pages.users.role.developer'),
      user: t('pages.users.role.user'),
      guest: t('pages.users.role.guest'),
    }
    return labels[role] || role
  }

  if (usersLoading) {
    return <PageSkeleton cards={2} hasList listRows={5} />
  }

  return (
    <div className="space-y-8 animate-fade-in">
      <div>
        <div className="page-title-category mb-2 inline-flex">
          <h1 className="flex items-center gap-3">
            <Users className="text-blue-500" />
            {t('pages.users.title')}
          </h1>
        </div>
        <p className="text-slate-400">{t('pages.users.subtitle', { platform: pageSubtitleLabel })}</p>
      </div>

      <div className="grid lg:grid-cols-4 gap-6">
        <div className="lg:col-span-3 space-y-6">
          {/* Systembenutzer / Dienste (nur Anzeige) */}
          <div className="card">
            <h2 className="text-2xl font-bold text-white mb-2">{t('pages.users.systemTitle')}</h2>
            <p className="text-sm text-slate-400 mb-4">
              {t('pages.users.systemDesc')}
            </p>
            <div className="space-y-2 max-h-48 overflow-y-auto">
              {systemUsers.map((u) => (
                <div
                  key={u.name}
                  className="p-3 bg-slate-700/30 rounded-lg flex items-center justify-between text-slate-400"
                >
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-xs text-slate-500 w-8">UID {u.uid}</span>
                    <span className="font-medium text-slate-300">{u.name}</span>
                  </div>
                  <span className="text-xs text-slate-500">{t('pages.users.readOnly')}</span>
                </div>
              ))}
              {systemUsers.length === 0 && (
                <p className="text-sm text-slate-500">{t('pages.users.noSystemUsers')}</p>
              )}
            </div>
          </div>

          {/* Benutzer (Personen) – anlegen, löschen */}
          <div className="card">
            <div className="flex items-center justify-between mb-6">
              <div>
                <h2 className="text-2xl font-bold text-white">{t('pages.users.humanTitle')}</h2>
                <p className="text-sm text-slate-400 mt-1">
                  {t('pages.users.humanDesc')}
                </p>
              </div>
              <button
                onClick={() => setShowNewUserForm(!showNewUserForm)}
                className="btn-primary flex items-center gap-2"
              >
                <Plus size={20} />
                {t('pages.users.newUser')}
              </button>
            </div>

            {/* New User Form */}
            {showNewUserForm && (
              <div className="mb-6 p-4 bg-slate-700/50 rounded-lg border border-slate-600 space-y-4">
                <div className="grid md:grid-cols-2 gap-4">
                  <input
                    type="text"
                    placeholder={t('pages.users.usernamePlaceholder')}
                    value={newUser.username}
                    onChange={(e) => setNewUser({ ...newUser, username: e.target.value })}
                    className="bg-slate-800 border border-slate-600 rounded px-3 py-2 text-white focus:outline-none focus:border-sky-600"
                  />
                  <input
                    type="email"
                    placeholder={t('pages.users.emailPlaceholder')}
                    value={newUser.email}
                    onChange={(e) => setNewUser({ ...newUser, email: e.target.value })}
                    className="bg-slate-800 border border-slate-600 rounded px-3 py-2 text-white focus:outline-none focus:border-sky-600"
                  />
                </div>

                <div className="grid md:grid-cols-2 gap-4">
                  <select
                    value={newUser.role}
                    onChange={(e) => setNewUser({ ...newUser, role: e.target.value })}
                    className="bg-slate-800 border border-slate-600 rounded px-3 py-2 text-white focus:outline-none focus:border-sky-600"
                  >
                    <option value="user">{t('pages.users.role.user')}</option>
                    <option value="developer">{t('pages.users.role.developer')}</option>
                    <option value="admin">{t('pages.users.role.admin')}</option>
                    <option value="guest">{t('pages.users.role.guest')}</option>
                  </select>

                  <input
                    type="password"
                    placeholder={t('pages.users.passwordPlaceholder')}
                    value={newUser.password}
                    onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
                    className="bg-slate-800 border border-slate-600 rounded px-3 py-2 text-white focus:outline-none focus:border-sky-600"
                  />
                </div>

                {(requiresSudoPassword || !sudoPasswordSaved) && (
                  <div className="p-3 bg-yellow-900/30 border border-yellow-600/50 rounded-lg">
                    <label className="block text-yellow-300 font-semibold mb-2">
                      {sudoPasswordSaved ? t('pages.users.sudoLabelSaved') : t('pages.users.sudoLabelRequired')}
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="password"
                        placeholder={t('pages.users.sudoPlaceholder')}
                        value={newUser.sudo_password}
                        onChange={(e) => setNewUser({ ...newUser, sudo_password: e.target.value })}
                        className="flex-1 bg-slate-800 border border-yellow-600 rounded px-3 py-2 text-white focus:outline-none focus:border-yellow-500"
                      />
                      {!sudoPasswordSaved && (
                        <button
                          onClick={saveSudoPassword}
                          disabled={loading || !newUser.sudo_password}
                          className="btn-secondary whitespace-nowrap"
                        >
                          {t('pages.users.saveForSession')}
                        </button>
                      )}
                    </div>
                    <p className="text-xs text-yellow-400 mt-1">
                      {sudoPasswordSaved 
                        ? t('pages.users.sudoHintSaved')
                        : t('pages.users.sudoHintNotSaved')}
                    </p>
                    {!sudoPasswordSaved && (
                      <label className="mt-2 flex items-center gap-2 cursor-pointer text-yellow-400/90 text-xs">
                        <input
                          type="checkbox"
                          checked={sudoSkipTest}
                          onChange={(e) => setSudoSkipTest(e.target.checked)}
                          className="rounded border-yellow-600 bg-slate-800"
                        />
                        {t('pages.users.sudoSkipTest')}
                      </label>
                    )}
                  </div>
                )}

                <label className="flex items-center gap-2 text-slate-300">
                  <input
                    type="checkbox"
                    checked={newUser.create_ssh_key}
                    onChange={(e) => setNewUser({ ...newUser, create_ssh_key: e.target.checked })}
                    className="w-4 h-4 accent-sky-600"
                  />
                  {t('pages.users.generateSshKey')}
                </label>

                <div className="flex gap-2">
                  <button
                    onClick={createUser}
                    disabled={loading}
                    className="btn-primary flex-1"
                  >
                    {loading ? t('pages.users.creating') : t('pages.users.create')}
                  </button>
                  <button
                    onClick={() => setShowNewUserForm(false)}
                    className="btn-secondary flex-1"
                  >
                    {t('pages.users.cancel')}
                  </button>
                </div>
              </div>
            )}

            {/* Human users list */}
            <div className="space-y-2">
              {humanUsers.map((u) => (
                <div
                  key={u.name}
                  className="p-4 bg-slate-700/30 rounded-lg hover:bg-slate-700/50 flex items-center justify-between transition-all group"
                >
                  <div className="flex items-center gap-4">
                    <div className="w-10 h-10 bg-gradient-to-br from-sky-400 to-sky-600 rounded-full flex items-center justify-center text-white font-bold">
                      {u.name.charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <p className="font-semibold text-white">{u.name}</p>
                      <p className="text-xs text-slate-400">UID {u.uid} · /home/{u.name}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                    <button className="p-2 hover:bg-slate-600 rounded transition-all" title={t('pages.users.settingsInDev')}>
                      <Settings size={18} className="text-slate-300" />
                    </button>
                    <button
                      onClick={() => deleteUser(u.name)}
                      className="p-2 hover:bg-red-600/50 rounded transition-all"
                      title={t('pages.users.deleteUser')}
                    >
                      <Trash2 size={18} className="text-red-400" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {humanUsers.length === 0 && !showNewUserForm && (
              <div className="text-center py-8 text-slate-400">
                {t('pages.users.noHumanUsers')}
              </div>
            )}
          </div>
        </div>

        {/* Info Panel */}
        <div className="space-y-4">
          <div className="card bg-gradient-to-br from-blue-900/30 to-blue-900/10 border-blue-500/50">
            <h3 className="text-lg font-bold text-blue-300 mb-3">{t('pages.users.rolesTitle')}</h3>
            <div className="space-y-3">
              <div>
                <p className="font-semibold text-white">{t('pages.users.role.admin')}</p>
                <p className="text-xs text-slate-400">{t('pages.users.roleDesc.admin')}</p>
              </div>
              <div>
                <p className="font-semibold text-white">{t('pages.users.role.developer')}</p>
                <p className="text-xs text-slate-400">{t('pages.users.roleDesc.developer')}</p>
              </div>
              <div>
                <p className="font-semibold text-white">{t('pages.users.role.user')}</p>
                <p className="text-xs text-slate-400">{t('pages.users.roleDesc.user')}</p>
              </div>
              <div>
                <p className="font-semibold text-white">{t('pages.users.role.guest')}</p>
                <p className="text-xs text-slate-400">{t('pages.users.roleDesc.guest')}</p>
              </div>
            </div>
            <p className="text-xs text-slate-500 mt-2">{t('pages.users.moreRoles')}</p>
          </div>

          <div className="card bg-gradient-to-br from-green-900/30 to-green-900/10 border-green-500/50">
            <h3 className="text-lg font-bold text-green-300 mb-3">{t('pages.users.sshTitle')}</h3>
            <p className="text-sm text-slate-300 mb-3">
              {t('pages.users.sshDesc')}
            </p>
            <button className="w-full btn-secondary text-sm">
              {t('pages.users.manageKeys')}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

export default UserManagement
