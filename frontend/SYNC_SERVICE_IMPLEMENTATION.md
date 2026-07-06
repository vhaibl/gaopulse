# Core Sync Service Implementation

## Overview

Cache-first sync service with on-demand synchronization, ETag-based conditional requests, and per-resource throttling.

## Architecture

### 1. Core Sync Service (`syncService.ts`)
Generic, reusable sync service with:
- **Cache-first strategy**: Instant data load from localStorage
- **Conditional GET**: ETag support to minimize bandwidth
- **Throttling**: Configurable per-resource (default: 1 min)
- **Automatic cache updates**: Only on data changes (304 Not Modified detection)

### 2. Repository Sync Service (`repositorySyncService.ts`)
Domain-specific wrapper for repositories:
- Pre-configured throttling (1 sync/min per project)
- Automatic cache invalidation on mutations
- High-level CRUD operations

### 3. React Hook (`useRepositorySync.ts`)
Component integration layer:
- Instant cache load on mount
- Background sync with loading states
- Mutation helpers with auto-invalidation
- Optional periodic refresh

## Files Created

- `/home/vhaibl/gaopulse/frontend/src/lib/syncService.ts` - Core sync engine
- `/home/vhaibl/gaopulse/frontend/src/lib/repositorySyncService.ts` - Repository-specific service
- `/home/vhaibl/gaopulse/frontend/src/lib/hooks/useRepositorySync.ts` - React hook

## Usage Examples

### Basic Usage in React Component

```tsx
import { useRepositorySync } from '@/lib/hooks/useRepositorySync';

function RepositoriesPage({ projectId }: { projectId: string }) {
  const {
    repositories,
    loading,
    error,
    syncing,
    sync,
    createRepository,
    deleteRepository,
  } = useRepositorySync({
    projectId,
    autoSync: true, // Auto-sync on mount
  });

  // Repositories load instantly from cache
  // Background sync happens automatically

  if (loading && !repositories) {
    return <div>Loading...</div>;
  }

  if (error && !repositories) {
    return <div>Error: {error.message}</div>;
  }

  return (
    <div>
      <button onClick={() => sync(true)} disabled={syncing}>
        {syncing ? 'Syncing...' : 'Refresh'}
      </button>
      
      {repositories?.map(repo => (
        <div key={repo.id}>
          {repo.display_name}
          <button onClick={() => deleteRepository(repo.id)}>
            Delete
          </button>
        </div>
      ))}
    </div>
  );
}
```

### Force Sync (Bypass Throttling)

```tsx
// User-initiated refresh bypasses throttle
const handleRefresh = () => {
  sync(true); // force = true
};
```

### Periodic Auto-Sync

```tsx
const { repositories } = useRepositorySync({
  projectId: '123',
  autoSync: true,
  syncInterval: 300000, // Sync every 5 minutes
});
```

### Direct Service Usage (Outside React)

```typescript
import { repositorySyncService } from '@/lib/repositorySyncService';

// Sync with throttling
const result = await repositorySyncService.syncProjectRepositories('project-123');

console.log(result.data); // Repository[]
console.log(result.fromCache); // true if loaded from cache
console.log(result.throttled); // true if sync was skipped due to throttle
console.log(result.notModified); // true if server returned 304

// Get cached data without syncing
const cached = repositorySyncService.getCachedRepositories('project-123');

// Invalidate cache (call after mutations)
repositorySyncService.invalidateProjectRepositories('project-123');
```

### Low-Level Core Service Usage

```typescript
import { syncService, SyncConfig } from '@/lib/syncService';

const config: SyncConfig = {
  cacheKey: 'my_resource',
  throttleMs: 60000, // 1 minute
};

const result = await syncService.sync('/api/my-endpoint', config);

// Check if cached
const hasCached = syncService.hasCached('my_resource');

// Get cached without sync
const cached = syncService.getCached('my_resource');

// Clear all cache
syncService.clearAllCache();
```

## How It Works

### 1. Cache-First Load
```
User requests data
    ↓
Check localStorage
    ↓
Return cached data instantly (if exists)
    ↓
UI renders immediately
```

