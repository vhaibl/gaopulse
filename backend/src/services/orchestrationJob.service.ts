import { SupabaseClient } from '@supabase/supabase-js';
import { logger } from '../utils/logger';

/**
 * Orchestration job status types
 */
export type OrchestrationStatus = 'pending' | 'running' | 'completed' | 'partial' | 'failed';

/**
 * Orchestration job data structure
 */
export interface OrchestrationJob {
  id: string;
  project_id: string;
  status: OrchestrationStatus;
  total_repositories: number;
  successful: number;
  failed: number;
  rate_limited: number;
  skipped: number;
  job_ids: string[];
  result: any | null;
  error_message: string | null;
  created_at: string;
  started_at: string | null;
  completed_at: string | null;
}

/**
 * Data for updating orchestration job
 */
export interface OrchestrationJobUpdate {
  status?: OrchestrationStatus;
  successful?: number;
  failed?: number;
  rate_limited?: number;
  skipped?: number;
  job_ids?: string[];
  result?: any;
  error_message?: string | null;
  started_at?: string;
  completed_at?: string;
}

/**
 * Aggregated results from repository syncs
 */
export interface OrchestrationResults {
  totalRepositories: number;
  successful: number;
  failed: number;
  rateLimited: number;
  skipped: number;
  repositories: Array<{
    repositoryId: string;
    displayName: string;
    status: 'success' | 'failed' | 'rate_limited' | 'skipped';
    error?: string;
    jobIds?: string[];
  }>;
  summary: string;
}

/**
 * OrchestrationJobService
 *
 * Manages orchestration jobs for project-level repository synchronization.
 * Tracks parallel sync operations across multiple repositories within a project.
 */
export class OrchestrationJobService {
  constructor(private supabase: SupabaseClient) {}

  /**
   * Create a new orchestration job
   *
   * @param projectId - UUID of the project
   * @param totalRepositories - Total number of repositories to sync
   * @returns Job ID or null if creation failed
   */
  async createOrchestrationJob(
    projectId: string,
    totalRepositories: number
  ): Promise<string | null> {
    try {
      const { data, error } = await this.supabase
        .from('orchestration_jobs')
        .insert({
          project_id: projectId,
          status: 'pending' as OrchestrationStatus,
          total_repositories: totalRepositories,
          successful: 0,
          failed: 0,
          rate_limited: 0,
          skipped: 0,
          job_ids: [],
          result: null,
        })
        .select('id')
        .single();

      if (error) {
        logger.error('Failed to create orchestration job', {
          projectId,
          totalRepositories,
          error,
        });
        return null;
      }

      logger.info('Created orchestration job', {
        jobId: data.id,
        projectId,
        totalRepositories,
      });

      return data.id;
    } catch (error) {
      logger.error('Exception creating orchestration job', {
        projectId,
        totalRepositories,
        error,
      });
      return null;
    }
  }

  /**
   * Update orchestration job with status and results
   *
   * @param jobId - UUID of the orchestration job
   * @param status - New status
   * @param results - Optional aggregated results from sync operations
   */
  async updateOrchestrationJobStatus(
    jobId: string,
    status: OrchestrationStatus,
    results?: OrchestrationResults
  ): Promise<void> {
    try {
      const updates: OrchestrationJobUpdate = {
        status,
      };

      // Set timestamps based on status
      if (status === 'running') {
        updates.started_at = new Date().toISOString();
      } else if (status === 'completed' || status === 'partial' || status === 'failed') {
        updates.completed_at = new Date().toISOString();
      }

      // Update counters and results if provided
      if (results) {
        updates.successful = results.successful;
        updates.failed = results.failed;
        updates.rate_limited = results.rateLimited;
        updates.skipped = results.skipped;
        updates.result = results;

        // Extract job IDs from repository results
        const jobIds = results.repositories
          .flatMap(repo => repo.jobIds || [])
          .filter(Boolean);

        if (jobIds.length > 0) {
          updates.job_ids = jobIds;
        }
      }

      const { error } = await this.supabase
        .from('orchestration_jobs')
        .update(updates)
        .eq('id', jobId);

      if (error) {
        logger.error('Failed to update orchestration job', {
          jobId,
          status,
          error,
        });
        return;
      }

      logger.info('Updated orchestration job', {
        jobId,
        status,
        successful: results?.successful,
        failed: results?.failed,
        rateLimited: results?.rateLimited,
        skipped: results?.skipped,
      });
    } catch (error) {
      logger.error('Exception updating orchestration job', {
        jobId,
        status,
        error,
      });
    }
  }

