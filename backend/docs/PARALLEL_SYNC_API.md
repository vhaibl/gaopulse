# Parallel Sync API Documentation

## Overview

The Parallel Sync API enables simultaneous synchronization of multiple repositories within a project, significantly reducing sync time compared to sequential synchronization.

**Key Features:**
- Parallel execution with Promise.allSettled (partial success support)
- Pre-flight rate limit checking
- Comprehensive error classification
- Job tracking with detailed status
- Result aggregation

## Endpoints

### 1. Sync Project Repositories (Parallel)

Trigger parallel synchronization for all repositories in a project.

**Endpoint:** `POST /api/projects/:id/sync`

**Authentication:** Required (JWT token)

**Rate Limiting:** Pre-check middleware validates rate limits before sync

**Request Parameters:**

- `id` (path) - Project UUID

**Request Body:**

```json
{
  "syncType": "full",           // Optional: "issues" | "prs" | "full" (default: "full")
  "repositoryIds": ["uuid1"],   // Optional: specific repos to sync (default: all)
  "maxParallel": 5              // Optional: max concurrent syncs (default: unlimited)
}
```

**Response (200 OK):**

```json
{
  "message": "Project synchronization initiated",
  "job_id": "550e8400-e29b-41d4-a716-446655440000",
  "status": "completed",        // "pending" | "running" | "completed" | "partial" | "failed"
  "summary": {
    "total_repositories": 5,
    "successful": 3,
    "failed": 1,
    "rate_limited": 1,
    "skipped": 0
  },
  "repositories": [
    {
      "repositoryId": "repo-uuid-1",
      "displayName": "owner/repo1",
      "status": "success",
      "syncJobId": "job-uuid-1",
      "issues": { "synced": 25, "cached": 0, "errors": 0 },
      "pullRequests": { "synced": 10, "cached": 0, "errors": 0 },
      "duration": 2345
    },
    {
      "repositoryId": "repo-uuid-2",
      "displayName": "owner/repo2",
      "status": "rate_limited",
      "error": {
        "type": "rate_limit",
        "message": "Rate limit threshold reached. 5 requests remaining (minimum: 10). Resets in 1800 seconds.",
        "recoverable": true
      },
      "duration": 150
    }
  ]
}
```

**Error Responses:**

- `401 Unauthorized` - Missing or invalid JWT token
- `403 Forbidden` - User doesn't have edit access to project
- `404 Not Found` - Project not found
- `429 Too Many Requests` - All repositories are rate limited (includes `Retry-After` header)
- `500 Internal Server Error` - Unexpected error during sync

### 2. Get Project Sync Status

Get detailed status of an orchestration job.

**Endpoint:** `GET /api/projects/:id/sync/status/:jobId`

**Authentication:** Required (JWT token)

**Request Parameters:**

- `id` (path) - Project UUID
- `jobId` (path) - Orchestration job UUID

**Response (200 OK):**

```json
{
  "job_id": "550e8400-e29b-41d4-a716-446655440000",
  "project_id": "project-uuid",
  "status": "completed",
  "total_repositories": 5,
  "successful": 3,
  "failed": 1,
  "rate_limited": 1,
  "skipped": 0,
  "started_at": "2026-07-08T10:30:00.000Z",
  "completed_at": "2026-07-08T10:30:15.000Z",
  "error_message": null,
  "results": {
    "orchestrationJobId": "550e8400-e29b-41d4-a716-446655440000",
    "projectId": "project-uuid",
    "status": "completed",
    "totalRepositories": 5,
    "successful": 3,
    "failed": 1,
    "rateLimited": 1,
    "skipped": 0,
    "repositories": [...],
    "totalDuration": 15234,
    "summary": "3 of 5 repositories synced successfully, 1 failed, 1 rate limited",
    "startedAt": "2026-07-08T10:30:00.000Z",
    "completedAt": "2026-07-08T10:30:15.000Z"
  }
}
```

**Error Responses:**

- `401 Unauthorized` - Missing or invalid JWT token
- `403 Forbidden` - User doesn't have access to project
- `404 Not Found` - Job not found or doesn't belong to project
- `500 Internal Server Error` - Unexpected error

