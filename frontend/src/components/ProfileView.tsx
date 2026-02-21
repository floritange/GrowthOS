import { useEffect, useMemo, useState } from 'react'
import * as api from '../api'
import { useStore } from '../store'
import type { AIWeeklyReview, HeatmapEntry, ReviewData, TrendItem, User } from '../types'
import { IconLoader, IconRocket, IconSparkle, IconStar, IconTarget, IconUser, IconZap } from './SketchIcons'
import { toast } from './Toast'

type ProfileTab = 'overview' | 'achievements' | 'settings'
type WeeklyMetricKey = keyof ReviewData['metrics']

interface MetricConfig {
  key: WeeklyMetricKey
  label: string
  format: (value: number) => string
}

interface HeatmapCell {
  date: string
  minutes: number
  inRange: boolean
}

interface AchievementBadge {
  id: string
  title: string
  detail: string
  category: 'Milestone' | 'Streak' | 'Notes'
  achieved: boolean
}

const PRIMARY_METRICS: MetricConfig[] = [
  { key: 'completions', label: 'Completions', format: (v) => String(v) },
  { key: 'hours', label: 'Hours', format: (v) => `${v.toFixed(1)}h` },
  { key: 'notes_count', label: 'Notes', format: (v) => String(v) },
  { key: 'notes_avg_quality', label: 'Avg Quality', format: (v) => v.toFixed(1) },
]

const EXTENDED_METRICS: MetricConfig[] = [
  ...PRIMARY_METRICS,
  { key: 'articles_read', label: 'Articles', format: (v) => String(v) },
  { key: 'interactions', label: 'Interactions', format: (v) => String(v) },
  { key: 'habit_rate', label: 'Habit Rate', format: (v) => `${v.toFixed(1)}%` },
]

const STREAK_THRESHOLDS = [7, 30, 60, 100]
const NOTE_THRESHOLDS = [1, 10, 30, 80]

function dateOnly(d: Date) {
  return d.toISOString().slice(0, 10)
}

function formatDate(value: string | null) {
  if (!value) return 'recently'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return 'recently'
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

function getTrend(item: TrendItem | undefined, fallbackCurrent: number) {
  if (item) {
    return {
      current: item.current,
      previous: item.previous,
      delta: item.delta,
      trend: item.trend,
    }
  }
  return {
    current: fallbackCurrent,
    previous: 0,
    delta: 0,
    trend: 'flat' as const,
  }
}

function deltaArrow(delta: number) {
  if (delta > 0) return '\u2191'
  if (delta < 0) return '\u2193'
  return '\u2192'
}

function deltaTone(trend: 'up' | 'down' | 'flat') {
  if (trend === 'up') return 'text-primary'
  if (trend === 'down') return 'text-rose'
  return 'text-sketch-line'
}

function LearningHeatmap({ data }: { data: HeatmapEntry[] }) {
  const { weeks, maxMinutes } = useMemo(() => {
    const lookup = new Map(data.map((item) => [item.date, item.total_minutes]))
    const today = new Date()
    today.setHours(0, 0, 0, 0)

    const rangeStart = new Date(today)
    rangeStart.setDate(rangeStart.getDate() - 364)

    const gridStart = new Date(rangeStart)
    gridStart.setDate(gridStart.getDate() - gridStart.getDay())

    const totalDays = Math.ceil((today.getTime() - gridStart.getTime()) / 86400000) + 1
    const weekCount = Math.ceil(totalDays / 7)
    const cells: HeatmapCell[] = []

    for (let i = 0; i < weekCount * 7; i += 1) {
      const day = new Date(gridStart)
      day.setDate(gridStart.getDate() + i)
      const iso = dateOnly(day)
      const inRange = day >= rangeStart && day <= today
      cells.push({
        date: iso,
        minutes: inRange ? (lookup.get(iso) || 0) : 0,
        inRange,
      })
    }

    const grouped = Array.from({ length: weekCount }, () => [] as HeatmapCell[])
    cells.forEach((cell, idx) => {
      grouped[Math.floor(idx / 7)].push(cell)
    })

    return {
      weeks: grouped,
      maxMinutes: Math.max(1, ...data.map((item) => item.total_minutes)),
    }
  }, [data])

  const cellColor = (cell: HeatmapCell) => {
    if (!cell.inRange || cell.minutes <= 0) return 'transparent'
    const ratio = cell.minutes / maxMinutes
    if (ratio < 0.34) return '#CFE8C8'
    if (ratio < 0.67) return '#8FBE89'
    return '#3D6B3C'
  }

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto pb-1">
        <div className="inline-flex gap-[3px] min-w-max">
          {weeks.map((week) => (
            <div key={week[0]?.date || 'week'} className="grid grid-rows-7 gap-[3px]">
              {week.map((cell) => (
                <div
                  key={cell.date}
                  className="w-[11px] h-[11px] border border-sketch-faint/70"
                  style={{
                    borderRadius: '3px',
                    backgroundColor: cellColor(cell),
                    opacity: cell.inRange ? 1 : 0.25,
                  }}
                  title={`${cell.date}: ${cell.minutes} min`}
                />
              ))}
            </div>
          ))}
        </div>
      </div>
      <div className="flex items-center justify-between text-[10px] font-body text-sketch-line">
        <span>Past 365 days</span>
        <div className="flex items-center gap-1.5">
          <span>Less</span>
          <span className="w-3 h-3 border border-sketch-faint" style={{ borderRadius: '3px', backgroundColor: 'transparent' }} />
          <span className="w-3 h-3 border border-sketch-faint" style={{ borderRadius: '3px', backgroundColor: '#CFE8C8' }} />
          <span className="w-3 h-3 border border-sketch-faint" style={{ borderRadius: '3px', backgroundColor: '#8FBE89' }} />
          <span className="w-3 h-3 border border-sketch-faint" style={{ borderRadius: '3px', backgroundColor: '#3D6B3C' }} />
          <span>More</span>
        </div>
      </div>
    </div>
  )
}

