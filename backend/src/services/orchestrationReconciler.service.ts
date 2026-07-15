import { getServiceClient } from '../config/db';
import { logger } from '../utils/logger';

/**
 * ReconcileReport — returned by reconcileState() and surfaced via
 * GET /system/status so the dashboard can show when state was last repaired.
 */
export interface ReconcileReport {
  orphans_recovered: number;
  tasks_reset: number;
  in_review_reset: number;
  runs_failed: number;
  ran_at: string;
}

// 60 seconds — matches the heartbeat interval used by the simulator (10s)
// with enough slack that a single missed heartbeat doesn't trigger recovery.
const HEARTBEAT_STALE_SECONDS = 60;

/**
 * orchestrationReconcilerService
 *
 * Read-only-ish state repair invoked from the observe side of the orchestration
 * API (GET /system/status). It is the GaoPulse analog of Hive's
 * `reconcile_commands()`: a single entrypoint that fixes orphaned agents,
 * drains stalled tasks, and reaps running `orchestration_runs` whose agent has
 * gone away — before the dashboard reads the resulting state.
 *
 * Why this is safe to run on every status poll:
 *   - each phase is idempotent (the UPDATE predicates match only already-broken
 *     rows; running them twice is a no-op);
 *   - event emission is rate-limited per agent via `metadata.last_recovered_at`
 *     so a perpetually orphaned agent doesn't spam the event log;
 *   - it never spawns work — it only ever resets state toward 'idle'/'ready'/
 *     'failed'.
 *
 * `reconcileState` IS allowed to write (recovery rows + events) — but the
 * write isrepair-shaped, not work-shaped, so it is invoked from the observe
 * router rather than the work router. The observe/command split is enforced at
 * the route layer (see orchestrationRoutes.ts).
 */
export class OrchestrationReconcilerService {
  /**
   * Repair orphaned agents, drain stalled tasks, and fail orphaned runs.
   *
   * Returns counts for the dashboard. Each sub-operation is best-effort: a
   * failure in one phase does not abort the others, and a failure in any
   * phase logs but does not throw — the dashboard still gets a status payload.
   */
  async reconcileState(): Promise<ReconcileReport> {
    const ranAt = new Date().toISOString();
    const staleBefore = new Date(Date.now() - HEARTBEAT_STALE_SECONDS * 1000).toISOString();

    const { orphans_recovered } = await this.recoverOrphanedAgents(staleBefore);
    const { tasks_reset, in_review_reset } = await this.drainStalledTasks();
    const { runs_failed } = await this.failOrphanedRuns();

    if (orphans_recovered > 0 || tasks_reset > 0 || runs_failed > 0) {
      logger.info('Orchestration reconcile completed', {
        orphans_recovered,
        tasks_reset,
        in_review_reset,
        runs_failed,
        ran_at: ranAt,
      });
    }

    return {
      orphans_recovered,
      tasks_reset,
      in_review_reset,
      runs_failed,
      ran_at: ranAt,
    };
  }

  /**
   * Recover agents whose `status='running'` but whose heartbeat is stale.
   * Marks them back to `'idle'` and emits an `agent_idle` event (the closest
   * existing event_type — `agent_recovered` is not in the schema's enum).
   *
   * Idempotency: each agent's `metadata.last_recovered_at` is stamped; we skip
   * emitting a new event if one was emitted in the last hour for that agent,
   * so a perpetually orphaned agent doesn't spam the event log on every poll.
   */
  private async recoverOrphanedAgents(staleBefore: string): Promise<{ orphans_recovered: number }> {
    const supabase = getServiceClient();

    // Fetch candidates first so we can stamp metadata + emit events per agent.
    const { data: orphans, error } = await supabase
      .from('orchestration_agents')
      .select('id, metadata')
      .eq('status', 'running')
      .lt('last_heartbeat', staleBefore);

    if (error) {
      logger.error('Reconcile: failed to fetch orphaned agents', { error });
      return { orphans_recovered: 0 };
    }
    if (!orphans || orphans.length === 0) {
      return { orphans_recovered: 0 };
    }

    const now = Date.now();
    const oneHourMs = 60 * 60 * 1000;
    let recovered = 0;

    for (const agent of orphans) {
      const meta = (agent.metadata || {}) as Record<string, unknown>;
      const lastRecoveredAt = typeof meta.last_recovered_at === 'string' ? Date.parse(meta.last_recovered_at) : NaN;
      const recentlyRecovered = !Number.isNaN(lastRecoveredAt) && now - lastRecoveredAt < oneHourMs;

      const { error: updateError } = await supabase
        .from('orchestration_agents')
        .update({
          status: 'idle',
          current_task_id: null,
          last_activity_at: new Date().toISOString(),
          metadata: { ...meta, last_recovered_at: new Date().toISOString() },
        })
        .eq('id', agent.id);

      if (updateError) {
        logger.error('Reconcile: failed to recover orphaned agent', {
          agentId: agent.id,
          error: updateError,
        });
        continue;
      }

      recovered++;

      if (recentlyRecovered) {
        // Already emitted within the last hour — don't spam the event log.
        continue;
      }

      const { error: eventError } = await supabase.from('orchestration_events').insert({
        agent_id: agent.id,
        event_type: 'agent_idle',
        category: 'warn',
        message: 'Agent recovered by reconciler: stale heartbeat while running',
        severity: 'warning',
        actor: 'system',
        metadata: { recovered_by: 'reconciler' },
      });

      if (eventError) {
        logger.debug('Reconcile: failed to insert agent_idle event', {
          agentId: agent.id,
          error: eventError,
        });
      }
    }

    return { orphans_recovered: recovered };
  }

