# pyright: reportUnknownVariableType=false, reportUnknownParameterType=false, reportUnknownArgumentType=false, reportAny=false, reportOptionalIterable=false, reportOptionalSubscript=false, reportCallIssue=false, reportAttributeAccessIssue=false, reportArgumentType=false, reportUnusedCallResult=false, reportMissingParameterType=false, reportUnknownMemberType=false, reportMissingTypeStubs=false, reportUnknownLambdaType=false, reportUnusedVariable=false, reportUnusedImport=false, reportPrivateUsage=false, reportUnusedFunction=false, reportDeprecated=false
import json
import os
import re
import secrets
from datetime import date, datetime, time, timedelta
from html import unescape
from pathlib import Path
import urllib.error
import urllib.parse
import urllib.request

import feedparser
from flask import Flask, Response, jsonify, request, stream_with_context
from flask_cors import CORS
from werkzeug.security import check_password_hash, generate_password_hash

from db import execute_db, get_db, init_db, query_db, _uuid


def _load_env():
    env_path = Path(__file__).resolve().parent.parent / ".env"
    if env_path.exists():
        for line in env_path.read_text().splitlines():
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                key, value = line.split("=", 1)
                value = value.strip().strip('"').strip("'")
                os.environ.setdefault(key.strip(), value)


_load_env()


app = Flask(__name__)
CORS(app)
_db_ready = False


def current_user_id():
    return request.headers.get("X-User-Id", "")


def req_json():
    return request.get_json(silent=True) or {}


def update_sql(table, row_id, user_id, payload, allowed_fields):
    fields = [key for key in allowed_fields if key in payload]
    if not fields:
        return False
    assigns = ", ".join(f"{field} = ?" for field in fields)
    execute_db(f"UPDATE {table} SET {assigns} WHERE id = ? AND user_id = ?",
               [payload[field] for field in fields] + [row_id, user_id])
    return True


def _goal_progress(goal_id):
    skills = query_db("SELECT skill_id FROM goal_skills WHERE goal_id = ?", (goal_id,))
    skill_ids = [s["skill_id"] for s in skills]
    if not skill_ids:
        return 0.0
    placeholders = ",".join("?" * len(skill_ids))
    total = query_db(f"SELECT COUNT(*) AS c FROM tasks WHERE skill_id IN ({placeholders})", skill_ids, one=True)
    done = query_db(f"SELECT COUNT(*) AS c FROM tasks WHERE skill_id IN ({placeholders}) AND status='done'", skill_ids, one=True)
    t = int((total or {}).get("c", 0))
    d = int((done or {}).get("c", 0))
    return round(d / t * 100, 2) if t > 0 else 0.0


def _recompute_skill_hours(skill_id):
    if not skill_id:
        return
    execute_db(
        "UPDATE skills SET accumulated_hours = (SELECT COALESCE(SUM(actual_minutes), 0) / 60.0 FROM task_logs WHERE skill_id = ?) WHERE id = ?",
        (skill_id, skill_id))


def _compute_streak(user_id):
    days = query_db(
        "SELECT DISTINCT DATE(completed_at) AS day FROM task_logs WHERE user_id = ? ORDER BY day DESC",
        (user_id,))
    streak = 0
    cursor = date.today()
    day_set = {row["day"] for row in days}
    while cursor.isoformat() in day_set:
        streak += 1
        cursor -= timedelta(days=1)
    return streak


def progress_stats(user_id):
    total = int((query_db("SELECT COUNT(*) AS c FROM tasks WHERE user_id = ?", (user_id,), one=True) or {}).get("c", 0))
    completed = int((query_db("SELECT COUNT(*) AS c FROM tasks WHERE user_id = ? AND status='done'", (user_id,), one=True) or {}).get("c", 0))
    total_skills = int((query_db("SELECT COUNT(*) AS c FROM skills WHERE user_id = ?", (user_id,), one=True) or {}).get("c", 0))
    minutes = int((query_db("SELECT COALESCE(SUM(actual_minutes),0) AS m FROM task_logs WHERE user_id = ?", (user_id,), one=True) or {}).get("m", 0))
    streak = _compute_streak(user_id)
    rate = round(completed / total * 100, 2) if total else 0
    return {"total_tasks": total, "completed_tasks": completed, "total_skills": total_skills,
            "streak_days": streak, "hours_logged": round(minutes / 60.0, 2), "completion_rate": rate}


def _safe_bool(value):
    return 1 if bool(value) else 0


def _get_row(table, rid, user_id):
    return query_db(f"SELECT * FROM {table} WHERE id = ? AND user_id = ?", (rid, user_id), one=True)


def _list_goal_skills(goal_id):
    return query_db(
        """
        SELECT gs.id, gs.goal_id, gs.skill_id, s.name AS skill_name, s.status AS skill_status
        FROM goal_skills gs
        LEFT JOIN skills s ON s.id = gs.skill_id
        WHERE gs.goal_id = ?
        ORDER BY gs.id
        """,
        (goal_id,),
    )


def _llm_user_config(user_id):
    row = query_db(
        "SELECT llm_api_key, llm_base_url, llm_model FROM users WHERE id = ?",
        (user_id,),
        one=True,
    ) or {}
    api_key = str(row.get("llm_api_key") or os.environ.get("LLM_API_KEY") or "").strip()
    base_url = str(row.get("llm_base_url") or os.environ.get("LLM_BASE_URL") or "https://api.openai.com/v1").strip()
    model = str(row.get("llm_model") or os.environ.get("LLM_MODEL") or "gpt-4o-mini").strip()
    return api_key, base_url, model


def _llm_request(messages):
    user_id = current_user_id()
    api_key, base_url, model = _llm_user_config(user_id)
    if not api_key:
        return None, "LLM not configured. Set LLM_API_KEY in .env or users.llm_api_key", 400
    payload = {"model": model, "messages": messages}
    request_url = f"{base_url.rstrip('/')}/chat/completions"
    try:
        req = urllib.request.Request(
            request_url,
            data=json.dumps(payload).encode("utf-8"),
            headers={"Content-Type": "application/json", "Authorization": f"Bearer {api_key}"},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=30) as response:
            result = json.loads(response.read().decode("utf-8"))
        content = ((result.get("choices") or [{}])[0].get("message") or {}).get("content", "").strip()
        if not content:
            return None, "LLM returned empty response", 502
        return content, None, 200
    except urllib.error.HTTPError as err:
        detail = err.read().decode("utf-8", errors="ignore")
        return None, detail or str(err), 502
    except Exception:
        return None, "Failed to call LLM", 500


def _strip_html(raw_html):
    clean = re.sub(r"<[^>]+>", " ", raw_html)
    return re.sub(r"\s+", " ", unescape(clean)).strip()


def _duckduckgo_search(query_text, max_results=5):
    encoded = urllib.parse.quote_plus(query_text)
    url = f"https://html.duckduckgo.com/html/?q={encoded}"
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=20) as response:
        html_text = response.read().decode("utf-8", errors="ignore")
    results = []
    for match in re.finditer(r'(?s)<a[^>]*class="result__a"[^>]*href="([^"]+)"[^>]*>(.*?)</a>', html_text):
        raw_url, raw_title = match.group(1), match.group(2)
        snippet_window = html_text[match.end() : match.end() + 1600]
        snippet_match = re.search(r'(?s)<[^>]*class="result__snippet"[^>]*>(.*?)</[^>]+>', snippet_window)
        snippet = _strip_html(snippet_match.group(1)) if snippet_match else ""
        title = _strip_html(raw_title)
        url_value = unescape(raw_url)
        if url_value.startswith("//"):
            url_value = f"https:{url_value}"
        if title and url_value:
            results.append({"title": title, "url": url_value, "snippet": snippet})
        if len(results) >= max_results:
            break
    return results


def _parse_person_profile(content):
    text = content.strip()
    if "```" in text:
        text = re.sub(r"(?s)^```(?:json)?\s*", "", text)
        text = re.sub(r"\s*```$", "", text)
    if "{" in text and "}" in text:
        text = text[text.find("{") : text.rfind("}") + 1]
    data = json.loads(text)
    return {"role": str(data.get("role", "")).strip(), "bio": str(data.get("bio", "")).strip()}


def _strip_markdown_json(text):
    cleaned = str(text or "").strip()
    cleaned = re.sub(r"(?s)^```(?:json)?\s*", "", cleaned)
    cleaned = re.sub(r"\s*```$", "", cleaned)
    return cleaned.strip()


def _parse_json_from_llm(text):
    cleaned = _strip_markdown_json(text)
    if not cleaned:
        raise ValueError("empty llm response")
    try:
        return json.loads(cleaned)
    except Exception:
        pass
    for left, right in (("{", "}"), ("[", "]")):
        if left in cleaned and right in cleaned:
            fragment = cleaned[cleaned.find(left) : cleaned.rfind(right) + 1]
            try:
                return json.loads(fragment)
            except Exception:
                continue
    raise ValueError("invalid json")


