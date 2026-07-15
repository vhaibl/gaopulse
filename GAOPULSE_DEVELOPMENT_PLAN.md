# GaoPulse Development Plan

## Project Overview

**GaoPulse** is a collaborative project management service for GitHub/GitCode repositories that combines:
- Repository issue and PR management with intelligent caching
- Collaborative markdown documentation with versioning
- Multi-user project sharing
- Future LLM-based code review capabilities

**Tech Stack:** Supabase + SQLite  
**Interface Language:** English

---

## Phase 1: Authentication & Core Infrastructure

### 1.1 Database Schema Design (Supabase + SQLite)

**Priority: HIGH** | **Duration: 3-4 days**

#### Core Tables

**users**
- `id` (UUID, primary key)
- `email` (string, unique)
- `username` (string, unique)
- `password_hash` (string, nullable for OAuth)
- `is_demo_user` (boolean, default false)
- `created_at` (timestamp with timezone)
- `updated_at` (timestamp with timezone)

**projects**
- `id` (UUID, primary key)
- `name` (string)
- `description` (text, nullable)
- `owner_id` (UUID, foreign key to users)
- `created_at` (timestamp with timezone)
- `updated_at` (timestamp with timezone)

**project_members**
- `id` (UUID, primary key)
- `project_id` (UUID, foreign key to projects)
- `user_id` (UUID, foreign key to users)
- `role` (enum: owner, editor, viewer)
- `joined_at` (timestamp with timezone)
- Unique constraint on (project_id, user_id)

**repositories**
- `id` (UUID, primary key)
- `project_id` (UUID, foreign key to projects)
- `provider` (enum: github, gitcode)
- `url` (string)
- `display_name` (string, editable by user)
- `token_encrypted` (string, encrypted storage)
- `owner_name` (string, extracted from URL)
- `repo_name` (string, extracted from URL)
- `is_validated` (boolean, default false)
- `last_sync_at` (timestamp with timezone, nullable)
- `created_at` (timestamp with timezone)
- `updated_at` (timestamp with timezone)

**issues** (cache table)
- `id` (UUID, primary key)
- `repository_id` (UUID, foreign key to repositories)
- `provider_issue_id` (integer, issue number in GitHub/GitCode)
- `title` (string)
- `body` (text)
- `state` (enum: open, closed)
- `author` (string)
- `labels` (json array)
- `assignees` (json array)
- `created_at_provider` (timestamp with timezone)
- `updated_at_provider` (timestamp with timezone)
- `closed_at_provider` (timestamp with timezone, nullable)
- `cached_at` (timestamp with timezone)
- `etag` (string, nullable, for conditional requests)
- Unique constraint on (repository_id, provider_issue_id)

**pull_requests** (cache table)
- `id` (UUID, primary key)
- `repository_id` (UUID, foreign key to repositories)
- `provider_pr_id` (integer, PR number in GitHub/GitCode)
- `title` (string)
- `body` (text)
- `state` (enum: open, closed, merged)
- `author` (string)
- `source_branch` (string)
- `target_branch` (string)
- `labels` (json array)
- `assignees` (json array)
- `created_at_provider` (timestamp with timezone)
- `updated_at_provider` (timestamp with timezone)
- `merged_at_provider` (timestamp with timezone, nullable)
- `cached_at` (timestamp with timezone)
- `etag` (string, nullable, for conditional requests)
- Unique constraint on (repository_id, provider_pr_id)

**issue_pr_relations**
- `id` (UUID, primary key)
- `issue_id` (UUID, foreign key to issues)
- `pr_id` (UUID, foreign key to pull_requests)
- `relation_type` (enum: fixes, references)
- Unique constraint on (issue_id, pr_id)

**issue_comments**
- `id` (UUID, primary key)
- `issue_id` (UUID, foreign key to issues)
- `user_id` (UUID, foreign key to users)
- `content` (text)
- `created_at` (timestamp with timezone)
- `updated_at` (timestamp with timezone)

**pr_comments**
- `id` (UUID, primary key)
- `pr_id` (UUID, foreign key to pull_requests)
- `user_id` (UUID, foreign key to users)
- `content` (text)
- `created_at` (timestamp with timezone)
- `updated_at` (timestamp with timezone)

**documents**
- `id` (UUID, primary key)
- `project_id` (UUID, foreign key to projects)
- `title` (string)
- `slug` (string, URL-friendly identifier)
- `created_by` (UUID, foreign key to users)
- `created_at` (timestamp with timezone)
- `updated_at` (timestamp with timezone)
- Unique constraint on (project_id, slug)

