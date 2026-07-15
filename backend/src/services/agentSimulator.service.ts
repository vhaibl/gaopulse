import { SupabaseClient } from '@supabase/supabase-js';
import { getServiceClient } from '../config/db';
import { logger } from '../utils/logger';

/**
 * Agent role types
 */
export type AgentRole =
  | 'researcher'
  | 'architect'
  | 'planner'
  | 'implementor'
  | 'reviewer'
  | 'task_manager'
  | 'account_manager';

/**
 * Agent status types
 */
export type AgentStatus = 'offline' | 'idle' | 'running' | 'blocked' | 'paused' | 'completed' | 'failed';

/**
 * Task status types
 */
export type TaskStatus =
  | 'pending'
  | 'ready'
  | 'in_progress'
  | 'in_review'
  | 'blocked'
  | 'approved'
  | 'completed'
  | 'failed'
  | 'cancelled';

/**
 * Model pricing for cost calculation (USD per 1 million tokens)
 */
const MODEL_PRICING: Record<string, number> = {
  'claude-fable-5-flash': 0.1,
  'claude-fable-5-pro': 0.5,
};

const DEFAULT_MODEL = 'claude-fable-5-flash';

/**
 * Calculate cost in USD for a given token count and model
 */
function calculateCost(tokens: number, model: string = DEFAULT_MODEL): number {
  const pricePerMillion = MODEL_PRICING[model] ?? MODEL_PRICING[DEFAULT_MODEL];
  return tokens * (pricePerMillion / 1_000_000);
}

/**
 * Role-specific simulation parameters
 */
interface RoleSimulationParams {
  minDuration: number; // seconds
  maxDuration: number; // seconds
  minTokens: number;
  maxTokens: number;
  failureRate: number; // 0.0 to 1.0
}

/**
 * Simulation parameters by role
 */
const ROLE_PARAMS: Record<AgentRole, RoleSimulationParams> = {
  researcher: {
    minDuration: 20,
    maxDuration: 60,
    minTokens: 500,
    maxTokens: 2000,
    failureRate: 0.03,
  },
  architect: {
    minDuration: 30,
    maxDuration: 90,
    minTokens: 1000,
    maxTokens: 3000,
    failureRate: 0.05,
  },
  planner: {
    minDuration: 15,
    maxDuration: 45,
    minTokens: 300,
    maxTokens: 1000,
    failureRate: 0.02,
  },
  implementor: {
    minDuration: 60,
    maxDuration: 180,
    minTokens: 2000,
    maxTokens: 5000,
    failureRate: 0.08,
  },
  reviewer: {
    minDuration: 30,
    maxDuration: 90,
    minTokens: 1000,
    maxTokens: 3000,
    failureRate: 0.05,
  },
  task_manager: {
    minDuration: 10,
    maxDuration: 30,
    minTokens: 200,
    maxTokens: 800,
    failureRate: 0.02,
  },
  account_manager: {
    minDuration: 15,
    maxDuration: 45,
    minTokens: 300,
    maxTokens: 1200,
    failureRate: 0.03,
  },
};

/**
 * AgentSimulatorService
 *
 * Simulates agent behavior for testing and demonstration purposes.
 * Creates agents, simulates task execution with realistic timing and token usage,
 * records metrics and events.
 */
export class AgentSimulatorService {
  private supabase: SupabaseClient;

  constructor(supabase?: SupabaseClient) {
    this.supabase = supabase || getServiceClient();
  }

