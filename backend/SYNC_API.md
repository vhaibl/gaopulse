# Sync API Documentation

This document describes the synchronization API endpoints for GaoPulse repository issues and pull requests.

## Overview

The Sync API provides cache-first loading with on-demand synchronization for repository issues and pull requests. All endpoints require authentication.

## Endpoints

### Get Repository Issues

Retrieve cached issues for a repository.

**Endpoint:** `GET /api/repositories/:id/issues`

**Authentication:** Required (Bearer token)

**Query Parameters:**
- `state` (optional): Filter by state - `open`, `closed`, or `all` (default: `all`)
- `limit` (optional): Number of issues to return
- `offset` (optional): Pagination offset

**Response:**
```json
{
  "data": [
    {
      "id": "uuid",
      "repository_id": "uuid",
      "provider_issue_id": 123,
      "title": "Issue title",
      "body": "Issue description",
      "state": "open",
      "author": "username",
      "labels": ["bug", "enhancement"],
      "assignees": ["user1"],
      "created_at_provider": 1234567890,
      "updated_at_provider": 1234567890,
      "closed_at_provider": null,
      "cached_at": 1234567890,
      "etag": "abc123"
    }
  ],
  "count": 1,
  "last_sync_at": "2024-01-01T00:00:00Z"
}
```

**Status Codes:**
- `200 OK` - Issues retrieved successfully
- `401 Unauthorized` - Missing or invalid authentication
- `403 Forbidden` - User doesn't have access to the repository
- `404 Not Found` - Repository not found
- `500 Internal Server Error` - Server error

---

### Get Repository Pull Requests

Retrieve cached pull requests for a repository.

**Endpoint:** `GET /api/repositories/:id/pulls`

**Authentication:** Required (Bearer token)

**Query Parameters:**
- `state` (optional): Filter by state - `open`, `closed`, `merged`, or `all` (default: `all`)
- `limit` (optional): Number of PRs to return
- `offset` (optional): Pagination offset

**Response:**
```json
{
  "data": [
    {
      "id": "uuid",
      "repository_id": "uuid",
      "provider_pr_id": 456,
      "title": "PR title",
      "body": "PR description",
      "state": "merged",
      "author": "username",
      "source_branch": "feature-branch",
      "target_branch": "main",
      "labels": ["enhancement"],
      "assignees": ["user1"],
      "created_at_provider": 1234567890,
      "updated_at_provider": 1234567890,
      "merged_at_provider": 1234567900,
      "cached_at": 1234567890,
      "etag": "def456"
    }
  ],
  "count": 1,
  "last_sync_at": "2024-01-01T00:00:00Z"
}
```

**Status Codes:**
- `200 OK` - Pull requests retrieved successfully
- `401 Unauthorized` - Missing or invalid authentication
- `403 Forbidden` - User doesn't have access to the repository
- `404 Not Found` - Repository not found
- `500 Internal Server Error` - Server error

---

### Trigger Repository Synchronization

Trigger on-demand synchronization of issues and/or pull requests.

**Endpoint:** `POST /api/repositories/:id/sync`

**Authentication:** Required (Bearer token)

**Request Body:**
```json
{
  "syncType": "full"
}
```

**Body Parameters:**
- `syncType` (optional): Type of sync - `issues`, `prs`, or `full` (default: `full`)

**Response:**
```json
{
  "message": "Synchronization completed successfully",
  "sync_type": "full",
  "result": {
    "issues": {
      "synced": 50,
      "cached": 0,
      "errors": 0,
      "linkedPRsFound": 5
    },
    "pullRequests": {
      "synced": 20,
      "cached": 0,
      "errors": 0,
      "linkedPRsFound": 0
    }
  }
}
```

**Status Codes:**
- `200 OK` - Synchronization completed successfully
- `400 Bad Request` - Invalid syncType or repository not validated
- `401 Unauthorized` - Missing or invalid authentication
- `403 Forbidden` - User doesn't have access to the repository
- `404 Not Found` - Repository not found
- `429 Too Many Requests` - Sync throttling (max once per minute) or rate limit exceeded
- `500 Internal Server Error` - Server error or sync failed

**Throttling:**
- Maximum sync frequency: once per minute per repository
- Error response includes `retry_after` field with seconds to wait

---

### Get Synchronization Status

Get synchronization status and cache statistics for a repository.

**Endpoint:** `GET /api/repositories/:id/sync/status`

**Authentication:** Required (Bearer token)

**Response:**
```json
{
  "repository_id": "uuid",
  "last_sync_at": "2024-01-01T00:00:00Z",
  "sync_metadata": {
    "repository_id": "uuid",
    "issues_etag": "abc123",
    "issues_last_sync_at": 1234567890,
    "issues_sync_status": "completed",
    "pull_requests_etag": "def456",
    "pull_requests_last_sync_at": 1234567890,
    "pull_requests_sync_status": "completed",
    "created_at": 1234567890,
    "updated_at": 1234567890
  },
  "cache_stats": {
    "issues_count": 50,
    "prs_count": 20
  }
}
```