def _compute_quality_score(content: str) -> int:
    score = 0
    words = content.split()
    word_count = len(words)
    if word_count >= 50:
        score += 15
    if word_count >= 150:
        score += 10
    if word_count >= 400:
        score += 10
    lines = content.split("\n")
    headings = sum(1 for line in lines if line.strip().startswith("#"))
    if headings >= 1:
        score += 10
    if headings >= 3:
        score += 5
    code_blocks = content.count("```")
    if code_blocks >= 2:
        score += 10
    links = content.count("http://") + content.count("https://")
    if links >= 1:
        score += 10
    reflection_words = ["reflect", "lesson", "insight", "takeaway", "realize", "improve", "mistake", "learn"]
    reflection_count = sum(1 for word in words if word.lower().strip(".,!?:;()[]{}\"'") in reflection_words)
    if reflection_count >= 1:
        score += 10
    if reflection_count >= 3:
        score += 5
    bullets = sum(1 for line in lines if line.strip().startswith(("-", "*", "1.", "2.", "3.")))
    if bullets >= 3:
        score += 10
    if any(line.strip().startswith(">") for line in lines):
        score += 5
    return min(score, 100)


def _reset_habits_for_new_day(user_id):
    today = date.today().isoformat()
    execute_db(
        "UPDATE tasks SET status='todo', completed_at=NULL WHERE user_id = ? AND is_habit = 1 AND status = 'done' AND completed_at IS NOT NULL AND completed_at < ?",
        (user_id, today),
    )


def _overview_rows(user_id):
    _reset_habits_for_new_day(user_id)
    return {
        "dimensions": query_db("SELECT * FROM dimensions WHERE user_id = ? ORDER BY created_at DESC", (user_id,)),
        "goals": query_db("SELECT * FROM goals WHERE user_id = ? ORDER BY created_at DESC", (user_id,)),
        "skills": query_db("SELECT * FROM skills WHERE user_id = ? ORDER BY created_at DESC", (user_id,)),
        "goal_skills": query_db("SELECT * FROM goal_skills WHERE goal_id IN (SELECT id FROM goals WHERE user_id = ?) ORDER BY id", (user_id,)),
        "people": query_db("SELECT * FROM people WHERE user_id = ? ORDER BY created_at DESC", (user_id,)),
        "people_skills": query_db("SELECT ps.* FROM people_skills ps JOIN people p ON p.id = ps.person_id WHERE p.user_id = ? ORDER BY ps.id", (user_id,)),
        "tasks": query_db("SELECT * FROM tasks WHERE user_id = ? ORDER BY created_at DESC", (user_id,)),
        "task_logs": query_db("SELECT * FROM task_logs WHERE user_id = ? ORDER BY completed_at DESC", (user_id,)),
        "interactions": query_db("SELECT * FROM interactions WHERE user_id = ? ORDER BY interacted_at DESC", (user_id,)),
        "notes": query_db("SELECT * FROM notes WHERE user_id = ? ORDER BY is_pinned DESC, updated_at DESC", (user_id,)),
        "knowledge_cards": query_db("SELECT *, front AS question, back AS answer FROM knowledge_cards WHERE user_id = ? ORDER BY created_at DESC", (user_id,)),
        "resources": query_db("SELECT * FROM resources WHERE user_id = ? ORDER BY created_at DESC", (user_id,)),
    }


def _goal_with_meta(goal):
    g = dict(goal)
    g["progress_pct"] = _goal_progress(g["id"])
    g["skills"] = _list_goal_skills(g["id"])
    return g


def _skill_gap_rows(user_id):
    rows = query_db(
        """
        SELECT
          d.id AS dimension_id,
          d.name,
          d.color,
          COALESCE(AVG(CASE WHEN s.target_hours > 0 THEN MIN(1.0, s.accumulated_hours / s.target_hours) END), 0) AS self_ratio,
          COALESCE(AVG(CASE WHEN p.is_north_star = 1 THEN ps.score END), 0) AS north_star_score
        FROM dimensions d
        LEFT JOIN skills s ON s.dimension_id = d.id AND s.user_id = d.user_id
        LEFT JOIN people p ON p.user_id = d.user_id
        LEFT JOIN people_skills ps ON ps.person_id = p.id AND ps.dimension_id = d.id
        WHERE d.user_id = ?
        GROUP BY d.id
        ORDER BY d.id
        """,
        (user_id,),
    )
    result = []
    for row in rows:
        self_score = round(float(row.get("self_ratio") or 0) * 5.0, 2)
        north_score = round(float(row.get("north_star_score") or 0), 2)
        result.append(
            {
                "dimension_id": row["dimension_id"],
                "name": row["name"],
                "color": row["color"],
                "self_score": self_score,
                "north_star_score": north_score,
                "target_score": 5.0,
                "gap": round(north_score - self_score, 2),
            }
        )
    return result


def _weekly_range():
    start = date.today() - timedelta(days=date.today().weekday())
    end = start + timedelta(days=6)
    return start, end


INTERVALS = [1, 3, 7, 14, 30, 60]


# === Auth ===
@app.route("/api/auth/register", methods=["POST"])
def register():
    body = req_json()
    username = str(body.get("username", "")).strip()
    password = str(body.get("password", ""))
    display_name = str(body.get("display_name", "")).strip()
    if not username or not password or not display_name:
        return jsonify({"error": "username, password, display_name required"}), 400
    if query_db("SELECT id FROM users WHERE username = ?", (username,), one=True):
        return jsonify({"error": "username already exists"}), 400
    uid = _uuid()
    execute_db(
        "INSERT INTO users (id, username, password_hash, display_name, vision, llm_api_key, llm_base_url, llm_model) VALUES (?,?,?,?,?,?,?,?)",
        (
            uid,
            username,
            generate_password_hash(password),
            display_name,
            str(body.get("vision", "")),
            str(body.get("llm_api_key", "")),
            str(body.get("llm_base_url", "")),
            str(body.get("llm_model", "")),
        ),
    )
    user = query_db(
        "SELECT id, username, display_name, avatar_url, vision, llm_base_url, llm_model FROM users WHERE id = ?",
        (uid,),
        one=True,
    )
    return jsonify(dict(user)), 201


@app.route("/api/auth/login", methods=["POST"])
def login():
    body = req_json()
    user = query_db("SELECT * FROM users WHERE username = ?", (str(body.get("username", "")).strip(),), one=True)
    if not user or not check_password_hash(user["password_hash"], str(body.get("password", ""))):
        return jsonify({"error": "invalid credentials"}), 401
    return jsonify(
        {
            "id": user["id"],
            "username": user["username"],
            "display_name": user["display_name"],
            "avatar_url": user.get("avatar_url", ""),
            "vision": user.get("vision", ""),
            "llm_base_url": user.get("llm_base_url", ""),
            "llm_model": user.get("llm_model", ""),
        }
    )


@app.route("/api/auth/me", methods=["GET"])
def auth_me():
    uid = current_user_id()
    user = query_db(
        "SELECT id, username, display_name, avatar_url, vision, llm_base_url, llm_model FROM users WHERE id = ?",
        (uid,),
        one=True,
    )
    if not user:
        return jsonify({"error": "not found"}), 404
    return jsonify(dict(user))


@app.route("/api/auth/me", methods=["PUT"])
def auth_me_update():
    uid = current_user_id()
    body = req_json()
    if not update_sql("users", uid, uid, body, ["display_name", "vision", "llm_api_key", "llm_base_url", "llm_model"]):
        return jsonify({"error": "No valid fields"}), 400
    user = query_db(
        "SELECT id, username, display_name, avatar_url, vision, llm_base_url, llm_model FROM users WHERE id = ?",
        (uid,),
        one=True,
    )
    return jsonify(dict(user))


# === Bootstrap ===
@app.route("/api/bootstrap", methods=["GET"])
def bootstrap():
    uid = current_user_id()
    user = query_db(
        "SELECT id, username, display_name, avatar_url, vision, llm_base_url, llm_model FROM users WHERE id = ?",
        (uid,),
        one=True,
    )
    if not user:
        return jsonify({"error": "user not found"}), 404
    payload = _overview_rows(uid)
    payload["user"] = dict(user)
    payload["stats"] = progress_stats(uid)
    return jsonify(payload)


# === Dimensions ===
@app.route("/api/dimensions", methods=["GET"])
def list_dimensions():
    return jsonify(query_db("SELECT * FROM dimensions WHERE user_id = ? ORDER BY created_at DESC", (current_user_id(),)))


@app.route("/api/dimensions", methods=["POST"])
def create_dimension():
    uid = current_user_id()
    body = req_json()
    name = str(body.get("name", "")).strip()
    if not name:
        return jsonify({"error": "name required"}), 400
    did = _uuid()
    execute_db(
        "INSERT INTO dimensions (id, user_id, name, category, color) VALUES (?,?,?,?,?)",
        (did, uid, name, str(body.get("category", "tech")), str(body.get("color", "#5B8C5A"))),
    )
    return jsonify(dict(query_db("SELECT * FROM dimensions WHERE id = ?", (did,), one=True))), 201


