/**
 * Type definitions for AI Agent Orchestration System
 * Based on database schema: 024_create_agent_orchestration_tables.sql
 *
 * @module orchestration
 */

// =============================================================================
// Enums
// =============================================================================

/**
 * Agent roles in the orchestration system
 */
export type AgentRole =
  | 'researcher'
  | 'architect'
  | 'planner'
  | 'task_manager'
  | 'implementor'
  | 'reviewer'
  | 'account_manager'
  | 'explorer'
  | 'verifier'
  | 'integrator'
  | 'manager';

/**
 * Current operational status of an agent
 */
export type AgentStatus =
  | 'offline'    // Agent is not running
  | 'idle'       // Agent is running but not assigned to a task
  | 'running'    // Agent is actively working on a task
  | 'blocked'    // Agent is blocked waiting for dependency or permission
  | 'paused'     // Agent execution paused
  | 'completed'  // Agent has completed its work
  | 'failed';    // Agent encountered a fatal error

/**
 * Task execution status in workflow
 */
export type TaskStatus =
  | 'pending'     // Task created, waiting for dependencies
  | 'ready'       // Dependencies resolved, ready to be claimed
  | 'in_progress' // Task claimed and being worked on
  | 'in_review'   // Task completed, waiting for review
  | 'blocked'     // Task blocked by dependency or issue
  | 'approved'    // Task reviewed and approved
  | 'completed'   // Task fully completed
  | 'failed'      // Task execution failed
  | 'cancelled';  // Task cancelled by user or system

/**
 * Task type in hierarchy
 */
export type TaskKind =
  | 'epic'      // High-level feature or milestone
  | 'task'      // Standard work unit
  | 'subtask';  // Granular sub-unit of a task

/**
 * Event category for UI display
 */
export type EventCategory =
  | 'good'      // Positive events (completed, success)
  | 'bad'       // Negative events (failed, error)
  | 'warn'      // Warnings (blocked, slow progress)
  | 'info'      // Informational events
  | 'attention'; // Requires user attention (permission requests)

/**
 * Event severity level
 */
export type EventSeverity =
  | 'debug'
  | 'info'
  | 'warning'
  | 'error'
  | 'critical';

/**
 * Event type for specific actions
 */
export type EventType =
  | 'agent_spawned'
  | 'agent_killed'
  | 'agent_idle'
  | 'agent_paused'
  | 'task_created'
  | 'task_started'
  | 'task_completed'
  | 'task_failed'
  | 'task_blocked'
  | 'task_resumed'
  | 'task_cancelled'
  | 'review_started'
  | 'review_completed'
  | 'review_rejected'
  | 'permission_requested'
  | 'permission_granted'
  | 'permission_denied'
  | 'error'
  | 'warning'
  | 'info';

/**
 * Run execution status
 */
export type RunStatus =
  | 'running'
  | 'completed'
  | 'failed'
  | 'cancelled';

/**
 * Metric type for tracking
 */
export type MetricType =
  | 'token_usage'
  | 'task_started'
  | 'task_completed'
  | 'task_failed'
  | 'agent_spawned'
  | 'agent_killed'
  | 'cost_incurred'
  | 'duration'
  | 'heartbeat'
  | 'error';

/**
 * Unit of measurement for metrics
 */
export type MetricUnit =
  | 'tokens'
  | 'usd'
  | 'seconds'
  | 'count';

// =============================================================================
// Core Interfaces
// =============================================================================

/**
 * AI Agent in the orchestration system
 * Represents a worker agent (Researcher, Architect, Implementor, etc.)
 */
export interface OrchestrationAgent {
  /** Unique agent identifier */
  id: string;

  /** Agent's functional role */
  role: AgentRole;

  /** Current operational status */
  status: AgentStatus;

  /** LLM model powering this agent (e.g., 'deepseek-flash', 'deepseek-pro') */
  model: string | null;

  /** Currently assigned task ID, if any */
  current_task_id: string | null;

  /** Total tokens consumed by this agent */
  tokens_consumed: number;

  /** Tokens processed per minute (throughput metric) */
  tokens_per_minute: number | null;

  /** Total cost in USD */
  cost_usd: string; // Decimal stored as string to prevent precision loss

