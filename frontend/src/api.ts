import axios from 'axios'
import type {
  Person, Dimension, Skill, SkillDetail, Goal, GoalSkill, Task, TaskLog, HeatmapEntry,
  GapItem, Stats, User, Note, ShareToken, Resource, Interaction, KnowledgeCard,
  ReviewData, IntentResult, AIBreakdown, AIRecommendation, BestBlogsArticle,
  AIWeeklyReview, AIExtractedCards,
} from './types'

const http = axios.create({ baseURL: '/api' })

http.interceptors.request.use((config) => {
  const uid = localStorage.getItem('user_id')
  if (uid) config.headers['X-User-Id'] = uid
  return config
})

export const auth = {
  register: (data: { username: string; password: string; display_name: string }) =>
    http.post<User>('/auth/register', data).then(r => r.data),
  login: (data: { username: string; password: string }) =>
    http.post<User>('/auth/login', data).then(r => r.data),
  me: () => http.get<User>('/auth/me').then(r => r.data),
}

export const user = {
  update: (data: Partial<User>) =>
    http.put<User>('/auth/me', data).then(r => r.data),
}

export const dimensions = {
  list: () => http.get<Dimension[]>('/dimensions').then(r => r.data),
  create: (d: Partial<Dimension>) => http.post<Dimension>('/dimensions', d).then(r => r.data),
  update: (id: string, d: Partial<Dimension>) => http.put<Dimension>(`/dimensions/${id}`, d).then(r => r.data),
  remove: (id: string) => http.delete(`/dimensions/${id}`),
}

export const goals = {
  list: () => http.get<Goal[]>('/goals').then(r => r.data),
  create: (g: Partial<Goal>) => http.post<Goal>('/goals', g).then(r => r.data),
  update: (id: string, g: Partial<Goal>) => http.put<Goal>(`/goals/${id}`, g).then(r => r.data),
  remove: (id: string) => http.delete(`/goals/${id}`),
  setStatus: (id: string, status: string) => http.put<Goal>(`/goals/${id}/status`, { status }).then(r => r.data),
}

export const skills = {
  list: () => http.get<Skill[]>('/skills').then(r => r.data),
  create: (s: Partial<Skill>) => http.post<Skill>('/skills', s).then(r => r.data),
  update: (id: string, s: Partial<Skill>) => http.put<Skill>(`/skills/${id}`, s).then(r => r.data),
  remove: (id: string) => http.delete(`/skills/${id}`),
  details: (id: string) => http.get<SkillDetail>(`/skills/${id}/details`).then(r => r.data),
  gapAnalysis: () => http.get<{ dimensions: GapItem[] }>('/skills/gap-analysis').then(r => r.data),
  radar: () => http.get<{ dimensions: GapItem[] }>('/skills/radar').then(r => r.data),
}

export const goalSkills = {
  create: (data: { goal_id: string; skill_id: string }) =>
    http.post<GoalSkill>('/goal-skills', data).then(r => r.data),
  remove: (id: string) => http.delete(`/goal-skills/${id}`),
}

export const tasks = {
  list: (params?: { skill_id?: string; status?: string; today?: boolean }) => {
    const q = new URLSearchParams()
    if (params?.skill_id) q.set('skill_id', params.skill_id)
    if (params?.status) q.set('status', params.status)
    if (params?.today) q.set('today', '1')
    const qs = q.toString()
    return http.get<Task[]>(`/tasks${qs ? '?' + qs : ''}`).then(r => r.data)
  },
  today: () => http.get<Task[]>('/tasks/today').then(r => r.data),
  create: (t: Partial<Task>) => http.post<Task>('/tasks', t).then(r => r.data),
  update: (id: string, t: Partial<Task>) => http.put<Task>(`/tasks/${id}`, t).then(r => r.data),
  remove: (id: string) => http.delete(`/tasks/${id}`),
  complete: (id: string) => http.put<Task>(`/tasks/${id}/complete`).then(r => r.data),
  aiGenerate: (data: { goal_title: string; goal_description: string }) =>
    http.post<AIBreakdown>('/tasks/ai-generate', data).then(r => r.data),
}

export const taskLogs = {
  list: (params?: { from?: string; to?: string }) => {
    const q = new URLSearchParams()
    if (params?.from) q.set('from', params.from)
    if (params?.to) q.set('to', params.to)
    const qs = q.toString()
    return http.get<TaskLog[]>(`/task-logs${qs ? '?' + qs : ''}`).then(r => r.data)
  },
  streak: () => http.get<{ streak: number; longest: number }>('/task-logs/streak').then(r => r.data),
  heatmap: () => http.get<HeatmapEntry[]>('/task-logs/heatmap').then(r => r.data),
}

export const people = {
  list: () => http.get<Person[]>('/people').then(r => r.data),
  create: (p: Partial<Person>) => http.post<Person>('/people', p).then(r => r.data),
  update: (id: string, p: Partial<Person>) => http.put<Person>(`/people/${id}`, p).then(r => r.data),
  remove: (id: string) => http.delete(`/people/${id}`),
  setNorthStar: (id: string) => http.put(`/people/${id}/north-star`).then(r => r.data),
  setSkills: (id: string, scores: { dimension_id: string; score: number }[]) =>
    http.put(`/people/${id}/skills`, { scores }),
}

