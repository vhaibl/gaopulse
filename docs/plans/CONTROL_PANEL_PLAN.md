# Control Panel Implementation Plan

## Overview

**Goal:** Implement a real-time monitoring and orchestration control panel for AI agents in the GaoPulse project.

**Scope:** ONLY the control panel UI and mock agent infrastructure. No actual agent implementation (Researcher, Architect, etc.) — use simple mocks for demonstration.

**Reference:** Based on ORC.md architecture diagram (v1 target: "middle AI engineers led by an experienced manager") — original archived at `docs/archive/ORC_original.md`

---

## Architecture Vision

The control panel implements the **v1 evolution** of agent orchestration (2026-07-08 snapshot):

### Evolution Stages

**v0 (Initial):** Simple control panel with basic role support
- Roles: `Implementor`, `Reviewer`
- Task dependency management
- Prompt-driven interaction between roles

**v1 (Current Target):** Advanced control panel with human-team-like capabilities
- Roles expanded to ~7 specialized roles matching a human development team
- Automated role orchestration (no prompt-driven interactions)
- Capability to prepare designs (`Researcher`, `Architect`)
- Capability to decompose tasks (`Planner`)
- All roles launched systematically based on task progress
- Account Manager role to preserve context and talk to humans

**v2 (Future):** Mature creative manager-led system
- Dynamic role creation "on-the-fly"
- Conflict resolution and design retract capabilities
- More advanced AI agents

### AI-Engineering Factory Architecture

```
┌─────────────────────────────────┐
│   Human Architecture Board       │
│   (Product Direction,            │
│    Architecture, Security,        │
│    API Policy, Release Plan)     │
└─────────────┬───────────────────┘
              ↓
┌─────────────────────────────────┐
│   Orchestration Harness          │
│   (Task Decompositions,          │
│    Model Running, Roles Assignment,│
│    Artifacts Tracking)           │
├─────────────────────────────────┤
│   Engineering Agents:            │
│   - Implement Agent              │
│   - Test Agent                   │
│   - Review Agent                 │
│   - Performance Agent            │
│   - Security Agent               │
│   - Documents, Migration Agent   │
└─────────────┬───────────────────┘
              ↓
┌─────────────────────────────────┐
│   Knowledge Kits                 │
│   (Repo, Build, Runtime, Kernel,  │
│    Graphics, Compatibility)      │
└─────────────┬───────────────────┘
              ↓
┌─────────────────────────────────┐
│   Tools & Repository             │
│   (File access, Git, Shell,      │
│    Device Farm, Profiler, etc.) │
└─────────────────────────────────┘
```

The Control Panel focuses on the **orchestration harness** layer — monitoring agents, tracking artifacts, and coordinating task execution.

---

## Orchestration of Agents: General Architecture

### System Components

```
┌─────────────────────────────────────────────────────────────┐
│                     CONTROL PANEL (Our Scope)               │
│  ┌────────────────┐  ┌──────────────┐  ┌─────────────────┐ │
│  │ Agent Monitor  │  │ Task Manager │  │ Metrics Display │ │
│  └────────────────┘  └──────────────┘  └─────────────────┘ │
└─────────────────────────────────────────────────────────────┘
                            ↕
┌─────────────────────────────────────────────────────────────┐
│              Mock Agent Layer (Simple Stubs)                │
│  - Researcher  - Architect  - Planner  - Implementor        │
│  - Reviewer    - Task Manager  - Account Manager            │
└─────────────────────────────────────────────────────────────┘
                            ↕
┌─────────────────────────────────────────────────────────────┐
│          External Task Memory (Mock Repository)             │
│  - Task list  - Dependencies  - Status tracking             │
└─────────────────────────────────────────────────────────────┘
```

### Tech Stack

- **Frontend:** Next.js 14 App Router, React 18, TypeScript
- **State Management:** TanStack Query v5 + Zustand 5 (already in project)
- **Charts:** Recharts 3.x (primary) + D3.js 7.x (custom graphs)
- **Workflow Viz:** Mermaid.js 11.x
- **Real-time:** Supabase Realtime (SSE-based)
- **Styling:** Tailwind CSS + existing design system (CODEX_DESIGN_GUIDE.md)
- **Database:** Supabase PostgreSQL (extend existing schema)

