# Task Hooks Documentation

React Query hooks for orchestration task operations in the GaoPulse frontend.

## Installation

Hooks are exported from `@/hooks`:

```typescript
import {
  useTasks,
  useTask,
  useTaskDependencies,
  useTaskSubtasks,
  useCreateTask,
  useUpdateTask,
  useDeleteTask,
  useAssignTask,
  type TasksFilters,
} from '@/hooks';
```

## Query Hooks

### `useTasks(filters?: TasksFilters)`

Fetches a list of tasks with optional filtering and pagination.

**Parameters:**
- `filters` (optional): Object with the following properties:
  - `status?: TaskStatus` - Filter by task status (`'pending'`, `'ready'`, `'in_progress'`, etc.)
  - `kind?: TaskKind` - Filter by task kind (`'epic'`, `'task'`, `'subtask'`)
  - `assigned_agent_id?: string` - Filter by assigned agent UUID
  - `search?: string` - Search query string
  - `page?: number` - Page number (default: 1)
  - `limit?: number` - Items per page (default: 50)

**Returns:** `UseQueryResult<TasksListResponse, Error>`
- `data.data`: Array of `OrchestrationTask` objects
- `data.pagination`: Pagination metadata (`page`, `limit`, `total`, `totalPages`)
- `isLoading`: Boolean indicating loading state
- `error`: Error object if query failed

**Features:**
- Auto-refetches on window focus
- Polls every 5 seconds for live updates
- Uses `['orchestration', 'tasks', filters]` as query key

**Example:**
```typescript
function TasksList() {
  const { data, isLoading, error } = useTasks({
    status: 'pending',
    page: 1,
    limit: 20,
  });

  if (isLoading) return <div>Loading...</div>;
  if (error) return <div>Error: {error.message}</div>;

  return (
    <ul>
      {data?.data.map((task) => (
        <li key={task.id}>{task.title}</li>
      ))}
    </ul>
  );
}
```

---

### `useTask(taskId: string | null | undefined)`

Fetches a single task by ID. Re-uses the existing `useTask` hook from `useTask.ts`.

**Parameters:**
- `taskId`: Task UUID (query is disabled if null/undefined)

**Returns:** `UseQueryResult<OrchestrationTask, Error>`

**Features:**
- Auto-refetches every 3 seconds
- Uses `['orchestration-task', taskId]` as query key
- Query is disabled if `taskId` is null/undefined

**Example:**
```typescript
function TaskDetail({ id }: { id: string }) {
  const { data: task, isLoading } = useTask(id);

  if (isLoading) return <div>Loading...</div>;
  if (!task) return <div>Task not found</div>;

  return (
    <div>
      <h1>{task.title}</h1>
      <p>Status: {task.status}</p>
      <p>{task.description}</p>
    </div>
  );
}
```

---

### `useTaskDependencies(taskId: string | null | undefined)`

Fetches tasks that the specified task depends on.

**Parameters:**
- `taskId`: Task UUID (query is disabled if null/undefined)

**Returns:** `UseQueryResult<OrchestrationTask[], Error>`

**Features:**
- Auto-refetches on window focus
- Uses `['orchestration', 'task', taskId, 'dependencies']` as query key
- Query is disabled if `taskId` is null/undefined

**Example:**
```typescript
function TaskDependencies({ taskId }: { taskId: string }) {
  const { data: dependencies = [], isLoading } = useTaskDependencies(taskId);

  if (isLoading) return <div>Loading dependencies...</div>;

  return (
    <div>
      <h3>Depends on ({dependencies.length})</h3>
      {dependencies.map((dep) => (
        <div key={dep.id}>{dep.title}</div>
      ))}
    </div>
  );
}
```

---

### `useTaskSubtasks(taskId: string | null | undefined)`

Fetches child tasks (subtasks) of the specified task.

**Parameters:**
- `taskId`: Task UUID (query is disabled if null/undefined)

**Returns:** `UseQueryResult<OrchestrationTask[], Error>`

**Features:**
- Auto-refetches on window focus
- Uses `['orchestration', 'task', taskId, 'subtasks']` as query key
- Query is disabled if `taskId` is null/undefined

**Example:**
```typescript
function TaskSubtasks({ taskId }: { taskId: string }) {
  const { data: subtasks = [], isLoading } = useTaskSubtasks(taskId);

  if (isLoading) return <div>Loading subtasks...</div>;

  return (
    <div>
      <h3>Subtasks ({subtasks.length})</h3>
      {subtasks.map((sub) => (
        <div key={sub.id}>
          {sub.title} - {sub.status}
        </div>
      ))}
    </div>
  );
}
```

---

## Mutation Hooks

### `useCreateTask()`

Creates a new task.

**Returns:** `UseMutationResult<OrchestrationTask, Error, CreateTaskRequest>`

**Mutation function accepts:** `CreateTaskRequest`
- `title: string` - Task title (required)
- `description?: string` - Detailed description
- `kind?: TaskKind` - Task type (`'epic'`, `'task'`, `'subtask'`)
- `priority?: number` - Priority level (higher = more urgent)
- `parent_task_id?: string` - Parent task UUID for subtasks
- `dependencies?: string[]` - Array of task UUIDs this task depends on
- `estimated_duration_minutes?: number` - Estimated completion time
- `deadline?: string` - ISO 8601 deadline timestamp
- `metadata?: Record<string, any>` - Additional metadata