@app.route("/api/dimensions/<did>", methods=["PUT"])
def update_dimension(did):
    uid = current_user_id()
    if not update_sql("dimensions", did, uid, req_json(), ["name", "category", "color"]):
        return jsonify({"error": "No valid fields"}), 400
    row = _get_row("dimensions", did, uid)
    if not row:
        return jsonify({"error": "not found"}), 404
    return jsonify(dict(row))


@app.route("/api/dimensions/<did>", methods=["DELETE"])
def delete_dimension(did):
    uid = current_user_id()
    row = _get_row("dimensions", did, uid)
    if not row:
        return jsonify({"error": "not found"}), 404
    execute_db("DELETE FROM dimensions WHERE id = ? AND user_id = ?", (did, uid))
    return jsonify({"ok": True})


# === Goals ===
@app.route("/api/goals", methods=["GET"])
def list_goals():
    uid = current_user_id()
    rows = query_db("SELECT * FROM goals WHERE user_id = ? ORDER BY created_at DESC", (uid,))
    return jsonify([_goal_with_meta(row) for row in rows])


@app.route("/api/goals", methods=["POST"])
def create_goal():
    uid = current_user_id()
    body = req_json()
    title = str(body.get("title", "")).strip()
    if not title:
        return jsonify({"error": "title required"}), 400
    gid = _uuid()
    execute_db(
        "INSERT INTO goals (id, user_id, title, description, deadline, status) VALUES (?,?,?,?,?,?)",
        (gid, uid, title, str(body.get("description", "")), body.get("deadline"), str(body.get("status", "active"))),
    )
    return jsonify(_goal_with_meta(query_db("SELECT * FROM goals WHERE id = ?", (gid,), one=True))), 201


@app.route("/api/goals/<gid>", methods=["PUT"])
def update_goal(gid):
    uid = current_user_id()
    if not update_sql("goals", gid, uid, req_json(), ["title", "description", "deadline", "status", "completed_at"]):
        return jsonify({"error": "No valid fields"}), 400
    row = _get_row("goals", gid, uid)
    if not row:
        return jsonify({"error": "not found"}), 404
    return jsonify(_goal_with_meta(row))


@app.route("/api/goals/<gid>", methods=["DELETE"])
def delete_goal(gid):
    uid = current_user_id()
    if not _get_row("goals", gid, uid):
        return jsonify({"error": "not found"}), 404
    execute_db("DELETE FROM goals WHERE id = ? AND user_id = ?", (gid, uid))
    return jsonify({"ok": True})


@app.route("/api/goals/<gid>/status", methods=["PUT"])
def update_goal_status(gid):
    uid = current_user_id()
    goal = _get_row("goals", gid, uid)
    if not goal:
        return jsonify({"error": "not found"}), 404
    status = str(req_json().get("status", "active"))
    completed_at = datetime.utcnow().isoformat() if status == "done" else None
    execute_db("UPDATE goals SET status = ?, completed_at = ? WHERE id = ? AND user_id = ?", (status, completed_at, gid, uid))
    return jsonify(_goal_with_meta(query_db("SELECT * FROM goals WHERE id = ?", (gid,), one=True)))


# === Skills ===
@app.route("/api/skills", methods=["GET"])
def list_skills():
    uid = current_user_id()
    rows = query_db(
        "SELECT s.*, d.name AS dimension_name, d.color AS dimension_color FROM skills s LEFT JOIN dimensions d ON d.id = s.dimension_id WHERE s.user_id = ? ORDER BY s.created_at DESC",
        (uid,),
    )
    return jsonify(rows)


@app.route("/api/skills", methods=["POST"])
def create_skill():
    uid = current_user_id()
    body = req_json()
    name = str(body.get("name", "")).strip()
    if not name:
        return jsonify({"error": "name required"}), 400
    sid = _uuid()
    execute_db(
        "INSERT INTO skills (id, user_id, dimension_id, name, description, target_hours, accumulated_hours, status) VALUES (?,?,?,?,?,?,?,?)",
        (
            sid,
            uid,
            body.get("dimension_id"),
            name,
            str(body.get("description", "")),
            float(body.get("target_hours", 10) or 10),
            float(body.get("accumulated_hours", 0) or 0),
            str(body.get("status", "active")),
        ),
    )
    return jsonify(dict(query_db("SELECT * FROM skills WHERE id = ?", (sid,), one=True))), 201


@app.route("/api/skills/<sid>", methods=["PUT"])
def update_skill(sid):
    uid = current_user_id()
    if not update_sql("skills", sid, uid, req_json(), ["dimension_id", "name", "description", "target_hours", "accumulated_hours", "status"]):
        return jsonify({"error": "No valid fields"}), 400
    row = _get_row("skills", sid, uid)
    if not row:
        return jsonify({"error": "not found"}), 404
    return jsonify(dict(row))


@app.route("/api/skills/<sid>", methods=["DELETE"])
def delete_skill(sid):
    uid = current_user_id()
    if not _get_row("skills", sid, uid):
        return jsonify({"error": "not found"}), 404
    execute_db("DELETE FROM skills WHERE id = ? AND user_id = ?", (sid, uid))
    return jsonify({"ok": True})


@app.route("/api/skills/<sid>/details", methods=["GET"])
def skill_details(sid):
    uid = current_user_id()
    skill = _get_row("skills", sid, uid)
    if not skill:
        return jsonify({"error": "not found"}), 404
    data = dict(skill)
    data["tasks"] = query_db("SELECT * FROM tasks WHERE user_id = ? AND skill_id = ? ORDER BY created_at DESC", (uid, sid))
    data["notes"] = query_db("SELECT * FROM notes WHERE user_id = ? AND linked_skill_id = ? ORDER BY updated_at DESC", (uid, sid))
    data["resources"] = query_db("SELECT * FROM resources WHERE user_id = ? AND skill_id = ? ORDER BY created_at DESC", (uid, sid))
    return jsonify(data)


@app.route("/api/skills/gap-analysis", methods=["GET"])
def skills_gap_analysis():
    return jsonify({"dimensions": _skill_gap_rows(current_user_id())})


@app.route("/api/skills/radar", methods=["GET"])
def skills_radar():
    rows = _skill_gap_rows(current_user_id())
    return jsonify({"radar_data": rows})


# === Goal Skills ===
@app.route("/api/goal-skills", methods=["POST"])
def create_goal_skill():
    uid = current_user_id()
    body = req_json()
    gid = str(body.get("goal_id", ""))
    sid = str(body.get("skill_id", ""))
    if not gid or not sid:
        return jsonify({"error": "goal_id and skill_id required"}), 400
    if not _get_row("goals", gid, uid) or not _get_row("skills", sid, uid):
        return jsonify({"error": "not found"}), 404
    exists = query_db("SELECT id FROM goal_skills WHERE goal_id = ? AND skill_id = ?", (gid, sid), one=True)
    if exists:
        return jsonify(dict(exists)), 200
    gsid = _uuid()
    execute_db("INSERT INTO goal_skills (id, goal_id, skill_id) VALUES (?,?,?)", (gsid, gid, sid))
    return jsonify(dict(query_db("SELECT * FROM goal_skills WHERE id = ?", (gsid,), one=True))), 201


@app.route("/api/goal-skills/<gsid>", methods=["DELETE"])
def delete_goal_skill(gsid):
    uid = current_user_id()
    row = query_db(
        "SELECT gs.* FROM goal_skills gs JOIN goals g ON g.id = gs.goal_id WHERE gs.id = ? AND g.user_id = ?",
        (gsid, uid),
        one=True,
    )
    if not row:
        return jsonify({"error": "not found"}), 404
    execute_db("DELETE FROM goal_skills WHERE id = ?", (gsid,))
    return jsonify({"ok": True})


# === Tasks ===
@app.route("/api/tasks", methods=["GET"])
def list_tasks():
    uid = current_user_id()
    sql = "SELECT * FROM tasks WHERE user_id = ?"
    args = [uid]
    skill_id = request.args.get("skill_id")
    status = request.args.get("status")
    today = request.args.get("today")
    if skill_id:
        sql += " AND skill_id = ?"
        args.append(skill_id)
    if status:
        sql += " AND status = ?"
        args.append(status)
    if today == "1":
        sql += " AND (is_habit = 1 OR due_date = ?)"
        args.append(date.today().isoformat())
    sql += " ORDER BY CASE WHEN due_date IS NULL OR due_date = '' THEN 1 ELSE 0 END, due_date, priority DESC, created_at DESC"
    return jsonify(query_db(sql, tuple(args)))


@app.route("/api/tasks", methods=["POST"])
def create_task():
    uid = current_user_id()
    body = req_json()
    title = str(body.get("title", "")).strip()
    if not title:
        return jsonify({"error": "title required"}), 400
    tid = _uuid()
    execute_db(
        "INSERT INTO tasks (id, user_id, skill_id, title, description, est_minutes, status, priority, is_habit, habit_freq, is_milestone, due_date) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
        (
            tid,
            uid,
            body.get("skill_id"),
            title,
            str(body.get("description", "")),
            int(body.get("est_minutes", 30) or 30),
            str(body.get("status", "todo")),
            int(body.get("priority", 0) or 0),
            _safe_bool(body.get("is_habit")),
            str(body.get("habit_freq", "")),
            _safe_bool(body.get("is_milestone")),
            body.get("due_date"),
        ),
    )
    return jsonify(dict(query_db("SELECT * FROM tasks WHERE id = ?", (tid,), one=True))), 201


