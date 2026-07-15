# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

**GaoPulse** is a collaborative project management service for GitHub/GitCode repositories that combines:
- Repository issue and PR management with intelligent caching
- Token-validated repository access (GitHub + GitCode APIs)
- Collaborative markdown documentation with versioning
- Multi-user project sharing with role-based access

**Tech Stack:** Node.js + Express (backend), Next.js 14 App Router (frontend), Supabase (auth + PostgreSQL), SQLite (local cache)

## Development Commands

### Root (Workspaces)
```bash
npm run dev              # Start both backend and frontend concurrently
npm run dev:backend      # Backend only (port 3001)
npm run dev:frontend     # Frontend only (port 3003)
npm run build            # Build all workspaces
npm test                 # Run tests in all workspaces
npm run clean            # Clean all build artifacts and node_modules
```

### Backend (`/backend`)
```bash
npm run dev              # Development with hot reload (tsx watch)
npm run build            # Compile TypeScript to dist/
npm run start            # Run compiled code (production)
npm run seed             # Seed database with demo user and sample data
npm test                 # Run Jest tests
npm test:watch           # Watch mode
npm run lint             # ESLint check
```

### Frontend (`/frontend`)
```bash
npm run dev              # Next.js dev server (port 3003)
npm run build            # Production build
npm run start            # Start production server
npm run lint             # Next.js ESLint
npm test                 # Run Jest tests
npm test:watch           # Watch mode
```

### Supabase (Local Development)
```bash
supabase start           # Start local Supabase (PostgreSQL:54322, Studio:54323)
supabase stop            # Stop local instance
supabase status          # Check services status
supabase db reset        # Reset database and reapply migrations
```

## Architecture

### Monorepo Structure
- **Workspaces:** npm workspaces (`backend/`, `frontend/`, `shared/`)
- **Shared types:** `@gaopulse/shared` for cross-workspace TypeScript types
- **Environment:** Root `.env` file loaded by both backend and frontend

### Key Architectural Decisions

**1. Cache-First Loading Strategy**
- Instant display from local cache (SQLite/Supabase)
- Background sync triggered on-demand (only when user opens page)
- No webhooks, no background polling - sync only when needed
- Progressive UI updates as sync completes

**2. On-Demand Synchronization**
- Sync triggered exclusively when user navigates to Issues/PRs page
- Conditional GET requests with ETag/If-None-Match headers
- GitHub 304 responses don't consume rate limit (when authenticated)
- Sync throttling: max once per minute per repository
- Request queuing to respect provider rate limits

**3. ETag Support for Efficient Caching**
- Store ETag from API responses in cache tables
- Send If-None-Match header on subsequent requests
- 304 Not Modified: cache is fresh, no update needed
- 200 OK: update cache with new data and new ETag
- Reduces bandwidth and preserves rate limits (GitHub)

**4. Rate Limit Management**
- Track limits per repository/provider in `rate_limit_tracker` table
- Store: `requests_remaining`, `requests_limit`, `reset_at`
- Implement request queuing system to prevent exhaustion
- Exponential backoff on 429 responses
- Display rate limit status to users in UI
- Respect provider limits:
  - GitHub: 5,000-15,000 requests/hour (authenticated)
  - GitCode: 400 requests/minute, 4,000 requests/hour

**5. Token Security**
- AES-256 encryption for all repository tokens before storage
- Encryption key in environment variable (never committed)
- Tokens never exposed in API responses
- Decryption only at API call time, never logged
- Validate tokens before storage via provider API

### Backend Architecture (`/backend`)

**Entry:** `src/index.ts` - Express server on port 3001

**Key Services:**
- `auth.service.ts` - Supabase Auth wrapper + JWT validation
- `tokenValidation.service.ts` - Validates GitHub/GitCode tokens by calling provider APIs
- `github.adapter.ts` / `gitcode.adapter.ts` - Provider-specific API clients
- `cache.service.ts` - SQLite caching layer for API responses
- `issueCache.service.ts` / `prCache.service.ts` - Issue/PR synchronization with ETag support

