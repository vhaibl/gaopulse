/**
 * Example usage of SyncOrchestrator service
 * 
 * This file demonstrates how to use the SyncOrchestrator to sync
 * multiple repositories in parallel.
 */

import { SyncOrchestrator } from '../syncOrchestrator.service';
import { getUserClient } from '../../config/db';

// Example 1: Basic project sync
async function example1_basicSync() {
  const supabase = getUserClient('user-jwt-token');
  const orchestrator = new SyncOrchestrator(supabase);
  
  const result = await orchestrator.syncProjectRepositories('project-uuid');
  
  console.log(`Status: ${result.status}`);
  console.log(`Summary: ${result.summary}`);
  console.log(`Duration: ${result.totalDuration}ms`);
  
  // Check individual repository results
  result.repositories.forEach(repo => {
    console.log(`- ${repo.displayName}: ${repo.status}`);
    if (repo.error) {
      console.log(`  Error: ${repo.error}`);
    }
  });
}

// Example 2: Sync specific repositories only
async function example2_selectiveSync() {
  const supabase = getUserClient('user-jwt-token');
  const orchestrator = new SyncOrchestrator(supabase);
  
  const result = await orchestrator.syncProjectRepositories('project-uuid', {
    repositoryIds: ['repo-1-uuid', 'repo-2-uuid'],
    syncType: 'issues', // Only sync issues, not PRs
  });
  
  console.log(result.summary);
}

// Example 3: Force sync with rate limit check
async function example3_forceSync() {
  const supabase = getUserClient('user-jwt-token');
  const orchestrator = new SyncOrchestrator(supabase);
  
  const result = await orchestrator.syncProjectRepositories('project-uuid', {
    force: true, // Force sync even if cache is fresh
    state: 'open', // Only sync open issues/PRs
  });
  
  console.log(`Synced ${result.successful} repositories`);
  console.log(`Failed: ${result.failed}, Rate limited: ${result.rateLimited}`);
}

// Example 4: Pre-check rate limits before syncing
async function example4_rateLimitCheck() {
  const supabase = getUserClient('user-jwt-token');
  const orchestrator = new SyncOrchestrator(supabase);
  
  // First, get repositories
  const { data: repos } = await supabase
    .from('repositories')
    .select('*')
    .eq('project_id', 'project-uuid')
    .eq('is_validated', true);
  
  if (!repos) return;
  
  // Check rate limits
  const check = await orchestrator.checkProjectRateLimits(repos);
  
  console.log(`Can proceed: ${check.canProceed}`);
  console.log(`Blocked: ${check.blockedCount} repositories`);
  
  // Show details per repository
  check.repositories.forEach(repo => {
    if (!repo.allowed) {
      console.log(`- ${repo.displayName}: BLOCKED`);
      console.log(`  Reason: ${repo.reason}`);
      console.log(`  Reset at: ${repo.resetAt}`);
    }
  });
  
  // Only proceed if allowed
  if (check.canProceed) {
    const result = await orchestrator.syncProjectRepositories('project-uuid');
    console.log(result.summary);
  }
}

// Example 5: Error classification
async function example5_errorHandling() {
  const supabase = getUserClient('user-jwt-token');
  const orchestrator = new SyncOrchestrator(supabase);
  
  try {
    const result = await orchestrator.syncProjectRepositories('project-uuid');
    
    // Check for failed repositories
    const failed = result.repositories.filter(r => r.status === 'failed');
    
    failed.forEach(repo => {
      // Classify the error
      const classified = orchestrator.classifyError(new Error(repo.error));
      
      console.log(`Repository: ${repo.displayName}`);
      console.log(`Error type: ${classified.type}`);
      console.log(`Recoverable: ${classified.recoverable}`);
      
      if (classified.recoverable) {
        console.log('→ Can retry this sync later');
      } else {
        console.log('→ Requires manual intervention');
      }
    });
  } catch (error) {
    console.error('Orchestration failed:', error);
  }
}

// Example 6: Monitor orchestration job status
async function example6_jobTracking() {
  const supabase = getUserClient('user-jwt-token');
  const orchestrator = new SyncOrchestrator(supabase);
  
  // Start sync
  const result = await orchestrator.syncProjectRepositories('project-uuid');
  
  console.log(`Job ID: ${result.orchestrationJobId}`);
  
  // Later, query job status from database
  const { data: job } = await supabase
    .from('orchestration_jobs')
    .select('*')
    .eq('id', result.orchestrationJobId)
    .single();
  
  if (job) {
    console.log(`Job status: ${job.status}`);
    console.log(`Started: ${job.started_at}`);
    console.log(`Completed: ${job.completed_at}`);
    console.log(`Results:`, job.result);
  }
}

// Example 7: Handling partial success
async function example7_partialSuccess() {
  const supabase = getUserClient('user-jwt-token');
  const orchestrator = new SyncOrchestrator(supabase);
  
  const result = await orchestrator.syncProjectRepositories('project-uuid');
  
  if (result.status === 'partial') {
    console.log('⚠️  Partial success');
    console.log(`✓ ${result.successful} succeeded`);
    console.log(`✗ ${result.failed} failed`);
    console.log(`⏸ ${result.rateLimited} rate limited`);
    
    // Show which ones succeeded
    const successful = result.repositories.filter(r => r.status === 'success');
    console.log('\nSuccessful syncs:');
    successful.forEach(repo => {
      console.log(`- ${repo.displayName}`);
      if (repo.issues) {
        console.log(`  Issues: ${repo.issues.synced} synced, ${repo.issues.cached} cached`);
      }
      if (repo.pullRequests) {
        console.log(`  PRs: ${repo.pullRequests.synced} synced, ${repo.pullRequests.cached} cached`);
      }
    });
    
    // Show which ones failed
    const failed = result.repositories.filter(r => r.status === 'failed' || r.status === 'rate_limited');
    console.log('\nFailed syncs:');
    failed.forEach(repo => {
      console.log(`- ${repo.displayName}: ${repo.error}`);
    });
  }
}

export {
  example1_basicSync,
  example2_selectiveSync,
  example3_forceSync,
  example4_rateLimitCheck,
  example5_errorHandling,
  example6_jobTracking,
  example7_partialSuccess,
};
