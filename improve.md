# GrowthOS v2-Final 完整设计文档

> **版本**: v2-Final（v2 + Phase 4 UX 合并）
> **定位**: 个人成长操作系统
> **一句话**: 其他工具管你的任务，GrowthOS 管你的成长。
> **核心体验**: 打开 App → 看到该做什么 → 做了 → 记下来 → 感受到进步

---

## 一、系统定位与设计原则

### 1.1 产品定位

| 项目 | 内容 |
|------|------|
| 产品名 | GrowthOS — 个人成长操作系统 |
| 目标用户 | 希望系统化管理个人成长的开发者、学习者、职场人 |
| 核心理念 | 目标驱动的三层成长模型：Goal → Skill → Task |
| 关键差异 | 每一个勾选都连着一个技能和一个人生目标 |
| 交互姿态 | 意图导向，不是功能导向。用户不按模块思考，用户按「此刻」思考 |

### 1.2 核心循环

```
用户体验层：打开 App → 看到该做什么 → 做了 → 记下来 → 感受到进步
系统逻辑层：Set Goal → AI Breaks into Skills+Tasks → Find Resources → Execute Daily → Write Notes → See Growth → Adjust
```

### 1.3 六大设计原则

1. **意图导向**：一个输入框 + AI 理解意图，不让用户找按钮
2. **即时反馈**：每个勾选触发三层动画（Task → Skill → Goal），让成长可见
3. **零门槛启动**：对话式引导 3 步完成，AI 生成全部结构
4. **写作优先**：打开即写，标签可选，AI 处理后置
5. **系统主动**：自动推送周报，不等用户主动查看
6. **零配置有价值**：AI 推荐学习资源，不需要配 RSS 也能用

---

## 二、三层成长模型

```
🎯 Goal（目标层）
 │   "3 个月学会系统设计"
 │   有截止日期、有进度百分比
 │
 ├── 🌲 Skill（技能层）
 │    "分布式基础" — target 12h
 │    有目标时长、有累计时长、有进度条
 │    │
 │    ├── ☐ Task（任务层）
 │    │    "读 DDIA 第 4 章" — 30min
 │    │    可勾选、可计时、可关联笔记
 │    │
 │    ├── ☐ Task
 │    │    "刷 3 道 LeetCode" — 45min
 │    │
 │    └── 🔁 Habit（习惯 = 重复任务）
 │         "每日英语阅读" — 20min/day
 │
 ├── 🌲 Skill
 │    "设计方法论" — target 15h
 │    ...
 │
 └── 🌲 Skill
      "面试表达" — target 5h
      ...
```

**核心算法**：
- 技能进度 = `accumulated_hours / target_hours × 100`
- 目标进度 = `已完成任务数 / 所有关联技能下的总任务数 × 100`
- 完成任务 → `skill.accumulated_hours += task.est_minutes / 60`

---

## 三、15 个核心概念

### 3.1 十个实体

| # | 概念 | 说明 | 存储 |
|---|------|------|------|
| 1 | **Goal** | 有截止日期的阶段性目标，关联多个 Skill | goals 表 |
| 2 | **Skill** | 一个具体技能，有目标时长和累计时长 | skills 表 |
| 3 | **Task** | 一个具体的学习/执行任务，归属某个 Skill | tasks 表 |
| 4 | **Note** | 学习笔记 / 反思 / 想法 / 推文 / 文章 | notes 表 |
| 5 | **Knowledge Card** | 从笔记提取的知识闪卡，支持间隔复习 | knowledge_cards 表 |
| 6 | **Person** | 对你成长有帮助的人（导师/同行/朋友） | people 表 |
| 7 | **Interaction** | 跟某人的一次互动记录 | interactions 表 |
| 8 | **Resource** | AI 推荐的学习链接 | resources 表 |
| 9 | **Dimension** | 技能的分类维度（tech/soft/business/health） | dimensions 表 |
| 10 | **Task Log** | 任务完成的历史记录 | task_logs 表 |

### 3.2 五个派生/计算概念

| # | 概念 | 说明 | 来源 |
|---|------|------|------|
| 11 | **Habit** | 重复性任务 | `task.is_habit = 1` |
| 12 | **Milestone** | 关键检查点 | `task.is_milestone = 1` |
| 13 | **Streak** | 连续学习天数 | 从 task_logs 聚合计算 |
| 14 | **Quality Score** | 笔记质量分（0-100） | 规则制评分算法 |
| 15 | **Contribution** | 某人对你成长的贡献值 | `notes×2 + interactions×3 + tasks×1` |

---

## 四、5 个 Tab 完整设计

### 4.1 Tab 结构总览

| Tab | 图标 | 名称 | 核心价值 |
|-----|------|------|----------|
| 1 | 🏠 | 今天 | 此刻该做什么 |
| 2 | 🎯 | 目标 | 我要去哪里 |
| 3 | 🌲 | 技能 | 我在变强吗 |
| 4 | 📖 | 学习 | 输入与输出 |
| 5 | 👤 | 我的 | 证明我在成长 |

---

### 4.2 🏠 Today Tab（首页）

这是整个 App 的灵魂。

#### 布局

```
┌─────────────────────────────────┐
│  GrowthOS                🔔  👤 │
│                                  │
│  ┌────────────────────────────┐  │
│  │ ✨ 记点什么...               │  │
│  └────────────────────────────┘  │
│                                  │
│  今天最重要的事：                  │
│  ┌────────────────────────────┐  │
│  │  📖 读 DDIA 第 4 章          │  │
│  │  预计 30 分钟 · 🌲分布式基础  │  │
│  │                    [开始 ▶]  │  │
│  └────────────────────────────┘  │
│                                  │
│  ── 其他任务 ──                   │
│  ☐ 刷 3 道 LeetCode         45m │
│  ☐ 每日英语阅读 🔁           20m │
│  ☑ 每日锻炼 🔁               30m │
│                                  │
│  ── 快捷入口 ──                  │
│  ┌──────┐ ┌──────┐ ┌──────┐    │
│  │📇 复习 │ │📰 推荐 │ │💬 AI  │    │
│  │ 3张卡片│ │ 2篇文章│ │ 聊聊  │    │
│  └──────┘ └──────┘ └──────┘    │
│                                  │
├──────┬──────┬──────┬──────┬─────┤
│ 🏠   │ 🎯   │ 🌲   │ 📖   │ 👤  │
│ 今天  │ 目标  │ 技能  │ 学习  │ 我的 │
└──────┴──────┴──────┴──────┴─────┘
```

#### 功能清单

| # | 功能 | 优先级 | 说明 |
|---|------|--------|------|
| F1 | **万能快速输入框** | P0 | 首页顶部，AI 解析意图（详见 §5.1） |
| F2 | 今日 #1 任务高亮卡片 | P0 | 最重要的一件事，带技能标签和番茄钟入口 |
| F3 | 今日任务列表 | P0 | 包含普通任务和习惯（is_habit=1），可勾选 |
| F4 | **完成反馈动画** | P0 | 勾选触发三层反馈卡片（详见 §5.2） |
| F5 | 习惯打卡 | P0 | 带连击天数、完成率 |
| F6 | 知识卡片复习入口 | P1 | 显示今日到期复习卡片数量 |
| F7 | AI 推荐阅读入口 | P1 | 显示推荐文章数量 |
| F8 | AI 对话入口 | P1 | 快速跟 AI 聊成长问题 |
| F9 | 番茄钟 | P1 | 25 分钟倒计时 + 5 分钟休息 |