@app.route("/api/tasks/<tid>", methods=["PUT"])
def update_task(tid):
    uid = current_user_id()
    body = req_json()
    if "is_habit" in body:
        body["is_habit"] = _safe_bool(body["is_habit"])
    if "is_milestone" in body:
        body["is_milestone"] = _safe_bool(body["is_milestone"])
    if not update_sql("tasks", tid, uid, body, ["skill_id", "title", "description", "est_minutes", "status", "priority", "is_habit", "habit_freq", "is_milestone", "due_date", "completed_at"]):
        return jsonify({"error": "No valid fields"}), 400
    row = _get_row("tasks", tid, uid)
    if not row:
        return jsonify({"error": "not found"}), 404
    return jsonify(dict(row))


@app.route("/api/tasks/<tid>", methods=["DELETE"])
def delete_task(tid):
    uid = current_user_id()
    if not _get_row("tasks", tid, uid):
        return jsonify({"error": "not found"}), 404
    execute_db("DELETE FROM tasks WHERE id = ? AND user_id = ?", (tid, uid))
    return jsonify({"ok": True})


@app.route("/api/tasks/<tid>/complete", methods=["PUT"])
def complete_task(tid):
    uid = current_user_id()
    task = query_db("SELECT * FROM tasks WHERE id = ? AND user_id = ?", (tid, uid), one=True)
    if not task:
        return jsonify({"error": "not found"}), 404
    now_str = datetime.utcnow().isoformat()
    execute_db("UPDATE tasks SET status='done', completed_at=? WHERE id=?", (now_str, tid))
    execute_db("INSERT INTO task_logs (id, user_id, task_id, skill_id, completed_at, actual_minutes) VALUES (?,?,?,?,?,?)",
               (_uuid(), uid, tid, task["skill_id"], now_str, task["est_minutes"]))
    if task["skill_id"]:
        _recompute_skill_hours(task["skill_id"])
    updated = query_db("SELECT * FROM tasks WHERE id = ?", (tid,), one=True)
    return jsonify(dict(updated))


@app.route("/api/tasks/today", methods=["GET"])
def tasks_today():
    uid = current_user_id()
    today = date.today().isoformat()
    _reset_habits_for_new_day(uid)
    rows = query_db(
        "SELECT * FROM tasks WHERE user_id = ? AND (is_habit = 1 OR (status != 'done' AND (due_date IS NULL OR due_date = '' OR due_date = ?))) ORDER BY priority DESC, created_at DESC",
        (uid, today),
    )
    return jsonify(rows)


@app.route("/api/tasks/ai-generate", methods=["POST"])
def ai_generate_tasks():
    uid = current_user_id()
    body = req_json()
    skill_id = body.get("skill_id")
    topic = str(body.get("topic", "")).strip() or "skill practice"
    if not skill_id:
        return jsonify({"error": "skill_id required"}), 400
    if not _get_row("skills", str(skill_id), uid):
        return jsonify({"error": "skill not found"}), 404
    fallback = [
        {"title": f"Read about {topic}", "est_minutes": 45, "status": "todo"},
        {"title": f"Practice {topic}", "est_minutes": 60, "status": "todo"},
        {"title": f"Reflect on {topic}", "est_minutes": 30, "status": "todo"},
    ]
    content, err, _ = _llm_request(
        [
            {"role": "system", "content": "Return strict JSON: {\"tasks\":[{\"title\":string,\"est_minutes\":number,\"priority\":number}]}"},
            {"role": "user", "content": f"Generate 3 focused tasks for: {topic}"},
        ]
    )
    generated = fallback
    if not err:
        try:
            parsed = _parse_json_from_llm(content)
            raw_tasks = parsed.get("tasks") if isinstance(parsed, dict) else []
            if isinstance(raw_tasks, list) and raw_tasks:
                generated = []
                for t in raw_tasks[:5]:
                    if not isinstance(t, dict):
                        continue
                    title = str(t.get("title", "")).strip()
                    if not title:
                        continue
                    generated.append(
                        {
                            "title": title,
                            "est_minutes": max(15, int(t.get("est_minutes") or 30)),
                            "priority": int(t.get("priority") or 0),
                            "status": "todo",
                        }
                    )
        except Exception:
            pass
    created = []
    for item in generated:
        tid = _uuid()
        execute_db(
            "INSERT INTO tasks (id, user_id, skill_id, title, est_minutes, status, priority) VALUES (?,?,?,?,?,?,?)",
            (tid, uid, skill_id, item["title"], item["est_minutes"], item["status"], item.get("priority", 0)),
        )
        created.append(dict(query_db("SELECT * FROM tasks WHERE id = ?", (tid,), one=True)))
    return jsonify({"tasks": created, "degraded": bool(err)})


# === Task Logs ===
@app.route("/api/task-logs", methods=["GET"])
def list_task_logs():
    uid = current_user_id()
    start = request.args.get("from")
    end = request.args.get("to")
    sql = "SELECT * FROM task_logs WHERE user_id = ?"
    args = [uid]
    if start:
        sql += " AND DATE(completed_at) >= DATE(?)"
        args.append(start)
    if end:
        sql += " AND DATE(completed_at) <= DATE(?)"
        args.append(end)
    sql += " ORDER BY completed_at DESC"
    return jsonify(query_db(sql, tuple(args)))


@app.route("/api/task-logs/streak", methods=["GET"])
def task_log_streak():
    uid = current_user_id()
    return jsonify({"streak_days": _compute_streak(uid)})


@app.route("/api/task-logs/heatmap", methods=["GET"])
def task_log_heatmap():
    uid = current_user_id()
    rows = query_db(
        "SELECT DATE(completed_at) AS date, COALESCE(SUM(actual_minutes),0) AS total_minutes FROM task_logs WHERE user_id = ? GROUP BY DATE(completed_at) ORDER BY date",
        (uid,),
    )
    return jsonify(rows)


# === People ===
@app.route("/api/people", methods=["GET"])
def list_people():
    uid = current_user_id()
    people = query_db("SELECT * FROM people WHERE user_id = ? ORDER BY created_at DESC", (uid,))
    skills = query_db(
        "SELECT ps.*, d.name AS dimension_name FROM people_skills ps JOIN dimensions d ON d.id = ps.dimension_id WHERE ps.person_id IN (SELECT id FROM people WHERE user_id = ?) ORDER BY ps.id",
        (uid,),
    )
    grouped = {}
    for row in skills:
        grouped.setdefault(row["person_id"], []).append(row)
    for person in people:
        person["skills"] = grouped.get(person["id"], [])
    return jsonify(people)


@app.route("/api/people", methods=["POST"])
def create_person():
    uid = current_user_id()
    body = req_json()
    name = str(body.get("name", "")).strip()
    if not name:
        return jsonify({"error": "name required"}), 400
    pid = _uuid()
    execute_db(
        "INSERT INTO people (id, user_id, name, role, relation_type, is_north_star, avatar_color, bio) VALUES (?,?,?,?,?,?,?,?)",
        (
            pid,
            uid,
            name,
            str(body.get("role", "")),
            str(body.get("relation_type", "knows")),
            _safe_bool(body.get("is_north_star")),
            str(body.get("avatar_color", "#5B8C5A")),
            str(body.get("bio", "")),
        ),
    )
    return jsonify(dict(query_db("SELECT * FROM people WHERE id = ?", (pid,), one=True))), 201


@app.route("/api/people/<pid>", methods=["PUT"])
def update_person(pid):
    uid = current_user_id()
    body = req_json()
    if "is_north_star" in body:
        body["is_north_star"] = _safe_bool(body["is_north_star"])
    if not update_sql("people", pid, uid, body, ["name", "role", "relation_type", "is_north_star", "avatar_color", "bio"]):
        return jsonify({"error": "No valid fields"}), 400
    row = _get_row("people", pid, uid)
    if not row:
        return jsonify({"error": "not found"}), 404
    return jsonify(dict(row))


@app.route("/api/people/<pid>", methods=["DELETE"])
def delete_person(pid):
    uid = current_user_id()
    if not _get_row("people", pid, uid):
        return jsonify({"error": "not found"}), 404
    execute_db("DELETE FROM people WHERE id = ? AND user_id = ?", (pid, uid))
    return jsonify({"ok": True})


@app.route("/api/people/<pid>/north-star", methods=["PUT"])
def set_north_star(pid):
    uid = current_user_id()
    person = _get_row("people", pid, uid)
    if not person:
        return jsonify({"error": "not found"}), 404
    body = req_json()
    is_north_star = _safe_bool(body.get("is_north_star", True))
    execute_db("UPDATE people SET is_north_star = ? WHERE id = ? AND user_id = ?", (is_north_star, pid, uid))
    return jsonify(dict(query_db("SELECT * FROM people WHERE id = ?", (pid,), one=True)))


