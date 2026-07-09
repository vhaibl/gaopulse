# GitCode API Adapter

## Overview

The GitCode API adapter provides a robust interface for interacting with GitCode's API v5, following the same patterns as the GitHub adapter. It includes comprehensive rate limiting, ETag-based caching, and automatic retry handling.

## Features

### 1. Authentication

Supports two authentication methods:

- **PRIVATE-TOKEN** (default): GitCode's preferred authentication method
  ```typescript
  const adapter = new GitCodeAdapter('your-token');
  ```

- **Bearer Token**: Standard OAuth bearer token
  ```typescript
  const adapter = new GitCodeAdapter('your-token', 'https://gitcode.com/api/v5', 'Bearer');
  ```

### 2. Rate Limiting

GitCode enforces the following rate limits:
- **400 requests per minute**
- **4,000 requests per hour**

The adapter handles rate limiting through:

#### Client-Side Rate Limit Tracking
- Tracks requests per minute and per hour locally
- Automatically waits when approaching limits
- Prevents requests when limits are exceeded

#### Server-Side 429 Response Handling
- Detects 429 (Too Many Requests) responses
- Parses `Retry-After` header (seconds or HTTP date)
- Falls back to `X-RateLimit-Reset` header
- Automatically retries after waiting (if wait time ≤ 60 seconds)
- Throws descriptive error for longer wait times

#### Rate Limit Status API
```typescript
// Get current rate limit status
const status = adapter.getRateLimitStatus();
console.log(status.remaining); // Requests remaining
console.log(status.reset);     // Reset time

// Check if requests can be made
if (adapter.canMakeRequest()) {
  // Safe to make request
}
```

### 3. ETag Support & Caching

The adapter implements conditional GET requests using ETags:

#### How It Works
1. First request caches response with ETag
2. Subsequent requests include `If-None-Match` header
3. Server returns 304 if content unchanged
4. Adapter returns cached data on 304

#### Cache Configuration
- **TTL**: 5 minutes per cached response
- **Storage**: In-memory Map (per adapter instance)
- **Clear cache**: `adapter.clearCache()`

#### Benefits
- Reduces bandwidth usage
- Doesn't count against rate limits (on 304 responses)
- Automatically handles stale cache

### 4. API Methods

#### List Issues
```typescript
const response = await adapter.listIssues('owner', 'repo', {
  state: 'opened',     // 'opened' | 'closed' | 'all'
  page: 1,
  per_page: 100,
  sort: 'created_at',  // 'created_at' | 'updated_at'
  labels: 'bug,critical',
  since: '2024-01-01T00:00:00Z',
});
```

#### List Merge Requests (Pull Requests)
```typescript
const response = await adapter.listMergeRequests('owner', 'repo', {
  state: 'opened',
  page: 1,
  per_page: 50,
});
```

#### Get Single Issue
```typescript
const response = await adapter.getIssue('owner', 'repo', 101);
```

#### Get Single Merge Request
```typescript
const response = await adapter.getMergeRequest('owner', 'repo', 201);
```

#### Automatic Pagination
```typescript
// Iterate through all issues with automatic pagination
for await (const issue of adapter.listAllIssues('owner', 'repo', { state: 'opened' })) {
  console.log(issue.title);
}

// Iterate through all merge requests
for await (const mr of adapter.listAllMergeRequests('owner', 'repo')) {
  console.log(mr.title);
}
```

Features:
- Automatically fetches all pages
- Stops when rate limit is low (< 10 remaining)
- Logs warnings when approaching limits

### 5. Response Format

All methods return a consistent response format:

```typescript
interface GitCodeApiResponse<T> {
  data: T;              // The actual response data
  rateLimit: {          // Current rate limit status
    limit: number;
    remaining: number;
    reset: Date;
    used: number;
  };
  etag?: string;        // ETag for caching
  cached: boolean;      // Whether response was from cache
}
```

## Data Types

### GitCode Issue
```typescript
interface GitCodeIssue {
  id: number;           // Global ID
  iid: number;          // Internal ID (project-specific)
  title: string;
  state: 'opened' | 'closed';
  description: string | null;
  author: {
    username: string;
    id: number;
    avatar_url: string;
  };
  labels: string[];     // Array of label names
  assignees: Array<{
    username: string;
    id: number;
  }>;
  created_at: string;   // ISO 8601 timestamp
  updated_at: string;
  closed_at: string | null;
  web_url: string;      // Web interface URL
}
```

### GitCode Merge Request
```typescript
interface GitCodeMergeRequest {
  id: number;
  iid: number;
  title: string;
  state: 'opened' | 'closed' | 'merged';
  description: string | null;
  author: {
    username: string;
    id: number;
    avatar_url: string;
  };
  source_branch: string;
  target_branch: string;
  labels: string[];
  assignees: Array<{
    username: string;
    id: number;
  }>;
  created_at: string;
  updated_at: string;
  closed_at: string | null;
  merged_at: string | null;
  draft: boolean;
  web_url: string;
  merge_status: string;
  merged: boolean;
}
```

## Key Differences from GitHub

