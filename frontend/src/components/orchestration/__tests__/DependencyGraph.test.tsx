import { render, screen, waitFor } from '@testing-library/react';
import type { OrchestrationTask } from '@gaopulse/shared';

jest.mock('d3', () => {
  const chain: any = {
    selectAll: jest.fn(() => chain),
    data: jest.fn(() => chain),
    join: jest.fn(() => chain),
    append: jest.fn(() => chain),
    attr: jest.fn(() => chain),
    text: jest.fn(() => chain),
    call: jest.fn(() => chain),
    on: jest.fn(() => chain),
    select: jest.fn(() => chain),
    remove: jest.fn(),
  };

  const simulation: any = {
    force: jest.fn(() => simulation),
    on: jest.fn(() => simulation),
    stop: jest.fn(),
  };

  const zoom: any = jest.fn(() => zoom);
  zoom.scaleExtent = jest.fn(() => zoom);
  zoom.on = jest.fn(() => zoom);

  const drag: any = jest.fn(() => drag);
  drag.on = jest.fn(() => drag);

  const forceLink: any = jest.fn(() => forceLink);
  forceLink.id = jest.fn(() => forceLink);
  forceLink.distance = jest.fn(() => forceLink);

  const forceManyBody: any = jest.fn(() => forceManyBody);
  forceManyBody.strength = jest.fn(() => forceManyBody);

  const forceCollide: any = jest.fn(() => forceCollide);
  forceCollide.radius = jest.fn(() => forceCollide);

  return {
    __esModule: true,
    select: jest.fn(() => chain),
    forceSimulation: jest.fn(() => simulation),
    forceLink: jest.fn(() => forceLink),
    forceManyBody: jest.fn(() => forceManyBody),
    forceCenter: jest.fn(() => jest.fn()),
    forceCollide: jest.fn(() => forceCollide),
    zoom: jest.fn(() => zoom),
    drag: jest.fn(() => drag),
  };
});

import { DependencyGraph } from '../DependencyGraph';

const tasks = [
  {
    id: 'task-1',
    title: 'Task A',
    description: 'A',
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
  },
  {
    id: 'task-2',
    title: 'Task B',
    description: 'B',
    kind: 'task',
    status: 'in_progress',
    parent_task_id: null,
    assigned_agent_id: 'agent-1',
    priority: 5,
    progress_percent: 50,
    dependencies: ['task-1'],
    blocks: [],
    review_cycles: 0,
    attempt_count: 0,
    metadata: {},
    created_at: '2026-07-01T00:00:00.000Z',
    updated_at: '2026-07-01T00:00:00.000Z',
  },
] as unknown as OrchestrationTask[];

describe('DependencyGraph', () => {
  it('renders svg and legend', async () => {
    render(
      <div style={{ width: 600, height: 500 }}>
        <DependencyGraph tasks={tasks} />
      </div>
    );

    await waitFor(() => {
      expect(document.querySelector('svg')).toBeInTheDocument();
    });

    expect(screen.getByText('completed')).toBeInTheDocument();
    expect(screen.getByText('in progress')).toBeInTheDocument();
  });

  it('shows empty state when no tasks', () => {
    render(<DependencyGraph tasks={[]} />);
    expect(screen.getByText('No tasks to visualize')).toBeInTheDocument();
  });
});