# === People Skills ===
@app.route("/api/people/<pid>/skills", methods=["PUT"])
def set_person_skills(pid):
    uid = current_user_id()
    if not _get_row("people", pid, uid):
        return jsonify({"error": "not found"}), 404
    body = req_json()
    skills = body.get("skills", [])
    if not isinstance(skills, list):
        return jsonify({"error": "skills must be a list"}), 400
    execute_db("DELETE FROM people_skills WHERE person_id = ?", (pid,))
    for item in skills:
        dim_id = str(item.get("dimension_id", ""))
        if not dim_id:
            continue
        if not query_db("SELECT id FROM dimensions WHERE id = ? AND user_id = ?", (dim_id, uid), one=True):
            continue
        execute_db("INSERT INTO people_skills (id, person_id, dimension_id, score) VALUES (?,?,?,?)", (_uuid(), pid, dim_id, float(item.get("score", 0) or 0)))
    rows = query_db("SELECT * FROM people_skills WHERE person_id = ? ORDER BY id", (pid,))
    return jsonify({"ok": True, "skills": rows})


# === Interactions ===
@app.route("/api/interactions", methods=["GET"])
def list_interactions():
    uid = current_user_id()
    person_id = request.args.get("person_id")
    sql = "SELECT * FROM interactions WHERE user_id = ?"
    args = [uid]
    if person_id:
        sql += " AND person_id = ?"
        args.append(person_id)
    sql += " ORDER BY interacted_at DESC"
    return jsonify(query_db(sql, tuple(args)))


@app.route("/api/interactions", methods=["POST"])
def create_interaction():
    uid = current_user_id()
    body = req_json()
    person_id = str(body.get("person_id", ""))
    if not person_id:
        return jsonify({"error": "person_id required"}), 400
    if not _get_row("people", person_id, uid):
        return jsonify({"error": "person not found"}), 404
    iid = _uuid()
    execute_db(
        "INSERT INTO interactions (id, user_id, person_id, type, content, learned) VALUES (?,?,?,?,?,?)",
        (iid, uid, person_id, str(body.get("type", "discuss")), str(body.get("content", "")), str(body.get("learned", ""))),
    )
    return jsonify(dict(query_db("SELECT * FROM interactions WHERE id = ?", (iid,), one=True))), 201


@app.route("/api/interactions/<iid>", methods=["DELETE"])
def delete_interaction(iid):
    uid = current_user_id()
    if not _get_row("interactions", iid, uid):
        return jsonify({"error": "not found"}), 404
    execute_db("DELETE FROM interactions WHERE id = ? AND user_id = ?", (iid, uid))
    return jsonify({"ok": True})


# === Notes ===
@app.route("/api/notes", methods=["GET"])
def list_notes():
    uid = current_user_id()
    category = request.args.get("category")
    skill_id = request.args.get("skill_id")
    search = request.args.get("search")
    sql = "SELECT * FROM notes WHERE user_id = ?"
    args = [uid]
    if category:
        sql += " AND category = ?"
        args.append(category)
    if skill_id:
        sql += " AND linked_skill_id = ?"
        args.append(skill_id)
    if search:
        sql += " AND (title LIKE ? OR content LIKE ?)"
        keyword = f"%{search}%"
        args.extend([keyword, keyword])
    sql += " ORDER BY is_pinned DESC, updated_at DESC"
    return jsonify(query_db(sql, tuple(args)))


@app.route("/api/notes/<nid>", methods=["GET"])
def get_note(nid):
    uid = current_user_id()
    row = _get_row("notes", nid, uid)
    if not row:
        return jsonify({"error": "not found"}), 404
    return jsonify(dict(row))


@app.route("/api/notes", methods=["POST"])
def create_note():
    uid = current_user_id()
    body = req_json()
    nid = _uuid()
    content = body.get("content", "")
    quality_score = _compute_quality_score(content)
    execute_db(
        "INSERT INTO notes (id, user_id, title, content, category, linked_skill_id, linked_person_id, is_pinned, quality_score) VALUES (?,?,?,?,?,?,?,?,?)",
        (nid, uid, body.get("title", ""), content, body.get("category", "learn"),
         body.get("linked_skill_id"), body.get("linked_person_id"), 0, quality_score))
    if quality_score >= 70 and body.get("linked_skill_id"):
        execute_db("UPDATE skills SET accumulated_hours = accumulated_hours + 0.5 WHERE id = ?", (body["linked_skill_id"],))
    return jsonify(dict(query_db("SELECT * FROM notes WHERE id = ?", (nid,), one=True))), 201


@app.route("/api/notes/<nid>", methods=["PUT"])
def update_note(nid):
    uid = current_user_id()
    row = _get_row("notes", nid, uid)
    if not row:
        return jsonify({"error": "not found"}), 404
    body = req_json()
    if "content" in body and "quality_score" not in body:
        body["quality_score"] = _compute_quality_score(str(body.get("content", "")))
    if "is_pinned" in body:
        body["is_pinned"] = _safe_bool(body.get("is_pinned"))
    if not update_sql("notes", nid, uid, body, ["title", "content", "category", "linked_skill_id", "linked_person_id", "is_pinned", "quality_score", "ai_summary"]):
        return jsonify({"error": "No valid fields"}), 400
    execute_db("UPDATE notes SET updated_at = ? WHERE id = ? AND user_id = ?", (datetime.utcnow().isoformat(), nid, uid))
    return jsonify(dict(query_db("SELECT * FROM notes WHERE id = ?", (nid,), one=True)))


@app.route("/api/notes/<nid>", methods=["DELETE"])
def delete_note(nid):
    uid = current_user_id()
    if not _get_row("notes", nid, uid):
        return jsonify({"error": "not found"}), 404
    execute_db("DELETE FROM notes WHERE id = ? AND user_id = ?", (nid, uid))
    return jsonify({"ok": True})


@app.route("/api/notes/<nid>/pin", methods=["PUT"])
def pin_note(nid):
    uid = current_user_id()
    note = _get_row("notes", nid, uid)
    if not note:
        return jsonify({"error": "not found"}), 404
    val = _safe_bool(req_json().get("is_pinned", not bool(note.get("is_pinned"))))
    execute_db("UPDATE notes SET is_pinned = ?, updated_at = ? WHERE id = ? AND user_id = ?", (val, datetime.utcnow().isoformat(), nid, uid))
    return jsonify(dict(query_db("SELECT * FROM notes WHERE id = ?", (nid,), one=True)))


# === Knowledge Cards ===
@app.route("/api/knowledge-cards", methods=["GET"])
def list_knowledge_cards():
    uid = current_user_id()
    due = request.args.get("due")
    if due == "1":
        rows = query_db("SELECT *, front AS question, back AS answer FROM knowledge_cards WHERE user_id = ? AND next_review <= ? ORDER BY next_review", (uid, date.today().isoformat()))
    else:
        rows = query_db("SELECT *, front AS question, back AS answer FROM knowledge_cards WHERE user_id = ? ORDER BY created_at DESC", (uid,))
    return jsonify(rows)


@app.route("/api/knowledge-cards", methods=["POST"])
def create_knowledge_card():
    uid = current_user_id()
    body = req_json()
    front = str(body.get("question", body.get("front", ""))).strip()
    back = str(body.get("answer", body.get("back", ""))).strip()
    if not front or not back:
        return jsonify({"error": "question and answer required"}), 400
    cid = _uuid()
    execute_db(
        "INSERT INTO knowledge_cards (id, user_id, note_id, skill_id, front, back, next_review) VALUES (?,?,?,?,?,?,?)",
        (cid, uid, body.get("note_id"), body.get("skill_id"), front, back, date.today().isoformat()),
    )
    return jsonify(dict(query_db("SELECT *, front AS question, back AS answer FROM knowledge_cards WHERE id = ?", (cid,), one=True))), 201


@app.route("/api/knowledge-cards/<cid>/review", methods=["PUT"])
def review_card(cid):
    uid = current_user_id()
    body = req_json()
    success = body.get("success", False)
    card = query_db("SELECT * FROM knowledge_cards WHERE id = ? AND user_id = ?", (cid, uid), one=True)
    if not card:
        return jsonify({"error": "not found"}), 404
    count = card["review_count"]
    if success:
        count += 1
        idx = min(count, len(INTERVALS) - 1)
        interval = INTERVALS[idx]
    else:
        count = 0
        interval = 1
    next_review = (date.today() + timedelta(days=interval)).isoformat()
    execute_db("UPDATE knowledge_cards SET review_count=?, interval=?, next_review=? WHERE id=?",
               (count, interval, next_review, cid))
    return jsonify(dict(query_db("SELECT *, front AS question, back AS answer FROM knowledge_cards WHERE id = ?", (cid,), one=True)))


@app.route("/api/knowledge-cards/<cid>", methods=["DELETE"])
def delete_knowledge_card(cid):
    uid = current_user_id()
    if not _get_row("knowledge_cards", cid, uid):
        return jsonify({"error": "not found"}), 404
    execute_db("DELETE FROM knowledge_cards WHERE id = ? AND user_id = ?", (cid, uid))
    return jsonify({"ok": True})


