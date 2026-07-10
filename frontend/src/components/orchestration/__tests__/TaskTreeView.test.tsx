import { render, screen, fireEvent } from '@testing-library/react';
import { TaskTreeView } from '../TaskTreeView';
import type { OrchestrationTask } from '@gaopulse/shared';

const parentTask = {
  id: 'task-1',
  title: 'Parent Epic',
  description: 'Parent description',
  kind: 'epic',
  status: 'in_progress',
  parent_task_id: null,
  assigned_agent_id: null,
  priority: 5,
  progress_percent: 30,
  dependencies: [],
  blocks: [],
  review_cycles: 0,
  attempt_count: 0,
  metadata: {},
  created_at: '2026-07-01T00:00:00.000Z',
  updated_at: '2026-07-01T00:00:00.000Z',
} as unknown as OrchestrationTask;

const childTask = {
  id: 'task-2',
  title: 'Child Task',
  description: 'Child description',
  kind: 'task',
  status: 'pending',
  parent_task_id: 'task-1',
  assigned_agent_id: 'agent-1',
  priority: 3,
  progress_percent: 0,
  dependencies: ['task-3'],
  blocks: [],
  review_cycles: 0,
  attempt_count: 0,
  metadata: {},
  created_at: '2026-07-01T00:00:00.000Z',
  updated_at: '2026-07-01T00:00:00.000Z',
} as unknown as OrchestrationTask;

const otherTask = {
  id: 'task-3',
  title: 'Dependency Task',
  description: 'Other description',
  kind: 'task',
  status: 'completed',
  parent_task_id: null,
  assigned_agent_id: null,
  priority: 1,
  progress_percent: 100,
  dependencies: [],
  blocks: [],
  review_cycles: 0,
  attempt_count: 0,
  metadata: {},
  created_at: '2026-07-01T00:00:00.000Z',
  updated_at: '2026-07-01T00:00:00.000Z',
} as unknown as OrchestrationTask;

const agents = [{ id: 'agent-1', role: 'researcher' }];

describe('TaskTreeView', () => {
  it('renders task tree and calls onViewDetails on title click', () => {
    const handleViewDetails = jest.fn();
    render(
      <TaskTreeView
        tasks={[parentTask, childTask, otherTask]}
        agents={agents}
        onViewDetails={handleViewDetails}
      />
    );

    expect(screen.getByText('Parent Epic')).toBeInTheDocument();
    expect(screen.getByText('Child Task')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Parent Epic'));
    expect(handleViewDetails).toHaveBeenCalledWith('task-1');
  });

  it('collapses and expands children', () => {
    render(
      <TaskTreeView
        tasks={[parentTask, childTask]}
        agents={agents}
      />
    );

    expect(screen.getByText('Child Task')).toBeInTheDocument();

    const toggle = screen.getByRole('button', { name: /Collapse/i });
    fireEvent.click(toggle);

    expect(screen.queryByText('Child Task')).not.toBeInTheDocument();

    fireEvent.click(toggle);
    expect(screen.getByText('Child Task')).toBeInTheDocument();
  });

  it('shows empty state when no tasks', () => {
    render(<TaskTreeView tasks={[]} />);
    expect(screen.getByText('No tasks to display')).toBeInTheDocument();
  });
});