---

### 4.3 🎯 Goals Tab（目标）

#### 布局

```
┌─────────────────────────────────┐
│  🎯 我的目标            [+ 新建] │
│                                  │
│  ┌────────────────────────────┐  │
│  │  3 个月学会系统设计          │  │
│  │  ████████░░░ 71%   剩余 42天 │  │
│  │  📊 On Track                 │  │
│  │                              │  │
│  │  关联技能：                   │  │
│  │  🌲 分布式基础    83% ██████░ │  │
│  │  🌲 设计方法论    55% █████░░ │  │
│  │  🌲 面试表达      20% ██░░░░  │  │
│  │                              │  │
│  │  [展开任务树] [AI 重新拆解]   │  │
│  └────────────────────────────┘  │
│                                  │
│  ┌────────────────────────────┐  │
│  │  提升英语口语               │  │
│  │  ████░░░░░░ 35%   剩余 78天 │  │
│  │  ⚠️ Behind                  │  │
│  └────────────────────────────┘  │
└─────────────────────────────────┘
```

#### 功能清单

| # | 功能 | 优先级 | 说明 |
|---|------|--------|------|
| F10 | 目标列表 | P0 | 卡片展示：标题 + 进度条 + 剩余天数 + 状态 |
| F11 | 创建/编辑目标 | P0 | 标题 + 描述 + 截止日期 + 关联维度 |
| F12 | **AI 拆解目标** | P0 | 输入目标描述 → AI 生成 Skills + Tasks 树 → 确认导入 |
| F13 | 目标详情：关联技能列表 | P0 | 显示每个关联技能的进度条 |
| F14 | 展开任务树 | P0 | 查看目标下所有技能的所有任务 |
| F15 | 手动关联/取消关联技能 | P1 | 管理目标-技能映射 |
| F16 | 目标状态管理 | P1 | active / completed / abandoned |
| F17 | 目标到期回顾 | P2 | 自动生成完成报告 |

---

### 4.4 🌲 Skills Tab（技能）

#### 布局

```
┌─────────────────────────────────┐
│  🌲 我的技能           [切换视图] │
│                                  │
│  ── 技术 ──                      │
│  ┌────────────────────────────┐  │
│  │  分布式基础                  │  │
│  │  ██████████░░ 10/12h  83%   │  │
│  │  👤 张三(导师)               │  │
│  └────────────────────────────┘  │
│  ┌────────────────────────────┐  │
│  │  算法与数据结构              │  │
│  │  ████░░░░░░ 8/20h    40%    │  │
│  └────────────────────────────┘  │
│                                  │
│  ── 雷达图：我 vs 北极星 ──       │
│  ┌────────────────────────────┐  │
│  │       (Recharts 雷达图)      │  │
│  │    你 vs 张三 的技能对比      │  │
│  │    差距最大：面试表达 (-3.2)  │  │
│  └────────────────────────────┘  │
│                                  │
│  ── 人脉 ──                      │
│  👤 张三 · 导师 · 贡献值 42      │
│  👤 李四 · 同行 · 贡献值 18      │
│                                  │
│  [📊 差距分析]                   │
└─────────────────────────────────┘
```

#### 功能清单

| # | 功能 | 优先级 | 说明 |
|---|------|--------|------|
| F18 | 技能列表 | P0 | 按维度分组，显示进度条 |
| F19 | 技能 CRUD | P0 | 名称 + 维度 + 目标时长 + 描述 |
| F20 | 技能详情面板 | P0 | 累计小时、关联任务、关联笔记、关联导师 |
| F21 | 雷达图：我 vs 北极星 | P1 | Recharts 雷达图叠加对比 |
| F22 | 差距分析 | P1 | 各维度自动计算分数 vs 目标 |
| F23 | 技能图谱视图 | P2 | D3.js 力导向图，技能节点 + 关联线 |
| F24 | 人脉列表 | P0 | 姓名 + 角色 + 关系类型 + 贡献值 |
| F25 | 人脉 CRUD | P0 | 姓名 + 角色 + 关系类型 + 关联技能 |
| F26 | 人脉详情卡片 | P1 | 3 个 Tab：Skills / Notes / Interactions |
| F27 | 互动记录 | P1 | 类型 + 内容 + 学到了什么 |
| F28 | 人脉健康度提醒 | P2 | mentor/collaborator >30天未互动 → 黄色标记 |
| F29 | 北极星标记 | P1 | 标记一个人为北极星，驱动雷达图对比 |
| F30 | 人脉贡献值 | P1 | 自动计算：notes×2 + interactions×3 + tasks×1 |

---

### 4.5 📖 Learn Tab（学习）

#### 布局

```
┌─────────────────────────────────┐
│  📖 学习               [✏️ 写笔记]│
│                                  │
│  ┌────────────────────────────┐  │
│  │  🤖 基于你在学的「分布式基础」 │  │
│  │  📎 分布式系统入门指南 - InfoQ │  │
│  │  📎 CAP 理论实战 - 掘金       │  │
│  │  📎 DDIA 读书笔记 - GitHub    │  │
│  │  [换一批]                     │  │
│  └────────────────────────────┘  │
│                                  │
│  ── 我的笔记 ──                   │
│  ┌──────────┐ ┌──────────┐      │
│  │一致性哈希  │ │CAP 理论   │      │
│  │📖 学习    │ │💡 想法    │      │
│  │质量 82 🟢 │ │质量 65 🟡 │      │
│  │3 小时前   │ │昨天       │      │
│  └──────────┘ └──────────┘      │
│                                  │
│  ── 知识卡片 ──                   │
│  📇 共 12 张 · 今日待复习 3 张    │
│  [进入复习模式]                   │
└─────────────────────────────────┘
```

#### 功能清单

| # | 功能 | 优先级 | 说明 |
|---|------|--------|------|
| F31 | **AI 推荐学习链接** | P1 | 基于活跃技能推荐 3 个链接，零配置可用（详见 §5.6） |
| F32 | 笔记列表 | P0 | 卡片网格 + 质量分徽章 + 分类筛选 + 搜索 |
| F33 | **简化笔记编辑器** | P0 | 打开即写，第一行=标题，底栏可选标签（详见 §5.4） |
| F34 | 笔记分类 | P0 | learn / reflect / idea / tweet / article |
| F35 | 笔记质量评分 | P0 | 规则制 0-100，≥70 → 关联技能 +0.5h |
| F36 | AI 笔记摘要 | P1 | 一键生成一句话总结 |
| F37 | AI 反思引导 | P2 | 基于内容生成追问 |
| F38 | 笔记关联 | P0 | 可选关联技能、人物 |
| F39 | 笔记置顶 | P1 | 置顶/取消 |
| F40 | **笔记 → AI 生成推文** | P1 | 一键把笔记压缩为推文格式 |
| F41 | 知识卡片提取 | P1 | 从笔记中提取关键知识点为闪卡 |
| F42 | 间隔复习 | P1 | 1/3/7/14/30/60 天复习周期 |
| F43 | 复习模式 | P1 | 翻转卡片交互 |
| F44 | 分享笔记 | P2 | 生成公开链接 |