### 3. Sync Single Repository (Enhanced)

The existing single repository sync endpoint now includes rate limit pre-check middleware.

**Endpoint:** `POST /api/repositories/:id/sync`

**Authentication:** Required (JWT token)

**Rate Limiting:** Pre-check middleware validates rate limits before sync (minimum 10 requests)

**Request Parameters:**

- `id` (path) - Repository UUID

**Request Body:**

```json
{
  "syncType": "full"  // Optional: "issues" | "prs" | "full" (default: "full")
}
```

**Response:** Same as before, but now includes rate limit pre-check

**New Error Response:**

- `429 Too Many Requests` - Rate limit threshold not met
  ```json
  {
    "error": "Rate limit threshold not met",
    "message": "Rate limit threshold reached. 5 requests remaining (minimum: 10). Resets in 1800 seconds.",
    "repository": {
      "id": "repo-uuid",
      "displayName": "owner/repo"
    },
    "rateLimit": {
      "remaining": 5,
      "limit": 5000,
      "resetAt": "2026-07-08T11:00:00.000Z"
    },
    "retryAfter": 1800
  }
  ```

## Error Classification

All sync errors are classified into the following types:

| Error Type | Description | Recoverable | Typical Cause |
|------------|-------------|-------------|---------------|
| `rate_limit` | Rate limit exceeded or threshold not met | Yes | Too many API requests |
| `auth_failed` | Authentication failure | No | Invalid or expired token |
| `not_found` | Repository not found | No | Deleted repository or wrong URL |
| `network_error` | Network connectivity issue | Yes | Timeout, DNS failure |
| `validation_error` | Invalid repository data | No | Corrupt data, missing fields |
| `unknown` | Unclassified error | Maybe | Unexpected API behavior |

**Recoverable errors** can be retried after the issue is resolved (e.g., after rate limit resets).

## Rate Limit Middleware

### Single Repository Middleware

**Function:** `checkRepositoryRateLimit(minRequests: number = 10)`

- Checks rate limits for a single repository
- Blocks request if remaining requests < threshold
- Returns 429 with `Retry-After` header
- Fail-open: allows request if check fails (logs error)

### Project-Level Middleware

**Function:** `checkProjectRateLimits(minRequests: number = 10)`

- Checks rate limits for all project repositories
- Blocks only if **ALL** repositories are rate limited
- Allows partial sync if at least one repository has quota
- Attaches check results to `req.rateLimitChecks`

## Database Schema

### orchestration_jobs Table

Tracks project-level parallel synchronization jobs.

```sql
CREATE TABLE orchestration_jobs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    status TEXT NOT NULL DEFAULT 'pending',
    total_repositories INTEGER NOT NULL,
    successful INTEGER DEFAULT 0,
    failed INTEGER DEFAULT 0,
    rate_limited INTEGER DEFAULT 0,
    skipped INTEGER DEFAULT 0,
    job_ids JSONB,
    results JSONB,
    started_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    error_message TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);
```

**Indexes:**
- `idx_orchestration_jobs_project_id` on `project_id`
- `idx_orchestration_jobs_status` on `status`
- `idx_orchestration_jobs_created_at` on `created_at DESC`
- `idx_orchestration_jobs_active` on `(project_id, status)` WHERE status IN ('pending', 'running')

**RLS Policies:**
- Users can view jobs for their projects
- Owners and editors can create jobs
- System can update/delete jobs

## Performance

### Expected Performance Gains

For a project with N repositories, parallel sync provides:

| Repositories | Sequential Time | Parallel Time | Speedup |
|--------------|----------------|---------------|---------|
| 5 | ~50s | ~10s | 5x |
| 10 | ~100s | ~10-15s | 7-10x |
| 20 | ~200s | ~15-20s | 10-13x |

*Assumes average sync time of 10s per repository and sufficient rate limit quota*

### Rate Limit Considerations

- **GitHub:** 5,000-15,000 requests/hour (authenticated)
- **GitCode:** 400 requests/minute, 4,000 requests/hour