### Orchestration Role Model

Based on ORC.md v1 evolution, the control panel monitors agents with the following specialized roles:

| Role | Target Model | Purpose | Est. Duration | Token Usage | Failure Rate |
|------|--------------|---------|---------------|-------------|--------------|
| Researcher | LLM (research-capable) | Research APIs, analyze codebases | 20-60s | 500-2000 | 3% |
| Architect | LLM (architect-capable) | Design architecture | 30-90s | 1000-3000 | 5% |
| Planner | Decoding model | Decompose tasks, estimate effort | 15-45s | 300-1000 | 2% |
| Implementor | DeepSeek Flash ($0.1/M) | Write code, implement features | 60-180s | 2000-5000 | 8% |
| Reviewer | DeepSeek Pro ($0.5/M) | Code review, validation | 30-90s | 1000-3000 | 5% |

**Key Technical Requirements for Mock Agents:**
- **Token tracking:** Separate counters per role (showing cost breakdown on dashboard)
- **Model-based pricing:**
  - DeepSeek Flash: $0.1/1M tokens
  - DeepSeek Pro: $0.5/1M tokens
  - Unspecified models: $0.5/1M (default for heavy workflows)
- **Behavioral realism:** Variable durations (normal distribution), occasional failures (5-10%), blocking states (2-3% for pending dependencies)

---

## Core Features

**Display for each active agent:**
- Agent role (Researcher, Architect, Implementor, etc.)
- Current status (Idle, Running, Blocked, Completed, Failed)
- Current task name and ID
- Progress indicator (% complete)
- Start time, elapsed time
- Tokens consumed (total, rate per minute)
- Output preview (last action/log entry)

**Visual Elements:**
- Agent cards in grid/list layout
- Color-coded status badges (green=running, yellow=blocked, blue=idle, red=failed)
- Real-time updates (WebSocket or polling)
- Spawn/kill agent controls

### 2. Task Management View

**Display:**
- Hierarchical task tree (parent → subtasks)
- Task dependencies (Gantt-style or graph view)
- Task status (Pending, In Progress, Blocked, Completed, Failed)
- Assigned agent per task
- Priority and deadlines

**Interactions:**
- Create/edit tasks
- Assign tasks to agents
- View task dependencies
- Filter by status, agent, priority

### 3. Metrics Dashboard

**Key Metrics:**
- **Token Usage:**
  - Total tokens consumed (all agents)
  - Tokens per agent role
  - Token consumption rate (tokens/hour)
  - Cost estimate (based on model pricing)
  
- **Task Velocity:**
  - Tasks completed per hour/day
  - Average task completion time
  - Tasks in progress vs pending
  
- **Agent Performance:**
  - Success rate per agent type
  - Average task duration by agent role
  - Agent utilization (% time active)

**Visualizations:**
- **Burndown Chart:** Tasks remaining over time
- **Token Usage Chart:** Line graph of cumulative token usage
- **Agent Activity Timeline:** Horizontal bars showing active periods
- **Task Completion Funnel:** Pending → In Progress → Completed
- **Agent Performance Heatmap:** Success rates by role and time period

### 4. System Health Monitor

**Display:**
- Overall system status (healthy, degraded, critical)
- Rate limit status (remaining API calls)
- Error log (failed tasks, agent crashes)
- System alerts and warnings

---

## Database Schema (New Tables)

### `orchestration_agents`
```sql
CREATE TABLE orchestration_agents (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  role TEXT NOT NULL,  -- 'researcher', 'architect', 'implementor', etc.
  status TEXT NOT NULL DEFAULT 'idle',  -- 'idle', 'running', 'blocked', 'completed', 'failed'
  current_task_id UUID REFERENCES orchestration_tasks(id),
  tokens_consumed INTEGER DEFAULT 0,
  tokens_per_minute FLOAT,
  started_at TIMESTAMPTZ,
  last_activity_at TIMESTAMPTZ,
  output_preview TEXT,
  metadata JSONB,  -- model, capabilities, tools
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
```

