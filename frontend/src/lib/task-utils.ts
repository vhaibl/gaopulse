/**
 * Utility functions for task data formatting and display
 */

import { TaskStatus, TaskKind, OrchestrationTask } from '@gaopulse/shared';

/**
 * Get color class for task status badge
 */
export function getTaskStatusColor(status: TaskStatus): string {
  const colorMap: Record<TaskStatus, string> = {
    pending: 'status-gray',
    ready: 'status-blue',
    in_progress: 'status-yellow',
    in_review: 'status-purple',
    blocked: 'status-red',
    approved: 'status-green',
    completed: 'status-green',
    failed: 'status-darkred',
    cancelled: 'status-gray',
  };
  return colorMap[status] || 'status-gray';
}

/**
 * Get display label for task status
 */
export function getTaskStatusLabel(status: TaskStatus): string {
  const labelMap: Record<TaskStatus, string> = {
    pending: 'Pending',
    ready: 'Ready',
    in_progress: 'In Progress',
    in_review: 'In Review',
    blocked: 'Blocked',
    approved: 'Approved',
    completed: 'Completed',
    failed: 'Failed',
    cancelled: 'Cancelled',
  };
  return labelMap[status] || status;
}

/**
 * Get priority level label and color
 */
export function getPriorityInfo(priority: number): { label: string; color: string } {
  if (priority >= 7) {
    return { label: 'High', color: 'priority-high' };
  } else if (priority >= 4) {
    return { label: 'Medium', color: 'priority-medium' };
  } else {
    return { label: 'Low', color: 'priority-low' };
  }
}

/**
 * Get kind badge label
 */
export function getTaskKindLabel(kind: TaskKind): string {
  const labelMap: Record<TaskKind, string> = {
    epic: 'Epic',
    task: 'Task',
    subtask: 'Subtask',
  };
  return labelMap[kind] || kind;
}

/**
 * Format duration in minutes to human-readable string
 */
export function formatDuration(minutes: number | null): string {
  if (minutes === null || minutes === 0) {
    return 'N/A';
  }

  if (minutes < 60) {
    return `${minutes}m`;
  }

  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;

  if (remainingMinutes === 0) {
    return `${hours}h`;
  }

  return `${hours}h ${remainingMinutes}m`;
}

/**
 * Format relative time (e.g., "2 hours ago")
 */
export function formatRelativeTime(isoTimestamp: string | null): string {
  if (!isoTimestamp) {
    return 'Never';
  }

  const now = new Date();
  const timestamp = new Date(isoTimestamp);
  const diffMs = now.getTime() - timestamp.getTime();
  const diffSeconds = Math.floor(diffMs / 1000);
  const diffMinutes = Math.floor(diffSeconds / 60);
  const diffHours = Math.floor(diffMinutes / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffSeconds < 60) {
    return 'Just now';
  } else if (diffMinutes < 60) {
    return `${diffMinutes} minute${diffMinutes !== 1 ? 's' : ''} ago`;
  } else if (diffHours < 24) {
    return `${diffHours} hour${diffHours !== 1 ? 's' : ''} ago`;
  } else if (diffDays < 7) {
    return `${diffDays} day${diffDays !== 1 ? 's' : ''} ago`;
  } else {
    return timestamp.toLocaleDateString();
  }
}

/**
 * Check if task is overdue
 */
export function isTaskOverdue(task: OrchestrationTask): boolean {
  if (!task.deadline || task.status === 'completed' || task.status === 'cancelled') {
    return false;
  }

  const now = new Date();
  const deadline = new Date(task.deadline);
  return deadline < now;
}

/**
 * Calculate task progress color based on status and progress
 */
export function getProgressBarColor(task: OrchestrationTask): string {
  if (task.status === 'completed') {
    return 'progress-complete';
  } else if (task.status === 'failed') {
    return 'progress-failed';
  } else if (task.status === 'blocked') {
    return 'progress-blocked';
  } else if (isTaskOverdue(task)) {
    return 'progress-overdue';
  } else {
    return 'progress-normal';
  }
}
