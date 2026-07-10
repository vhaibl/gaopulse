# Orchestration Dashboard Components

This directory contains UI components for the Agent Orchestration Dashboard.

## Components

### TaskList

Grid-based task list component with filtering, sorting, and search functionality.

**Usage:**

```tsx
import TaskList from '@/components/orchestration/TaskList';
import TaskListSkeleton from '@/components/orchestration/TaskListSkeleton';
import { useQuery } from '@tanstack/react-query';

function TasksPage() {
  const { data: tasks, isLoading } = useQuery({
    queryKey: ['tasks'],
    queryFn: () => fetch('/api/orchestration/tasks').then(r => r.json()),
  });

  if (isLoading) return <TaskListSkeleton count={6} />;

  return (
    <TaskList
      tasks={tasks}
      onViewDetails={(taskId) => console.log('View task:', taskId)}
      onAssign={(taskId) => console.log('Assign task:', taskId)}
      onFilterChange={(filters) => console.log('Filters:', filters)}
      onSortChange={(sortBy) => console.log('Sort by:', sortBy)}
    />
  );
}
```

**Props:**

- `tasks: OrchestrationTask[]` - Array of tasks to display
- `onViewDetails: (taskId: string) => void` - Callback when viewing task details
- `onAssign: (taskId: string) => void` - Callback when assigning task to agent
- `onFilterChange?: (filters: TaskFilters) => void` - Optional callback for filter changes
- `onSortChange?: (sortBy: SortOption) => void` - Optional callback for sort changes

**TaskFilters:**

```typescript
interface TaskFilters {
  status?: TaskStatus | 'all';
  kind?: TaskKind | 'all';
  search?: string;
  assignedAgent?: string | 'all';
}
```

**SortOption:**

- `'created'` - Sort by creation date (newest first)
- `'priority'` - Sort by priority (highest first)
- `'progress'` - Sort by progress (least complete first)
- `'title'` - Sort alphabetically (A-Z)

**Features:**

- **Grid layout** - Responsive grid similar to AgentGrid pattern
- **Status badges** - Color-coded badges for pending, ready, in_progress, blocked, completed, failed
- **Priority indicators** - Visual flags for high (7-10), medium (4-6), low (0-3) priority
- **Progress bars** - Visual progress indicator with percentage
- **Agent assignment** - Shows assigned agent avatar or "Unassigned" state
- **Quick actions** - View and Assign buttons per task
- **Filters panel** - Status, kind, agent, and search filters
- **Sorting dropdown** - Multiple sort options
- **Empty state** - User-friendly message when no tasks found
- **Loading skeleton** - TaskListSkeleton component for loading state
- **Responsive** - Mobile-optimized layout

**Task Card Elements:**

- Title (clickable, bold, 2-line truncation)
- Description (truncated to 2 lines with ellipsis)
- Status badge (colored: pending=gray, ready=blue, in_progress=yellow, blocked=red, completed=green, failed=darkred)
- Kind badge (epic/task/subtask)
- Priority indicator (🚩 high, ⚠ medium, • low)
- Progress bar (0-100%)
- Agent assignment (avatar + name or "Unassigned")
- Created timestamp (relative: "2 hours ago")
- Quick actions (View Details, Assign)

**Design System:**

Follows CODEX_DESIGN_GUIDE.md with CSS variables:
- `--bg`, `--surface`, `--surface-2`, `--border`
- `--text-primary`, `--text-secondary`, `--text-muted`
- `--signal`, `--signal-strong`, `--signal-tint`
- `--diff-add`, `--diff-add-bg`, `--diff-remove`, `--diff-remove-bg`
- `--accent-amber`, `--accent-amber-bg`
- `--radius-sm`, `--radius-md`, `--radius-full`
- `--space-1` through `--space-7`

**API Endpoint:**

- `GET /api/orchestration/tasks` - List all tasks

---

### SpawnAgentModal

Modal for spawning new agents with role selection and optional task assignment.

**Usage:**

```tsx
import SpawnAgentModal from '@/components/orchestration/SpawnAgentModal';

function MyComponent() {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <button onClick={() => setIsOpen(true)}>Spawn Agent</button>
      
      <SpawnAgentModal
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        onSuccess={() => console.log('Agent spawned!')}
      />
    </>
  );
}
```

**Props:**

