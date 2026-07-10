# TaskDetailModal Component Reference

## Quick Start

```typescript
import TaskDetailModal from '@/components/orchestration/TaskDetailModal';

<TaskDetailModal
  isOpen={isModalOpen}
  onClose={() => setIsModalOpen(false)}
  taskId={selectedTaskId}
/>
```

## Files Created

1. **Component**: `/frontend/src/components/orchestration/TaskDetailModal.tsx`
2. **Styles**: `/frontend/src/components/orchestration/TaskDetailModal.css`
3. **Hook - Task**: `/frontend/src/hooks/useTask.ts`
4. **Hook - Dependencies**: `/frontend/src/hooks/useTaskDependencies.ts`
5. **Documentation**: `/docs/implementation/TaskDetailModal-Usage.md`

## Key Features

✅ Modal layout matching AgentDetailModal design
✅ Inline title editing (click to edit)
✅ Status badge with color coding
✅ Kind indicator (Epic/Task/Subtask)
✅ Progress bar with percentage
✅ Priority display (0-10 scale)
✅ Agent assignment dropdown
✅ Collapsible Dependencies section
✅ Collapsible Metadata JSON viewer
✅ Contextual status transition buttons
✅ Delete task with confirmation
✅ Real-time updates via TanStack Query
✅ Responsive design (mobile-friendly)
✅ Error handling and loading states

## Data Flow

```
TaskDetailModal
  ├─ useTask(taskId)                    → Fetch task data
  ├─ useTaskDependencies(taskId)        → Fetch dependency tasks
  ├─ orchestrationApi.agents.get()      → Fetch assigned agent
  ├─ orchestrationApi.agents.list()     → List all agents for dropdown
  ├─ orchestrationApi.tasks.update()    → Update task (title, status, assignment)
  └─ orchestrationApi.tasks.delete()    → Delete task
```

## Props

| Prop | Type | Required | Description |
|------|------|----------|-------------|
| `isOpen` | `boolean` | ✅ | Controls modal visibility |
| `onClose` | `() => void` | ✅ | Called when modal closes |
| `taskId` | `string \| null` | ✅ | UUID of task to display |
| `onUpdateStatus` | `(taskId, newStatus) => void` | ❌ | Callback on status change |
| `onAssign` | `(taskId, agentId) => void` | ❌ | Callback on agent assignment |
| `onDelete` | `(taskId) => void` | ❌ | Callback on task deletion |

## Status Transitions

| Current Status | Available Transitions |
|----------------|----------------------|
| `pending` / `ready` | → `in_progress` (Start Task) |
| `in_progress` | → `completed`, `blocked`, `failed` |
| `blocked` | → `in_progress` (Resume) |
| `in_review` | → `approved`, `in_progress` (Reject) |

## Styling

Uses CSS variables from design system:
- `--bg` - Background color
- `--surface` - Surface color
- `--text-primary` - Primary text
- `--text-secondary` - Secondary text
- `--text-tertiary` - Tertiary text
- `--border` - Border color
- `--signal` - Primary brand color
- `--signal-hover` - Primary hover color

## Responsive Breakpoints

- **Desktop**: Full layout with 4-column metrics grid
- **Tablet** (`max-width: 768px`): 2-column grid, stacked agent assignment
- **Mobile** (`max-width: 480px`): Single column, stacked layout

## Implementation Notes

1. **Title Editing**: Click title → Edit inline → Enter to save / Escape to cancel
2. **Dependencies**: Only fetched when section is expanded (performance optimization)
3. **Metadata**: Displayed as formatted JSON with syntax highlighting
4. **Agent Avatar**: First letter of role, capitalized
5. **Status Colors**: Matching color scheme across all orchestration components
6. **Polling**: 3-second refresh interval for live updates

## TypeScript Types

All types imported from `@gaopulse/shared`:
- `OrchestrationTask`
- `OrchestrationAgent`
- `TaskStatus`
- `TaskKind`
- `AgentStatus`

## Integration Example

See `/docs/implementation/TaskDetailModal-Usage.md` for complete integration examples with task lists, callbacks, and error handling.

## Related Components

- `AgentDetailModal` - Agent details modal (similar layout)
- `SpawnAgentModal` - Agent creation modal
- `AgentTable` - Agent list table
- `TaskTable` - Task list table (to be implemented)

## Next Steps

To use this component in your application:

1. Import the component and hooks
2. Set up state for `isOpen` and `taskId`
3. Trigger modal open on task click/selection
4. Add optional callbacks for status updates, assignments, and deletions
5. Style integration with your existing orchestration pages

Example integration point: `/frontend/src/app/orchestration/tasks/page.tsx`