# === Resources ===
@app.route("/api/resources", methods=["GET"])
def list_resources():
    uid = current_user_id()
    skill_id = request.args.get("skill_id")
    sql = "SELECT * FROM resources WHERE user_id = ?"
    args = [uid]
    if skill_id:
        sql += " AND skill_id = ?"
        args.append(skill_id)
    sql += " ORDER BY created_at DESC"
    return jsonify(query_db(sql, tuple(args)))


@app.route("/api/resources", methods=["POST"])
def create_resource():
    uid = current_user_id()
    body = req_json()
    title = str(body.get("title", "")).strip()
    url_val = str(body.get("url", "")).strip()
    if not title or not url_val:
        return jsonify({"error": "title and url required"}), 400
    existing = query_db("SELECT id FROM resources WHERE user_id = ? AND url = ?", (uid, url_val), one=True)
    if existing:
        return jsonify(dict(query_db("SELECT * FROM resources WHERE id = ?", (existing["id"],), one=True))), 200
    rid = _uuid()
    execute_db(
        "INSERT INTO resources (id, user_id, skill_id, title, url, summary, source, image_url, score, category, tags, read_time, author, published_at, is_read) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
        (rid, uid, body.get("skill_id"), title, url_val,
         str(body.get("summary", "")), str(body.get("source", "manual")),
         str(body.get("image_url", "")), int(body.get("score", 0) or 0),
         str(body.get("category", "")), str(body.get("tags", "")),
         int(body.get("read_time", 0) or 0), str(body.get("author", "")),
         str(body.get("published_at", "")), _safe_bool(body.get("is_read"))),
    )
    return jsonify(dict(query_db("SELECT * FROM resources WHERE id = ?", (rid,), one=True))), 201


@app.route("/api/resources/<rid>", methods=["PUT"])
def update_resource(rid):
    uid = current_user_id()
    body = req_json()
    if "is_read" in body:
        body["is_read"] = _safe_bool(body["is_read"])
    if not update_sql("resources", rid, uid, body, ["skill_id", "title", "url", "summary", "source", "image_url", "score", "category", "tags", "read_time", "author", "published_at", "is_read"]):
        return jsonify({"error": "No valid fields"}), 400
    row = _get_row("resources", rid, uid)
    if not row:
        return jsonify({"error": "not found"}), 404
    return jsonify(dict(row))


BESTBLOGS_FEEDS = [
    {"key": "featured", "label": "Featured", "url": "https://www.bestblogs.dev/zh/feeds/rss?featured=y&type=article"},
    {"key": "ai", "label": "AI", "url": "https://www.bestblogs.dev/zh/feeds/rss?category=ai&minScore=80&type=article"},
    {"key": "programming", "label": "Programming", "url": "https://www.bestblogs.dev/zh/feeds/rss?category=programming&minScore=80&type=article"},
    {"key": "product", "label": "Product", "url": "https://www.bestblogs.dev/zh/feeds/rss?category=product&minScore=80&type=article"},
    {"key": "business", "label": "Business", "url": "https://www.bestblogs.dev/zh/feeds/rss?category=business&minScore=80&type=article"},
]


@app.route("/api/resources/feeds", methods=["GET"])
def list_feeds():
    return jsonify({"feeds": BESTBLOGS_FEEDS})


@app.route("/api/resources/fetch-feed", methods=["POST"])
def fetch_feed():
    body = req_json()
    category = str(body.get("category", "featured")).strip()
    feed_url = None
    for f in BESTBLOGS_FEEDS:
        if f["key"] == category:
            feed_url = f["url"]
            break
    if not feed_url:
        feed_url = BESTBLOGS_FEEDS[0]["url"]

    try:
        feed = feedparser.parse(feed_url)
    except Exception:
        return jsonify({"articles": [], "error": "failed to fetch feed"})

    articles = []
    for entry in (feed.entries or [])[:30]:
        image_url = ""
        for enc in getattr(entry, "enclosures", []):
            if enc.get("href"):
                image_url = enc["href"]
                break
        if not image_url:
            for link in getattr(entry, "links", []):
                if link.get("type", "").startswith("image"):
                    image_url = link.get("href", "")
                    break

        score_val = 0
        if hasattr(entry, "score"):
            try:
                score_val = int(entry.score)
            except (ValueError, TypeError):
                pass

        tags_str = ""
        if hasattr(entry, "keywords"):
            tags_str = str(entry.keywords)
        elif hasattr(entry, "tags"):
            tags_str = ", ".join(t.get("term", "") for t in entry.tags if t.get("term"))

        cat = ""
        if hasattr(entry, "category"):
            cat = str(getattr(entry, "category", ""))
        elif hasattr(entry, "tags") and entry.tags:
            cat = entry.tags[0].get("term", "")

        author = str(getattr(entry, "author", ""))

        pub_date = ""
        if hasattr(entry, "published"):
            pub_date = str(entry.published)

        summary_raw = str(getattr(entry, "summary", ""))
        summary_clean = _strip_html(summary_raw)[:300] if summary_raw else ""

        articles.append({
            "title": str(getattr(entry, "title", "Untitled")),
            "url": str(getattr(entry, "link", "")),
            "summary": summary_clean,
            "image_url": image_url,
            "score": score_val,
            "category": cat,
            "tags": tags_str,
            "source": str(getattr(entry, "source", {}).get("title", "")) if hasattr(entry, "source") and isinstance(entry.source, dict) else author or category,
            "author": author,
            "read_time": 0,
            "published_at": pub_date,
        })

    return jsonify({"articles": articles})


# === AI ===
@app.route("/api/ai/parse-intent", methods=["POST"])
def ai_parse_intent():
    uid = current_user_id()
    text = str(req_json().get("text", "")).strip()
    if not text:
        return jsonify({"error": "text required"}), 400

    intent = "create_note"
    data = {}

    matched = query_db("SELECT * FROM tasks WHERE user_id = ? AND status='todo' AND LOWER(title) LIKE ? ORDER BY created_at LIMIT 1", (uid, f"%{text.lower()}%"), one=True)
    if matched:
        intent = "complete_task"
        data = {"task_id": matched["id"], "title": matched["title"]}
    else:
        content, err, _ = _llm_request(
            [
                {"role": "system", "content": 'Parse user quick input. Return strict JSON {"intent":string,"data":object}.\n'
                 'intent must be one of: complete_task, create_task, create_note.\n'
                 'For create_task: data={\"title\":string,\"est_minutes\":number}\n'
                 'For create_note: data={\"title\":string,\"content\":string,\"category\":string}\n'
                 'For complete_task: data={\"title\":string}\n'
                 'category must be one of: learn, reflect, idea, general'},
                {"role": "user", "content": text},
            ]
        )
        if not err:
            try:
                parsed = _parse_json_from_llm(content)
                intent = str(parsed.get("intent", "create_note"))
                if intent not in {"complete_task", "create_task", "create_note"}:
                    intent = "create_note"
                data = parsed.get("data") if isinstance(parsed.get("data"), dict) else {}
            except Exception:
                pass

    now_str = datetime.utcnow().isoformat()
    confirmation = ""

    if intent == "complete_task":
        tid = data.get("task_id")
        title = data.get("title", "")
        if not tid and title:
            found = query_db("SELECT * FROM tasks WHERE user_id = ? AND status='todo' AND LOWER(title) LIKE ? LIMIT 1", (uid, f"%{title.lower()}%"), one=True)
            if found:
                tid = found["id"]
                title = found["title"]
        if tid:
            task = query_db("SELECT * FROM tasks WHERE id = ? AND user_id = ?", (tid, uid), one=True)
            if task and task["status"] != "done":
                execute_db("UPDATE tasks SET status='done', completed_at=? WHERE id=?", (now_str, tid))
                execute_db("INSERT INTO task_logs (id, user_id, task_id, skill_id, completed_at, actual_minutes) VALUES (?,?,?,?,?,?)",
                           (_uuid(), uid, tid, task["skill_id"], now_str, task["est_minutes"]))
                if task["skill_id"]:
                    _recompute_skill_hours(task["skill_id"])
                confirmation = f"Completed task: {task['title']}"
            else:
                confirmation = f"Task already done or not found."
        else:
            intent = "create_note"

    if intent == "create_task":
        title = str(data.get("title", text)).strip()
        est = int(data.get("est_minutes", 30) or 30)
        tid = _uuid()
        execute_db(
            "INSERT INTO tasks (id, user_id, title, est_minutes, priority, status, is_habit, is_milestone, created_at) VALUES (?,?,?,?,?,?,?,?,?)",
            (tid, uid, title, est, 1, "todo", 0, 0, now_str),
        )
        confirmation = f"Created task: {title} ({est}m)"

    if intent == "create_note":
        title = str(data.get("title", "")).strip() or text[:50]
        content_body = str(data.get("content", "")).strip() or text
        category = str(data.get("category", "general")).strip()
        if category not in {"learn", "reflect", "idea", "general"}:
            category = "general"
        nid = _uuid()
        execute_db(
            "INSERT INTO notes (id, user_id, title, content, category, is_pinned, quality_score, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?)",
            (nid, uid, title, content_body, category, 0, 0, now_str, now_str),
        )
        confirmation = f"Created note: {title}"

    return jsonify({"intent": intent, "confirmation": confirmation})


