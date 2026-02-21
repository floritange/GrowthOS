import { useState } from 'react'
import { auth } from '../api'
import type { User } from '../types'
import { IconSparkle, IconRocket, IconStars } from './SketchIcons'

export default function Login({ onLogin }: { onLogin: (u: User) => void }) {
  const [isRegister, setIsRegister] = useState(false)
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      const user = isRegister
        ? await auth.register({ username, password, display_name: displayName || username })
        : await auth.login({ username, password })
      onLogin(user)
    } catch (err: any) {
      setError(err.response?.data?.error || 'Something went wrong')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4 relative overflow-hidden"
      style={{ background: 'linear-gradient(135deg, #FFF8EE 0%, #FFE4B8 30%, #FBCFE8 60%, #BAE6FD 100%)' }}>
      <div className="absolute inset-0 overflow-hidden opacity-30"
        style={{ backgroundImage: 'repeating-linear-gradient(0deg,transparent,transparent 27px,#C4B5A0 27px,#C4B5A0 28px),repeating-linear-gradient(90deg,transparent,transparent 27px,#C4B5A0 27px,#C4B5A0 28px)', backgroundSize: '28px 28px' }} />
      <div className="absolute inset-0 overflow-hidden">
        {Array.from({ length: 30 }).map((_, i) => (
          <div key={i} className="absolute" style={{
            left: `${Math.random() * 100}%`,
            top: `${Math.random() * 100}%`,
            opacity: Math.random() * 0.15 + 0.05,
            animation: `float ${3 + Math.random() * 4}s ease-in-out infinite`,
            animationDelay: `${Math.random() * 3}s`,
          }}>
            <IconStars className="w-6 h-6 text-primary" />
          </div>
        ))}
      </div>

      <div className="sketch-card p-8 w-full max-w-md relative z-10 bg-paper">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 mb-4 bg-primary/10 border-2 border-primary/30" style={{ borderRadius: '12px 4px 12px 4px' }}>
            <IconSparkle className="w-8 h-8 text-primary" />
          </div>
          <h1 className="text-4xl font-hand font-bold text-ink mb-2 sketch-underline inline-block">GrowthOS</h1>
          <p className="text-sketch-line text-sm font-hand font-bold mt-3">Your constellation of growth ✨</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {isRegister && (
            <div>
              <label className="label-text">Display Name</label>
              <input className="input-field" placeholder="Alex Chen" value={displayName} onChange={e => setDisplayName(e.target.value)} />
            </div>
          )}
          <div>
            <label className="label-text">Username</label>
            <input className="input-field" placeholder="username" value={username} onChange={e => setUsername(e.target.value)} required />
          </div>
          <div>
            <label className="label-text">Password</label>
            <input className="input-field" type="password" placeholder="********" value={password} onChange={e => setPassword(e.target.value)} required />
          </div>

          {error && <p className="text-rose text-sm text-center font-hand font-bold">{error}</p>}

          <button type="submit" disabled={submitting}
            className="w-full btn-primary flex items-center justify-center gap-2 py-3 text-lg">
            <IconRocket className="w-5 h-5" />
            {submitting ? 'Loading...' : isRegister ? 'Create Account' : 'Launch!'}
          </button>
        </form>

        <p className="text-center text-sketch-line text-sm mt-6 font-hand">
          {isRegister ? 'Already have an account?' : "Don't have an account?"}{' '}
          <button type="button" onClick={() => { setIsRegister(!isRegister); setError('') }}
            className="text-primary font-bold hover:underline">
            {isRegister ? 'Sign in' : 'Register'}
          </button>
        </p>

        <div className="mt-4 pt-4 border-t-2 border-dashed border-sketch-faint text-center">
          <button type="button" onClick={async () => {
            setSubmitting(true)
            try {
              const user = await auth.login({ username: 'demo', password: 'demo123' })
              onLogin(user)
            } catch { setError('Demo account not available') }
            finally { setSubmitting(false) }
          }} className="text-sm font-hand font-bold text-sketch-line hover:text-primary transition-colors">
            Try demo account →
          </button>
        </div>
      </div>
    </div>
  )
}