Parallel sync respects rate limits through:
1. Pre-flight checks before starting
2. Per-repository rate limit tracking
3. Partial success when some repositories are rate limited

### Resource Usage

**Memory:** ~50-100MB per concurrent repository sync

**Recommended `maxParallel`:**
- Small projects (<10 repos): unlimited (default)
- Medium projects (10-50 repos): 10
- Large projects (50+ repos): 5-10

## Example Usage

### cURL Example

```bash
# Sync all repositories in project
curl -X POST http://localhost:3001/api/projects/PROJECT_UUID/sync \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "syncType": "full"
  }'

# Sync specific repositories with max parallel
curl -X POST http://localhost:3001/api/projects/PROJECT_UUID/sync \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "syncType": "full",
    "repositoryIds": ["repo-uuid-1", "repo-uuid-2"],
    "maxParallel": 2
  }'

# Get sync status
curl http://localhost:3001/api/projects/PROJECT_UUID/sync/status/JOB_UUID \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"
```

### JavaScript/TypeScript Example

```typescript
// Trigger project sync
const response = await fetch(`${API_URL}/projects/${projectId}/sync`, {
  method: 'POST',
  headers: {
    'Authorization': `Bearer ${token}`,
    'Content-Type': 'application/json',
  },
  body: JSON.stringify({
    syncType: 'full',
    maxParallel: 5,
  }),
});

const result = await response.json();
console.log(`Sync job created: ${result.job_id}`);
console.log(`Status: ${result.status}`);
console.log(`Summary: ${result.summary}`);

// Poll for status (or use WebSocket for real-time updates)
const statusResponse = await fetch(
  `${API_URL}/projects/${projectId}/sync/status/${result.job_id}`,
  {
    headers: {
      'Authorization': `Bearer ${token}`,
    },
  }
);

const status = await statusResponse.json();
console.log(`Sync completed: ${status.status}`);
```

## Next Steps

### Phase 2: Agent Tool Integration (Future)

Currently, repositories are synced in parallel using `Promise.allSettled` with direct calls to `IssueCacheService`. 

**Future enhancement:** Use Claude Code's `Agent` tool with worktree isolation:

```typescript
// Future implementation
const syncJobs = repositories.map(repo => ({
  description: `Sync ${repo.display_name}`,
  prompt: `Sync repository ${repo.id}: issues and PRs`,
  isolation: 'worktree'  // Git worktree isolation
}));

const results = await Promise.allSettled(
  syncJobs.map(job => this.spawnSyncAgent(job))
);
```

This will provide:
- True process isolation for each sync
- Separate git worktrees to avoid conflicts
- Better error recovery per repository

### Phase 3: WebSocket Updates (Future)

Real-time sync progress updates via WebSocket:

```typescript
// Subscribe to sync updates
socket.on(`sync:${jobId}`, (update) => {
  console.log(`Repository ${update.repositoryId}: ${update.status}`);
});
```

## Troubleshooting

### Common Issues

**1. All repositories rate limited**

```json
{
  "error": "All repositories rate limited",
  "message": "All 5 repositories in the project are currently rate limited. Please wait and try again.",
  "repositories": [...]
}
```

**Solution:** Wait for rate limits to reset (check `resetAt` timestamps in response).

**2. Partial sync success**

```json
{
  "status": "partial",
  "successful": 3,
  "failed": 2
}
```

**Solution:** Check `repositories` array for failed items, examine error types, retry failed repositories individually.

**3. All syncs fail**

```json
{
  "status": "failed",
  "successful": 0,
  "failed": 5
}
```

**Solution:** Check error messages, common causes:
- Authentication tokens expired → re-validate repository tokens
- Network issues → check connectivity
- Invalid repository data → verify repository configuration

## References

- [Design Document](./SYNC_ORCHESTRATOR_DESIGN.md)
- [Implementation Notes](./SYNC_ORCHESTRATOR_IMPLEMENTATION.md)
- [Rate Limit Service](../src/services/rateLimit.service.ts)
- [Orchestrator Service](../src/services/syncOrchestrator.service.ts)