**API Routes:**
- `/api/auth/*` - Login, register, logout, session management
- `/api/repositories` - CRUD for repositories with encrypted token storage
- `/api/projects/:id/validate-token` - Validate repository token against provider API
- `/api/repositories/:id/validate` - Mark repository as validated after token check

**Database:**
- **Supabase (PostgreSQL):** Auth, projects, repositories, issues, PRs, documents (15 migrations in `supabase/migrations/`)
- **SQLite (`cache.db`):** Local cache for GitHub/GitCode API responses with ETag tracking
- **Encryption:** Repository tokens encrypted with AES-256 before storage

**Middleware:**
- `authenticateToken` - JWT validation from Supabase session
- Project access checks via `canEditProject(userId, projectId)` helper (checks owner or editor role)

### Frontend Architecture (`/frontend`)

**Framework:** Next.js 14 with App Router

**Key Directories:**
- `src/app/` - App Router pages (login, register, projects, repositories)
- `src/components/` - Reusable React components
- `src/lib/` - Client utilities (API client, Supabase client, hooks)
- `src/styles/` - Global CSS with design system variables

**State Management:**
- **React Query** (`@tanstack/react-query`) - Server state caching and synchronization
- **Zustand** - Client-side UI state
- **Supabase client** - Direct database access with RLS for real-time subscriptions

**API Client:** `src/lib/api.ts` - Typed fetch wrapper for backend endpoints

**Authentication Flow:**
1. User logs in via `src/app/login/page.tsx`
2. Supabase Auth returns session token
3. Frontend stores session in localStorage
4. Backend validates token on protected routes

**Sidebar Layout Pattern:**

Both `/orchestration` and `/projects/[id]` use a shared sidebar layout pattern. The sidebar provides persistent navigation across all sub-pages, eliminating the need for per-page headers with "Back to ..." links.

- **`/orchestration`**: `src/app/orchestration/layout.tsx` wraps all orchestration pages with a 240px sidebar (Dashboard, Tasks, Metrics, Cost, Events, Settings). Styles in `orchestration.css`. Includes `AuthGuard` + `AlertBanner`.
- **`/projects/[id]`**: `src/app/projects/[id]/layout.tsx` wraps all project sub-pages with a 240px sidebar (Overview, Repositories, Issues, Pull Requests, Documents, Agents). Styles in `projects/projects-layout.css`. Includes `AuthGuard` and fetches project name/description for the sidebar header. A "← All Projects" link at the top navigates back to the projects list.