---

### 4.6 👤 Profile Tab（我的）

#### 布局

```
┌─────────────────────────────────┐
│  👤 Alex Chen                    │
│  「成为全栈架构师」← 一句话愿景    │
│                                  │
│  ── 本周概览 ──                   │
│  ✅ 7 任务  ⏱ 8.5h  📝 4 笔记   │
│  🔥 连续 13 天                    │
│                                  │
│  ── 自动周报 ──                   │
│  ┌────────────────────────────┐  │
│  │  📊 第 12 周 (3.11-3.17)    │  │
│  │  完成 7 任务 (↑3)           │  │
│  │  学了 8.5h (↑2.1h)         │  │
│  │  写了 4 篇笔记 (↓1)        │  │
│  │                             │  │
│  │  亮点：分布式基础 60%→83%🎉 │  │
│  │  注意：面试沟通还没开始      │  │
│  │  建议：下周启动面试沟通...   │  │
│  │  [💬 跟 AI 聊聊]            │  │
│  └────────────────────────────┘  │
│                                  │
│  ── 学习热力图 ──                 │
│  ┌────────────────────────────┐  │
│  │  (GitHub 风格 heatmap)       │  │
│  └────────────────────────────┘  │
│                                  │
│  ── 成就 ──                      │
│  🏅 连续7天  🏅 首篇高分笔记     │
│                                  │
│  ⚙️ 设置                         │
└─────────────────────────────────┘
```

#### 功能清单

| # | 功能 | 优先级 | 说明 |
|---|------|--------|------|
| F45 | 个人信息 + 一句话愿景 | P0 | 简单的个人资料，愿景只是一行文字 |
| F46 | 本周统计概览 | P0 | 任务数、学习时长、笔记数、连击天数 |
| F47 | **自动周报** | P1 | 每周日自动生成，含对比和 AI 建议（详见 §5.5） |
| F48 | 学习热力图 | P1 | GitHub 风格，D3.js |
| F49 | 成就徽章 | P2 | 连击里程碑、高分笔记、技能完成等 |
| F50 | 分享 Profile | P2 | 生成公开链接 |
| F51 | 设置 | P1 | API Key 配置、主题等 |

---

## 五、6 大 UX 创新设计（Phase 4）

### 5.1 万能快速输入框（F1）

**位置**：Today Tab 顶部

**工作方式**：

```python
def parse_input(text, user_id):
    # 1. 精确匹配已有任务标题 → 标记完成
    task = match_task_title(text, user_id)
    if task:
        return {"intent": "complete_task", "task": task}
    
    # 2. 以"明天/下周/要做"开头 → 创建任务
    if starts_with_future_keywords(text):
        return {"intent": "create_task", "title": extract_title(text)}
    
    # 3. 包含人名（从 people 表匹配）→ 互动记录
    person = match_person_name(text, user_id)
    if person:
        return {"intent": "create_interaction", "person": person, "content": text}
    
    # 4. 超过 50 字 → 笔记
    if len(text) > 50:
        return {"intent": "create_note", "content": text}
    
    # 5. 少于 10 字 → 搜索
    if len(text) < 10:
        return {"intent": "search", "query": text}
    
    # 6. 都不是 → 发给 AI 判断
    return ai_classify_intent(text)
```

**确认卡片**：

```
┌─────────────────────────────────┐
│  🤖 我觉得你想记一条笔记：        │
│                                  │
│  标题：一致性哈希的理解            │
│  关联技能：🌲 分布式基础（建议）    │
│  类型：📖 学习笔记                │
│                                  │
│  [✅ 对的] [✏️ 改改] [❌ 不是]     │
└─────────────────────────────────┘
```

**输入示例**：

| 用户输入 | 解析结果 |
|---------|---------|
| "读完了 DDIA 第4章" | 匹配任务 → 标记完成 + 技能 +0.5h |
| "一致性哈希就是把节点映射到环上..." | >50字 → 创建笔记 |
| "今天跟张三聊了系统设计" | 匹配人名 → 创建互动记录 |
| "明天要做 LeetCode 两道" | 未来词开头 → 创建任务 |
| "系统设计" | <10字 → 搜索 |
| "我好迷茫不知道该学什么" | AI 判断 → 打开 AI 对话 |

---

### 5.2 成长反馈卡动画（F4）

**触发时机**：用户勾选任何任务时

**动画内容**：

```
┌─────────────────────────────────┐
│                                  │
│      🌲 分布式基础  +2.0h        │
│      ████████████░░ 67% → 83%   │
│      ← 进度条动画从左到右 →       │
│                                  │
│      🎯 3月掌握系统设计           │
│      ████████░░░░ 65% → 71%     │
│      ← 进度条动画从左到右 →       │
│                                  │
│      🔥 连续 13 天                │
│                                  │
│         很棒，继续！              │
└─────────────────────────────────┘
```

**行为**：
- 从底部滑入
- 进度条有从旧值到新值的动画过渡
- 1.5 秒后自动消失，或点击任意处关闭
- 如果触发里程碑（is_milestone=1），额外显示庆祝动画 + 徽章

---

### 5.3 对话式新手引导（F51→实际为引导流程）

**取代**：手动创建维度 → 目标 → 技能 → 任务的繁琐流程

**三步完成**：

**Step 1：选方向**
```
┌─────────────────────────────────┐
│  👋 你好！先聊一个问题：           │
│  你最想在哪个方面变强？            │
│                                  │
│  ┌──────┐ ┌──────┐ ┌──────┐    │
│  │💻 技术│ │🗣 沟通│ │📈 商业│    │
│  └──────┘ └──────┘ └──────┘    │
│  ┌──────┐ ┌──────┐ ┌──────┐    │
│  │🎨 设计│ │🏋 健康│ │✏️ 自定义│    │
│  └──────┘ └──────┘ └──────┘    │
└─────────────────────────────────┘
```

**Step 2：说目标**
```
┌─────────────────────────────────┐
│  好！具体一点，你最近想搞定什么？  │
│                                  │
│  ┌────────────────────────────┐  │
│  │ 3个月学会系统设计             │  │
│  └────────────────────────────┘  │
│                      [下一步 →]  │
└─────────────────────────────────┘
```

**Step 3：AI 生成 → 确认**
```
┌─────────────────────────────────┐
│  🤖 我帮你拆成了这样：            │
│                                  │
│  🎯 目标：3 个月学会系统设计       │
│    ├── 🌲 分布式基础 (12h)       │
│    │   ├── ☐ 读 DDIA 1-3 章     │
│    │   ├── ☐ 读 DDIA 4-6 章     │
│    │   └── ☐ 做练习题           │
│    ├── 🌲 设计方法论 (15h)       │
│    │   ├── ☐ 学 Grokking 课程   │
│    │   └── ☐ 做 3 个 Mock       │
│    └── 🌲 面试表达 (5h)          │
│        ├── ☐ 准备自我介绍       │
│        └── ☐ 模拟面试 3 次       │
│                                  │
│  [✅ 就这样！] [✏️ 让我改改]      │
└─────────────────────────────────┘
```

**关键**：概念对用户隐形（不需要知道什么是"维度""技能"），结构对系统可见。

---

### 5.4 简化笔记编辑器（F33）