@app.route("/api/ai/onboarding", methods=["POST"])
def ai_onboarding():
    body = req_json()
    profile = {
        "name": str(body.get("name", "Learner")).strip() or "Learner",
        "focus": str(body.get("focus", "personal growth")).strip() or "personal growth",
        "hours": float(body.get("weekly_hours", 8) or 8),
    }
    content, err, _ = _llm_request(
        [
            {"role": "system", "content": "Return strict JSON with keys vision, first_goal, first_tasks(array of strings)."},
            {"role": "user", "content": json.dumps(profile)},
        ]
    )
    if err:
        return jsonify(
            {
                "vision": f"Become stronger at {profile['focus']} through steady weekly practice.",
                "first_goal": f"Build momentum in {profile['focus']}",
                "first_tasks": ["Define weekly plan", "Do first focused session", "Write reflection note"],
                "degraded": True,
            }
        )
    try:
        parsed = _parse_json_from_llm(content)
        return jsonify(parsed)
    except Exception:
        return jsonify({"error": "invalid llm response"}), 502


@app.route("/api/ai/breakdown", methods=["POST"])
def ai_breakdown():
    body = req_json()
    goal_title = str(body.get("goal_title", "")).strip()
    goal_description = str(body.get("goal_description", "")).strip()
    if not goal_title:
        return jsonify({"error": "goal_title required"}), 400
    fallback = {
        "skills": [
            {
                "name": f"{goal_title} Foundation",
                "target_hours": 10,
                "description": "Build core understanding.",
                "tasks": [
                    {"title": "Define scope", "est_minutes": 45, "status": "todo"},
                    {"title": "Collect references", "est_minutes": 60, "status": "todo"},
                ],
            }
        ]
    }
    content, err, _ = _llm_request(
        [
            {"role": "system", "content": "Return strict JSON {\"skills\":[{\"name\":string,\"target_hours\":number,\"description\":string,\"tasks\":[{\"title\":string,\"est_minutes\":number,\"status\":string}]}]}"},
            {"role": "user", "content": f"goal_title={goal_title}\ngoal_description={goal_description}"},
        ]
    )
    if err:
        fallback["degraded"] = True
        return jsonify(fallback)
    try:
        parsed = _parse_json_from_llm(content)
        if not isinstance(parsed.get("skills"), list):
            raise ValueError("invalid")
        return jsonify(parsed)
    except Exception:
        fallback["degraded"] = True
        return jsonify(fallback)


@app.route("/api/ai/note-summary", methods=["POST"])
def ai_note_summary():
    uid = current_user_id()
    body = req_json()
    note_id = body.get("note_id")
    content_input = str(body.get("content", ""))
    note = None
    if note_id:
        note = query_db("SELECT * FROM notes WHERE id = ? AND user_id = ?", (note_id, uid), one=True)
        if not note:
            return jsonify({"error": "note not found"}), 404
    source = note.get("content", "") if note else content_input
    if not source.strip():
        return jsonify({"error": "content required"}), 400
    content, err, status = _llm_request([
        {"role": "system", "content": "Summarize in one concise sentence."},
        {"role": "user", "content": source[:3000]},
    ])
    if err:
        snippet = " ".join(source.split()[:30]).strip()
        return jsonify({"summary": snippet, "degraded": True}), status
    return jsonify({"summary": content})


@app.route("/api/ai/extract-cards", methods=["POST"])
def ai_extract_cards():
    uid = current_user_id()
    body = req_json()
    note_id = str(body.get("note_id", ""))
    note = query_db("SELECT * FROM notes WHERE id = ? AND user_id = ?", (note_id, uid), one=True)
    if not note:
        return jsonify({"error": "note not found"}), 404
    content, err, _ = _llm_request(
        [
            {"role": "system", "content": "Return strict JSON {\"cards\":[{\"front\":string,\"back\":string}]} with 2-5 flashcards."},
            {"role": "user", "content": note.get("content", "")[:5000]},
        ]
    )
    if err:
        return jsonify({"cards": [], "degraded": True})
    try:
        parsed = _parse_json_from_llm(content)
        cards = parsed.get("cards") if isinstance(parsed, dict) else []
        return jsonify({"cards": cards if isinstance(cards, list) else []})
    except Exception:
        return jsonify({"cards": [], "degraded": True})


@app.route("/api/ai/generate-tweet", methods=["POST"])
def ai_generate_tweet():
    uid = current_user_id()
    body = req_json()
    note_id = str(body.get("note_id", ""))
    note = query_db("SELECT * FROM notes WHERE id = ? AND user_id = ?", (note_id, uid), one=True)
    if not note:
        return jsonify({"error": "note not found"}), 404
    source_text = str(note.get("content") or note.get("title") or "")
    content, err, _ = _llm_request(
        [
            {"role": "system", "content": "Rewrite as a single tweet under 280 characters. Output text only."},
            {"role": "user", "content": source_text[:4000]},
        ]
    )
    if err:
        return jsonify({"tweet": source_text[:280], "degraded": True})
    tweet = str(content).strip().replace("\n", " ")
    if len(tweet) > 280:
        tweet = tweet[:280]
    return jsonify({"tweet": tweet})


@app.route("/api/ai/recommend-resources", methods=["POST"])
def ai_recommend_resources():
    uid = current_user_id()
    body = req_json()
    skill_ids = body.get("skill_ids", [])
    if not isinstance(skill_ids, list):
        skill_ids = []
    if skill_ids:
        placeholders = ",".join("?" * len(skill_ids))
        rows = query_db(f"SELECT name FROM skills WHERE user_id = ? AND id IN ({placeholders}) ORDER BY created_at DESC", [uid] + skill_ids)
    else:
        rows = query_db("SELECT name FROM skills WHERE user_id = ? ORDER BY created_at DESC LIMIT 8", (uid,))
    context = ", ".join(r["name"] for r in rows if r.get("name")) or "general learning"
    content, err, _ = _llm_request(
        [
            {"role": "system", "content": "Return strict JSON {\"recommendations\":[{\"title\":string,\"url\":string,\"reason\":string}]} with 3 items."},
            {"role": "user", "content": context},
        ]
    )
    if err:
        return jsonify({"recommendations": [], "degraded": True})
    try:
        parsed = _parse_json_from_llm(content)
        recs = parsed.get("recommendations") if isinstance(parsed, dict) else []
        return jsonify({"recommendations": recs if isinstance(recs, list) else []})
    except Exception:
        return jsonify({"recommendations": [], "degraded": True})


@app.route("/api/ai/weekly-review", methods=["POST"])
def ai_weekly_review():
    uid = current_user_id()
    start, end = _weekly_range()
    metrics = {
        "stats": progress_stats(uid),
        "tasks_done": int((query_db("SELECT COUNT(*) AS c FROM task_logs WHERE user_id = ? AND DATE(completed_at) >= ? AND DATE(completed_at) <= ?", (uid, start.isoformat(), end.isoformat()), one=True) or {}).get("c", 0)),
        "notes": int((query_db("SELECT COUNT(*) AS c FROM notes WHERE user_id = ? AND DATE(created_at) >= ? AND DATE(created_at) <= ?", (uid, start.isoformat(), end.isoformat()), one=True) or {}).get("c", 0)),
    }
    content, err, _ = _llm_request(
        [
            {"role": "system", "content": "Return strict JSON with highlights(array), warnings(array), suggestions(array), narrative(string)."},
            {"role": "user", "content": json.dumps(metrics)},
        ]
    )
    if err:
        return jsonify({"period": {"start": start.isoformat(), "end": end.isoformat()}, "metrics": metrics, "degraded": True})
    try:
        parsed = _parse_json_from_llm(content)
        return jsonify(
            {
                "period": {"start": start.isoformat(), "end": end.isoformat()},
                "metrics": metrics,
                "highlights": parsed.get("highlights", []),
                "warnings": parsed.get("warnings", []),
                "suggestions": parsed.get("suggestions", []),
                "narrative": parsed.get("narrative", ""),
            }
        )
    except Exception:
        return jsonify({"period": {"start": start.isoformat(), "end": end.isoformat()}, "metrics": metrics, "degraded": True})