### 2. Background Sync
```
Check throttle (last sync < 1 min ago?)
    ↓ No
Send GET with If-None-Match: <etag>
    ↓
Server response:
    • 304 Not Modified → Update sync timestamp only
    • 200 OK → Update cache with new data + new ETag
    • Error → Keep cached data
    ↓
UI updates (if data changed)
```

### 3. Mutation Flow
```
User creates/updates/deletes
    ↓
Invalidate cache
    ↓
Make API request
    ↓
Force sync (bypass throttle)
    ↓
UI updates with fresh data
```

## Key Features

### ✅ Instant Load
- Data appears immediately from cache
- No loading spinners for cached data

### ✅ Bandwidth Optimization
- ETag conditional requests
- Only downloads when data changed
- 304 responses consume minimal bandwidth

### ✅ Throttling
- Prevents excessive API calls
- 1 sync per minute per resource (configurable)
- User-initiated actions bypass throttle

### ✅ Automatic Cache Invalidation
- Mutations automatically invalidate cache
- Force sync after changes ensures consistency
- No stale data after updates

### ✅ Error Resilience
- Sync errors don't break UI
- Falls back to cached data on failure
- Network issues don't prevent access

## Configuration

### Per-Resource Throttling

```typescript
// 30 seconds throttle
const config: SyncConfig = {
  cacheKey: 'fast_resource',
  throttleMs: 30000,
};

// 5 minutes throttle
const config: SyncConfig = {
  cacheKey: 'slow_resource',
  throttleMs: 300000,
};
```

### Cache Versioning

Cache keys include version prefix (`sync_cache_v1_`). Increment version in `syncService.ts` to invalidate all cache:

```typescript
private readonly CACHE_VERSION = 'v2'; // Invalidates all v1 cache
```

## Backend Requirements

For optimal performance, backend should:

1. **Support ETag**: Include `ETag` header in responses
2. **Handle If-None-Match**: Return 304 when ETag matches
3. **Include ETag in headers**: Use strong ETags (e.g., `"hash-of-data"`)

### Example Backend Implementation (Express)

```typescript
app.get('/api/projects/:id/repositories', async (req, res) => {
  const repositories = await getRepositories(req.params.id);
  const etag = generateETag(repositories); // e.g., hash of data
  
  // Check If-None-Match
  if (req.headers['if-none-match'] === etag) {
    return res.status(304).end();
  }
  
  res.setHeader('ETag', etag);
  res.json(repositories);
});
```

## Testing

### Test Throttling
```typescript
// First call - syncs
await sync();

// Second call within 1 minute - throttled
const result = await sync();
console.log(result.throttled); // true

// Force sync - bypasses throttle
const result = await sync(true);
console.log(result.throttled); // false
```

### Test Cache
```typescript
// Sync to populate cache
await sync();

// Clear network (offline mode)
// ...

// Load from cache still works
const cached = getCachedRepositories(projectId);
console.log(cached); // Still has data
```

### Test ETag
```typescript
// First sync - downloads data
const result1 = await sync();
console.log(result1.notModified); // false

// Second sync - 304 Not Modified
const result2 = await sync(true);
console.log(result2.notModified); // true (if server supports ETag)
```

## Performance Characteristics

- **Initial Load**: ~1ms (cache hit)
- **Background Sync**: ~50-200ms (network RTT)
- **304 Response**: ~50-100ms (minimal bandwidth)
- **Cache Storage**: ~1-5KB per resource
- **Memory Impact**: Minimal (uses localStorage)

## Limitations

- **Storage**: localStorage has ~5-10MB limit
- **Server-Side**: No cache (Next.js SSR needs separate strategy)
- **Browser-Only**: Requires `window` object
- **Same-Origin**: No CORS cache sharing

## Future Enhancements

1. **IndexedDB Backend**: For larger datasets
2. **Service Worker**: Offline-first PWA support
3. **WebSocket Integration**: Real-time invalidation
4. **Optimistic Updates**: Instant UI updates before sync
5. **Conflict Resolution**: Handle concurrent mutations
6. **Cache Compression**: Reduce storage footprint