**旧流程**（7 步）：打开学习 Tab → 点笔记子 Tab → 点新建 → 选类型 → 填标题 → 选技能 → 写内容 → 保存

**新流程**（2 步）：点 ✏️ → 写 → 保存

```
┌─────────────────────────────────┐
│  ← 返回                   保存   │
│                                  │
│  一致性哈希的理解_               │ ← 第一行自动作为标题
│                                  │
│  一致性哈希解决的核心问题是       │ ← 继续打字就是内容
│  节点增减时数据迁移量太大。       │
│  虚拟节点的作用是让分布更均匀... │
│                                  │
│                                  │
│─────────────────────────────────│
│  🌲分布式基础  📖学习  👤张三    │ ← 底部标签栏，可选可不选
│  [🤖 AI: 总结 / 提卡 / 推文]     │ ← AI 处理后置
└─────────────────────────────────┘
```

**设计要点**：
- 第一行自动作为标题（像 Apple Notes）
- 底部标签栏可选关联：技能、类型、人物
- 不选也能保存
- AI 处理（摘要、提卡片、生成推文）在写完后才触发
- 支持 Markdown

---

### 5.5 自动周报（F47）

**触发**：每周日系统自动生成（或在用户打开 Profile Tab 时按需生成）

**数据来源**：自动从 task_logs + notes + interactions 聚合

```
┌─────────────────────────────────┐
│  📊 你的第 12 周                  │
│  2024.3.11 — 3.17               │
│                                  │
│  ✅ 完成 7 个任务（↑3 vs 上周）   │
│  ⏱ 学了 8.5 小时（↑2.1h）       │
│  📝 写了 4 篇笔记（↓1）          │
│  🌲 2 个技能有进展                │
│                                  │
│  亮点：                          │
│  · 分布式基础从 60% → 83% 🎉    │
│  · 连续学习突破 12 天            │
│                                  │
│  注意：                          │
│  · 面试沟通还没开始，还剩 20 天   │
│  · 上次跟张三聊是 15 天前了      │
│                                  │
│  🤖 AI 建议：                    │
│  下周花 2 小时启动「面试沟通」，  │
│  优先级高于继续深挖分布式。       │
│  也可以约张三做一次 Mock。        │
│                                  │
│  [👍 收到] [💬 跟 AI 聊聊]       │
└─────────────────────────────────┘
```

**用户什么都不用做。系统告诉他。**

---

### 5.6 AI 推荐替代 RSS（F31）

**旧设计**：完整 RSS Reader（feed 管理、文章列表、拉取/刷新、书签）— 重、冷启动差、用户已有阅读器

**新设计**：AI 推荐 3 个链接，零配置

```
┌─────────────────────────────────┐
│  🤖 基于你在学的「分布式基础」    │
│                                  │
│  📎 分布式系统入门指南 - InfoQ    │
│  📎 CAP 理论实战解析 - 掘金       │
│  📎 DDIA 读书笔记精选 - GitHub    │
│                                  │
│  [换一批]                        │
└─────────────────────────────────┘
```

**链接来源**：
- 用户配了 RSS 源 → 从 RSS 源匹配关键词
- 没配 → AI 根据技能关键词生成推荐搜索词，链接到搜索结果
- 零配置 = 仍然有价值

**resources 表**简化为存储 AI 推荐的链接，不存储完整文章内容。

---

## 六、完整功能编号表（54 项）

### P0 — 核心功能（必须有）

| # | 功能 | 所属 Tab |
|---|------|---------|
| F1 | 万能快速输入框 + AI 意图解析 | 🏠 Today |
| F2 | 今日 #1 任务高亮 | 🏠 Today |
| F3 | 今日任务列表（含习惯） | 🏠 Today |
| F4 | 完成任务成长反馈卡动画 | 🏠 Today |
| F5 | 习惯打卡 + 连击 | 🏠 Today |
| F10 | 目标列表 | 🎯 Goals |
| F11 | 目标 CRUD | 🎯 Goals |
| F12 | AI 拆解目标 → Skills + Tasks | 🎯 Goals |
| F13 | 目标详情：关联技能进度 | 🎯 Goals |
| F14 | 目标任务树展开 | 🎯 Goals |
| F18 | 技能列表（按维度分组） | 🌲 Skills |
| F19 | 技能 CRUD | 🌲 Skills |
| F20 | 技能详情面板 | 🌲 Skills |
| F24 | 人脉列表 | 🌲 Skills |
| F25 | 人脉 CRUD | 🌲 Skills |
| F32 | 笔记列表 | 📖 Learn |
| F33 | 简化笔记编辑器 | 📖 Learn |
| F34 | 笔记分类筛选 | 📖 Learn |
| F35 | 笔记质量评分 | 📖 Learn |
| F38 | 笔记关联（技能/人物） | 📖 Learn |
| F45 | 个人信息 + 一句话愿景 | 👤 Profile |
| F46 | 本周统计概览 | 👤 Profile |

*共 22 项 P0*

### P1 — 重要功能（应该有）

| # | 功能 | 所属 Tab |
|---|------|---------|
| F6 | 知识卡片复习入口 | 🏠 Today |
| F7 | AI 推荐阅读入口 | 🏠 Today |
| F8 | AI 对话入口 | 🏠 Today |
| F9 | 番茄钟 | 🏠 Today |
| F15 | 手动关联/取消关联技能 | 🎯 Goals |
| F16 | 目标状态管理 | 🎯 Goals |
| F21 | 雷达图：我 vs 北极星 | 🌲 Skills |
| F22 | 差距分析 | 🌲 Skills |
| F26 | 人脉详情卡片 | 🌲 Skills |
| F27 | 互动记录 CRUD | 🌲 Skills |
| F29 | 北极星标记 | 🌲 Skills |
| F30 | 人脉贡献值 | 🌲 Skills |
| F31 | AI 推荐学习链接 | 📖 Learn |
| F36 | AI 笔记摘要 | 📖 Learn |
| F39 | 笔记置顶 | 📖 Learn |
| F40 | 笔记 → AI 生成推文 | 📖 Learn |
| F41 | 知识卡片提取 | 📖 Learn |
| F42 | 间隔复习 | 📖 Learn |
| F43 | 复习模式 | 📖 Learn |
| F47 | 自动周报 | 👤 Profile |
| F48 | 学习热力图 | 👤 Profile |
| F51 | 设置 | 👤 Profile |

*共 22 项 P1*

### P2 — 锦上添花

| # | 功能 | 所属 Tab |
|---|------|---------|
| F17 | 目标到期回顾 | 🎯 Goals |
| F23 | 技能图谱视图 | 🌲 Skills |
| F28 | 人脉健康度提醒 | 🌲 Skills |
| F37 | AI 反思引导 | 📖 Learn |
| F44 | 分享笔记 | 📖 Learn |
| F49 | 成就徽章 | 👤 Profile |
| F50 | 分享 Profile | 👤 Profile |

*共 7 项 P2*

### 新手引导（特殊流程）

| # | 功能 | 说明 |
|---|------|------|
| F52 | 对话式 3 步引导 | 选方向 → 说目标 → AI 生成 → 确认 |
| F53 | 自动周报生成 | 系统自动聚合数据 + AI 分析 |
| F54 | AI 推荐学习链接 | 替代 RSS，零配置有价值 |

