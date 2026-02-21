import { create } from 'zustand'
import type {
  User, Dimension, Person, Skill, Goal, GoalSkill, Task, TaskLog,
  Note, KnowledgeCard, Resource, Interaction, Stats, ViewType,
} from './types'
import * as api from './api'

interface AppState {
  user: User | null
  dimensions: Dimension[]
  goals: Goal[]
  skills: Skill[]
  goalSkills: GoalSkill[]
  people: Person[]
  tasks: Task[]
  taskLogs: TaskLog[]
  interactions: Interaction[]
  notes: Note[]
  knowledgeCards: KnowledgeCard[]
  resources: Resource[]
  stats: Stats | null
  currentView: ViewType
  loading: boolean

  setView: (v: ViewType) => void
  setUser: (u: User | null) => void

  loadBootstrap: () => Promise<void>
  refreshGoals: () => Promise<void>
  refreshSkills: () => Promise<void>
  refreshPeople: () => Promise<void>
  refreshTasks: () => Promise<void>
  refreshNotes: (params?: { category?: string; search?: string }) => Promise<void>
  refreshDimensions: () => Promise<void>
  refreshInteractions: (personId?: string) => Promise<void>
  refreshKnowledgeCards: () => Promise<void>
  refreshResources: () => Promise<void>
}

interface BootstrapPayload {
  user: User
  dimensions: Dimension[]
  goals: Goal[]
  skills: Skill[]
  goal_skills: GoalSkill[]
  people: Person[]
  people_skills: { person_id: string; dimension_id: string; score: number }[]
  tasks: Task[]
  task_logs: TaskLog[]
  interactions: Interaction[]
  notes: Note[]
  knowledge_cards: KnowledgeCard[]
  resources: Resource[]
  stats: Stats
}

export const useStore = create<AppState>((set) => ({
  user: null,
  dimensions: [],
  goals: [],
  skills: [],
  goalSkills: [],
  people: [],
  tasks: [],
  taskLogs: [],
  interactions: [],
  notes: [],
  knowledgeCards: [],
  resources: [],
  stats: null,
  currentView: 'home',
  loading: false,

  setView: (v) => set({ currentView: v }),
  setUser: (u) => set({ user: u }),

  loadBootstrap: async () => {
    set({ loading: true })
    try {
      const data: BootstrapPayload = await api.bootstrap()
      const pSkills = data.people_skills || []
      const peopleWithSkills = (data.people || []).map(p => ({
        ...p,
        skills: pSkills.filter(ps => ps.person_id === p.id).map(ps => ({
          dimension_id: ps.dimension_id,
          score: ps.score,
        })),
      }))
      set({
        user: data.user,
        dimensions: data.dimensions || [],
        goals: data.goals || [],
        skills: data.skills || [],
        goalSkills: data.goal_skills || [],
        people: peopleWithSkills,
        tasks: data.tasks || [],
        taskLogs: data.task_logs || [],
        interactions: data.interactions || [],
        notes: data.notes || [],
        knowledgeCards: data.knowledge_cards || [],
        resources: data.resources || [],
        stats: data.stats || null,
        loading: false,
      })
    } catch {
      set({ loading: false })
    }
  },

  refreshGoals: async () => {
    const data = await api.goals.list()
    set({ goals: data })
  },

  refreshSkills: async () => {
    const data = await api.skills.list()
    set({ skills: data })
  },

  refreshPeople: async () => {
    const data = await api.people.list()
    set({ people: data })
  },

  refreshTasks: async () => {
    const data = await api.tasks.list()
    set({ tasks: data })
  },

  refreshNotes: async (params) => {
    const data = await api.notes.list(params)
    set({ notes: data })
  },

  refreshDimensions: async () => {
    const data = await api.dimensions.list()
    set({ dimensions: data })
  },

  refreshInteractions: async (personId) => {
    const data = await api.interactions.list(personId ? { person_id: personId } : undefined)
    set({ interactions: data })
  },

  refreshKnowledgeCards: async () => {
    const data = await api.knowledgeCards.list()
    set({ knowledgeCards: data })
  },

  refreshResources: async () => {
    const data = await api.resources.list()
    set({ resources: data })
  },
}))