@app.route("/api/ai/chat", methods=["POST"])
def ai_chat_stream():
    body = req_json()
    messages = body.get("messages", [])
    if not isinstance(messages, list) or not messages:
        return jsonify({"error": "messages required"}), 400
    cleaned = []
    for item in messages:
        if not isinstance(item, dict):
            continue
        role = str(item.get("role", "")).strip()
        content = str(item.get("content", "")).strip()
        if role in {"system", "user", "assistant"} and content:
            cleaned.append({"role": role, "content": content})
    if not cleaned:
        return jsonify({"error": "messages required"}), 400

    user_id = current_user_id()
    api_key, base_url, model = _llm_user_config(user_id)
    if not api_key:
        def _err_stream():
            yield f"data: {json.dumps({'delta': 'LLM not configured. Set API key in Profile → Settings.'})}\n\n"
            yield f"data: {json.dumps({'done': True})}\n\n"
        return Response(stream_with_context(_err_stream()), mimetype="text/event-stream")

    payload = {"model": model, "messages": cleaned, "stream": True}
    request_url = f"{base_url.rstrip('/')}/chat/completions"

    def event_stream():
        try:
            req = urllib.request.Request(
                request_url,
                data=json.dumps(payload).encode("utf-8"),
                headers={"Content-Type": "application/json", "Authorization": f"Bearer {api_key}"},
                method="POST",
            )
            with urllib.request.urlopen(req, timeout=60) as response:
                for raw_line in response:
                    line = raw_line.decode("utf-8", errors="ignore").strip()
                    if not line.startswith("data:"):
                        continue
                    data_str = line[5:].strip()
                    if data_str == "[DONE]":
                        break
                    try:
                        chunk = json.loads(data_str)
                        delta = (chunk.get("choices") or [{}])[0].get("delta", {}).get("content", "")
                        if delta:
                            yield f"data: {json.dumps({'delta': delta})}\n\n"
                    except (json.JSONDecodeError, IndexError, KeyError):
                        continue
        except Exception as exc:
            yield f"data: {json.dumps({'delta': f'[Error: {str(exc)[:200]}]'})}\n\n"
        yield f"data: {json.dumps({'done': True})}\n\n"

    return Response(stream_with_context(event_stream()), mimetype="text/event-stream")


# === Search ===
@app.route("/api/search/web", methods=["POST"])
def search_web():
    body = req_json()
    query_text = str(body.get("query", "")).strip()
    if not query_text:
        return jsonify({"error": "query required"}), 400
    try:
        results = _duckduckgo_search(query_text, max_results=8)
        return jsonify({"results": results})
    except Exception:
        return jsonify({"results": [], "error": "search failed"}), 200


@app.route("/api/search/person", methods=["POST"])
def search_person():
    body = req_json()
    name = str(body.get("name", "")).strip()
    if not name:
        return jsonify({"error": "name required"}), 400
    try:
        raw_results = _duckduckgo_search(f"{name} engineer developer", max_results=5)
    except Exception:
        raw_results = []
    snippets = " ".join(r.get("snippet", "") for r in raw_results)[:2000]
    source_urls = [r.get("url", "") for r in raw_results[:3] if r.get("url")]
    content, err, _ = _llm_request([
        {"role": "system", "content": "Extract person info from search results. Return strict JSON {\"name\":string,\"role\":string,\"bio\":string}."},
        {"role": "user", "content": f"Person: {name}\nSearch results:\n{snippets}"},
    ])
    if err:
        return jsonify({"name": name, "role": "", "bio": snippets[:200] if snippets else "", "source_urls": source_urls, "degraded": True})
    try:
        parsed = _parse_person_profile(content)
        parsed["source_urls"] = source_urls
        return jsonify(parsed)
    except Exception:
        return jsonify({"name": name, "role": "", "bio": "", "source_urls": source_urls, "degraded": True})


# === Stats ===
@app.route("/api/stats/overview", methods=["GET"])
def stats_overview():
    uid = current_user_id()
    return jsonify(progress_stats(uid))


@app.route("/api/stats/weekly", methods=["GET"])
def stats_weekly():
    uid = current_user_id()
    this_start, this_end = _weekly_range()
    prev_start = this_start - timedelta(days=7)
    prev_end = this_start - timedelta(days=1)

    def _week_metrics(s, e):
        completions = int((query_db(
            "SELECT COUNT(*) AS c FROM task_logs WHERE user_id = ? AND DATE(completed_at) >= ? AND DATE(completed_at) <= ?",
            (uid, s.isoformat(), e.isoformat()), one=True) or {}).get("c", 0))
        mins = int((query_db(
            "SELECT COALESCE(SUM(actual_minutes),0) AS m FROM task_logs WHERE user_id = ? AND DATE(completed_at) >= ? AND DATE(completed_at) <= ?",
            (uid, s.isoformat(), e.isoformat()), one=True) or {}).get("m", 0))
        nc = int((query_db(
            "SELECT COUNT(*) AS c FROM notes WHERE user_id = ? AND DATE(created_at) >= ? AND DATE(created_at) <= ?",
            (uid, s.isoformat(), e.isoformat()), one=True) or {}).get("c", 0))
        avg_q = float((query_db(
            "SELECT COALESCE(AVG(quality_score),0) AS a FROM notes WHERE user_id = ? AND DATE(created_at) >= ? AND DATE(created_at) <= ? AND quality_score > 0",
            (uid, s.isoformat(), e.isoformat()), one=True) or {}).get("a", 0))
        articles = int((query_db(
            "SELECT COUNT(*) AS c FROM resources WHERE user_id = ? AND is_read = 1 AND DATE(created_at) >= ? AND DATE(created_at) <= ?",
            (uid, s.isoformat(), e.isoformat()), one=True) or {}).get("c", 0))
        ints_count = int((query_db(
            "SELECT COUNT(*) AS c FROM interactions WHERE user_id = ? AND DATE(interacted_at) >= ? AND DATE(interacted_at) <= ?",
            (uid, s.isoformat(), e.isoformat()), one=True) or {}).get("c", 0))
        total_habits = int((query_db(
            "SELECT COUNT(*) AS c FROM tasks WHERE user_id = ? AND is_habit = 1", (uid,), one=True) or {}).get("c", 0))
        done_habits = int((query_db(
            "SELECT COUNT(DISTINCT tl.task_id) AS c FROM task_logs tl JOIN tasks t ON t.id = tl.task_id WHERE t.user_id = ? AND t.is_habit = 1 AND DATE(tl.completed_at) >= ? AND DATE(tl.completed_at) <= ?",
            (uid, s.isoformat(), e.isoformat()), one=True) or {}).get("c", 0))
        habit_rate = round(done_habits / total_habits * 100, 1) if total_habits else 0
        return {
            "completions": completions,
            "hours": round(mins / 60.0, 2),
            "notes_count": nc,
            "notes_avg_quality": round(avg_q, 1),
            "articles_read": articles,
            "interactions": ints_count,
            "habit_rate": habit_rate,
        }

    cur = _week_metrics(this_start, this_end)
    prev = _week_metrics(prev_start, prev_end)

    comparison = {}
    for k in cur:
        c_val = cur[k]
        p_val = prev[k]
        delta = round(c_val - p_val, 2)
        trend = "up" if delta > 0 else ("down" if delta < 0 else "flat")
        comparison[k] = {"current": c_val, "previous": p_val, "delta": delta, "trend": trend, "symbol": k}

    return jsonify({
        "period": {"start": this_start.isoformat(), "end": this_end.isoformat()},
        "previous_period": {"start": prev_start.isoformat(), "end": prev_end.isoformat()},
        "metrics": cur,
        "comparison": comparison,
    })


# === Share ===
@app.route("/api/share/generate", methods=["POST"])
def share_generate():
    uid = current_user_id()
    body = req_json()
    resource_type = str(body.get("resource_type", "")).strip()
    resource_id = str(body.get("resource_id", "")).strip()
    table_map = {
        "note": "notes",
        "person": "people",
        "goal": "goals",
        "skill": "skills",
        "task": "tasks",
        "resource": "resources",
    }
    table = table_map.get(resource_type)
    if not table:
        return jsonify({"error": "invalid resource_type"}), 400
    exists = query_db(f"SELECT id FROM {table} WHERE id = ? AND user_id = ?", (resource_id, uid), one=True)
    if not exists:
        return jsonify({"error": "not found"}), 404
    token = secrets.token_urlsafe(16)
    sid = _uuid()
    execute_db(
        "INSERT INTO share_tokens (id, user_id, token, resource_type, resource_id) VALUES (?,?,?,?,?)",
        (sid, uid, token, resource_type, resource_id),
    )
    return jsonify({"token": token, "url": f"{request.host_url.rstrip('/')}/api/share/{token}"}), 201


@app.route("/api/share/<token>", methods=["GET"])
def share_resolve(token):
    share = query_db(
        "SELECT * FROM share_tokens WHERE token = ? AND (expires_at IS NULL OR expires_at > ?)",
        (token, datetime.utcnow().isoformat()),
        one=True,
    )
    if not share:
        return jsonify({"error": "not found"}), 404
    table_map = {
        "note": "notes",
        "person": "people",
        "goal": "goals",
        "skill": "skills",
        "task": "tasks",
        "resource": "resources",
    }
    table = table_map.get(share["resource_type"])
    if not table:
        return jsonify({"error": "invalid share"}), 400
    data = query_db(f"SELECT * FROM {table} WHERE id = ? AND user_id = ?", (share["resource_id"], share["user_id"]), one=True)
    if not data:
        return jsonify({"error": "not found"}), 404
    return jsonify({"resource_type": share["resource_type"], "resource_id": share["resource_id"], "data": dict(data)})


@app.before_request
def ensure_db():
    global _db_ready
    if not _db_ready:
        init_db()
        _db_ready = True


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5005, debug=True)