**document_versions**
- `id` (UUID, primary key)
- `document_id` (UUID, foreign key to documents)
- `version_number` (integer)
- `content` (text, markdown)
- `created_by` (UUID, foreign key to users)
- `created_at` (timestamp with timezone)
- Unique constraint on (document_id, version_number)

**document_comments**
- `id` (UUID, primary key)
- `document_id` (UUID, foreign key to documents)
- `version_id` (UUID, foreign key to document_versions)
- `user_id` (UUID, foreign key to users)
- `text_selection` (json, stores selected text range)
- `content` (text)
- `created_at` (timestamp with timezone)
- `updated_at` (timestamp with timezone)

**sync_jobs** (tracks synchronization status)
- `id` (UUID, primary key)
- `repository_id` (UUID, foreign key to repositories)
- `sync_type` (enum: issues, pull_requests, full)
- `status` (enum: pending, running, completed, failed)
- `started_at` (timestamp with timezone, nullable)
- `completed_at` (timestamp with timezone, nullable)
- `error_message` (text, nullable)

**rate_limit_tracker** (for API rate limiting)
- `id` (UUID, primary key)
- `repository_id` (UUID, foreign key to repositories)
- `provider` (enum: github, gitcode)
- `requests_remaining` (integer)
- `requests_limit` (integer)
- `reset_at` (timestamp with timezone)
- `updated_at` (timestamp with timezone)

#### Implementation Steps:
1. Create Supabase project and configure PostgreSQL database
2. Set up SQLite for local/embedded caching layer
3. Create migration scripts for all tables
4. Implement Row-Level Security (RLS) policies in Supabase
5. Set up database indexes for performance optimization

### 1.2 Authentication System

**Priority: HIGH** | **Duration: 2-3 days**

#### Features:
1. **DemoUser Creation**
   - Hardcoded credentials for demo access
   - Pre-populated with sample data
   - Username: `demo@gaopulse.com` / Password: `demo123` (configurable)
   - Auto-created on first system startup

2. **Email/Password Authentication**
   - Use Supabase Auth
   - Password strength validation
   - Email verification (optional for demo phase)

3. **Session Management**
   - JWT tokens via Supabase Auth
   - Refresh token rotation
   - Secure HTTP-only cookies

#### Implementation:
- Backend: Supabase Auth API integration
- Frontend: Login/Register pages with form validation
- Create seed script for DemoUser
- Implement protected route middleware

---

## Phase 2: Repository Integration & Token Validation

### 2.1 Repository Management

**Priority: HIGH** | **Duration: 5-6 days**

#### Features:

**Add Repository Flow:**
1. User enters repository URL and access token
2. System extracts owner/repo name from URL
3. Auto-generate display name (editable)
4. "Validate Token" button triggers validation check
5. If validation passes, enable "Add to Project" button
6. Store encrypted token in database

**URL Parsing:**
- GitHub: `https://github.com/{owner}/{repo}`
- GitCode: `https://gitcode.com/{owner}/{repo}` or `https://gitcode.net/{owner}/{repo}`

**Token Validation Implementation:**

```
GitCode API v5:
Base URL: https://api.gitcode.com/api/v5
Authentication Methods:
  1. Authorization: Bearer {token}
  2. PRIVATE-TOKEN: {token}
  3. ?access_token={token}

Validation Endpoint: GET /repos/{owner}/{repo}
Success: 200 OK with repository data
Failure: 401/403 (invalid token), 404 (repo not found)

Rate Limits: 400 requests/minute, 4000 requests/hour
429 response when exceeded
```

```
GitHub API:
Base URL: https://api.github.com
Authentication: Authorization: Bearer {token}

Validation Endpoint: GET /repos/{owner}/{repo}
Success: 200 OK with repository data
Failure: 401/404

Rate Limits: 5,000-15,000 requests/hour (authenticated)
Headers: x-ratelimit-remaining, x-ratelimit-reset
```

#### Implementation:
1. Create repository service abstraction layer
2. Implement provider-specific adapters (GitHub, GitCode)
3. Build token validation API endpoint
4. Implement token encryption/decryption utilities
5. Create repository CRUD API endpoints
6. Build frontend repository management UI

### 2.2 Rate Limit Management

**Priority: HIGH** | **Duration: 2-3 days**

#### Strategy:
1. Track rate limits per repository/provider
2. Store limit info in `rate_limit_tracker` table
3. Implement request queuing system
4. Exponential backoff on 429 responses
5. Display rate limit status to users

#### Implementation:
- Middleware to check rate limits before API calls
- Queue manager for sequential request processing
- Update rate limit tracker after each API call
- Frontend indicator showing rate limit status