**Key conventions for sidebar-wrapped pages:**
- Pages must NOT use `min-h-screen` on their root element (the layout's `.orchestration-main` / `.projects-main` handles full-height).
- Pages must NOT render their own `<header>` with back-navigation links (the sidebar provides navigation).
- Loading/error states should use `minHeight: '60vh'` instead of `min-h-screen` to avoid double scrollbars.
- Detail pages (issue detail, PR detail, document editor, version history) may keep a small inline "← Back to ..." link in the content area for convenience, but must not use a full-width `<header>` bar.
- Auth is handled by the layout's `AuthGuard` component; individual pages do not need their own auth redirect (but may keep it as a fallback).

### Design System

**Theme:** Defined in `CODEX_DESIGN_GUIDE.md` - strict color palette with CSS variables

**Key Rules:**
- Use CSS variables: `--bg`, `--surface`, `--text-primary`, `--signal`, `--border`
- **Banned colors:** All purples/indigos/lavenders (see design guide)
- Primary brand color: `--signal` (#0E9C82 light, #22E6B5 dark)
- Themes: Switch via `data-theme="light|dark"` on `<html>`
- Fonts: Manrope (UI), JetBrains Mono (code), Noto Serif SC (CJK)

**Component Styling:**
- Tailwind CSS with `tailwind.config.js` extending design tokens
- Use `style={{ background: 'var(--surface)' }}` for dynamic theme values
- Avoid inline hex colors - always reference CSS variables

### Token Validation Architecture

**Critical Flow:** Repository addition requires token validation

1. User enters repository URL + access token
2. `extractRepoInfo(url)` parses owner/repo from URL
3. Frontend calls `POST /api/projects/:id/validate-token`
4. Backend calls provider API (`GET /repos/{owner}/{repo}`)
5. Response includes: `{ valid, platform, username, repoAccess, rateLimit }`
6. On success, token is AES-256 encrypted and stored in `repositories.token_encrypted`
7. `is_validated` flag tracks validation status

**Providers:**
- **GitHub:** `https://api.github.com`, auth via `Bearer {token}`, rate limit: 5K-15K/hour
- **GitCode:** `https://api.gitcode.com/api/v5`, auth via `Bearer {token}` or `PRIVATE-TOKEN` header, rate limit: 400/min, 4K/hour

**URL Parsing:**
- GitHub: `https://github.com/{owner}/{repo}`
- GitCode: `https://gitcode.com/{owner}/{repo}` or `https://gitcode.net/{owner}/{repo}`

### Synchronization Architecture

**Cache-First Loading Strategy:**
1. User opens Issues/PRs page
2. Instantly load from local cache (SQLite/Supabase)
3. Display cached data immediately
4. Trigger on-demand sync with API in parallel
5. Update UI incrementally as sync completes
6. Show sync progress indicator

**On-Demand Sync Strategy:**
- Sync triggered **only** when user opens the page (no webhooks, no background polling)
- Use Conditional GET with ETag/If-None-Match headers
- If 304 Not Modified: cache is fresh, no update needed (GitHub only, doesn't consume rate limit)
- If 200 OK: update cache with new data, store new ETag
- Implement sync throttling (e.g., max once per minute per repository)
- Queue requests to respect rate limits:
  - GitHub: 5,000-15,000/hour
  - GitCode: 400/minute, 4,000/hour

**Sync Job Management:**
1. Create sync job record with status=pending
2. Process jobs in background worker
3. Update job status: running → completed/failed
4. Store last_sync_at timestamp on repository
5. Implement retry logic for failed syncs

**Rate Limit Tracking:**
- Store limits in `rate_limit_tracker` table per repository/provider
- Track: `requests_remaining`, `requests_limit`, `reset_at`
- Implement request queuing system
- Exponential backoff on 429 responses
- Display rate limit status to users

### Database Schema Notes

**Key Tables:**
- `users` - Supabase Auth users with `is_demo_user` flag
- `projects` - User-created projects with `owner_id`
- `project_members` - Many-to-many with role (owner/editor/viewer)
- `repositories` - Validated repos with encrypted tokens, belongs to project
- `issues` / `pull_requests` - Cached data with `etag` for conditional requests
- `issue_pr_relations` - Links PRs to issues (extracted from PR body "Fixes #123")
- `sync_jobs` - Tracks synchronization status (pending/running/completed/failed)
- `rate_limit_tracker` - Per-repository/provider rate limit tracking
- `documents` / `document_versions` - Markdown docs with versioning
- `issue_comments` / `pr_comments` / `document_comments` - Internal commenting system

**Cache Tables (issues & pull_requests):**
- Store provider data with `etag` column for conditional requests
- `cached_at` timestamp tracks freshness
- `provider_issue_id` / `provider_pr_id` for unique identification
- Labels and assignees stored as JSON arrays
- Unique constraint on (repository_id, provider_issue_id/provider_pr_id)

**RLS Policies:**
- Enforced on all Supabase tables
- Users can only access projects they own or are members of
- Repository tokens never returned in API responses
- Comment visibility: only users with repository access can see comments

**Encryption:**
- Repository tokens encrypted with AES-256 before storage
- Encryption key stored in `ENCRYPTION_KEY` environment variable (32 hex chars)
- Use `encryptToken()` / `decryptToken()` helpers from `utils/encryption.ts`

### Database Client Architecture

**Centralized DB Client Factory:** All database connections use `backend/src/config/db.ts`

**Three Client Types:**

1. **Service Client (Admin)** - `getServiceClient()`
   - Uses: `SUPABASE_SERVICE_KEY`
   - Purpose: Scripts, migrations, admin operations
   - Bypasses RLS policies
   - **When to use:** Database seeding, bulk operations, admin tasks
   - **Never expose to user requests!**

2. **Anon Client (General)** - `getAnonClient()`
   - Uses: `SUPABASE_ANON_KEY`
   - Purpose: Public operations, legacy services
   - Respects RLS but has no user context
   - **When to use:** Background jobs without user context, public data fetching

3. **User Client (Per-Request)** - `getUserClient(token)`
   - Uses: `SUPABASE_ANON_KEY` + user JWT in Authorization header
   - Purpose: Request-scoped operations with user authentication
   - Respects RLS with user context
   - **When to use:** Express middleware (attach to `req.supabase`), user-scoped queries
   - **Pattern:**
     ```typescript
     // In middleware (auth.ts):
     req.supabase = getUserClient(userToken);
     
     // In controller:
     const { data } = await req.supabase.from('projects').select('*');
     ```

**Migration Pattern:**
```typescript
// Old (removed):
import { supabase } from '../config/supabase';  // File no longer exists

// New (use appropriate client):
import { getAnonClient } from '../config/db';
const supabase = getAnonClient();
```

### Environment Variables

**Backend (.env):**
- `SUPABASE_URL` / `SUPABASE_ANON_KEY` / `SUPABASE_SERVICE_KEY`
- `JWT_SECRET` - For backend token validation
- `ENCRYPTION_KEY` - AES-256 key for repository tokens (32 hex chars)
- `FRONTEND_URL` - CORS origin (default: http://localhost:3000)
- `PORT` - Backend port (default: 3001)

**Frontend (.env.local):**
- `NEXT_PUBLIC_API_URL` - Backend API URL (default: http://localhost:3001/api)
- `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY`

### Testing Strategy

**Backend:**
- Jest with ts-jest
- Tests in `__tests__/` directories alongside source files
- Run single test: `npm test -- <filename>`

**Frontend:**
- Jest + React Testing Library
- Component tests in `__tests__/` or `*.test.tsx`
- Run single test: `npm test -- <filename>`

## Development Workflow

### Initial Setup
1. Install dependencies: `npm install` (installs all workspaces)
2. Set up `.env` file with Supabase credentials (see `.env.example` if exists)
3. Start Supabase: `supabase start`
4. Apply migrations: `supabase db reset` or manually in Supabase Studio
5. Seed demo user: `cd backend && npm run seed`
6. Start dev servers: `npm run dev` (from root)

### Adding a New Feature
1. Backend changes: Add service/controller/route in `backend/src/`
2. Frontend changes: Add page/component in `frontend/src/`
3. Shared types: Define in `shared/src/types/`
4. Database changes: Create migration in `supabase/migrations/`
5. Run tests: `npm test` (both workspaces)
6. Lint: `npm run lint --workspaces`

### Working with Migrations
- **Create:** Manual SQL files in `supabase/migrations/` with numeric prefix (e.g., `016_new_feature.sql`)
- **Apply:** `supabase db reset` (dev) or `supabase db push` (production)
- **RLS:** Always add Row Level Security policies for new tables
- **Naming:** Use snake_case for tables/columns (PostgreSQL convention)

### Repository Token Flow
When implementing repository features:
1. Never log or expose `token_encrypted` field in API responses
2. Use `decryptToken(encrypted)` helper before calling provider APIs
3. Validate token via `TokenValidationService.validateToken()` before storage
4. Check project permissions via `canEditProject()` before token operations

### Cache Management
- SQLite cache located at `backend/cache.db`
- Reinitialize: `cd backend && ./init-cache.sh`
- Schema: See `backend/schema.sql`
- ETag storage: `cached_issues` / `cached_prs` tables with `etag` column

## Documentation Retrieval

**When working with external libraries and frameworks, use Context7 to retrieve up-to-date documentation before implementing or modifying code.**

Use the Context7 MCP tools to query official documentation:
1. Resolve library ID: `mcp__context7__resolve-library-id` with library name
2. Query documentation: `mcp__context7__query-docs` with the resolved library ID and specific question

Example workflow:
- Before implementing React patterns → query React docs
- Before using Next.js features → query Next.js docs
- Before working with Supabase → query Supabase docs
- Before using Express middleware → query Express docs

This ensures you're using current best practices and avoiding deprecated patterns.

## Key Patterns

### Permission Checks
```typescript
import { canEditProject, getProjectRole } from './utils/projectAccess';

// Check if user can modify project resources
const canEdit = await canEditProject(userId, projectId);
if (!canEdit) {
  return res.status(403).json({ error: 'Forbidden' });
}
```

### API Client (Frontend)
```typescript
import { api } from '@/lib/api';

// All API calls go through this client
const repos = await api.repositories.list(projectId);
const result = await api.validation.validateToken(projectId, { provider, url, token });
```

### Supabase Queries (Frontend)
```typescript
import { supabase } from '@/lib/supabase';

// Direct database access with RLS
const { data, error } = await supabase
  .from('projects')
  .select('*')
  .eq('id', projectId)
  .single();
```

### Token Encryption (Backend)
```typescript
import { encryptToken, decryptToken } from './utils/encryption';

// Encrypt before storage
const encrypted = encryptToken(plainToken);
await supabase.from('repositories').insert({ token_encrypted: encrypted });

// Decrypt before use
const plain = decryptToken(repository.token_encrypted);
const result = await githubAdapter.validateToken(plain, owner, repo);
```

## Development Phases & Roadmap

### Sprint 1 (Weeks 1-2): Foundation ✅
**Status:** COMPLETED

**Deliverables:**
- [x] Database schema design and migration (15 tables with RLS)
- [x] Authentication system + DemoUser (`demo@gaopulse.com` / `demo123`)
- [x] Basic project CRUD operations
- [x] Repository URL parsing and validation

**DemoUser Specifications:**
- Hardcoded credentials for demo access
- Pre-populated with sample data
- Auto-created on first system startup via seed script
- Username: `demo@gaopulse.com` / Password: `demo123` (configurable)
- Flag: `is_demo_user = true` in users table

### Sprint 2 (Weeks 3-4): Repository Integration ✅
**Status:** COMPLETED

**Deliverables:**
- [x] GitHub API integration with token validation
- [x] GitCode API integration (v5) with token validation
- [x] Token validation system with encryption (AES-256)
- [x] Rate limit management infrastructure
- [x] Repository management UI with "Validate Token" button

**Token Validation Flow:**
1. User enters repository URL + access token
2. Frontend extracts owner/repo from URL
3. Auto-generate display name (editable)
4. "Validate Token" button triggers validation check
5. Backend calls `GET /repos/{owner}/{repo}` on provider API
6. If validation passes, enable "Add to Project" button
7. Store encrypted token in database with `is_validated = true`

**API Authentication Methods:**
- GitHub: `Authorization: Bearer {token}`
- GitCode: `Authorization: Bearer {token}` OR `PRIVATE-TOKEN: {token}` OR `?access_token={token}`

### Sprint 3 (Weeks 5-6): Synchronization ⏳
**Status:** MOSTLY DONE (backend complete; frontend sync-job management UI and verification gaps remain)

**Deliverables:**
- [x] Cache layer implementation (SQLite + Supabase) — `cache.service.ts`
- [x] On-demand sync engine with ETag support (`issueCache.service.ts` / `prCache.service.ts` / `syncOrchestrator.service.ts`; GitHub ETag/If-None-Match confirmed)
- [x] Rate limit tracking and management — `rateLimit.service.ts` + `rate_limit_tracker` table
- [x] Issue/PR data models and storage
- [ ] Sync job management UI (backend uses `sync_jobs` and an orchestrator, but the frontend only has `GlobalSyncIndicator`, not a list/status/retry/cancel view)

**Key Features:**
- Cache-first loading: instant display from cache, sync in background
- On-demand sync: triggered only when user opens Issues/PRs page
- ETag support: Conditional GET with If-None-Match (GitHub confirmed; GitCode VERIFIED 2026-07-14 — implemented in `gitcode.adapter.ts`, but in-memory 5-min cache only; SQLite ETag not wired to outgoing header; runtime untested)
- Rate limit respect: GitHub (5K-15K/hour), GitCode (400/min, 4K/hour)
- Sync throttling: max once per minute per repository (VERIFIED 2026-07-14 — implemented in `syncThrottle.ts:10,47-58`, invoked at `syncOrchestrator.service.ts:679-701`)

**API Endpoints:**
- GitHub: `GET /repos/{owner}/{repo}/issues?state=all&per_page=100&page={n}`
- GitHub: `GET /repos/{owner}/{repo}/pulls?state=all&per_page=100&page={n}`
- GitCode: `GET /api/v5/repos/{owner}/{repo}/issues` (needs verification)
- GitCode: `GET /api/v5/repos/{owner}/{repo}/pulls` (needs verification)

### Sprint 4 (Weeks 7-8): Display & Comments ⏳
**Status:** MOSTLY DONE

**Deliverables:**
- [x] Issues list and detail views with full-text search (GIN indexes)
- [x] PRs list and detail views with full-text search (GIN indexes)
- [x] Internal commenting system for issues, PRs, and documents (11 React components)
- [x] Sync progress indicators — DONE (2026-07-14): `GlobalSyncIndicator` now uses `useSyncJobs` hook (Realtime on `sync_jobs` + 2s polling) showing real job state + repository name; backend `GET /api/repositories/sync-jobs/active` added; migration `026` enabled Realtime on `sync_jobs`
- [x] Automatic Issue-PR relationship extraction (e.g., "Fixes #123" in PR body) — DONE (2026-07-14): issue-body extraction in `syncIssues` (`issueCache.service.ts:352,408`) AND PR-body extraction in `syncPullRequests` via `extractLinkedIssues` (`prLinkExtractor.ts`) + `createPRIssueRelations` (`issueCache.service.ts`). Both directions now populate `issue_pr_relations` with `ignoreDuplicates`.

**Features:**
- Filter by: state, repository, labels, author
- Sort by: updated date, created date, comments count
- Search functionality
- Real-time comment updates via Supabase Realtime or WebSocket
- Comments visible only to users with repository access

### Sprint 5 (Weeks 9-10): Collaboration ⏳
**Status:** PARTIALLY DONE

**Deliverables:**
- [ ] Project sharing system with email invitations — no invite-by-email or accept-invite frontend flow exists
- [x] Role-based access control (owner/editor/viewer) with `project_members` RLS
- [x] Document creation and editing (markdown)
- [x] Document versioning system with diff view
- [x] Comment on documents with text selection — `CommentHighlighter`, `CommentSidebar`, and `TextSelectionHandler` exist; text-offset capture still needs verification
- [ ] Real-time collaborative editing — no WebSocket/Supabase Realtime subscription is wired into the document editor; editing is asynchronous and versioned only
- [ ] Conflict detection — `ConflictDialog` exists, but wired conflict-detection logic is unverified

**Roles:**
- **Owner:** Full control, can delete project, manage members
- **Editor:** Can add repositories, comment, edit documents
- **Viewer:** Read-only access

**Document Features:**
- Collaborative markdown editing
- Auto-save drafts
- Preview mode with live rendering
- Version history with diff view
- Text selection commenting (stored as JSON: start_offset, end_offset, selected_text)

### Sprint 6 (Weeks 11-12): Polish & Deploy
**Status:** NOT STARTED / MINIMAL

**Deliverables:**
- [ ] UI/UX refinements — `ThemeToggle` exists, but its connection to the theme attribute is unverified
- [ ] Performance optimization — minimal use of React.memo and no systematic performance work
- [ ] Comprehensive testing and bug fixes — no comprehensive backend or frontend test suite for Sprint 3-6 features
- [ ] Production deployment (Vercel/Netlify + Railway/Render) — no production deployment configs found
- [ ] Documentation and user guides — no user guides/documentation written

### Phase 7: Future LLM Integration
**Status:** ARCHITECTURE PLANNING ONLY

**Not implemented in v1, but architecture prepared:**
- Send issues/PRs/documents to LLM for review
- Store LLM review results in new tables (`llm_reviews`, `llm_suggestions`)
- Display review suggestions inline
- Accept/reject suggestion workflow
- "Send to LLM Review" button (disabled in v1)

## Current Implementation Status

> **Duplication resolved (2026-07-14):** The in-memory mock system (`agentRoutes.ts` + `agentMonitor.service.ts`) has been deleted. `orchestrationRoutes.ts` + `agentSimulator.service.ts` (DB-backed) is now the single canonical source of truth for agent data.

**Current Sprint:** Sprint 4/5 (Sprint 3-4 are mostly done; Sprint 5 remains partially done, and Sprint 6 is not started/minimal)

**Last Completed:**
- Authentication (Supabase Auth + JWT) and DemoUser — Sprint 1
- Project CRUD with RLS and repository URL parsing — Sprint 1
- GitHub/GitCode adapters, AES-256 token validation, rate-limit infrastructure, and repository validation UI — Sprint 2
- Sprint 3 backend: cache, on-demand synchronization, GitHub ETag support, rate-limit tracking, and sync-job persistence
- Sprint 4 issues/PRs list and detail pages, full-text search, and issue/PR/document comments
- Sprint 5 role-based access control, document CRUD, versioning/diff view, and text-selection comment UI

**Active Tasks:**
- Build a frontend sync-job management view with list, status, retry, and cancel controls (Sprint 3). GitCode ETag support and sync throttling VERIFIED 2026-07-14 (see Open Questions); remaining work is the UI + backend retry/cancel endpoints + wiring SQLite ETag to outgoing If-None-Match.
- PR-body "Fixes #123" extraction DONE 2026-07-14. Live sync-progress to `sync_jobs` DONE 2026-07-14 (`useSyncJobs` hook + Realtime + `GET /api/repositories/sync-jobs/active` + migration `026`). Remaining: sync-job management UI (list/retry/cancel) + backend retry/cancel endpoints.
- Implement email invitations and accept-invite flow; real-time collaborative editing; verify text offsets and conflict detection (Sprint 5)
- Wire and verify dark mode; add systematic performance work, comprehensive Sprint 3-6 tests, deployment configuration, and user guides (Sprint 6)
- `frontend/src/app/register/page.tsx` has two outstanding TODOs: registration is not wired to the backend API, and demo login is not wired either

**Next Up:**
- Close the Sprint 3-4 verification and UI gaps before treating those sprints as complete
- Implement Sprint 5 collaboration gaps: invitation flow and real-time editing architecture
- Start Sprint 6: dark mode verification, performance optimization, comprehensive tests, deployment configs, and user documentation
- Resolve the outstanding GitCode, shared-cache, rate-limit-pooling, sync-throttling, and document-collaboration open questions

See `GAOPULSE_DEVELOPMENT_PLAN.md` for full roadmap and detailed specifications.

## Important Files

- `GAOPULSE_DEVELOPMENT_PLAN.md` - **SOURCE OF TRUTH:** Complete feature roadmap with database schema, all 6 sprints, API specifications
- `CODEX_DESIGN_GUIDE.md` - Design system specification (color palette, typography, component rules)
- `docs/plans/CONTROL_PANEL_PLAN.md` - **CURRENT FOCUS:** AI Agent Orchestration Control Panel (Phase 4-6)
- `docs/plans/CONTROL_PANEL_IMPLEMENTATION_PHASES.md` - Detailed 20-day implementation phases
- `PROJECT_STATUS.md` - Current setup status and next steps
- `backend/REPOSITORY_API.md` - Repository API documentation
- `backend/GITCODE_ADAPTER.md` - GitCode API integration details

## Orchestration Dashboard Preferences

When working on the orchestration dashboard (`/orchestration` and `/orchestration/tasks`):
- **Default to table view** for all list views (agents, tasks, events)
- Card/grid view is only appropriate when there are very few items
- When the user mentions many agents or that cards are inconvenient, keep or restore the table view as the default

## Critical Requirements

### DemoUser Specifications
- **Credentials:** `demo@gaopulse.com` / `demo123` (hardcoded, configurable via env)
- **Auto-creation:** Seed script runs on first system startup
- **Database flag:** `is_demo_user = true` in users table
- **Sample data:** Pre-populated with example projects and repositories
- **Seed command:** `cd backend && npm run seed`

### Token Validation Requirements
- Must validate token **before** allowing repository addition
- Validation endpoint: `POST /api/projects/:id/validate-token`
- Provider validation: Call `GET /repos/{owner}/{repo}` on provider API
- Response must include: `valid`, `platform`, `username`, `repoAccess`, `rateLimit`
- UI flow: Validate Token button → Success → Enable Add to Project button
- Never store unencrypted tokens in database or logs
- Use `is_validated` flag to track validation status

### Synchronization Requirements
- **No webhooks:** Architecture explicitly excludes webhook-based sync
- **No background polling:** Sync only triggered by user action
- **Cache-first always:** Display cached data immediately, sync in parallel
- **ETag mandatory:** Implement If-None-Match for all GitHub requests
- **Rate limit compliance:** Queue requests, track limits, show status to users
- **Throttling:** Enforce max sync frequency (e.g., once per minute per repo)
- **Job tracking:** Use `sync_jobs` table to track status and errors

### Security Requirements
- **Token encryption:** AES-256 with key in environment variable
- **RLS enforcement:** All Supabase tables must have Row-Level Security policies
- **Permission checks:** Validate project membership on every mutation
- **Token exposure:** Never return tokens in API responses or logs
- **CORS configuration:** Restrict to known frontend origins
- **JWT validation:** Verify Supabase tokens on all protected routes

## Open Questions & Research Needed

1. **GitCode ETag Support:** ✅ RESOLVED (2026-07-14 code audit): ETag/If-None-Match is implemented in `gitcode.adapter.ts` (send at :178, 304 handling at :219-235, ETag caching at :712-729), mirroring GitHub. Caveat: adapter cache is in-memory (5-min TTL); the SQLite-persisted ETag is NOT wired into the outgoing If-None-Match header. Whether the GitCode API actually returns ETag headers at runtime remains untested.
2. **GitCode Endpoints:** Verify exact endpoints for issues/PRs listing with pagination (Expected: `/api/v5/repos/{owner}/{repo}/issues` and `/pulls`; still unverified.)
3. **Shared Cache Strategy:** Should multiple users sharing same repository use deduplicated cache? (No decision documented.)
4. **Rate Limit Pooling:** For repositories in multiple projects, how to pool rate limits? (Not implemented.)
5. **Sync Frequency:** ✅ RESOLVED (2026-07-14 code audit): Throttling is implemented in `backend/src/utils/syncThrottle.ts:10,47-58` (60s/repo cooldown, `force` bypass, fail-open), invoked at `syncOrchestrator.service.ts:679-701`.
6. **Document Collaboration:** Operational Transform vs CRDT for concurrent editing (future Phase 6)? (No architecture decision; this blocks real-time editing in Sprint 5.)
