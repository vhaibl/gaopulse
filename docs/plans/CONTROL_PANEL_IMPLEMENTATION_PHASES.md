# Control Panel Implementation Plan - DETAILED PHASES

**This document contains the detailed implementation phases with specific tasks and deliverables.**

Parent plan: `CONTROL_PANEL_PLAN.md`

---

## Development Phases (20 Days Total)

### Phase 1: Database & Mock Infrastructure (Days 1-3)
**Goal:** Foundation with working mock agents

#### Day 1: Database Setup
- [x] ~~Write migration SQL~~ (DONE: migrations `023`-`025` — `orchestration_jobs`, `orchestration_agents`/`tasks`/`runs`/`events`/`metrics`, `orchestration_settings`)
- [x] Apply migration (tables in active use by AgentSimulatorService, seed script, and orchestration API)
- [ ] Verify tables in Supabase Studio (http://localhost:54323) — not documented as done
- [ ] Check RLS policies are enabled — not documented as done
- [ ] Test: insert sample agent via SQL — not documented as done

#### Days 1-2: Agent Simulator Service
**File:** `backend/src/services/agentSimulator.service.ts`

**Methods to implement:**
```typescript
class AgentSimulator {
  spawnAgent(role: AgentRole): Promise<Agent>
  updateHeartbeat(agentId: string): Promise<void>
  simulateTaskExecution(agentId: string, taskId: string): Promise<void>
  killAgent(agentId: string): Promise<void>
}
```

**Features:**
- Heartbeat loop (setInterval, 10s)
- Token consumption calculation (role-based ranges)
- Cost calculation (model pricing: claude-fable-5 Flash $0.1/M, Pro $0.5/M)
- Status transitions (idle → running → completed/failed)
- Realistic task durations (5s-180s, varies by role)
- 5-10% random failure rate
- 2-3% blocking rate

**Token ranges by role:**
| Role | Min | Max | Avg Duration |
|------|-----|-----|--------------|
| Researcher | 500 | 2000 | 20-60s |
| Architect | 1000 | 3000 | 30-90s |
| Planner | 300 | 1000 | 15-45s |
| Implementor | 2000 | 5000 | 60-180s |
| Reviewer | 1000 | 3000 | 30-90s |

#### Days 2-3: Mock Task Generator
**File:** `backend/src/services/mockTaskGenerator.service.ts`

**Methods to implement:**
```typescript
class MockTaskGenerator {
  generateTaskTree(depth: number, breadth: number): Promise<Task[]>
  generateDependencies(tasks: Task[]): Task[]
  generateTaskData(): TaskData
}
```

**Task templates:**
- Research tasks: "Research X API", "Analyze Y codebase"
- Implementation tasks: "Implement X feature", "Refactor Y module"
- Review tasks: "Review X implementation", "Code review for Y"
- Planning tasks: "Plan Z epic", "Break down A into subtasks"

#### Day 3: Seed Data & API Endpoints
**Seed script:** `backend/src/scripts/seed-orchestration.ts`

**Seed data:**
- 5 mock agents (Researcher, Architect, Planner, Implementor, Reviewer)
- 20 sample tasks (mix of epics, tasks, subtasks)
- 10 dependencies between tasks
- 50 historical events
- 100 metric data points (24h history)

**API endpoints:** `backend/src/api/routes/orchestrationRoutes.ts`

```typescript
// Agents
GET    /api/orchestration/agents           // List all agents
GET    /api/orchestration/agents/:id       // Agent detail
POST   /api/orchestration/agents           // Spawn agent
DELETE /api/orchestration/agents/:id       // Kill agent
PATCH  /api/orchestration/agents/:id/heartbeat  // Update heartbeat

// Tasks
GET    /api/orchestration/tasks            // List tasks (with filters)
GET    /api/orchestration/tasks/:id        // Task detail
POST   /api/orchestration/tasks            // Create task
PATCH  /api/orchestration/tasks/:id        // Update task
DELETE /api/orchestration/tasks/:id        // Delete task

// Metrics
GET    /api/orchestration/metrics          // Aggregated metrics
GET    /api/orchestration/metrics/aggregate?period=7d  // Time-series data

// Events
GET    /api/orchestration/events           // Event log (with pagination)
GET    /api/orchestration/events/stream    // SSE endpoint for live events

// Runs
GET    /api/orchestration/runs/:id         // Run detail
GET    /api/orchestration/agents/:id/runs  // Agent run history
```

**Testing:**
- [ ] Unit tests for AgentSimulator
- [ ] Unit tests for MockTaskGenerator
- [ ] Integration tests for all endpoints
- [ ] Manual test: spawn agent → verify heartbeat → kill agent

**Audit notes:**
- [x] AgentSimulatorService, MockTaskGeneratorService, WorkRegistryService, OrchestrationReconcilerService, seed script, and the planned API endpoints are implemented (with additional system/status, metrics/summary, task subtasks/dependencies, settings CRUD, and execute dispatch endpoints).
- [x] Route duplication RESOLVED (2026-07-14): `agentRoutes.ts` + `agentMonitor.service.ts` deleted; `orchestrationRoutes.ts` is the single canonical source of truth.

**Phase 1 Exit Criteria:**
- [x] All 5 tables populated with seed data
- [x] At least 1 mock agent running with heartbeat
- [x] All API endpoints returning 200 OK
- [ ] Tests passing (npm test)

---

### Phase 2: Agent Monitor Dashboard (Days 4-6)
**Goal:** Real-time agent monitoring with live updates

#### Day 4: Page Structure & Agent Card
**Files:**
- `frontend/src/app/orchestration/layout.tsx` - Layout with sidebar
- `frontend/src/app/orchestration/page.tsx` - Dashboard overview
- `frontend/src/components/orchestration/AgentCard.tsx` - Agent card component

**AgentCard props:**
```typescript
interface AgentCardProps {
  agent: {
    id: string;
    role: AgentRole;
    status: AgentStatus;
    current_task_id?: string;
    tokens_consumed: number;
    cost_usd: number;
    started_at: string;
    last_heartbeat: string;
    output_preview: string;
  };
  onKill: (id: string) => void;
  onViewDetails: (id: string) => void;
}
```

**Features:**
- Status badge (color-coded: idle=blue, running=yellow, completed=green, failed=red, offline=gray)
- Live elapsed time (JavaScript setInterval, update every second)
- Token count and cost display
- Current task name (clickable link)
- Action buttons: View Details, Kill Agent
- Heartbeat indicator (dot: green if last_heartbeat < 30s ago, gray otherwise)

#### Day 5: Agent Grid & Real-time Updates
**Files:**
- `frontend/src/components/orchestration/AgentGrid.tsx` - Grid layout
- `frontend/src/hooks/useAgentSubscription.ts` - Supabase Realtime hook

**AgentGrid features:**
- CSS Grid layout (2-4 columns, responsive)
- Filter controls: by status
- [ ] Filter controls: by role
- Sort controls: by activity, by cost, by tokens
- Empty state (when no agents)
- Loading skeleton

**Supabase Realtime subscription:**
```typescript
const { data: agents } = useQuery({
  queryKey: ['orchestration', 'agents'],
  queryFn: fetchAgents,
});

useEffect(() => {
  const channel = supabase
    .channel('agents')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'orchestration_agents' },
      (payload) => {
        queryClient.invalidateQueries(['orchestration', 'agents']);
      }
    )
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
}, []);
```

#### Day 6: Spawn Agent & Agent Detail
**Files:**
- `frontend/src/components/orchestration/SpawnAgentModal.tsx` - Spawn modal
- `frontend/src/components/orchestration/AgentDetailModal.tsx` - Detail modal

**SpawnAgentModal:**
- Select role (dropdown: Researcher, Architect, Planner, Implementor, Reviewer)
- Optional: assign to existing task (task selector)
- Submit → POST /api/orchestration/agents
- Show loading state
- Handle errors

**AgentDetailModal:**
- Agent metadata table (role, status, started_at, etc.)
- Metrics cards: tokens, cost, tasks completed, tasks failed
- Run history list (past 10 runs, clickable)
- Live stdout tail (if currently running)
- Action buttons: Kill
- [ ] Pause, Resume (disabled as "Coming Soon")

**Testing:**
- [ ] Component tests with React Testing Library
- [ ] Playwright E2E: spawn agent → verify card appears in grid
- [ ] Playwright E2E: verify real-time updates (change agent status in DB → UI updates)
- [ ] Playwright E2E: agent goes offline after 30s without heartbeat
- [ ] Test: filter agents by status
- [ ] Test: sort agents by cost

**Phase 2 Exit Criteria:**
- [x] Agent grid renders with seed data
- [x] Real-time updates work (change DB → UI updates instantly)
- [x] Spawn agent modal creates new agent
- [x] Agent detail modal shows full info
- [x] AgentTable provides a table view
- [ ] Role filtering is implemented
- [ ] Pause and resume actions work
- [ ] All tests passing

---

### Phase 3: Task Management View (Days 7-9)
**Goal:** Hierarchical task view with dependency visualization

#### Day 7: Task Tree View
**File:** `frontend/src/components/orchestration/TaskTreeView.tsx`

**Features:**
- Collapsible tree structure (parent → children)
- Expand/collapse icons (chevron-right/down)
- Depth indentation (padding-left: depth * 20px)
- Status badge per task
- Assigned agent badge (with link to agent detail)
- Dependencies count badge
- Progress bar (% complete)

**Data structure:**
```typescript
interface TaskNode {
  task: Task;
  children: TaskNode[];
  depth: number;
  isExpanded: boolean;
}
```

**Recursive rendering:**
```typescript
function TaskTreeNode({ node, onToggle }: TaskTreeNodeProps) {
  return (
    <>
      <div style={{ paddingLeft: node.depth * 20 }}>
        {node.children.length > 0 && (
          <button onClick={() => onToggle(node.task.id)}>
            {node.isExpanded ? <ChevronDown /> : <ChevronRight />}
          </button>
        )}
        <TaskRow task={node.task} />
      </div>
      {node.isExpanded && node.children.map(child => (
        <TaskTreeNode key={child.task.id} node={child} onToggle={onToggle} />
      ))}
    </>
  );
}
```

#### Day 8: Dependency Graph (D3.js)
**File:** `frontend/src/components/orchestration/DependencyGraph.tsx`

**Implementation:**
- Use D3 force simulation (`d3-force`)
- Nodes = tasks (colored by status)
- Edges = dependencies (SVG arrows)
- Node size = progress (larger = more complete)
- Interactive: drag nodes, zoom, pan

**Code structure:**
```typescript
import * as d3 from 'd3';

function DependencyGraph({ tasks }: { tasks: Task[] }) {
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const nodes = tasks.map(t => ({ id: t.id, ...t }));
    const links = tasks.flatMap(t =>
      (t.dependencies || []).map(depId => ({ source: depId, target: t.id }))
    );

    const simulation = d3.forceSimulation(nodes)
      .force('link', d3.forceLink(links).id((d: any) => d.id))
      .force('charge', d3.forceManyBody().strength(-200))
      .force('center', d3.forceCenter(width / 2, height / 2));

    // ... rendering logic
  }, [tasks]);

  return <svg ref={svgRef} width={800} height={600} />;
}
```

**Features:**
- Tooltip on hover (task title, status, assigned agent)
- Click node → open task detail modal
- Active tasks glow (CSS filter: drop-shadow)
- Color legend

#### Day 9: Create Task & Task Detail
**Files:**
- `frontend/src/components/orchestration/CreateTaskModal.tsx`
- `frontend/src/components/orchestration/TaskDetailPanel.tsx`

**CreateTaskModal:**
- Form fields: title, description, kind (task/epic), priority (0-10)
- Dependency multi-select (search existing tasks)
- Parent task selector (for subtasks)
- Validation (title required, priority 0-10)
- Submit → POST /api/orchestration/tasks

**TaskDetailPanel:**
- Metadata table (title, status, priority, created_at, etc.)
- Assigned agent card (with link)
- Dependencies list (with links to dependency tasks)
- Timeline: created → started → completed
- Progress bar (0-100%)
- Action buttons: Edit, Delete, Reassign
- [ ] Drag-and-drop task reassignment between agents

**Testing:**
- [ ] Component tests for tree view
- [ ] D3 graph snapshot test
- [ ] Playwright E2E: create task → verify appears in tree
- [ ] Playwright E2E: verify dependency edges in graph
- [ ] Playwright E2E: expand/collapse tree nodes
- [ ] Test: filter tasks by status
- [ ] Test: search tasks by title

**Phase 3 Exit Criteria:**
- [x] Task tree renders with expand/collapse
- [x] D3 dependency graph renders correctly
- [x] Create task modal works
- [x] Task detail modal shows full info (implemented as a modal rather than the planned side panel)
- [x] List/tree/graph view switching and TaskList, TaskListSkeleton, and SubtasksTree are implemented
- [ ] Drag-and-drop task reassignment between agents
- [ ] All tests passing

---

### Phase 4: Metrics & Charts (Days 10-13)
**Goal:** Comprehensive metrics dashboard with visualizations

#### Day 10: Install Dependencies & Metrics Dashboard Layout
```bash
cd frontend
npm install recharts d3-force d3-hierarchy mermaid
```

**File:** `frontend/src/app/orchestration/metrics/page.tsx`

**Layout:**
```tsx
<div className="metrics-dashboard">
  <div className="kpi-grid">
    <KPICard title="Total Agents" value={5} />
    <KPICard title="Active Tasks" value={12} />
    <KPICard title="Total Cost" value="$1.23" />
    <KPICard title="Tokens Consumed" value="45.6K" />
  </div>
  <div className="charts-grid">
    <BurndownChart />
    <TokenUsageChart />
    <CostDistributionChart />
    <TaskVelocityChart />
    <AgentUtilizationChart />
    <AgentActivityTimeline />
  </div>
</div>
```

#### Day 11: Burndown & Token Usage Charts
**Files:**
- `frontend/src/components/orchestration/charts/BurndownChart.tsx`
- `frontend/src/components/orchestration/charts/TokenUsageChart.tsx`

**BurndownChart:**
```typescript
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend } from 'recharts';

// Data: { date: string, ideal: number, actual: number }[]
<LineChart data={burndownData}>
  <XAxis dataKey="date" />
  <YAxis />
  <CartesianGrid strokeDasharray="3 3" />
  <Tooltip />
  <Legend />
  <Line type="monotone" dataKey="ideal" stroke="#888" strokeDasharray="5 5" />
  <Line type="monotone" dataKey="actual" stroke="var(--signal)" />
</LineChart>
```

**TokenUsageChart:**
```typescript
// Data: { timestamp: string, researcher: number, architect: number, ... }[]
<LineChart data={tokenData}>
  <XAxis dataKey="timestamp" />
  <YAxis />
  <Tooltip />
  <Legend />
  {AGENT_ROLES.map(role => (
    <Line key={role} type="monotone" dataKey={role} stroke={roleColors[role]} />
  ))}
</LineChart>
```

#### Day 12: Cost & Velocity Charts
**Files:**
- `frontend/src/components/orchestration/charts/CostDistributionChart.tsx`
- `frontend/src/components/orchestration/charts/TaskVelocityChart.tsx`

**CostDistributionChart:**
```typescript
import { PieChart, Pie, Cell, Tooltip, Legend } from 'recharts';

// Data: { role: string, cost: number }[]
<PieChart>
  <Pie data={costData} dataKey="cost" nameKey="role" label>
    {costData.map((entry, index) => (
      <Cell key={`cell-${index}`} fill={roleColors[entry.role]} />
    ))}
  </Pie>
  <Tooltip />
  <Legend />
</PieChart>
```

**TaskVelocityChart:**
```typescript
import { AreaChart, Area, XAxis, YAxis, Tooltip } from 'recharts';

// Data: { date: string, researcher: number, implementor: number, ... }[]
<AreaChart data={velocityData}>
  <XAxis dataKey="date" />
  <YAxis />
  <Tooltip />
  {AGENT_ROLES.map(role => (
    <Area
      key={role}
      type="monotone"
      dataKey={role}
      stackId="1"
      fill={roleColors[role]}
      stroke={roleColors[role]}
    />
  ))}
</AreaChart>
```

#### Day 13: Utilization & Timeline Charts
**Files:**
- `frontend/src/components/orchestration/charts/AgentUtilizationChart.tsx`
- `frontend/src/components/orchestration/charts/AgentActivityTimeline.tsx`

**AgentUtilizationChart:**
```typescript
import { BarChart, Bar, XAxis, YAxis, Tooltip } from 'recharts';

// Data: { agentId: string, hoursActive: number, status: string }[]
<BarChart layout="horizontal" data={utilizationData}>
  <XAxis type="number" />
  <YAxis type="category" dataKey="agentId" />
  <Tooltip />
  <Bar dataKey="hoursActive" fill={(entry) => statusColors[entry.status]} />
</BarChart>
```

**AgentActivityTimeline:**
```typescript
// Horizontal bars showing when agents were active
// Data: { agentId: string, role: string, periods: [{ start: Date, end: Date }] }[]
<BarChart layout="horizontal" data={timelineData}>
  <XAxis type="number" domain={[startTime, endTime]} tickFormatter={formatTime} />
  <YAxis type="category" dataKey="agentId" />
  <Bar dataKey="duration" fill={(entry) => roleColors[entry.role]} />
</BarChart>
```

**Metrics API Endpoint:**
```typescript
// backend/src/api/controllers/orchestrationController.ts
async getAggregatedMetrics(req, res) {
  const { period = '7d' } = req.query;
  
  // Calculate: tasks_completed, tokens_consumed, cost_usd, avg_duration
  // Group by: day, agent_role, status
  
  res.json({ burndown, tokenUsage, costDistribution, velocity, utilization });
}
```

**Testing:**
- [ ] Component tests for each chart
- [ ] Snapshot tests for chart rendering
- [ ] Playwright E2E: verify charts render with seed data
- [ ] Test: chart updates when new data arrives
- [ ] Test: chart export (PNG/SVG)

**Phase 4 Exit Criteria:**
- [x] All 6 charts render correctly
- [x] Charts use Recharts library
- [x] Metrics API returns correct data
- [x] Charts update with live data
- [x] ChartContainer, dedicated cost dashboard, useMetrics, and the 24h/7d/30d selector are implemented
- [ ] Chart export (PNG/SVG)
- [ ] All tests passing

---

### Phase 5: System Health & Events (Days 14-16)
**Goal:** Event log, system health monitoring, alerts

#### Day 14: Event Log Component
**File:** `frontend/src/components/orchestration/EventLog.tsx`

**Features:**
- Table with columns: timestamp, event_type, category, message, actor
- Real-time updates (Supabase subscription)
- Color coding by category:
  - `good` (green) — task_completed, agent_succeeded
  - `bad` (red) — task_failed, agent_crashed
  - `warn` (yellow) — agent_idle, task_blocked
  - `info` (blue) — agent_spawned, task_created
  - `attention` (purple) — permission_requested
- Expandable rows (click to see metadata)
- Filter by: category, severity, agent, task
- Search by message (full-text)
- Pagination (50 per page)

**Supabase subscription:**
```typescript
useEffect(() => {
  const channel = supabase
    .channel('events')
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'orchestration_events' },
      (payload) => {
        queryClient.invalidateQueries(['orchestration', 'events']);
      }
    )
    .subscribe();

  return () => supabase.removeChannel(channel);
}, []);
```

#### Day 15: System Health & Alerts
**Files:**
- `frontend/src/components/orchestration/SystemHealthPanel.tsx`
- `frontend/src/components/orchestration/AlertBanner.tsx`

**SystemHealthPanel:**
- Overall status indicator (healthy/degraded/critical)
  - Healthy: all agents responding, no errors in last 5 min
  - Degraded: 1+ agents offline, or error rate > 5%
  - Critical: majority agents offline, or error rate > 20%
- Metrics cards:
  - Active agents (count)
  - Pending tasks (count)
  - Error rate (last hour)
  - Average response time
- Rate limit status (mock: GitHub/GitCode limits)
  - Requests remaining
  - Reset time
  - Usage percentage (progress bar)

**AlertBanner:**
- Sticky banner at top of page
- Shows critical alerts (agent offline >5min, task failed 3x, high error rate)
- Red background for critical, yellow for warnings
- Dismiss button (X icon)
- Auto-dismiss after 10s

#### Day 16: Workflow Visualizer & Event Streaming
**Files:**
- `frontend/src/components/orchestration/WorkflowVisualizerPanel.tsx`
- `frontend/src/hooks/useEventStream.ts` (SSE)

**WorkflowVisualizerPanel:**
```typescript
import mermaid from 'mermaid';

const workflowDiagram = `
graph TD
  A[Pending] --> B{Dependencies Met?}
  B -->|Yes| C[Ready]
  B -->|No| A
  C --> D[Assigned]
  D --> E[Running]
  E --> F{Review Pass?}
  F -->|Yes| G[Completed]
  F -->|No| H[Changes Requested]
  H --> E
  E --> I{Failed?}
  I -->|Yes| J[Failed]
`;

useEffect(() => {
  mermaid.render('workflow-chart', workflowDiagram).then(({ svg }) => {
    setDiagramSvg(svg);
  });
}, []);

return <div dangerouslySetInnerHTML={{ __html: diagramSvg }} />;
```

**Event Streaming (SSE):**
```typescript
// backend/src/api/routes/orchestrationRoutes.ts
router.get('/events/stream', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');

  const sendEvent = (event: OrchestrationEvent) => {
    res.write(`data: ${JSON.stringify(event)}\n\n`);
  };

  // Subscribe to new events
  const interval = setInterval(async () => {
    const newEvents = await fetchNewEvents();
    newEvents.forEach(sendEvent);
  }, 2000);

  req.on('close', () => {
    clearInterval(interval);
  });
});

// frontend/src/hooks/useEventStream.ts
function useEventStream() {
  useEffect(() => {
    const eventSource = new EventSource('/api/orchestration/events/stream');

    eventSource.onmessage = (event) => {
      const data = JSON.parse(event.data);
      queryClient.invalidateQueries(['orchestration', 'events']);
    };

    return () => eventSource.close();
  }, []);
}
```

**Testing:**
- [ ] Component tests for event log
- [ ] Playwright E2E: verify events appear in real-time
- [ ] Test: event filtering by category
- [ ] Test: event search
- [ ] Test: alert banner appears on critical event
- [ ] Test: Mermaid diagram renders
- [ ] Test: SSE connection handles reconnect

**Phase 5 Exit Criteria:**
- [x] Event log is implemented with polling-based updates
- [x] System health panel with status indicator
- [x] Alert banner for critical events
- [x] Workflow visualizer with Mermaid
- [ ] True SSE event streaming with reconnect handling
- [ ] Expandable event rows that show metadata
- [ ] Full-text event search
- [ ] Pagination controls in the events UI
- [ ] All tests passing

**Audit notes:**
- [x] EventLog (virtualized with `react-window`), EventFilter (category + agent), SystemHealthPanel, AlertBanner, WorkflowVisualizerPanel, events/settings pages, and the `useEvents`, `useSystemStatus`, `useCriticalEvents`, and `useSettings` hooks are implemented.
- [ ] `events/stream` polls every 2 seconds rather than using true SSE; no dedicated `useEventStream.ts` hook or SSE reconnect logic exists.
- [ ] The events API accepts `page`/`limit`, but the events page has no page-navigation controls.

---

### Phase 6: Polish & Testing (Days 17-20)
**Goal:** Production-ready quality, comprehensive testing

#### Day 17: Animations & Responsive Design
- [x] Framer Motion is used for modal `AnimatePresence` transitions
- [ ] Add page transitions (`AnimatePresence` wrapper)
- [ ] Add status change transitions (color fade, scale)
- [x] Add loading skeletons (`AgentGridSkeleton`, `TaskListSkeleton`, chart skeletons)
- [ ] Test responsive design:
  - Mobile: single-column, collapsible sidebar
  - Tablet: 2-column grid
  - Desktop: 3-4 column grid
- [ ] Test on Chrome DevTools device emulator

#### Day 18: Performance & Dark Mode
- [ ] Add React.memo to expensive components (AgentCard, TaskTreeNode)
- [ ] Add useMemo for derived data (filtered tasks, aggregated metrics)
- [x] Virtualize long lists (`react-window` for event log)
- [x] Code splitting (dynamic imports for modals, DependencyGraph, and charts)
- [ ] Add dark mode toggle button in header
- [ ] Apply dark mode to Recharts (theme prop)
- [ ] Test dark mode in all panels

#### Day 19: Comprehensive Testing
- [ ] Write unit tests (target: 80%+ coverage)
- [ ] Write integration tests for all API endpoints
- [ ] Write E2E tests:
  - Spawn agent → assign task → complete task
  - Create task → add dependency → verify graph
  - Filter agents by status
  - Search events
  - View metrics charts
- [ ] Run Playwright on multiple browsers (Chromium, Firefox, WebKit)
- [ ] Fix all linter warnings (`npm run lint --workspace frontend`)
- [ ] Fix TypeScript strict mode errors

#### Day 20: Documentation & Demo
- [ ] Write README for orchestration module (`docs/ORCHESTRATION.md`)
- [ ] Document API endpoints (OpenAPI spec)
- [ ] Write user guide with screenshots
- [ ] Write developer guide (how to add new agent role, new chart)
- [ ] Record demo video (5-10 minutes):
  - Overview of Control Panel
  - Spawn agent demo
  - Task management demo
  - Metrics dashboard tour
  - Real-time updates demo
- [ ] Upload video to docs folder

**Final Testing:**
- [ ] Full E2E test suite (10+ scenarios)
- [ ] Performance testing (Lighthouse: 90+ score)
- [ ] Accessibility testing (WCAG 2.1 AA)
  - Keyboard navigation
  - Screen reader compatibility
  - Color contrast
- [ ] Cross-browser testing (Chrome, Firefox, Safari, Edge)
- [ ] Load testing (100 concurrent agents, 1000 tasks)
  - Use artillery or k6 for load testing
  - Target: <500ms p95 response time

**Phase 6 Exit Criteria:**
- [x] Loading skeletons are implemented
- [x] Code-splitting/dynamic imports are implemented
- [x] Event log virtualization is implemented
- [ ] Page-level animations and responsive design verified
- [ ] Dark mode working
- [ ] 80%+ test coverage
- [ ] All E2E tests passing
- [ ] Lighthouse score 90+
- [ ] Complete documentation
- [ ] Demo video recorded

---

## Timeline Summary

| Phase | Duration | Key Deliverables |
|-------|----------|------------------|
| 1. Database & Mock Infrastructure | 3 days | Working backend, mock agents, API |
| 2. Agent Monitor Dashboard | 3 days | Live agent grid, real-time updates |
| 3. Task Management View | 3 days | Task tree, D3 dependency graph |
| 4. Metrics & Charts | 4 days | 6 charts with Recharts |
| 5. System Health & Events | 3 days | Event log, health monitoring, SSE |
| 6. Polish & Testing | 4 days | Animations, testing, docs, demo |
| **Total** | **20 days** | **Full Control Panel** |

---

## Next Steps (Start Phase 1)

### Immediate Actions:
1. Apply database migration: `supabase db reset`
2. Start implementing `AgentSimulatorService`
3. Start implementing `MockTaskGenerator`
4. Create seed script and run it
5. Implement API endpoints

### Commands to Run:
```bash
# Apply migration
cd /home/b200701036/gaopulse
supabase db reset

# Verify in Supabase Studio
# Open: http://localhost:54323

# Create service files
mkdir -p backend/src/services
touch backend/src/services/agentSimulator.service.ts
touch backend/src/services/mockTaskGenerator.service.ts

# Create routes
mkdir -p backend/src/api/routes
touch backend/src/api/routes/orchestrationRoutes.ts

# Create seed script
mkdir -p backend/src/scripts
touch backend/src/scripts/seed-orchestration.ts
```

---

**Ready to start Phase 1!**