### `orchestration_tasks`
```sql
CREATE TABLE orchestration_tasks (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  parent_task_id UUID REFERENCES orchestration_tasks(id),
  title TEXT NOT NULL,
  description TEXT,
  status TEXT NOT NULL DEFAULT 'pending',  -- 'pending', 'in_progress', 'blocked', 'completed', 'failed'
  assigned_agent_id UUID REFERENCES orchestration_agents(id),
  priority INTEGER DEFAULT 0,
  progress_percent INTEGER DEFAULT 0,
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  deadline TIMESTAMPTZ,
  estimated_duration_minutes INTEGER,
  actual_duration_minutes INTEGER,
  dependencies JSONB,  -- array of task IDs this task depends on
  metadata JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
```

### `orchestration_metrics`
```sql
CREATE TABLE orchestration_metrics (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  agent_id UUID REFERENCES orchestration_agents(id),
  task_id UUID REFERENCES orchestration_tasks(id),
  metric_type TEXT NOT NULL,  -- 'token_usage', 'task_completed', 'error', etc.
  value FLOAT NOT NULL,
  timestamp TIMESTAMPTZ DEFAULT NOW(),
  metadata JSONB
);
```

### `orchestration_events`
```sql
CREATE TABLE orchestration_events (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  agent_id UUID REFERENCES orchestration_agents(id),
  task_id UUID REFERENCES orchestration_tasks(id),
  event_type TEXT NOT NULL,  -- 'agent_spawned', 'task_started', 'task_completed', 'error', etc.
  message TEXT,
  severity TEXT DEFAULT 'info',  -- 'info', 'warning', 'error', 'critical'
  timestamp TIMESTAMPTZ DEFAULT NOW(),
  metadata JSONB
);
```

---

## Mock Agent Infrastructure

### Agent Simulator Service (`backend/src/services/agentSimulator.service.ts`)

**Purpose:** Simulate agent behavior for demonstration

**Features:**
- Spawn mock agents with configurable roles
- Simulate task execution (with artificial delays)
- Generate realistic token usage patterns
- Emit status updates and events
- Simulate occasional failures/blocks

**API:**
```typescript
interface AgentSimulator {
  spawnAgent(role: AgentRole): Promise<Agent>;
  assignTask(agentId: string, taskId: string): Promise<void>;
  simulateExecution(agentId: string): Promise<void>;
  killAgent(agentId: string): Promise<void>;
}
```

### Mock Task Generator

**Purpose:** Generate sample tasks with dependencies

**Features:**
- Create realistic task trees (parent/child relationships)
- Generate dependencies between tasks
- Assign realistic durations and priorities
- Create various task types (research, implementation, review, etc.)

---

## UI Components (Frontend)

### Page Structure

```
/orchestration
  ├── /dashboard        - Main overview with agent grid + metrics
  ├── /agents           - Detailed agent list and controls
  ├── /tasks            - Task management view with dependencies
  ├── /metrics          - Detailed metrics and charts
  └── /events           - Event log and system health
```

### Key Components

1. **`AgentCard.tsx`**
   - Displays single agent status
   - Real-time updates via Supabase subscription
   - Controls: Start, Stop, View Details

2. **`TaskTreeView.tsx`**
   - Hierarchical task display
   - Expandable/collapsible tree
   - Drag-and-drop for task reassignment

3. **`BurndownChart.tsx`**
   - Recharts line chart
   - Shows ideal vs actual progress

4. **`TokenUsageChart.tsx`**
   - Cumulative token usage over time
   - Breakdown by agent role

5. **`AgentActivityTimeline.tsx`**
   - Horizontal timeline showing when agents were active
   - Color-coded by agent role

6. **`MetricsDashboard.tsx`**
   - Grid of metric cards
   - Key performance indicators (KPIs)

7. **`EventLog.tsx`**
   - Real-time event stream
   - Filterable by severity, agent, task

---

## Development Phases

