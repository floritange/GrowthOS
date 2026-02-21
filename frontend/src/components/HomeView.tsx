import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import * as api from '../api'
import { useStore } from '../store'
import type { Goal, Skill, Task } from '../types'
import {
  IconCheck,
  IconClock,
  IconLoader,
  IconNote,
  IconRocket,
  IconSend,
  IconSparkle,
  IconStar,
  IconTarget,
  IconTree,
  IconUser,
  IconZap,
} from './SketchIcons'
import { toast } from './Toast'

type FeedbackData = {
  taskTitle: string
  skillTitle: string
  goalTitle: string | null
  skillFrom: number
  skillTo: number
  goalFrom: number | null
  goalTo: number | null
}

function clampPct(v: number) {
  if (v < 0) return 0
  if (v > 100) return 100
  return v
}

function isSameDay(input: string | null, now: Date) {
  if (!input) return false
  const date = new Date(input)
  if (Number.isNaN(date.getTime())) return false
  return (
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate()
  )
}

function startOfWeek(date: Date) {
  const d = new Date(date)
  const day = d.getDay()
  const diff = day === 0 ? -6 : 1 - day
  d.setDate(d.getDate() + diff)
  d.setHours(0, 0, 0, 0)
  return d
}

function formatCountdown(totalSeconds: number) {
  const safe = totalSeconds > 0 ? totalSeconds : 0
  const mins = Math.floor(safe / 60)
  const secs = safe % 60
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
}

function formatDate(input: string) {
  const d = new Date(input)
  if (Number.isNaN(d.getTime())) return '-'
  return d.toLocaleDateString()
}

function noteCategoryTone(category: string) {
  if (category === 'learn') return 'bg-primary/10 text-primary border-primary/20'
  if (category === 'reflect') return 'bg-gold/10 text-gold border-gold/20'
  if (category === 'tweet') return 'bg-sky/10 text-sky border-sky/20'
  if (category === 'idea') return 'bg-accent/10 text-accent border-accent/20'
  return 'bg-fresh-50 text-sketch-line border-sketch-faint'
}

function qualityTone(score: number) {
  if (score >= 70) return 'text-primary'
  if (score >= 40) return 'text-gold'
  return 'text-rose'
}

function getGoalSkillIds(goal: Goal, links: Array<{ goal_id: string; skill_id: string }>) {
  const byLink = links.filter((item) => item.goal_id === goal.id).map((item) => item.skill_id)
  const byInlineIds = goal.skill_ids || []
  const byInlineSkills = (goal.skills || []).map((item) => item.id)
  return Array.from(new Set([...byLink, ...byInlineIds, ...byInlineSkills]))
}

function calcSkillProgress(tasks: Task[], skillId: string | null, bumpTaskId?: string) {
  if (!skillId) return 0
  const group = tasks.filter((task) => task.skill_id === skillId)
  if (group.length === 0) return 0
  const done = group.filter((task) => task.status === 'done' || task.id === bumpTaskId).length
  return clampPct(Math.round((done / group.length) * 100))
}

function calcGoalProgress(tasks: Task[], skillIds: string[], bumpTaskId?: string) {
  if (skillIds.length === 0) return 0
  const skillSet = new Set(skillIds)
  const group = tasks.filter((task) => task.skill_id && skillSet.has(task.skill_id))
  if (group.length === 0) return 0
  const done = group.filter((task) => task.status === 'done' || task.id === bumpTaskId).length
  return clampPct(Math.round((done / group.length) * 100))
}

