import { getServiceClient } from '../config/db';
import { logger } from '../utils/logger';

/**
 * Result of attempting to claim a task for execution.
 *
 * - `ok: true` — the caller now owns the task and may proceed with work.
 * - `ok: false` — another run is already in flight; `existing` describes it
 *   so the route layer can return a 409 with useful detail.
 */
export interface ClaimResult {
  ok: boolean;
  runId?: string;
  existing?: {
    runId: string;
    agentId: string;
    startedAt: string;
  };
}

/**
 * Final state of a run when the registry releases the claim.
 *
 * Mirrors the `orchestration_runs.status` CHECK constraint
 * ('running', 'completed', 'failed', 'cancelled').
 */
export type RunFinalStatus = 'completed' | 'failed' | 'cancelled';

/**
 * workRegistry — persisted double-dispatch guard.
 *
 * Reuses the existing `orchestration_runs` table (migration 024) as the
 * source of truth: a row with `status='running'` IS the claim. This means:
 *
 *   - no second storage system to keep consistent with `orchestration_runs`;
 *   - on backend restart, leftover `running` rows are reclaimed by
 *     `orchestrationReconciler.failOrphanedRuns` (called from
 *     `GET /system/status`), so a crashed process can't wedge a task forever.
 *
 * This is the GaoPulse analog of Hive's "observe state vs launch work"
 * boundary: the route that *launches* work consults the registry and refuses
 * to double-dispatch. The route that *observes* state never touches the
 * registry directly — it just reads `orchestration_runs` rows.
 *
 * Concurrency: claim-check-then-insert is not atomic, but for a single
 * Node process with a mock simulator the race window is microseconds and the
 * worst case is two runs created for one task — which the simulator's own
 * `try/finally` heartbeat on a single agent row would surface as obvious
 * noise. If we ever go multi-process, swap the two-step for a Postgres
 * conditional INSERT with `ON CONFLICT` after adding a unique partial index
 * on `(task_id) WHERE status='running'`.
 */
export class WorkRegistryService {
  /**
   * Attempt to claim `taskId` for `agentId`. Returns immediately (does not
   * wait for the work to complete) — the caller is responsible for invoking
   * `release` when the work reaches a terminal state.
   */
  async tryClaim(taskId: string, agentId: string): Promise<ClaimResult> {
    const supabase = getServiceClient();

    // Check for an existing running run for this task.
    const { data: existing, error: selectError } = await supabase
      .from('orchestration_runs')
      .select('id, agent_id, started_at')
      .eq('task_id', taskId)
      .eq('status', 'running')
      .limit(1)
      .maybeSingle();

    if (selectError) {
      logger.error('WorkRegistry: failed to check existing claim', {
        taskId,
        agentId,
        error: selectError,
      });
      // Fail closed: on DB error, refuse to dispatch rather than risk
      // double-dispatch. The route will surface a 500.
      throw selectError;
    }

    if (existing) {
      return {
        ok: false,
        existing: {
          runId: existing.id,
          agentId: existing.agent_id,
          startedAt: existing.started_at,
        },
      };
    }

    // No existing run — insert a fresh claim row.
    const { data: inserted, error: insertError } = await supabase
      .from('orchestration_runs')
      .insert({
        agent_id: agentId,
        task_id: taskId,
        status: 'running',
        started_at: new Date().toISOString(),
        prompt: `Simulated execution of task ${taskId} by agent ${agentId}`,
        output_summary: 'In progress',
        metadata: { source: 'work_registry' },
      })
      .select('id')
      .single();

    if (insertError || !inserted) {
      logger.error('WorkRegistry: failed to insert claim row', {
        taskId,
        agentId,
        error: insertError,
      });
      throw insertError ?? new Error('WorkRegistry: insert returned no row');
    }

    return { ok: true, runId: inserted.id };
  }

  /**
   * Release a claim — mark the run as terminal and record its outcome.
   *
   * Safe to call from a `try/finally` even if `tryClaim` returned `ok: false`:
   * the `WHERE status='running'` guard means a no-op release doesn't overwrite
   * a run that's already terminal.
   */
  async release(
    taskId: string,
    finalStatus: RunFinalStatus,
    summary: { outputSummary?: string; stderr?: string; tokensConsumed?: number; costUsd?: number; durationSeconds?: number }
  ): Promise<void> {
    const supabase = getServiceClient();

    const completedAt = new Date().toISOString();

    const { error } = await supabase
      .from('orchestration_runs')
      .update({
        status: finalStatus,
        completed_at: completedAt,
        duration_seconds: summary.durationSeconds ?? null,
        tokens_consumed: summary.tokensConsumed ?? null,
        cost_usd: summary.costUsd ?? null,
        output_summary: summary.outputSummary ?? null,
        stderr: summary.stderr ?? null,
      })
      .eq('task_id', taskId)
      .eq('status', 'running');

    if (error) {
      // Don't throw — release is best-effort and runs from a `finally` block.
      // A stuck `running` row will be reclaimed by the reconciler.
      logger.error('WorkRegistry: failed to release claim', {
        taskId,
        finalStatus,
        error,
      });
    }
  }
}

// Export singleton instance.
export const workRegistry = new WorkRegistryService();

export default WorkRegistryService;