**Status summary (per code audit, 2026-07-14):** Phases 1-5 are largely implemented, each with a small number of specific gaps noted below (missing tests, a handful of deferred UI/UX niceties, one architectural duplication). Phase 6 (Polish & Testing) is mostly **not** done and is the weakest phase — test coverage in particular is effectively zero. Phase 7 (Future LLM Integration, see `CLAUDE.md`) remains explicitly out of scope for v1 by design — this is intentional, not a gap.

### Phase 1: Database & Mock Infrastructure (Week 1) — DONE (except tests; route duplication resolved 2026-07-14)
- [x] Create database migrations for new tables (migrations 023-025: `orchestration_jobs`, `orchestration_agents`/`tasks`/`runs`/`events`/`metrics`, `orchestration_settings`)
- [x] Implement agent simulator service (`AgentSimulatorService`)
- [x] Implement mock task generator (`MockTaskGeneratorService`)
- [x] Create seed data for demonstration (seed script)
- [x] Write API endpoints for CRUD operations — all planned endpoints implemented, plus extras: `system/status`, `metrics/summary`, `tasks/subtasks`, `tasks/dependencies`, settings CRUD, `execute/:taskId` dispatch
- [x] Also implemented (not originally planned): `WorkRegistryService`, `OrchestrationReconcilerService`

**Gaps:**
- No unit tests for `AgentSimulatorService` or `MockTaskGeneratorService`; no integration tests for endpoints.
- Migration verification (RLS check, sample data insert) not documented as done.
- Duplication RESOLVED (2026-07-14): `agentRoutes.ts` + `agentMonitor.service.ts` deleted; `orchestrationRoutes.ts` is the single canonical source of truth.

### Phase 2: Agent Monitor Dashboard (Week 2) — DONE (except role filter, pause/resume, tests)
- [x] Build agent card component (`AgentCard`)
- [x] Implement agent grid layout (`layout.tsx`, `page.tsx`, `AgentGrid`, `AgentGridSkeleton`)
- [x] Add real-time status updates (`useAgentSubscription` hook)
- [x] Create agent spawn/kill controls (`SpawnAgentModal`)
- [x] Add agent detail modal (`AgentDetailModal`)
- [x] Also implemented (not originally planned): `AgentTable` (table view)

**Gaps:**
- `AgentTable` filters only by status, not by role as originally planned.
- Pause/Resume buttons in `AgentDetailModal` are disabled ("Coming Soon").
- No Playwright E2E tests (spawn agent, real-time updates, offline detection) and no component tests.

### Phase 3: Task Management View (Week 2) — DONE (except drag-and-drop, tests)
- [x] Build task tree component (`TaskTreeView`)
- [x] Implement task dependency visualization (`DependencyGraph` — D3 force simulation with zoom/pan/drag/tooltips/legend)
- [x] Create task creation/editing forms (`CreateTaskModal`)
- [x] Add task assignment controls (`TaskDetailModal` — implemented as a modal rather than the originally planned side panel; cosmetic difference only)
- [x] Implement task views (`tasks/page.tsx` with list/tree/graph view switching)
- [x] Also implemented (not originally planned): `TaskList`, `TaskListSkeleton`, `SubtasksTree`

**Gaps:**
- Drag-and-drop task reassignment between agents (mentioned in the original plan) is NOT implemented.
- No D3/component snapshot tests, no Playwright E2E tests.

### Phase 4: Metrics & Charts (Week 3) — DONE (except chart export, tests)
- [x] Integrate charts library (Recharts)
- [x] Implement burndown chart (`BurndownChart`)
- [x] Build token usage visualization (`TokenUsageChart`)
- [x] Create agent activity timeline (`AgentActivityTimeline`)
- [x] Add metrics aggregation service (`useMetrics` hook)
- [x] Also implemented (not originally planned): `CostDistributionChart`, `TaskVelocityChart`, `AgentUtilizationChart`, `KPICard`, `ChartContainer`, dedicated `cost-dashboard/page.tsx`, time-range selector (24h/7d/30d)

**Gaps:**
- Chart export to PNG/SVG is not implemented.
- No dedicated chart tests (unit/snapshot/E2E).