  /** Number of successfully completed tasks */
  tasks_completed: number;

  /** Number of failed tasks */
  tasks_failed: number;

  /** When agent was started */
  started_at: string | null; // ISO 8601 timestamp

  /** Last heartbeat timestamp (health check) */
  last_heartbeat: string | null; // ISO 8601 timestamp

  /** Last activity timestamp */
  last_activity_at: string | null; // ISO 8601 timestamp

  /** Agent capabilities (e.g., ['file_access', 'git', 'shell']) */
  capabilities: string[];

  /** Preview of last action or log entry (for UI display) */
  output_preview: string | null;

  /** Additional metadata (JSONB) */
  metadata: Record<string, any>;

  /** Creation timestamp */
  created_at: string; // ISO 8601 timestamp

  /** Last update timestamp */
  updated_at: string; // ISO 8601 timestamp
}

/**
 * Task in the orchestration workflow
 * Represents work units with hierarchical structure and dependencies
 */
export interface OrchestrationTask {
  /** Unique task identifier */
  id: string;

  /** Parent task ID for hierarchical structure */
  parent_task_id: string | null;

  /** Task title (brief summary) */
  title: string;

  /** Detailed task description */
  description: string | null;

  /** Task type in hierarchy */
  kind: TaskKind;

  /** Current execution status */
  status: TaskStatus;

  /** Assigned agent ID, if claimed */
  assigned_agent_id: string | null;

  /** Timestamp when task was claimed */
  claimed_at: string | null; // ISO 8601 timestamp

  /** Worker ID that claimed this task (for distributed systems) */
  claimed_by_worker: string | null;

  /** Priority (higher = more urgent) */
  priority: number;

  /** Progress percentage (0-100) */
  progress_percent: number;

  /** Number of review cycles */
  review_cycles: number;

  /** Number of execution attempts */
  attempt_count: number;

  /** When task execution started */
  started_at: string | null; // ISO 8601 timestamp

  /** When task was completed */
  completed_at: string | null; // ISO 8601 timestamp

  /** Task deadline */
  deadline: string | null; // ISO 8601 timestamp

  /** Estimated duration in minutes */
  estimated_duration_minutes: number | null;

  /** Actual duration in minutes */
  actual_duration_minutes: number | null;

  /** Array of task UUIDs this task depends on */
  dependencies: string[];

  /** Array of task UUIDs this task blocks */
  blocks: string[];

  /** Path to merged deliverables (code/artifacts) */
  deliverable_path: string | null;

  /** Path to working directory */
  workdir_path: string | null;

  /** Additional metadata (JSONB) */
  metadata: Record<string, any>;

  /** Creation timestamp */
  created_at: string; // ISO 8601 timestamp

  /** Last update timestamp */
  updated_at: string; // ISO 8601 timestamp
}

/**
 * Agent execution run
 * Tracks individual agent execution sessions for history and debugging
 */
export interface OrchestrationRun {
  /** Unique run identifier */
  id: string;

  /** Agent that executed this run */
  agent_id: string;

  /** Task this run was working on */
  task_id: string | null;

  /** Execution status */
  status: RunStatus;

  /** When execution started */
  started_at: string; // ISO 8601 timestamp

  /** When execution completed */
  completed_at: string | null; // ISO 8601 timestamp

  /** Total duration in seconds */
  duration_seconds: number | null;

  /** Tokens consumed during this run */
  tokens_consumed: number;

  /** Cost in USD for this run */
  cost_usd: string; // Decimal stored as string

  /** Exit code (0 = success) */
  exit_code: number | null;

  /** Standard output (full logs) */
  stdout: string | null;

  /** Error output */
  stderr: string | null;

  /** Brief summary for UI display */
  output_summary: string | null;

  /** Input prompt sent to the agent */
  prompt: string | null;

  /** Additional metadata (JSONB) */
  metadata: Record<string, any>;

  /** Creation timestamp */
  created_at: string; // ISO 8601 timestamp
}

/**
 * Event in the orchestration system
 * Provides audit trail and real-time updates
 */
export interface OrchestrationEvent {
  /** Unique event identifier */
  id: string;

  /** Event timestamp */
  timestamp: string; // ISO 8601 timestamp

