'use client';

import './AgentGrid.css';

export interface AgentGridSkeletonProps {
  count?: number;
}

export default function AgentGridSkeleton({ count = 6 }: AgentGridSkeletonProps) {
  return (
    <div className="agent-grid-skeleton">
      {Array.from({ length: count }).map((_, index) => (
        <div key={index} className="skeleton-card" />
      ))}
    </div>
  );
}