### Phase 5: System Health & Events (Week 3) — DONE (except true SSE, expandable rows, full-text search, pagination UI)
- [x] Build event log component (`EventLog`, virtualized via react-window)
- [x] Implement real-time event streaming (polling-based, see gap below)
- [x] Create system health indicators (`SystemHealthPanel`)
- [x] Add error tracking and alerts (`AlertBanner`)
- [x] Implement rate limit monitoring (`settings/page.tsx`, `useSettings`)
- [x] Also implemented (not originally planned): `EventFilter` (category + agent), `WorkflowVisualizerPanel` (Mermaid.js), `useEvents`, `useSystemStatus`, `useCriticalEvents` hooks

**Gaps:**
- The `events/stream` endpoint is polling-based (2s interval), not true Server-Sent Events as originally planned; no dedicated `useEventStream.ts` hook exists, and there is no SSE reconnect logic.
- `EventLog` rows are not expandable to show metadata as planned.
- Full-text search across events is not implemented (filtering is category/agent only).
- The events list API supports pagination (`page`/`limit` params) but the `events/page.tsx` UI has no page-navigation controls.

### Phase 6: Polish & Testing (Week 4) — MOSTLY NOT DONE (weakest phase)
- [ ] Add animations and transitions — framer-motion is used only for modal `AnimatePresence` transitions, not page-level transitions
- [x] Loading skeletons implemented (`AgentGridSkeleton`, `TaskListSkeleton`, chart skeletons)
- [x] Code-splitting via dynamic imports for modals/`DependencyGraph`/charts implemented
- [x] Virtualization implemented (react-window in `EventLog`)
- [ ] Implement responsive design — unverified
- [ ] Write unit tests for components — not done
- [ ] Write E2E tests with Playwright — not done
- [ ] Performance optimization — `React.memo` usage is minimal; no measured performance optimization pass
- [ ] Documentation — no OpenAPI/Swagger spec written; no demo video produced

**Gaps (large):**
- No dark mode toggle wired up, despite a `ThemeToggle` component existing.
- `React.memo` usage is minimal; no measured performance optimization pass.
- Responsive/mobile-first design is unverified.
- Test coverage target (80%+) is essentially unmet — effectively 0 tests exist for orchestration features (no unit, integration, or E2E tests found anywhere in the orchestration code).
- TypeScript strict-mode/lint cleanup unverified.
- No OpenAPI/Swagger spec written.
- No demo video produced.

### Phase 7: Future LLM Integration — OUT OF SCOPE FOR v1 (by design, not a gap)
Architecture-planning-only, as documented in `CLAUDE.md`. Nothing is implemented, and nothing is expected to be implemented in v1. This should not be tracked as missing work.

---

## Learnings from Arkhive Project

**Key architectural patterns to adapt:**

### 1. Heartbeat-Based Liveness Detection
```python
# Arkhive pattern: bots update heartbeat every 15s
# If age(last_heartbeat) > ttl_seconds → mark as offline
```
**Implementation in GaoPulse:**
- Store `last_heartbeat` timestamp in `orchestration_agents` table
- Mock agents update every 10-15 seconds
- Frontend checks `NOW() - last_heartbeat > 30s` → show offline

### 2. Atomic Work Claiming (Distributed Lock)
**Arkhive uses:** File-based O_EXCL locks for atomic claiming
**GaoPulse adaptation:** Supabase row-level locking with `SELECT FOR UPDATE`
```sql
-- Atomic claim operation
BEGIN;
SELECT * FROM orchestration_tasks 
WHERE id = ? AND assigned_agent_id IS NULL 
FOR UPDATE SKIP LOCKED;
UPDATE orchestration_tasks SET assigned_agent_id = ?, claimed_at = NOW();
COMMIT;
```

### 3. Live Elapsed Time Display
**Pattern:** JavaScript `setInterval` updates running duration every second
```javascript
setInterval(() => {
  document.querySelectorAll('.agent-card[data-status="running"]').forEach(card => {
    const startTime = new Date(card.dataset.startedAt);
    const elapsed = Math.floor((Date.now() - startTime) / 1000);
    card.querySelector('.elapsed-time').textContent = formatDuration(elapsed);
  });
}, 1000);
```

