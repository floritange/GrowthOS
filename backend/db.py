import json
import random
import sqlite3
import uuid
from datetime import datetime, timedelta
from pathlib import Path

from werkzeug.security import generate_password_hash


BASE_DIR = Path(__file__).resolve().parent
DB_PATH = BASE_DIR / "growthOS.db"
SCHEMA_PATH = BASE_DIR / "schema.sql"
SEED_PATH = BASE_DIR / "seed_data.json"


def _uuid():
    return str(uuid.uuid4())


def get_db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def query_db(sql, args=(), one=False):
    with get_db() as conn:
        rows = conn.execute(sql, args).fetchall()
    data = [dict(row) for row in rows]
    return (data[0] if data else None) if one else data


def execute_db(sql, args=()):
    with get_db() as conn:
        cur = conn.execute(sql, args)
        conn.commit()
        return cur.lastrowid


def seed_if_empty():
    if query_db("SELECT id FROM users LIMIT 1", one=True):
        return

    data = json.loads(SEED_PATH.read_text(encoding="utf-8"))
    user_map: dict[str, str] = {}
    dim_map: dict[str, str] = {}
    goal_map: dict[str, str] = {}
    skill_map: dict[str, str] = {}
    person_map: dict[str, str] = {}
    task_map: dict[str, str] = {}
    note_map: dict[str, str] = {}

    with get_db() as conn:
        for user in data.get("users", []):
            uid = _uuid()
            conn.execute(
                "INSERT INTO users (id, username, password_hash, display_name) VALUES (?, ?, ?, ?)",
                (uid, user["username"], generate_password_hash(user.get("password", "demo123")), user.get("display_name", user["username"])),
            )
            user_map[user["username"]] = uid

        uid = user_map.get("demo", "")

        for dim in data.get("dimensions", []):
            did = _uuid()
            conn.execute(
                "INSERT INTO dimensions (id, user_id, name, category, color) VALUES (?, ?, ?, ?, ?)",
                (did, uid, dim["name"], dim.get("category", "tech"), dim.get("color", "#5B8C5A")),
            )
            dim_map[dim["name"]] = did

        for goal in data.get("goals", []):
            gid = _uuid()
            conn.execute(
                "INSERT INTO goals (id, user_id, title, description, deadline, status) VALUES (?, ?, ?, ?, ?, ?)",
                (gid, uid, goal["title"], goal.get("description", ""), goal.get("deadline"), goal.get("status", "active")),
            )
            goal_map[goal["title"]] = gid

        for skill in data.get("skills", []):
            sid = _uuid()
            conn.execute(
                "INSERT INTO skills (id, user_id, dimension_id, name, description, target_hours, accumulated_hours, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                (sid, uid, dim_map.get(skill.get("dimension_name", ""), ""), skill["name"], skill.get("description", ""),
                 skill.get("target_hours", 10), skill.get("accumulated_hours", 0), "active"),
            )
            skill_map[skill["name"]] = sid
            for goal_title in skill.get("goals", []):
                gid = goal_map.get(goal_title)
                if gid:
                    conn.execute("INSERT INTO goal_skills (id, goal_id, skill_id) VALUES (?, ?, ?)", (_uuid(), gid, sid))

        for person in data.get("people", []):
            pid = _uuid()
            conn.execute(
                "INSERT INTO people (id, user_id, name, role, relation_type, is_north_star, avatar_color, bio) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                (pid, uid, person["name"], person.get("role", ""), person.get("relation_type", "knows"),
                 person.get("is_north_star", 0), person.get("avatar_color", "#5B8C5A"), person.get("bio", "")),
            )
            person_map[person["name"]] = pid

        for ps in data.get("people_skills", []):
            pid = person_map.get(ps["person_name"])
            did = dim_map.get(ps["dimension_name"])
            if pid and did:
                conn.execute("INSERT INTO people_skills (id, person_id, dimension_id, score) VALUES (?, ?, ?, ?)",
                             (_uuid(), pid, did, ps.get("score", 0)))

        for task in data.get("tasks", []):
            tid = _uuid()
            sid = skill_map.get(task.get("skill_name", ""))
            conn.execute(
                "INSERT INTO tasks (id, user_id, skill_id, title, description, est_minutes, status, priority, is_habit, habit_freq, is_milestone, due_date) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (tid, uid, sid, task["title"], task.get("description", ""),
                 task.get("est_minutes", 30), task.get("status", "todo"),
                 task.get("priority", 0), task.get("is_habit", 0),
                 task.get("habit_freq", ""), task.get("is_milestone", 0),
                 task.get("due_date")),
            )
            task_map[task["title"]] = tid

        now = datetime.utcnow()
        for tl in data.get("task_logs", []):
            tid = task_map.get(tl.get("task_title", ""))
            if not tid:
                continue
            task_row = conn.execute("SELECT skill_id FROM tasks WHERE id = ?", (tid,)).fetchone()
            sid = task_row[0] if task_row else None
            log_time = (now - timedelta(days=tl.get("days_ago", 0))).isoformat()
            conn.execute(
                "INSERT INTO task_logs (id, user_id, task_id, skill_id, completed_at, actual_minutes) VALUES (?, ?, ?, ?, ?, ?)",
                (_uuid(), uid, tid, sid, log_time, tl.get("actual_minutes", 0)),
            )

        all_task_ids = list(task_map.values())
        all_skill_ids = [r[0] for r in conn.execute("SELECT id FROM skills WHERE user_id = ?", (uid,)).fetchall()]
        rng = random.Random(42)
        for days_back in range(6, 180):
            if rng.random() < 0.3:
                continue
            day_time = now - timedelta(days=days_back)
            sessions = rng.randint(1, 3)
            for _ in range(sessions):
                minutes = rng.choice([20, 30, 45, 60, 90, 120])
                t_id = rng.choice(all_task_ids) if all_task_ids else None
                s_id = rng.choice(all_skill_ids) if all_skill_ids else None
                hour = rng.randint(8, 22)
                log_dt = day_time.replace(hour=hour, minute=rng.randint(0, 59))
                conn.execute(
                    "INSERT INTO task_logs (id, user_id, task_id, skill_id, completed_at, actual_minutes) VALUES (?, ?, ?, ?, ?, ?)",
                    (_uuid(), uid, t_id, s_id, log_dt.isoformat(), minutes),
                )

        for inter in data.get("interactions", []):
            pid = person_map.get(inter.get("person_name", ""))
            if pid:
                conn.execute(
                    "INSERT INTO interactions (id, user_id, person_id, type, content, learned) VALUES (?, ?, ?, ?, ?, ?)",
                    (_uuid(), uid, pid, inter.get("type", "discuss"), inter.get("content", ""), inter.get("learned", "")),
                )

        for note in data.get("notes", []):
            nid = _uuid()
            lsid = skill_map.get(note.get("skill_name", ""))
            conn.execute(
                "INSERT INTO notes (id, user_id, title, content, category, linked_skill_id, is_pinned, quality_score, ai_summary) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (nid, uid, note["title"], note.get("content", ""), note.get("category", "learn"),
                 lsid, 1 if note.get("is_pinned") else 0,
                 note.get("quality_score", 0), note.get("ai_summary", "")),
            )
            note_map[note["title"]] = nid

        for kc in data.get("knowledge_cards", []):
            nid = note_map.get(kc.get("note_title", ""))
            sid = skill_map.get(kc.get("skill_name", ""))
            tomorrow = (now + timedelta(days=1)).strftime("%Y-%m-%d")
            conn.execute(
                "INSERT INTO knowledge_cards (id, user_id, note_id, skill_id, front, back, next_review) VALUES (?, ?, ?, ?, ?, ?, ?)",
                (_uuid(), uid, nid, sid, kc["front"], kc["back"], tomorrow),
            )

        for res in data.get("resources", []):
            sid = skill_map.get(res.get("skill_name", ""))
            conn.execute(
                "INSERT INTO resources (id, user_id, skill_id, title, url, summary, source) VALUES (?, ?, ?, ?, ?, ?, ?)",
                (_uuid(), uid, sid, res["title"], res["url"], res.get("summary", ""), res.get("source", "")),
            )

        first_note_id = next(iter(note_map.values()), None)
        if first_note_id:
            conn.execute(
                "INSERT INTO share_tokens (id, user_id, token, resource_type, resource_id) VALUES (?, ?, ?, 'note', ?)",
                (_uuid(), uid, "demo-note-share-token", first_note_id),
            )

        conn.commit()


def init_db():
    schema = SCHEMA_PATH.read_text(encoding="utf-8")
    with get_db() as conn:
        conn.executescript(schema)
        conn.commit()
    seed_if_empty()
