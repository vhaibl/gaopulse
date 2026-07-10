import { render, screen } from '@testing-library/react';
import { KPICard } from '../KPICard';

describe('KPICard', () => {
  it('renders title and value', () => {
    render(<KPICard title="Total Agents" value={5} subtitle="Active" />);

    expect(screen.getByText('Total Agents')).toBeInTheDocument();
    expect(screen.getByText('5')).toBeInTheDocument();
    expect(screen.getByText('Active')).toBeInTheDocument();
  });

  it('renders string values', () => {
    render(<KPICard title="Total Cost" value="$1.23" />);

    expect(screen.getByText('Total Cost')).toBeInTheDocument();
    expect(screen.getByText('$1.23')).toBeInTheDocument();
  });
});
