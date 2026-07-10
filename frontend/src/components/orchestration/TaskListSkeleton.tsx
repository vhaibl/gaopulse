'use client';

import './TaskList.css';

interface TaskListSkeletonProps {
  count?: number;
}

export default function TaskListSkeleton({ count = 6 }: TaskListSkeletonProps) {
  return (
    <div className="task-list-container">
      {/* Controls Skeleton */}
      <div className="task-list-controls">
        <div className="control-group">
          <div className="skeleton-label" />
          <div className="skeleton-select" />
        </div>
        <div className="control-group">
          <div className="skeleton-label" />
          <div className="skeleton-select" />
        </div>
        <div className="control-group">
          <div className="skeleton-label" />
          <div className="skeleton-select" />
        </div>
        <div className="control-group control-group--search">
          <div className="skeleton-label" />
          <div className="skeleton-input" />
        </div>
        <div className="control-group">
          <div className="skeleton-label" />
          <div className="skeleton-select" />
        </div>
      </div>

      {/* Grid Skeleton */}
      <div className="task-grid">
        {Array.from({ length: count }).map((_, i) => (
          <div key={i} className="task-card-skeleton">
            <div className="skeleton-card-header">
              <div className="skeleton-title" />
              <div className="skeleton-priority" />
            </div>
            <div className="skeleton-description" />
            <div className="skeleton-badges">
              <div className="skeleton-badge" />
              <div className="skeleton-badge" />
            </div>
            <div className="skeleton-progress" />
            <div className="skeleton-agent" />
            <div className="skeleton-footer">
              <div className="skeleton-timestamp" />
              <div className="skeleton-actions">
                <div className="skeleton-button" />
                <div className="skeleton-button" />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