### 4. Badge System for Status
**Color coding from arkhive:**
- `.s-open`, `.s-ready` → Blue
- `.s-in_progress` → Yellow
- `.s-approved`, `.s-merged` → Green
- `.s-blocked` → Red
- `.s-closed` → Gray

**Apply to agent statuses:**
- `idle` → Blue
- `running` → Yellow
- `completed` → Green
- `failed` → Red
- `offline` → Gray

### 5. Event Log with Categories
**Arkhive categories:**
- `.ev-good` (green) — Success events
- `.ev-bad` (red) — Failures
- `.ev-warn` (yellow) — Warnings/starts
- `.ev-info` (blue) — Creations
- `.ev-attn` (purple) — Attention needed

**GaoPulse event types:**
- `agent_spawned`, `task_started` → info (blue)
- `task_completed`, `agent_succeeded` → good (green)
- `task_failed`, `agent_crashed` → bad (red)
- `agent_idle`, `task_blocked` → warn (yellow)
- `permission_needed`, `manual_intervention` → attention (purple)

### 6. Zero-Dependency Dashboard Approach
**Arkhive:** Self-contained HTML with inline CSS/JS, no external CDN
**GaoPulse:** We have Next.js, but can follow principles:
- Minimize external dependencies
- Inline critical CSS for fast first paint
- Use built-in browser APIs where possible
- Avoid heavy frameworks for simple visualizations

### 7. Metrics Per Agent
**Track from arkhive:**
- `cost` (USD, 4 decimal places)
- `tokens` (total consumed)
- `last_duration_s` (last completed run)
- `current_run` (active task reference)
- `runs` (array of past run IDs)

**Add in GaoPulse:**
- `tokens_per_minute` (rate calculation)
- `success_rate` (completed / total tasks)
- `average_duration` (across all tasks)

### 8. Live Stdout Streaming
**Arkhive feature:** For running bots, show tail of stdout with auto-scroll
**GaoPulse implementation:**
- Store agent logs in `orchestration_events` table
- Endpoint: `GET /api/agents/:id/logs?tail=50`
- Frontend: Poll every 2-3 seconds, append new lines, scroll to bottom
- Use `<pre>` with monospace font for log display

---

## Technical Decisions (Based on Research)

### ✅ 1. Charts Library: **Recharts 3.x**
**Decision:** Use Recharts as primary visualization library
**Rationale:**
- Industry standard for React dashboards (confirmed by Mission Control v2.0.1)
- Native React components (no D3 DOM manipulation wrappers)
- Built-in support for: LineChart, BarChart, PieChart, AreaChart
- Responsive and accessible out of the box
- **For custom graphs:** Use Reaviz pattern (D3 math + React rendering)

**Specific charts to implement:**
- **Token Usage:** LineChart with 24h timeline, 2-minute intervals
- **Cost Distribution:** PieChart per agent role
- **Task Velocity:** AreaChart (completed tasks over time)
- **Agent Utilization:** BarChart (time active per agent)

### ✅ 2. Real-time Strategy: **Supabase Realtime + Smart Polling**
**Decision:** Hybrid approach combining Supabase Realtime with smart polling
**Implementation:**
```typescript
// Supabase Realtime for critical updates (agent status, task completion)
supabase
  .channel('orchestration')
  .on('postgres_changes', { event: '*', schema: 'public', table: 'orchestration_agents' }, handler)
  .subscribe();

// Smart polling for metrics aggregation (pauses when tab inactive)
useEffect(() => {
  const interval = setInterval(() => {
    if (document.visibilityState === 'visible') {
      refetchMetrics();
    }
  }, 5000); // 5s when active, paused when inactive
  return () => clearInterval(interval);
}, []);
```

**Rationale:**
- WebSocket/SSE hybrid pattern validated by Mission Control
- Supabase Realtime = SSE-based (simpler than WebSockets)
- Smart polling reduces unnecessary requests (30-50% savings)
- Instant UI updates on agent state changes