**Side effects:**
- Invalidates `['orchestration', 'tasks']` on success

**Example:**
```typescript
function CreateTaskForm() {
  const createTask = useCreateTask();

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);

    try {
      await createTask.mutateAsync({
        title: formData.get('title') as string,
        description: formData.get('description') as string,
        kind: 'task',
        priority: 1,
      });
      alert('Task created!');
    } catch (error) {
      console.error('Failed to create task:', error);
    }
  };

  return (
    <form onSubmit={handleSubmit}>
      <input name="title" placeholder="Task title" required />
      <textarea name="description" placeholder="Description" />
      <button type="submit" disabled={createTask.isPending}>
        {createTask.isPending ? 'Creating...' : 'Create Task'}
      </button>
    </form>
  );
}
```

---

### `useUpdateTask()`

Updates an existing task.

**Returns:** `UseMutationResult<OrchestrationTask, Error, { id: string; data: UpdateTaskRequest }>`

**Mutation function accepts:** `{ id: string; data: UpdateTaskRequest }`
- `id`: Task UUID
- `data`: Object with fields to update:
  - `title?: string` - New title
  - `description?: string` - New description
  - `status?: TaskStatus` - New status
  - `priority?: number` - New priority
  - `progress_percent?: number` - Progress (0-100)
  - `assigned_agent_id?: string | null` - Assigned agent UUID
  - `deliverable_path?: string` - Path to deliverables
  - `metadata?: Record<string, any>` - Additional metadata

**Side effects:**
- Invalidates `['orchestration', 'tasks']` on success
- Invalidates `['orchestration-task', taskId]` on success
- Invalidates `['orchestration', 'agents']` if agent assignment changed

**Example:**
```typescript
function TaskStatusToggle({ task }: { task: OrchestrationTask }) {
  const updateTask = useUpdateTask();

  const toggleStatus = () => {
    const newStatus = task.status === 'pending' ? 'in_progress' : 'completed';
    updateTask.mutate({
      id: task.id,
      data: { status: newStatus },
    });
  };

  return (
    <button onClick={toggleStatus} disabled={updateTask.isPending}>
      {task.status === 'pending' && 'Start Task'}
      {task.status === 'in_progress' && 'Complete Task'}
      {task.status === 'completed' && 'Task Complete'}
    </button>
  );
}
```

---

### `useDeleteTask()`

Deletes a task.

**Returns:** `UseMutationResult<void, Error, string>`

**Mutation function accepts:** `string` - Task UUID

**Side effects:**
- Invalidates `['orchestration', 'tasks']` on success

**Example:**
```typescript
function DeleteTaskButton({ taskId }: { taskId: string }) {
  const deleteTask = useDeleteTask();

  const handleDelete = () => {
    if (window.confirm('Are you sure you want to delete this task?')) {
      deleteTask.mutate(taskId, {
        onSuccess: () => {
          alert('Task deleted successfully');
        },
        onError: (error) => {
          alert(`Failed to delete: ${error.message}`);
        },
      });
    }
  };

  return (
    <button
      onClick={handleDelete}
      disabled={deleteTask.isPending}
      style={{ color: 'red' }}
    >
      {deleteTask.isPending ? 'Deleting...' : 'Delete Task'}
    </button>
  );
}
```

---

### `useAssignTask()`

Assigns an agent to a task. Convenience wrapper around `useUpdateTask()`.

**Returns:** `UseMutationResult<OrchestrationTask, Error, { taskId: string; agentId: string | null }>`

**Mutation function accepts:** `{ taskId: string; agentId: string | null }`
- `taskId`: Task UUID
- `agentId`: Agent UUID to assign (or `null` to unassign)

**Side effects:**
- Invalidates `['orchestration', 'tasks']` on success
- Invalidates `['orchestration-task', taskId]` on success
- Invalidates `['orchestration', 'agents']` on success

**Example:**
```typescript
function AssignAgentDropdown({
  taskId,
  agents,
}: {
  taskId: string;
  agents: OrchestrationAgent[];
}) {
  const assignTask = useAssignTask();

  const handleAssign = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const agentId = e.target.value || null;
    assignTask.mutate({ taskId, agentId });
  };

  return (
    <select onChange={handleAssign} disabled={assignTask.isPending}>
      <option value="">Unassigned</option>
      {agents.map((agent) => (
        <option key={agent.id} value={agent.id}>
          {agent.role}
        </option>
      ))}
    </select>
  );
}
```

---

## Types

### `TasksFilters`

```typescript
interface TasksFilters {
  status?: TaskStatus;
  kind?: TaskKind;
  assigned_agent_id?: string;
  search?: string;
  page?: number;
  limit?: number;
}
```

### `TaskStatus`

