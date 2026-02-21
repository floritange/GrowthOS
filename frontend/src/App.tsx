import { useEffect, useState } from 'react'
import { useStore } from './store'
import { auth } from './api'
import Layout from './components/Layout'
import Login from './components/Login'
import ToastContainer from './components/Toast'

export default function App() {
  const { user, setUser, loadBootstrap, loading } = useStore()
  const [checking, setChecking] = useState(true)

  useEffect(() => {
    const uid = localStorage.getItem('user_id')
    if (uid) {
      auth.me()
        .then((u) => { setUser(u); return loadBootstrap() })
        .catch(() => localStorage.removeItem('user_id'))
        .finally(() => setChecking(false))
    } else {
      setChecking(false)
    }
  }, [])

  if (checking || loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-fresh-50">
        <div className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 border-4 border-primary/30 border-t-primary rounded-full animate-spin" />
          <p className="text-slate-400 font-medium">Loading GrowthOS...</p>
        </div>
      </div>
    )
  }

  if (!user) {
    return <Login onLogin={async (u) => {
      localStorage.setItem('user_id', String(u.id))
      setUser(u)
      await loadBootstrap()
    }} />
  }

  return (
    <>
      <Layout />
      <ToastContainer />
    </>
  )
}