  /**
   * Drain tasks stuck in `'in_progress'` or `'in_review'` whose assigned agent
   * is now offline or failed. Resets them to `'ready'` so another agent can
   * pick them up. Emits a `task_resumed` event (closest existing event_type —
   * `task_reset` is not in the schema's enum).
   *
   * `in_review` is included because PR-C will introduce it as a real state.
   * PR-A handles it from day one so the reconciler doesn't need to be touched
   * again when review lands.
   */
  private async drainStalledTasks(): Promise<{ tasks_reset: number; in_review_reset: number }> {
    const supabase = getServiceClient();

    // Join equivalent: tasks in flight whose agent is offline/failed.
    const { data: stalled, error } = await supabase
      .from('orchestration_tasks')
      .select('id, assigned_agent_id, status')
      .in('status', ['in_progress', 'in_review'])
      .not('assigned_agent_id', 'is', null);

    if (error) {
      logger.error('Reconcile: failed to fetch stalled tasks', { error });
      return { tasks_reset: 0, in_review_reset: 0 };
    }

    if (!stalled || stalled.length === 0) {
      return { tasks_reset: 0, in_review_reset: 0 };
    }

    // Fetch the agent statuses for those assignments.
    const agentIds = Array.from(
      new Set(stalled.map((t) => t.assigned_agent_id).filter(Boolean) as string[])
    );
    const { data: agents, error: agentsError } = await supabase
      .from('orchestration_agents')
      .select('id, status')
      .in('id', agentIds);

    if (agentsError) {
      logger.error('Reconcile: failed to fetch agents for stalled tasks', { error: agentsError });
      return { tasks_reset: 0, in_review_reset: 0 };
    }

    const deadAgentIds = new Set(
      (agents || [])
        .filter((a) => a.status === 'offline' || a.status === 'failed')
        .map((a) => a.id)
    );

    if (deadAgentIds.size === 0) {
      return { tasks_reset: 0, in_review_reset: 0 };
    }

    const stalledToReset = stalled.filter((t) => deadAgentIds.has(t.assigned_agent_id as string));
    let inReviewReset = 0;

    for (const task of stalledToReset) {
      const { error: updateError } = await supabase
        .from('orchestration_tasks')
        .update({
          status: 'ready',
          assigned_agent_id: null,
        })
        .eq('id', task.id);

      if (updateError) {
        logger.error('Reconcile: failed to reset stalled task', {
          taskId: task.id,
          error: updateError,
        });
        continue;
      }

      if (task.status === 'in_review') {
        inReviewReset++;
      }

      await supabase.from('orchestration_events').insert({
        task_id: task.id,
        event_type: 'task_resumed',
        category: 'warn',
        message: 'Task reset by reconciler: assigned agent offline/failed',
        severity: 'warning',
        actor: 'system',
        metadata: { reset_by: 'reconciler', previous_status: task.status },
      });
    }

    return {
      tasks_reset: stalledToReset.length,
      in_review_reset: inReviewReset,
    };
  }

  /**
   * Fail `orchestration_runs` left in `'running'` whose agent is offline or
   * failed. This reaps the work-registry rows left behind when a backend
   * process dies mid-simulation; without it, `workRegistry.tryClaim` would
   * keep rejecting new attempts on the same task forever (because the old
   * `running` row never cleared).
   */
  private async failOrphanedRuns(): Promise<{ runs_failed: number }> {
    const supabase = getServiceClient();

    const { data: runs, error } = await supabase
      .from('orchestration_runs')
      .select('id, task_id, agent_id')
      .eq('status', 'running');

    if (error) {
      logger.error('Reconcile: failed to fetch running runs', { error });
      return { runs_failed: 0 };
    }

    if (!runs || runs.length === 0) {
      return { runs_failed: 0 };
    }

    const agentIds = Array.from(
      new Set(runs.map((r) => r.agent_id).filter(Boolean) as string[])
    );

    // Also include agents whose heartbeat is stale — they may not yet be
    // marked offline but the simulation is effectively dead.
    const staleBefore = new Date(Date.now() - HEARTBEAT_STALE_SECONDS * 1000).toISOString();
    const { data: agents, error: agentsError } = await supabase
      .from('orchestration_agents')
      .select('id, status, last_heartbeat')
      .in('id', agentIds);

    if (agentsError) {
      logger.error('Reconcile: failed to fetch agents for running runs', { error: agentsError });
      return { runs_failed: 0 };
    }

    const deadAgentIds = new Set(
      (agents || [])
        .filter(
          (a) => a.status === 'offline' || a.status === 'failed' || (a.last_heartbeat && a.last_heartbeat < staleBefore)
        )
        .map((a) => a.id)
    );

    if (deadAgentIds.size === 0) {
      return { runs_failed: 0 };
    }

    const runsToFail = runs.filter((r) => deadAgentIds.has(r.agent_id as string));
    let failed = 0;

    for (const run of runsToFail) {
      const { error: updateError } = await supabase
        .from('orchestration_runs')
        .update({
          status: 'failed',
          completed_at: new Date().toISOString(),
          output_summary: 'Reconciler: agent offline mid-run',
          stderr: 'Run failed by reconciler: agent went offline/failed',
        })
        .eq('id', run.id);

      if (updateError) {
        logger.error('Reconcile: failed to fail orphaned run', { runId: run.id, error: updateError });
        continue;
      }

      failed++;
    }

    return { runs_failed: failed };
  }
}

// Export singleton instance — one reconciler per process is sufficient.
export const orchestrationReconciler = new OrchestrationReconcilerService();

export default OrchestrationReconcilerService;