  /**
   * Create a new agent with specified role
   *
   * @param role - Agent role (researcher/architect/planner/etc.)
   * @param metadata - Optional metadata for agent
   * @returns Agent ID or null if creation failed
   */
  async spawnAgent(
    role: AgentRole,
    metadata?: Record<string, any>
  ): Promise<string | null> {
    try {
      const now = new Date().toISOString();

      const { data, error } = await this.supabase
        .from('orchestration_agents')
        .insert({
          role,
          status: 'idle' as AgentStatus,
          tokens_consumed: 0,
          cost_usd: 0.0,
          tasks_completed: 0,
          tasks_failed: 0,
          started_at: now,
          last_heartbeat: now,
          last_activity_at: now,
          model: DEFAULT_MODEL, // Default model
          capabilities: ['file_access', 'shell'],
          metadata: metadata || {},
        })
        .select('id')
        .single();

      if (error) {
        logger.error('Failed to spawn agent', { role, error });
        return null;
      }

      const agentId = data.id;

      // Create agent_spawned event
      await this.supabase.from('orchestration_events').insert({
        agent_id: agentId,
        event_type: 'agent_spawned',
        category: 'good',
        message: `Agent spawned with role: ${role}`,
        severity: 'info',
        actor: 'system',
      });

      // Create agent_spawned metric
      await this.supabase.from('orchestration_metrics').insert({
        agent_id: agentId,
        metric_type: 'agent_spawned',
        value: 1,
        unit: 'count',
      });

      logger.info('Agent spawned', { agentId, role });
      return agentId;
    } catch (error) {
      logger.error('Exception spawning agent', { role, error });
      return null;
    }
  }

  /**
   * Update agent heartbeat timestamp
   *
   * @param agentId - UUID of the agent
   */
  async updateHeartbeat(agentId: string): Promise<void> {
    try {
      const now = new Date().toISOString();

      const { error } = await this.supabase
        .from('orchestration_agents')
        .update({
          last_heartbeat: now,
          last_activity_at: now,
        })
        .eq('id', agentId);

      if (error) {
        logger.error('Failed to update agent heartbeat', { agentId, error });
        return;
      }

      // Create heartbeat metric (optional - could be too noisy)
      await this.supabase.from('orchestration_metrics').insert({
        agent_id: agentId,
        metric_type: 'heartbeat',
        value: 1,
        unit: 'count',
      });

      logger.debug('Agent heartbeat updated', { agentId });
    } catch (error) {
      logger.error('Exception updating agent heartbeat', { agentId, error });
    }
  }