---

## 七、数据库设计（14 张表）

### 7.1 完整 Schema

```sql
-- ============================================================
-- GrowthOS v2-Final Database Schema (14 Tables)
-- ============================================================

-- 1. 用户表
CREATE TABLE IF NOT EXISTS users (
    id            TEXT PRIMARY KEY,
    username      TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    display_name  TEXT NOT NULL DEFAULT '',
    avatar_url    TEXT DEFAULT '',
    vision        TEXT DEFAULT '',              -- 一句话愿景
    created_at    DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 2. 维度表（技能分类）
CREATE TABLE IF NOT EXISTS dimensions (
    id        TEXT PRIMARY KEY,
    user_id   TEXT NOT NULL REFERENCES users(id),
    name      TEXT NOT NULL,
    category  TEXT NOT NULL DEFAULT 'tech',     -- tech / soft / business / health
    color     TEXT DEFAULT '#5B8C5A',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 3. 目标表
CREATE TABLE IF NOT EXISTS goals (
    id           TEXT PRIMARY KEY,
    user_id      TEXT NOT NULL REFERENCES users(id),
    title        TEXT NOT NULL,
    description  TEXT DEFAULT '',
    deadline     TEXT,                          -- ISO date string
    status       TEXT NOT NULL DEFAULT 'active', -- active / completed / abandoned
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
    status            TEXT NOT NULL DEFAULT 'active', -- active / completed / paused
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
    role          TEXT DEFAULT '',              -- e.g., "Staff Engineer @ Google"
    relation_type TEXT DEFAULT 'knows',         -- mentor / collaborator / peer / knows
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
    score        REAL NOT NULL DEFAULT 0.0,    -- 0-5 scale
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
    status       TEXT NOT NULL DEFAULT 'todo',  -- todo / done / skipped
    priority     INTEGER DEFAULT 0,             -- higher = more important
    is_habit     INTEGER DEFAULT 0,             -- 1 = repeating habit
    habit_freq   TEXT DEFAULT '',               -- daily / weekly
    is_milestone INTEGER DEFAULT 0,             -- 1 = milestone checkpoint
    due_date     TEXT,                          -- ISO date string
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
    type         TEXT DEFAULT 'discuss',        -- consult / collaborate / discuss / social
    content      TEXT DEFAULT '',
    learned      TEXT DEFAULT '',               -- 这次互动学到了什么
    interacted_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 11. 笔记表
CREATE TABLE IF NOT EXISTS notes (
    id                TEXT PRIMARY KEY,
    user_id           TEXT NOT NULL REFERENCES users(id),
    title             TEXT NOT NULL DEFAULT '',
    content           TEXT DEFAULT '',
    category          TEXT DEFAULT 'learn',     -- learn / reflect / idea / tweet / article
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
    front        TEXT NOT NULL,                 -- 问题面
    back         TEXT NOT NULL,                 -- 答案面
    ease_factor  REAL DEFAULT 2.5,
    interval     INTEGER DEFAULT 1,            -- 下次复习间隔（天）
    next_review  TEXT,                         -- ISO date string
    review_count INTEGER DEFAULT 0,
    created_at   DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 13. 资源表（AI 推荐的学习链接）
CREATE TABLE IF NOT EXISTS resources (
    id           TEXT PRIMARY KEY,
    user_id      TEXT NOT NULL REFERENCES users(id),
    skill_id     TEXT REFERENCES skills(id),
    title        TEXT NOT NULL,
    url          TEXT NOT NULL,
    summary      TEXT DEFAULT '',
    source       TEXT DEFAULT '',               -- e.g., "InfoQ", "掘金", "GitHub"
    is_read      INTEGER DEFAULT 0,
    created_at   DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 14. 分享令牌表
CREATE TABLE IF NOT EXISTS share_tokens (
    id            TEXT PRIMARY KEY,
    user_id       TEXT NOT NULL REFERENCES users(id),
    token         TEXT UNIQUE NOT NULL,
    resource_type TEXT NOT NULL,                -- note / skill / goal / profile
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
```

### 7.2 表关系图

```
users
 ├── dimensions
 ├── goals
 │    └── goal_skills ──→ skills
 ├── skills ──→ dimensions
 │    ├── tasks
 │    │    └── task_logs
 │    ├── notes
 │    ├── knowledge_cards
 │    └── resources
 ├── people
 │    ├── people_skills ──→ dimensions
 │    ├── interactions
 │    └── (notes.linked_person_id)
 └── share_tokens
```

### 7.3 种子数据结构

```json
{
  "users": [1 demo user: "demo" / "demo123" / "Alex Chen"],
  "dimensions": [4: "系统设计", "算法", "沟通", "英语"],
  "goals": [2: "3个月学会系统设计", "提升英语口语"],
  "skills": [5: "分布式基础", "设计方法论", "面试表达", "算法基础", "英语听说"],
  "goal_skills": [5 links],
  "people": [3: "张三(导师)", "李四(同行)", "王五(朋友)"],
  "people_skills": [8 scores for 北极星对比],
  "tasks": [8: 含 2 个习惯 + 1 个里程碑],
  "task_logs": [5 recent completions],
  "interactions": [3 records],
  "notes": [3: 1 learn + 1 reflect + 1 idea],
  "knowledge_cards": [2 cards with review schedule],
  "resources": [3 AI-recommended links],
  "share_tokens": [1 sample token]
}
```

---

## 八、API 设计（~52 个端点）

### 8.1 认证（3 个）

| Method | Endpoint | 说明 |
|--------|----------|------|
| POST | `/api/auth/register` | 注册 |
| POST | `/api/auth/login` | 登录 |
| GET | `/api/auth/me` | 验证当前用户 |

**认证方式**：`X-User-Id` header + `localStorage.user_id`

### 8.2 Bootstrap（1 个）

| Method | Endpoint | 说明 |
|--------|----------|------|
| GET | `/api/bootstrap` | 一次性加载全部数据（dimensions, goals, skills, goal_skills, people, people_skills, tasks, task_logs, interactions, notes, knowledge_cards, resources, stats） |

### 8.3 维度（4 个）

| Method | Endpoint | 说明 |
|--------|----------|------|
| GET | `/api/dimensions` | 列表 |
| POST | `/api/dimensions` | 创建 |
| PUT | `/api/dimensions/:id` | 更新 |
| DELETE | `/api/dimensions/:id` | 删除 |

### 8.4 目标（5 个）

| Method | Endpoint | 说明 |
|--------|----------|------|
| GET | `/api/goals` | 列表（含关联技能进度） |
| POST | `/api/goals` | 创建 |
| PUT | `/api/goals/:id` | 更新 |
| DELETE | `/api/goals/:id` | 删除 |
| PUT | `/api/goals/:id/status` | 更新状态 (active/completed/abandoned) |

### 8.5 技能（7 个）

| Method | Endpoint | 说明 |
|--------|----------|------|
| GET | `/api/skills` | 列表 |
| POST | `/api/skills` | 创建 |
| PUT | `/api/skills/:id` | 更新 |
| DELETE | `/api/skills/:id` | 删除 |
| GET | `/api/skills/:id/details` | 详情（含任务列表、笔记、导师） |
| GET | `/api/skills/gap-analysis` | 差距分析（自评 vs 北极星） |
| GET | `/api/skills/radar` | 雷达图数据 |

