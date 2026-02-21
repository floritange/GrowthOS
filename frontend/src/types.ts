export interface User {
  id: string
  username: string
  display_name: string
  avatar_url: string
  vision: string
  llm_api_key?: string
  llm_base_url?: string
  llm_model?: string
}

export interface Dimension {
  id: string
  user_id: string
  name: string
  category: 'tech' | 'soft' | 'business' | 'health'
  color: string
}

export interface Skill {
  id: string
  user_id: string
  dimension_id: string
  name: string
  description: string
  target_hours: number
  accumulated_hours: number
  status: 'active' | 'completed' | 'paused'
  created_at: string
  dimension_name?: string
  dimension_color?: string
  progress_pct?: number
}

export interface SkillDetail extends Skill {
  tasks: Task[]
  notes: Note[]
  resources: Resource[]
}

export interface Goal {
  id: string
  user_id: string
  title: string
  description: string
  deadline: string | null
  status: 'active' | 'completed' | 'abandoned'
  created_at: string
  completed_at: string | null
  skill_ids?: string[]
  skills?: Pick<Skill, 'id' | 'name' | 'accumulated_hours' | 'target_hours' | 'status'>[]
  progress_pct?: number
}

export interface GoalSkill {
  id: string
  goal_id: string
  skill_id: string
}

export interface Task {
  id: string
  user_id: string
  skill_id: string | null
  title: string
  description: string
  est_minutes: number
  status: 'todo' | 'done' | 'skipped'
  priority: number
  is_habit: number
  habit_freq: string
  is_milestone: number
  due_date: string | null
  completed_at: string | null
  created_at: string
  skill_name?: string
}

export interface TaskLog {
  id: string
  user_id: string
  task_id: string
  skill_id: string | null
  completed_at: string
  actual_minutes: number
}

export interface HeatmapEntry {
  date: string
  total_minutes: number
}

export interface Person {
  id: string
  user_id: string
  name: string
  role: string
  relation_type: 'mentor' | 'collaborator' | 'peer' | 'knows'
  is_north_star: number
  bio: string
  avatar_color: string
  skills: PersonSkill[]
  created_at?: string
  contribution?: number
}

export interface PersonSkill {
  dimension_id: string
  score: number
  dimension_name?: string
}

export interface Interaction {
  id: string
  user_id: string
  person_id: string
  type: 'consult' | 'collaborate' | 'discuss' | 'social'
  content: string
  learned: string
  interacted_at: string
  person_name?: string
}

export interface Note {
  id: string
  user_id: string
  title: string
  content: string
  category: 'learn' | 'reflect' | 'idea' | 'tweet' | 'article'
  linked_skill_id: string | null
  linked_person_id: string | null
  is_pinned: number
  quality_score: number
  ai_summary: string
  created_at: string
  updated_at: string
  skill_name?: string
  person_name?: string
}

export interface KnowledgeCard {
  id: string
  user_id: string
  note_id: string | null
  skill_id: string | null
  front: string
  back: string
  ease_factor: number
  interval: number
  next_review: string
  review_count: number
  created_at: string
}

export interface Resource {
  id: string
  user_id?: string
  skill_id: string | null
  title: string
  url: string
  summary: string
  source: string
  image_url?: string
  score?: number
  category?: string
  tags?: string
  read_time?: number
  author?: string
  published_at?: string
  is_read: number
  created_at: string
  skill_name?: string
}

export interface BestBlogsArticle {
  title: string
  url: string
  summary: string
  image_url: string
  score: number
  category: string
  tags: string
  source: string
  author: string
  read_time: number
  published_at: string
}

export interface ShareToken {
  token: string
  resource_type: string
  resource_id: string
  created_at: string
}

export interface GapItem {
  dimension_id: string
  name: string
  color: string
  self_score: number
  north_star_score: number
  target_score: number
  gap: number
}

export interface Stats {
  total_tasks: number
  completed_tasks: number
  total_skills: number
  streak_days: number
  hours_logged: number
  completion_rate: number
}

export interface WeeklyReport {
  week_start: string
  completions: number
  hours_logged: number
  dimensions_touched: string[]
  completed_tasks: string[]
  best_note: Pick<Note, 'id' | 'title' | 'quality_score'> | null
  focus_suggestion: string
}

export interface TrendItem {
  current: number
  previous: number
  delta: number
  trend: 'up' | 'down' | 'flat'
  symbol: string
}

export interface ReviewData {
  period: { start: string; end: string }
  previous_period: { start: string; end: string }
  metrics: {
    completions: number
    hours: number
    notes_count: number
    notes_avg_quality: number
    articles_read: number
    interactions: number
    habit_rate: number
  }
  comparison: Record<string, TrendItem>
}

export interface IntentResult {
  intent: 'complete_task' | 'create_task' | 'create_note' | 'create_interaction' | 'search' | 'ask_ai'
  data: Record<string, unknown>
  confirmation?: string
}

export interface AIBreakdown {
  skills: Array<{
    name: string
    target_hours: number
    description?: string
    tasks: Array<{ title: string; est_minutes: number }>
  }>
}

export interface AIRecommendation {
  title: string
  url: string
  reason: string
}

export interface AIWeeklyReview {
  period: { start: string; end: string }
  metrics: Record<string, number>
  highlights: string[]
  warnings: string[]
  suggestions: string[]
  narrative: string
  degraded?: boolean
}

export interface AIExtractedCards {
  cards: Array<{ front: string; back: string }>
}

export type ViewType = 'home' | 'goals' | 'skills' | 'learn' | 'profile'