export default function ProfileView() {
  const { user, goals, notes, people, tasks, stats, setUser } = useStore()
  const [tab, setTab] = useState<ProfileTab>('overview')
  const [overviewStats, setOverviewStats] = useState<typeof stats>(stats)
  const [weeklyStats, setWeeklyStats] = useState<ReviewData | null>(null)
  const [aiWeeklyReview, setAiWeeklyReview] = useState<AIWeeklyReview | null>(null)
  const [heatmapData, setHeatmapData] = useState<HeatmapEntry[]>([])
  const [streakData, setStreakData] = useState<{ streak: number; longest: number } | null>(null)
  const [loading, setLoading] = useState(true)

  const [vision, setVision] = useState(user?.vision || '')
  const [llmKey, setLlmKey] = useState('')
  const [llmBaseUrl, setLlmBaseUrl] = useState(user?.llm_base_url || '')
  const [llmModel, setLlmModel] = useState(user?.llm_model || '')
  const [savingSettings, setSavingSettings] = useState(false)

  useEffect(() => {
    setOverviewStats(stats)
  }, [stats])

  useEffect(() => {
    setVision(user?.vision || '')
    setLlmBaseUrl(user?.llm_base_url || '')
    setLlmModel(user?.llm_model || '')
  }, [user])

  useEffect(() => {
    let active = true
    setLoading(true)

    Promise.all([
      api.stats.overview().catch(() => null),
      api.stats.weekly().catch(() => null),
      api.ai.weeklyReview().catch(() => null),
      api.taskLogs.heatmap().catch(() => [] as HeatmapEntry[]),
      api.taskLogs.streak().catch(() => null),
    ])
      .then(([overview, weekly, aiWeekly, heatmap, streak]) => {
        if (!active) return
        if (overview) setOverviewStats(overview)
        setWeeklyStats(weekly)
        if (aiWeekly && !aiWeekly.degraded && aiWeekly.narrative) {
          setAiWeeklyReview({
            ...aiWeekly,
            highlights: aiWeekly.highlights ?? [],
            warnings: aiWeekly.warnings ?? [],
            suggestions: aiWeekly.suggestions ?? [],
          })
        }
        setHeatmapData(heatmap)
        setStreakData(streak)
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [])

  const streakDays = streakData?.streak ?? overviewStats?.streak_days ?? stats?.streak_days ?? 0
  const totalHours = overviewStats?.hours_logged ?? stats?.hours_logged ?? 0

  const allBadges = useMemo<AchievementBadge[]>(() => {
    const milestoneBadges = tasks
      .filter((task) => task.is_milestone === 1)
      .map((task) => {
        const achieved = task.status === 'done'
        return {
          id: `task-${task.id}`,
          title: task.title,
          detail: achieved ? `Completed ${formatDate(task.completed_at)}` : 'Milestone task pending',
          category: 'Milestone' as const,
          achieved,
        }
      })

    const streakBadges = STREAK_THRESHOLDS.map((days) => ({
      id: `streak-${days}`,
      title: `${days}-Day Streak`,
      detail: `Current streak ${streakDays} days`,
      category: 'Streak' as const,
      achieved: streakDays >= days,
    }))

    const noteBadges = NOTE_THRESHOLDS.map((count) => ({
      id: `notes-${count}`,
      title: `${count} Notes`,
      detail: `${notes.length} notes written`,
      category: 'Notes' as const,
      achieved: notes.length >= count,
    }))

    return [...milestoneBadges, ...streakBadges, ...noteBadges]
  }, [tasks, notes.length, streakDays])

  const achievedBadges = allBadges.filter((badge) => badge.achieved)
  const pendingBadges = allBadges.filter((badge) => !badge.achieved)

  const saveSettings = async () => {
    setSavingSettings(true)
    try {
      const payload: Partial<User> = {
        vision: vision.trim(),
        llm_base_url: llmBaseUrl.trim(),
        llm_model: llmModel.trim(),
      }
      if (llmKey.trim()) payload.llm_api_key = llmKey.trim()

      const updated = await api.user.update(payload)
      setUser(updated)
      setLlmKey('')
      toast('Settings saved.', 'success')
    } catch {
      toast('Failed to save settings.', 'error')
    } finally {
      setSavingSettings(false)
    }
  }

  const renderMetricCard = (config: MetricConfig) => {
    const metrics = weeklyStats?.metrics
    const comp = weeklyStats?.comparison
    const trendData = getTrend(
      comp?.[config.key],
      metrics?.[config.key] ?? 0,
    )

    return (
      <div key={config.key} className="bg-paper p-3 border border-sketch-faint" style={{ borderRadius: '12px 4px 12px 4px' }}>
        <p className="text-xs font-body text-sketch-line mb-1">{config.label}</p>
        <p className="text-lg font-hand font-bold text-ink">{config.format(trendData.current)}</p>
        <p className={`text-xs font-hand font-bold ${deltaTone(trendData.trend)}`}>
          {deltaArrow(trendData.delta)} {Math.abs(trendData.delta).toFixed(1)}
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <section className="sketch-card p-5">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-full bg-primary/20 border-2 border-primary flex items-center justify-center text-primary text-xl font-hand font-bold">
            {user?.display_name?.trim().charAt(0).toUpperCase() || '?'}
          </div>
          <div className="flex-1 min-w-0">
            <h2 className="font-hand font-bold text-xl text-ink truncate">{user?.display_name || 'Profile'}</h2>
            <div className="flex flex-wrap items-center gap-4 mt-1 text-sm font-body text-sketch-line">
              <span className="flex items-center gap-1"><IconZap className="w-4 h-4 text-gold" /> {streakDays} day streak</span>
              <span className="flex items-center gap-1"><IconTarget className="w-4 h-4 text-primary" /> {totalHours.toFixed(1)}h total</span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 mt-4">
          {[
            { value: goals.length, label: 'Goals' },
            { value: notes.length, label: 'Notes' },
            { value: people.length, label: 'People' },
          ].map((item) => (
            <div key={item.label} className="bg-paper border border-sketch-faint p-2 text-center" style={{ borderRadius: '12px 4px 12px 4px' }}>
              <p className="text-lg font-hand font-bold text-ink">{item.value}</p>
              <p className="text-[10px] font-body text-sketch-line">{item.label}</p>
            </div>
          ))}
        </div>
      </section>

      <div className="flex gap-2 overflow-x-auto pb-1">
        {(['overview', 'achievements', 'settings'] as const).map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setTab(item)}
            className={`px-4 py-2 text-sm font-hand font-bold capitalize transition-all ${
              tab === item ? 'bg-primary text-white' : 'bg-paper text-sketch-line border border-sketch-border'
            }`}
            style={{ borderRadius: '8px 3px 8px 3px' }}
          >
            {item}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="space-y-4">
          {loading ? (
            <div className="sketch-card p-12 flex items-center justify-center gap-2 text-sketch-line font-hand font-bold">
              <IconLoader className="w-5 h-5 text-primary" /> Loading profile insights...
            </div>
          ) : (
            <>
              <section className="sketch-card p-4 space-y-4">
                <h3 className="font-hand font-bold text-lg text-ink flex items-center gap-2">
                  <IconSparkle className="w-4 h-4 text-accent" /> Auto Weekly Report
                </h3>

                {weeklyStats ? (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {PRIMARY_METRICS.map(renderMetricCard)}
                  </div>
                ) : (
                  <div className="bg-paper border border-sketch-faint p-3 text-sm font-body text-sketch-line" style={{ borderRadius: '12px 4px 12px 4px' }}>
                    Weekly stats are not available yet.
                  </div>
                )}

                {aiWeeklyReview ? (
                  <div className="bg-paper border border-sketch-faint p-4 space-y-3" style={{ borderRadius: '12px 4px 12px 4px' }}>
                    <p className="text-sm font-body text-ink">{aiWeeklyReview.narrative}</p>
                    {aiWeeklyReview.highlights.length > 0 && (
                      <div>
                        <p className="label-text mb-1">Highlights</p>
                        <ul className="space-y-1 text-sm font-body text-ink">
                          {aiWeeklyReview.highlights.map((item) => <li key={item}>- {item}</li>)}
                        </ul>
                      </div>
                    )}
                    {aiWeeklyReview.warnings.length > 0 && (
                      <div>
                        <p className="label-text mb-1">Warnings</p>
                        <ul className="space-y-1 text-sm font-body text-ink">
                          {aiWeeklyReview.warnings.map((item) => <li key={item}>- {item}</li>)}
                        </ul>
                      </div>
                    )}
                    {aiWeeklyReview.suggestions.length > 0 && (
                      <div>
                        <p className="label-text mb-1">Suggestions</p>
                        <ul className="space-y-1 text-sm font-body text-ink">
                          {aiWeeklyReview.suggestions.map((item) => <li key={item}>- {item}</li>)}
                        </ul>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="bg-fresh-50 border border-sketch-faint p-3 text-sm font-body text-sketch-line" style={{ borderRadius: '12px 4px 12px 4px' }}>
                    AI weekly narrative is unavailable. Showing raw weekly stats only.
                  </div>
                )}
              </section>

              <section className="sketch-card p-4">
                <h3 className="font-hand font-bold text-lg text-ink mb-3 flex items-center gap-2">
                  <IconRocket className="w-4 h-4 text-primary" /> Weekly Stats Comparison
                </h3>
                {weeklyStats ? (
                  <div className="space-y-2">
                    {EXTENDED_METRICS.map((metric) => {
                      const trend = getTrend(
                        weeklyStats.comparison?.[metric.key],
                        weeklyStats.metrics?.[metric.key] ?? 0,
                      )
                      return (
                        <div
                          key={metric.key}
                          className="grid grid-cols-[1.2fr,0.9fr,0.9fr,0.8fr] items-center gap-2 bg-paper border border-sketch-faint px-3 py-2"
                          style={{ borderRadius: '10px 4px 10px 4px' }}
                        >
                          <p className="text-xs font-body text-sketch-line">{metric.label}</p>
                          <p className="text-sm font-hand font-bold text-ink">{metric.format(trend.current)}</p>
                          <p className="text-sm font-hand text-sketch-line">{metric.format(trend.previous)}</p>
                          <p className={`text-xs font-hand font-bold text-right ${deltaTone(trend.trend)}`}>
                            {deltaArrow(trend.delta)} {Math.abs(trend.delta).toFixed(1)}
                          </p>
                        </div>
                      )
                    })}
                    <div className="grid grid-cols-[1.2fr,0.9fr,0.9fr,0.8fr] px-3 text-[10px] font-body text-sketch-line">
                      <span />
                      <span>This Week</span>
                      <span>Last Week</span>
                      <span className="text-right">Delta</span>
                    </div>
                  </div>
                ) : (
                  <p className="text-sm font-body text-sketch-line">Comparison data unavailable.</p>
                )}
              </section>

              <section className="sketch-card p-4">
                <h3 className="font-hand font-bold text-lg text-ink mb-3 flex items-center gap-2">
                  <IconZap className="w-4 h-4 text-primary" /> Learning Heatmap
                </h3>
                {heatmapData.length > 0 ? (
                  <LearningHeatmap data={heatmapData} />
                ) : (
                  <p className="text-sm font-body text-sketch-line">No learning logs yet for the past year.</p>
                )}
              </section>
            </>
          )}
        </div>
      )}

      {tab === 'achievements' && (
        <div className="space-y-4">
          <h3 className="font-hand font-bold text-lg text-ink flex items-center gap-2">
            <IconStar className="w-5 h-5 text-gold" /> Achievement Badges
          </h3>

          <section className="space-y-2">
            <p className="label-text">Achieved</p>
            {achievedBadges.length === 0 ? (
              <div className="sketch-card p-4 text-sm font-body text-sketch-line">No badges achieved yet.</div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {achievedBadges.map((badge) => (
                  <div key={badge.id} className="sketch-card p-3 border-primary/40" style={{ boxShadow: '3px 3px 0px #5B8C5A' }}>
                    <p className="text-sm font-hand font-bold text-ink">{badge.title}</p>
                    <p className="text-xs font-body text-sketch-line mt-1">{badge.detail}</p>
                    <span className="badge mt-2 bg-fresh-50 text-primary">{badge.category}</span>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="space-y-2">
            <p className="label-text">Not Yet</p>
            {pendingBadges.length === 0 ? (
              <div className="sketch-card p-4 text-sm font-body text-sketch-line">All tracked badges are achieved.</div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {pendingBadges.map((badge) => (
                  <div key={badge.id} className="sketch-card p-3 opacity-70">
                    <p className="text-sm font-hand font-bold text-ink">{badge.title}</p>
                    <p className="text-xs font-body text-sketch-line mt-1">{badge.detail}</p>
                    <span className="badge mt-2 bg-paper text-sketch-line border border-sketch-faint">{badge.category}</span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {tab === 'settings' && (
        <div className="space-y-4">
          <section className="sketch-card p-4 md:p-5 space-y-4">
            <h3 className="font-hand font-bold text-lg text-ink flex items-center gap-2">
              <IconUser className="w-5 h-5 text-primary" /> Profile
            </h3>
            <div>
              <p className="label-text">Vision Statement</p>
              <input
                value={vision}
                onChange={(event) => setVision(event.target.value)}
                placeholder="Your one-line growth vision"
                className="input-field"
              />
            </div>
          </section>

          <section className="sketch-card p-4 md:p-5 space-y-4">
            <h3 className="font-hand font-bold text-lg text-ink flex items-center gap-2">
              <IconSparkle className="w-5 h-5 text-accent" /> LLM Settings
            </h3>
            <p className="text-xs font-body text-sketch-line">Configure any OpenAI-compatible provider.</p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <p className="label-text">API Key</p>
                <input
                  type="password"
                  value={llmKey}
                  onChange={(event) => setLlmKey(event.target.value)}
                  placeholder="sk-..."
                  className="input-field"
                />
              </div>
              <div>
                <p className="label-text">Base URL</p>
                <input
                  value={llmBaseUrl}
                  onChange={(event) => setLlmBaseUrl(event.target.value)}
                  placeholder="https://api.openai.com/v1"
                  className="input-field"
                />
              </div>
              <div>
                <p className="label-text">Model</p>
                <input
                  value={llmModel}
                  onChange={(event) => setLlmModel(event.target.value)}
                  placeholder="gpt-4o-mini"
                  className="input-field"
                />
              </div>
            </div>
          </section>

          <button type="button" onClick={saveSettings} disabled={savingSettings} className="btn-primary flex items-center gap-2">
            {savingSettings && <IconLoader className="w-4 h-4" />}
            Save Settings
          </button>
        </div>
      )}
    </div>
  )
}