  /**
   * Get orchestration job by ID
   *
   * @param jobId - UUID of the orchestration job
   * @returns Orchestration job data or null if not found
   */
  async getOrchestrationJob(jobId: string): Promise<OrchestrationJob | null> {
    try {
      const { data, error } = await this.supabase
        .from('orchestration_jobs')
        .select('*')
        .eq('id', jobId)
        .single();

      if (error) {
        logger.error('Failed to get orchestration job', { jobId, error });
        return null;
      }

      return data as OrchestrationJob;
    } catch (error) {
      logger.error('Exception getting orchestration job', { jobId, error });
      return null;
    }
  }

  /**
   * Get all orchestration jobs for a project
   *
   * @param projectId - UUID of the project
   * @param options - Optional filters and pagination
   * @returns Array of orchestration jobs
   */
  async getProjectOrchestrationJobs(
    projectId: string,
    options: {
      status?: OrchestrationStatus;
      limit?: number;
      offset?: number;
    } = {}
  ): Promise<OrchestrationJob[]> {
    try {
      let query = this.supabase
        .from('orchestration_jobs')
        .select('*')
        .eq('project_id', projectId)
        .order('created_at', { ascending: false });

      // Apply status filter if provided
      if (options.status) {
        query = query.eq('status', options.status);
      }

      // Apply pagination
      if (options.limit) {
        query = query.limit(options.limit);
      }
      if (options.offset) {
        query = query.range(options.offset, options.offset + (options.limit || 10) - 1);
      }

      const { data, error } = await query;

      if (error) {
        logger.error('Failed to get project orchestration jobs', {
          projectId,
          error,
        });
        return [];
      }

      return (data as OrchestrationJob[]) || [];
    } catch (error) {
      logger.error('Exception getting project orchestration jobs', {
        projectId,
        error,
      });
      return [];
    }
  }

  /**
   * Get active orchestration jobs for a project
   *
   * @param projectId - UUID of the project
   * @returns Array of active (pending or running) orchestration jobs
   */
  async getActiveOrchestrationJobs(projectId: string): Promise<OrchestrationJob[]> {
    try {
      const { data, error } = await this.supabase
        .from('orchestration_jobs')
        .select('*')
        .eq('project_id', projectId)
        .in('status', ['pending', 'running'])
        .order('created_at', { ascending: false });

      if (error) {
        logger.error('Failed to get active orchestration jobs', {
          projectId,
          error,
        });
        return [];
      }

      return (data as OrchestrationJob[]) || [];
    } catch (error) {
      logger.error('Exception getting active orchestration jobs', {
        projectId,
        error,
      });
      return [];
    }
  }

  /**
   * Mark orchestration job as failed with error message
   *
   * @param jobId - UUID of the orchestration job
   * @param errorMessage - Error description
   */
  async markOrchestrationJobFailed(
    jobId: string,
    errorMessage: string
  ): Promise<void> {
    try {
      const { error } = await this.supabase
        .from('orchestration_jobs')
        .update({
          status: 'failed' as OrchestrationStatus,
          error_message: errorMessage,
          completed_at: new Date().toISOString(),
        })
        .eq('id', jobId);

      if (error) {
        logger.error('Failed to mark orchestration job as failed', {
          jobId,
          error,
        });
        return;
      }

      logger.info('Marked orchestration job as failed', {
        jobId,
        errorMessage,
      });
    } catch (error) {
      logger.error('Exception marking orchestration job as failed', {
        jobId,
        error,
      });
    }
  }

  /**
   * Delete old completed orchestration jobs
   * Useful for cleanup to prevent database bloat
   *
   * @param projectId - UUID of the project
   * @param olderThanDays - Delete jobs older than this many days (default: 30)
   * @returns Number of jobs deleted
   */
  async cleanupOldJobs(
    projectId: string,
    olderThanDays: number = 30
  ): Promise<number> {
    try {
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - olderThanDays);

      const { data, error } = await this.supabase
        .from('orchestration_jobs')
        .delete()
        .eq('project_id', projectId)
        .in('status', ['completed', 'partial', 'failed'])
        .lt('completed_at', cutoffDate.toISOString())
        .select('id');

      if (error) {
        logger.error('Failed to cleanup old orchestration jobs', {
          projectId,
          olderThanDays,
          error,
        });
        return 0;
      }

      const deletedCount = data?.length || 0;

      logger.info('Cleaned up old orchestration jobs', {
        projectId,
        olderThanDays,
        deletedCount,
      });

      return deletedCount;
    } catch (error) {
      logger.error('Exception cleaning up old orchestration jobs', {
        projectId,
        olderThanDays,
        error,
      });
      return 0;
    }
  }
}

export default OrchestrationJobService;
