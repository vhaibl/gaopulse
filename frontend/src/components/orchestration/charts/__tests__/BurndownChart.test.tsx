import { render, screen } from '@testing-library/react';
import { BurndownChart } from '../BurndownChart';

const mockData = [
  {
    timestamp: '2026-07-01T00:00:00.000Z',
    label: 'Jul 1',
    total_tasks: 20,
    completed_tasks: 2,
    remaining_tasks: 18,
    ideal_progress: 18,
  },
  {
    timestamp: '2026-07-02T00:00:00.000Z',
    label: 'Jul 2',
    total_tasks: 20,
    completed_tasks: 5,
    remaining_tasks: 15,
    ideal_progress: 15,
  },
  {
    timestamp: '2026-07-03T00:00:00.000Z',
    label: 'Jul 3',
    total_tasks: 20,
    completed_tasks: 9,
    remaining_tasks: 11,
    ideal_progress: 12,
  },
];

describe('BurndownChart', () => {
  it('renders title and chart when data is provided', () => {
    render(
      <div style={{ width: 400, height: 300 }}>
        <BurndownChart data={mockData} />
      </div>
    );

    expect(screen.getByText('Burndown')).toBeInTheDocument();
    expect(document.querySelector('svg')).toBeInTheDocument();
  });

  it('shows loading state', () => {
    render(
      <div style={{ width: 400, height: 300 }}>
        <BurndownChart data={[]} loading />
      </div>
    );

    expect(screen.getByText('Loading chart data…')).toBeInTheDocument();
  });
});
