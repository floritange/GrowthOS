import { lazy, Suspense } from 'react'
import { useStore } from '../store'
import { IconStars, IconTarget, IconZap, IconTree, IconBook, IconUser, IconLogout, IconRocket, IconLoader } from './SketchIcons'

const HomeView = lazy(() => import('./HomeView'))
const GoalsView = lazy(() => import('./GoalsView'))
const SkillsView = lazy(() => import('./SkillsView'))
const LearnView = lazy(() => import('./LearnView'))
const ProfileView = lazy(() => import('./ProfileView'))

const NAV_ITEMS = [
  { key: 'home' as const, label: 'Home', icon: IconRocket },
  { key: 'goals' as const, label: 'Goals', icon: IconTarget },
  { key: 'skills' as const, label: 'Skills', icon: IconTree },
  { key: 'learn' as const, label: 'Learn', icon: IconBook },
  { key: 'profile' as const, label: 'Profile', icon: IconUser },
] as const

function ViewLoader() {
  return (
    <div className="sketch-card p-12 flex items-center justify-center gap-2 text-sketch-line font-hand font-bold">
      <IconLoader className="w-5 h-5 text-primary" /> Loading...
    </div>
  )
}

export default function Layout() {
  const { currentView, setView, user, setUser, stats } = useStore()

  const handleLogout = () => {
    localStorage.removeItem('user_id')
    setUser(null)
    window.location.reload()
  }

  return (
    <div className="min-h-screen flex flex-col pb-16 sm:pb-0">
      <header className="sticky top-0 z-50 bg-paper/95 backdrop-blur-sm border-b-2 border-sketch-border px-4 py-2" style={{ boxShadow: '0 3px 0 #C4B5A0' }}>
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 flex items-center justify-center bg-primary/10 border-2 border-primary/30" style={{ borderRadius: '8px 3px 8px 3px' }}>
              <IconStars className="w-5 h-5 text-primary" />
            </div>
            <h1 className="text-xl font-hand font-bold text-primary hidden sm:block sketch-underline">
              GrowthOS
            </h1>
          </div>

          <nav className="hidden sm:flex items-center gap-1">
            {NAV_ITEMS.map(({ key, label, icon: Icon }) => (
              <button type="button" key={key} onClick={() => setView(key)}
                className={`nav-item ${currentView === key ? 'nav-item-active' : 'nav-item-inactive'}`}>
                <Icon className="w-5 h-5" />
                <span>{label}</span>
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            {stats && (
              <div className="hidden md:flex items-center gap-3 text-xs text-sketch-line font-hand font-bold mr-2">
                <span className="flex items-center gap-1">
                  <IconTarget className="w-3.5 h-3.5" />
                  {stats.completion_rate}%
                </span>
                <span className="flex items-center gap-1">
                  <IconZap className="w-3.5 h-3.5 text-gold" />
                  {stats.streak_days}d
                </span>
              </div>
            )}
            <div className="hidden sm:flex items-center gap-2 px-2 py-1 bg-fresh-50 border-2 border-sketch-faint" style={{ borderRadius: '6px 2px 6px 2px' }}>
              <IconUser className="w-4 h-4 text-sketch-line" />
              <span className="text-sm font-bold font-hand text-ink">
                {user?.display_name}
              </span>
            </div>
            <button type="button" onClick={handleLogout} className="p-2 text-sketch-line hover:text-rose transition-colors">
              <IconLogout className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto p-4">
        <Suspense fallback={<ViewLoader />}>
          {currentView === 'home' && <HomeView />}
          {currentView === 'goals' && <GoalsView />}
          {currentView === 'skills' && <SkillsView />}
          {currentView === 'learn' && <LearnView />}
          {currentView === 'profile' && <ProfileView />}
        </Suspense>
      </main>

      <nav className="sm:hidden fixed bottom-0 inset-x-0 bg-paper/95 backdrop-blur-sm border-t-2 border-sketch-border px-2 py-1 z-50" style={{ boxShadow: '0 -2px 0 #C4B5A0' }}>
        <div className="flex justify-around">
          {NAV_ITEMS.map(({ key, label, icon: Icon }) => (
            <button type="button" key={key} onClick={() => setView(key)}
              className={`nav-item ${currentView === key ? 'nav-item-active' : 'nav-item-inactive'}`}>
              <Icon className="w-5 h-5" />
              <span className="text-[10px]">{label}</span>
            </button>
          ))}
        </div>
      </nav>
    </div>
  )
}
