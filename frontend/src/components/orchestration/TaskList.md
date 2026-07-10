# TaskList Component

Grid-based task list component with filtering, sorting, and search functionality for the GaoPulse orchestration dashboard.

## Quick Start

```tsx
import { TaskList, TaskListSkeleton } from '@/components/orchestration';

function TasksPage() {
  const { data: tasks, isLoading } = useQuery({
    queryKey: ['tasks'],
    queryFn: fetchTasks,
  });

  if (isLoading) return <TaskListSkeleton />;

  return (
    <TaskList
      tasks={tasks}
      onViewDetails={(id) => router.push(`/tasks/${id}`)}
      onAssign={(id) => setAssignModalOpen(id)}
    />
  );
}
```

## Features

- ✅ **Responsive grid layout** - Auto-fits 320px cards with gap
- ✅ **Status badges** - Color-coded: pending, ready, in_progress, blocked, completed, failed
- ✅ **Priority indicators** - Visual flags: 🚩 high (7-10), ⚠ medium (4-6), • low (0-3)
- ✅ **Progress bars** - 0-100% visual indicator with percentage
- ✅ **Agent assignment** - Avatar + name or "Unassigned" label
- ✅ **Filters** - Status, kind, agent, and debounced search
- ✅ **Sorting** - By created, priority, progress, or title
- ✅ **Empty state** - User-friendly message with context
- ✅ **Loading skeleton** - Smooth loading experience
- ✅ **Design system** - Follows CODEX_DESIGN_GUIDE.md

## Props

```typescript
interface TaskListProps {
  tasks: OrchestrationTask[];
  onViewDetails: (taskId: string) => void;
  onAssign: (taskId: string) => void;
  onFilterChange?: (filters: TaskFilters) => void;
  onSortChange?: (sortBy: SortOption) => void;
}
```

## Task Card Layout

```
┌────────────────────────────────┐
│ 🚩 Task Title (clickable)      │ ← Priority + Title
├────────────────────────────────┤
│ Description (2 lines max)      │ ← Truncated description
├────────────────────────────────┤
│ [in_progress] [task]           │ ← Status + Kind badges
├────────────────────────────────┤
│ ████████░░░░░░░░░░░░  65%      │ ← Progress bar
├────────────────────────────────┤
│ [AG] Agent-123                 │ ← Agent avatar + name
├────────────────────────────────┤
│ 2 hours ago    [View] [Assign] │ ← Timestamp + Actions
└────────────────────────────────┘
```

## Status Colors

| Status       | Color                                         | Badge Color       |
|--------------|-----------------------------------------------|-------------------|
| pending      | Gray (`--surface-2`, `--text-muted`)          | #DAD5C8 / #223530 |
| ready        | Blue (`--signal-tint`, `--signal-strong`)     | #E1F3EE / #12332C |
| in_progress  | Yellow (`--accent-amber-bg`, `--accent-amber`)| #F7ECD6 / #332708 |
| blocked      | Red (`--diff-remove-bg`, `--diff-remove`)     | #FBE7E2 / #3A1712 |
| completed    | Green (`--diff-add-bg`, `--diff-add`)         | #E1F3EE / #10332B |
| failed       | Dark red (rgba)                               | rgba(193,67,46,.2)|

## Filters

```typescript
interface TaskFilters {
  status?: TaskStatus | 'all';      // Filter by status
  kind?: TaskKind | 'all';          // Filter by epic/task/subtask
  search?: string;                  // Search title + description
  assignedAgent?: string | 'all';   // Filter by agent or unassigned
}
```

## Sort Options

```typescript
type SortOption = 
  | 'created'   // Newest first (default)
  | 'priority'  // Highest first
  | 'progress'  // Least complete first
  | 'title';    // Alphabetical (A-Z)
```

## Styling

Component uses CSS modules with design system variables:

```css
/* From CODEX_DESIGN_GUIDE.md */
--bg, --surface, --surface-2, --border
--text-primary, --text-secondary, --text-muted
--signal, --signal-strong, --signal-tint
--diff-add, --diff-add-bg
--diff-remove, --diff-remove-bg
--accent-amber, --accent-amber-bg
--radius-sm, --radius-md, --radius-full
--space-1 through --space-7
```

Theme-aware: Automatically adapts to `data-theme="light|dark"`.

## Examples

See `TaskList.example.tsx` for full integration examples with:
- React Query data fetching
- Modal integration
- Error handling
- Loading states
- Mock data

## API Integration

Expected API endpoint structure:

```typescript
GET /api/orchestration/tasks
Response: {
  tasks: OrchestrationTask[]
}
```

## Files

- `TaskList.tsx` - Main component (12KB)
- `TaskList.css` - Styles following design system (10KB)
- `TaskListSkeleton.tsx` - Loading state component (2KB)
- `TaskList.example.tsx` - Usage examples with mock data (5KB)
- `index.ts` - Centralized exports

## Performance

- **Grid layout** - CSS Grid with `auto-fill` for responsive columns
- **Memo optimization** - `useMemo` for filtered/sorted results
- **Debounced search** - Parent component should debounce search input
- **Virtual scrolling** - Not implemented (add `react-window` if needed for 1000+ tasks)

## Accessibility

- ✅ Semantic HTML (`<button>`, `<label>`, `<select>`)
- ✅ ARIA labels on controls
- ✅ Keyboard navigation (focus-visible states)
- ✅ Screen reader friendly (status badges, relative timestamps)
- ✅ Color contrast ≥ 4.5:1 (WCAG AA)

## Browser Support

- Chrome 90+
- Firefox 88+
- Safari 14+
- Edge 90+

## Dependencies

- React 18+
- TypeScript 5+
- @gaopulse/shared (types)
- CSS Variables support

## Migration from AgentGrid

TaskList follows the same patterns as AgentGrid:

```diff
- AgentGrid (agents display)
+ TaskList (tasks display)

- AgentCard → Task card
- Agent filters → Task filters
- Status badges → Same pattern
- Grid layout → Same responsive grid
- Empty state → Same pattern
```

## Future Enhancements

- [ ] Bulk actions (multi-select tasks)
- [ ] Drag-and-drop for priority reordering
- [ ] Virtual scrolling for large task lists (1000+)
- [ ] Export to CSV/JSON
- [ ] Column customization (show/hide fields)
- [ ] Saved filter presets
- [ ] Real-time updates via WebSocket
- [ ] Kanban board view toggle

## Support

For issues or questions:
- See `README.md` in orchestration components directory
- Check `CODEX_DESIGN_GUIDE.md` for design tokens
- Review `TaskList.example.tsx` for usage patterns