```typescript
type TaskStatus =
  | 'pending'     // Waiting for dependencies
  | 'ready'       // Ready to be claimed
  | 'in_progress' // Being worked on
  | 'in_review'   // Awaiting review
  | 'blocked'     // Blocked by dependency
  | 'approved'    // Reviewed and approved
  | 'completed'   // Fully completed
  | 'failed'      // Execution failed
  | 'cancelled';  // Cancelled
```

### `TaskKind`

```typescript
type TaskKind =
  | 'epic'    // High-level milestone
  | 'task'    // Standard work unit
  | 'subtask'; // Sub-unit of a task
```

---

## Implementation Notes

### Query Keys

All hooks use consistent query key patterns:

- Tasks list: `['orchestration', 'tasks', filters]`
- Single task: `['orchestration-task', taskId]`
- Dependencies: `['orchestration', 'task', taskId, 'dependencies']`
- Subtasks: `['orchestration', 'task', taskId, 'subtasks']`

This ensures proper cache invalidation and prevents conflicts.

### Auto-refetching

- `useTasks()`: Refetches every 5 seconds + on window focus
- `useTask()`: Refetches every 3 seconds + on window focus
- `useTaskDependencies()`: Refetches on window focus
- `useTaskSubtasks()`: Refetches on window focus

### API Client

All hooks use the centralized `orchestrationApi` client from `@/lib/orchestration-api.ts`, which handles:
- Authentication (JWT token from localStorage)
- Error handling and parsing
- Type-safe request/response handling

### Pending Endpoints

The following endpoints are not yet implemented in the backend but are stubbed in the hooks:

- `GET /api/orchestration/tasks/:id/dependencies` (used by `useTaskDependencies`)
- `GET /api/orchestration/tasks/:id/subtasks` (used by `useTaskSubtasks`)

These hooks currently fetch directly but will use `orchestrationApi` once the endpoints are added.

---

## Complete Example

```typescript
import {
  useTasks,
  useTask,
  useTaskSubtasks,
  useCreateTask,
  useUpdateTask,
  useAssignTask,
  useDeleteTask,
} from '@/hooks';
import { useState } from 'react';

function TaskManagementPage() {
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);

  // Fetch all tasks
  const { data: tasksData, isLoading: loadingTasks } = useTasks({
    status: 'pending',
    page: 1,
    limit: 20,
  });

  // Fetch selected task details
  const { data: selectedTask } = useTask(selectedTaskId);
  const { data: subtasks } = useTaskSubtasks(selectedTaskId);

  // Mutations
  const createTask = useCreateTask();
  const updateTask = useUpdateTask();
  const assignTask = useAssignTask();
  const deleteTask = useDeleteTask();

  const handleCreateTask = () => {
    createTask.mutate({
      title: 'New Task',
      description: 'Task description here',
      kind: 'task',
      priority: 1,
    });
  };

  const handleCompleteTask = (taskId: string) => {
    updateTask.mutate({
      id: taskId,
      data: { status: 'completed', progress_percent: 100 },
    });
  };

  const handleAssignAgent = (taskId: string, agentId: string) => {
    assignTask.mutate({ taskId, agentId });
  };

  const handleDeleteTask = (taskId: string) => {
    if (confirm('Delete this task?')) {
      deleteTask.mutate(taskId);
    }
  };

  if (loadingTasks) return <div>Loading tasks...</div>;

  return (
    <div>
      <button onClick={handleCreateTask}>Create New Task</button>

      <ul>
        {tasksData?.data.map((task) => (
          <li key={task.id} onClick={() => setSelectedTaskId(task.id)}>
            {task.title} - {task.status}
            <button onClick={() => handleCompleteTask(task.id)}>
              Complete
            </button>
            <button onClick={() => handleDeleteTask(task.id)}>Delete</button>
          </li>
        ))}
      </ul>

      {selectedTask && (
        <div>
          <h2>{selectedTask.title}</h2>
          <p>{selectedTask.description}</p>
          <h3>Subtasks ({subtasks?.length || 0})</h3>
        </div>
      )}
    </div>
  );
}
```

---

## Error Handling

All hooks use standard React Query error handling. Errors are captured in the `error` property:

```typescript
const { data, error, isError } = useTasks();

if (isError) {
  console.error('Failed to fetch tasks:', error.message);
  return <div>Error: {error.message}</div>;
}
```

For mutations, errors can be handled via callbacks:

```typescript
const createTask = useCreateTask();

createTask.mutate(
  { title: 'New Task' },
  {
    onSuccess: (task) => {
      console.log('Task created:', task.id);
    },
    onError: (error) => {
      console.error('Failed to create task:', error.message);
      alert(`Error: ${error.message}`);
    },
  }
);
```

---

## Testing

Hooks can be tested using `@testing-library/react-hooks` and React Query test utilities:

```typescript
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useTasks } from '@/hooks';

const createWrapper = () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
};

test('useTasks fetches tasks', async () => {
  const { result } = renderHook(() => useTasks(), {
    wrapper: createWrapper(),
  });

  await waitFor(() => expect(result.current.isSuccess).toBe(true));

  expect(result.current.data).toBeDefined();
  expect(result.current.data?.data).toBeInstanceOf(Array);
});
```
