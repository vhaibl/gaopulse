# TaskList Component - Quick Reference

## Installation

Already included in `@/components/orchestration` - no additional setup needed.

## Basic Usage

```tsx
import { TaskList, TaskListSkeleton } from '@/components/orchestration';
import { useQuery } from '@tanstack/react-query';

function MyPage() {
  const { data: tasks = [], isLoading } = useQuery({
    queryKey: ['tasks'],
    queryFn: () => fetch('/api/orchestration/tasks').then(r => r.json()),
  });

  if (isLoading) return <TaskListSkeleton count={6} />;

  return (
    <TaskList
      tasks={tasks}
      onViewDetails={(id) => console.log('View:', id)}
      onAssign={(id) => console.log('Assign:', id)}
    />
  );
}
```

## Props (Required)

```typescript
tasks: OrchestrationTask[]          // Array of tasks to display
onViewDetails: (id: string) => void // Callback for "View Details" button
onAssign: (id: string) => void      // Callback for "Assign" button
```

## Props (Optional)

```typescript
onFilterChange?: (filters: TaskFilters) => void  // Filter change callback
onSortChange?: (sortBy: SortOption) => void      // Sort change callback
```

## What You Get

✅ **Responsive grid** with auto-fitting cards (320px min)  
✅ **5 filters** - Status, kind, agent, search input, sort dropdown  
✅ **Color-coded badges** - Pending, ready, in_progress, blocked, completed, failed  
✅ **Priority indicators** - 🚩 high (7-10), ⚠ medium (4-6), • low (0-3)  
✅ **Progress bars** - Visual 0-100% indicator  
✅ **Agent avatars** - Shows assigned agent or "Unassigned"  
✅ **Quick actions** - View and Assign buttons per task  
✅ **Empty state** - When no tasks match filters  
✅ **Loading skeleton** - Smooth loading experience  

## Design System

Follows CODEX_DESIGN_GUIDE.md with CSS variables:
- Theme-aware (light/dark mode)
- No purple colors (design constraint)
- Signal color: #0E9C82 (light) / #22E6B5 (dark)
- Font: Manrope (UI), JetBrains Mono (metadata)

## Files Created

```
frontend/src/components/orchestration/
├── TaskList.tsx              (12KB) - Main component
├── TaskList.css              (9.5KB) - Styles
├── TaskListSkeleton.tsx      (2.1KB) - Loading skeleton
├── TaskList.example.tsx      (5.6KB) - Usage examples
├── TaskList.md               (6.5KB) - Full documentation
└── index.ts                  (updated) - Exports
```

## API Endpoint

Expected structure:

```
GET /api/orchestration/tasks

Response:
{
  "tasks": [
    {
      "id": "task-001",
      "title": "Implement auth",
      "description": "Add JWT authentication",
      "status": "in_progress",
      "kind": "task",
      "priority": 8,
      "progress_percent": 65,
      "assigned_agent_id": "agent-123",
      "created_at": "2026-07-09T10:00:00Z",
      ...
    }
  ]
}
```

## Next Steps

1. **Import component** - Already exported in `index.ts`
2. **Integrate with page** - Add to `/orchestration/tasks` route
3. **Connect to API** - Use React Query for data fetching
4. **Add modal handlers** - Connect `onViewDetails` to TaskDetailModal
5. **Add assignment flow** - Connect `onAssign` to agent assignment modal

## Common Patterns

### With TaskDetailModal

```tsx
const [selectedTask, setSelectedTask] = useState<string | null>(null);

<TaskList
  tasks={tasks}
  onViewDetails={(id) => setSelectedTask(id)}
  onAssign={handleAssign}
/>

<TaskDetailModal
  isOpen={!!selectedTask}
  taskId={selectedTask}
  onClose={() => setSelectedTask(null)}
/>
```

### With Filter Persistence

```tsx
const [filters, setFilters] = useQueryParams();

<TaskList
  tasks={tasks}
  onFilterChange={(f) => setFilters(f)}
  onViewDetails={handleView}
  onAssign={handleAssign}
/>
```

## Testing

See `TaskList.example.tsx` for:
- Mock data (3 sample tasks)
- Complete integration example
- Error handling patterns

## Troubleshooting

**Q: Grid not responsive?**  
A: Ensure parent has `width: 100%` and no fixed width

**Q: Filters not working?**  
A: Check `tasks` prop is an array with correct structure

**Q: Colors look wrong?**  
A: Verify CSS variables are loaded from design system

**Q: Loading skeleton looks different?**  
A: TaskListSkeleton uses same grid - ensure same parent width

## More Info

- Full docs: `TaskList.md`
- Examples: `TaskList.example.tsx`
- Design guide: `CODEX_DESIGN_GUIDE.md` (project root)
- Shared types: `shared/src/types/orchestration.ts`

---

**Created:** 2026-07-09  
**Component Version:** 1.0.0  
**Design System:** CODEX v1.0