export const interactions = {
  list: (params?: { person_id?: string }) => {
    const q = new URLSearchParams()
    if (params?.person_id) q.set('person_id', params.person_id)
    const qs = q.toString()
    return http.get<Interaction[]>(`/interactions${qs ? '?' + qs : ''}`).then(r => r.data)
  },
  create: (data: Partial<Interaction>) => http.post<Interaction>('/interactions', data).then(r => r.data),
  remove: (id: string) => http.delete(`/interactions/${id}`),
}

export const notes = {
  list: (params?: { category?: string; skill_id?: string; search?: string }) => {
    const q = new URLSearchParams()
    if (params?.category) q.set('category', params.category)
    if (params?.skill_id) q.set('skill_id', params.skill_id)
    if (params?.search) q.set('search', params.search)
    const qs = q.toString()
    return http.get<Note[]>(`/notes${qs ? '?' + qs : ''}`).then(r => r.data)
  },
  get: (id: string) => http.get<Note>(`/notes/${id}`).then(r => r.data),
  create: (n: Partial<Note>) => http.post<Note>('/notes', n).then(r => r.data),
  update: (id: string, n: Partial<Note>) => http.put<Note>(`/notes/${id}`, n).then(r => r.data),
  remove: (id: string) => http.delete(`/notes/${id}`),
  togglePin: (id: string) => http.put<Note>(`/notes/${id}/pin`).then(r => r.data),
}

export const knowledgeCards = {
  list: (due?: boolean) => {
    const q = due ? '?due=1' : ''
    return http.get<KnowledgeCard[]>(`/knowledge-cards${q}`).then(r => r.data)
  },
  create: (data: Partial<KnowledgeCard>) => http.post<KnowledgeCard>('/knowledge-cards', data).then(r => r.data),
  review: (id: string, success: boolean) => http.put(`/knowledge-cards/${id}/review`, { success }).then(r => r.data),
  remove: (id: string) => http.delete(`/knowledge-cards/${id}`),
}

export const resources = {
  list: (params?: { skill_id?: string }) => {
    const q = new URLSearchParams()
    if (params?.skill_id) q.set('skill_id', params.skill_id)
    const qs = q.toString()
    return http.get<Resource[]>(`/resources${qs ? '?' + qs : ''}`).then(r => r.data)
  },
  fetchFeed: (category?: string) =>
    http.post<{ articles: BestBlogsArticle[] }>('/resources/fetch-feed', { category }).then(r => r.data),
  feeds: () =>
    http.get<{ feeds: { key: string; label: string; url: string }[] }>('/resources/feeds').then(r => r.data),
  create: (data: Partial<Resource>) => http.post<Resource>('/resources', data).then(r => r.data),
  update: (id: string, data: Partial<Resource>) => http.put<Resource>(`/resources/${id}`, data).then(r => r.data),
}

export const ai = {
  parseIntent: (text: string) =>
    http.post<IntentResult>('/ai/parse-intent', { text }).then(r => r.data),
  onboarding: (data: { direction: string; goal_text: string }) =>
    http.post<AIBreakdown>('/ai/onboarding', data).then(r => r.data),
  breakdown: (goalTitle: string, goalDescription: string) =>
    http.post<AIBreakdown>('/ai/breakdown', { goal_title: goalTitle, goal_description: goalDescription }).then(r => r.data),
  noteSummary: (noteId: string) =>
    http.post<{ summary: string }>('/ai/note-summary', { note_id: noteId }).then(r => r.data),
  extractCards: (noteId: string) =>
    http.post<AIExtractedCards>('/ai/extract-cards', { note_id: noteId }).then(r => r.data),
  generateTweet: (noteId: string) =>
    http.post<{ tweet: string }>('/ai/generate-tweet', { note_id: noteId }).then(r => r.data),
  recommendResources: (skillIds?: string[]) =>
    http.post<{ recommendations: AIRecommendation[]; degraded?: boolean }>('/ai/recommend-resources', { skill_ids: skillIds }).then(r => r.data),
  weeklyReview: () =>
    http.post<AIWeeklyReview>('/ai/weekly-review', {}).then(r => r.data),
  chat: (messages: { role: string; content: string }[]) =>
    fetch('/api/ai/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-User-Id': localStorage.getItem('user_id') || '' },
      body: JSON.stringify({ messages }),
    }),
}

export const search = {
  web: (query: string) =>
    http.post<{ results: Array<{ title: string; url: string; snippet: string }> }>('/search/web', { query }).then(r => r.data),
  person: (name: string) =>
    http.post<{ name: string; role: string; bio: string; source_urls: string[]; degraded?: boolean }>('/search/person', { name }).then(r => r.data),
}

export const stats = {
  overview: () => http.get<Stats>('/stats/overview').then(r => r.data),
  weekly: () => http.get<ReviewData>('/stats/weekly').then(r => r.data),
}

export const share = {
  generate: (resourceType: string, resourceId: string) =>
    http.post<ShareToken>('/share/generate', { resource_type: resourceType, resource_id: resourceId }).then(r => r.data),
  resolve: (token: string) =>
    http.get(`/share/${token}`).then(r => r.data),
}

export const bootstrap = () =>
  http.get('/bootstrap').then(r => r.data)