export default function HomeView() {
  const {
    goals,
    goalSkills,
    skills,
    tasks,
    taskLogs,
    notes,
    knowledgeCards,
    stats,
    people,
    setView,
    refreshGoals,
    refreshSkills,
    refreshTasks,
    refreshNotes,
    refreshKnowledgeCards,
    refreshInteractions,
  } = useStore()

  const [quickInput, setQuickInput] = useState('')
  const [sendingIntent, setSendingIntent] = useState(false)
  const [placeholderIdx, setPlaceholderIdx] = useState(0)

  const quickInputExamples = useMemo(() => [
    'Study React hooks for 60 minutes',
    'Finished reading DDIA chapter 4',
    'Learned about consistent hashing — virtual nodes solve load balancing',
    'Practice LeetCode binary search problems, 45 min',
    'Read the Raft consensus paper tomorrow',
    'Completed the Flask REST API tutorial',
    'Watched a talk on system design by Martin Kleppmann',
    'Write unit tests for the auth module, 30 min',
  ], [])

  useEffect(() => {
    const timer = setInterval(() => {
      setPlaceholderIdx((i) => (i + 1) % quickInputExamples.length)
    }, 4000)
    return () => clearInterval(timer)
  }, [quickInputExamples.length])
  const [taskUpdating, setTaskUpdating] = useState<Record<string, boolean>>({})

  const [feedbackData, setFeedbackData] = useState<FeedbackData | null>(null)
  const [feedbackVisible, setFeedbackVisible] = useState(false)
  const [feedbackSkillPct, setFeedbackSkillPct] = useState(0)
  const [feedbackGoalPct, setFeedbackGoalPct] = useState<number | null>(null)

  const [pomodoroTaskId, setPomodoroTaskId] = useState<string | null>(null)
  const [pomodoroRunning, setPomodoroRunning] = useState(false)
  const [pomodoroSecondsLeft, setPomodoroSecondsLeft] = useState(25 * 60)
  const pomodoroRef = useRef<number | null>(null)

  const now = new Date()

  const skillMap = useMemo(() => {
    const map: Record<string, Skill> = {}
    for (const skill of skills) map[skill.id] = skill
    return map
  }, [skills])

  const goalSkillMap = useMemo(() => {
    const map: Record<string, string[]> = {}
    for (const goal of goals) map[goal.id] = getGoalSkillIds(goal, goalSkills)
    return map
  }, [goals, goalSkills])

  const todayTasks = useMemo(() => {
    const filtered = tasks.filter(
      (task) => task.status === 'todo' && (task.is_habit === 1 || !task.due_date || isSameDay(task.due_date, now)),
    )
    filtered.sort((a, b) => {
      if (a.is_habit !== b.is_habit) return a.is_habit - b.is_habit
      if (a.priority !== b.priority) return b.priority - a.priority
      return a.est_minutes - b.est_minutes
    })
    return filtered
  }, [tasks, now])

  const heroTask = todayTasks.length > 0 ? todayTasks[0] : null
  const remainingTasks = todayTasks.slice(1)
  const habitTasks = todayTasks.filter((task) => task.is_habit === 1)

  const todayCompletedHabits = useMemo(
    () =>
      tasks.filter(
        (task) => task.is_habit === 1 && task.status === 'done' && isSameDay(task.completed_at, now),
      ).length,
    [tasks, now],
  )

  const dueCardCount = useMemo(() => {
    return knowledgeCards.filter((card) => {
      const due = new Date(card.next_review)
      if (Number.isNaN(due.getTime())) return false
      return due.getTime() <= Date.now()
    }).length
  }, [knowledgeCards])

  const recentNotes = useMemo(() => {
    return [...notes]
      .sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime())
      .slice(0, 5)
  }, [notes])

  const northStars = useMemo(() => people.filter((person) => person.is_north_star === 1), [people])

  const weekly = useMemo(() => {
    const weekStart = startOfWeek(new Date())
    const weekLogs = taskLogs.filter((log) => {
      const d = new Date(log.completed_at)
      if (Number.isNaN(d.getTime())) return false
      return d.getTime() >= weekStart.getTime()
    })
    const completions = weekLogs.length
    const hours = weekLogs.reduce((sum, log) => sum + log.actual_minutes, 0) / 60
    const touchedSkills = new Set(weekLogs.map((log) => log.skill_id).filter((id): id is string => Boolean(id)))
    const weekNotes = notes.filter((note) => {
      const d = new Date(note.updated_at)
      if (Number.isNaN(d.getTime())) return false
      return d.getTime() >= weekStart.getTime()
    })
    const bestNote =
      weekNotes.length > 0
        ? [...weekNotes].sort((a, b) => b.quality_score - a.quality_score)[0]
        : null

    return {
      completions,
      hours,
      touchedSkills: touchedSkills.size,
      bestNoteScore: bestNote?.quality_score ?? null,
    }
  }, [taskLogs, notes])

  const statSnapshot =
    stats ||
    {
      total_tasks: tasks.length,
      completed_tasks: tasks.filter((task) => task.status === 'done').length,
      total_skills: skills.length,
      streak_days: 0,
      hours_logged: taskLogs.reduce((sum, log) => sum + log.actual_minutes, 0) / 60,
      completion_rate:
        tasks.length > 0
          ? (tasks.filter((task) => task.status === 'done').length / tasks.length) * 100
          : 0,
    }

  useEffect(() => {
    if (!feedbackData) {
      setFeedbackVisible(false)
      setFeedbackGoalPct(null)
      return
    }

    setFeedbackVisible(false)
    setFeedbackSkillPct(feedbackData.skillFrom)
    setFeedbackGoalPct(feedbackData.goalFrom)

    const enterTimer = window.setTimeout(() => {
      setFeedbackVisible(true)
      setFeedbackSkillPct(feedbackData.skillTo)
      setFeedbackGoalPct(feedbackData.goalTo)
    }, 24)

    const dismissTimer = window.setTimeout(() => {
      setFeedbackData(null)
    }, 2600)

    return () => {
      window.clearTimeout(enterTimer)
      window.clearTimeout(dismissTimer)
    }
  }, [feedbackData])

  useEffect(() => {
    if (!pomodoroRunning) {
      if (pomodoroRef.current !== null) {
        window.clearInterval(pomodoroRef.current)
        pomodoroRef.current = null
      }
      return
    }

    pomodoroRef.current = window.setInterval(() => {
      setPomodoroSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0))
    }, 1000)

    return () => {
      if (pomodoroRef.current !== null) {
        window.clearInterval(pomodoroRef.current)
        pomodoroRef.current = null
      }
    }
  }, [pomodoroRunning])

  useEffect(() => {
    if (pomodoroSecondsLeft > 0) return
    if (!pomodoroRunning) return
    setPomodoroRunning(false)
    setPomodoroTaskId(null)
    setPomodoroSecondsLeft(25 * 60)
    toast('Pomodoro complete. Nice focus block.', 'success')
  }, [pomodoroSecondsLeft, pomodoroRunning])

  const startPomodoro = useCallback((taskId: string) => {
    setPomodoroTaskId(taskId)
    setPomodoroSecondsLeft(25 * 60)
    setPomodoroRunning(true)
  }, [])

  const stopPomodoro = useCallback(() => {
    setPomodoroRunning(false)
    setPomodoroTaskId(null)
    setPomodoroSecondsLeft(25 * 60)
  }, [])

  const submitQuickInput = useCallback(
    async (event: { preventDefault: () => void }) => {
      event.preventDefault()
      const text = quickInput.trim()
      if (!text) {
        toast('Please write something first.', 'warning')
        return
      }

      setSendingIntent(true)
      try {
        const result = await api.ai.parseIntent(text)
        toast(result.confirmation || 'Captured.', 'success')
        setQuickInput('')
        await Promise.all([
          refreshTasks(),
          refreshNotes(),
          refreshKnowledgeCards(),
          refreshGoals(),
          refreshSkills(),
          refreshInteractions(),
        ])
      } catch {
        toast('Could not process that input.', 'error')
      } finally {
        setSendingIntent(false)
      }
    },
    [
      quickInput,
      refreshGoals,
      refreshInteractions,
      refreshKnowledgeCards,
      refreshNotes,
      refreshSkills,
      refreshTasks,
    ],
  )

  const completeTask = useCallback(
    async (task: Task) => {
      if (task.status === 'done') return
      if (taskUpdating[task.id]) return

      const linkedSkillId = task.skill_id
      const linkedSkill = linkedSkillId ? skillMap[linkedSkillId] : null
      const skillTitle = task.skill_name || linkedSkill?.name || 'Unlinked Skill'

      const linkedGoal: Goal | null = linkedSkillId
        ? goals.find((goal) => {
          const linkedSkillIds = goalSkillMap[goal.id] || []
          return linkedSkillIds.includes(linkedSkillId)
        }) ?? null
        : null

      const linkedGoalSkillIds = linkedGoal ? goalSkillMap[linkedGoal.id] || [] : []

      const skillFrom = calcSkillProgress(tasks, linkedSkillId)
      const skillTo = calcSkillProgress(tasks, linkedSkillId, task.id)
      const goalFrom = linkedGoal ? calcGoalProgress(tasks, linkedGoalSkillIds) : null
      const goalTo = linkedGoal ? calcGoalProgress(tasks, linkedGoalSkillIds, task.id) : null

      setTaskUpdating((prev) => ({ ...prev, [task.id]: true }))
      try {
        await api.tasks.complete(task.id)
        await Promise.all([refreshTasks(), refreshGoals(), refreshSkills()])
        setFeedbackData({
          taskTitle: task.title,
          skillTitle,
          goalTitle: linkedGoal?.title || null,
          skillFrom,
          skillTo,
          goalFrom,
          goalTo,
        })
        toast('Task completed!', 'success')
      } catch {
        toast('Could not complete task.', 'error')
      } finally {
        setTaskUpdating((prev) => ({ ...prev, [task.id]: false }))
      }
    },
    [goalSkillMap, goals, refreshGoals, refreshSkills, refreshTasks, skillMap, taskUpdating, tasks],
  )

  return (
    <div className="space-y-4 max-w-7xl mx-auto">
      <section className="sketch-card p-4 md:p-5 bg-paper/95" style={{ borderRadius: '12px 4px 12px 4px' }}>
        <div className="flex items-center gap-2 mb-3">
          <IconSparkle className="w-5 h-5 text-accent" />
          <h2 className="font-hand font-bold text-2xl text-ink">Quick Input</h2>
        </div>
        <form onSubmit={submitQuickInput} className="flex flex-col sm:flex-row gap-2">
          <input
            value={quickInput}
            onChange={(event) => setQuickInput(event.target.value)}
            className="input-field flex-1"
            placeholder={quickInputExamples[placeholderIdx]}
          />
          <button type="submit" className="btn-primary flex items-center justify-center gap-1.5 sm:min-w-[120px]" disabled={sendingIntent}>
            {sendingIntent ? <IconLoader className="w-4 h-4" /> : <IconSend className="w-4 h-4" />}
            Send
          </button>
        </form>
      </section>

      <section className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="sketch-card p-4 md:p-5 bg-paper/95" style={{ borderRadius: '12px 4px 12px 4px' }}>
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="label-text">Tasks Done</p>
              <p className="font-hand font-bold text-2xl text-ink mt-2">{statSnapshot.completed_tasks} / {statSnapshot.total_tasks}</p>
            </div>
            <div className="w-10 h-10 border-2 border-sketch-faint bg-paper/70 flex items-center justify-center" style={{ borderRadius: '12px 4px 12px 4px' }}>
              <IconCheck className="w-5 h-5 text-primary" />
            </div>
          </div>
        </div>

        <div className="sketch-card p-4 md:p-5 bg-paper/95" style={{ borderRadius: '12px 4px 12px 4px' }}>
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="label-text">Skills</p>
              <p className="font-hand font-bold text-2xl text-ink mt-2">{statSnapshot.total_skills}</p>
            </div>
            <div className="w-10 h-10 border-2 border-sketch-faint bg-paper/70 flex items-center justify-center" style={{ borderRadius: '12px 4px 12px 4px' }}>
              <IconTree className="w-5 h-5 text-accent" />
            </div>
          </div>
        </div>

        <div className="sketch-card p-4 md:p-5 bg-paper/95" style={{ borderRadius: '12px 4px 12px 4px' }}>
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="label-text">Streak</p>
              <p className="font-hand font-bold text-2xl text-gold mt-2">{statSnapshot.streak_days}d</p>
            </div>
            <div className="w-10 h-10 border-2 border-sketch-faint bg-paper/70 flex items-center justify-center" style={{ borderRadius: '12px 4px 12px 4px' }}>
              <IconZap className="w-5 h-5 text-gold" />
            </div>
          </div>
        </div>

        <div className="sketch-card p-4 md:p-5 bg-paper/95" style={{ borderRadius: '12px 4px 12px 4px' }}>
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="label-text">Hours</p>
              <p className="font-hand font-bold text-2xl text-ink mt-2">{statSnapshot.hours_logged.toFixed(1)}</p>
            </div>
            <div className="w-10 h-10 border-2 border-sketch-faint bg-paper/70 flex items-center justify-center" style={{ borderRadius: '12px 4px 12px 4px' }}>
              <IconClock className="w-5 h-5 text-primary" />
            </div>
          </div>
        </div>
      </section>

      {heroTask && (
        <section className="sketch-card p-4 md:p-5 bg-paper/95" style={{ borderRadius: '12px 4px 12px 4px' }}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <p className="label-text">#1 Hero Task</p>
              <h3 className="font-hand font-bold text-3xl text-ink mt-1 leading-tight">{heroTask.title}</h3>
              <div className="flex flex-wrap items-center gap-2 mt-3">
                <span className="badge bg-fresh-50 text-sketch-line border border-sketch-faint">{heroTask.est_minutes}m</span>
                {heroTask.skill_name && <span className="badge bg-accent/10 text-accent border border-accent/20">{heroTask.skill_name}</span>}
                <span className="badge bg-primary/10 text-primary border border-primary/20">P{heroTask.priority}</span>
                {heroTask.is_milestone === 1 && <span className="badge bg-sky/10 text-sky border border-sky/20">Milestone</span>}
              </div>
              <div className="flex flex-wrap items-center gap-2 mt-3">
                <span className="badge bg-gold/10 text-gold border border-gold/20 font-hand font-bold tracking-wide">
                  {formatCountdown(pomodoroTaskId === heroTask.id ? pomodoroSecondsLeft : 25 * 60)}
                </span>
                {pomodoroTaskId === heroTask.id && pomodoroRunning ? <span className="text-xs font-body text-primary">Focus Session</span> : null}
                {pomodoroTaskId === heroTask.id && pomodoroRunning ? (
                  <button type="button" className="btn-ghost text-xs" onClick={stopPomodoro}>Stop</button>
                ) : (
                  <button type="button" className="btn-ghost text-xs" onClick={() => startPomodoro(heroTask.id)}>Start Pomodoro</button>
                )}
              </div>
            </div>
            <button
              type="button"
              className="btn-primary flex items-center gap-1.5"
              disabled={taskUpdating[heroTask.id]}
              onClick={() => completeTask(heroTask)}
            >
              {taskUpdating[heroTask.id] ? <IconLoader className="w-4 h-4" /> : <IconCheck className="w-4 h-4" />}
              Complete
            </button>
          </div>
        </section>
      )}

      <section className="sketch-card p-4 md:p-5 bg-paper/95" style={{ borderRadius: '12px 4px 12px 4px' }}>
        <div className="flex items-center gap-2 mb-3">
          <IconRocket className="w-5 h-5 text-primary" />
          <h3 className="font-hand font-bold text-2xl text-ink">Today&apos;s Tasks</h3>
        </div>

        {todayTasks.length === 0 ? (
          <div className="border-2 border-sketch-faint bg-paper/80 p-5 text-center" style={{ borderRadius: '12px 4px 12px 4px' }}>
            <IconCheck className="w-10 h-10 text-primary mx-auto" />
            <p className="font-hand font-bold text-ink text-xl mt-3">No tasks for today</p>
            <p className="font-body text-sm text-sketch-line mt-1">Open goals and add a concrete next action.</p>
            <button type="button" className="btn-ghost mt-4" onClick={() => setView('goals')}>Open Goals</button>
          </div>
        ) : (
          <div className="space-y-2">
            {remainingTasks.map((task) => (
              <label
                key={task.id}
                className="flex items-center gap-3 border-2 border-sketch-faint bg-paper/80 px-3 py-2 cursor-pointer"
                style={{ borderRadius: '12px 4px 12px 4px' }}
              >
                <input
                  type="checkbox"
                  checked={false}
                  disabled={taskUpdating[task.id]}
                  onChange={() => completeTask(task)}
                  className="accent-primary"
                />
                {taskUpdating[task.id] ? <IconLoader className="w-4 h-4 text-primary" /> : <IconTarget className="w-4 h-4 text-sketch-line" />}
                <span className="font-body text-sm flex-1 min-w-0 text-ink">{task.title}</span>
                <span className="badge bg-fresh-50 text-sketch-line border border-sketch-faint text-xs">{task.est_minutes}m</span>
              </label>
            ))}
          </div>
        )}
      </section>

      <section className="sketch-card p-4 md:p-5 bg-paper/95" style={{ borderRadius: '12px 4px 12px 4px' }}>
        <div className="flex items-center justify-between gap-3 mb-3">
          <div className="flex items-center gap-2">
            <IconZap className="w-5 h-5 text-gold" />
            <h3 className="font-hand font-bold text-2xl text-ink">Habits &amp; Streak</h3>
          </div>
          <span className="badge bg-gold/15 text-gold border border-gold/20 text-sm">{statSnapshot.streak_days} day streak</span>
        </div>

        {habitTasks.length === 0 ? (
          <div className="border-2 border-sketch-faint bg-paper/80 p-5 text-center" style={{ borderRadius: '12px 4px 12px 4px' }}>
            <IconZap className="w-10 h-10 text-gold mx-auto" />
            <p className="font-hand font-bold text-ink text-xl mt-3">No habit tasks due</p>
            <p className="font-body text-sm text-sketch-line mt-1">Convert one repeating action into a daily habit.</p>
          </div>
        ) : (
          <div className="space-y-2">
            {habitTasks.map((task) => (
              <label
                key={task.id}
                className="flex items-center gap-3 border-2 border-gold/20 bg-gold/5 px-3 py-2 cursor-pointer"
                style={{ borderRadius: '12px 4px 12px 4px' }}
              >
                <input
                  type="checkbox"
                  checked={false}
                  disabled={taskUpdating[task.id]}
                  onChange={() => completeTask(task)}
                  className="accent-primary"
                />
                {taskUpdating[task.id] ? <IconLoader className="w-4 h-4 text-primary" /> : <IconZap className="w-4 h-4 text-gold" />}
                <span className="font-body text-sm flex-1 min-w-0 text-ink">{task.title}</span>
                <span className="badge bg-paper text-sketch-line border border-gold/20 text-xs">{task.habit_freq || 'daily'}</span>
              </label>
            ))}
            <p className="text-xs text-sketch-line font-body pt-1">Completed habits today: {todayCompletedHabits}</p>
          </div>
        )}
      </section>

      <section className="sketch-card p-4 md:p-5 bg-paper/95" style={{ borderRadius: '12px 4px 12px 4px' }}>
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <div className="flex items-center gap-2">
            <IconSparkle className="w-5 h-5 text-accent" />
            <h3 className="font-hand font-bold text-2xl text-ink">Knowledge Cards Due</h3>
          </div>
          <span className="badge bg-accent/10 text-accent border border-accent/20 text-sm">{dueCardCount} due</span>
        </div>
        <div className="border-2 border-sketch-faint bg-paper/80 p-4" style={{ borderRadius: '12px 4px 12px 4px' }}>
          <p className="font-body text-sm text-sketch-line">
            {dueCardCount > 0 ? 'Cards are waiting for review. Keep your memory loop active.' : 'No cards due right now. Keep taking notes to feed spaced repetition.'}
          </p>
          <button type="button" className="btn-ghost mt-3" onClick={() => setView('learn')}>Open Learn</button>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="sketch-card p-4 md:p-5 bg-paper/95" style={{ borderRadius: '12px 4px 12px 4px' }}>
          <div className="flex items-center gap-2 mb-3">
            <IconNote className="w-5 h-5 text-accent" />
            <h3 className="font-hand font-bold text-2xl text-ink">Recent Notes</h3>
          </div>

          {recentNotes.length === 0 ? (
            <div className="border-2 border-sketch-faint bg-paper/80 p-5 text-center" style={{ borderRadius: '12px 4px 12px 4px' }}>
              <IconNote className="w-10 h-10 text-accent mx-auto" />
              <p className="font-hand font-bold text-ink text-xl mt-3">No recent notes</p>
              <p className="font-body text-sm text-sketch-line mt-1">Capture one reflection to start your memory trail.</p>
              <button type="button" className="btn-ghost mt-4" onClick={() => setView('learn')}>Write a Note</button>
            </div>
          ) : (
            <div className="space-y-2">
              {recentNotes.map((note) => (
                <button
                  key={note.id}
                  type="button"
                  className="w-full text-left border-2 border-sketch-faint bg-paper/80 px-3 py-3 hover:bg-fresh-50 transition-colors"
                  style={{ borderRadius: '12px 4px 12px 4px' }}
                  onClick={() => setView('learn')}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-hand font-bold text-ink text-base line-clamp-1">{note.title}</p>
                    <span className={`text-xs font-hand font-bold ${qualityTone(note.quality_score)}`}>Q{note.quality_score}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2 mt-1">
                    <span className={`badge border text-xs ${noteCategoryTone(note.category)}`}>{note.category}</span>
                    <span className="text-xs text-sketch-line font-body">{formatDate(note.updated_at)}</span>
                  </div>
                  <p className="font-body text-sm text-sketch-line mt-2 line-clamp-2">{note.ai_summary || 'No AI summary yet.'}</p>
                </button>
              ))}
            </div>
          )}
        </section>

        <section className="sketch-card p-4 md:p-5 bg-paper/95" style={{ borderRadius: '12px 4px 12px 4px' }}>
          <div className="flex items-center gap-2 mb-3">
            <IconStar className="w-5 h-5 text-gold" />
            <h3 className="font-hand font-bold text-2xl text-ink">North Stars</h3>
          </div>

          {northStars.length === 0 ? (
            <div className="border-2 border-sketch-faint bg-paper/80 p-5 text-center" style={{ borderRadius: '12px 4px 12px 4px' }}>
              <IconStar className="w-10 h-10 text-gold mx-auto" />
              <p className="font-hand font-bold text-ink text-xl mt-3">No North Stars yet</p>
              <p className="font-body text-sm text-sketch-line mt-1">Mark inspiring people as North Stars to guide your growth.</p>
              <button type="button" className="btn-ghost mt-4" onClick={() => setView('profile')}>Open Profile</button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              {northStars.map((person) => (
                <button
                  key={person.id}
                  type="button"
                  className="border-2 border-sketch-faint bg-paper/80 p-3 text-left hover:bg-fresh-50 transition-colors"
                  style={{ borderRadius: '12px 4px 12px 4px' }}
                  onClick={() => setView('profile')}
                >
                  <div className="w-12 h-12 rounded-full bg-gold/20 border-2 border-gold/30 flex items-center justify-center font-hand font-bold text-gold">
                    {person.name.slice(0, 1).toUpperCase()}
                  </div>
                  <p className="font-hand font-bold text-ink text-sm mt-2 line-clamp-1">{person.name}</p>
                  <p className="font-body text-xs text-sketch-line line-clamp-1">{person.role || 'North Star'}</p>
                  <div className="mt-1.5 flex items-center gap-1 text-[11px] text-sketch-line">
                    <IconUser className="w-3.5 h-3.5" />
                    {person.relation_type}
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>

      <section className="sketch-card p-4 md:p-5 bg-paper/95" style={{ borderRadius: '12px 4px 12px 4px' }}>
        <div className="flex items-center gap-2 mb-3">
          <IconRocket className="w-5 h-5 text-primary" />
          <h3 className="font-hand font-bold text-2xl text-ink">Weekly Summary</h3>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-3">
          <div className="border-2 border-sketch-faint bg-paper/80 p-3 text-center" style={{ borderRadius: '12px 4px 12px 4px' }}>
            <p className="font-hand font-bold text-2xl text-primary">{weekly.completions}</p>
            <p className="font-body text-xs text-sketch-line">Completions</p>
          </div>
          <div className="border-2 border-sketch-faint bg-paper/80 p-3 text-center" style={{ borderRadius: '12px 4px 12px 4px' }}>
            <p className="font-hand font-bold text-2xl text-accent">{weekly.hours.toFixed(1)}</p>
            <p className="font-body text-xs text-sketch-line">Hours Logged</p>
          </div>
          <div className="border-2 border-sketch-faint bg-paper/80 p-3 text-center" style={{ borderRadius: '12px 4px 12px 4px' }}>
            <p className="font-hand font-bold text-2xl text-sky">{weekly.touchedSkills}</p>
            <p className="font-body text-xs text-sketch-line">Skills Touched</p>
          </div>
          <div className="border-2 border-sketch-faint bg-paper/80 p-3 text-center" style={{ borderRadius: '12px 4px 12px 4px' }}>
            <p className="font-hand font-bold text-2xl text-gold">{Math.round(statSnapshot.completion_rate)}%</p>
            <p className="font-body text-xs text-sketch-line">Completion Rate</p>
          </div>
        </div>

        <div className="border-2 border-gold/25 bg-gold/10 p-3" style={{ borderRadius: '12px 4px 12px 4px' }}>
          <p className="label-text mb-1">Best Note This Week</p>
          <p className="font-body text-sm text-ink leading-relaxed">
            {weekly.bestNoteScore !== null
              ? `Top note quality: Q${weekly.bestNoteScore}. Keep building depth with clear takeaways.`
              : 'No notes updated this week yet. Add one reflection to tighten the loop.'}
          </p>
        </div>
      </section>

      {feedbackData && (
        <div className={`fixed inset-0 z-50 flex items-end justify-center px-4 pb-6 md:pb-10 transition-opacity duration-300 ${feedbackVisible ? 'opacity-100' : 'opacity-0'}`}>
          <button type="button" aria-label="Close growth feedback" className="absolute inset-0" onClick={() => setFeedbackData(null)} />
          <div className={`relative sketch-card w-full max-w-md bg-paper/95 p-4 md:p-5 transition-all duration-300 ${feedbackVisible ? 'translate-y-0 opacity-100' : 'translate-y-8 opacity-0'}`} style={{ borderRadius: '12px 4px 12px 4px' }}>
            <div className="flex items-center justify-between gap-2">
              <p className="font-hand font-bold text-xl text-ink">Growth Feedback</p>
              <span className="badge bg-primary/10 text-primary border border-primary/20">Task -&gt; Skill -&gt; Goal</span>
            </div>

            <div className="mt-3 space-y-3">
              <div className="border-2 border-primary/20 bg-primary/5 px-3 py-2" style={{ borderRadius: '10px 3px 10px 3px' }}>
                <p className="text-xs font-hand text-sketch-line mb-0.5">Layer 1: Task</p>
                <p className="text-sm font-hand font-bold text-primary flex items-center gap-1.5"><IconCheck className="w-4 h-4" /> {feedbackData.taskTitle}</p>
              </div>

              <div className="border-2 border-accent/20 bg-accent/5 px-3 py-2" style={{ borderRadius: '10px 3px 10px 3px' }}>
                <p className="text-xs font-hand text-sketch-line mb-0.5">Layer 2: Skill Progress</p>
                <p className="text-sm font-hand font-bold text-accent">{feedbackData.skillTitle}</p>
                <div className="mt-1.5 w-full h-2 bg-sketch-faint overflow-hidden" style={{ borderRadius: '6px 2px 6px 2px' }}>
                  <div className="h-full bg-accent transition-all duration-500" style={{ width: `${feedbackSkillPct}%` }} />
                </div>
                <p className="text-[11px] text-sketch-line font-body mt-1">{feedbackData.skillFrom}% to {feedbackData.skillTo}%</p>
              </div>

              <div className="border-2 border-gold/20 bg-gold/5 px-3 py-2" style={{ borderRadius: '10px 3px 10px 3px' }}>
                <p className="text-xs font-hand text-sketch-line mb-0.5">Layer 3: Goal Progress</p>
                <p className="text-sm font-hand font-bold text-gold">{feedbackData.goalTitle || 'No linked goal yet'}</p>
                <div className="mt-1.5 w-full h-2 bg-sketch-faint overflow-hidden" style={{ borderRadius: '6px 2px 6px 2px' }}>
                  <div className="h-full bg-gold transition-all duration-500" style={{ width: `${feedbackGoalPct ?? 0}%` }} />
                </div>
                {feedbackData.goalFrom !== null && feedbackData.goalTo !== null ? (
                  <p className="text-[11px] text-sketch-line font-body mt-1">{feedbackData.goalFrom}% to {feedbackData.goalTo}%</p>
                ) : (
                  <p className="text-[11px] text-sketch-line font-body mt-1">Link this skill to a goal to track the final layer.</p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