### 8.6 目标-技能关联（2 个）

| Method | Endpoint | 说明 |
|--------|----------|------|
| POST | `/api/goal-skills` | 创建关联 `{goal_id, skill_id}` |
| DELETE | `/api/goal-skills/:id` | 删除关联 |

### 8.7 任务（6 个 + 1 AI）

| Method | Endpoint | 说明 |
|--------|----------|------|
| GET | `/api/tasks` | 列表（支持 ?skill_id= ?status= ?today=1 筛选） |
| POST | `/api/tasks` | 创建 |
| PUT | `/api/tasks/:id` | 更新 |
| DELETE | `/api/tasks/:id` | 删除 |
| PUT | `/api/tasks/:id/complete` | 标记完成（自动 → task_log + skill.hours += est_minutes/60） |
| GET | `/api/tasks/today` | 获取今日任务（含习惯 + 按优先级排序） |
| POST | `/api/tasks/ai-generate` | AI 拆解目标为 Skills + Tasks |

### 8.8 任务日志（3 个）

| Method | Endpoint | 说明 |
|--------|----------|------|
| GET | `/api/task-logs` | 列表（支持 ?from= ?to= 时间范围） |
| GET | `/api/task-logs/streak` | 连击天数 + 最长记录 |
| GET | `/api/task-logs/heatmap` | 热力图数据（过去 365 天） |

### 8.9 人脉（5 个）

| Method | Endpoint | 说明 |
|--------|----------|------|
| GET | `/api/people` | 列表（含贡献值） |
| POST | `/api/people` | 创建 |
| PUT | `/api/people/:id` | 更新 |
| DELETE | `/api/people/:id` | 删除 |
| PUT | `/api/people/:id/north-star` | 设为/取消北极星 |

### 8.10 人脉-技能（1 个）

| Method | Endpoint | 说明 |
|--------|----------|------|
| PUT | `/api/people/:id/skills` | 批量更新技能分 `{scores: [{dimension_id, score}]}` |

### 8.11 互动记录（3 个）

| Method | Endpoint | 说明 |
|--------|----------|------|
| GET | `/api/interactions` | 列表（支持 ?person_id= 筛选） |
| POST | `/api/interactions` | 创建 |
| DELETE | `/api/interactions/:id` | 删除 |

### 8.12 笔记（6 个）

| Method | Endpoint | 说明 |
|--------|----------|------|
| GET | `/api/notes` | 列表（支持 ?category= ?skill_id= ?search= 筛选） |
| POST | `/api/notes` | 创建（自动计算 quality_score） |
| PUT | `/api/notes/:id` | 更新（重新计算 quality_score） |
| DELETE | `/api/notes/:id` | 删除 |
| PUT | `/api/notes/:id/pin` | 置顶/取消 |
| GET | `/api/notes/:id` | 获取单篇详情 |

### 8.13 知识卡片（4 个）

| Method | Endpoint | 说明 |
|--------|----------|------|
| GET | `/api/knowledge-cards` | 列表（支持 ?due=1 只返回到期卡片） |
| POST | `/api/knowledge-cards` | 创建 |
| PUT | `/api/knowledge-cards/:id/review` | 复习完成（更新 interval + next_review） |
| DELETE | `/api/knowledge-cards/:id` | 删除 |

### 8.14 资源（3 个）

| Method | Endpoint | 说明 |
|--------|----------|------|
| GET | `/api/resources` | 列表（支持 ?skill_id= 筛选） |
| POST | `/api/resources` | 手动添加推荐链接 |
| PUT | `/api/resources/:id` | 更新（标记已读等） |

### 8.15 AI（~8 个）

| Method | Endpoint | 说明 |
|--------|----------|------|
| POST | `/api/ai/parse-intent` | **快速输入框意图解析** |
| POST | `/api/ai/onboarding` | **对话式引导：生成 Goal + Skills + Tasks** |
| POST | `/api/ai/breakdown` | AI 拆解目标为 Skills + Tasks |
| POST | `/api/ai/note-summary` | 笔记一键摘要 |
| POST | `/api/ai/extract-cards` | 从笔记提取知识卡片 |
| POST | `/api/ai/generate-tweet` | **笔记 → 推文** |
| POST | `/api/ai/recommend-resources` | **基于技能推荐学习链接** |
| POST | `/api/ai/weekly-review` | **自动生成周报 + AI 建议** |
| POST | `/api/ai/chat` | AI 对话（SSE 流式） |

### 8.16 统计（2 个）

| Method | Endpoint | 说明 |
|--------|----------|------|
| GET | `/api/stats/overview` | 总览统计（任务数、学习时长、笔记数、连击等） |
| GET | `/api/stats/weekly` | 周数据（含 week-over-week 对比） |

### 8.17 分享（2 个）

| Method | Endpoint | 说明 |
|--------|----------|------|
| POST | `/api/share/generate` | 生成分享令牌 |
| GET | `/api/share/:token` | 通过令牌获取分享内容 |

**总计：约 52 个端点**

---

## 九、AI 能力清单（9 项）

| # | 能力 | 触发场景 | 实现方式 |
|---|------|---------|---------|
| AI-1 | 意图解析 | 快速输入框 | 规则优先 + AI 兜底 |
| AI-2 | 引导生成 | 新手 3 步引导 | LLM 生成 JSON 结构 |
| AI-3 | 目标拆解 | 创建目标时 | LLM 生成 Skills + Tasks |
| AI-4 | 笔记摘要 | 写完笔记后 | LLM 或回退到截取前 100 字 |
| AI-5 | 知识卡片提取 | 写完笔记后 | LLM 提取 Q&A 对 |
| AI-6 | 推文生成 | 写完笔记后 | LLM 压缩为推文格式 |
| AI-7 | 资源推荐 | Learn Tab 顶部 | LLM 根据技能关键词推荐 |
| AI-8 | 周报生成 | 每周自动 | 数据聚合 + LLM 分析建议 |
| AI-9 | AI 对话 | Today Tab / 笔记内 | SSE 流式对话 |

**所有 AI 功能在无 API Key 时优雅降级**：回退到规则制或显示提示。

---

## 十、核心算法（7 个）

### 算法 1：技能进度计算

```
skill.progress = skill.accumulated_hours / skill.target_hours × 100
```

### 算法 2：目标进度计算

```python
def goal_progress(goal_id):
    skills = get_skills_for_goal(goal_id)
    total_tasks = sum(count_tasks(s.id) for s in skills)
    done_tasks = sum(count_done_tasks(s.id) for s in skills)
    return done_tasks / total_tasks * 100 if total_tasks > 0 else 0
```

### 算法 3：任务完成联动

```python
def complete_task(task):
    task.status = 'done'
    task.completed_at = now()
    
    # 创建日志
    create_task_log(task)
    
    # 技能时长累加
    if task.skill_id:
        skill = get_skill(task.skill_id)
        skill.accumulated_hours += task.est_minutes / 60
```

### 算法 4：笔记质量评分（规则制，满分 100）