**Sync Status Values:**
- `pending` - Sync not yet started
- `running` - Sync in progress
- `completed` - Sync completed successfully
- `failed` - Sync failed

**Status Codes:**
- `200 OK` - Status retrieved successfully
- `401 Unauthorized` - Missing or invalid authentication
- `403 Forbidden` - User doesn't have access to the repository
- `404 Not Found` - Repository not found
- `500 Internal Server Error` - Server error

---

## Architecture

### Cache-First Loading Strategy

1. **Instant Display:** All GET endpoints return cached data immediately from SQLite
2. **Background Sync:** Synchronization is triggered on-demand via POST /sync
3. **No Webhooks:** Architecture explicitly excludes webhook-based sync
4. **No Polling:** No background polling - sync only when user requests

### ETag Support

- All sync operations use conditional GET requests with `If-None-Match` headers
- 304 Not Modified responses indicate cache is fresh (GitHub only)
- 304 responses don't count against GitHub rate limit
- Reduces bandwidth and preserves API quota

### Rate Limit Management

- **Sync Throttling:** Maximum once per minute per repository
- **Rate Limit Detection:** Handles 429 responses gracefully
- **Retry Information:** Returns `retry_after` seconds to client

### Security

- **Token Encryption:** Repository tokens encrypted with AES-256
- **Token Decryption:** Only at sync time, never logged or exposed
- **RLS Enforcement:** All database queries enforce Row-Level Security
- **Project Access:** Verified via `canAccessProject()` helper

### Database Integration

**Supabase (PostgreSQL):**
- `repositories` table stores encrypted tokens and `last_sync_at` timestamp
- RLS policies enforce project access control

**SQLite (cache.db):**
- `cached_issues` table stores issue data with ETag
- `cached_pull_requests` table stores PR data with ETag
- `cache_sync_metadata` table tracks sync status and ETags

---

## Example Usage

### JavaScript/TypeScript

```typescript
// Get cached issues
const response = await fetch(`/api/repositories/${repoId}/issues?state=open&limit=20`, {
  headers: {
    'Authorization': `Bearer ${token}`
  }
});
const { data: issues, count, last_sync_at } = await response.json();

// Trigger sync
const syncResponse = await fetch(`/api/repositories/${repoId}/sync`, {
  method: 'POST',
  headers: {
    'Authorization': `Bearer ${token}`,
    'Content-Type': 'application/json'
  },
  body: JSON.stringify({ syncType: 'full' })
});
const { result } = await syncResponse.json();

// Check sync status
const statusResponse = await fetch(`/api/repositories/${repoId}/sync/status`, {
  headers: {
    'Authorization': `Bearer ${token}`
  }
});
const { sync_metadata, cache_stats } = await statusResponse.json();
```

### cURL

```bash
# Get issues
curl -X GET "http://localhost:3001/api/repositories/{repo-id}/issues?state=open" \
  -H "Authorization: Bearer {token}"

# Trigger sync
curl -X POST "http://localhost:3001/api/repositories/{repo-id}/sync" \
  -H "Authorization: Bearer {token}" \
  -H "Content-Type: application/json" \
  -d '{"syncType": "full"}'

# Check status
curl -X GET "http://localhost:3001/api/repositories/{repo-id}/sync/status" \
  -H "Authorization: Bearer {token}"
```

---

## Error Handling

All endpoints return consistent error format:

```json
{
  "error": "Error type",
  "message": "Human-readable error message"
}
```

**Throttling Error (429):**
```json
{
  "error": "Too many requests",
  "message": "Please wait 45 seconds before syncing again",
  "retry_after": 45
}
```

---

## Implementation Details

### Services Used

- **IssueCacheService** (`src/services/issueCache.service.ts`)
  - Orchestrates issue/PR synchronization
  - Implements ETag-based conditional requests
  - Extracts linked PRs from issue descriptions

- **CacheService** (`src/services/cache.service.ts`)
  - SQLite-based caching layer
  - CRUD operations for cached issues/PRs
  - Sync metadata management

- **GitHubAdapter / GitCodeAdapter**
  - Provider-specific API clients
  - ETag header management
  - Rate limit handling

### Controller

- **SyncController** (`src/api/controllers/syncController.ts`)
  - Implements all sync endpoints
  - Handles authentication and authorization
  - Manages sync throttling
  - Formats responses

---

## Testing

See test cases in `backend/src/__tests__/syncController.test.ts` (to be implemented)

---

## Next Steps

1. **Frontend Integration:**
   - Add sync API methods to `frontend/src/lib/api.ts`
   - Create UI components for issues/PRs display
   - Implement sync button with loading state

2. **Enhancement:**
   - WebSocket support for real-time sync progress
   - Background sync job queue
   - Sync history and audit logging