  /**
   * Simulate task execution by an agent
   *
   * @param agentId - UUID of the agent
   * @param taskId - UUID of the task
   */
  async simulateTaskExecution(
    agentId: string,
    taskId: string,
    onComplete?: (summary: {
      runId?: string;
      status: 'completed' | 'failed' | 'cancelled';
      tokensConsumed?: number;
      costUsd?: number;
      durationSeconds?: number;
    }) => Promise<void>
  ): Promise<void> {
    let heartbeatInterval: NodeJS.Timeout | null = null;

    try {
      // Get agent to determine role, model, and parameters
      const { data: agent, error: agentError } = await this.supabase
        .from('orchestration_agents')
        .select('role, model, tasks_failed')
        .eq('id', agentId)
        .single();

      if (agentError || !agent) {
        logger.error('Failed to get agent for simulation', { agentId, error: agentError });
        return;
      }

      const params = ROLE_PARAMS[agent.role as AgentRole];
      const model = (agent.model as string) || DEFAULT_MODEL;
      const startTime = new Date();

      // Update agent status to running
      await this.supabase
        .from('orchestration_agents')
        .update({
          status: 'running' as AgentStatus,
          current_task_id: taskId,
          last_activity_at: startTime.toISOString(),
          output_preview: `Starting task ${taskId} execution...`,
        })
        .eq('id', agentId);

      // Update task status to in_progress
      await this.supabase
        .from('orchestration_tasks')
        .update({
          status: 'in_progress' as TaskStatus,
          assigned_agent_id: agentId,
          started_at: startTime.toISOString(),
        })
        .eq('id', taskId);

      // Create task_started event
      await this.supabase.from('orchestration_events').insert({
        agent_id: agentId,
        task_id: taskId,
        event_type: 'task_started',
        category: 'info',
        message: `Agent started task execution`,
        severity: 'info',
        actor: 'agent',
      });

      // Create task_started metric
      await this.supabase.from('orchestration_metrics').insert({
        agent_id: agentId,
        task_id: taskId,
        metric_type: 'task_started',
        value: 1,
        unit: 'count',
      });

      // Start heartbeat loop (every 10 seconds)
      heartbeatInterval = setInterval(() => {
        this.updateHeartbeat(agentId).catch((err) => {
          logger.debug('Heartbeat update failed during simulation', { agentId, error: err });
        });
      }, 10000);

      // Simulate work duration
      const durationSeconds = this.randomBetween(params.minDuration, params.maxDuration);
      const durationMs = durationSeconds * 1000;

      logger.info('Simulating task execution', {
        agentId,
        taskId,
        role: agent.role,
        durationSeconds,
        model,
      });

      // Wait for simulated duration
      await this.sleep(durationMs);

      // Stop heartbeat loop
      if (heartbeatInterval) {
        clearInterval(heartbeatInterval);
        heartbeatInterval = null;
      }

      // Generate token consumption
      const tokensConsumed = Math.floor(
        this.randomBetween(params.minTokens, params.maxTokens)
      );

      // Determine if task fails based on role's failure rate
      const failed = Math.random() < params.failureRate;

      const endTime = new Date();
      const actualDurationSeconds = Math.floor((endTime.getTime() - startTime.getTime()) / 1000);
      const actualDurationMinutes = Math.max(1, Math.floor(actualDurationSeconds / 60));
      const tokensPerMinute = tokensConsumed / actualDurationMinutes;

      if (failed) {
        // Task failed
        await this.supabase
          .from('orchestration_tasks')
          .update({
            status: 'failed' as TaskStatus,
            completed_at: endTime.toISOString(),
            actual_duration_minutes: actualDurationMinutes,
          })
          .eq('id', taskId);

        await this.supabase
          .from('orchestration_agents')
          .update({
            status: 'idle' as AgentStatus,
            current_task_id: null,
            tasks_failed: agent.tasks_failed + 1,
            tokens_per_minute: tokensPerMinute,
            output_preview: `Task failed after ${actualDurationSeconds}s`,
            last_activity_at: endTime.toISOString(),
          })
          .eq('id', agentId);

        // Create task_failed event
        await this.supabase.from('orchestration_events').insert({
          agent_id: agentId,
          task_id: taskId,
          event_type: 'task_failed',
          category: 'bad',
          message: `Task execution failed after ${actualDurationSeconds}s`,
          severity: 'error',
          actor: 'agent',
          metadata: { duration_seconds: actualDurationSeconds, tokens_consumed: tokensConsumed },
        });

        // Create task_failed metric
        await this.supabase.from('orchestration_metrics').insert({
          agent_id: agentId,
          task_id: taskId,
          metric_type: 'task_failed',
          value: 1,
          unit: 'count',
        });

        logger.warn('Task execution failed (simulated)', { agentId, taskId, actualDurationSeconds });

        if (onComplete) {
          try {
            await onComplete({
              status: 'failed',
              tokensConsumed,
              durationSeconds: actualDurationSeconds,
            });
          } catch (releaseErr) {
            logger.error('WorkRegistry release failed (simulated)', {
              agentId,
              taskId,
              error: releaseErr,
            });
          }
        }
      } else {
        // Task completed successfully
        await this.supabase
          .from('orchestration_tasks')
          .update({
            status: 'completed' as TaskStatus,
            completed_at: endTime.toISOString(),
            actual_duration_minutes: actualDurationMinutes,
            progress_percent: 100,
          })
          .eq('id', taskId);

        // Get current agent metrics
        const { data: currentAgent } = await this.supabase
          .from('orchestration_agents')
          .select('tokens_consumed, tasks_completed, cost_usd')
          .eq('id', agentId)
          .single();

        const newTokensConsumed = (currentAgent?.tokens_consumed || 0) + tokensConsumed;
        const newTasksCompleted = (currentAgent?.tasks_completed || 0) + 1;
        const taskCost = calculateCost(tokensConsumed, model);
        const newCostUsd = (currentAgent?.cost_usd || 0) + taskCost;

        await this.supabase
          .from('orchestration_agents')
          .update({
            status: 'idle' as AgentStatus,
            current_task_id: null,
            tokens_consumed: newTokensConsumed,
            tokens_per_minute: tokensPerMinute,
            tasks_completed: newTasksCompleted,
            cost_usd: newCostUsd,
            output_preview: `Completed task ${taskId} in ${actualDurationSeconds}s using ${tokensConsumed} tokens`,
            last_activity_at: endTime.toISOString(),
          })
          .eq('id', agentId);

        // Create task_completed event
        await this.supabase.from('orchestration_events').insert({
          agent_id: agentId,
          task_id: taskId,
          event_type: 'task_completed',
          category: 'good',
          message: `Task completed successfully in ${actualDurationSeconds}s`,
          severity: 'info',
          actor: 'agent',
          metadata: {
            duration_seconds: actualDurationSeconds,
            tokens_consumed: tokensConsumed,
            cost_usd: taskCost,
            model,
          },
        });

        // Create metrics
        await this.supabase.from('orchestration_metrics').insert([
          {
            agent_id: agentId,
            task_id: taskId,
            metric_type: 'task_completed',
            value: 1,
            unit: 'count',
          },
          {
            agent_id: agentId,
            task_id: taskId,
            metric_type: 'token_usage',
            value: tokensConsumed,
            unit: 'tokens',
          },
          {
            agent_id: agentId,
            task_id: taskId,
            metric_type: 'duration',
            value: actualDurationSeconds,
            unit: 'seconds',
          },
          {
            agent_id: agentId,
            task_id: taskId,
            metric_type: 'cost_incurred',
            value: taskCost,
            unit: 'usd',
          },
        ]);

        logger.info('Task execution completed', {
          agentId,
          taskId,
          actualDurationSeconds,
          tokensConsumed,
          costUsd: taskCost,
          model,
        });

        if (onComplete) {
          try {
            await onComplete({
              status: 'completed',
              tokensConsumed,
              costUsd: taskCost,
              durationSeconds: actualDurationSeconds,
            });
          } catch (releaseErr) {
            logger.error('WorkRegistry release failed (simulated)', {
              agentId,
              taskId,
              error: releaseErr,
            });
          }
        }
      }
    } catch (error) {
      logger.error('Exception simulating task execution', { agentId, taskId, error });

      if (onComplete) {
        try {
          await onComplete({ status: 'cancelled' });
        } catch (releaseErr) {
          logger.error('WorkRegistry release failed (simulated, exception path)', {
            agentId,
            taskId,
            error: releaseErr,
          });
        }
      }
    } finally {
      if (heartbeatInterval) {
        clearInterval(heartbeatInterval);
      }
    }
  }

