/**
 * Type definitions for task filtering and sorting
 */

import { TaskStatus, TaskKind } from '@gaopulse/shared';

export interface TaskFilters {
  status?: TaskStatus | 'all';
  kind?: TaskKind | 'all';
  assigned_agent_id?: string | 'all';
  search?: string;
  page?: number;
  limit?: number;
}

export type TaskSortOption =
  | 'created_desc'    // Newest first
  | 'created_asc'     // Oldest first
  | 'priority_desc'   // Highest priority first
  | 'priority_asc'    // Lowest priority first
  | 'progress_asc'    // Least complete first
  | 'progress_desc'   // Most complete first
  | 'title_asc'       // A-Z
  | 'title_desc';     // Z-A

export interface TaskListState {
  filters: TaskFilters;
  sortBy: TaskSortOption;
}
