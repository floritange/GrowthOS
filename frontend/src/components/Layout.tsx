import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import * as api from '../api'
import { useStore } from '../store'
import { IconBook, IconChat, IconLoader, IconLogout, IconRocket, IconSend, IconStars, IconTarget, IconTree, IconUser, IconX, IconZap } from './SketchIcons'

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
  const [globalChatOpen, setGlobalChatOpen] = useState(false)
  const [globalChatInput, setGlobalChatInput] = useState('')
  const [globalChatStreaming, setGlobalChatStreaming] = useState(false)
  const [globalChatMessages, setGlobalChatMessages] = useState<Array<{ role: 'user' | 'assistant'; content: string }>>([])
  const globalChatScrollRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!globalChatOpen) return
    if (globalChatMessages.length === 0 && !globalChatStreaming) return
    const node = globalChatScrollRef.current
    if (!node) return
    node.scrollTop = node.scrollHeight
  }, [globalChatOpen, globalChatMessages, globalChatStreaming])

  const handleLogout = () => {
    localStorage.removeItem('user_id')
    setUser(null)
    window.location.reload()
  }

  const sendGlobalChat = async () => {
    const prompt = globalChatInput.trim()
    if (!prompt || globalChatStreaming) return

    const userMessage = { role: 'user' as const, content: prompt }
    const history = [...globalChatMessages, userMessage]

    setGlobalChatInput('')
    setGlobalChatStreaming(true)
    setGlobalChatMessages(prev => [...prev, userMessage, { role: 'assistant', content: '' }])

    try {
      const response = await api.ai.chat(history.map(message => ({ role: message.role, content: message.content })))
      if (!response.ok || !response.body) {
        throw new Error('Chat request failed')
      }

      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''
      let streamDone = false

      while (true) {
        const { done, value } = await reader.read()
        if (done) break

        buffer += decoder.decode(value, { stream: true })
        const lines = buffer.split('\n')
        buffer = lines.pop() || ''

        for (const line of lines) {
          if (!line.startsWith('data: ')) continue

          try {
            const json = JSON.parse(line.slice(6)) as { delta?: string; done?: boolean }
            if (json.done) {
              streamDone = true
              break
            }
            if (json.delta) {
              setGlobalChatMessages(prev => {
                if (prev.length === 0) return prev
                const next = [...prev]
                const lastIndex = next.length - 1
                const last = next[lastIndex]
                if (last.role !== 'assistant') return prev
                next[lastIndex] = { ...last, content: `${last.content}${json.delta}` }
                return next
              })
            }
          } catch {}
        }

        if (streamDone) break
      }
    } catch {
      setGlobalChatMessages(prev => {
        if (prev.length === 0) return prev
        const next = [...prev]
        const lastIndex = next.length - 1
        const last = next[lastIndex]
        if (last.role !== 'assistant') return prev
        next[lastIndex] = { ...last, content: last.content || 'Sorry, I could not respond right now.' }
        return next
      })
    } finally {
      setGlobalChatStreaming(false)
    }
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

      <div className={`fixed inset-0 z-[60] transition-opacity duration-200 ${globalChatOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'}`}>
        <button type="button" onClick={() => setGlobalChatOpen(false)} className="absolute inset-0 bg-ink/20" aria-label="Close chat" />
        <div className={`absolute right-0 bottom-0 w-full sm:w-[360px] max-h-[500px] h-[78vh] sm:h-[500px] sketch-card bg-paper/95 p-3 flex flex-col transition-transform duration-200 ${globalChatOpen ? 'translate-y-0 sm:translate-x-0' : 'translate-y-full sm:translate-y-0 sm:translate-x-full'}`}>
          <div className="flex items-center justify-between border-b-2 border-sketch-faint pb-2">
            <p className="font-hand font-bold text-ink flex items-center gap-1.5">
              <IconChat className="w-4 h-4 text-accent" />
              AI Chat
            </p>
            <button type="button" onClick={() => setGlobalChatOpen(false)} className="btn-ghost text-xs inline-flex items-center gap-1">
              <IconX className="w-3.5 h-3.5" />
              Close
            </button>
          </div>

          <div ref={globalChatScrollRef} className="flex-1 overflow-y-auto space-y-2 py-3 pr-1">
            {globalChatMessages.length === 0 && (
              <p className="text-xs font-body text-sketch-line">Ask anything. This chat is not tied to a note.</p>
            )}
            {globalChatMessages.map((message, index) => (
              <div key={`${message.role}-${index}`} className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`max-w-[88%] px-3 py-2 text-sm font-body whitespace-pre-wrap ${message.role === 'user' ? 'bg-primary/10 text-ink' : 'bg-accent/5 text-ink border border-accent/20'}`}
                  style={{ borderRadius: '12px 4px 12px 4px' }}
                >
                  {message.content || (globalChatStreaming && message.role === 'assistant' ? <span className="inline-flex items-center gap-1 text-sketch-line"><span className="w-1.5 h-1.5 rounded-full bg-accent animate-pulse" />Thinking...</span> : '')}
                </div>
              </div>
            ))}
            {globalChatStreaming && globalChatMessages.length > 0 && globalChatMessages[globalChatMessages.length - 1]?.content && (
              <p className="text-xs font-body text-sketch-line animate-pulse">Thinking...</p>
            )}
          </div>

          <div className="pt-2 border-t-2 border-sketch-faint flex items-center gap-2">
            <input
              value={globalChatInput}
              onChange={event => setGlobalChatInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  sendGlobalChat().catch(() => {})
                }
              }}
              disabled={globalChatStreaming}
              placeholder="Message AI..."
              className="input-field text-sm"
            />
            <button
              type="button"
              onClick={() => { sendGlobalChat().catch(() => {}) }}
              disabled={globalChatStreaming || !globalChatInput.trim()}
              className="btn-primary text-sm inline-flex items-center gap-1 px-3"
            >
              {globalChatStreaming ? <IconLoader className="w-4 h-4" /> : <IconSend className="w-4 h-4" />}
              Send
            </button>
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={() => setGlobalChatOpen(true)}
        className="fixed z-[60] bottom-20 sm:bottom-6 right-4 w-14 h-14 rounded-full bg-accent text-white shadow-sketch border-2 border-accent-dark hover:translate-y-[-1px] transition-transform inline-flex items-center justify-center"
        aria-label="Open AI chat"
      >
        <IconChat className="w-6 h-6" />
      </button>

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
