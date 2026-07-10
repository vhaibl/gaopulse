# TaskDetailModal Usage Example

## Overview

`TaskDetailModal` is a comprehensive modal component for viewing and managing orchestration task details. It matches the design and behavior of `AgentDetailModal` and integrates seamlessly with TanStack Query for real-time data updates.

## Import

```typescript
import TaskDetailModal from '@/components/orchestration/TaskDetailModal';
```

## Props Interface

```typescript
interface TaskDetailModalProps {
  isOpen: boolean;                                          // Controls modal visibility
  onClose: () => void;                                      // Called when modal is closed
  taskId: string | null;                                    // UUID of task to display
  onUpdateStatus?: (taskId: string, newStatus: string) => void;  // Optional callback on status change
  onAssign?: (taskId: string, agentId: string) => void;    // Optional callback on agent assignment
  onDelete?: (taskId: string) => void;                      // Optional callback on task deletion
}
```

## Basic Usage

```typescript
'use client';

import { useState } from 'react';
import TaskDetailModal from '@/components/orchestration/TaskDetailModal';

export default function TasksPage() {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);

  const handleViewTask = (taskId: string) => {
    setSelectedTaskId(taskId);
    setIsModalOpen(true);
  };

  return (
    <div>
      <button onClick={() => handleViewTask('task-uuid-here')}>
        View Task Details
      </button>

      <TaskDetailModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setSelectedTaskId(null);
        }}
        taskId={selectedTaskId}
      />
    </div>
  );
}
```

## Usage with Callbacks

```typescript
export default function TasksPageWithCallbacks() {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);

  const handleStatusUpdate = (taskId: string, newStatus: string) => {
    console.log(`Task ${taskId} status updated to ${newStatus}`);
    // Optionally trigger additional actions (notifications, analytics, etc.)
  };

  const handleAgentAssigned = (taskId: string, agentId: string) => {
    console.log(`Agent ${agentId} assigned to task ${taskId}`);
  };

  const handleTaskDeleted = (taskId: string) => {
    console.log(`Task ${taskId} deleted`);
    // Navigate away or update parent list
  };

  return (
    <TaskDetailModal
      isOpen={isModalOpen}
      onClose={() => setIsModalOpen(false)}
      taskId={selectedTaskId}
      onUpdateStatus={handleStatusUpdate}
      onAssign={handleAgentAssigned}
      onDelete={handleTaskDeleted}
    />
  );
}
```

## Integration with Task List

```typescript
'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { orchestrationApi } from '@/lib/orchestration-api';
import TaskDetailModal from '@/components/orchestration/TaskDetailModal';

export default function TaskListPage() {
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);

  // Fetch all tasks
  const { data: tasksData, isLoading } = useQuery({
    queryKey: ['orchestration', 'tasks'],
    queryFn: () => orchestrationApi.tasks.list(),
  });

  const tasks = tasksData?.tasks || [];

  return (
    <div className="task-list-container">
      <h1>Tasks</h1>

      {isLoading ? (
        <p>Loading tasks...</p>
      ) : (
        <div className="task-list">
          {tasks.map((task) => (
            <div
              key={task.id}
              className="task-item"
              onClick={() => setSelectedTaskId(task.id)}
            >
              <h3>{task.title}</h3>
              <span className={`status-${task.status}`}>{task.status}</span>
            </div>
          ))}
        </div>
      )}

      <TaskDetailModal
        isOpen={!!selectedTaskId}
        onClose={() => setSelectedTaskId(null)}
        taskId={selectedTaskId}
        onUpdateStatus={(taskId, newStatus) => {
          console.log('Status updated:', { taskId, newStatus });
        }}
      />
    </div>
  );
}
```

## Features

### 1. Editable Title
Click on the task title to edit it inline. Press Enter to save, Escape to cancel.

### 2. Status Transitions
The modal shows contextual status transition buttons based on the current task status:
- **Pending/Ready**: "Start Task" → in_progress
- **In Progress**: "Complete", "Block", "Fail"
- **Blocked**: "Resume" → in_progress
- **In Review**: "Approve", "Reject"

### 3. Agent Assignment
- View currently assigned agent with avatar and status
- Dropdown to reassign to another agent
- Shows agent availability status (idle/running/blocked)

### 4. Collapsible Sections
- **Dependencies**: Shows all task dependencies with clickable links
- **Metadata**: JSON viewer for task metadata

### 5. Real-Time Updates
Uses TanStack Query with 3-second polling interval to keep task data fresh.

### 6. Progress Tracking
- Visual progress bar with percentage
- Priority display (0-10 scale)
- Timestamps for created/started/completed

## Styling

The modal uses CSS modules located at `TaskDetailModal.css`. It follows the same design system as `AgentDetailModal`:
- CSS variables for theming (--bg, --surface, --text-primary, etc.)
- Responsive design with mobile breakpoints
- Status badges with color-coded states
- Smooth transitions and hover effects

## API Integration

The component uses these hooks and API methods:
- `useTask(taskId)` - Fetches single task data
- `useTaskDependencies(taskId)` - Fetches dependency tasks
- `orchestrationApi.tasks.update()` - Updates task fields
- `orchestrationApi.tasks.delete()` - Deletes task
- `orchestrationApi.agents.list()` - Lists available agents for assignment

## Error Handling

The modal handles errors gracefully:
- Shows loading spinner while fetching data
- Displays error state if task not found
- Shows error messages for failed mutations
- Disables action buttons during mutations

## Accessibility

- Keyboard navigation support (Enter/Escape for title editing)
- ARIA labels on close button
- Semantic HTML structure
- Focus management for modal interactions

## Notes

- The modal automatically invalidates relevant React Query caches after mutations
- Status transitions are validated based on current status
- Task deletion requires confirmation dialog
- Dependencies are only fetched when the Dependencies section is expanded