---

## Phase 3: Cache-First Issue & PR Management

### 3.1 Synchronization Engine

**Priority: HIGH** | **Duration: 7-8 days**

#### Architecture:

**Cache-First Loading Strategy:**
1. User opens Issues/PRs page
2. Instantly load from local cache (SQLite/Supabase)
3. Display cached data immediately
4. Trigger on-demand sync with API in parallel
5. Update UI incrementally as sync completes
6. Show sync progress indicator

**On-Demand Sync Strategy:**
- Sync triggered only when user opens the page
- Use Conditional GET with ETag/If-None-Match headers
- If 304 Not Modified: cache is fresh, no update needed (GitHub only, doesn't consume rate limit)
- If 200 OK: update cache with new data, store new ETag
- Implement sync throttling (e.g., max once per minute per repository)
- Queue requests to respect rate limits:
  - GitHub: 5,000-15,000/hour
  - GitCode: 400/minute, 4,000/hour

**Synchronization Patterns:**

**On-Demand Sync (Both GitHub and GitCode)**
- Trigger sync when user opens Issues/PRs page
- Use Conditional GET with ETag/If-None-Match headers
- 304 responses don't count against GitHub rate limits
- Store ETag per resource for efficient checks
- Respect rate limits:
  - GitHub: 5,000-15,000 requests/hour (authenticated)
  - GitCode: 400 requests/minute, 4,000 requests/hour
- No webhooks, no background polling

**Sync Job Management:**
1. Create sync job record with status=pending
2. Process jobs in background worker
3. Update job status: running → completed/failed
4. Store last_sync_at timestamp on repository
5. Implement retry logic for failed syncs

#### API Endpoints Discovery:

**GitHub:**
- List issues: `GET /repos/{owner}/{repo}/issues?state=all&per_page=100&page={n}`
- List PRs: `GET /repos/{owner}/{repo}/pulls?state=all&per_page=100&page={n}`
- Pagination via Link header

**GitCode (requires verification):**
- Expected pattern: `GET /api/v5/repos/{owner}/{repo}/issues`
- Expected pattern: `GET /api/v5/repos/{owner}/{repo}/pulls`
- Pagination support needs verification

#### Implementation:
1. Build synchronization service layer
2. Create on-demand sync trigger on page load
3. Build conditional GET request logic with ETag caching
4. Implement pagination handling for large result sets
5. Extract issue-PR relationships from PR body (e.g., "Fixes #123")
6. Create sync status API endpoints
7. Build sync progress indicator UI
8. Implement rate limit tracking and queuing

### 3.2 Issue & PR Display

**Priority: HIGH** | **Duration: 4-5 days**

#### Features:

**Issues List View:**
- Aggregate issues from all project repositories
- Display: title, state, labels, assignees, repository, updated date
- Show linked PRs inline (badges/pills)
- Filter by: state, repository, labels, author
- Sort by: updated date, created date, comments count
- Search functionality

**Pull Requests List View:**
- Aggregate PRs from all project repositories
- Display: title, state, source→target branches, repository, updated date
- Show linked issues inline
- Filter by: state, repository, labels, author
- Sort by: updated date, created date
- Search functionality

**Detail Views:**
- Full issue/PR information
- Comments section (internal gaopulse comments)
- Linked issues/PRs section
- Sync status indicator

#### Implementation:
1. Create aggregated query endpoints
2. Implement filtering and sorting logic
3. Build relationship extraction logic
4. Design and implement frontend list views
5. Create detail view pages
6. Add real-time updates via WebSocket/SSE

---

## Phase 4: Commenting System

### 4.1 Internal Comments

**Priority: MEDIUM** | **Duration: 3-4 days**

#### Features:
- Users can comment on issues and PRs
- Comments are internal to gaopulse (not synced to GitHub/GitCode)
- Only visible to users who have the same repository in their projects
- Real-time comment updates
- Edit/delete own comments
- Markdown support

#### Visibility Logic:
```sql
-- User can see comment if they have access to the repository
SELECT c.* FROM issue_comments c
JOIN issues i ON c.issue_id = i.id
JOIN repositories r ON i.repository_id = r.id
JOIN projects p ON r.project_id = p.id
JOIN project_members pm ON p.id = pm.project_id
WHERE pm.user_id = :current_user_id
```

#### Implementation:
1. Create comment API endpoints (CRUD)
2. Implement visibility/permission checks
3. Build real-time comment sync (WebSocket/Supabase Realtime)
4. Design and implement comment UI components
5. Add markdown rendering
6. Implement notification system (optional)

---

## Phase 5: Project Sharing

### 5.1 Multi-User Projects

**Priority: MEDIUM** | **Duration: 3-4 days**

#### Features:
- Project owner can invite users by email
- Role-based access control:
  - **Owner:** Full control, can delete project
  - **Editor:** Can add repositories, comment, edit documents
  - **Viewer:** Read-only access
- Invitation system with email notifications
- Member management UI

#### Implementation:
1. Create invitation system (table + expiry logic)
2. Build role-based permission middleware
3. Implement member management API
4. Create email notification service
5. Build project sharing UI
6. Add member list/management page

---

## Phase 6: Documents System

### 6.1 Collaborative Markdown Documentation

**Priority: MEDIUM** | **Duration: 6-7 days**

#### Features:

**Document Management:**
- Create/edit/delete markdown documents
- Auto-save drafts
- Preview mode with live rendering
- Document organization (flat structure initially)

**Versioning:**
- Auto-create new version on each save
- Display version history
- Compare versions (diff view)
- Restore previous versions

**Collaborative Commenting:**
- Select any text in document
- Add comment attached to selection
- Comment anchored to version
- Display comments in sidebar
- Reply to comments (optional for v1)

**Access Control:**
- Documents belong to projects
- Accessible to all project members
- Respect role permissions (viewer can't edit)

#### Text Selection Storage:
```json
{
  "start_offset": 150,
  "end_offset": 180,
  "selected_text": "authentication system",
  "version_number": 3
}
```

#### Implementation:
1. Create document CRUD API endpoints
2. Implement versioning system
3. Build markdown editor with preview
4. Implement text selection and commenting
5. Create version history UI
6. Build diff viewer
7. Implement comment sidebar
8. Add real-time collaborative indicators

---

## Phase 7: Future LLM Integration (Architecture Preparation)

### 7.1 Design Considerations

**Priority: LOW** | **Duration: 2 days (planning only)**

#### Prepare for:
- Send issues/PRs/documents to LLM for review
- Store LLM review results
- Display review suggestions inline
- Accept/reject suggestion workflow

#### Database Extensions:
```sql
-- Future tables (not implemented in v1)
llm_reviews:
  - id, target_type (issue/pr/document)
  - target_id, model_used, prompt_used
  - response, created_at

llm_suggestions:
  - id, review_id, type, content
  - line_number, status (pending/accepted/rejected)
```

#### Implementation:
1. Document API integration points
2. Design data model for reviews
3. Create placeholder UI elements
4. Add "Send to LLM Review" button (disabled in v1)

---

## Implementation Timeline

### Sprint 1 (Weeks 1-2): Foundation
- [x] Database schema design and migration
- [x] Authentication system + DemoUser
- [x] Basic project CRUD
- [x] Repository URL parsing and validation

### Sprint 2 (Weeks 3-4): Repository Integration
- [x] GitHub API integration
- [x] GitCode API integration
- [x] Token validation system
- [x] Rate limit management
- [x] Repository management UI

### Sprint 3 (Weeks 5-6): Synchronization
- [x] Cache layer implementation
- [x] On-demand sync engine with ETag support
- [x] Rate limit tracking and management
- [x] Issue/PR data models and storage
- [ ] Sync job management UI (list/retry/cancel) — not implemented; only a simple GlobalSyncIndicator exists, no job management view
- Note: GitCode ETag/If-None-Match support is unverified (not confirmed in `gitcode.adapter.ts`); sync throttling (max once per minute per repository) in `syncOrchestrator.service.ts` is also unverified

### Sprint 4 (Weeks 7-8): Display & Comments
- [x] Issues list and detail views
- [x] PRs list and detail views
- [x] Internal commenting system
- [x] Sync progress indicators
- Note: automatic extraction of "Fixes #123"-style issue-PR references from PR body during sync is unverified — likely manual-only, not automatic; the sync progress indicator component exists, but whether it is fully wired to live sync progress is also unverified

### Sprint 5 (Weeks 9-10): Collaboration
- [ ] Project sharing system — no invite-by-email UI/flow implemented
- [x] Document creation and editing
- [x] Document versioning
- [x] Comment on documents
- [ ] Real-time collaborative editing — not implemented (async/versioned only, no WebSocket/Supabase Realtime wired into the editor)

### Sprint 6 (Week 11-12): Polish & Deploy
- [ ] UI/UX refinements
- [ ] Performance optimization
- [ ] Testing and bug fixes
- [ ] Deployment to production
- Note: dark mode (ThemeToggle exists but its wiring to the theme attribute is unverified), production deployment configs, and user documentation are all missing; test coverage for Sprint 3-6 features is effectively zero

---

## Technical Architecture

### Backend Stack
- **Runtime:** Node.js with TypeScript
- **Framework:** Express or Fastify
- **Database:** Supabase (PostgreSQL) + SQLite for caching
- **Auth:** Supabase Auth
- **API:** RESTful API with on-demand sync

### Frontend Stack
- **Framework:** React/Next.js or Vue/Nuxt
- **UI Library:** Tailwind CSS + shadcn/ui or similar
- **State Management:** React Query + Zustand or Pinia
- **Markdown:** markdown-it or unified/remark
- **Real-time:** Supabase Realtime or Socket.io

### Infrastructure
- **Hosting:** Vercel/Netlify (frontend) + Railway/Render (backend)
- **Database:** Supabase managed PostgreSQL
- **Queue/Cache:** Redis Cloud or Upstash
- **File Storage:** Supabase Storage (for future attachments)

---

## Security Considerations

1. **Token Storage:**
   - Encrypt repository tokens using AES-256
   - Store encryption key in environment variables
   - Never expose tokens in API responses

2. **API Security:**
   - JWT-based authentication
   - Rate limiting on API endpoints
   - CORS configuration
   - Input validation and sanitization

3. **Webhook Security:**
   - Not applicable (no webhooks in this architecture)
   - API calls authenticated with user tokens

4. **Access Control:**
   - Row-Level Security in Supabase
   - Permission checks on all mutations
   - Validate project membership on every request

---

## Open Questions & Research Needed

**Status (per latest code audit, 2026-07-14): questions 1 and 5 are RESOLVED; others remain open.**

1. **GitCode ETag Support:** ✅ RESOLVED (2026-07-14): ETag/If-None-Match is implemented in `gitcode.adapter.ts` (send at :178, 304 handling at :219-235, ETag caching at :712-729), mirroring GitHub. Caveat: adapter cache is in-memory (5-min TTL); SQLite-persisted ETag not wired to outgoing If-None-Match header; runtime (whether GitCode API returns ETag headers) untested.
2. **GitCode Endpoints:** Verify exact endpoints for issues/PRs listing with pagination — Unresolved.
3. **Shared Cache Strategy:** Should multiple users sharing same repository use deduplicated cache? — Unresolved, no decision documented.
4. **Rate Limit Pooling:** For repositories in multiple projects, how to pool rate limits? — Unresolved, not implemented.
5. **Sync Frequency:** ✅ RESOLVED (2026-07-14): Throttling is implemented in `backend/src/utils/syncThrottle.ts:10,47-58` (60s/repo cooldown, `force` bypass, fail-open), invoked at `syncOrchestrator.service.ts:679-701`.
6. **Document Collaboration:** Operational Transform vs CRDT for concurrent editing (future)? — Unresolved, no architecture decision made; this blocks real-time editing in Sprint 5.

---

## API Integration Reference

### GitHub API Best Practices (Verified)
✅ Use conditional GET requests with ETag/If-None-Match  
✅ 304 responses don't count against rate limits (when authenticated)  
✅ Track x-ratelimit-remaining and x-ratelimit-reset headers  
✅ Sync on-demand when user opens pages (no webhooks)

### GitCode API Facts (Verified)
✅ Base URL: https://api.gitcode.com/api/v5  
✅ Three authentication methods: Bearer, PRIVATE-TOKEN header, query param  
✅ Rate limits: 400/minute, 4000/hour  
✅ Returns 429 when rate limited  
⚠️ ETag support unclear (needs verification)  
✅ On-demand sync only (no webhooks)  

### HTTP Caching Optimization
✅ Cache-Control: no-cache allows storage but requires revalidation  
✅ Heuristic caching: ~10% of Last-Modified age  
✅ Request collapse prevents duplicate simultaneous requests  

---

## Next Steps

1. **Immediate:** Set up Supabase project and run database migrations
2. **Day 1:** Create DemoUser seed script and authentication pages
3. **Week 1:** Verify GitCode API endpoints with actual test requests
4. **Week 2:** Implement repository validation and rate limit tracking
5. **Week 3:** Build synchronization engine MVP with GitHub first

---

## Success Metrics

- DemoUser can log in and create a project
- Successfully add and validate GitHub/GitCode repositories
- Cache-first loading shows instant results
- Background sync completes within acceptable time
- Comments are visible to correct users only
- Document versioning works reliably
- No rate limit exhaustion under normal usage

---

**Document Version:** 1.0  
**Created:** July 6, 2026  
**Research Sources:** 77-agent deep research workflow with adversarial verification