### ✅ 3. Task Dependency Visualization: **D3.js Force-Directed Graph**
**Decision:** Use D3.js force-directed graph for complex dependencies, collapsible tree for hierarchies
**Implementation:**
- **Dependencies view:** D3 force simulation with nodes (tasks) and edges (dependencies)
- **Hierarchy view:** Collapsible tree component with expand/collapse controls
- **Status indicators:** Four states (Working/Waiting/Completed/Error) with color coding
- **Active highlighting:** Glow effects on running tasks (CSS filter + stroke-width)

**Rationale:**
- Confirmed by Agent Patterns Foundry Demo and Claude Code Agent Monitor
- Handles complex many-to-many dependencies better than Gantt charts
- Interactive: drag nodes, zoom, filter by status

**Libraries:**
- `d3-force` for physics simulation
- `d3-hierarchy` for tree layouts
- React wrapper component for lifecycle management

### ✅ 4. Agent Activity Timeline: **Custom React Component with Recharts**
**Decision:** Build custom timeline using Recharts BarChart (horizontal)
**Implementation:**
```typescript
// Each agent = one row, time on X-axis
<BarChart layout="horizontal" data={agentActivities}>
  <XAxis type="number" domain={[startTime, endTime]} />
  <YAxis type="category" dataKey="agentId" />
  <Bar dataKey="duration" fill={statusColor} />
</BarChart>
```

**Rationale:**
- Simpler than vis-timeline.js (additional dependency)
- Recharts already included for other charts
- Customizable with React patterns

### ✅ 5. Metrics Aggregation: **Pre-aggregated with Real-time Increments**
**Decision:** Hybrid approach
- **Heavy aggregations:** Pre-compute in `orchestration_metrics` table (hourly rollups)
- **Live metrics:** Increment counters in real-time via triggers
- **Dashboard:** Query pre-aggregated data for historical trends, live subscriptions for current values

**SQL Trigger Example:**
```sql
CREATE TRIGGER increment_agent_tokens
AFTER UPDATE OF tokens_consumed ON orchestration_agents
FOR EACH ROW EXECUTE FUNCTION update_metrics_table();
```

**Rationale:**
- Balance between real-time responsiveness and query performance
- Matches arkhive pattern (aggregate from logs) but with caching
- Supabase RLS applies to pre-aggregated metrics

### ✅ 6. Mock Agent Behavior: **Realistic Simulation with Variability**
**Decision:** Implement high-fidelity mock agents
**Features:**
- **Variable durations:** 5s-120s per task (normal distribution)
- **Failure rate:** 5-10% random failures
- **Blocking:** 2-3% tasks enter blocked state (simulate dependency wait)
- **Heartbeat:** Update every 10s (30s timeout)
- **Token consumption:** Realistic patterns (100-5000 tokens/task, varies by role)
- **Cost calculation:** Model-based pricing (DeepSeek Flash $0.1/M, Pro $0.5/M)

**Roles with different behaviors:**
| Role | Avg Duration | Token Range | Failure Rate |
|------|--------------|-------------|--------------|
| Researcher | 20-60s | 500-2000 | 3% |
| Architect | 30-90s | 1000-3000 | 5% |
| Planner | 15-45s | 300-1000 | 2% |
| Implementor | 60-180s | 2000-5000 | 8% |
| Reviewer | 30-90s | 1000-3000 | 5% |

### ✅ 7. Workflow Visualization: **Mermaid.js Diagrams**
**Decision:** Use Mermaid.js for static workflow state visualization
**Implementation:**
```typescript
import mermaid from 'mermaid';

const workflowDiagram = `
graph TD
  A[Task Created] --> B{Dependencies Met?}
  B -->|Yes| C[Assign Agent]
  B -->|No| D[Wait]
  C --> E[Execute]
  E --> F{Review Pass?}
  F -->|Yes| G[Complete]
  F -->|No| H[Retry]
`;

mermaid.render('workflow-chart', workflowDiagram);
```