```python
def calc_quality_score(note):
    score = 0
    text = note.content
    
    # 字数
    if len(text) >= 50:  score += 15
    if len(text) >= 150: score += 10
    if len(text) >= 400: score += 10
    
    # 结构
    headings = count_markdown_headings(text)
    if headings >= 1: score += 10
    if headings >= 3: score += 5
    
    # 代码
    code_blocks = count_code_blocks(text)
    if code_blocks >= 2: score += 10
    
    # 链接
    if has_links(text): score += 10
    
    # 反思关键词
    reflect_words = count_reflect_words(text)  # 学到、思考、为什么、改进、下一步...
    if reflect_words >= 1: score += 10
    if reflect_words >= 3: score += 5
    
    # 列表
    if count_list_items(text) >= 3: score += 10
    
    # 引用
    if has_blockquote(text): score += 5
    
    return min(score, 100)
```

### 算法 5：高分笔记加速技能

```python
# 笔记保存后
if note.quality_score >= 70 and note.linked_skill_id:
    skill = get_skill(note.linked_skill_id)
    skill.accumulated_hours += 0.5  # bonus
```

### 算法 6：间隔复习（艾宾浩斯）

```python
INTERVALS = [1, 3, 7, 14, 30, 60]  # 天

def review_card(card, success: bool):
    if success:
        card.review_count += 1
        idx = min(card.review_count, len(INTERVALS) - 1)
        card.interval = INTERVALS[idx]
    else:
        card.review_count = 0
        card.interval = 1
    
    card.next_review = today() + timedelta(days=card.interval)
```

### 算法 7：人脉贡献值

```python
def calc_contribution(person_id):
    notes = count_notes_linked_to_person(person_id)
    interactions = count_interactions(person_id)
    tasks = count_tasks_linked_to_person(person_id)  # 如有
    return notes * 2 + interactions * 3 + tasks * 1
```

---

## 十一、笔记分类

| 类型 | 标签 | 说明 |
|------|------|------|
| `learn` | 📖 学习 | 学习某个概念/知识后的记录 |
| `reflect` | 🪞 反思 | 对一段时间或一件事的深度反思 |
| `idea` | 💡 想法 | 灵感、idea |
| `tweet` | 🐦 推文 | 短内容，适合分享的观点 |
| `article` | 📝 文章 | 长篇输出 |

---

## 十二、设计系统

### 12.1 色板（8 色）

| 名称 | 色值 | 用途 |
|------|------|------|
| surface | `#FFFBF5` | 页面背景 |
| paper | `#FFF8EE` | 卡片背景 |
| primary | `#5B8C5A` | 绿色按钮、活跃状态 |
| accent | `#C084FC` | 紫色强调、笔记 |
| rose | `#F472B6` | 粉色错误、警告 |
| gold | `#F59E0B` | 黄色连击、北极星 |
| ink | `#2D2B2A` | 主文字色 |
| border | `#C4B5A0` | 卡片边框 |

### 12.2 手绘风格

```css
/* 卡片 */
.card {
    border-radius: 12px 4px 12px 4px;
    box-shadow: 3px 3px 0px #C4B5A0;
    border: 1.5px solid #C4B5A0;
    background: #FFF8EE;
}

/* 按钮 */
.button {
    border-radius: 8px 3px 8px 3px;
    box-shadow: 2px 2px 0px #C4B5A0;
}
```

### 12.3 字体

```css
/* 标题 */
font-family: Georgia, "Noto Serif SC", serif;

/* 正文 */
font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
```

### 12.4 动画

| 名称 | 用途 |
|------|------|
| `pulse-glow` | 活跃技能脉冲 |
| `float` | 轻微浮动 |
| `grow-in` | 卡片出现 |
| `wobble` | 按钮点击摇摆 |
| `slide-up` | 反馈卡片从底部滑入 |
| `progress-fill` | 进度条从旧值到新值 |
| `confetti` | 里程碑庆祝 |

---

## 十三、技术栈

### 前端

| 依赖 | 版本 | 用途 |
|------|------|------|
| React | 18 | UI 框架 |
| TypeScript | 5 | 类型安全 |
| Vite | 5 | 构建工具 |
| Tailwind CSS | 3 | 样式 |
| Zustand | 5 | 状态管理 |
| D3.js | 7 | 技能图谱、热力图 |
| Recharts | 2 | 雷达图、折线图、饼图 |
| react-markdown | - | Markdown 渲染 |
| Axios | - | HTTP 请求 |
| react-router-dom | 6 | 路由 |

### 后端

| 依赖 | 用途 |
|------|------|
| Python Flask 3 | API 服务 |
| SQLite | 数据库 |
| flask-cors | 跨域 |

### 端口

| 服务 | 端口 |
|------|------|
| 前端 | `localhost:3000` |
| 后端 | `localhost:5005` |
| 不可用 | 5001, 5002, 8322 |

---

## 十四、前端文件结构

```
src/
├── main.tsx                    # React 入口
├── App.tsx                     # 认证路由 + 全局层
├── store.ts                    # Zustand 全局状态
├── api.ts                      # Axios API 层（~52 端点）
├── types.ts                    # TypeScript 接口定义
├── index.css                   # 全局样式 + 手绘风格
│
├── components/
│   ├── Layout.tsx              # 5 Tab 底部导航 + 外壳
│   ├── Login.tsx               # 登录页
│   ├── Toast.tsx               # 提示组件
│   ├── ConfirmDialog.tsx       # 确认对话框
│   └── SketchIcons.tsx         # 手绘 SVG 图标
│
├── views/
│   ├── OnboardingView.tsx      # 对话式 3 步引导
│   ├── HomeView.tsx            # 🏠 Today Tab
│   │   ├── QuickInputBox       # 万能输入框组件
│   │   ├── TodayTaskList       # 今日任务列表
│   │   ├── GrowthFeedbackCard  # 完成反馈动画
│   │   └── PomodoroTimer       # 番茄钟
│   ├── GoalsView.tsx           # 🎯 Goals Tab
│   ├── SkillsView.tsx          # 🌲 Skills Tab
│   │   ├── SkillList           # 技能列表
│   │   ├── SkillDetail         # 技能详情面板
│   │   ├── RadarChart          # 雷达图
│   │   ├── PeopleList          # 人脉列表
│   │   └── PersonCard          # 人脉详情卡片
│   ├── LearnView.tsx           # 📖 Learn Tab
│   │   ├── AIRecommendations   # AI 推荐链接区
│   │   ├── NotesList           # 笔记列表
│   │   ├── NoteEditor          # 简化笔记编辑器
│   │   └── ReviewMode          # 知识卡片复习
│   └── ProfileView.tsx         # 👤 Profile Tab
│       ├── WeeklyReport        # 自动周报
│       ├── Heatmap             # 学习热力图
│       └── Achievements        # 成就徽章
│
└── (total ~20 files)
```

---

## 十五、后端文件结构

```
backend/
├── app.py                      # Flask API 主文件（~52 端点）
├── db.py                       # SQLite 初始化 + 种子数据
├── schema.sql                  # 14 张表定义
├── seed_data.json              # 种子数据
├── requirements.txt            # flask, flask-cors
└── .env                        # LLM API Key 配置
```

---

## 十六、模块间数据流（关键连接）