  /** Specific event type */
  event_type: EventType;

  /** UI display category */
  category: EventCategory;

  /** Event severity level */
  severity: EventSeverity;

  /** Human-readable event message */
  message: string;

  /** Who triggered the event (agent, user, system) */
  actor: string | null;

  /** Associated task ID */
  task_id: string | null;

  /** Associated agent ID */
  agent_id: string | null;

  /** Worker ID for distributed tracing */
  worker_id: string | null;

  /** Additional metadata (JSONB) */
  metadata: Record<string, any>;
}

/**
 * Time-series metric for agents and tasks
 * Used for analytics and monitoring
 */
export interface OrchestrationMetric {
  /** Unique metric identifier */
  id: string;

  /** Timestamp of measurement */
  timestamp: string; // ISO 8601 timestamp

  /** Associated agent ID */
  agent_id: string | null;

  /** Associated task ID */
  task_id: string | null;

  /** Type of metric being tracked */
  metric_type: MetricType;

  /** Numeric value of the metric */
  value: number;

  /** Unit of measurement */
  unit: MetricUnit | null;

  /** Additional metadata (JSONB) */
  metadata: Record<string, any>;
}

// =============================================================================
// API Response Types
// =============================================================================

/**
 * Response for listing all agents
 */
export interface AgentsListResponse {
  agents: OrchestrationAgent[];
}

/**
 * Response for single agent detail with related data
 */
export interface AgentDetailResponse {
  agent: OrchestrationAgent;
  runs: OrchestrationRun[];
  metrics: OrchestrationMetric[];
}

/**
 * Response for listing all tasks
 */
export interface TasksListResponse {
  tasks: OrchestrationTask[];
}

/**
 * Response for task detail with related data
 */
export interface TaskDetailResponse {
  task: OrchestrationTask;
  children: OrchestrationTask[];
  dependencies: OrchestrationTask[];
  events: OrchestrationEvent[];
}

/**
 * Burndown chart data point
 */
export interface BurndownDataPoint {
  timestamp: string;
  label?: string;
  total_tasks: number;
  completed_tasks: number;
  remaining_tasks: number;
  ideal_progress: number; // Linear burndown from start to deadline
}

/**
 * Token usage data point
 */
export interface TokenUsageDataPoint {
  timestamp: string;
  label?: string;
  agent_id: string;
  agent_role: AgentRole;
  tokens: number;
  cumulative_tokens: number;
}

/**
 * Cost distribution by agent
 */
export interface CostDistribution {
  agent_id: string;
  agent_role: AgentRole;
  cost_usd: string;
  tokens_consumed: number;
  percentage: number;
}

/**
 * Velocity metric (tasks completed per time period)
 */
export interface VelocityDataPoint {
  period: string; // ISO 8601 timestamp (start of period)
  label?: string;
  tasks_completed: number;
  tasks_failed: number;
  average_duration_minutes: number;
}

/**
 * Agent utilization metric
 */
export interface AgentUtilization {
  agent_id: string;
  agent_role: AgentRole;
  status: AgentStatus;
  active_time_minutes: number;
  idle_time_minutes: number;
  utilization_percent: number;
}

/**
 * Summary metrics for dashboard KPIs
 */
export interface MetricsSummary {
  totalAgents: number;
  totalTasks: number;
  activeTasks: number;
  completedTasks: number;
  failedTasks: number;
  totalTokens: number;
  totalCost: number;
}

/**
 * Response for aggregated metrics
 */
export interface MetricsAggregateResponse {
  burndown: BurndownDataPoint[];
  tokenUsage: TokenUsageDataPoint[];
  costDistribution: CostDistribution[];
  velocity: VelocityDataPoint[];
  utilization: AgentUtilization[];
  summary?: MetricsSummary;
}

/**
 * Response for listing events with pagination
 */
export interface EventsListResponse {
  events: OrchestrationEvent[];
  total: number;
}

// =============================================================================
// Request Types
// =============================================================================

/**
 * Request to create a new task
 */
export interface CreateTaskRequest {
  title: string;
  description?: string;
  kind?: TaskKind;
  priority?: number;
  parent_task_id?: string;
  dependencies?: string[];
  estimated_duration_minutes?: number;
  deadline?: string; // ISO 8601 timestamp
  metadata?: Record<string, any>;
}