  /**
   * Kill an agent (set status to offline)
   *
   * @param agentId - UUID of the agent
   */
  async killAgent(agentId: string): Promise<void> {
    try {
      const now = new Date().toISOString();

      const { error } = await this.supabase
        .from('orchestration_agents')
        .update({
          status: 'offline' as AgentStatus,
          current_task_id: null,
          last_activity_at: now,
        })
        .eq('id', agentId);

      if (error) {
        logger.error('Failed to kill agent', { agentId, error });
        return;
      }

      // Create agent_killed event
      await this.supabase.from('orchestration_events').insert({
        agent_id: agentId,
        event_type: 'agent_killed',
        category: 'warn',
        message: `Agent has been terminated`,
        severity: 'warning',
        actor: 'system',
      });

      // Create agent_killed metric
      await this.supabase.from('orchestration_metrics').insert({
        agent_id: agentId,
        metric_type: 'agent_killed',
        value: 1,
        unit: 'count',
      });

      logger.info('Agent killed', { agentId });
    } catch (error) {
      logger.error('Exception killing agent', { agentId, error });
    }
  }

  /**
   * Helper: Generate random number between min and max
   */
  private randomBetween(min: number, max: number): number {
    return Math.random() * (max - min) + min;
  }

  /**
   * Helper: Sleep for specified milliseconds
   */
  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}

// Export singleton instance
export const agentSimulator = new AgentSimulatorService();

export default AgentSimulatorService;
