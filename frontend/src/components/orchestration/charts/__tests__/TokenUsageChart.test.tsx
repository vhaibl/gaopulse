import { render, screen } from '@testing-library/react';
import { TokenUsageChart } from '../TokenUsageChart';

const mockData = [
  {
    timestamp: '2026-07-01T00:00:00.000Z',
    label: 'Jul 1',
    agent_id: 'agent-1',
    agent_role: 'researcher' as const,
    tokens: 1200,
    cumulative_tokens: 1200,
  },
  {
    timestamp: '2026-07-02T00:00:00.000Z',
    label: 'Jul 2',
    agent_id: 'agent-1',
    agent_role: 'researcher' as const,
    tokens: 800,
    cumulative_tokens: 2000,
  },
  {
    timestamp: '2026-07-02T00:00:00.000Z',
    label: 'Jul 2',
    agent_id: 'agent-2',
    agent_role: 'implementor' as const,
    tokens: 3000,
    cumulative_tokens: 3000,
  },
];

describe('TokenUsageChart', () => {
  it('renders title and chart when data is provided', () => {
    render(
      <div style={{ width: 400, height: 300 }}>
        <TokenUsageChart data={mockData} />
      </div>
    );

    expect(screen.getByText('Token Usage by Role')).toBeInTheDocument();
    expect(document.querySelector('svg')).toBeInTheDocument();
  });

  it('shows empty state when no data', () => {
    render(
      <div style={{ width: 400, height: 300 }}>
        <TokenUsageChart data={[]} />
      </div>
    );

    expect(screen.getByText('No data available for this chart')).toBeInTheDocument();
  });
});