**Rationale:**
- Confirmed by LangGraph Workflow Orchestrator
- Simple syntax, GitHub-style rendering
- No complex D3 logic needed for state machines

### ✅ 8. Multi-Panel Layout: **32+ Specialized Views in SPA**
**Decision:** Implement modular panel system inspired by Mission Control
**Core Panels:**
1. **Dashboard Overview** - KPIs, active agents, task progress
2. **Agent Grid** - Live agent cards with status
3. **Task Board** - Kanban-style task management
4. **Dependency Graph** - D3 force-directed visualization
5. **Token Usage** - LineChart with 24h trends
6. **Cost Tracker** - Per-agent breakdown, optimization suggestions
7. **Event Log** - Real-time event stream with filtering
8. **Agent Detail** - Individual agent drill-down with run history
9. **Task Detail** - Task metadata, dependencies, timeline
10. **Metrics Dashboard** - Aggregated performance metrics
11. **System Health** - Rate limits, errors, alerts
12. **Workflow Visualizer** - Mermaid diagram of task states

**Layout Pattern:**
- SPA with React Router
- Sidebar navigation (collapsible)
- Header with system status
- Panel content area (responsive grid)
- Modal overlays for details

---

## Finalized Tech Stack

### Frontend
- **Framework:** Next.js 14 App Router (current project version)
- **UI Library:** React 18 (upgrade to 19 optional)
- **Language:** TypeScript 5.x
- **State Management:** Zustand 5 (global state) + TanStack Query v5 (server state)
- **Styling:** Tailwind CSS + CSS variables (CODEX_DESIGN_GUIDE.md)
- **Charts:** Recharts 3.x (primary) + D3.js 7.x (custom graphs)
- **Workflow Viz:** Mermaid.js 11.x
- **Real-time:** Supabase Realtime (SSE-based)

### Backend
- **Runtime:** Node.js 20+ with Express
- **Database:** Supabase PostgreSQL
- **ORM/Query:** Supabase JS Client v2
- **Real-time:** Supabase Realtime subscriptions
- **Mock Engine:** Custom agent simulator service

### Development Tools
- **Testing:** Jest + React Testing Library + Playwright
- **Linting:** ESLint + Prettier
- **Type Checking:** TypeScript strict mode
- **Git Hooks:** Husky + lint-staged

---

## Open Questions (To Be Resolved After Research)

~~1. **Charts Library:** Recharts vs Victory vs D3.js — which fits best?~~
   - ✅ **RESOLVED:** Recharts 3.x + D3.js for custom graphs

~~2. **Real-time Strategy:** WebSocket polling frequency vs Supabase Realtime~~
   - ✅ **RESOLVED:** Supabase Realtime + smart polling (5s when active)

~~3. **Task Dependency Visualization:** Tree view vs Gantt chart vs Network graph~~
   - ✅ **RESOLVED:** D3 force-directed graph + collapsible tree

~~4. **Agent Activity Timeline:** Best library/approach for horizontal timelines~~
   - ✅ **RESOLVED:** Custom Recharts BarChart (horizontal layout)

~~5. **Metrics Aggregation:** Real-time calculation vs pre-aggregated tables~~
   - ✅ **RESOLVED:** Hybrid (pre-aggregated + real-time increments)

~~6. **Mock Agent Behavior:** How realistic should the simulation be?~~
   - ✅ **RESOLVED:** High-fidelity with variable durations, failures, blocking

---

## Next Steps

1. ✅ Review ORC.md architecture
2. 🔄 Research existing agent monitoring solutions (deep-research workflow running)
3. 🔄 Analyze arkhive project for reusable components (agent analyzing)
4. ⏳ Finalize tech choices based on research findings
5. ⏳ Begin Phase 1 implementation

---

## Notes

- **Design System:** Follow CODEX_DESIGN_GUIDE.md color palette (no purples!)
- **Authentication:** Use existing Supabase auth (demo user support)
- **Permissions:** Add RLS policies for orchestration tables
- **Mock Data:** Create comprehensive seed data for realistic demo
- **Real-time:** Leverage existing TanStack Query setup + Supabase subscriptions

