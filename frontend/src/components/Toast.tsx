import { useState, useEffect, useCallback } from 'react'
import { IconCheck, IconX, IconSparkle, IconZap } from './SketchIcons'

interface ToastItem {
  id: number
  message: string
  type: 'success' | 'error' | 'info' | 'warning'
}

let addToastFn: ((message: string, type?: ToastItem['type']) => void) | null = null

export function toast(message: string, type: ToastItem['type'] = 'success') {
  addToastFn?.(message, type)
}

const ICONS = {
  success: IconCheck,
  error: IconX,
  info: IconSparkle,
  warning: IconZap,
}

const COLORS = {
  success: 'bg-fresh-50 border-primary/40 text-primary-dark',
  error: 'bg-rose-light border-rose/40 text-rose-dark',
  info: 'bg-paper border-sketch-border text-ink',
  warning: 'bg-fresh-100 border-gold/40 text-ink',
}

export default function ToastContainer() {
  const [toasts, setToasts] = useState<ToastItem[]>([])

  const addToast = useCallback((message: string, type: ToastItem['type'] = 'success') => {
    const id = Date.now()
    setToasts(prev => [...prev, { id, message, type }])
    setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), 3000)
  }, [])

  useEffect(() => { addToastFn = addToast; return () => { addToastFn = null } }, [addToast])

  if (toasts.length === 0) return null

  return (
    <div className="fixed top-4 right-4 z-[100] flex flex-col gap-2 max-w-sm">
      {toasts.map(t => {
        const Icon = ICONS[t.type]
        return (
          <div key={t.id}
            className={`flex items-center gap-3 px-4 py-3 rounded-xl border shadow-lg animate-grow-in ${COLORS[t.type]}`}>
            <Icon className="w-5 h-5 flex-shrink-0" />
            <p className="text-sm font-medium flex-1">{t.message}</p>
            <button onClick={() => setToasts(prev => prev.filter(x => x.id !== t.id))}
              className="p-0.5 hover:opacity-60"><IconX className="w-4 h-4" /></button>
          </div>
        )
      })}
    </div>
  )
}