| Feature | GitHub | GitCode |
|---------|--------|---------|
| Issue ID | `number` | `iid` (internal ID) |
| Authentication | Bearer token | PRIVATE-TOKEN or Bearer |
| Labels | Object array | String array |
| State values | `open`/`closed` | `opened`/`closed` |
| PR terminology | Pull Request | Merge Request |
| Rate limits | 5,000/hour | 400/min, 4,000/hour |
| Base URL | `api.github.com` | `api.gitcode.com/api/v5` |

## Error Handling

The adapter provides comprehensive error handling:

```typescript
try {
  const issues = await adapter.listIssues('owner', 'repo');
} catch (error) {
  // Errors are logged with structured context
  // Original axios error is preserved
  console.error(error.message);
  console.error(error.response?.status);
  console.error(error.response?.data);
}
```

Error types:
- Network errors
- Authentication failures (401)
- Rate limit exceeded (429)
- Resource not found (404)
- Server errors (5xx)

## Logging

The adapter uses structured logging through the logger utility:

```typescript
import { logger } from '../utils/logger';

// Debug logs for cache hits, ETags
logger.debug('Using conditional GET', { url, etag });

// Info logs for cache usage
logger.info('Using cached response (304 Not Modified)', { url });

// Warnings for rate limits
logger.warn('Approaching rate limit', { remaining, reset });

// Errors for failed requests
logger.error('Failed to list issues', { owner, repo, error });
```

## Usage Examples

### Basic Issue Fetching
```typescript
import { GitCodeAdapter } from './services/gitcode.adapter';

const adapter = new GitCodeAdapter(process.env.GITCODE_TOKEN!);

// Fetch open issues
const response = await adapter.listIssues('myorg', 'myrepo', {
  state: 'opened',
  per_page: 50,
});

console.log(`Found ${response.data.length} issues`);
console.log(`Rate limit remaining: ${response.rateLimit.remaining}`);
```

### Paginated Fetching with Rate Limit Awareness
```typescript
const adapter = new GitCodeAdapter(token);

const allIssues: GitCodeIssue[] = [];

for await (const issue of adapter.listAllIssues('owner', 'repo')) {
  allIssues.push(issue);
  
  // Check rate limit periodically
  if (allIssues.length % 100 === 0) {
    const status = adapter.getRateLimitStatus();
    console.log(`Fetched ${allIssues.length}, remaining: ${status.remaining}`);
  }
}

console.log(`Total issues: ${allIssues.length}`);
```

### Using Both GitHub and GitCode Adapters
```typescript
import { GitHubAdapter } from './services/github.adapter';
import { GitCodeAdapter } from './services/gitcode.adapter';

const githubAdapter = new GitHubAdapter(githubToken);
const gitcodeAdapter = new GitCodeAdapter(gitcodeToken);

// Fetch from both platforms
const [githubIssues, gitcodeIssues] = await Promise.all([
  githubAdapter.listIssues('org', 'repo'),
  gitcodeAdapter.listIssues('org', 'repo'),
]);

console.log(`GitHub: ${githubIssues.data.length} issues`);
console.log(`GitCode: ${gitcodeIssues.data.length} issues`);
```

## Testing

Comprehensive test suite included in `__tests__/gitcode.adapter.test.ts`:

```bash
# Run tests
npm test gitcode.adapter

# Run with coverage
npm test -- --coverage gitcode.adapter
```

Test coverage includes:
- Authentication methods (Bearer, PRIVATE-TOKEN)
- API methods (list/get issues and MRs)
- Rate limiting enforcement
- ETag caching
- 304 response handling
- 429 retry logic
- Pagination
- Error handling

## Endpoint Verification Status

| Endpoint | Method | Status | Notes |
|----------|--------|--------|-------|
| `/repos/:owner/:repo/issues` | GET | ✅ Implemented | List issues |
| `/repos/:owner/:repo/issues/:number` | GET | ✅ Implemented | Get single issue |
| `/repos/:owner/:repo/pulls` | GET | ✅ Implemented | List merge requests |
| `/repos/:owner/:repo/pulls/:number` | GET | ✅ Implemented | Get single MR |

**Note**: These endpoints are based on GitCode's API v5 documentation. Actual endpoint URLs should be verified against the latest GitCode API documentation at the time of deployment.

## Future Enhancements

Potential improvements for future versions:

1. **WebSocket Support**: Real-time updates for issues/PRs
2. **GraphQL API**: More efficient data fetching
3. **Batch Operations**: Bulk updates for issues
4. **Advanced Filtering**: Complex query builders
5. **Persistent Cache**: Redis/database-backed caching
6. **Metrics Collection**: Track API usage patterns
7. **Circuit Breaker**: Automatic fallback on repeated failures
8. **Request Prioritization**: Queue management for rate limits

## Related Files

- Implementation: `/backend/src/services/gitcode.adapter.ts`
- Tests: `/backend/src/services/__tests__/gitcode.adapter.test.ts`
- GitHub Adapter: `/backend/src/services/github.adapter.ts`
- Logger: `/backend/src/utils/logger.ts`