| # | 连接 | 触发方式 |
|---|------|---------|
| 1 | Task 完成 → Skill 时长增加 | 自动（complete_task 联动） |
| 2 | Task 完成 → Task Log 记录 | 自动 |
| 3 | Task 完成 → Goal 进度更新 | 自动（通过 goal_skills 关联） |
| 4 | Task 完成 → 反馈动画显示 | 前端联动 |
| 5 | Note 保存 → 质量评分计算 | 自动 |
| 6 | Note 高分(≥70) → Skill +0.5h | 自动 |
| 7 | Note → 知识卡片提取 | 用户触发 AI |
| 8 | 知识卡片 → 间隔复习推送 | 系统按日期检查 |
| 9 | Skill 进度 → 差距分析雷达图 | 自动计算 |
| 10 | 北极星技能分 → 雷达图对比 | 自动 |
| 11 | Task Logs → 连击计算 | 自动聚合 |
| 12 | Task Logs + Notes + Interactions → 自动周报 | AI 聚合 |
| 13 | 活跃技能 → AI 推荐资源 | AI 匹配 |
| 14 | 互动记录 → 人脉贡献值 | 自动计算 |
| 15 | 快速输入 → AI 路由到正确操作 | AI 意图解析 |

---

## 十七、已明确排除的功能

| 功能 | 排除原因 |
|------|---------|
| ❌ 独立日历/日程模块 | 用任务列表 + 番茄钟替代 |
| ❌ FullCalendar 依赖 | 过重 |
| ❌ 笔记版本历史 | 低频需求 |
| ❌ 完整知识图谱 | 技能图谱够用 |
| ❌ 专注模式（Focus Mode） | 番茄钟够用 |
| ❌ 智能排程 / 时间分析 | 过度设计 |
| ❌ 完整 RSS Reader | 用 AI 推荐替代 |
| ❌ 学习预算追踪 | 极少人用 |
| ❌ 独立资产清单 | 数据散布在各处自动显示 |
| ❌ 愿景作为独立目标类型 | 简化为 Profile 一句话 |
| ❌ goal.type / parent_vision_id 字段 | 不需要层级关系 |
| ❌ 人脉关系力导向图（D3 星图） | 简化为列表 |
| ❌ relationships 表 | 用 relation_type 字段替代 |
| ❌ 模块超过 9 个 | 保持 5 Tab 简洁 |

---

## 十八、代码量估算

| 模块 | 估计行数 |
|------|---------|
| schema.sql + db.py + seed_data.json | ~400 |
| app.py（~52 API） | ~2,000 |
| 前端框架文件（main/App/store/api/types/css） | ~1,200 |
| Layout + Login + Toast + ConfirmDialog + SketchIcons | ~500 |
| OnboardingView | ~200 |
| HomeView（含快速输入框 + 反馈动画 + 番茄钟） | ~600 |
| GoalsView | ~350 |
| SkillsView（含技能列表 + 详情 + 雷达图 + 人脉） | ~700 |
| LearnView（含 AI 推荐 + 笔记列表 + 编辑器 + 复习） | ~600 |
| ProfileView（含周报 + 热力图 + 成就） | ~450 |
| **总计** | **~7,000 行** |

---

## 十九、实施计划（8 步）

```
Step 1: schema.sql + db.py + seed_data.json
        ── 14 张表 + 完整种子数据
        ── 验证：sqlite3 打开，SELECT 各表有数据

Step 2: app.py 核心 CRUD
        ── auth (3) + bootstrap (1) + dimensions (4) + goals (5)
        ── skills (7) + goal_skills (2) + tasks (7) + task_logs (3)
        ── 验证：curl 每个端点正常响应

Step 3: 前端骨架
        ── main + App + store + api + types + css
        ── Layout (5 Tab) + Login + OnboardingView
        ── HomeView (任务列表 + 快速输入框壳)
        ── GoalsView (目标列表 + CRUD)
        ── SkillsView (技能列表 + CRUD)
        ── 验证：能登录、能创建目标/技能/任务、能勾选

Step 4: app.py 剩余 CRUD
        ── people (5) + people_skills (1) + interactions (3)
        ── notes (6) + knowledge_cards (4) + resources (3)
        ── stats (2) + share (2)
        ── 验证：curl 每个端点正常响应

Step 5: 前端剩余页面
        ── SkillsView 补完（人脉列表/卡片/互动记录）
        ── LearnView（笔记列表 + 简化编辑器 + 知识卡片 + 复习模式）
        ── ProfileView（统计 + 周报 + 热力图 + 成就 + 设置）
        ── 验证：所有 Tab 可用

Step 6: AI 功能
        ── 意图解析 (parse-intent)
        ── 引导生成 (onboarding)
        ── 目标拆解 (breakdown)
        ── 笔记摘要 (note-summary)
        ── 知识卡片提取 (extract-cards)
        ── 推文生成 (generate-tweet)
        ── 资源推荐 (recommend-resources)
        ── 周报生成 (weekly-review)
        ── AI 对话 (chat, SSE)
        ── 验证：每个 AI 端点有响应（无 API Key 时降级）

Step 7: 可视化
        ── Recharts 雷达图（技能 vs 北极星）
        ── D3.js 热力图（学习热力图）
        ── D3.js 技能图谱（可选）
        ── 趋势折线图、环形图
        ── 成长反馈卡动画（slide-up + progress-fill）
        ── 验证：图表有数据、动画流畅

Step 8: 打磨
        ── 番茄钟完善
        ── 分享功能
        ── 手绘风格细节（非对称圆角、偏移阴影、网格纸背景）
        ── 响应式（桌面 2 列 / 移动单列）
        ── 空状态、加载状态、错误处理
        ── 验证：端到端完整流程
```

---

## 二十、端到端用户流程验证

### 流程 1：新用户首次使用

```
打开 App → 登录/注册 → 对话式引导：
  选方向（💻 技术）
  → 说目标（"3个月学会系统设计"）
  → AI 生成 Goal + 3 Skills + 8 Tasks
  → 确认
→ 跳转 Today Tab → 看到明天的第一个任务
```

### 流程 2：日常使用（早上）

```
打开 App → Today Tab：
  看到 #1 任务："读 DDIA 第 4 章"
  看到其他任务 + 习惯
  看到待复习知识卡片 3 张
```

### 流程 3：完成任务

```
勾选 "读 DDIA 第 4 章" → 反馈动画弹出：
  🌲 分布式基础 +0.5h, 67% → 71%
  🎯 3月掌握系统设计 65% → 68%
  🔥 连续 13 天
→ 1.5 秒后自动消失
```

### 流程 4：记笔记

```
快速输入框输入 "一致性哈希就是把节点映射到一个环上..."
→ AI 判断为笔记
→ 确认卡片："创建笔记？关联 🌲分布式基础？"
→ 确认 → 进入编辑器 → 继续写 → 保存
→ 质量分 82 → 关联技能 +0.5h bonus
```

### 流程 5：周末复盘

```
打开 Profile Tab → 看到自动周报：
  本周完成 7 任务（↑3）
  学了 8.5h（↑2.1h）
  亮点：分布式基础突飞猛进
  注意：面试沟通还没开始
  建议：下周启动面试沟通
→ 点 "跟 AI 聊聊" → 讨论下周计划
```

### 流程 6：迷茫时

```
快速输入框输入 "我不知道该学什么了"
→ AI 判断为求助
→ 打开 AI 对话
→ AI 基于当前目标进度给出建议
```