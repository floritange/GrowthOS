-- ============================================================
-- GrowthOS v2-Final Database Schema (14 Tables)
-- ============================================================

PRAGMA foreign_keys = ON;

-- 1. 用户表
CREATE TABLE IF NOT EXISTS users (
    id            TEXT PRIMARY KEY,
    username      TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    display_name  TEXT NOT NULL DEFAULT '',
    avatar_url    TEXT DEFAULT '',
    vision        TEXT DEFAULT '',
    llm_api_key   TEXT DEFAULT '',
    llm_base_url  TEXT DEFAULT '',
    llm_model     TEXT DEFAULT '',
    created_at    DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 2. 维度表（技能分类）
CREATE TABLE IF NOT EXISTS dimensions (
    id        TEXT PRIMARY KEY,
    user_id   TEXT NOT NULL REFERENCES users(id),
    name      TEXT NOT NULL,
    category  TEXT NOT NULL DEFAULT 'tech',
    color     TEXT DEFAULT '#5B8C5A',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 3. 目标表
CREATE TABLE IF NOT EXISTS goals (
    id           TEXT PRIMARY KEY,
    user_id      TEXT NOT NULL REFERENCES users(id),
    title        TEXT NOT NULL,
    description  TEXT DEFAULT '',
    deadline     TEXT,
    status       TEXT NOT NULL DEFAULT 'active',
    created_at   DATETIME DEFAULT CURRENT_TIMESTAMP,
    completed_at DATETIME
);

-- 4. 技能表
CREATE TABLE IF NOT EXISTS skills (
    id                TEXT PRIMARY KEY,
    user_id           TEXT NOT NULL REFERENCES users(id),
    dimension_id      TEXT REFERENCES dimensions(id),
    name              TEXT NOT NULL,
    description       TEXT DEFAULT '',
    target_hours      REAL NOT NULL DEFAULT 10.0,
    accumulated_hours REAL NOT NULL DEFAULT 0.0,
    status            TEXT NOT NULL DEFAULT 'active',
    created_at        DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 5. 目标-技能关联表
CREATE TABLE IF NOT EXISTS goal_skills (
    id       TEXT PRIMARY KEY,
    goal_id  TEXT NOT NULL REFERENCES goals(id) ON DELETE CASCADE,
    skill_id TEXT NOT NULL REFERENCES skills(id) ON DELETE CASCADE,
    UNIQUE(goal_id, skill_id)
);

-- 6. 人脉表
CREATE TABLE IF NOT EXISTS people (
    id            TEXT PRIMARY KEY,
    user_id       TEXT NOT NULL REFERENCES users(id),
    name          TEXT NOT NULL,
    role          TEXT DEFAULT '',
    relation_type TEXT DEFAULT 'knows',
    is_north_star INTEGER DEFAULT 0,
    avatar_color  TEXT DEFAULT '#5B8C5A',
    bio           TEXT DEFAULT '',
    created_at    DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 7. 人脉-技能关联表（用于北极星对比）
CREATE TABLE IF NOT EXISTS people_skills (
    id           TEXT PRIMARY KEY,
    person_id    TEXT NOT NULL REFERENCES people(id) ON DELETE CASCADE,
    dimension_id TEXT NOT NULL REFERENCES dimensions(id),
    score        REAL NOT NULL DEFAULT 0.0,
    UNIQUE(person_id, dimension_id)
);

-- 8. 任务表
CREATE TABLE IF NOT EXISTS tasks (
    id           TEXT PRIMARY KEY,
    user_id      TEXT NOT NULL REFERENCES users(id),
    skill_id     TEXT REFERENCES skills(id),
    title        TEXT NOT NULL,
    description  TEXT DEFAULT '',
    est_minutes  INTEGER DEFAULT 30,
    status       TEXT NOT NULL DEFAULT 'todo',
    priority     INTEGER DEFAULT 0,
    is_habit     INTEGER DEFAULT 0,
    habit_freq   TEXT DEFAULT '',
    is_milestone INTEGER DEFAULT 0,
    due_date     TEXT,
    created_at   DATETIME DEFAULT CURRENT_TIMESTAMP,
    completed_at DATETIME
);

-- 9. 任务完成日志
CREATE TABLE IF NOT EXISTS task_logs (
    id           TEXT PRIMARY KEY,
    user_id      TEXT NOT NULL REFERENCES users(id),
    task_id      TEXT NOT NULL REFERENCES tasks(id),
    skill_id     TEXT REFERENCES skills(id),
    completed_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    actual_minutes INTEGER DEFAULT 0
);

-- 10. 互动记录表
CREATE TABLE IF NOT EXISTS interactions (
    id           TEXT PRIMARY KEY,
    user_id      TEXT NOT NULL REFERENCES users(id),
    person_id    TEXT NOT NULL REFERENCES people(id),
    type         TEXT DEFAULT 'discuss',
    content      TEXT DEFAULT '',
    learned      TEXT DEFAULT '',
    interacted_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 11. 笔记表
CREATE TABLE IF NOT EXISTS notes (
    id                TEXT PRIMARY KEY,
    user_id           TEXT NOT NULL REFERENCES users(id),
    title             TEXT NOT NULL DEFAULT '',
    content           TEXT DEFAULT '',
    category          TEXT DEFAULT 'learn',
    linked_skill_id   TEXT REFERENCES skills(id),
    linked_person_id  TEXT REFERENCES people(id),
    is_pinned         INTEGER DEFAULT 0,
    quality_score     INTEGER DEFAULT 0,
    ai_summary        TEXT DEFAULT '',
    created_at        DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at        DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 12. 知识卡片表
CREATE TABLE IF NOT EXISTS knowledge_cards (
    id           TEXT PRIMARY KEY,
    user_id      TEXT NOT NULL REFERENCES users(id),
    note_id      TEXT REFERENCES notes(id),
    skill_id     TEXT REFERENCES skills(id),
    front        TEXT NOT NULL,
    back         TEXT NOT NULL,
    ease_factor  REAL DEFAULT 2.5,
    interval     INTEGER DEFAULT 1,
    next_review  TEXT,
    review_count INTEGER DEFAULT 0,
    created_at   DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 13. 资源表（学习资源 — BestBlogs RSS + AI 推荐 + 手动添加）
CREATE TABLE IF NOT EXISTS resources (
    id            TEXT PRIMARY KEY,
    user_id       TEXT NOT NULL REFERENCES users(id),
    skill_id      TEXT REFERENCES skills(id),
    title         TEXT NOT NULL,
    url           TEXT NOT NULL,
    summary       TEXT DEFAULT '',
    source        TEXT DEFAULT '',
    image_url     TEXT DEFAULT '',
    score         INTEGER DEFAULT 0,
    category      TEXT DEFAULT '',
    tags          TEXT DEFAULT '',
    read_time     INTEGER DEFAULT 0,
    author        TEXT DEFAULT '',
    published_at  TEXT DEFAULT '',
    is_read       INTEGER DEFAULT 0,
    created_at    DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 14. 分享令牌表
CREATE TABLE IF NOT EXISTS share_tokens (
    id            TEXT PRIMARY KEY,
    user_id       TEXT NOT NULL REFERENCES users(id),
    token         TEXT UNIQUE NOT NULL,
    resource_type TEXT NOT NULL,
    resource_id   TEXT NOT NULL,
    created_at    DATETIME DEFAULT CURRENT_TIMESTAMP,
    expires_at    DATETIME
);

-- ============================================================
-- Indexes
-- ============================================================
CREATE INDEX IF NOT EXISTS idx_dimensions_user ON dimensions(user_id);
CREATE INDEX IF NOT EXISTS idx_goals_user ON goals(user_id);
CREATE INDEX IF NOT EXISTS idx_skills_user ON skills(user_id);
CREATE INDEX IF NOT EXISTS idx_skills_dimension ON skills(dimension_id);
CREATE INDEX IF NOT EXISTS idx_goal_skills_goal ON goal_skills(goal_id);
CREATE INDEX IF NOT EXISTS idx_goal_skills_skill ON goal_skills(skill_id);
CREATE INDEX IF NOT EXISTS idx_people_user ON people(user_id);
CREATE INDEX IF NOT EXISTS idx_tasks_user ON tasks(user_id);
CREATE INDEX IF NOT EXISTS idx_tasks_skill ON tasks(skill_id);
CREATE INDEX IF NOT EXISTS idx_task_logs_user ON task_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_task_logs_task ON task_logs(task_id);
CREATE INDEX IF NOT EXISTS idx_interactions_user ON interactions(user_id);
CREATE INDEX IF NOT EXISTS idx_interactions_person ON interactions(person_id);
CREATE INDEX IF NOT EXISTS idx_notes_user ON notes(user_id);
CREATE INDEX IF NOT EXISTS idx_notes_skill ON notes(linked_skill_id);
CREATE INDEX IF NOT EXISTS idx_knowledge_cards_user ON knowledge_cards(user_id);
CREATE INDEX IF NOT EXISTS idx_knowledge_cards_next ON knowledge_cards(next_review);
CREATE INDEX IF NOT EXISTS idx_resources_user ON resources(user_id);
CREATE INDEX IF NOT EXISTS idx_resources_skill ON resources(skill_id);