/**
 * Request to update a task
 */
export interface UpdateTaskRequest {
  title?: string;
  description?: string;
  status?: TaskStatus;
  priority?: number;
  progress_percent?: number;
  assigned_agent_id?: string | null;
  deliverable_path?: string;
  metadata?: Record<string, any>;
}

/**
 * Request to create a new agent
 */
export interface CreateAgentRequest {
  role: AgentRole;
  model?: string;
  capabilities?: string[];
  metadata?: Record<string, any>;
}

/**
 * Request to update an agent
 */
export interface UpdateAgentRequest {
  status?: AgentStatus;
  current_task_id?: string | null;
  output_preview?: string;
  metadata?: Record<string, any>;
}

/**
 * Request to record a metric
 */
export interface RecordMetricRequest {
  metric_type: MetricType;
  value: number;
  unit?: MetricUnit;
  agent_id?: string;
  task_id?: string;
  metadata?: Record<string, any>;
}

/**
 * Request to create an event
 */
export interface CreateEventRequest {
  event_type: EventType;
  category: EventCategory;
  severity?: EventSeverity;
  message: string;
  actor?: string;
  task_id?: string;
  agent_id?: string;
  worker_id?: string;
  metadata?: Record<string, any>;
}

// =============================================================================
// Settings Types
// =============================================================================

/**
 * Setting category for grouping in UI
 */
export type SettingsCategory = 'agents' | 'limits' | 'notifications' | 'features' | 'general';

/**
 * Orchestration system setting (key-value configuration)
 */
export interface OrchestrationSetting {
  /** Unique setting identifier */
  id: string;

  /** Setting key (unique) */
  key: string;

  /** Setting value (JSONB) */
  value: Record<string, any>;

  /** Human-readable description */
  description: string | null;

  /** Category for UI grouping */
  category: SettingsCategory;

  /** Creation timestamp */
  created_at: string;

  /** Last update timestamp */
  updated_at: string;
}

/**
 * Response for listing settings
 */
export interface SettingsListResponse {
  data: OrchestrationSetting[];
}

/**
 * Request to update a setting
 */
export interface UpdateSettingRequest {
  value: Record<string, any>;
}

// =============================================================================
// Utility Types
// =============================================================================

/**
 * Result of the reconciler pass run before the status was computed.
 *
 * The dashboard renders this as "Last reconcile: N orphans, M tasks reset at
 * HH:MM:SS" so operators can see when state was last repaired.
 *
 * `reconcile` is optional because old backends didn't return it; the frontend
 * treats its absence as "reconcile not run yet".
 */
export interface ReconcileReport {
  orphans_recovered: number;
  tasks_reset: number;
  in_review_reset: number;
  runs_failed: number;
  ran_at: string;
}

/**
 * System health status response
 */
export interface SystemStatusResponse {
  overall: 'healthy' | 'degraded' | 'critical';
  agents: {
    total: number;
    online: number;
    offline: number;
    failed: number;
  };
  errors: {
    last_5_min: number;
    rate_per_min: number;
  };
  rate_limits: Record<string, any>;
  reconcile?: ReconcileReport;
  updated_at: string;
}

/**
 * Task with populated relationships
 */
export interface TaskWithRelations extends OrchestrationTask {
  assigned_agent?: OrchestrationAgent | null;
  parent_task?: OrchestrationTask | null;
  child_tasks?: OrchestrationTask[];
  dependent_tasks?: OrchestrationTask[];
}

/**
 * Agent with populated current task
 */
export interface AgentWithTask extends OrchestrationAgent {
  current_task?: OrchestrationTask | null;
}

/**
 * Dashboard summary statistics
 */
export interface DashboardSummary {
  total_agents: number;
  active_agents: number;
  idle_agents: number;
  total_tasks: number;
  pending_tasks: number;
  ready_tasks: number;
  in_progress_tasks: number;
  completed_tasks: number;
  failed_tasks: number;
  total_tokens_consumed: number;
  total_cost_usd: string;
  average_task_duration_minutes: number;
  current_velocity: number; // tasks/hour
}