- `isOpen: boolean` - Controls modal visibility
- `onClose: () => void` - Callback when modal is closed
- `onSuccess?: () => void` - Optional callback when agent is successfully spawned

**Features:**

- Role selector (Researcher, Architect, Planner, Implementor, Reviewer)
- Optional task assignment with search functionality
- Loading state during submission
- Error handling with user-friendly messages
- Automatic agent list refresh on success via React Query

**API Endpoint:**

- `POST /api/orchestration/agents`
- Body: `{ role: string, metadata?: { initial_task_id?: string } }`

---

### AgentDetailModal

Modal for viewing detailed agent information, metrics, run history, and management actions.

**Usage:**

```tsx
import AgentDetailModal from '@/components/orchestration/AgentDetailModal';

function MyComponent() {
  const [isOpen, setIsOpen] = useState(false);
  const [agentId, setAgentId] = useState<string | null>(null);

  const handleViewAgent = (id: string) => {
    setAgentId(id);
    setIsOpen(true);
  };

  return (
    <>
      <button onClick={() => handleViewAgent('agent-123')}>View Agent</button>
      
      <AgentDetailModal
        isOpen={isOpen}
        onClose={() => {
          setIsOpen(false);
          setAgentId(null);
        }}
        agentId={agentId}
        onKill={(id) => console.log('Agent killed:', id)}
      />
    </>
  );
}
```

**Props:**

- `isOpen: boolean` - Controls modal visibility
- `onClose: () => void` - Callback when modal is closed
- `agentId: string | null` - ID of the agent to display
- `onKill?: (agentId: string) => void` - Optional callback when agent is killed

**Features:**

- Agent metadata table (role, status, model, timestamps, tokens, cost)
- Performance metrics cards (tasks completed/failed, tokens, cost)
- Run history list (last 10 runs with status, duration, timestamps)
- Live stdout tail (for running agents)
- Action buttons (Kill Agent, Pause, Resume)
- Automatic data refresh via React Query
- Kill confirmation dialog

**API Endpoints:**

- `GET /api/orchestration/agents/:id` - Agent details
- `GET /api/orchestration/agents/:id/runs?limit=10` - Run history
- `DELETE /api/orchestration/agents/:id` - Kill agent

---

## Styling

Both modals use shared CSS patterns:

- **Modal backdrop:** Semi-transparent overlay with blur effect
- **Modal container:** Centered card with shadow and animations
- **Responsive design:** Full-screen on mobile, centered on desktop
- **Design system:** Uses CSS variables from project design system
  - `--surface`, `--bg`, `--border`
  - `--text-primary`, `--text-secondary`, `--text-tertiary`
  - `--signal`, `--signal-hover`

## Integration Example

See `/frontend/src/app/orchestration/page.tsx` for complete integration example with:

- Spawn agent button in header
- Modal state management
- Agent grid integration with detail modal trigger
- Success callbacks and error handling

## Backend Requirements

Ensure these API endpoints are implemented:

1. **POST /api/orchestration/agents**
   - Body: `{ role: string, metadata?: object }`
   - Returns: Created agent object

2. **GET /api/orchestration/agents/:id**
   - Returns: Agent details

3. **GET /api/orchestration/agents/:id/runs**
   - Query: `?limit=10`
   - Returns: `{ data: Run[] }`

4. **DELETE /api/orchestration/agents/:id**
   - Returns: Success message

5. **GET /api/orchestration/tasks**
   - Query: `?status=ready&search=query&limit=20`
   - Returns: `{ data: Task[], pagination: {...} }`

## Testing

Manual testing checklist:

- [ ] Spawn modal opens/closes correctly
- [ ] Role selection works
- [ ] Task search and selection works
- [ ] Agent creation succeeds and refreshes list
- [ ] Detail modal opens with correct agent
- [ ] All agent info displays correctly
- [ ] Run history loads (if available)
- [ ] Kill agent works with confirmation
- [ ] Error messages display properly
- [ ] Modals are responsive on mobile
- [ ] Backdrop click closes modals
- [ ] ESC key closes modals (browser default)

## Notes

- Both modals use TanStack Query for data fetching and caching
- Agent list automatically refreshes when agents are spawned or killed
- Run history endpoint may return empty array if not yet implemented
- Pause/Resume buttons are disabled (Coming Soon)
