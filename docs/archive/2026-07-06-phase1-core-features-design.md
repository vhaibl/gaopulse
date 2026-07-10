# Phase 1 Core Features Design

## Goal
Implement the foundational project and repository management features so a logged-in demo user can create projects, view a project dashboard, and add/validate GitHub or GitCode repositories.

## Scope

### Backend
1. **Token validation endpoint**
   - `POST /api/projects/:id/validate-token`
   - Body: `{ provider, url, token }`
   - Extracts owner/repo from URL.
   - Calls `TokenValidationService.validateToken`.
   - Returns `{ valid, platform, username, repoAccess, rateLimit }`.
   - Enforces project membership: only owners and editors can validate tokens for a project.

2. **Repository validation update endpoint**
   - `PATCH /api/repositories/:id/validate`
   - Re-runs token validation using the stored encrypted token.
   - Updates `is_validated` and `updated_at` on success.
   - Returns the updated repository (without token).

3. **Existing repository creation remains**
   - `POST /api/repositories` stores the repository with `is_validated = false`.

### Frontend
1. **Project detail page**
   - Route: `/projects/[id]/page.tsx`
   - Loads project from Supabase by id.
   - Shows project name, description, creation date.
   - Cards for: Repositories, Issues, Pull Requests, Documents, Members.
   - Links to `/projects/[id]/repositories`.

2. **Repository form fixes**
   - Replace fake validation in `RepositoryForm.tsx` with a real API call to `/api/projects/:id/validate-token`.
   - Show clear status: validating / valid + username / invalid + error.
   - Keep "Add repository" submission flow unchanged.

3. **Project creation sanity check**
   - The existing `/projects` page already creates projects via Supabase.
   - Verify RLS allows the authenticated owner to insert and select.

## Data Flow

```
User opens /projects/[id]
  → fetch project from Supabase
  → render project dashboard

User clicks "Repositories" → /projects/[id]/repositories
  → list repositories from backend

User clicks "Add repository"
  → fills URL + token
  → clicks Validate
    → POST /api/projects/:id/validate-token
    → backend calls GitHub/GitCode API
    → shows result
  → submits form
    → POST /api/repositories
    → backend encrypts and stores token
    → repository appears in list with is_validated = false
```

## Security
- Token validation endpoint checks project ownership/membership.
- Repository validation update checks ownership/editor role.
- Tokens are never returned in API responses.
- Existing Supabase RLS policies remain in force.

## Error Handling
- Invalid URL format: 400 with clear message.
- Invalid token: 200 with `{ valid: false, error: ... }`.
- No project access: 403.
- Network/API errors: 500 or passed through as validation failure.

## UI/UX Notes
- Use existing design system (CSS variables, Button, Input components).
- Project detail page should reuse styling from `/projects` page.
- Validation status should use existing green/red surface colors.

## Out of Scope
- Issues and PRs listing (Phase 2).
- Member invitations and role management (Phase 5).
- Documents (Phase 6).
- AI features (Phase 7).
